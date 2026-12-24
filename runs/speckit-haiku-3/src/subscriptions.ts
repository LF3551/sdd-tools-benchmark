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
    /** Plan that takes effect at the next renewal. At most one change is pending. */
    pendingPlanId?: string;
}

export type ChangeRefusal = 'unknown_plan' | 'not_allowed' | 'same_plan' | 'too_many_seats';

export type ChangeResult =
    | { ok: true; subscription: Subscription; chargeCents: number; effective: 'now' | 'renewal' }
    | { ok: false; reason: ChangeRefusal };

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

/**
 * Prorated charge in cents: diff * seats * unusedDays / daysInPeriod, rounded to the
 * nearest cent with halves going up. Integer arithmetic only, so no float error.
 * All arguments must be non-negative integers and daysInPeriod must be positive.
 */
export function prorateCents(diffCents: number, seats: number, unusedDays: number, daysInPeriod: number): number {
    const numerator = diffCents * seats * unusedDays;
    return Math.floor((2 * numerator + daysInPeriod) / (2 * daysInPeriod));
}

export interface RenewalResult {
    subscription: Subscription;
    chargeCents: number;
}

/**
 * Starts the next billing period. A pending plan change applies here: the new period
 * runs on the pending plan. Cancelled subscriptions do not renew.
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

/** Returns the first refusal that applies to a request, in the ticket's order. */
function refusalFor(sub: Subscription, newPlanId: string, target: Plan | undefined): ChangeRefusal | undefined {
    if (!target) return 'unknown_plan';
    if (sub.status === 'cancelled' || sub.status === 'past_due') return 'not_allowed';
    // Asking for the current plan while a change is pending cancels that change instead.
    const cancelsPending = newPlanId === sub.planId && sub.pendingPlanId !== undefined;
    if (!cancelsPending && (newPlanId === sub.planId || newPlanId === sub.pendingPlanId)) return 'same_plan';
    if (sub.seats > target.maxSeats) return 'too_many_seats';
    return undefined;
}

/** Copy of the subscription on a plan, with the pending change set or cleared. */
function onPlan(sub: Subscription, planId: string, pendingPlanId?: string): Subscription {
    const next: Subscription = { ...sub, planId };
    delete next.pendingPlanId;
    if (pendingPlanId !== undefined) next.pendingPlanId = pendingPlanId;
    return next;
}

/**
 * Changes the plan of a subscription in the middle of a billing period.
 * - Trialing: applies immediately, free.
 * - Upgrade (same interval, higher price per seat): applies immediately, prorated charge.
 * - Anything else (downgrade, equal price, interval switch): scheduled for renewal, no charge.
 * - Current plan with a pending change: cancels the pending change.
 * Never modifies `sub`.
 */
export function changePlan(sub: Subscription, newPlanId: string, today: string, plans: Plan[]): ChangeResult {
    const target = findPlan(plans, newPlanId);
    const refusal = refusalFor(sub, newPlanId, target);
    if (refusal || !target) return { ok: false, reason: refusal ?? 'unknown_plan' };

    if (newPlanId === sub.planId) {
        return { ok: true, subscription: onPlan(sub, sub.planId), chargeCents: 0, effective: 'now' };
    }

    if (sub.status === 'trialing') {
        return { ok: true, subscription: onPlan(sub, newPlanId), chargeCents: 0, effective: 'now' };
    }

    const current = findPlan(plans, sub.planId);
    if (!current) throw new Error(`Unknown plan: ${sub.planId}`);

    if (target.interval === current.interval && target.priceCents > current.priceCents) {
        const unusedDays = daysBetween(today, sub.periodEnd);
        const daysInPeriod = daysBetween(sub.periodStart, sub.periodEnd);
        const chargeCents = prorateCents(
            target.priceCents - current.priceCents,
            sub.seats,
            unusedDays,
            daysInPeriod,
        );
        return { ok: true, subscription: onPlan(sub, newPlanId), chargeCents, effective: 'now' };
    }

    return {
        ok: true,
        subscription: onPlan(sub, sub.planId, newPlanId),
        chargeCents: 0,
        effective: 'renewal',
    };
}
