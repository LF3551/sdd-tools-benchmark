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

/**
 * Starts the next billing period, on the pending plan if a change is waiting.
 * Cancelled subscriptions do not renew.
 */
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

/** Price difference for the unused part of the period, `today` included, rounded half up. */
function prorate(sub: Subscription, priceDiffCents: number, today: string): number {
    const unusedDays = daysBetween(today, sub.periodEnd);
    const periodDays = daysBetween(sub.periodStart, sub.periodEnd);
    // Multiply before dividing so that exact halves stay exact. Math.round is half up for positive values.
    return Math.round((priceDiffCents * sub.seats * unusedDays) / periodDays);
}

/** A copy of the subscription that is on `planId` from now on, with nothing pending. */
function switchNow(sub: Subscription, planId: string): Subscription {
    const subscription: Subscription = { ...sub, planId };
    delete subscription.pendingPlanId;
    return subscription;
}

/**
 * Moves a subscription to another plan, either now or at the next renewal.
 * `today` must lie inside the current billing period. The given subscription is not modified.
 */
export function changePlan(sub: Subscription, newPlanId: string, today: string, plans: Plan[]): ChangeResult {
    const newPlan = findPlan(plans, newPlanId);
    if (!newPlan) return { ok: false, reason: 'unknown_plan' };
    if (sub.status === 'cancelled' || sub.status === 'past_due') return { ok: false, reason: 'not_allowed' };
    // With a change pending, asking for the current plan is not "same plan": it cancels that change.
    if (newPlanId === (sub.pendingPlanId ?? sub.planId)) return { ok: false, reason: 'same_plan' };
    if (sub.seats > newPlan.maxSeats) return { ok: false, reason: 'too_many_seats' };

    if (sub.status === 'trialing' || newPlanId === sub.planId) {
        return { ok: true, subscription: switchNow(sub, newPlanId), chargeCents: 0, effective: 'now' };
    }

    const plan = findPlan(plans, sub.planId);
    if (!plan) throw new Error(`Unknown plan: ${sub.planId}`);

    if (newPlan.interval === plan.interval && newPlan.priceCents > plan.priceCents) {
        const chargeCents = prorate(sub, newPlan.priceCents - plan.priceCents, today);
        return { ok: true, subscription: switchNow(sub, newPlanId), chargeCents, effective: 'now' };
    }

    return { ok: true, subscription: { ...sub, pendingPlanId: newPlanId }, chargeCents: 0, effective: 'renewal' };
}
