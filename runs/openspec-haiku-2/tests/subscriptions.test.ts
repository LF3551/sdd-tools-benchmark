import { describe, expect, it } from 'vitest';
import { PLANS, daysBetween, nextPeriodStart, periodCharge, renew, type Subscription } from '../src/subscriptions';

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

    it('applies a pending downgrade at renewal', () => {
        const pending: Subscription = { ...sub, planId: 'business-month', pendingPlanId: 'team-month' };
        const { subscription, chargeCents } = renew(pending, PLANS);
        expect(subscription.planId).toBe('team-month');
        expect(subscription.periodStart).toBe('2026-04-01');
        expect(subscription.periodEnd).toBe('2026-05-01');
        expect(chargeCents).toBe(9600);
        expect('pendingPlanId' in subscription).toBe(false);
    });

    it('applies a pending switch to annual at renewal', () => {
        const pending: Subscription = { ...sub, pendingPlanId: 'team-year' };
        const { subscription, chargeCents } = renew(pending, PLANS);
        expect(subscription.planId).toBe('team-year');
        expect(subscription.periodEnd).toBe('2027-04-01');
        expect(chargeCents).toBe(96000);
        expect('pendingPlanId' in subscription).toBe(false);
    });
});
