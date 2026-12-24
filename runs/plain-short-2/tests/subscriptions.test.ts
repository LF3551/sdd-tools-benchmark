import { describe, expect, it } from 'vitest';
import { PLANS, changePlan, daysBetween, nextPeriodStart, periodCharge, renew, type Subscription } from '../src/subscriptions';

const sub: Subscription = {
    id: 'sub_1',
    customerId: 'cus_1',
    planId: 'team-month',
    status: 'active',
    seats: 4,
    periodStart: '2026-03-01',
    periodEnd: '2026-04-01',
};

describe('subscriptions', () => {
    it('counts whole days', () => {
        expect(daysBetween('2026-03-01', '2026-04-01')).toBe(31);
    });

    it('moves to the next period', () => {
        expect(nextPeriodStart('2026-01-31', 'year')).toBe('2027-01-31');
        expect(nextPeriodStart('2026-03-01', 'month')).toBe('2026-04-01');
    });

    it('charges price times seats', () => {
        expect(periodCharge(sub, PLANS)).toBe(9600);
    });

    it('renews an active subscription', () => {
        const { subscription, chargeCents } = renew(sub, PLANS);
        expect(subscription.periodStart).toBe('2026-04-01');
        expect(subscription.periodEnd).toBe('2026-05-01');
        expect(chargeCents).toBe(9600);
    });

    it('does not renew a cancelled subscription', () => {
        expect(() => renew({ ...sub, status: 'cancelled' }, PLANS)).toThrow('cancelled');
    });
});

describe('changePlan', () => {
    // March has 31 days; on the 17th, 15 of them are left.
    const today = '2026-03-17';

    it('applies an upgrade at once and charges the prorated difference', () => {
        const result = changePlan(sub, 'business-month', today, PLANS);
        expect(result.subscription).toEqual({ ...sub, planId: 'business-month' });
        // (4900 - 2400) * 4 * 15 / 31 = 4838.7
        expect(result.chargeCents).toBe(4839);
    });

    it('charges the whole difference on the first day and one day of it on the last', () => {
        expect(changePlan(sub, 'business-month', '2026-03-01', PLANS).chargeCents).toBe(10000);
        expect(changePlan(sub, 'business-month', '2026-03-31', PLANS).chargeCents).toBe(323);
    });

    it('keeps a downgrade waiting until renewal', () => {
        const result = changePlan({ ...sub, seats: 3 }, 'starter-month', today, PLANS);
        expect(result).toEqual({
            subscription: { ...sub, seats: 3, pendingPlanId: 'starter-month' },
            chargeCents: 0,
        });
        const renewed = renew(result.subscription, PLANS);
        expect(renewed.subscription.planId).toBe('starter-month');
        expect(renewed.subscription).not.toHaveProperty('pendingPlanId');
        expect(renewed.chargeCents).toBe(2700);
    });

    it('waits for renewal when the interval changes, then uses the new interval', () => {
        const result = changePlan(sub, 'business-year', today, PLANS);
        expect(result.subscription.planId).toBe('team-month');
        expect(result.chargeCents).toBe(0);
        const renewed = renew(result.subscription, PLANS);
        expect(renewed.subscription.periodEnd).toBe('2027-04-01');
        expect(renewed.chargeCents).toBe(196000);
    });

    it('waits for renewal when the price is the same', () => {
        const plans = [...PLANS, { ...PLANS[1]!, id: 'team-alt' }];
        expect(changePlan(sub, 'team-alt', today, plans).subscription.pendingPlanId).toBe('team-alt');
    });

    it('drops a waiting change on an upgrade or on a return to the current plan', () => {
        const waiting: Subscription = { ...sub, seats: 3, pendingPlanId: 'starter-month' };
        expect(changePlan(waiting, 'business-month', today, PLANS).subscription).not.toHaveProperty('pendingPlanId');
        expect(changePlan(waiting, 'team-month', today, PLANS)).toEqual({
            subscription: { ...sub, seats: 3 },
            chargeCents: 0,
        });
        expect(waiting.pendingPlanId).toBe('starter-month');
    });

    it('switches a trial at once for free, in both directions', () => {
        const trial: Subscription = { ...sub, seats: 3, status: 'trialing', trialEnd: '2026-04-01' };
        for (const id of ['business-month', 'starter-month']) {
            expect(changePlan(trial, id, today, PLANS)).toEqual({
                subscription: { ...trial, planId: id },
                chargeCents: 0,
            });
        }
    });

    it('lets a past due subscription downgrade but not upgrade', () => {
        const late: Subscription = { ...sub, seats: 3, status: 'past_due' };
        expect(changePlan(late, 'starter-month', today, PLANS).subscription.pendingPlanId).toBe('starter-month');
        expect(() => changePlan(late, 'business-month', today, PLANS)).toThrow('past due');
    });

    it('rejects a plan with too few seats and allows exactly the limit', () => {
        expect(() => changePlan(sub, 'starter-month', today, PLANS)).toThrow('at most 3 seats');
        expect(changePlan({ ...sub, seats: 3 }, 'starter-month', today, PLANS).chargeCents).toBe(0);
    });

    it('rejects dates outside the current period', () => {
        for (const date of ['2026-02-28', '2026-04-01', 'soon']) {
            expect(() => changePlan(sub, 'business-month', date, PLANS)).toThrow('outside the current period');
        }
    });

    it('rejects cancelled subscriptions and unknown plans', () => {
        expect(() => changePlan({ ...sub, status: 'cancelled' }, 'business-month', today, PLANS)).toThrow('cancelled');
        expect(() => changePlan(sub, 'nope', today, PLANS)).toThrow('Unknown plan: nope');
        expect(() => changePlan({ ...sub, planId: 'gone' }, 'team-month', today, PLANS)).toThrow('Unknown plan: gone');
        expect(() => renew({ ...sub, pendingPlanId: 'gone' }, PLANS)).toThrow('Unknown plan: gone');
    });
});
