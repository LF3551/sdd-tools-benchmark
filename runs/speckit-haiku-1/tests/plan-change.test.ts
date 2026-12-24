import { describe, expect, it } from 'vitest';
import { PLANS, changePlan, renew, type Plan, type Subscription } from '../src/subscriptions';

const starterTrialing: Subscription = {
    id: 'sub_1',
    customerId: 'cus_1',
    planId: 'starter-month',
    status: 'active',
    seats: 3,
    periodStart: '2026-03-01',
    periodEnd: '2026-04-01',
};

const teamSub: Subscription = { ...starterTrialing, planId: 'team-month', seats: 4 };

describe('changePlan: immediate upgrades (US1)', () => {
    it('charges the prorated difference from the change day to the period end', () => {
        // (2400 - 900) * 3 seats * 16 unused days (16 Mar..31 Mar) / 31 days = 2322.58 -> 2323
        const result = changePlan(starterTrialing, 'team-month', '2026-03-16', PLANS);
        expect(result).toEqual({
            ok: true,
            subscription: { ...starterTrialing, planId: 'team-month' },
            chargeCents: 2323,
            effective: 'now',
        });
    });

    it('charges the full difference on the first day of the period', () => {
        const result = changePlan(starterTrialing, 'team-month', '2026-03-01', PLANS);
        expect(result.ok && result.chargeCents).toBe(4500);
    });

    it('charges one day of the difference on the last day of the period', () => {
        // 4500 / 31 = 145.16 -> 145
        const result = changePlan(starterTrialing, 'team-month', '2026-03-31', PLANS);
        expect(result.ok && result.chargeCents).toBe(145);
    });

    it('keeps the period dates unchanged', () => {
        const result = changePlan(starterTrialing, 'team-month', '2026-03-16', PLANS);
        expect(result.ok && result.subscription.periodStart).toBe('2026-03-01');
        expect(result.ok && result.subscription.periodEnd).toBe('2026-04-01');
    });

    it('rounds half up to the nearest cent', () => {
        const coins: Plan[] = [
            { id: 'a', name: 'A', priceCents: 100, interval: 'month', maxSeats: 5 },
            { id: 'b', name: 'B', priceCents: 101, interval: 'month', maxSeats: 5 },
        ];
        // 1 cent * 1 seat * 1 unused day / 2 days = 0.5 -> 1
        const sub: Subscription = {
            ...starterTrialing,
            planId: 'a',
            seats: 1,
            periodStart: '2026-03-01',
            periodEnd: '2026-03-03',
        };
        const result = changePlan(sub, 'b', '2026-03-02', coins);
        expect(result.ok && result.chargeCents).toBe(1);
    });

    it('rounds below half down to the nearest cent', () => {
        const coins: Plan[] = [
            { id: 'a', name: 'A', priceCents: 100, interval: 'month', maxSeats: 5 },
            { id: 'b', name: 'B', priceCents: 101, interval: 'month', maxSeats: 5 },
        ];
        // 1 cent * 1 seat * 1 unused day / 3 days = 0.33 -> 0
        const sub: Subscription = {
            ...starterTrialing,
            planId: 'a',
            seats: 1,
            periodStart: '2026-03-01',
            periodEnd: '2026-03-04',
        };
        const result = changePlan(sub, 'b', '2026-03-03', coins);
        expect(result.ok && result.chargeCents).toBe(0);
    });

    it('removes an existing pending change when upgrading now', () => {
        const pending: Subscription = { ...starterTrialing, planId: 'team-month', seats: 3, pendingPlanId: 'starter-month' };
        const result = changePlan(pending, 'business-month', '2026-03-16', PLANS);
        // (4900 - 2400) * 3 * 16 / 31 = 3870.97 -> 3871
        expect(result.ok && result.chargeCents).toBe(3871);
        expect(result.ok && 'pendingPlanId' in result.subscription).toBe(false);
        expect(result.ok && result.subscription.planId).toBe('business-month');
    });

    it('does not modify the subscription it is given', () => {
        const pending: Subscription = { ...starterTrialing, planId: 'team-month', seats: 3, pendingPlanId: 'starter-month' };
        const before = structuredClone(pending);
        changePlan(pending, 'business-month', '2026-03-16', PLANS);
        expect(pending).toEqual(before);
    });
});

