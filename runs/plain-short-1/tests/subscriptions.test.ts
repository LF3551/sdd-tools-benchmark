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
    // March has 31 days; from the 17th there are 15 left, the 17th included.
    const today = '2026-03-17';
    const annual: Subscription = { ...sub, planId: 'team-year', periodStart: '2026-01-01', periodEnd: '2027-01-01' };

    it('upgrades at once and charges the prorated difference', () => {
        const { subscription, chargeCents } = changePlan(sub, 'business-month', today, PLANS);
        expect(subscription).toEqual({ ...sub, planId: 'business-month' });
        expect(chargeCents).toBe(4839); // (4900 - 2400) * 4 * 15 / 31
    });

    it('charges the whole difference on the first day and one day of it on the last', () => {
        expect(changePlan(sub, 'business-month', '2026-03-01', PLANS).chargeCents).toBe(10000);
        expect(changePlan(sub, 'business-month', '2026-03-31', PLANS).chargeCents).toBe(323);
    });

    it('starts a new annual period when a monthly plan is upgraded to an annual one', () => {
        const { subscription, chargeCents } = changePlan(sub, 'business-year', today, PLANS);
        expect(subscription).toEqual({
            ...sub,
            planId: 'business-year',
            periodStart: today,
            periodEnd: '2027-03-17',
        });
        expect(chargeCents).toBe(191355); // 196000 - round(9600 * 15 / 31)
    });

    it('makes a downgrade wait for the renewal, then applies it', () => {
        const changed = changePlan({ ...sub, seats: 3 }, 'starter-month', today, PLANS);
        expect(changed.chargeCents).toBe(0);
        expect(changed.subscription).toEqual({ ...sub, seats: 3, pendingPlanId: 'starter-month' });

        const renewed = renew(changed.subscription, PLANS);
        expect(renewed.subscription.planId).toBe('starter-month');
        expect(renewed.subscription.pendingPlanId).toBeUndefined();
        expect(renewed.chargeCents).toBe(2700);
    });

    it.each([
        ['annual to a higher monthly tier', 'business-month', '2027-02-01', 19600],
        ['annual to the same tier paid monthly', 'team-month', '2027-02-01', 9600],
    ])('waits for the renewal from %s', (_name, planId, periodEnd, charge) => {
        const changed = changePlan(annual, planId, today, PLANS);
        expect(changed).toEqual({ subscription: { ...annual, pendingPlanId: planId }, chargeCents: 0 });
        const renewed = renew(changed.subscription, PLANS);
        expect(renewed.subscription.periodStart).toBe('2027-01-01');
        expect(renewed.subscription.periodEnd).toBe(periodEnd);
        expect(renewed.chargeCents).toBe(charge);
    });

    it('makes monthly to a cheaper annual rate wait for the renewal', () => {
        const changed = changePlan(sub, 'team-year', today, PLANS);
        expect(changed.subscription.pendingPlanId).toBe('team-year');
        expect(renew(changed.subscription, PLANS).subscription.periodEnd).toBe('2027-04-01');
    });

    it('makes a move to an equally priced plan wait', () => {
        const plans = [...PLANS, { ...PLANS[1], id: 'team-alt' }];
        expect(changePlan(sub, 'team-alt', today, plans).subscription.pendingPlanId).toBe('team-alt');
    });

    it('drops a waiting downgrade when the current plan is chosen again', () => {
        const waiting: Subscription = { ...sub, pendingPlanId: 'starter-month' };
        expect(changePlan(waiting, 'team-month', today, PLANS)).toEqual({ subscription: sub, chargeCents: 0 });
    });

    it('drops a waiting downgrade on upgrade', () => {
        const waiting: Subscription = { ...sub, pendingPlanId: 'starter-month' };
        expect(changePlan(waiting, 'business-month', today, PLANS).subscription.pendingPlanId).toBeUndefined();
    });

    it('changes a trial at once and for free', () => {
        const trial: Subscription = { ...sub, status: 'trialing', trialEnd: '2026-04-01' };
        for (const planId of ['business-month', 'starter-month']) {
            const small = { ...trial, seats: 2 };
            expect(changePlan(small, planId, today, PLANS)).toEqual({
                subscription: { ...small, planId },
                chargeCents: 0,
            });
        }
    });

    it('lets a past due subscription downgrade but not upgrade', () => {
        const late: Subscription = { ...sub, status: 'past_due', seats: 3 };
        expect(() => changePlan(late, 'business-month', today, PLANS)).toThrow('past due');
        expect(changePlan(late, 'starter-month', today, PLANS).subscription.pendingPlanId).toBe('starter-month');
    });

    it('accepts exactly the seat limit and rejects more', () => {
        expect(() => changePlan(sub, 'starter-month', today, PLANS)).toThrow('at most 3 seats');
        expect(changePlan({ ...sub, seats: 3 }, 'starter-month', today, PLANS).chargeCents).toBe(0);
    });

    it('rejects a date outside the current period', () => {
        for (const date of ['2026-02-28', '2026-04-01']) {
            expect(() => changePlan(sub, 'business-month', date, PLANS)).toThrow('outside');
        }
    });

    it('rejects cancelled subscriptions and unknown plans', () => {
        expect(() => changePlan({ ...sub, status: 'cancelled' }, 'business-month', today, PLANS)).toThrow('cancelled');
        expect(() => changePlan(sub, 'nope', today, PLANS)).toThrow('Unknown plan: nope');
        expect(() => changePlan({ ...sub, planId: 'gone' }, 'team-month', today, PLANS)).toThrow('Unknown plan: gone');
    });
});
