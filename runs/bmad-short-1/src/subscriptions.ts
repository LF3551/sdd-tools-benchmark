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
    /** Plan that replaces planId at the next renewal. */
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

export interface PlanChangeResult {
    subscription: Subscription;
    /** Amount to charge now. Never negative: we do not refund. */
    chargeCents: number;
}

function isIsoDate(value: string): boolean {
    const time = Date.parse(`${value}T00:00:00Z`);
    return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value;
}

/** Price per seat for a year, so that monthly and annual plans can be compared. */
function yearlyPriceCents(plan: Plan): number {
    return plan.interval === 'month' ? plan.priceCents * 12 : plan.priceCents;
}

/**
 * Changes the plan in the middle of a billing period.
 *
 * An upgrade (higher price per year) applies today. A move from monthly to annual starts a new
 * period today and credits the unused part of the old one. Everything else, including any move
 * from annual to monthly, waits for the renewal. Asking for the current plan drops a waiting change.
 * While past due, an upgrade is refused; a change that waits for the renewal is still accepted.
 */
export function changePlan(sub: Subscription, newPlanId: string, today: string, plans: Plan[]): PlanChangeResult {
    if (sub.status === 'cancelled') throw new Error('Cannot change the plan of a cancelled subscription');
    const oldPlan = findPlan(plans, sub.planId);
    if (!oldPlan) throw new Error(`Unknown plan: ${sub.planId}`);
    const newPlan = findPlan(plans, newPlanId);
    if (!newPlan) throw new Error(`Unknown plan: ${newPlanId}`);
    if (!isIsoDate(today) || today < sub.periodStart || today >= sub.periodEnd) {
        throw new Error(`Date is not in the current billing period: ${today}`);
    }
    if (sub.seats > newPlan.maxSeats) {
        throw new Error(`Plan ${newPlan.id} allows at most ${newPlan.maxSeats} seats`);
    }

    const subscription: Subscription = { ...sub };
    delete subscription.pendingPlanId;
    if (newPlan.id === oldPlan.id) return { subscription, chargeCents: 0 };

    const annualToMonthly = oldPlan.interval === 'year' && newPlan.interval === 'month';
    if (annualToMonthly || yearlyPriceCents(newPlan) <= yearlyPriceCents(oldPlan)) {
        subscription.pendingPlanId = newPlan.id;
        return { subscription, chargeCents: 0 };
    }

    if (sub.status === 'past_due') throw new Error('Cannot upgrade a past due subscription');
    subscription.planId = newPlan.id;
    // Nothing is paid during a trial, so there is nothing to prorate.
    if (sub.status === 'trialing') return { subscription, chargeCents: 0 };

    const unused = daysBetween(today, sub.periodEnd) / daysBetween(sub.periodStart, sub.periodEnd);
    if (newPlan.interval === oldPlan.interval) {
        const difference = (newPlan.priceCents - oldPlan.priceCents) * sub.seats;
        return { subscription, chargeCents: Math.round(difference * unused) };
    }
    subscription.periodStart = today;
    subscription.periodEnd = nextPeriodStart(today, newPlan.interval);
    const credit = Math.round(oldPlan.priceCents * sub.seats * unused);
    return { subscription, chargeCents: newPlan.priceCents * sub.seats - credit };
}

export interface RenewalResult {
    subscription: Subscription;
    chargeCents: number;
}

/** Starts the next billing period and applies a waiting plan change. Cancelled subscriptions do not renew. */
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
