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
    const annual: Subscription = { ...sub, planId: 'team-year', periodStart: '2026-01-01', periodEnd: '2027-01-01' };

    it.each([
        ['2026-03-01', 10000],
        ['2026-03-16', 5161],
        ['2026-03-31', 323],
    ])('upgrades at once and charges the prorated difference on %s', (today, expected) => {
        const { subscription, chargeCents } = changePlan(sub, 'business-month', today, PLANS);
        expect(subscription).toEqual({ ...sub, planId: 'business-month' });
        expect(chargeCents).toBe(expected);
    });

    it('prorates an annual upgrade over the year', () => {
        const { subscription, chargeCents } = changePlan(annual, 'business-year', '2026-07-02', PLANS);
        expect(subscription).toEqual({ ...annual, planId: 'business-year' });
        expect(chargeCents).toBe(50137);
    });

    it('starts a new year for a monthly to annual upgrade and credits the unused days', () => {
        const { subscription, chargeCents } = changePlan(sub, 'business-year', '2026-03-16', PLANS);
        expect(subscription).toEqual({
            ...sub,
            planId: 'business-year',
            periodStart: '2026-03-16',
            periodEnd: '2027-03-16',
        });
        expect(chargeCents).toBe(191045);
    });

    it.each([
        ['a cheaper plan', sub, 'starter-month', 3],
        ['the cheaper annual rate', sub, 'team-year', 4],
        ['annual to monthly, even at a higher rate', annual, 'business-month', 4],
    ])('waits for the renewal for %s', (_name, base, planId, seats) => {
        const before = { ...base, seats };
        const { subscription, chargeCents } = changePlan(before, planId, '2026-03-16', PLANS);
        expect(subscription).toEqual({ ...before, pendingPlanId: planId });
        expect(chargeCents).toBe(0);
    });

    it('applies a waiting change on renewal, with the new price and interval', () => {
        const waiting = changePlan(sub, 'team-year', '2026-03-16', PLANS).subscription;
        const { subscription, chargeCents } = renew(waiting, PLANS);
        expect(subscription).toEqual({
            ...sub,
            planId: 'team-year',
            periodStart: '2026-04-01',
            periodEnd: '2027-04-01',
        });
        expect(chargeCents).toBe(96000);
    });

    it('drops a waiting change when the current plan is chosen again', () => {
        const waiting = { ...sub, pendingPlanId: 'team-year' };
        const { subscription, chargeCents } = changePlan(waiting, 'team-month', '2026-03-16', PLANS);
        expect(subscription).toEqual(sub);
        expect(chargeCents).toBe(0);
    });

    it('drops a waiting change on an upgrade', () => {
        const waiting = { ...sub, pendingPlanId: 'team-year' };
        const { subscription } = changePlan(waiting, 'business-month', '2026-03-16', PLANS);
        expect(subscription).toEqual({ ...sub, planId: 'business-month' });
    });

    it('changes a trial at once without a charge', () => {
        const trial: Subscription = { ...sub, status: 'trialing', trialEnd: '2026-04-01' };
        const { subscription, chargeCents } = changePlan(trial, 'business-month', '2026-03-16', PLANS);
        expect(subscription).toEqual({ ...trial, planId: 'business-month' });
        expect(chargeCents).toBe(0);
        expect(renew(subscription, PLANS).chargeCents).toBe(19600);
    });

    it('downgrades a trial at once, with nothing left waiting', () => {
        const trial: Subscription = { ...sub, seats: 3, status: 'trialing', trialEnd: '2026-04-01' };
        const { subscription, chargeCents } = changePlan(trial, 'starter-month', '2026-03-16', PLANS);
        expect(subscription).toEqual({ ...trial, planId: 'starter-month' });
        expect(chargeCents).toBe(0);
    });

    it('does not change the input', () => {
        const before = { ...sub, pendingPlanId: 'team-year' };
        changePlan(before, 'business-year', '2026-03-16', PLANS);
        expect(before).toEqual({ ...sub, pendingPlanId: 'team-year' });
    });

    it.each(['cancelled', 'past_due'] as const)('rejects a %s subscription', (status) => {
        expect(() => changePlan({ ...sub, status }, 'business-month', '2026-03-16', PLANS)).toThrow(status);
    });

    it.each(['2026-03-16T12:00:00Z', 'March 16, 2026', '2026-3-16', '2026-02-30', ''])('rejects the date "%s"', (today) => {
        const wide = { ...sub, periodStart: '2026-02-01' };
        expect(() => changePlan(wide, 'business-month', today, PLANS)).toThrow('Invalid date');
    });

    it.each(['2026-02-28', '2026-04-01'])('rejects %s, outside the current period', (today) => {
        expect(() => changePlan(sub, 'business-month', today, PLANS)).toThrow('outside');
    });

    it('rejects an unknown plan and the current plan', () => {
        expect(() => changePlan(sub, 'nope', '2026-03-16', PLANS)).toThrow('Unknown plan');
        expect(() => changePlan(sub, 'team-month', '2026-03-16', PLANS)).toThrow('Already on plan');
    });

    it('rejects a plan with too few seats, when asked and at renewal', () => {
        expect(() => changePlan(sub, 'starter-month', '2026-03-16', PLANS)).toThrow('at most 3');
        expect(() => renew({ ...sub, pendingPlanId: 'starter-month' }, PLANS)).toThrow('at most 3');
    });
});
