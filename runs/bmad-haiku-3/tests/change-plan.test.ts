import { describe, expect, it } from 'vitest';
import { PLANS, changePlan, renew, type Plan, type Subscription } from '../src/subscriptions';

// Team monthly: 2400 cents per seat. March 2026 has 31 days.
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
    it('charges the prorated difference for the unused days, including today', () => {
        // (4900 - 2400) * 4 * 16 / 31 = 5161.29 -> 5161
        const result = changePlan(base, 'business-month', '2026-03-16', PLANS);
        expect(result).toEqual({
            ok: true,
            subscription: { ...base, planId: 'business-month' },
            chargeCents: 5161,
            effective: 'now',
        });
    });

    it('charges the full difference on the first day of the period', () => {
        // (4900 - 2400) * 4 * 31 / 31 = 10000
        const result = changePlan(base, 'business-month', '2026-03-01', PLANS);
        expect(result.ok && result.chargeCents).toBe(10000);
    });

    it('charges one unused day on the last day of the period', () => {
        // 2500 * 4 * 1 / 31 = 322.58 -> 323
        const result = changePlan(base, 'business-month', '2026-03-31', PLANS);
        expect(result.ok && result.chargeCents).toBe(323);
    });

    it('rounds half up to the nearest cent', () => {
        const plans: Plan[] = [
            { id: 'a', name: 'A', priceCents: 100, interval: 'month', maxSeats: 10 },
            { id: 'b', name: 'B', priceCents: 101, interval: 'month', maxSeats: 10 },
        ];
        const sub: Subscription = { ...base, planId: 'a', seats: 1, periodStart: '2026-04-01', periodEnd: '2026-05-01' };
        // 1 * 1 * 15 / 30 = 0.5 -> 1
        expect(changePlan(sub, 'b', '2026-04-16', plans)).toMatchObject({ ok: true, chargeCents: 1 });
        // 1 * 1 * 14 / 30 = 0.4667 -> 0
        expect(changePlan(sub, 'b', '2026-04-17', plans)).toMatchObject({ chargeCents: 0 });
    });

    it('removes a pending change', () => {
        const sub: Subscription = { ...base, pendingPlanId: 'starter-month' };
        const result = changePlan(sub, 'business-month', '2026-03-01', PLANS);
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        expect(result.subscription.planId).toBe('business-month');
        expect('pendingPlanId' in result.subscription).toBe(false);
        expect(result.chargeCents).toBe(10000);
    });
});

describe('changePlan: scheduled changes', () => {
    const seated3: Subscription = { ...base, seats: 3 };

    it('schedules a downgrade for the renewal and charges nothing', () => {
        const result = changePlan(seated3, 'starter-month', '2026-03-16', PLANS);
        expect(result).toEqual({
            ok: true,
            subscription: { ...seated3, pendingPlanId: 'starter-month' },
            chargeCents: 0,
            effective: 'renewal',
        });
    });

    it('schedules a move to a plan with the same price per seat', () => {
        const plans: Plan[] = [
            { id: 'a', name: 'A', priceCents: 900, interval: 'month', maxSeats: 10 },
            { id: 'b', name: 'B', priceCents: 900, interval: 'month', maxSeats: 10 },
        ];
        const sub: Subscription = { ...base, planId: 'a', seats: 2 };
        expect(changePlan(sub, 'b', '2026-03-16', plans)).toMatchObject({
            ok: true,
            chargeCents: 0,
            effective: 'renewal',
            subscription: { planId: 'a', pendingPlanId: 'b' },
        });
    });

    it('replaces an existing pending change', () => {
        const sub: Subscription = { ...seated3, planId: 'business-month', pendingPlanId: 'team-month' };
        const result = changePlan(sub, 'starter-month', '2026-03-16', PLANS);
        expect(result).toMatchObject({ ok: true, subscription: { pendingPlanId: 'starter-month' } });
    });

    it('schedules a switch to annual billing even when the price is higher', () => {
        const result = changePlan(base, 'team-year', '2026-03-16', PLANS);
        expect(result).toEqual({
            ok: true,
            subscription: { ...base, pendingPlanId: 'team-year' },
            chargeCents: 0,
            effective: 'renewal',
        });
    });
});

