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

describe('changePlan: upgrades', () => {
    it('applies at once and charges the difference for the days left', () => {
        const result = changePlan(sub, 'business-month', '2026-03-17', PLANS);
        expect(result.subscription).toEqual({ ...sub, planId: 'business-month' });
        expect(result.chargeCents).toBe(4839);
    });

    it('charges the full difference on the first day and one day on the last', () => {
        expect(changePlan(sub, 'business-month', '2026-03-01', PLANS).chargeCents).toBe(10000);
        expect(changePlan(sub, 'business-month', '2026-03-31', PLANS).chargeCents).toBe(323);
    });

    it('starts a new annual period for a monthly to annual upgrade', () => {
        const result = changePlan(sub, 'business-year', '2026-03-17', PLANS);
        expect(result.subscription).toEqual({
            ...sub,
            planId: 'business-year',
            periodStart: '2026-03-17',
            periodEnd: '2027-03-17',
        });
        expect(result.chargeCents).toBe(191355);
    });

    it('is free during a trial and keeps the dates, even from annual to monthly', () => {
        const trial: Subscription = { ...sub, status: 'trialing', trialEnd: '2026-04-01' };
        const monthly = changePlan(trial, 'business-month', '2026-03-17', PLANS);
        expect(monthly).toEqual({ subscription: { ...trial, planId: 'business-month' }, chargeCents: 0 });
        const annual: Subscription = { ...trial, planId: 'team-year', periodEnd: '2027-03-01' };
        const shorter = changePlan(annual, 'business-month', '2026-03-17', PLANS);
        expect(shorter).toEqual({ subscription: { ...annual, planId: 'business-month' }, chargeCents: 0 });
    });

    it('does not modify the subscription passed in', () => {
        const original = { ...sub };
        changePlan(original, 'business-year', '2026-03-17', PLANS);
        expect(original).toEqual(sub);
    });
});

describe('changePlan: rejections', () => {
    const change = (patch: Partial<Subscription>, planId = 'business-month', today = '2026-03-17') => () =>
        changePlan({ ...sub, ...patch }, planId, today, PLANS);

    it('rejects a cancelled subscription', () => {
        expect(change({ status: 'cancelled' })).toThrow('cancelled');
    });

    it('rejects a malformed or impossible date', () => {
        expect(change({}, 'business-month', '17.03.2026')).toThrow('Invalid date: 17.03.2026');
        expect(change({}, 'business-month', '2026-03-32')).toThrow('Invalid date');
        expect(change({ periodStart: '2026-02-01', periodEnd: '2026-03-01' }, 'business-month', '2026-02-30')).toThrow(
            'Invalid date',
        );
    });

    it('rejects a date outside the current period', () => {
        expect(change({}, 'business-month', '2026-02-28')).toThrow('outside the current period');
        expect(change({}, 'business-month', '2026-04-01')).toThrow('outside the current period');
    });

    it('rejects an unknown new or current plan', () => {
        expect(change({}, 'gold')).toThrow('Unknown plan: gold');
        expect(change({ planId: 'legacy' })).toThrow('Unknown plan: legacy');
    });

    it('rejects the current plan when nothing is waiting', () => {
        expect(change({}, 'team-month')).toThrow('Already on plan: team-month');
    });

    it('rejects more seats than the new plan allows', () => {
        expect(change({ seats: 4 }, 'starter-month')).toThrow('allows at most 3 seats');
    });

    it('rejects an immediate upgrade while past due', () => {
        expect(change({ status: 'past_due' })).toThrow('past due');
    });
});

describe('changePlan: changes that wait for renewal', () => {
    const business: Subscription = { ...sub, planId: 'business-month' };

    it('records a downgrade without charging', () => {
        const result = changePlan(business, 'team-month', '2026-03-17', PLANS);
        expect(result).toEqual({ subscription: { ...business, pendingPlanId: 'team-month' }, chargeCents: 0 });
    });

    it('applies the waiting plan at renewal and charges its price', () => {
        const waiting = changePlan(business, 'team-month', '2026-03-17', PLANS).subscription;
        const result = renew(waiting, PLANS);
        expect(result.subscription).toEqual({ ...sub, periodStart: '2026-04-01', periodEnd: '2026-05-01' });
        expect(result.chargeCents).toBe(9600);
    });

    it('waits from annual to monthly and renews with the monthly length', () => {
        const annual: Subscription = { ...sub, planId: 'team-year', periodEnd: '2027-03-01' };
        const waiting = changePlan(annual, 'business-month', '2026-03-17', PLANS);
        expect(waiting.chargeCents).toBe(0);
        expect(waiting.subscription.planId).toBe('team-year');
        const result = renew(waiting.subscription, PLANS);
        expect(result.subscription.planId).toBe('business-month');
        expect(result.subscription.periodEnd).toBe('2027-04-01');
        expect(result.chargeCents).toBe(19600);
    });

    it('treats a cheaper monthly rate on annual billing as a downgrade', () => {
        const result = changePlan(sub, 'team-year', '2026-03-17', PLANS);
        expect(result.subscription.pendingPlanId).toBe('team-year');
        expect(result.chargeCents).toBe(0);
    });

    it('does not treat an equal price as an upgrade', () => {
        const plans = [...PLANS, { ...PLANS[1]!, id: 'team-alt' }];
        const result = changePlan(sub, 'team-alt', '2026-03-17', plans);
        expect(result.subscription.pendingPlanId).toBe('team-alt');
        expect(result.chargeCents).toBe(0);
    });

    it('waits during a trial and when past due', () => {
        for (const status of ['trialing', 'past_due'] as const) {
            const result = changePlan({ ...business, status }, 'team-month', '2026-03-17', PLANS);
            expect(result.subscription.pendingPlanId).toBe('team-month');
            expect(result.subscription.planId).toBe('business-month');
        }
    });

    it('checks the seat limit again at renewal', () => {
        expect(() => renew({ ...sub, pendingPlanId: 'starter-month' }, PLANS)).toThrow('allows at most 3 seats');
    });

    it('rejects a waiting plan that no longer exists', () => {
        expect(() => renew({ ...sub, pendingPlanId: 'gone' }, PLANS)).toThrow('Unknown plan: gone');
    });
});

describe('changePlan: revising a waiting change', () => {
    const waiting: Subscription = { ...sub, planId: 'business-month', pendingPlanId: 'team-month' };

    it('withdraws it when the current plan is requested', () => {
        const result = changePlan(waiting, 'business-month', '2026-03-17', PLANS);
        expect(result).toEqual({ subscription: { ...sub, planId: 'business-month' }, chargeCents: 0 });
        expect(result.subscription).not.toHaveProperty('pendingPlanId');
        expect(waiting.pendingPlanId).toBe('team-month');
    });

    it('replaces it with a newer downgrade', () => {
        const result = changePlan({ ...waiting, seats: 2 }, 'starter-month', '2026-03-17', PLANS);
        expect(result.subscription.pendingPlanId).toBe('starter-month');
    });

    it('clears it on an upgrade', () => {
        const start: Subscription = { ...sub, pendingPlanId: 'starter-month' };
        const result = changePlan(start, 'business-month', '2026-03-17', PLANS);
        expect(result.subscription).not.toHaveProperty('pendingPlanId');
        expect(result.chargeCents).toBe(4839);
    });
});
