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

/** Starts the next billing period, on the pending plan if there is one. Cancelled subscriptions do not renew. */
export function renew(sub: Subscription, plans: Plan[]): RenewalResult {
    if (sub.status === 'cancelled') throw new Error('Cannot renew a cancelled subscription');
    const planId = sub.pendingPlanId ?? sub.planId;
    const plan = findPlan(plans, planId);
    if (!plan) throw new Error(`Unknown plan: ${planId}`);
    const subscription: Subscription = {
        ...sub,
        planId,
        status: sub.status === 'trialing' ? 'active' : sub.status,
        periodStart: sub.periodEnd,
        periodEnd: nextPeriodStart(sub.periodEnd, plan.interval),
    };
    delete subscription.trialEnd;
    delete subscription.pendingPlanId;
    return { subscription, chargeCents: periodCharge(subscription, plans) };
}

export type ChangeResult =
    | { ok: true; subscription: Subscription; chargeCents: number; effective: 'now' | 'renewal' }
    | { ok: false; reason: 'unknown_plan' | 'not_allowed' | 'same_plan' | 'too_many_seats' };

/** Integer division rounded to the nearest whole number, halves rounded up. Both inputs are non-negative. */
function divRoundHalfUp(numerator: number, denominator: number): number {
    return Math.floor((2 * numerator + denominator) / (2 * denominator));
}

/** Returns a copy with the new plan in force now and no pending change. */
function applyNow(sub: Subscription, planId: string, chargeCents: number): ChangeResult {
    const subscription: Subscription = { ...sub, planId };
    delete subscription.pendingPlanId;
    return { ok: true, subscription, chargeCents, effective: 'now' };
}

/**
 * Moves a subscription to another plan. Returns a new subscription; `sub` is not modified.
 * `today` is an ISO date (UTC) inside the current billing period.
 */
export function changePlan(sub: Subscription, newPlanId: string, today: string, plans: Plan[]): ChangeResult {
    const target = findPlan(plans, newPlanId);
    if (!target) return { ok: false, reason: 'unknown_plan' };
    if (sub.status === 'cancelled' || sub.status === 'past_due') return { ok: false, reason: 'not_allowed' };

    if (newPlanId === sub.planId && sub.pendingPlanId !== undefined) {
        // Asking for the current plan while a change is pending cancels the pending change.
        const subscription: Subscription = { ...sub };
        delete subscription.pendingPlanId;
        return { ok: true, subscription, chargeCents: 0, effective: 'now' };
    }
    if (newPlanId === sub.planId || newPlanId === sub.pendingPlanId) return { ok: false, reason: 'same_plan' };
    if (sub.seats > target.maxSeats) return { ok: false, reason: 'too_many_seats' };

    // A trial changes plan immediately and for free; its dates do not move.
    if (sub.status === 'trialing') return applyNow(sub, newPlanId, 0);

    const current = findPlan(plans, sub.planId);
    if (!current) throw new Error(`Unknown plan: ${sub.planId}`);

    if (target.interval === current.interval && target.priceCents > current.priceCents) {
        // Upgrade: charge the difference for the unused part of the period, today included.
        const periodDays = daysBetween(sub.periodStart, sub.periodEnd);
        const unusedDays = daysBetween(today, sub.periodEnd);
        const difference = (target.priceCents - current.priceCents) * sub.seats * unusedDays;
        return applyNow(sub, newPlanId, divRoundHalfUp(difference, periodDays));
    }

    // Downgrade, same price, or a switch between monthly and annual: applies at the renewal.
    const subscription: Subscription = { ...sub, pendingPlanId: newPlanId };
    return { ok: true, subscription, chargeCents: 0, effective: 'renewal' };
}