describe('changePlan: scheduled changes (US2)', () => {
    it('schedules a downgrade for renewal and charges nothing', () => {
        // 4 seats fit on Team (25) but not on Starter (3), so the downgrade is from Business to Team.
        const business: Subscription = { ...teamSub, planId: 'business-month' };
        const result = changePlan(business, 'team-month', '2026-03-16', PLANS);
        expect(result).toEqual({
            ok: true,
            subscription: { ...business, pendingPlanId: 'team-month' },
            chargeCents: 0,
            effective: 'renewal',
        });
    });

    it('schedules a same-price move on the same interval for renewal', () => {
        const equal: Plan[] = [
            { id: 'x', name: 'X', priceCents: 500, interval: 'month', maxSeats: 10 },
            { id: 'y', name: 'Y', priceCents: 500, interval: 'month', maxSeats: 10 },
        ];
        const sub: Subscription = { ...teamSub, planId: 'x', seats: 2 };
        const result = changePlan(sub, 'y', '2026-03-16', equal);
        expect(result.ok && result.effective).toBe('renewal');
        expect(result.ok && result.chargeCents).toBe(0);
        expect(result.ok && result.subscription.pendingPlanId).toBe('y');
    });

    it('replaces an existing pending change with the new scheduled one', () => {
        const sub: Subscription = { ...teamSub, planId: 'business-month', seats: 3, pendingPlanId: 'starter-month' };
        const result = changePlan(sub, 'team-month', '2026-03-16', PLANS);
        expect(result.ok && result.subscription.planId).toBe('business-month');
        expect(result.ok && result.subscription.pendingPlanId).toBe('team-month');
        expect(result.ok && result.chargeCents).toBe(0);
    });

    it('refuses the plan that is already pending as same_plan', () => {
        const sub: Subscription = { ...teamSub, pendingPlanId: 'starter-month' };
        expect(changePlan(sub, 'starter-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'same_plan' });
    });

    it('cancels a pending change when the current plan is requested', () => {
        const sub: Subscription = { ...teamSub, pendingPlanId: 'starter-month' };
        const result = changePlan(sub, 'team-month', '2026-03-16', PLANS);
        expect(result.ok).toBe(true);
        expect(result.ok && result.chargeCents).toBe(0);
        expect(result.ok && result.effective).toBe('now');
        expect(result.ok && result.subscription.planId).toBe('team-month');
        expect(result.ok && 'pendingPlanId' in result.subscription).toBe(false);
    });

    it('refuses the current plan with nothing pending as same_plan', () => {
        expect(changePlan(teamSub, 'team-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'same_plan' });
    });
});

describe('changePlan: monthly and annual switches (US3)', () => {
    it('schedules a monthly to annual switch even when the annual price is higher', () => {
        // Team monthly 2400 per seat vs Team annual 24000 per seat: higher, still scheduled.
        const result = changePlan(teamSub, 'team-year', '2026-03-16', PLANS);
        expect(result).toEqual({
            ok: true,
            subscription: { ...teamSub, pendingPlanId: 'team-year' },
            chargeCents: 0,
            effective: 'renewal',
        });
    });

    it('schedules an annual to monthly switch for renewal', () => {
        const annual: Subscription = { ...teamSub, planId: 'business-year', seats: 3 };
        const result = changePlan(annual, 'team-month', '2026-03-16', PLANS);
        expect(result.ok && result.effective).toBe('renewal');
        expect(result.ok && result.chargeCents).toBe(0);
        expect(result.ok && result.subscription.pendingPlanId).toBe('team-month');
    });
});

describe('changePlan: trials (US4)', () => {
    const trial: Subscription = {
        ...starterTrialing,
        status: 'trialing',
        trialEnd: '2026-03-20',
    };

    it('applies an upgrade at once for free, whatever the interval', () => {
        const result = changePlan(trial, 'business-year', '2026-03-16', PLANS);
        expect(result).toEqual({
            ok: true,
            subscription: { ...trial, planId: 'business-year' },
            chargeCents: 0,
            effective: 'now',
        });
    });

    it('keeps the trial end and the period dates when the plan changes', () => {
        const result = changePlan(trial, 'business-year', '2026-03-16', PLANS);
        expect(result.ok && result.subscription.trialEnd).toBe('2026-03-20');
        expect(result.ok && result.subscription.periodStart).toBe('2026-03-01');
        expect(result.ok && result.subscription.periodEnd).toBe('2026-04-01');
    });

    it('applies a downgrade at once for free, with no pending change', () => {
        const businessTrial: Subscription = { ...trial, planId: 'business-month', seats: 3 };
        const result = changePlan(businessTrial, 'starter-month', '2026-03-16', PLANS);
        expect(result.ok && result.effective).toBe('now');
        expect(result.ok && result.chargeCents).toBe(0);
        expect(result.ok && result.subscription.planId).toBe('starter-month');
        expect(result.ok && 'pendingPlanId' in result.subscription).toBe(false);
    });
});

describe('renew applies a pending change (US5)', () => {
    it('starts the new period on the pending plan and charges its price times seats', () => {
        const sub: Subscription = { ...teamSub, pendingPlanId: 'starter-month' };
        const { subscription, chargeCents } = renew(sub, PLANS);
        expect(subscription.planId).toBe('starter-month');
        expect(subscription.periodStart).toBe('2026-04-01');
        expect(subscription.periodEnd).toBe('2026-05-01');
        expect(chargeCents).toBe(900 * 4);
        expect('pendingPlanId' in subscription).toBe(false);
    });

    it('uses the pending plan interval for the period length', () => {
        const sub: Subscription = { ...teamSub, pendingPlanId: 'team-year' };
        const { subscription, chargeCents } = renew(sub, PLANS);
        expect(subscription.planId).toBe('team-year');
        expect(subscription.periodEnd).toBe('2027-04-01');
        expect(chargeCents).toBe(24000 * 4);
        expect('pendingPlanId' in subscription).toBe(false);
    });

    it('renews without a pending change as before', () => {
        const { subscription, chargeCents } = renew(teamSub, PLANS);
        expect(subscription.planId).toBe('team-month');
        expect(subscription.periodEnd).toBe('2026-05-01');
        expect(chargeCents).toBe(2400 * 4);
    });
});

describe('changePlan refusals', () => {
    const cancelled: Subscription = { ...teamSub, status: 'cancelled' };
    const pastDue: Subscription = { ...teamSub, status: 'past_due' };

    it('refuses an unknown plan', () => {
        expect(changePlan(teamSub, 'gold', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'unknown_plan' });
    });

    it('refuses a cancelled subscription as not_allowed', () => {
        expect(changePlan(cancelled, 'business-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'not_allowed' });
    });

    it('refuses a past due subscription as not_allowed', () => {
        expect(changePlan(pastDue, 'starter-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'not_allowed' });
    });

    it('refuses an immediate upgrade when seats exceed the new plan limit', () => {
        const small: Plan[] = [
            { id: 'a', name: 'A', priceCents: 100, interval: 'month', maxSeats: 5 },
            { id: 'b', name: 'B', priceCents: 200, interval: 'month', maxSeats: 2 },
        ];
        const sub: Subscription = { ...starterTrialing, planId: 'a', seats: 3 };
        expect(changePlan(sub, 'b', '2026-03-16', small)).toEqual({ ok: false, reason: 'too_many_seats' });
    });

    it('refuses a scheduled change when seats exceed the new plan limit', () => {
        expect(changePlan(teamSub, 'starter-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'too_many_seats' });
    });

    it('refuses a trial change when seats exceed the new plan limit', () => {
        const trial: Subscription = { ...teamSub, status: 'trialing', trialEnd: '2026-03-20' };
        expect(changePlan(trial, 'starter-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'too_many_seats' });
    });

    it('reports unknown_plan before not_allowed', () => {
        expect(changePlan(cancelled, 'gold', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'unknown_plan' });
    });

    it('reports not_allowed before same_plan', () => {
        expect(changePlan(cancelled, 'team-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'not_allowed' });
    });

    it('reports same_plan before too_many_seats', () => {
        const sub: Subscription = { ...teamSub, seats: 4, planId: 'starter-month', pendingPlanId: undefined };
        expect(changePlan(sub, 'starter-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'same_plan' });
    });

    it('reports not_allowed before too_many_seats', () => {
        expect(changePlan(cancelled, 'starter-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'not_allowed' });
    });

    it('throws when the current plan is missing from the catalogue', () => {
        const orphan: Subscription = { ...teamSub, planId: 'ghost' };
        expect(() => changePlan(orphan, 'team-month', '2026-03-16', PLANS)).toThrow('Unknown plan: ghost');
    });
});
