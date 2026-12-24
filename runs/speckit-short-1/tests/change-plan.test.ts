import { describe, expect, it } from 'vitest';
import { PLANS, changePlan, renew, type Plan, type Subscription } from '../src/subscriptions';

const team: Subscription = {
    id: 'sub_1',
    customerId: 'cus_1',
    planId: 'team-month',
    status: 'active',
    seats: 4,
    periodStart: '2026-03-01',
    periodEnd: '2026-04-01',
};
const business: Subscription = { ...team, planId: 'business-month' };
const annual: Subscription = { ...team, planId: 'team-year', periodStart: '2026-01-01', periodEnd: '2027-01-01' };

describe('changePlan: upgrade', () => {
    it('applies at once and charges the prorated difference', () => {
        const { subscription, chargeCents } = changePlan(team, 'business-month', '2026-03-16', PLANS);
        expect(subscription).toEqual({ ...team, planId: 'business-month' });
        expect(chargeCents).toBe(5161);
    });

    it('charges the full difference on the first day and one day on the last', () => {
        expect(changePlan(team, 'business-month', '2026-03-01', PLANS).chargeCents).toBe(10000);
        expect(changePlan(team, 'business-month', '2026-03-31', PLANS).chargeCents).toBe(323);
    });

    it('prorates an annual upgrade over the year', () => {
        // (49000 - 24000) * 4 * 184 / 365
        expect(changePlan(annual, 'business-year', '2026-07-01', PLANS).chargeCents).toBe(50411);
    });

    it('keeps the monthly period when moving to annual billing', () => {
        const { subscription, chargeCents } = changePlan(team, 'business-year', '2026-03-16', PLANS);
        expect(subscription).toEqual({ ...team, planId: 'business-year' });
        expect(chargeCents).toBe(3475);
    });

    it('prorates a second upgrade against the monthly period', () => {
        const plans: Plan[] = [...PLANS, { id: 'max-year', name: 'Max', priceCents: 61000, interval: 'year', maxSeats: 250 }];
        const first = changePlan(team, 'business-year', '2026-03-16', plans).subscription;
        // (61000 - 49000) / 12 * 4 * 16 / 31
        expect(changePlan(first, 'max-year', '2026-03-16', plans).chargeCents).toBe(2065);
    });

    it('applies an equally priced plan at once for nothing', () => {
        const plans: Plan[] = [...PLANS, { id: 'team-alt', name: 'Alt', priceCents: 2400, interval: 'month', maxSeats: 25 }];
        const { subscription, chargeCents } = changePlan(team, 'team-alt', '2026-03-16', plans);
        expect(subscription.planId).toBe('team-alt');
        expect(chargeCents).toBe(0);
    });

    it('switches a trial at once for nothing, in both directions and past the period dates', () => {
        const trial: Subscription = { ...team, status: 'trialing', trialEnd: '2026-03-15' };
        for (const id of ['business-month', 'starter-month']) {
            const { subscription, chargeCents } = changePlan({ ...trial, seats: 3 }, id, '2026-04-10', PLANS);
            expect(subscription.planId).toBe(id);
            expect(subscription.pendingPlanId).toBeUndefined();
            expect(chargeCents).toBe(0);
        }
    });
});

describe('changePlan: rejections', () => {
    const change = (over: Partial<Subscription>, id = 'business-month', today = '2026-03-16') => () =>
        changePlan({ ...team, ...over }, id, today, PLANS);

    it.each(['16.03.2026', '2026-02-30', '2026-13-01', '', '2026-03-16T10:00:00Z'])('rejects the date "%s"', (today) => {
        expect(change({}, 'business-month', today)).toThrow('Invalid date');
    });
    it('rejects a cancelled subscription', () => {
        expect(change({ status: 'cancelled' })).toThrow('cancelled');
    });
    it('rejects a past due subscription', () => {
        expect(change({ status: 'past_due' })).toThrow('past due');
    });
    it('rejects an unknown new plan', () => {
        expect(change({}, 'gold')).toThrow('Unknown plan: gold');
    });
    it('rejects an unknown current plan', () => {
        expect(change({ planId: 'legacy' })).toThrow('Unknown plan: legacy');
    });
    it('rejects the current plan when nothing is waiting', () => {
        expect(change({}, 'team-month')).toThrow('Already on plan');
    });
    it('rejects more seats than the new plan allows', () => {
        expect(change({ seats: 4 }, 'starter-month')).toThrow('seats');
        expect(change({ seats: 26, planId: 'business-month' }, 'team-year')).toThrow('seats');
    });
    it.each(['2026-02-28', '2026-04-01'])('rejects %s, outside the period', (today) => {
        expect(change({}, 'business-month', today)).toThrow('outside the current period');
    });
});

