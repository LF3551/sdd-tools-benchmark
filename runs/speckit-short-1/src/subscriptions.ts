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
    /** Plan that takes over at the next renewal (a waiting downgrade). */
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
    const plan = requirePlan(plans, sub.planId);
    return plan.priceCents * sub.seats;
}

export interface RenewalResult {
    subscription: Subscription;
    chargeCents: number;
}

/** Starts the next billing period, applying a waiting plan change. Cancelled subscriptions do not renew. */
export function renew(sub: Subscription, plans: Plan[]): RenewalResult {
    if (sub.status === 'cancelled') throw new Error('Cannot renew a cancelled subscription');
    const planId = sub.pendingPlanId ?? sub.planId;
    const plan = requirePlan(plans, planId);
    if (sub.pendingPlanId !== undefined) requireSeatsFit(sub, plan);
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

/**
 * Moves a subscription to another plan on `today`.
 * An upgrade applies at once and `chargeCents` is the prorated difference. A downgrade is stored in
 * `pendingPlanId` for `renew` and costs nothing now. A trial switches at once for nothing.
 * Picking the current plan drops a waiting change. Throws if the change is not allowed.
 */
export function changePlan(sub: Subscription, newPlanId: string, today: string, plans: Plan[]): RenewalResult {
    if (!isIsoDate(today)) throw new Error(`Invalid date: ${today}`);
    if (sub.status === 'cancelled') throw new Error('Cannot change the plan of a cancelled subscription');
    if (sub.status === 'past_due') throw new Error('Cannot change the plan while the subscription is past due');
    if (sub.status !== 'trialing' && (today < sub.periodStart || today >= sub.periodEnd)) {
        throw new Error(`Date ${today} is outside the current period`);
    }
    const current = requirePlan(plans, sub.planId);
    const next = requirePlan(plans, newPlanId);

    const unchanged: Subscription = { ...sub };
    delete unchanged.pendingPlanId;
    if (next.id === current.id) {
        if (sub.pendingPlanId === undefined) throw new Error(`Already on plan: ${newPlanId}`);
        return { subscription: unchanged, chargeCents: 0 };
    }
    requireSeatsFit(sub, next);

    const switched: Subscription = { ...unchanged, planId: next.id };
    if (sub.status === 'trialing') return { subscription: switched, chargeCents: 0 };
    if (isDowngrade(current, next)) {
        return { subscription: { ...sub, pendingPlanId: next.id }, chargeCents: 0 };
    }
    return { subscription: switched, chargeCents: proratedDifference(sub, current, next, today) };
}

const PERIODS_PER_YEAR: Record<Interval, number> = { month: 12, year: 1 };

function yearlyCents(plan: Plan): number {
    return plan.priceCents * PERIODS_PER_YEAR[plan.interval];
}

/** Cheaper per year, or leaving annual billing (that year is already paid for). */
function isDowngrade(current: Plan, next: Plan): boolean {
    const leavesAnnual = current.interval === 'year' && next.interval === 'month';
    return leavesAnnual || yearlyCents(next) < yearlyCents(current);
}

/**
 * Price difference for the days left, today included. Both prices are expressed for the length of
 * the current period, which after a monthly-to-annual upgrade differs from the plan's interval.
 */
function proratedDifference(sub: Subscription, current: Plan, next: Plan, today: string): number {
    const periodDays = daysBetween(sub.periodStart, sub.periodEnd);
    const periodInterval: Interval = periodDays > 31 ? 'year' : 'month';
    const yearlyDifference = (yearlyCents(next) - yearlyCents(current)) * sub.seats;
    return Math.round(
        (yearlyDifference * daysBetween(today, sub.periodEnd)) / (PERIODS_PER_YEAR[periodInterval] * periodDays),
    );
}

function requirePlan(plans: Plan[], planId: string): Plan {
    const plan = findPlan(plans, planId);
    if (!plan) throw new Error(`Unknown plan: ${planId}`);
    return plan;
}

function requireSeatsFit(sub: Subscription, plan: Plan): void {
    if (sub.seats > plan.maxSeats) {
        throw new Error(`Plan ${plan.id} allows ${plan.maxSeats} seats, the subscription has ${sub.seats}`);
    }
}

/** True for a real calendar date written as YYYY-MM-DD. */
function isIsoDate(value: string): boolean {
    const time = Date.parse(`${value}T00:00:00Z`);
    return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value;
}
