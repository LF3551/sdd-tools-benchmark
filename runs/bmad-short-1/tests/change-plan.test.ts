import { describe, expect, it } from 'vitest';
import { PLANS, changePlan, renew, type Subscription } from '../src/subscriptions';

// March 2026 has 31 days.
const sub: Subscription = {
    id: 'sub_1',
    customerId: 'cus_1',
    planId: 'team-month',
    status: 'active',
    seats: 4,
    periodStart: '2026-03-01',
    periodEnd: '2026-04-01',
};
const annual: Subscription = { ...sub, planId: 'team-year', periodStart: '2026-01-01', periodEnd: '2027-01-01' };

describe('changePlan upgrades', () => {
    it('applies at once and charges the prorated difference', () => {
        // (4900 - 2400) * 4 seats * 16/31 days
        const result = changePlan(sub, 'business-month', '2026-03-16', PLANS);
        expect(result.chargeCents).toBe(5161);
        expect(result.subscription).toEqual({ ...sub, planId: 'business-month' });
    });

    it('charges the whole difference on the first day and one day of it on the last', () => {
        expect(changePlan(sub, 'business-month', '2026-03-01', PLANS).chargeCents).toBe(10000);
        expect(changePlan(sub, 'business-month', '2026-03-31', PLANS).chargeCents).toBe(323);
    });

    it('prorates an annual upgrade over the year', () => {
        // (49000 - 24000) * 4 seats * 184/365 days
        expect(changePlan(annual, 'business-year', '2026-07-01', PLANS).chargeCents).toBe(50411);
    });

    it('starts an annual period today and credits the unused month', () => {
        // 49000 * 4 - 2400 * 4 * 16/31
        const result = changePlan(sub, 'business-year', '2026-03-16', PLANS);
        expect(result.chargeCents).toBe(191045);
        expect(result.subscription.planId).toBe('business-year');
        expect(result.subscription.periodStart).toBe('2026-03-16');
        expect(result.subscription.periodEnd).toBe('2027-03-16');
    });

    it('charges nothing during a trial', () => {
        const trial: Subscription = { ...sub, status: 'trialing', trialEnd: '2026-04-01' };
        const result = changePlan(trial, 'business-year', '2026-03-16', PLANS);
        expect(result.chargeCents).toBe(0);
        expect(result.subscription).toEqual({ ...trial, planId: 'business-year' });
    });

    it('drops a waiting downgrade', () => {
        const waiting: Subscription = { ...sub, pendingPlanId: 'starter-month', seats: 3 };
        const result = changePlan(waiting, 'business-month', '2026-03-16', PLANS);
        expect(result.subscription.pendingPlanId).toBeUndefined();
        expect(renew(result.subscription, PLANS).subscription.planId).toBe('business-month');
    });

    it('is refused while payment is past due', () => {
        expect(() => changePlan({ ...sub, status: 'past_due' }, 'business-month', '2026-03-16', PLANS)).toThrow('past due');
    });
});

describe('changePlan downgrades', () => {
    const small: Subscription = { ...sub, seats: 3 };

    it('waits for the renewal and charges nothing', () => {
        const result = changePlan(small, 'starter-month', '2026-03-16', PLANS);
        expect(result.chargeCents).toBe(0);
        expect(result.subscription).toEqual({ ...small, pendingPlanId: 'starter-month' });
    });

    it('is applied and charged by renew', () => {
        const { subscription } = changePlan(small, 'starter-month', '2026-03-16', PLANS);
        const renewed = renew(subscription, PLANS);
        expect(renewed.subscription.planId).toBe('starter-month');
        expect(renewed.subscription.pendingPlanId).toBeUndefined();
        expect(renewed.chargeCents).toBe(2700);
    });

    it.each([
        ['team-month', 'team-year', '2026-03-16', '2027-04-01', 96000],
        ['business-year', 'business-month', '2026-07-01', '2027-02-01', 19600],
        ['team-year', 'business-month', '2026-07-01', '2027-02-01', 19600],
    ])('moves %s to %s only at renewal, with the new interval', (from, to, today, periodEnd, charge) => {
        const start = { ...(from.endsWith('year') ? annual : sub), planId: from };
        const changed = changePlan(start, to, today, PLANS);
        expect(changed.chargeCents).toBe(0);
        expect(changed.subscription.planId).toBe(from);
        const renewed = renew(changed.subscription, PLANS);
        expect(renewed.subscription.planId).toBe(to);
        expect(renewed.subscription.periodEnd).toBe(periodEnd);
        expect(renewed.chargeCents).toBe(charge);
    });

    it('replaces an earlier waiting change', () => {
        const waiting: Subscription = { ...small, pendingPlanId: 'team-year' };
        expect(changePlan(waiting, 'starter-month', '2026-03-16', PLANS).subscription.pendingPlanId).toBe('starter-month');
    });

    it('is cancelled by asking for the current plan', () => {
        const waiting: Subscription = { ...small, pendingPlanId: 'starter-month' };
        const result = changePlan(waiting, 'team-month', '2026-03-16', PLANS);
        expect(result).toEqual({ subscription: small, chargeCents: 0 });
    });

    it('is allowed while payment is past due', () => {
        const result = changePlan({ ...small, status: 'past_due' }, 'starter-month', '2026-03-16', PLANS);
        expect(result.subscription.pendingPlanId).toBe('starter-month');
    });
});

describe('changePlan refusals', () => {
    it('refuses a cancelled subscription', () => {
        expect(() => changePlan({ ...sub, status: 'cancelled' }, 'business-month', '2026-03-16', PLANS)).toThrow('cancelled');
    });

    it('refuses an unknown plan', () => {
        expect(() => changePlan(sub, 'gold', '2026-03-16', PLANS)).toThrow('Unknown plan: gold');
        expect(() => changePlan({ ...sub, planId: 'old' }, 'team-month', '2026-03-16', PLANS)).toThrow('Unknown plan: old');
    });

    it('refuses a plan that is too small for the seats', () => {
        expect(() => changePlan(sub, 'starter-month', '2026-03-16', PLANS)).toThrow('at most 3 seats');
    });

    it.each(['2026-02-28', '2026-04-01', '2026-3-16', '2026-03-16T12:00:00Z', '', 'today'])('refuses the date "%s"', (today) => {
        expect(() => changePlan(sub, 'business-month', today, PLANS)).toThrow('billing period');
    });
});
