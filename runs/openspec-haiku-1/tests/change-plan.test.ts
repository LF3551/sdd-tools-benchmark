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

const trialing: Subscription = { ...base, status: 'trialing', trialEnd: '2026-03-15' };

describe('changePlan refusals', () => {
    it('refuses an unknown plan', () => {
        expect(changePlan(base, 'gold-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'unknown_plan' });
    });

    it('refuses a cancelled subscription', () => {
        const result = changePlan({ ...base, status: 'cancelled' }, 'business-month', '2026-03-16', PLANS);
        expect(result).toEqual({ ok: false, reason: 'not_allowed' });
    });

    it('refuses a past-due subscription', () => {
        const result = changePlan({ ...base, status: 'past_due' }, 'business-month', '2026-03-16', PLANS);
        expect(result).toEqual({ ok: false, reason: 'not_allowed' });
    });

    it('refuses the current plan without a pending change', () => {
        expect(changePlan(base, 'team-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'same_plan' });
    });

    it('refuses the plan that is already pending', () => {
        const sub = { ...base, planId: 'business-month', pendingPlanId: 'team-month' };
        expect(changePlan(sub, 'team-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'same_plan' });
    });

    it('refuses an immediate upgrade over the seat limit', () => {
        const sub = { ...base, planId: 'starter-month', seats: 30 };
        expect(changePlan(sub, 'team-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'too_many_seats' });
    });

    it('refuses a scheduled downgrade over the seat limit', () => {
        const sub = { ...base, planId: 'business-month', seats: 30 };
        expect(changePlan(sub, 'team-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'too_many_seats' });
    });

    it('refuses a trial change over the seat limit', () => {
        const sub = { ...trialing, planId: 'starter-month', seats: 30 };
        expect(changePlan(sub, 'team-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'too_many_seats' });
    });

    it('reports unknown_plan before not_allowed', () => {
        const result = changePlan({ ...base, status: 'cancelled' }, 'gold-month', '2026-03-16', PLANS);
        expect(result).toEqual({ ok: false, reason: 'unknown_plan' });
    });

    it('reports not_allowed before same_plan', () => {
        const result = changePlan({ ...base, status: 'cancelled' }, 'team-month', '2026-03-16', PLANS);
        expect(result).toEqual({ ok: false, reason: 'not_allowed' });
    });

    it('reports same_plan before too_many_seats', () => {
        const sub = { ...base, seats: 30 };
        expect(changePlan(sub, 'team-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'same_plan' });
    });
});

describe('changePlan upgrades', () => {
    it('prorates an upgrade in the middle of the period (16 of 31 days, half up)', () => {
        const result = changePlan(base, 'business-month', '2026-03-16', PLANS);
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        // 2500 * 4 * 16 / 31 = 5161.29 -> 5161
        expect(result.chargeCents).toBe(5161);
        expect(result.effective).toBe('now');
        expect(result.subscription.planId).toBe('business-month');
        expect(result.subscription.periodStart).toBe('2026-03-01');
        expect(result.subscription.periodEnd).toBe('2026-04-01');
    });

    it('charges the full difference on the first day of the period', () => {
        const sub = { ...base, planId: 'starter-month', seats: 2 };
        const result = changePlan(sub, 'team-month', '2026-03-01', PLANS);
        expect(result).toMatchObject({ ok: true, chargeCents: 3000, effective: 'now' });
    });

    it('rounds an exact half cent up', () => {
        const plans: Plan[] = [
            { id: 'a', name: 'A', priceCents: 100, interval: 'month', maxSeats: 10 },
            { id: 'b', name: 'B', priceCents: 101, interval: 'month', maxSeats: 10 },
        ];
        // 1 * 1 * 15 / 30 = 0.5 -> 1
        const sub: Subscription = { ...base, planId: 'a', seats: 1, periodStart: '2026-04-01', periodEnd: '2026-05-01' };
        expect(changePlan(sub, 'b', '2026-04-16', plans)).toMatchObject({ ok: true, chargeCents: 1 });
    });

    it('rounds below half down', () => {
        const plans: Plan[] = [
            { id: 'a', name: 'A', priceCents: 100, interval: 'month', maxSeats: 10 },
            { id: 'b', name: 'B', priceCents: 101, interval: 'month', maxSeats: 10 },
        ];
        // 1 * 1 * 14 / 30 = 0.4667 -> 0
        const sub: Subscription = { ...base, planId: 'a', seats: 1, periodStart: '2026-04-01', periodEnd: '2026-05-01' };
        expect(changePlan(sub, 'b', '2026-04-17', plans)).toMatchObject({ ok: true, chargeCents: 0 });
    });

    it('removes a pending change when upgrading', () => {
        const sub = { ...base, pendingPlanId: 'starter-month' };
        const result = changePlan(sub, 'business-month', '2026-03-16', PLANS);
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        expect('pendingPlanId' in result.subscription).toBe(false);
        expect(result.subscription.planId).toBe('business-month');
    });
});

describe('changePlan scheduled changes', () => {
    it('schedules a downgrade without a charge and keeps the current plan', () => {
        const sub = { ...base, planId: 'business-month' };
        const result = changePlan(sub, 'team-month', '2026-03-16', PLANS);
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        expect(result).toMatchObject({ chargeCents: 0, effective: 'renewal' });
        expect(result.subscription.planId).toBe('business-month');
        expect(result.subscription.pendingPlanId).toBe('team-month');
    });

    it('schedules a move to an equal price per seat', () => {
        const plans: Plan[] = [
            { id: 'a', name: 'A', priceCents: 100, interval: 'month', maxSeats: 10 },
            { id: 'b', name: 'B', priceCents: 100, interval: 'month', maxSeats: 10 },
        ];
        const sub = { ...base, planId: 'a' };
        expect(changePlan(sub, 'b', '2026-03-16', plans)).toMatchObject({
            ok: true,
            chargeCents: 0,
            effective: 'renewal',
            subscription: { planId: 'a', pendingPlanId: 'b' },
        });
    });

    it('replaces an existing pending change', () => {
        const sub = { ...base, planId: 'business-month', seats: 2, pendingPlanId: 'team-month' };
        const result = changePlan(sub, 'starter-month', '2026-03-16', PLANS);
        expect(result).toMatchObject({ ok: true, chargeCents: 0, effective: 'renewal' });
        if (!result.ok) return;
        expect(result.subscription.pendingPlanId).toBe('starter-month');
    });

    it('schedules a monthly to annual switch even when the price is higher', () => {
        const result = changePlan(base, 'business-year', '2026-03-16', PLANS);
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        expect(result).toMatchObject({ chargeCents: 0, effective: 'renewal' });
        expect(result.subscription.planId).toBe('team-month');
        expect(result.subscription.pendingPlanId).toBe('business-year');
    });

    it('cancels a pending change when the current plan is requested', () => {
        const sub = { ...base, planId: 'business-month', pendingPlanId: 'team-month' };
        const result = changePlan(sub, 'business-month', '2026-03-16', PLANS);
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        expect(result).toMatchObject({ chargeCents: 0, effective: 'now' });
        expect('pendingPlanId' in result.subscription).toBe(false);
        expect(result.subscription.planId).toBe('business-month');
    });
});

describe('changePlan trials', () => {
    it('applies a trial downgrade now at no cost', () => {
        const sub = { ...trialing, planId: 'business-month', seats: 2 };
        const result = changePlan(sub, 'starter-month', '2026-03-05', PLANS);
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        expect(result).toMatchObject({ chargeCents: 0, effective: 'now' });
        expect(result.subscription.planId).toBe('starter-month');
        expect(result.subscription.trialEnd).toBe('2026-03-15');
        expect(result.subscription.periodStart).toBe('2026-03-01');
        expect(result.subscription.periodEnd).toBe('2026-04-01');
        expect('pendingPlanId' in result.subscription).toBe(false);
    });

    it('applies a trial switch to annual now at no cost', () => {
        const sub = { ...trialing, planId: 'starter-month', seats: 2 };
        const result = changePlan(sub, 'business-year', '2026-03-05', PLANS);
        expect(result).toMatchObject({
            ok: true,
            chargeCents: 0,
            effective: 'now',
            subscription: { planId: 'business-year' },
        });
        if (!result.ok) return;
        expect('pendingPlanId' in result.subscription).toBe(false);
    });
});

describe('changePlan input', () => {
    it('does not mutate the subscription it was given', () => {
        const sub: Subscription = { ...base, planId: 'business-month' };
        const snapshot = structuredClone(sub);
        const result = changePlan(sub, 'team-month', '2026-03-16', PLANS);
        expect(sub).toEqual(snapshot);
        expect(result.ok && result.subscription).not.toBe(sub);
    });
});

describe('renew with a pending change', () => {
    it('applies a pending downgrade on renewal', () => {
        const sub = { ...base, planId: 'business-month', pendingPlanId: 'team-month' };
        const { subscription, chargeCents } = renew(sub, PLANS);
        expect(subscription.planId).toBe('team-month');
        expect(subscription.periodStart).toBe('2026-04-01');
        expect(subscription.periodEnd).toBe('2026-05-01');
        expect('pendingPlanId' in subscription).toBe(false);
        expect(chargeCents).toBe(2400 * 4);
    });

    it('uses the interval of the pending plan for the new period', () => {
        const sub = { ...base, pendingPlanId: 'business-year' };
        const { subscription, chargeCents } = renew(sub, PLANS);
        expect(subscription.planId).toBe('business-year');
        expect(subscription.periodStart).toBe('2026-04-01');
        expect(subscription.periodEnd).toBe('2027-04-01');
        expect(chargeCents).toBe(49000 * 4);
    });

    it('renews on the current plan when nothing is pending', () => {
        const { subscription, chargeCents } = renew(base, PLANS);
        expect(subscription.planId).toBe('team-month');
        expect(subscription.periodEnd).toBe('2026-05-01');
        expect(chargeCents).toBe(2400 * 4);
    });
});
