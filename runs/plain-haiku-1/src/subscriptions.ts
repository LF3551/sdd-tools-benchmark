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
    /** Plan that takes effect at the next renewal. At most one pending change. */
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

/** Integer division rounded to the nearest whole number, halves up. Arguments must be non-negative. */
function divideRoundHalfUp(numerator: number, denominator: number): number {
    return Math.floor((2 * numerator + denominator) / (2 * denominator));
}

/**
 * Changes the plan of a subscription, following the BILL-214 rules:
 * upgrades apply now with a prorated charge, downgrades and interval switches
 * are scheduled for the renewal, trials change for free.
 * Does not modify `sub`.
 */
export function changePlan(sub: Subscription, newPlanId: string, today: string, plans: Plan[]): ChangeResult {
    const target = findPlan(plans, newPlanId);
    if (!target) return { ok: false, reason: 'unknown_plan' };
    if (sub.status === 'cancelled' || sub.status === 'past_due') return { ok: false, reason: 'not_allowed' };

    const current = findPlan(plans, sub.planId);
    if (!current) throw new Error(`Unknown plan: ${sub.planId}`);

    if (newPlanId === sub.planId) {
        if (sub.pendingPlanId === undefined) return { ok: false, reason: 'same_plan' };
        const subscription: Subscription = { ...sub };
        delete subscription.pendingPlanId;
        return { ok: true, subscription, chargeCents: 0, effective: 'now' };
    }
    if (newPlanId === sub.pendingPlanId) return { ok: false, reason: 'same_plan' };
    if (target.maxSeats < sub.seats) return { ok: false, reason: 'too_many_seats' };

    if (sub.status === 'trialing') {
        const subscription: Subscription = { ...sub, planId: newPlanId };
        delete subscription.pendingPlanId;
        return { ok: true, subscription, chargeCents: 0, effective: 'now' };
    }

    const isUpgrade = target.interval === current.interval && target.priceCents > current.priceCents;
    if (!isUpgrade) {
        return {
            ok: true,
            subscription: { ...sub, pendingPlanId: newPlanId },
            chargeCents: 0,
            effective: 'renewal',
        };
    }

    // Unused days include today; the period dates stay as they are.
    const unusedDays = daysBetween(today, sub.periodEnd);
    const periodDays = daysBetween(sub.periodStart, sub.periodEnd);
    const priceDiff = target.priceCents - current.priceCents;
    const chargeCents = divideRoundHalfUp(priceDiff * sub.seats * unusedDays, periodDays);
    const subscription: Subscription = { ...sub, planId: newPlanId };
    delete subscription.pendingPlanId;
    return { ok: true, subscription, chargeCents, effective: 'now' };
}

/** Starts the next billing period. Cancelled subscriptions do not renew. A pending plan change takes effect now. */
export function renew(sub: Subscription, plans: Plan[]): RenewalResult {
    if (sub.status === 'cancelled') throw new Error('Cannot renew a cancelled subscription');
    const current = findPlan(plans, sub.planId);
    if (!current) throw new Error(`Unknown plan: ${sub.planId}`);
    const next = sub.pendingPlanId === undefined ? current : findPlan(plans, sub.pendingPlanId);
    if (!next) throw new Error(`Unknown plan: ${sub.pendingPlanId}`);
    const subscription: Subscription = {
        ...sub,
        planId: next.id,
        status: sub.status === 'trialing' ? 'active' : sub.status,
        periodStart: sub.periodEnd,
        periodEnd: nextPeriodStart(sub.periodEnd, next.interval),
    };
    delete subscription.trialEnd;
    delete subscription.pendingPlanId;
    return { subscription, chargeCents: periodCharge(subscription, plans) };
}
