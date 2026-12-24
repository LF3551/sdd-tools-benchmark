import { describe, expect, it } from 'vitest';
import { PLANS, changePlan, renew, type Plan, type Subscription } from '../src/subscriptions';

const sub: Subscription = Object.freeze({
    id: 'sub_1',
    customerId: 'cus_1',
    planId: 'team-month',
    status: 'active',
    seats: 4,
    periodStart: '2026-03-01',
    periodEnd: '2026-04-01',
});

const trial: Subscription = { ...sub, status: 'trialing', trialEnd: '2026-03-20' };

function change(from: Subscription, planId: string, today = '2026-03-16', plans: Plan[] = PLANS) {
    return changePlan(from, planId, today, plans);
}

function changed(from: Subscription, planId: string, today?: string, plans?: Plan[]) {
    const result = change(from, planId, today, plans);
    if (!result.ok) throw new Error(`refused: ${result.reason}`);
    return result;
}

function plan(id: string, priceCents: number): Plan {
    return { id, name: id, priceCents, interval: 'month', maxSeats: 10 };
}

describe('changePlan refusals', () => {
    it.each<[string, Subscription, string, string]>([
        ['unknown new plan', sub, 'nope', 'unknown_plan'],
        ['unknown current plan', { ...sub, planId: 'gone' }, 'team-month', 'unknown_plan'],
        ['unknown before not allowed', { ...sub, status: 'cancelled' }, 'nope', 'unknown_plan'],
        ['cancelled', { ...sub, status: 'cancelled' }, 'business-month', 'not_allowed'],
        ['past due', { ...sub, status: 'past_due' }, 'business-month', 'not_allowed'],
        ['not allowed before same plan', { ...sub, status: 'past_due' }, 'team-month', 'not_allowed'],
        ['current plan', sub, 'team-month', 'same_plan'],
        ['pending plan', { ...sub, pendingPlanId: 'team-year' }, 'team-year', 'same_plan'],
        ['same plan before seats', { ...sub, seats: 30 }, 'team-month', 'same_plan'],
        ['seats, scheduled', sub, 'starter-month', 'too_many_seats'],
        ['seats, immediate', { ...sub, seats: 300 }, 'business-month', 'too_many_seats'],
        ['seats, trial', trial, 'starter-month', 'too_many_seats'],
        ['seats, cancel pending', { ...sub, seats: 30, pendingPlanId: 'business-month' }, 'team-month', 'too_many_seats'],
    ])('%s', (_name, from, planId, reason) => {
        expect(change(from, planId)).toEqual({ ok: false, reason });
    });

    it('allows seats equal to the maximum', () => {
        expect(change({ ...sub, seats: 3 }, 'starter-month').ok).toBe(true);
    });
});

describe('changePlan immediate upgrade', () => {
    it('charges the prorated difference and keeps the period', () => {
        expect(change(sub, 'business-month')).toStrictEqual({
            ok: true,
            subscription: { ...sub, planId: 'business-month' },
            chargeCents: 5161,
            effective: 'now',
        });
    });

    it('charges the full difference on the first day', () => {
        expect(changed(sub, 'business-month', '2026-03-01').chargeCents).toBe(10000);
    });

    it('charges one day on the last day', () => {
        expect(changed(sub, 'business-month', '2026-03-31').chargeCents).toBe(323);
    });

    it.each([
        [1, 1],
        [3, 2],
        [5, 3],
    ])('rounds half up for a difference of %i over half a period', (difference, charge) => {
        const plans = [plan('a', 100), plan('b', 100 + difference)];
        const from: Subscription = { ...sub, planId: 'a', seats: 1, periodStart: '2026-04-01', periodEnd: '2026-05-01' };
        expect(changed(from, 'b', '2026-04-16', plans).chargeCents).toBe(charge);
    });

    it('removes a pending change', () => {
        const result = changed({ ...sub, pendingPlanId: 'team-year' }, 'business-month');
        expect(result.subscription).not.toHaveProperty('pendingPlanId');
        expect(result.chargeCents).toBe(5161);
    });
});

describe('changePlan scheduled change', () => {
    it.each<[string, Subscription, string]>([
        ['downgrade', sub, 'starter-month'],
        ['monthly to annual', sub, 'business-year'],
        ['annual to monthly', { ...sub, planId: 'team-year' }, 'business-month'],
    ])('schedules a %s', (_name, from, planId) => {
        const seats = { ...from, seats: 3 };
        expect(change(seats, planId)).toStrictEqual({
            ok: true,
            subscription: { ...seats, pendingPlanId: planId },
            chargeCents: 0,
            effective: 'renewal',
        });
    });

    it('schedules an equally priced plan', () => {
        const plans = [plan('a', 100), plan('b', 100)];
        expect(changed({ ...sub, planId: 'a' }, 'b', '2026-03-16', plans).effective).toBe('renewal');
    });

    it('replaces the pending change', () => {
        const result = changed({ ...sub, pendingPlanId: 'team-year' }, 'business-year');
        expect(result.subscription.pendingPlanId).toBe('business-year');
    });

    it('cancels the pending change when the current plan is asked for', () => {
        const from = { ...sub, pendingPlanId: 'team-year' };
        expect(change(from, 'team-month')).toStrictEqual({ ok: true, subscription: { ...sub }, chargeCents: 0, effective: 'now' });
        expect(from.pendingPlanId).toBe('team-year');
    });
});

describe('changePlan during a trial', () => {
    it.each(['business-month', 'business-year', 'team-year'])('switches to %s now for free', (planId) => {
        expect(change(trial, planId)).toStrictEqual({
            ok: true,
            subscription: { ...trial, planId },
            chargeCents: 0,
            effective: 'now',
        });
    });

    it('applies a downgrade now', () => {
        expect(changed({ ...trial, seats: 2 }, 'starter-month').subscription.planId).toBe('starter-month');
    });
});

describe('renew with a pending change', () => {
    it('moves from monthly to annual', () => {
        const from = { ...sub, pendingPlanId: 'business-year' };
        expect(renew(from, PLANS)).toStrictEqual({
            subscription: { ...sub, planId: 'business-year', periodStart: '2026-04-01', periodEnd: '2027-04-01' },
            chargeCents: 196000,
        });
        expect(from.pendingPlanId).toBe('business-year');
    });

    it('moves from annual to monthly', () => {
        const from: Subscription = { ...sub, planId: 'team-year', periodEnd: '2027-03-01', pendingPlanId: 'team-month' };
        const { subscription, chargeCents } = renew(from, PLANS);
        expect(subscription.periodEnd).toBe('2027-04-01');
        expect(subscription.planId).toBe('team-month');
        expect(chargeCents).toBe(9600);
    });

    it('rejects an unknown pending plan', () => {
        expect(() => renew({ ...sub, pendingPlanId: 'gone' }, PLANS)).toThrow('Unknown plan: gone');
    });
});
