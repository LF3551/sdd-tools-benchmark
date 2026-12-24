import { describe, expect, it } from 'vitest';
import { PLANS, changePlan, renew, type Plan, type Subscription } from '../src/subscriptions';

const base: Subscription = {
    id: 'sub_1',
    customerId: 'cus_1',
    planId: 'team-month',
    status: 'active',
    seats: 4,
    periodStart: '2026-03-01',
    periodEnd: '2026-04-01',
};

describe('changePlan: upgrades', () => {
    it('applies immediately and charges the prorated difference', () => {
        // (4900 - 2400) * 4 seats * 16 unused days / 31 days = 5161.29 -> 5161
        const result = changePlan(base, 'business-month', '2026-03-16', PLANS);
        expect(result).toEqual({
            ok: true,
            subscription: { ...base, planId: 'business-month' },
            chargeCents: 5161,
            effective: 'now',
        });
    });

    it('charges the full difference on the first day of the period', () => {
        const result = changePlan(base, 'business-month', '2026-03-01', PLANS);
        expect(result.ok && result.chargeCents).toBe(10000);
    });

    it('keeps the period dates', () => {
        const result = changePlan(base, 'business-month', '2026-03-16', PLANS);
        expect(result.ok && result.subscription.periodStart).toBe('2026-03-01');
        expect(result.ok && result.subscription.periodEnd).toBe('2026-04-01');
    });

    it('rounds the charge half up', () => {
        const plans: Plan[] = [
            { id: 'a', name: 'A', priceCents: 100, interval: 'month', maxSeats: 10 },
            { id: 'b', name: 'B', priceCents: 101, interval: 'month', maxSeats: 10 },
        ];
        const sub: Subscription = { ...base, planId: 'a', seats: 3, periodStart: '2026-04-01', periodEnd: '2026-05-01' };
        // 1 * 3 seats * 15 unused days / 30 days = 1.5 -> 2
        expect(changePlan(sub, 'b', '2026-04-16', plans)).toMatchObject({ ok: true, chargeCents: 2 });
        // 1 * 3 * 14 / 30 = 1.4 -> 1
        expect(changePlan(sub, 'b', '2026-04-17', plans)).toMatchObject({ ok: true, chargeCents: 1 });
    });

    it('removes a pending change', () => {
        const sub: Subscription = { ...base, planId: 'business-month', pendingPlanId: 'team-month' };
        const result = changePlan(sub, 'business-year', '2026-03-01', PLANS);
        expect(result.ok && result.subscription.pendingPlanId).toBe('business-year');
        const upgrade = changePlan({ ...base, pendingPlanId: 'starter-month' }, 'business-month', '2026-03-01', PLANS);
        expect(upgrade.ok && upgrade.subscription.pendingPlanId).toBeUndefined();
    });

    it('does not modify the input subscription', () => {
        const sub: Subscription = { ...base };
        changePlan(sub, 'business-month', '2026-03-16', PLANS);
        expect(sub).toEqual(base);
    });
});

describe('changePlan: downgrades and interval switches', () => {
    it('schedules a downgrade for the renewal and charges nothing', () => {
        const sub: Subscription = { ...base, planId: 'business-month', seats: 2 };
        expect(changePlan(sub, 'team-month', '2026-03-16', PLANS)).toEqual({
            ok: true,
            subscription: { ...sub, pendingPlanId: 'team-month' },
            chargeCents: 0,
            effective: 'renewal',
        });
    });

    it('schedules a move to an equal price per seat', () => {
        const plans: Plan[] = [
            { id: 'a', name: 'A', priceCents: 100, interval: 'month', maxSeats: 10 },
            { id: 'b', name: 'B', priceCents: 100, interval: 'month', maxSeats: 10 },
        ];
        const sub: Subscription = { ...base, planId: 'a' };
        expect(changePlan(sub, 'b', '2026-03-16', plans)).toMatchObject({
            ok: true,
            chargeCents: 0,
            effective: 'renewal',
            subscription: { planId: 'a', pendingPlanId: 'b' },
        });
    });

    it('schedules a switch from monthly to annual even when the price is higher', () => {
        expect(changePlan(base, 'team-year', '2026-03-16', PLANS)).toEqual({
            ok: true,
            subscription: { ...base, pendingPlanId: 'team-year' },
            chargeCents: 0,
            effective: 'renewal',
        });
    });

    it('schedules a switch from annual to monthly', () => {
        const sub: Subscription = { ...base, planId: 'team-year', seats: 2, periodStart: '2026-01-01', periodEnd: '2027-01-01' };
        expect(changePlan(sub, 'starter-month', '2026-03-16', PLANS)).toMatchObject({
            ok: true,
            effective: 'renewal',
            subscription: { planId: 'team-year', pendingPlanId: 'starter-month' },
        });
    });

    it('replaces an existing pending change', () => {
        const sub: Subscription = { ...base, planId: 'business-month', pendingPlanId: 'team-month', seats: 2 };
        const result = changePlan(sub, 'starter-month', '2026-03-16', PLANS);
        expect(result.ok && result.subscription.pendingPlanId).toBe('starter-month');
    });
});

