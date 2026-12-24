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
    /** Plan that takes over at the next renewal. */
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

/** A plan the data refers to must exist; a missing one is a programming or data error. */
function requirePlan(plans: Plan[], planId: string): Plan {
    const plan = findPlan(plans, planId);
    if (!plan) throw new Error(`Unknown plan: ${planId}`);
    return plan;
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
    const plan = requirePlan(plans, sub.planId);
    return plan.priceCents * sub.seats;
}

export interface RenewalResult {
    subscription: Subscription;
    chargeCents: number;
}

/** Starts the next billing period. Cancelled subscriptions do not renew. */
export function renew(sub: Subscription, plans: Plan[]): RenewalResult {
    if (sub.status === 'cancelled') throw new Error('Cannot renew a cancelled subscription');
    const plan = requirePlan(plans, sub.pendingPlanId ?? sub.planId);
    const subscription: Subscription = {
        ...withPlan(sub, plan.id),
        status: sub.status === 'trialing' ? 'active' : sub.status,
        periodStart: sub.periodEnd,
        periodEnd: nextPeriodStart(sub.periodEnd, plan.interval),
    };
    delete subscription.trialEnd;
    return { subscription, chargeCents: periodCharge(subscription, plans) };
}

/** A copy of the subscription on `planId`, with nothing pending. */
function withPlan(sub: Subscription, planId: string): Subscription {
    const subscription: Subscription = { ...sub, planId };
    delete subscription.pendingPlanId;
    return subscription;
}

/** Price difference for the unused part of the period (today included), rounded half up. */
function proratedDifference(sub: Subscription, priceDiffCents: number, today: string): number {
    const periodDays = daysBetween(sub.periodStart, sub.periodEnd);
    const owed = priceDiffCents * sub.seats * daysBetween(today, sub.periodEnd);
    // Integer arithmetic: floor(owed / periodDays + 1/2) without floating-point error.
    return Math.floor((2 * owed + periodDays) / (2 * periodDays));
}

function refuse(reason: Extract<ChangeResult, { ok: false }>['reason']): ChangeResult {
    return { ok: false, reason };
}

/**
 * Changes the plan in the middle of a period. `today` must lie inside the current period.
 * The given subscription is not modified.
 */
export function changePlan(sub: Subscription, newPlanId: string, today: string, plans: Plan[]): ChangeResult {
    // The order of these checks decides which reason is reported.
    const newPlan = findPlan(plans, newPlanId);
    if (!newPlan) return refuse('unknown_plan');
    if (sub.status === 'cancelled' || sub.status === 'past_due') return refuse('not_allowed');
    // Asking for the current plan is only meaningful when it cancels a pending change.
    const isCurrent = newPlanId === sub.planId;
    if (newPlanId === sub.pendingPlanId || (isCurrent && sub.pendingPlanId === undefined)) return refuse('same_plan');
    if (sub.seats > newPlan.maxSeats) return refuse('too_many_seats');

    // Cancelling a pending change and any change during a trial are immediate and free.
    if (isCurrent || sub.status === 'trialing') {
        return { ok: true, subscription: withPlan(sub, newPlanId), chargeCents: 0, effective: 'now' };
    }

    const current = requirePlan(plans, sub.planId);

    const isUpgrade = newPlan.interval === current.interval && newPlan.priceCents > current.priceCents;
    if (!isUpgrade) {
        return { ok: true, subscription: { ...sub, pendingPlanId: newPlan.id }, chargeCents: 0, effective: 'renewal' };
    }

    const chargeCents = proratedDifference(sub, newPlan.priceCents - current.priceCents, today);
    return { ok: true, subscription: withPlan(sub, newPlan.id), chargeCents, effective: 'now' };
}
