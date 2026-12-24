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

/** Starts the next billing period. Cancelled subscriptions do not renew. */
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

/** Price difference for the days from `today` to the end of the period, rounded half up. */
function upgradeCharge(sub: Subscription, perSeatDiffCents: number, today: string): number {
    const unused = daysBetween(today, sub.periodEnd);
    const total = daysBetween(sub.periodStart, sub.periodEnd);
    // Math.round is half up here: the value is never negative.
    return Math.round((perSeatDiffCents * sub.seats * unused) / total);
}

/** Moves a subscription to another plan, now or at the renewal. `today` is inside the current period. */
export function changePlan(sub: Subscription, newPlanId: string, today: string, plans: Plan[]): ChangeResult {
    const current = findPlan(plans, sub.planId);
    const next = findPlan(plans, newPlanId);
    if (!current || !next) return { ok: false, reason: 'unknown_plan' };
    if (sub.status === 'cancelled' || sub.status === 'past_due') return { ok: false, reason: 'not_allowed' };
    if (newPlanId === (sub.pendingPlanId ?? sub.planId)) return { ok: false, reason: 'same_plan' };
    if (sub.seats > next.maxSeats) return { ok: false, reason: 'too_many_seats' };

    const subscription: Subscription = { ...sub };
    delete subscription.pendingPlanId;

    // Asking for the current plan only drops the pending change.
    if (newPlanId === sub.planId) return { ok: true, subscription, chargeCents: 0, effective: 'now' };

    if (sub.status === 'trialing') {
        subscription.planId = newPlanId;
        return { ok: true, subscription, chargeCents: 0, effective: 'now' };
    }

    if (next.interval === current.interval && next.priceCents > current.priceCents) {
        subscription.planId = newPlanId;
        const chargeCents = upgradeCharge(sub, next.priceCents - current.priceCents, today);
        return { ok: true, subscription, chargeCents, effective: 'now' };
    }

    subscription.pendingPlanId = newPlanId;
    return { ok: true, subscription, chargeCents: 0, effective: 'renewal' };
}
