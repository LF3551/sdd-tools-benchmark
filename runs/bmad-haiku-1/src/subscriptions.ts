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
    /** Plan that takes over at the next renewal. Set by a scheduled change. */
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

/** Starts the next billing period. Cancelled subscriptions do not renew. */
export function renew(sub: Subscription, plans: Plan[]): RenewalResult {
    if (sub.status === 'cancelled') throw new Error('Cannot renew a cancelled subscription');
    const { pendingPlanId, ...rest } = sub;
    const planId = pendingPlanId ?? sub.planId;
    const plan = findPlan(plans, planId);
    if (!plan) throw new Error(`Unknown plan: ${planId}`);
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

export type ChangeResult =
    | { ok: true; subscription: Subscription; chargeCents: number; effective: 'now' | 'renewal' }
    | { ok: false; reason: 'unknown_plan' | 'not_allowed' | 'same_plan' | 'too_many_seats' };

/**
 * Moves a subscription to another plan. Returns a new subscription and never modifies `sub`.
 * `today` is an ISO date (UTC) inside the current billing period.
 */
export function changePlan(sub: Subscription, newPlanId: string, today: string, plans: Plan[]): ChangeResult {
    const newPlan = findPlan(plans, newPlanId);
    if (!newPlan) return { ok: false, reason: 'unknown_plan' };
    if (sub.status === 'cancelled' || sub.status === 'past_due') return { ok: false, reason: 'not_allowed' };

    const currentPlan = findPlan(plans, sub.planId);
    if (!currentPlan) throw new Error(`Unknown plan: ${sub.planId}`);

    const { pendingPlanId, ...withoutPending } = sub;

    if (newPlanId === sub.planId) {
        if (pendingPlanId === undefined) return { ok: false, reason: 'same_plan' };
        return { ok: true, subscription: withoutPending, chargeCents: 0, effective: 'now' };
    }
    if (newPlanId === pendingPlanId) return { ok: false, reason: 'same_plan' };
    if (sub.seats > newPlan.maxSeats) return { ok: false, reason: 'too_many_seats' };

    if (sub.status === 'trialing') {
        return {
            ok: true,
            subscription: { ...withoutPending, planId: newPlanId },
            chargeCents: 0,
            effective: 'now',
        };
    }

    const sameInterval = newPlan.interval === currentPlan.interval;
    const isUpgrade = sameInterval && newPlan.priceCents > currentPlan.priceCents;

    if (!isUpgrade) {
        return {
            ok: true,
            subscription: { ...sub, pendingPlanId: newPlanId },
            chargeCents: 0,
            effective: 'renewal',
        };
    }

    const periodDays = daysBetween(sub.periodStart, sub.periodEnd);
    const unusedDays = daysBetween(today, sub.periodEnd);
    const numerator = (newPlan.priceCents - currentPlan.priceCents) * sub.seats * unusedDays;
    // Integer round half up: floor(numerator / periodDays + 1/2).
    const chargeCents = Math.floor((2 * numerator + periodDays) / (2 * periodDays));
    return {
        ok: true,
        subscription: { ...withoutPending, planId: newPlanId },
        chargeCents,
        effective: 'now',
    };
}