describe('changePlan: refusals', () => {
    it('returns same_plan for the current plan', () => {
        expect(changePlan(base, 'team-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'same_plan' });
    });

    it('returns same_plan for the plan that is already pending', () => {
        const sub: Subscription = { ...base, seats: 3, pendingPlanId: 'starter-month' };
        expect(changePlan(sub, 'starter-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'same_plan' });
    });

    it('cancels a pending change when the current plan is requested', () => {
        const sub: Subscription = { ...base, pendingPlanId: 'starter-month' };
        const result = changePlan(sub, 'team-month', '2026-03-16', PLANS);
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        expect(result.chargeCents).toBe(0);
        expect(result.effective).toBe('now');
        expect(result.subscription.planId).toBe('team-month');
        expect('pendingPlanId' in result.subscription).toBe(false);
    });

    it('returns unknown_plan for a plan that does not exist', () => {
        expect(changePlan(base, 'enterprise', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'unknown_plan' });
    });

    it('returns not_allowed for cancelled and past due subscriptions', () => {
        expect(changePlan({ ...base, status: 'cancelled' }, 'business-month', '2026-03-16', PLANS)).toEqual({
            ok: false,
            reason: 'not_allowed',
        });
        expect(changePlan({ ...base, status: 'past_due' }, 'business-month', '2026-03-16', PLANS)).toEqual({
            ok: false,
            reason: 'not_allowed',
        });
    });

    it('returns too_many_seats when the new plan allows fewer seats', () => {
        expect(changePlan(base, 'starter-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'too_many_seats' });
    });

    it('returns too_many_seats for a trial too', () => {
        const trial: Subscription = { ...base, status: 'trialing', trialEnd: '2026-03-15' };
        expect(changePlan(trial, 'starter-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'too_many_seats' });
    });

    it('reports unknown_plan before not_allowed, and not_allowed before same_plan', () => {
        const cancelled: Subscription = { ...base, status: 'cancelled' };
        expect(changePlan(cancelled, 'enterprise', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'unknown_plan' });
        expect(changePlan(cancelled, 'team-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'not_allowed' });
    });

    it('reports same_plan before too_many_seats', () => {
        const sub: Subscription = { ...base, planId: 'starter-month', seats: 5 };
        expect(changePlan(sub, 'starter-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'same_plan' });
    });
});

describe('changePlan: trials', () => {
    const trial: Subscription = { ...base, status: 'trialing', trialEnd: '2026-03-15' };

    it('applies an upgrade at once for free and keeps the dates and trial end', () => {
        const result = changePlan(trial, 'business-year', '2026-03-16', PLANS);
        expect(result).toEqual({
            ok: true,
            subscription: { ...trial, planId: 'business-year' },
            chargeCents: 0,
            effective: 'now',
        });
    });

    it('applies a downgrade at once and leaves no pending change', () => {
        const sub: Subscription = { ...trial, planId: 'business-month' };
        const result = changePlan(sub, 'team-month', '2026-03-16', PLANS);
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        expect(result.subscription.planId).toBe('team-month');
        expect(result.subscription.status).toBe('trialing');
        expect('pendingPlanId' in result.subscription).toBe(false);
        expect(result.chargeCents).toBe(0);
        expect(result.effective).toBe('now');
    });
});

describe('changePlan: input', () => {
    it('does not modify the subscription it was given', () => {
        const sub: Subscription = { ...base, seats: 3, pendingPlanId: 'starter-month' };
        const snapshot = structuredClone(sub);
        changePlan(sub, 'business-month', '2026-03-16', PLANS);
        changePlan(sub, 'team-month', '2026-03-16', PLANS);
        changePlan(sub, 'team-month', '2026-03-16', PLANS);
        expect(sub).toEqual(snapshot);
    });
});

describe('renew with a pending change', () => {
    it('starts the new period on the pending annual plan', () => {
        const sub: Subscription = { ...base, pendingPlanId: 'team-year' };
        const { subscription, chargeCents } = renew(sub, PLANS);
        expect(subscription.planId).toBe('team-year');
        expect(subscription.periodStart).toBe('2026-04-01');
        expect(subscription.periodEnd).toBe('2027-04-01');
        expect('pendingPlanId' in subscription).toBe(false);
        // 24000 * 4 seats
        expect(chargeCents).toBe(96000);
    });

    it('charges the pending monthly plan for one month', () => {
        const sub: Subscription = { ...base, seats: 2, planId: 'starter-month', pendingPlanId: 'business-month' };
        const { subscription, chargeCents } = renew(sub, PLANS);
        expect(subscription.planId).toBe('business-month');
        expect(subscription.periodEnd).toBe('2026-05-01');
        expect('pendingPlanId' in subscription).toBe(false);
        // 4900 * 2 seats
        expect(chargeCents).toBe(9800);
    });
});
