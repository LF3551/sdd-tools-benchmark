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
    /** Plan a scheduled change moves to at the next renewal. At most one. */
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

/** Starts the next billing period. A pending change becomes the plan of that period. Cancelled subscriptions do not renew. */
export function renew(sub: Subscription, plans: Plan[]): RenewalResult {
    if (sub.status === 'cancelled') throw new Error('Cannot renew a cancelled subscription');
    const nextPlanId = sub.pendingPlanId ?? sub.planId;
    const plan = findPlan(plans, nextPlanId);
    if (!plan) throw new Error(`Unknown plan: ${nextPlanId}`);
    const subscription: Subscription = {
        ...withoutPending(sub),
        planId: plan.id,
        status: sub.status === 'trialing' ? 'active' : sub.status,
        periodStart: sub.periodEnd,
        periodEnd: nextPeriodStart(sub.periodEnd, plan.interval),
    };
    delete subscription.trialEnd;
    return { subscription, chargeCents: periodCharge(subscription, plans) };
}

export type ChangeResult =
    | { ok: true; subscription: Subscription; chargeCents: number; effective: 'now' | 'renewal' }
    | { ok: false; reason: 'unknown_plan' | 'not_allowed' | 'same_plan' | 'too_many_seats' };

/** Copy of the subscription without its pending change. The input is not modified. */
function withoutPending(sub: Subscription): Subscription {
    const copy: Subscription = { ...sub };
    delete copy.pendingPlanId;
    return copy;
}

/** Unused-period charge in cents, rounded to the nearest cent with halves going up. Integer arithmetic only. */
function prorateCharge(diffCentsPerSeat: number, seats: number, unusedDays: number, periodDays: number): number {
    const numerator = diffCentsPerSeat * seats * unusedDays;
    return Math.floor((2 * numerator + periodDays) / (2 * periodDays));
}

/**
 * Changes the plan of a subscription. `today` is an ISO UTC date inside the current period.
 * Refusals are returned as results; the input subscription is never modified.
 */
export function changePlan(sub: Subscription, newPlanId: string, today: string, plans: Plan[]): ChangeResult {
    const target = findPlan(plans, newPlanId);
    if (!target) return { ok: false, reason: 'unknown_plan' };
    if (sub.status === 'cancelled' || sub.status === 'past_due') return { ok: false, reason: 'not_allowed' };

    const current = findPlan(plans, sub.planId);
    if (!current) throw new Error(`Unknown plan: ${sub.planId}`);

    if (newPlanId === sub.planId) {
        if (sub.pendingPlanId === undefined) return { ok: false, reason: 'same_plan' };
        return { ok: true, subscription: withoutPending(sub), chargeCents: 0, effective: 'now' };
    }
    if (newPlanId === sub.pendingPlanId) return { ok: false, reason: 'same_plan' };
    if (target.maxSeats < sub.seats) return { ok: false, reason: 'too_many_seats' };

    if (sub.status === 'trialing') {
        return { ok: true, subscription: { ...withoutPending(sub), planId: newPlanId }, chargeCents: 0, effective: 'now' };
    }

    const sameInterval = target.interval === current.interval;
    if (sameInterval && target.priceCents > current.priceCents) {
        const periodDays = daysBetween(sub.periodStart, sub.periodEnd);
        const unusedDays = daysBetween(today, sub.periodEnd);
        const chargeCents = prorateCharge(target.priceCents - current.priceCents, sub.seats, unusedDays, periodDays);
        return {
            ok: true,
            subscription: { ...withoutPending(sub), planId: newPlanId },
            chargeCents,
            effective: 'now',
        };
    }

    return {
        ok: true,
        subscription: { ...sub, pendingPlanId: newPlanId },
        chargeCents: 0,
        effective: 'renewal',
    };
}
