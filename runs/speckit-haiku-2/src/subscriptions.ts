/**
 * Subscriptions for a seat-based SaaS product.
 * All money is in integer cents. All dates are ISO strings in UTC.
 */

export type Interval = 'month' | 'year';
export type Status = 'trialing' | 'active' | 'past_due' | 'cancelled';

export interface Plan {
    id: string;
    name: string;
    /** Price per seat for one billing period, in cents. */
    priceCents: number;
    interval: Interval;
    /** Highest number of seats the plan allows. */
    maxSeats: number;
}

export interface Subscription {
    id: string;
    customerId: string;
    planId: string;
    status: Status;
    seats: number;
    /** First day of the current billing period, e.g. "2026-03-01". */
    periodStart: string;
    /** First day of the next billing period, e.g. "2026-04-01". */
    periodEnd: string;
    /** Set while status is "trialing". */
    trialEnd?: string;
    /** Plan that takes effect at the next renewal. Set only for a scheduled change. */
    pendingPlanId?: string;
}

export type ChangeResult =
    | { ok: true; subscription: Subscription; chargeCents: number; effective: 'now' | 'renewal' }
    | { ok: false; reason: 'unknown_plan' | 'not_allowed' | 'same_plan' | 'too_many_seats' };

export const PLANS: Plan[] = [
    { id: 'starter-month', name: 'Starter', priceCents: 900, interval: 'month', maxSeats: 3 },
    { id: 'team-month', name: 'Team', priceCents: 2400, interval: 'month', maxSeats: 25 },
    { id: 'business-month', name: 'Business', priceCents: 4900, interval: 'month', maxSeats: 250 },
    { id: 'team-year', name: 'Team (annual)', priceCents: 24000, interval: 'year', maxSeats: 25 },
    { id: 'business-year', name: 'Business (annual)', priceCents: 49000, interval: 'year', maxSeats: 250 },
];

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days between two ISO dates (UTC). */
export function daysBetween(fromIso: string, toIso: string): number {
    return Math.round((Date.parse(toIso) - Date.parse(fromIso)) / DAY_MS);
}

export function findPlan(plans: Plan[], planId: string): Plan | undefined {
    return plans.find((p) => p.id === planId);
}

/** First day of the period that follows `startIso`. */
export function nextPeriodStart(startIso: string, interval: Interval): string {
    const d = new Date(`${startIso}T00:00:00Z`);
    if (interval === 'month') d.setUTCMonth(d.getUTCMonth() + 1);
    else d.setUTCFullYear(d.getUTCFullYear() + 1);
    return d.toISOString().slice(0, 10);
}

/** What one full period costs for this subscription. */
export function periodCharge(sub: Subscription, plans: Plan[]): number {
    const plan = findPlan(plans, sub.planId);
    if (!plan) throw new Error(`Unknown plan: ${sub.planId}`);
    return plan.priceCents * sub.seats;
}

export interface RenewalResult {
    subscription: Subscription;
    chargeCents: number;
}

/** Starts the next billing period, applying a pending plan change if there is one. Cancelled subscriptions do not renew. */
export function renew(sub: Subscription, plans: Plan[]): RenewalResult {
    if (sub.status === 'cancelled') throw new Error('Cannot renew a cancelled subscription');
    const planId = sub.pendingPlanId ?? sub.planId;
    const plan = findPlan(plans, planId);
    if (!plan) throw new Error(`Unknown plan: ${planId}`);
    const { pendingPlanId: _applied, ...rest } = sub;
    const subscription: Subscription = {
        ...rest,
        planId,
        status: sub.status === 'trialing' ? 'active' : sub.status,
        periodStart: sub.periodEnd,
        periodEnd: nextPeriodStart(sub.periodEnd, plan.interval),
    };
    delete subscription.trialEnd;
    return { subscription, chargeCents: periodCharge(subscription, plans) };
}

/** Integer division of non-negative numbers, rounding halves up. */
function roundHalfUpDiv(numerator: number, denominator: number): number {
    return Math.floor((2 * numerator + denominator) / (2 * denominator));
}

/** Price of one seat for one period of the plan, in cents. */
function pricePerSeat(plan: Plan): number {
    return plan.priceCents;
}

/** True when both plans bill on the same interval. */
function isSameInterval(a: Plan, b: Plan): boolean {
    return a.interval === b.interval;
}

/** Days from `today` (inclusive) to the end of the period (exclusive). */
function unusedDays(sub: Subscription, today: string): number {
    return daysBetween(today, sub.periodEnd);
}

/** Days in the current billing period. */
function periodLength(sub: Subscription): number {
    return daysBetween(sub.periodStart, sub.periodEnd);
}

/**
 * Requests a plan change. Returns a new subscription; the input is never modified.
 * Upgrades on the same interval apply now with a prorated charge. Everything else is
 * scheduled for renewal (or applied free during a trial).
 */
export function changePlan(sub: Subscription, newPlanId: string, today: string, plans: Plan[]): ChangeResult {
    const newPlan = findPlan(plans, newPlanId);
    if (!newPlan) return { ok: false, reason: 'unknown_plan' };
    if (sub.status === 'cancelled' || sub.status === 'past_due') return { ok: false, reason: 'not_allowed' };

    if (newPlan.id === sub.planId) {
        if (!sub.pendingPlanId) return { ok: false, reason: 'same_plan' };
        const { pendingPlanId: _cancelled, ...rest } = sub;
        return { ok: true, subscription: rest, chargeCents: 0, effective: 'now' };
    }
    if (newPlan.id === sub.pendingPlanId) return { ok: false, reason: 'same_plan' };
    if (sub.seats > newPlan.maxSeats) return { ok: false, reason: 'too_many_seats' };

    if (sub.status === 'trialing') {
        const { pendingPlanId: _none, ...rest } = sub;
        return { ok: true, subscription: { ...rest, planId: newPlan.id }, chargeCents: 0, effective: 'now' };
    }

    const current = findPlan(plans, sub.planId);
    if (!current) throw new Error(`Unknown plan: ${sub.planId}`);
    const isUpgrade = isSameInterval(newPlan, current) && pricePerSeat(newPlan) > pricePerSeat(current);

    if (isUpgrade) {
        const priceDiff = pricePerSeat(newPlan) - pricePerSeat(current);
        const chargeCents = roundHalfUpDiv(priceDiff * sub.seats * unusedDays(sub, today), periodLength(sub));
        const { pendingPlanId: _replaced, ...rest } = sub;
        return { ok: true, subscription: { ...rest, planId: newPlan.id }, chargeCents, effective: 'now' };
    }

    return {
        ok: true,
        subscription: { ...sub, pendingPlanId: newPlan.id },
        chargeCents: 0,
        effective: 'renewal',
    };
}