describe('changePlan: downgrade', () => {
    it('waits for renewal and charges nothing', () => {
        const { subscription, chargeCents } = changePlan(business, 'team-month', '2026-03-16', PLANS);
        expect(subscription).toEqual({ ...business, pendingPlanId: 'team-month' });
        expect(chargeCents).toBe(0);
    });

    it('waits when leaving annual billing, even for a dearer yearly cost', () => {
        for (const id of ['team-month', 'business-month']) {
            const { subscription, chargeCents } = changePlan(annual, id, '2026-07-01', PLANS);
            expect(subscription.planId).toBe('team-year');
            expect(subscription.pendingPlanId).toBe(id);
            expect(chargeCents).toBe(0);
        }
    });

    it('waits when moving to a cheaper annual plan', () => {
        expect(changePlan(business, 'business-year', '2026-03-16', PLANS).subscription.pendingPlanId).toBe('business-year');
    });
});

describe('renew with a waiting plan', () => {
    it('applies it with its price and clears it', () => {
        const { subscription, chargeCents } = renew({ ...business, pendingPlanId: 'team-month' }, PLANS);
        expect(subscription).toEqual({ ...team, periodStart: '2026-04-01', periodEnd: '2026-05-01' });
        expect('pendingPlanId' in subscription).toBe(false);
        expect(chargeCents).toBe(9600);
    });

    it('uses the waiting plan period length', () => {
        const { subscription, chargeCents } = renew({ ...annual, pendingPlanId: 'team-month' }, PLANS);
        expect(subscription.periodStart).toBe('2027-01-01');
        expect(subscription.periodEnd).toBe('2027-02-01');
        expect(chargeCents).toBe(9600);
    });

    it('rejects a waiting plan that is unknown or too small', () => {
        expect(() => renew({ ...team, pendingPlanId: 'gold' }, PLANS)).toThrow('Unknown plan: gold');
        expect(() => renew({ ...team, pendingPlanId: 'starter-month' }, PLANS)).toThrow('seats');
    });

    it('does not alter the input records', () => {
        const waiting = Object.freeze({ ...business, pendingPlanId: 'team-month' });
        renew(waiting, PLANS);
        changePlan(Object.freeze({ ...team }), 'business-month', '2026-03-16', PLANS);
        expect(waiting).toEqual({ ...business, pendingPlanId: 'team-month' });
    });
});

describe('changing one\'s mind', () => {
    const waiting: Subscription = { ...business, pendingPlanId: 'team-month' };

    it('drops the waiting change when the current plan is picked', () => {
        const { subscription, chargeCents } = changePlan(waiting, 'business-month', '2026-03-16', PLANS);
        expect(subscription).toEqual(business);
        expect('pendingPlanId' in subscription).toBe(false);
        expect(chargeCents).toBe(0);
    });

    it('replaces the waiting change with another downgrade', () => {
        const { subscription } = changePlan({ ...waiting, seats: 3 }, 'starter-month', '2026-03-16', PLANS);
        expect(subscription.pendingPlanId).toBe('starter-month');
    });

    it('drops the waiting change on an upgrade', () => {
        const { subscription } = changePlan({ ...team, pendingPlanId: 'starter-month' }, 'business-month', '2026-03-16', PLANS);
        expect(subscription).toEqual(business);
        expect('pendingPlanId' in subscription).toBe(false);
    });
});
