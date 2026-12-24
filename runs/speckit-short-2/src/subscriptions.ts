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
    /** Plan that takes effect at the next renewal. */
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

/** The plan with this id, or `undefined` when there is none. */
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

function requirePlan(plans: Plan[], planId: string): Plan {
    const plan = findPlan(plans, planId);
    if (!plan) throw new Error(`Unknown plan: ${planId}`);
    return plan;
}

/** What one full period costs for this subscription. */
export function periodCharge(sub: Subscription, plans: Plan[]): number {
    return requirePlan(plans, sub.planId).priceCents * sub.seats;
}

/** Price of one seat per month, so that monthly and annual plans can be compared. */
function monthlyPrice(plan: Plan): number {
    return plan.interval === 'year' ? plan.priceCents / 12 : plan.priceCents;
}

function assertSeatsFit(seats: number, plan: Plan): void {
    if (seats > plan.maxSeats) throw new Error(`Plan ${plan.id} allows at most ${plan.maxSeats} seats`);
}

function assertDateInPeriod(today: string, sub: Subscription): void {
    // Date rolls impossible days over (30 February), so the value must survive a round trip.
    const time = Date.parse(`${today}T00:00:00Z`);
    if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== today) {
        throw new Error(`Invalid date: ${today}`);
    }
    // On periodEnd the renewal is due first.
    if (today < sub.periodStart || today >= sub.periodEnd) {
        throw new Error(`Date ${today} is outside the current period`);
    }
}

export interface RenewalResult {
    subscription: Subscription;
    chargeCents: number;
}

/** The subscription after a plan change request and the amount to charge now. */
export type PlanChangeResult = RenewalResult;

/** Starts the next billing period, applying any waiting plan change. Cancelled subscriptions do not renew. */
export function renew(sub: Subscription, plans: Plan[]): RenewalResult {
    if (sub.status === 'cancelled') throw new Error('Cannot renew a cancelled subscription');
    const plan = requirePlan(plans, sub.pendingPlanId ?? sub.planId);
    // Seats were checked when the change was requested, but may have grown since.
    if (sub.pendingPlanId) assertSeatsFit(sub.seats, plan);
    const subscription: Subscription = {
        ...sub,
        planId: plan.id,
        status: sub.status === 'trialing' ? 'active' : sub.status,
        periodStart: sub.periodEnd,
        periodEnd: nextPeriodStart(sub.periodEnd, plan.interval),
    };
    delete subscription.trialEnd;
    delete subscription.pendingPlanId;
    return { subscription, chargeCents: periodCharge(subscription, plans) };
}

/**
 * Moves a subscription to another plan. Upgrades apply at once and are charged pro rata,
 * counting `today` as a day on the new plan. Other changes wait for renewal; nothing is refunded.
 */
export function changePlan(sub: Subscription, newPlanId: string, today: string, plans: Plan[]): PlanChangeResult {
    if (sub.status === 'cancelled') throw new Error('Cannot change the plan of a cancelled subscription');
    assertDateInPeriod(today, sub);
    const current = requirePlan(plans, sub.planId);
    const next = requirePlan(plans, newPlanId);
    if (next.id === current.id) {
        // Asking for the current plan withdraws a waiting change.
        if (!sub.pendingPlanId) throw new Error(`Already on plan: ${next.id}`);
        const kept: Subscription = { ...sub };
        delete kept.pendingPlanId;
        return { subscription: kept, chargeCents: 0 };
    }
    assertSeatsFit(sub.seats, next);

    const trialing = sub.status === 'trialing';
    // Nothing is paid during a trial. Otherwise a shorter interval would forfeit prepaid time.
    const shortensPaidPeriod = !trialing && current.interval === 'year' && next.interval === 'month';
    const upgrade = monthlyPrice(next) > monthlyPrice(current) && !shortensPaidPeriod;
    if (!upgrade) return { subscription: { ...sub, pendingPlanId: next.id }, chargeCents: 0 };
    if (sub.status === 'past_due') throw new Error('Cannot upgrade a past due subscription');

    const subscription: Subscription = { ...sub, planId: next.id };
    delete subscription.pendingPlanId;
    if (trialing) return { subscription, chargeCents: 0 };

    const total = daysBetween(sub.periodStart, sub.periodEnd);
    const remaining = daysBetween(today, sub.periodEnd);
    const unusedCents = current.priceCents * sub.seats * remaining;
    let newCents = next.priceCents * sub.seats * remaining;
    // An annual price cannot be spread over a monthly period, so a new year starts today.
    if (next.interval !== current.interval) {
        subscription.periodStart = today;
        subscription.periodEnd = nextPeriodStart(today, next.interval);
        newCents = next.priceCents * sub.seats * total;
    }
    // Divide last so that the amount is rounded only once.
    return { subscription, chargeCents: Math.round((newCents - unusedCents) / total) };
}