describe('changePlan: same plan', () => {
    it('refuses the current plan when nothing is pending', () => {
        expect(changePlan(base, 'team-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'same_plan' });
    });

    it('refuses the plan that is already pending', () => {
        const sub: Subscription = { ...base, planId: 'business-month', pendingPlanId: 'team-month' };
        expect(changePlan(sub, 'team-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'same_plan' });
    });

    it('cancels a pending change when asked for the current plan', () => {
        const sub: Subscription = { ...base, pendingPlanId: 'starter-month' };
        const result = changePlan(sub, 'team-month', '2026-03-16', PLANS);
        expect(result).toEqual({
            ok: true,
            subscription: { ...base },
            chargeCents: 0,
            effective: 'now',
        });
        expect(result.ok && 'pendingPlanId' in result.subscription).toBe(false);
        expect(sub.pendingPlanId).toBe('starter-month');
    });
});

describe('changePlan: refusals', () => {
    it('refuses an unknown plan', () => {
        expect(changePlan(base, 'nope', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'unknown_plan' });
    });

    it('refuses cancelled and past-due subscriptions', () => {
        for (const status of ['cancelled', 'past_due'] as const) {
            expect(changePlan({ ...base, status }, 'business-month', '2026-03-16', PLANS)).toEqual({
                ok: false,
                reason: 'not_allowed',
            });
        }
    });

    it('reports unknown_plan before not_allowed and not_allowed before same_plan', () => {
        const cancelled: Subscription = { ...base, status: 'cancelled' };
        expect(changePlan(cancelled, 'nope', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'unknown_plan' });
        expect(changePlan(cancelled, 'team-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'not_allowed' });
    });

    it('refuses a plan with fewer seats than the subscription has, for every kind of change', () => {
        const big: Subscription = { ...base, planId: 'business-month', seats: 4 };
        // immediate: starter allows 3
        expect(changePlan({ ...base, seats: 4 }, 'starter-month', '2026-03-16', PLANS)).toEqual({
            ok: false,
            reason: 'too_many_seats',
        });
        // scheduled downgrade
        expect(changePlan({ ...big, planId: 'business-month' }, 'starter-month', '2026-03-16', PLANS)).toEqual({
            ok: false,
            reason: 'too_many_seats',
        });
        // scheduled interval switch
        expect(changePlan({ ...base, seats: 4, planId: 'team-year' }, 'starter-month', '2026-03-16', PLANS)).toEqual({
            ok: false,
            reason: 'too_many_seats',
        });
        // trial
        expect(changePlan({ ...base, seats: 4, status: 'trialing' }, 'starter-month', '2026-03-16', PLANS)).toEqual({
            ok: false,
            reason: 'too_many_seats',
        });
    });

    it('checks the seat limit after same_plan', () => {
        const sub: Subscription = { ...base, seats: 4, pendingPlanId: 'starter-month' };
        expect(changePlan(sub, 'team-month', '2026-03-16', PLANS)).toMatchObject({ ok: true, effective: 'now' });
    });
});

describe('changePlan: trials', () => {
    const trial: Subscription = { ...base, status: 'trialing', trialEnd: '2026-03-20' };

    it('applies an upgrade at no cost and keeps the trial dates', () => {
        const result = changePlan(trial, 'business-year', '2026-03-16', PLANS);
        expect(result).toEqual({
            ok: true,
            subscription: { ...trial, planId: 'business-year' },
            chargeCents: 0,
            effective: 'now',
        });
    });

    it('applies a downgrade immediately, never scheduled', () => {
        const sub: Subscription = { ...trial, planId: 'business-month' };
        expect(changePlan(sub, 'team-month', '2026-03-16', PLANS)).toEqual({
            ok: true,
            subscription: { ...sub, planId: 'team-month' },
            chargeCents: 0,
            effective: 'now',
        });
    });
});

describe('renew with a pending change', () => {
    it('moves to the pending plan and uses its interval', () => {
        const sub: Subscription = {
            ...base,
            planId: 'team-year',
            seats: 4,
            periodStart: '2026-01-01',
            periodEnd: '2027-01-01',
            pendingPlanId: 'team-month',
        };
        const { subscription, chargeCents } = renew(sub, PLANS);
        expect(subscription.planId).toBe('team-month');
        expect(subscription.periodStart).toBe('2027-01-01');
        expect(subscription.periodEnd).toBe('2027-02-01');
        expect(subscription.pendingPlanId).toBeUndefined();
        expect(chargeCents).toBe(2400 * 4);
    });

    it('charges the pending plan for an annual renewal', () => {
        const sub: Subscription = { ...base, planId: 'team-month', pendingPlanId: 'business-year' };
        const { subscription, chargeCents } = renew(sub, PLANS);
        expect(subscription.planId).toBe('business-year');
        expect(subscription.periodEnd).toBe('2027-04-01');
        expect(chargeCents).toBe(49000 * 4);
    });
});
