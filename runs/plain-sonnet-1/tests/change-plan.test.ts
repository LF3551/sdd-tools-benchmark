import { describe, expect, it } from 'vitest';
import { PLANS, changePlan, renew, type Plan, type Status, type Subscription } from '../src/subscriptions';

/** March 2026 has 31 days. */
const sub: Subscription = Object.freeze({
    id: 'sub_1',
    customerId: 'cus_1',
    planId: 'team-month',
    status: 'active',
    seats: 3,
    periodStart: '2026-03-01',
    periodEnd: '2026-04-01',
});

const trial: Subscription = { ...sub, status: 'trialing', trialEnd: '2026-03-20' };

function accepted(s: Subscription, planId: string, today = '2026-03-16', plans = PLANS) {
    const result = changePlan(s, planId, today, plans);
    if (!result.ok) throw new Error(`Refused: ${result.reason}`);
    return result;
}

function refusal(s: Subscription, planId: string) {
    const result = changePlan(s, planId, '2026-03-16', PLANS);
    return result.ok ? undefined : result.reason;
}

const plan = (id: string, priceCents: number, interval: Plan['interval'] = 'month'): Plan => ({
    id,
    name: id,
    priceCents,
    interval,
    maxSeats: 10,
});

describe('upgrades', () => {
    it('apply now and charge the difference for the unused days', () => {
        // (4900 - 2400) * 3 * 16 / 31 = 3870.97
        expect(accepted(sub, 'business-month')).toEqual({
            ok: true,
            subscription: { ...sub, planId: 'business-month' },
            chargeCents: 3871,
            effective: 'now',
        });
    });

    it.each([
        ['2026-03-01', 7500],
        ['2026-03-31', 242],
    ])('count %s as an unused day', (today, cents) => {
        expect(accepted(sub, 'business-month', today).chargeCents).toBe(cents);
    });

    it.each([
        [101, 51],
        [103, 52],
        [100, 50],
    ])('round a difference of %i over half the period half up', (difference, cents) => {
        const plans = [plan('a', 1000), plan('b', 1000 + difference)];
        const april: Subscription = { ...sub, planId: 'a', seats: 1, periodStart: '2026-04-01', periodEnd: '2026-05-01' };
        expect(accepted(april, 'b', '2026-04-16', plans).chargeCents).toBe(cents);
    });

    it('prorate annual plans over the days of the year', () => {
        const annual: Subscription = { ...sub, planId: 'team-year', periodStart: '2026-01-01', periodEnd: '2027-01-01' };
        // 25000 * 3 * 184 / 365 = 37808.2
        expect(accepted(annual, 'business-year', '2026-07-01').chargeCents).toBe(37808);
    });

    it('remove a pending change', () => {
        const result = accepted({ ...sub, pendingPlanId: 'starter-month' }, 'business-month');
        expect(result.subscription).not.toHaveProperty('pendingPlanId');
        expect(result.subscription.planId).toBe('business-month');
    });
});

describe('scheduled changes', () => {
    it.each([
        ['a cheaper plan', 'starter-month'],
        ['a dearer annual plan', 'business-year'],
    ])('wait for the renewal when moving to %s', (_, planId) => {
        expect(accepted(sub, planId)).toEqual({
            ok: true,
            subscription: { ...sub, pendingPlanId: planId },
            chargeCents: 0,
            effective: 'renewal',
        });
    });

    it('wait for the renewal when the price is equal', () => {
        const plans = [...PLANS, plan('team-alt', 2400)];
        expect(accepted(sub, 'team-alt', '2026-03-16', plans).effective).toBe('renewal');
    });

    it('wait for the renewal when moving from annual to monthly, even if dearer', () => {
        const plans = [...PLANS, plan('huge-month', 99000)];
        const annual: Subscription = { ...sub, planId: 'team-year' };
        expect(accepted(annual, 'huge-month', '2026-03-16', plans).effective).toBe('renewal');
    });

    it('replace the earlier pending change', () => {
        const result = accepted({ ...sub, pendingPlanId: 'starter-month' }, 'team-year');
        expect(result.subscription.pendingPlanId).toBe('team-year');
    });

    it('are cancelled by asking for the current plan', () => {
        const pending = Object.freeze({ ...sub, pendingPlanId: 'starter-month' });
        const result = accepted(pending, 'team-month');
        expect(result).toEqual({ ok: true, subscription: sub, chargeCents: 0, effective: 'now' });
        expect(result.subscription).not.toHaveProperty('pendingPlanId');
    });
});

describe('trials', () => {
    it.each(['business-month', 'starter-month', 'team-year'])('switch to %s now and for free', (planId) => {
        expect(accepted(trial, planId)).toEqual({
            ok: true,
            subscription: { ...trial, planId },
            chargeCents: 0,
            effective: 'now',
        });
    });
});

describe('refusals', () => {
    const crowded: Subscription = { ...sub, seats: 26 };

    it('refuses an unknown plan', () => {
        expect(refusal(sub, 'nope')).toBe('unknown_plan');
    });

    it.each<Status>(['cancelled', 'past_due'])('refuses a %s subscription', (status) => {
        expect(refusal({ ...sub, status }, 'business-month')).toBe('not_allowed');
    });

    it('refuses the current plan and the pending plan', () => {
        expect(refusal(sub, 'team-month')).toBe('same_plan');
        expect(refusal({ ...sub, pendingPlanId: 'starter-month' }, 'starter-month')).toBe('same_plan');
    });

    it.each([
        ['an immediate change', { ...sub, planId: 'starter-month' }, 'team-month'],
        ['a scheduled change', { ...sub, planId: 'business-month' }, 'team-month'],
        ['a trial', { ...trial, planId: 'business-month' }, 'team-month'],
    ] as [string, Subscription, string][])('refuses too many seats on %s', (_, s, planId) => {
        expect(refusal({ ...s, seats: 26 }, planId)).toBe('too_many_seats');
    });

    it('allows exactly the maximum number of seats', () => {
        expect(accepted({ ...sub, seats: 3 }, 'starter-month').ok).toBe(true);
    });

    it('reports the first refusal that applies', () => {
        expect(refusal({ ...sub, status: 'cancelled' }, 'nope')).toBe('unknown_plan');
        expect(refusal({ ...sub, status: 'cancelled' }, 'team-month')).toBe('not_allowed');
        expect(refusal({ ...crowded, status: 'past_due' }, 'starter-month')).toBe('not_allowed');
        expect(refusal(crowded, 'team-month')).toBe('same_plan');
    });

    it('throws when the current plan is missing from the list', () => {
        expect(() => changePlan({ ...sub, planId: 'gone' }, 'team-month', '2026-03-16', PLANS)).toThrow(
            'Unknown plan: gone',
        );
    });
});

describe('renewal with a pending change', () => {
    it('runs the new period on the pending plan', () => {
        const pending = Object.freeze({ ...sub, pendingPlanId: 'team-year' });
        const { subscription, chargeCents } = renew(pending, PLANS);
        expect(subscription).toEqual({
            ...sub,
            planId: 'team-year',
            periodStart: '2026-04-01',
            periodEnd: '2027-04-01',
        });
        expect(subscription).not.toHaveProperty('pendingPlanId');
        expect(chargeCents).toBe(72000);
    });

    it('throws when the pending plan is missing from the list', () => {
        expect(() => renew({ ...sub, pendingPlanId: 'gone' }, PLANS)).toThrow('Unknown plan: gone');
    });
});
