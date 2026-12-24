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
    const business: Subscription = { ...sub, planId: 'business-month' };
    const waiting: Subscription = { ...business, pendingPlanId: 'team-month' };

    it('upgrades at once and charges the prorated difference', () => {
        const { subscription, chargeCents } = changePlan(sub, 'business-month', '2026-03-16', PLANS);
        expect(subscription).toEqual(business);
        expect(chargeCents).toBe(5161);
    });

    it('charges the whole difference on the first day and one day on the last', () => {
        expect(changePlan(sub, 'business-month', '2026-03-01', PLANS).chargeCents).toBe(10000);
        expect(changePlan(sub, 'business-month', '2026-03-31', PLANS).chargeCents).toBe(323);
    });

    it('keeps the period on an upgrade to yearly and renews yearly', () => {
        const { subscription, chargeCents } = changePlan(sub, 'business-year', '2026-03-01', PLANS);
        expect(subscription.periodEnd).toBe('2026-04-01');
        expect(chargeCents).toBe(6733); // (49000 - 28800) * 4 / 12
        const renewed = renew(subscription, PLANS);
        expect(renewed.subscription.periodEnd).toBe('2027-04-01');
        expect(renewed.chargeCents).toBe(196000);
    });

    it('prorates an upgrade from yearly to monthly over the year', () => {
        const annual: Subscription = { ...sub, planId: 'team-year', periodStart: '2026-01-01', periodEnd: '2027-01-01' };
        expect(changePlan(annual, 'business-month', '2026-01-01', PLANS).chargeCents).toBe(139200);
    });

    it('drops a waiting change on upgrade', () => {
        const pending: Subscription = { ...sub, pendingPlanId: 'starter-month' };
        expect(changePlan(pending, 'business-month', '2026-03-16', PLANS).subscription).toEqual(business);
    });

    it('lets a downgrade wait, free of charge, and renew applies it', () => {
        const { subscription, chargeCents } = changePlan(business, 'team-month', '2026-03-16', PLANS);
        expect(subscription).toEqual(waiting);
        expect(chargeCents).toBe(0);
        const renewed = renew(subscription, PLANS);
        expect(renewed.subscription.planId).toBe('team-month');
        expect(renewed.subscription).not.toHaveProperty('pendingPlanId');
        expect(renewed.chargeCents).toBe(9600);
    });

    it('treats an equal yearly price as waiting', () => {
        const plans = [...PLANS, { ...PLANS[1], id: 'team-twin' }];
        expect(changePlan(sub, 'team-twin', '2026-03-16', plans).subscription.pendingPlanId).toBe('team-twin');
    });

    it('replaces an earlier waiting change', () => {
        const { subscription } = changePlan(waiting, 'team-year', '2026-03-16', PLANS);
        expect(subscription.pendingPlanId).toBe('team-year');
    });

    it('withdraws a waiting change when the current plan is requested', () => {
        const { subscription, chargeCents } = changePlan(waiting, 'business-month', '2026-03-16', PLANS);
        expect(subscription).toEqual(business);
        expect(chargeCents).toBe(0);
    });

    it.each(['business-month', 'starter-month'])('switches a trial to %s without charge', (planId) => {
        const trial: Subscription = { ...sub, seats: 2, status: 'trialing', trialEnd: '2026-03-15' };
        const result = changePlan(trial, planId, '2026-03-10', PLANS);
        expect(result).toEqual({ subscription: { ...trial, planId }, chargeCents: 0 });
    });

    it('lets a past due subscription downgrade but not upgrade', () => {
        const late: Subscription = { ...sub, status: 'past_due', seats: 2 };
        expect(changePlan(late, 'starter-month', '2026-03-16', PLANS).subscription.pendingPlanId).toBe('starter-month');
        expect(() => changePlan(late, 'business-month', '2026-03-16', PLANS)).toThrow('past due');
    });

    it.each([
        ['an unknown plan', sub, 'nope', '2026-03-16', 'Unknown plan: nope'],
        ['an unknown current plan', { ...sub, planId: 'gone' }, 'team-month', '2026-03-16', 'Unknown plan: gone'],
        ['the current plan', sub, 'team-month', '2026-03-16', 'Already on plan'],
        ['a cancelled subscription', { ...sub, status: 'cancelled' as const }, 'business-month', '2026-03-16', 'cancelled'],
        ['too many seats', sub, 'starter-month', '2026-03-16', 'at most 3 seats'],
        ['a date before the period', sub, 'business-month', '2026-02-28', 'outside'],
        ['a date on the period end', sub, 'business-month', '2026-04-01', 'outside'],
        ['an unreadable date', sub, 'business-month', 'soon', 'outside'],
    ])('rejects %s', (_name, from, planId, today, message) => {
        expect(() => changePlan(from, planId, today, PLANS)).toThrow(message);
    });
});
