import { describe, expect, it } from 'vitest';
import { PLANS, changePlan, renew, type Plan, type Subscription } from '../src/subscriptions';

const base: Subscription = {
    id: 'sub_1',
    customerId: 'cus_1',
    planId: 'team-month',
    status: 'active',
    seats: 4,
    periodStart: '2026-03-01',
    periodEnd: '2026-04-01',
};

const trialing: Subscription = {
    ...base,
    status: 'trialing',
    trialEnd: '2026-03-20',
};

// Small plans with exact cent values, so rounding can be checked by hand.
const TEST_PLANS: Plan[] = [
    { id: 'low-month', name: 'Low', priceCents: 100, interval: 'month', maxSeats: 10 },
    { id: 'high-month', name: 'High', priceCents: 101, interval: 'month', maxSeats: 10 },
    { id: 'same-month', name: 'Same', priceCents: 101, interval: 'month', maxSeats: 10 },
];

describe('changePlan: refusals', () => {
    it('refuses an unknown plan', () => {
        expect(changePlan(base, 'nope', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'unknown_plan' });
    });

    it('refuses cancelled and past-due subscriptions', () => {
        const cancelled = { ...base, status: 'cancelled' as const };
        const pastDue = { ...base, status: 'past_due' as const };
        expect(changePlan(cancelled, 'business-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'not_allowed' });
        expect(changePlan(pastDue, 'business-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'not_allowed' });
    });

    it('refuses the current plan when nothing is pending', () => {
        expect(changePlan(base, 'team-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'same_plan' });
    });

    it('refuses the plan that is already pending', () => {
        const pending = { ...base, pendingPlanId: 'starter-month' };
        expect(changePlan(pending, 'starter-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'same_plan' });
    });

    it('refuses a plan that cannot hold the seats, for scheduled and immediate changes', () => {
        // 4 seats do not fit on Starter (3 seats). Starter is a downgrade, so it is scheduled.
        expect(changePlan(base, 'starter-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'too_many_seats' });
        // Team (annual) is an interval switch with 25 seats, so it is scheduled; 4 seats fit.
        expect(changePlan(base, 'team-year', '2026-03-16', PLANS).ok).toBe(true);
        const fiveSeats = { ...base, seats: 30 };
        expect(changePlan(fiveSeats, 'business-month', '2026-03-16', PLANS).ok).toBe(true);
        expect(changePlan(fiveSeats, 'team-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'same_plan' });
        expect(changePlan(fiveSeats, 'team-year', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'too_many_seats' });
    });

    it('refuses too many seats during a trial', () => {
        const big = { ...trialing, seats: 30 };
        expect(changePlan(big, 'starter-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'too_many_seats' });
    });

    it('reports the first refusal in the order unknown_plan, not_allowed, same_plan, too_many_seats', () => {
        const cancelledUnknown = { ...base, status: 'cancelled' as const };
        expect(changePlan(cancelledUnknown, 'nope', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'unknown_plan' });

        const cancelledSame = { ...base, status: 'cancelled' as const };
        expect(changePlan(cancelledSame, 'team-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'not_allowed' });

        const sameTooBig = { ...base, planId: 'starter-month', seats: 4 };
        expect(changePlan(sameTooBig, 'starter-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'same_plan' });

        const pastDueTooBig = { ...base, status: 'past_due' as const };
        expect(changePlan(pastDueTooBig, 'starter-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'not_allowed' });
    });
});

describe('changePlan: upgrades', () => {
    it('charges the prorated difference for the unused days, including today', () => {
        // (4900 - 2400) * 4 seats * 16 unused days (16 to 31 March inclusive) / 31 days = 5161.29 -> 5161
        const result = changePlan(base, 'business-month', '2026-03-16', PLANS);
        expect(result).toEqual({
            ok: true,
            subscription: { ...base, planId: 'business-month' },
            chargeCents: 5161,
            effective: 'now',
        });
    });

    it('charges the full difference on the first day of the period', () => {
        const result = changePlan(base, 'business-month', '2026-03-01', PLANS);
        expect(result.ok && result.chargeCents).toBe((4900 - 2400) * 4);
    });

    it('rounds an exact half cent up', () => {
        // Period 2026-04-01 to 2026-05-01 is 30 days. (101 - 100) * 1 seat * 15 unused days / 30 = 0.5 -> 1
        const sub: Subscription = { ...base, planId: 'low-month', seats: 1, periodStart: '2026-04-01', periodEnd: '2026-05-01' };
        const result = changePlan(sub, 'high-month', '2026-04-16', TEST_PLANS);
        expect(result.ok && result.chargeCents).toBe(1);
    });

    it('rounds below the half cent down', () => {
        // 14 unused days: 1 * 14 / 30 = 0.4667 -> 0
        const sub: Subscription = { ...base, planId: 'low-month', seats: 1, periodStart: '2026-04-01', periodEnd: '2026-05-01' };
        const result = changePlan(sub, 'high-month', '2026-04-17', TEST_PLANS);
        expect(result.ok && result.chargeCents).toBe(0);
    });

    it('keeps the period dates and removes a pending change', () => {
        const pending = { ...base, pendingPlanId: 'starter-month' };
        const result = changePlan(pending, 'business-month', '2026-03-16', PLANS);
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        expect(result.subscription.periodStart).toBe('2026-03-01');
        expect(result.subscription.periodEnd).toBe('2026-04-01');
        expect(result.subscription.pendingPlanId).toBeUndefined();
        expect('pendingPlanId' in result.subscription).toBe(false);
    });
});

describe('changePlan: scheduled changes', () => {
    it('schedules a downgrade without a charge', () => {
        // Starter allows 3 seats, so the subscription needs 3 seats here.
        const three = { ...base, seats: 3 };
        expect(changePlan(three, 'starter-month', '2026-03-16', PLANS)).toEqual({
            ok: true,
            subscription: { ...three, pendingPlanId: 'starter-month' },
            chargeCents: 0,
            effective: 'renewal',
        });
    });

    it('schedules a move to a plan with the same price on the same interval', () => {
        const sub: Subscription = { ...base, planId: 'high-month', seats: 1, periodStart: '2026-04-01', periodEnd: '2026-05-01' };
        const equal = changePlan(sub, 'same-month', '2026-04-16', TEST_PLANS);
        expect(equal).toEqual({
            ok: true,
            subscription: { ...sub, pendingPlanId: 'same-month' },
            chargeCents: 0,
            effective: 'renewal',
        });
    });

    it('schedules a monthly to annual switch even when the price is higher', () => {
        const result = changePlan(base, 'business-year', '2026-03-16', PLANS);
        expect(result).toEqual({
            ok: true,
            subscription: { ...base, pendingPlanId: 'business-year' },
            chargeCents: 0,
            effective: 'renewal',
        });
    });

    it('schedules an annual to monthly switch', () => {
        const annual = { ...base, planId: 'team-year', periodEnd: '2027-03-01' };
        const result = changePlan(annual, 'business-month', '2026-03-16', PLANS);
        expect(result).toEqual({
            ok: true,
            subscription: { ...annual, pendingPlanId: 'business-month' },
            chargeCents: 0,
            effective: 'renewal',
        });
    });

    it('replaces an existing pending change with the new one', () => {
        const pending = { ...base, pendingPlanId: 'starter-month', seats: 3 };
        const result = changePlan(pending, 'team-year', '2026-03-16', PLANS);
        expect(result).toEqual({
            ok: true,
            subscription: { ...pending, pendingPlanId: 'team-year' },
            chargeCents: 0,
            effective: 'renewal',
        });
    });

    it('cancels a pending change when the current plan is asked for', () => {
        const pending = { ...base, pendingPlanId: 'team-year' };
        expect(changePlan(pending, 'team-month', '2026-03-16', PLANS)).toEqual({
            ok: true,
            subscription: base,
            chargeCents: 0,
            effective: 'now',
        });
    });
});

describe('changePlan: trials', () => {
    it('applies any change at once and at no cost, in either direction and interval', () => {
        const up = changePlan(trialing, 'business-year', '2026-03-16', PLANS);
        expect(up).toEqual({
            ok: true,
            subscription: { ...trialing, planId: 'business-year' },
            chargeCents: 0,
            effective: 'now',
        });

        const three = { ...trialing, seats: 3 };
        const down = changePlan(three, 'starter-month', '2026-03-16', PLANS);
        expect(down).toEqual({
            ok: true,
            subscription: { ...three, planId: 'starter-month' },
            chargeCents: 0,
            effective: 'now',
        });
    });

    it('keeps the trial end and the period dates', () => {
        const result = changePlan(trialing, 'business-month', '2026-03-16', PLANS);
        if (!result.ok) throw new Error('expected ok');
        expect(result.subscription.trialEnd).toBe('2026-03-20');
        expect(result.subscription.periodStart).toBe('2026-03-01');
        expect(result.subscription.periodEnd).toBe('2026-04-01');
        expect(result.subscription.status).toBe('trialing');
    });
});

describe('changePlan: immutability', () => {
    it('does not modify the subscription it was given', () => {
        const pending = { ...base, pendingPlanId: 'starter-month', seats: 3 };
        const snapshot = JSON.parse(JSON.stringify(pending));
        changePlan(pending, 'business-month', '2026-03-16', PLANS);
        changePlan(pending, 'team-year', '2026-03-16', PLANS);
        changePlan(pending, 'team-month', '2026-03-16', PLANS);
        expect(pending).toEqual(snapshot);
    });
});

describe('renew with a pending change', () => {
    it('moves to the pending plan and charges its price', () => {
        const pending = { ...base, seats: 3, pendingPlanId: 'starter-month' };
        const { subscription, chargeCents } = renew(pending, PLANS);
        expect(subscription.planId).toBe('starter-month');
        expect(subscription.periodStart).toBe('2026-04-01');
        expect(subscription.periodEnd).toBe('2026-05-01');
        expect(subscription.pendingPlanId).toBeUndefined();
        expect('pendingPlanId' in subscription).toBe(false);
        expect(chargeCents).toBe(900 * 3);
    });

    it('follows the interval of the pending plan', () => {
        const pending = { ...base, pendingPlanId: 'team-year' };
        const { subscription, chargeCents } = renew(pending, PLANS);
        expect(subscription.periodStart).toBe('2026-04-01');
        expect(subscription.periodEnd).toBe('2027-04-01');
        expect(chargeCents).toBe(24000 * 4);
    });

    it('does not modify the subscription it was given', () => {
        const pending = { ...base, pendingPlanId: 'starter-month', seats: 3 };
        renew(pending, PLANS);
        expect(pending.pendingPlanId).toBe('starter-month');
        expect(pending.planId).toBe('team-month');
    });
});
