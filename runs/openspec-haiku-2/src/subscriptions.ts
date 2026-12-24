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
    /** A plan change waiting for the renewal. At most one at a time. */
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

/** Copy of the subscription without a pending change. */
function withoutPending(sub: Subscription): Subscription {
    const { pendingPlanId: _pending, ...rest } = sub;
    return rest;
}

/** Starts the next billing period. Cancelled subscriptions do not renew. A pending change is applied here. */
export function renew(sub: Subscription, plans: Plan[]): RenewalResult {
    if (sub.status === 'cancelled') throw new Error('Cannot renew a cancelled subscription');
    const current = findPlan(plans, sub.planId);
    if (!current) throw new Error(`Unknown plan: ${sub.planId}`);
    let plan = current;
    if (sub.pendingPlanId !== undefined) {
        const pending = findPlan(plans, sub.pendingPlanId);
        if (!pending) throw new Error(`Unknown plan: ${sub.pendingPlanId}`);
        plan = pending;
    }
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

/**
 * Prorated charge for an upgrade: price difference per seat × seats × unused days ÷ period days,
 * rounded to the nearest cent, halves up. Unused days include `today`.
 */
function prorateUpgrade(sub: Subscription, oldPriceCents: number, newPriceCents: number, today: string): number {
    const periodDays = daysBetween(sub.periodStart, sub.periodEnd);
    const unusedDays = Math.min(Math.max(daysBetween(today, sub.periodEnd), 0), periodDays);
    const numerator = (newPriceCents - oldPriceCents) * sub.seats * unusedDays;
    // floor(x + 1/2) for x = numerator / periodDays, computed on integers
    return Math.floor((2 * numerator + periodDays) / (2 * periodDays));
}

/**
 * Moves a subscription to another plan. Returns a new subscription; the input is not modified.
 * Upgrades on the same interval apply now with a prorated charge. Downgrades and interval switches
 * are scheduled for the renewal. Trials change for free and immediately.
 */
export function changePlan(sub: Subscription, newPlanId: string, today: string, plans: Plan[]): ChangeResult {
    const target = findPlan(plans, newPlanId);
    if (!target) return { ok: false, reason: 'unknown_plan' };
    if (sub.status === 'cancelled' || sub.status === 'past_due') return { ok: false, reason: 'not_allowed' };

    if (sub.pendingPlanId === newPlanId) return { ok: false, reason: 'same_plan' };
    if (newPlanId === sub.planId) {
        if (sub.pendingPlanId === undefined) return { ok: false, reason: 'same_plan' };
        // Asking for the current plan while a change is pending cancels the pending change.
        return { ok: true, subscription: withoutPending(sub), chargeCents: 0, effective: 'now' };
    }

    if (sub.seats > target.maxSeats) return { ok: false, reason: 'too_many_seats' };

    if (sub.status === 'trialing') {
        return {
            ok: true,
            subscription: { ...withoutPending(sub), planId: newPlanId },
            chargeCents: 0,
            effective: 'now',
        };
    }

    const current = findPlan(plans, sub.planId);
    if (!current) throw new Error(`Unknown plan: ${sub.planId}`);

    if (current.interval === target.interval && target.priceCents > current.priceCents) {
        return {
            ok: true,
            subscription: { ...withoutPending(sub), planId: newPlanId },
            chargeCents: prorateUpgrade(sub, current.priceCents, target.priceCents, today),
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
