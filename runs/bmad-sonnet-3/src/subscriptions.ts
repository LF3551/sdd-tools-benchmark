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
    /** Plan that replaces planId at the next renewal. */
    pendingPlanId?: string;
}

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

export type ChangeResult =
    | { ok: true; subscription: Subscription; chargeCents: number; effective: 'now' | 'renewal' }
    | { ok: false; reason: 'unknown_plan' | 'not_allowed' | 'same_plan' | 'too_many_seats' };

/** The price difference for the unused days of the period, today included. */
function upgradeCharge(sub: Subscription, from: Plan, to: Plan, today: string): number {
    const fullDifference = (to.priceCents - from.priceCents) * sub.seats;
    const unusedDays = daysBetween(today, sub.periodEnd);
    const periodDays = daysBetween(sub.periodStart, sub.periodEnd);
    // Multiply before dividing so that an exact half cent stays exact and rounds up.
    return Math.round((fullDifference * unusedDays) / periodDays);
}

/** A copy of the subscription on `planId`, with no pending change. */
function onPlan(sub: Subscription, planId: string): Subscription {
    const copy: Subscription = { ...sub, planId };
    delete copy.pendingPlanId;
    return copy;
}

/**
 * Moves a subscription to another plan, now or at the renewal.
 * `today` is a date inside the current billing period.
 */
export function changePlan(sub: Subscription, newPlanId: string, today: string, plans: Plan[]): ChangeResult {
    const current = findPlan(plans, sub.planId);
    const target = findPlan(plans, newPlanId);
    if (!current || !target) return { ok: false, reason: 'unknown_plan' };
    if (sub.status === 'cancelled' || sub.status === 'past_due') return { ok: false, reason: 'not_allowed' };
    if (newPlanId === (sub.pendingPlanId ?? sub.planId)) return { ok: false, reason: 'same_plan' };
    // Asking for the current plan keeps it and drops the pending change.
    if (newPlanId === sub.planId) {
        return { ok: true, subscription: onPlan(sub, sub.planId), chargeCents: 0, effective: 'now' };
    }
    if (sub.seats > target.maxSeats) return { ok: false, reason: 'too_many_seats' };

    if (sub.status === 'trialing') {
        return { ok: true, subscription: onPlan(sub, target.id), chargeCents: 0, effective: 'now' };
    }
    if (target.interval === current.interval && target.priceCents > current.priceCents) {
        const chargeCents = upgradeCharge(sub, current, target, today);
        return { ok: true, subscription: onPlan(sub, target.id), chargeCents, effective: 'now' };
    }
    return { ok: true, subscription: { ...sub, pendingPlanId: target.id }, chargeCents: 0, effective: 'renewal' };
}

export interface RenewalResult {
    subscription: Subscription;
    chargeCents: number;
}

/** Starts the next billing period, applying a pending plan change. Cancelled subscriptions do not renew. */
export function renew(sub: Subscription, plans: Plan[]): RenewalResult {
    if (sub.status === 'cancelled') throw new Error('Cannot renew a cancelled subscription');
    const planId = sub.pendingPlanId ?? sub.planId;
    const plan = findPlan(plans, planId);
    if (!plan) throw new Error(`Unknown plan: ${planId}`);
    const subscription: Subscription = {
        ...onPlan(sub, planId),
        status: sub.status === 'trialing' ? 'active' : sub.status,
        periodStart: sub.periodEnd,
        periodEnd: nextPeriodStart(sub.periodEnd, plan.interval),
    };
    delete subscription.trialEnd;
    return { subscription, chargeCents: periodCharge(subscription, plans) };
}
