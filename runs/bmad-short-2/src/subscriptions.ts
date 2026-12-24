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

/** Starts the next billing period. Cancelled subscriptions do not renew. A waiting plan change applies here. */
export function renew(sub: Subscription, plans: Plan[]): RenewalResult {
    if (sub.status === 'cancelled') throw new Error('Cannot renew a cancelled subscription');
    const planId = sub.pendingPlanId ?? sub.planId;
    const plan = findPlan(plans, planId);
    if (!plan) throw new Error(`Unknown plan: ${planId}`);
    if (sub.pendingPlanId !== undefined) assertSeatsFit(sub.seats, plan);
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

function assertSeatsFit(seats: number, plan: Plan): void {
    if (seats > plan.maxSeats) throw new Error(`Plan ${plan.id} allows at most ${plan.maxSeats} seats`);
}

/** True only for a real calendar date written as YYYY-MM-DD. */
function isIsoDate(value: string): boolean {
    const time = Date.parse(value);
    return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value;
}

function yearlyPriceCents(plan: Plan): number {
    return plan.interval === 'month' ? plan.priceCents * 12 : plan.priceCents;
}

export interface PlanChangeResult {
    subscription: Subscription;
    /** Amount to charge now, in cents. Never negative. */
    chargeCents: number;
}

/**
 * Moves a subscription to another plan in the middle of a billing period.
 *
 * An upgrade (higher price per year) applies at once and charges the prorated difference. From a monthly to an
 * annual plan, a new annual period starts today, less the unused part of the month. A downgrade, and any move
 * from an annual to a monthly plan, waits for the renewal. We never refund. A trial changes at once for free.
 * Asking for the current plan drops a waiting change.
 */
export function changePlan(sub: Subscription, newPlanId: string, today: string, plans: Plan[]): PlanChangeResult {
    if (sub.status === 'cancelled' || sub.status === 'past_due') {
        throw new Error(`Cannot change the plan of a ${sub.status} subscription`);
    }
    if (!isIsoDate(today)) throw new Error(`Invalid date: ${today}`);
    if (today < sub.periodStart || today >= sub.periodEnd) {
        throw new Error(`Date ${today} is outside the current billing period`);
    }

    const subscription: Subscription = { ...sub };
    delete subscription.pendingPlanId;

    if (newPlanId === sub.planId) {
        if (sub.pendingPlanId === undefined) throw new Error(`Already on plan: ${newPlanId}`);
        return { subscription, chargeCents: 0 };
    }

    const next = findPlan(plans, newPlanId);
    if (!next) throw new Error(`Unknown plan: ${newPlanId}`);
    assertSeatsFit(sub.seats, next);

    if (sub.status === 'trialing') {
        subscription.planId = next.id;
        return { subscription, chargeCents: 0 };
    }

    const current = findPlan(plans, sub.planId);
    if (!current) throw new Error(`Unknown plan: ${sub.planId}`);
    const isUpgrade = yearlyPriceCents(next) > yearlyPriceCents(current);
    if (!isUpgrade || (current.interval === 'year' && next.interval === 'month')) {
        subscription.pendingPlanId = next.id;
        return { subscription, chargeCents: 0 };
    }

    const daysLeft = daysBetween(today, sub.periodEnd);
    const daysInPeriod = daysBetween(sub.periodStart, sub.periodEnd);
    const unused = (priceCents: number) => (priceCents * sub.seats * daysLeft) / daysInPeriod;
    subscription.planId = next.id;

    if (current.interval === next.interval) {
        return { subscription, chargeCents: Math.round(unused(next.priceCents - current.priceCents)) };
    }

    subscription.periodStart = today;
    subscription.periodEnd = nextPeriodStart(today, next.interval);
    return { subscription, chargeCents: Math.round(next.priceCents * sub.seats - unused(current.priceCents)) };
}
