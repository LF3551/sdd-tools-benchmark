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

const PERIODS_PER_YEAR: Record<Interval, number> = { month: 12, year: 1 };

/** Price per seat for a year, so that monthly and yearly plans can be compared. */
function yearlyPrice(plan: Plan): number {
    return plan.priceCents * PERIODS_PER_YEAR[plan.interval];
}

/**
 * Moves a subscription to another plan. An upgrade applies at once and charges the prorated
 * difference for the rest of the period. Anything else waits for renewal, without a refund.
 * Asking for the current plan withdraws a waiting change.
 */
export function changePlan(sub: Subscription, newPlanId: string, today: string, plans: Plan[]): RenewalResult {
    if (sub.status === 'cancelled') throw new Error('Cannot change the plan of a cancelled subscription');
    const current = findPlan(plans, sub.planId);
    if (!current) throw new Error(`Unknown plan: ${sub.planId}`);
    const next = findPlan(plans, newPlanId);
    if (!next) throw new Error(`Unknown plan: ${newPlanId}`);

    const unchanged: Subscription = { ...sub };
    delete unchanged.pendingPlanId;
    if (next.id === current.id) {
        if (!sub.pendingPlanId) throw new Error(`Already on plan: ${newPlanId}`);
        return { subscription: unchanged, chargeCents: 0 };
    }
    if (sub.seats > next.maxSeats) throw new Error(`Plan ${newPlanId} allows at most ${next.maxSeats} seats`);

    const switched: Subscription = { ...unchanged, planId: next.id };
    if (sub.status === 'trialing') return { subscription: switched, chargeCents: 0 };

    const yearlyDifference = yearlyPrice(next) - yearlyPrice(current);
    if (yearlyDifference <= 0) return { subscription: { ...sub, pendingPlanId: next.id }, chargeCents: 0 };

    if (sub.status === 'past_due') throw new Error('Cannot upgrade a past due subscription');
    const periodDays = daysBetween(sub.periodStart, sub.periodEnd);
    const remainingDays = daysBetween(today, sub.periodEnd);
    // Written so that an unreadable date (NaN) is rejected too.
    if (!(remainingDays > 0 && remainingDays <= periodDays)) {
        throw new Error(`Date ${today} is outside the current period`);
    }
    const chargeCents = Math.round(
        (yearlyDifference * sub.seats * remainingDays) / (periodDays * PERIODS_PER_YEAR[current.interval]),
    );
    return { subscription: switched, chargeCents };
}
