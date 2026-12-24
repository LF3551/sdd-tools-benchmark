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
    const change = (planId: string, today = '2026-03-17', from: Partial<Subscription> = {}) =>
        changePlan({ ...sub, ...from }, planId, today, PLANS);

    it('applies an upgrade now and charges the prorated difference', () => {
        const { subscription, chargeCents } = change('business-month');
        expect(subscription).toEqual({ ...sub, planId: 'business-month' });
        expect(chargeCents).toBe(4839);
        expect(sub.planId).toBe('team-month');
    });

    it('charges the whole difference on the first day and one day of it on the last', () => {
        expect(change('business-month', '2026-03-01').chargeCents).toBe(10000);
        expect(change('business-month', '2026-03-31').chargeCents).toBe(323);
    });

    it('drops a waiting change on upgrade', () => {
        const { subscription } = change('business-month', undefined, { pendingPlanId: 'starter-month' });
        expect(subscription.pendingPlanId).toBeUndefined();
    });

    it('charges nothing for an upgrade during a trial', () => {
        const { subscription, chargeCents } = change('business-month', undefined, { status: 'trialing' });
        expect(subscription.planId).toBe('business-month');
        expect(chargeCents).toBe(0);
    });

    it('makes a downgrade wait without a refund', () => {
        const result = change('team-month', undefined, { planId: 'business-month' });
        expect(result.subscription).toEqual({ ...sub, planId: 'business-month', pendingPlanId: 'team-month' });
        expect(result.chargeCents).toBe(0);
    });

    it('makes an interval change wait', () => {
        const result = change('business-year');
        expect(result.subscription.planId).toBe('team-month');
        expect(result.subscription.pendingPlanId).toBe('business-year');
        expect(result.chargeCents).toBe(0);
    });

    it('allows a past due downgrade', () => {
        const from = { planId: 'business-month', status: 'past_due' as const };
        expect(change('team-month', undefined, from).subscription.pendingPlanId).toBe('team-month');
    });

    it('removes a waiting change when the current plan is chosen', () => {
        const result = change('team-month', undefined, { pendingPlanId: 'team-year' });
        expect(result).toEqual({ subscription: sub, chargeCents: 0 });
    });

    it.each([
        ['cancelled', 'business-month', '2026-03-17', { status: 'cancelled' }, 'cancelled'],
        ['unknown new plan', 'nope', '2026-03-17', {}, 'Unknown plan: nope'],
        ['unknown current plan', 'team-month', '2026-03-17', { planId: 'old' }, 'Unknown plan: old'],
        ['same plan', 'team-month', '2026-03-17', {}, 'Already on plan'],
        ['too many seats', 'starter-month', '2026-03-17', {}, 'Too many seats'],
        ['before the period', 'business-month', '2026-02-28', {}, 'current period'],
        ['on the period end', 'business-month', '2026-04-01', {}, 'current period'],
        ['bad date', 'business-month', 'soon', {}, 'current period'],
        ['impossible date', 'business-month', '2026-03-32', {}, 'current period'],
        ['timestamp', 'business-month', '2026-03-17T12:00:00Z', {}, 'current period'],
        ['past due upgrade', 'business-month', '2026-03-17', { status: 'past_due' }, 'past due'],
    ] as const)('rejects: %s', (_name, planId, today, from, message) => {
        expect(() => change(planId, today, from)).toThrow(message);
    });
});

describe('renew with a waiting change', () => {
    it('applies a downgrade and charges the new price', () => {
        const { subscription, chargeCents } = renew({ ...sub, planId: 'business-month', pendingPlanId: 'team-month' }, PLANS);
        expect(subscription.planId).toBe('team-month');
        expect(subscription.pendingPlanId).toBeUndefined();
        expect(chargeCents).toBe(9600);
    });

    it('uses the interval of the new plan', () => {
        const { subscription, chargeCents } = renew({ ...sub, pendingPlanId: 'team-year' }, PLANS);
        expect(subscription.periodEnd).toBe('2027-04-01');
        expect(chargeCents).toBe(96000);
    });

    it('rejects an unknown waiting plan', () => {
        expect(() => renew({ ...sub, pendingPlanId: 'gone' }, PLANS)).toThrow('Unknown plan: gone');
    });
});
