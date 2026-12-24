import { describe, expect, it } from 'vitest';
import { PLANS, changePlan, renew, type Plan, type Subscription } from '../src/subscriptions';

const sub: Subscription = {
    id: 'sub_1',
    customerId: 'cus_1',
    planId: 'team-month',
    status: 'active',
    seats: 4,
    periodStart: '2026-03-01',
    periodEnd: '2026-04-01',
};

const TODAY_MID = '2026-03-16'; // 16 unused days of a 31-day period

describe('changePlan: upgrades', () => {
    it('applies immediately and charges the prorated difference', () => {
        // (4900 - 2400) * 4 seats * 16 days / 31 days = 5161.29 -> 5161
        const result = changePlan(sub, 'business-month', TODAY_MID, PLANS);
        expect(result).toEqual({
            ok: true,
            subscription: { ...sub, planId: 'business-month' },
            chargeCents: 5161,
            effective: 'now',
        });
    });

    it('charges the full difference on the first day of the period', () => {
        const result = changePlan(sub, 'business-month', '2026-03-01', PLANS);
        expect(result.ok && result.chargeCents).toBe(10000);
    });

    it('does not move the period dates', () => {
        const result = changePlan(sub, 'business-month', TODAY_MID, PLANS);
        expect(result.ok && result.subscription.periodStart).toBe('2026-03-01');
        expect(result.ok && result.subscription.periodEnd).toBe('2026-04-01');
    });

    it('rounds the prorated charge half up to the cent', () => {
        const plans: Plan[] = [
            { id: 'a', name: 'A', priceCents: 100, interval: 'month', maxSeats: 10 },
            { id: 'b', name: 'B', priceCents: 101, interval: 'month', maxSeats: 10 },
        ];
        const base: Subscription = { ...sub, planId: 'a', seats: 1, periodStart: '2026-04-01', periodEnd: '2026-05-01' };
        // 1 cent * 1 seat * 15 days / 30 days = 0.5 -> 1 cent
        expect(changePlan(base, 'b', '2026-04-16', plans)).toMatchObject({ ok: true, chargeCents: 1 });
        // 1 cent * 1 seat * 12 days / 30 days = 0.4 -> 0 cents
        expect(changePlan(base, 'b', '2026-04-19', plans)).toMatchObject({ ok: true, chargeCents: 0 });
    });

    it('removes a pending change', () => {
        const pending: Subscription = { ...sub, pendingPlanId: 'starter-month' };
        const result = changePlan(pending, 'business-month', TODAY_MID, PLANS);
        expect(result.ok && result.subscription.pendingPlanId).toBeUndefined();
        expect(result.ok && 'pendingPlanId' in result.subscription).toBe(false);
    });
});

describe('changePlan: downgrades and interval switches', () => {
    it('schedules a downgrade for the renewal without a charge', () => {
        const small: Subscription = { ...sub, seats: 2 };
        const result = changePlan(small, 'starter-month', TODAY_MID, PLANS);
        expect(result.ok && result.subscription.planId).toBe('team-month');
        expect(result.ok && result.subscription.pendingPlanId).toBe('starter-month');
        expect(result).toMatchObject({ ok: true, chargeCents: 0, effective: 'renewal' });
    });

    it('schedules a same-interval move to an equal price', () => {
        const plans: Plan[] = [
            { id: 'a', name: 'A', priceCents: 100, interval: 'month', maxSeats: 10 },
            { id: 'b', name: 'B', priceCents: 100, interval: 'month', maxSeats: 10 },
        ];
        expect(changePlan({ ...sub, planId: 'a' }, 'b', TODAY_MID, plans)).toMatchObject({
            ok: true,
            effective: 'renewal',
            chargeCents: 0,
        });
    });

    it('schedules a monthly to annual switch even when the price is higher', () => {
        const result = changePlan(sub, 'business-year', TODAY_MID, PLANS);
        expect(result).toMatchObject({ ok: true, chargeCents: 0, effective: 'renewal' });
        expect(result.ok && result.subscription.pendingPlanId).toBe('business-year');
    });

    it('schedules an annual to monthly switch', () => {
        const annual: Subscription = { ...sub, planId: 'team-year', seats: 2, periodEnd: '2027-03-01' };
        const result = changePlan(annual, 'starter-month', TODAY_MID, PLANS);
        expect(result).toMatchObject({ ok: true, chargeCents: 0, effective: 'renewal' });
    });

    it('replaces an older pending change with the new one', () => {
        const pending: Subscription = { ...sub, pendingPlanId: 'starter-month' };
        const result = changePlan(pending, 'team-year', TODAY_MID, PLANS);
        expect(result).toMatchObject({ ok: true, effective: 'renewal' });
        expect(result.ok && result.subscription.pendingPlanId).toBe('team-year');
    });
});

describe('changePlan: same plan and cancelling a pending change', () => {
    it('refuses the current plan when nothing is pending', () => {
        expect(changePlan(sub, 'team-month', TODAY_MID, PLANS)).toEqual({ ok: false, reason: 'same_plan' });
    });

    it('refuses the plan that is already pending', () => {
        const pending: Subscription = { ...sub, pendingPlanId: 'starter-month' };
        expect(changePlan(pending, 'starter-month', TODAY_MID, PLANS)).toEqual({ ok: false, reason: 'same_plan' });
    });

    it('cancels a pending change when the current plan is requested', () => {
        const pending: Subscription = { ...sub, pendingPlanId: 'starter-month' };
        const result = changePlan(pending, 'team-month', TODAY_MID, PLANS);
        expect(result).toMatchObject({ ok: true, chargeCents: 0, effective: 'now' });
        expect(result.ok && 'pendingPlanId' in result.subscription).toBe(false);
        expect(result.ok && result.subscription.planId).toBe('team-month');
    });
});

