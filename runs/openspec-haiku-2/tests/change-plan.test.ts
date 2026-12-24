import { describe, expect, it } from 'vitest';
import { PLANS, changePlan, type Plan, type Subscription } from '../src/subscriptions';

// March 2026: period 2026-03-01 to 2026-04-01 (31 days). 4 seats on Team monthly, active.
const sub: Subscription = {
    id: 'sub_1',
    customerId: 'cus_1',
    planId: 'team-month',
    status: 'active',
    seats: 4,
    periodStart: '2026-03-01',
    periodEnd: '2026-04-01',
};

const withPending = (s: Subscription, pendingPlanId: string): Subscription => ({ ...s, pendingPlanId });

describe('changePlan refusals', () => {
    it('refuses an unknown plan', () => {
        expect(changePlan(sub, 'gold-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'unknown_plan' });
    });

    it('refuses a cancelled subscription', () => {
        const r = changePlan({ ...sub, status: 'cancelled' }, 'business-month', '2026-03-16', PLANS);
        expect(r).toEqual({ ok: false, reason: 'not_allowed' });
    });

    it('refuses a past-due subscription', () => {
        const r = changePlan({ ...sub, status: 'past_due' }, 'business-month', '2026-03-16', PLANS);
        expect(r).toEqual({ ok: false, reason: 'not_allowed' });
    });

    it('refuses the current plan when nothing is pending', () => {
        expect(changePlan(sub, 'team-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'same_plan' });
    });

    it('refuses the plan that is already pending', () => {
        const s = withPending({ ...sub, planId: 'business-month' }, 'team-month');
        expect(changePlan(s, 'team-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'same_plan' });
    });

    it('refuses too many seats for a downgrade', () => {
        const s = { ...sub, seats: 10 };
        expect(changePlan(s, 'starter-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'too_many_seats' });
    });

    it('reports unknown_plan before not_allowed', () => {
        const r = changePlan({ ...sub, status: 'cancelled' }, 'gold-month', '2026-03-16', PLANS);
        expect(r).toEqual({ ok: false, reason: 'unknown_plan' });
    });

    it('reports not_allowed before same_plan', () => {
        const r = changePlan({ ...sub, status: 'past_due' }, 'team-month', '2026-03-16', PLANS);
        expect(r).toEqual({ ok: false, reason: 'not_allowed' });
    });

    it('reports same_plan before too_many_seats', () => {
        const s = { ...sub, seats: 30 };
        expect(changePlan(s, 'team-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'same_plan' });
    });
});

describe('changePlan pending changes', () => {
    it('cancels a pending change when the current plan is asked for', () => {
        const s = withPending({ ...sub, planId: 'business-month' }, 'team-month');
        const r = changePlan(s, 'business-month', '2026-03-16', PLANS);
        expect(r.ok).toBe(true);
        if (!r.ok) return;
        expect(r.chargeCents).toBe(0);
        expect(r.effective).toBe('now');
        expect(r.subscription.planId).toBe('business-month');
        expect('pendingPlanId' in r.subscription).toBe(false);
    });

    it('replaces an existing pending change with a new scheduled one', () => {
        const s = withPending({ ...sub, planId: 'business-month', seats: 2 }, 'team-month');
        const r = changePlan(s, 'starter-month', '2026-03-16', PLANS);
        expect(r).toEqual({
            ok: true,
            subscription: { ...s, pendingPlanId: 'starter-month' },
            chargeCents: 0,
            effective: 'renewal',
        });
    });

    it('removes a pending change on an immediate upgrade', () => {
        const s = withPending({ ...sub, planId: 'team-month' }, 'starter-month');
        const r = changePlan(s, 'business-month', '2026-03-01', PLANS);
        expect(r.ok).toBe(true);
        if (!r.ok) return;
        expect(r.effective).toBe('now');
        expect(r.chargeCents).toBe(10000);
        expect('pendingPlanId' in r.subscription).toBe(false);
    });
});

describe('changePlan upgrades', () => {
    it('applies now and charges the full difference on the first day of the period', () => {
        const r = changePlan(sub, 'business-month', '2026-03-01', PLANS);
        expect(r).toEqual({
            ok: true,
            subscription: { ...sub, planId: 'business-month' },
            chargeCents: 10000,
            effective: 'now',
        });
    });

    it('keeps the period dates when upgrading', () => {
        const r = changePlan(sub, 'business-month', '2026-03-16', PLANS);
        expect(r.ok && r.subscription.periodStart).toBe('2026-03-01');
        expect(r.ok && r.subscription.periodEnd).toBe('2026-04-01');
    });

    it('prorates a change in the middle of the period', () => {
        const s: Subscription = { ...sub, planId: 'starter-month', seats: 2 };
        const r = changePlan(s, 'team-month', '2026-03-16', PLANS);
        // 1500 cents × 2 seats × 16 unused days ÷ 31 days = 1548.39, rounded to 1548
        expect(r.ok && r.chargeCents).toBe(1548);
    });

    it('rounds an exact half cent up', () => {
        const plans: Plan[] = [
            { id: 'a', name: 'A', priceCents: 100, interval: 'month', maxSeats: 10 },
            { id: 'b', name: 'B', priceCents: 101, interval: 'month', maxSeats: 10 },
        ];
        // April has 30 days; 15 unused days × 1 cent ÷ 30 = 0.5 cent, rounded up to 1
        const s: Subscription = { ...sub, planId: 'a', seats: 1, periodStart: '2026-04-01', periodEnd: '2026-05-01' };
        const r = changePlan(s, 'b', '2026-04-16', plans);
        expect(r.ok && r.chargeCents).toBe(1);
    });

    it('rounds below half down', () => {
        const plans: Plan[] = [
            { id: 'a', name: 'A', priceCents: 100, interval: 'month', maxSeats: 10 },
            { id: 'b', name: 'B', priceCents: 101, interval: 'month', maxSeats: 10 },
        ];
        // 14 unused days × 1 cent ÷ 30 = 0.47 cent, rounded down to 0
        const s: Subscription = { ...sub, planId: 'a', seats: 1, periodStart: '2026-04-01', periodEnd: '2026-05-01' };
        const r = changePlan(s, 'b', '2026-04-17', plans);
        expect(r.ok && r.chargeCents).toBe(0);
    });

    it('clamps a today before the period to the full period', () => {
        const r = changePlan(sub, 'business-month', '2026-02-01', PLANS);
        expect(r.ok && r.chargeCents).toBe(10000);
    });

    it('clamps a today after the period to no charge', () => {
        const r = changePlan(sub, 'business-month', '2026-05-10', PLANS);
        expect(r.ok && r.chargeCents).toBe(0);
    });

    it('does not modify the input subscription', () => {
        const s = withPending({ ...sub, planId: 'team-month' }, 'starter-month');
        const before = structuredClone(s);
        const r = changePlan(s, 'business-month', '2026-03-16', PLANS);
        expect(s).toEqual(before);
        expect(r.ok && r.subscription).not.toBe(s);
    });
});

describe('changePlan scheduled changes', () => {
    it('schedules a cheaper plan on the same interval without charge', () => {
        const s: Subscription = { ...sub, planId: 'business-month' };
        const r = changePlan(s, 'team-month', '2026-03-16', PLANS);
        expect(r).toEqual({
            ok: true,
            subscription: { ...s, pendingPlanId: 'team-month' },
            chargeCents: 0,
            effective: 'renewal',
        });
    });

    it('schedules a plan with an equal price per seat', () => {
        const plans: Plan[] = [
            { id: 'a', name: 'A', priceCents: 100, interval: 'month', maxSeats: 10 },
            { id: 'b', name: 'B', priceCents: 100, interval: 'month', maxSeats: 10 },
        ];
        const s: Subscription = { ...sub, planId: 'a' };
        const r = changePlan(s, 'b', '2026-03-16', plans);
        expect(r.ok && r.effective).toBe('renewal');
        expect(r.ok && r.chargeCents).toBe(0);
        expect(r.ok && r.subscription.pendingPlanId).toBe('b');
    });

    it('schedules a monthly to annual switch even when the price is higher', () => {
        const r = changePlan(sub, 'business-year', '2026-03-01', PLANS);
        expect(r.ok && r.effective).toBe('renewal');
        expect(r.ok && r.chargeCents).toBe(0);
        expect(r.ok && r.subscription.pendingPlanId).toBe('business-year');
        expect(r.ok && r.subscription.planId).toBe('team-month');
    });

    it('schedules an annual to monthly switch', () => {
        const s: Subscription = { ...sub, planId: 'team-year' };
        const r = changePlan(s, 'team-month', '2026-03-16', PLANS);
        expect(r).toEqual({
            ok: true,
            subscription: { ...s, pendingPlanId: 'team-month' },
            chargeCents: 0,
            effective: 'renewal',
        });
    });
});

describe('changePlan seat limit', () => {
    it('refuses a scheduled change when seats exceed the new plan', () => {
        const s: Subscription = { ...sub, seats: 10 };
        expect(changePlan(s, 'starter-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'too_many_seats' });
    });
});

describe('changePlan trials', () => {
    const trial: Subscription = { ...sub, status: 'trialing', trialEnd: '2026-03-15' };

    it('applies a monthly to annual switch now at no charge', () => {
        const r = changePlan(trial, 'business-year', '2026-03-05', PLANS);
        expect(r).toEqual({
            ok: true,
            subscription: { ...trial, planId: 'business-year' },
            chargeCents: 0,
            effective: 'now',
        });
    });

    it('applies a trial downgrade now at no charge', () => {
        const s: Subscription = { ...trial, planId: 'business-month' };
        const r = changePlan(s, 'team-month', '2026-03-05', PLANS);
        expect(r).toEqual({
            ok: true,
            subscription: { ...s, planId: 'team-month' },
            chargeCents: 0,
            effective: 'now',
        });
    });

    it('never leaves a pending change on a trial', () => {
        const r = changePlan(trial, 'business-month', '2026-03-05', PLANS);
        expect(r.ok && 'pendingPlanId' in r.subscription).toBe(false);
    });

    it('refuses a trial change to the current plan', () => {
        expect(changePlan(trial, 'team-month', '2026-03-05', PLANS)).toEqual({ ok: false, reason: 'same_plan' });
    });

    it('refuses a trial change when seats exceed the new plan', () => {
        const s: Subscription = { ...trial, seats: 10 };
        expect(changePlan(s, 'starter-month', '2026-03-05', PLANS)).toEqual({ ok: false, reason: 'too_many_seats' });
    });

    it('keeps the trial end and period dates', () => {
        const r = changePlan(trial, 'business-year', '2026-03-05', PLANS);
        expect(r.ok && r.subscription.trialEnd).toBe('2026-03-15');
        expect(r.ok && r.subscription.periodStart).toBe('2026-03-01');
        expect(r.ok && r.subscription.periodEnd).toBe('2026-04-01');
    });
});