describe('changePlan: refusals', () => {
    it('reports an unknown plan', () => {
        expect(changePlan(sub, 'nope', TODAY_MID, PLANS)).toEqual({ ok: false, reason: 'unknown_plan' });
    });

    it('refuses cancelled and past-due subscriptions', () => {
        expect(changePlan({ ...sub, status: 'cancelled' }, 'business-month', TODAY_MID, PLANS)).toEqual({
            ok: false,
            reason: 'not_allowed',
        });
        expect(changePlan({ ...sub, status: 'past_due' }, 'business-month', TODAY_MID, PLANS)).toEqual({
            ok: false,
            reason: 'not_allowed',
        });
    });

    it('refuses too many seats for immediate, scheduled and trial changes', () => {
        const seats5: Subscription = { ...sub, seats: 5 };
        expect(changePlan(seats5, 'starter-month', TODAY_MID, PLANS)).toEqual({ ok: false, reason: 'too_many_seats' });
        expect(changePlan({ ...seats5, planId: 'starter-month' }, 'team-month', TODAY_MID, PLANS)).toMatchObject({
            ok: true,
        });
        expect(changePlan(seats5, 'team-year', TODAY_MID, PLANS)).toMatchObject({ ok: true, effective: 'renewal' });
        const bigPlan: Subscription = { ...sub, seats: 30 };
        expect(changePlan(bigPlan, 'team-year', TODAY_MID, PLANS)).toEqual({ ok: false, reason: 'too_many_seats' });
        expect(changePlan({ ...bigPlan, planId: 'business-month' }, 'starter-month', TODAY_MID, PLANS)).toEqual({
            ok: false,
            reason: 'too_many_seats',
        });
        const trial: Subscription = { ...sub, status: 'trialing', seats: 5, trialEnd: '2026-03-20' };
        expect(changePlan(trial, 'starter-month', TODAY_MID, PLANS)).toEqual({ ok: false, reason: 'too_many_seats' });
    });

    it('reports the first refusal in order: unknown_plan, not_allowed, same_plan, too_many_seats', () => {
        const cancelled: Subscription = { ...sub, status: 'cancelled' };
        expect(changePlan(cancelled, 'nope', TODAY_MID, PLANS)).toEqual({ ok: false, reason: 'unknown_plan' });
        expect(changePlan(cancelled, 'team-month', TODAY_MID, PLANS)).toEqual({ ok: false, reason: 'not_allowed' });
        const sameAndTooBig: Subscription = { ...sub, seats: 5, planId: 'starter-month' };
        expect(changePlan(sameAndTooBig, 'starter-month', TODAY_MID, PLANS)).toEqual({
            ok: false,
            reason: 'same_plan',
        });
    });
});

describe('changePlan: trials', () => {
    const trial: Subscription = { ...sub, status: 'trialing', seats: 2, trialEnd: '2026-03-20' };

    it('applies an upgrade at no cost and keeps trial and period dates', () => {
        expect(changePlan(trial, 'business-month', TODAY_MID, PLANS)).toEqual({
            ok: true,
            subscription: { ...trial, planId: 'business-month' },
            chargeCents: 0,
            effective: 'now',
        });
    });

    it('applies a downgrade or interval switch immediately at no cost', () => {
        expect(changePlan(trial, 'starter-month', TODAY_MID, PLANS)).toMatchObject({
            ok: true,
            chargeCents: 0,
            effective: 'now',
        });
        const result = changePlan(trial, 'business-year', TODAY_MID, PLANS);
        expect(result).toMatchObject({ ok: true, chargeCents: 0, effective: 'now' });
        expect(result.ok && result.subscription.pendingPlanId).toBeUndefined();
        expect(result.ok && result.subscription.trialEnd).toBe('2026-03-20');
    });
});

describe('changePlan: immutability', () => {
    it('does not modify the subscription it was given', () => {
        const input: Subscription = { ...sub };
        const snapshot = structuredClone(input);
        changePlan(input, 'starter-month', TODAY_MID, PLANS);
        changePlan(input, 'business-month', TODAY_MID, PLANS);
        expect(input).toEqual(snapshot);
    });
});

describe('renew with a pending change', () => {
    it('runs the new period on the pending plan and charges its price', () => {
        const pending: Subscription = { ...sub, pendingPlanId: 'team-year' };
        const { subscription, chargeCents } = renew(pending, PLANS);
        expect(subscription.planId).toBe('team-year');
        expect(subscription.periodStart).toBe('2026-04-01');
        expect(subscription.periodEnd).toBe('2027-04-01');
        expect(chargeCents).toBe(24000 * 4);
        expect('pendingPlanId' in subscription).toBe(false);
    });

    it('applies a pending downgrade at the renewal', () => {
        const pending: Subscription = { ...sub, pendingPlanId: 'starter-month' };
        const { subscription, chargeCents } = renew(pending, PLANS);
        expect(subscription.planId).toBe('starter-month');
        expect(subscription.periodEnd).toBe('2026-05-01');
        expect(chargeCents).toBe(900 * 4);
        expect('pendingPlanId' in subscription).toBe(false);
    });
});
