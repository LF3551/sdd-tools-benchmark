import { describe, expect, it } from 'vitest';
import { PLANS, changePlan, renew, type Plan, type Subscription } from '../src/subscriptions';

// March 2026: a 31 day period.
const base: Subscription = {
    id: 'sub_1',
    customerId: 'cus_1',
    planId: 'team-month',
    status: 'active',
    seats: 3,
    periodStart: '2026-03-01',
    periodEnd: '2026-04-01',
};
const trial: Subscription = { ...base, status: 'trialing', trialEnd: '2026-03-15' };

function ok(sub: Subscription, planId: string, today = '2026-03-16', plans: Plan[] = PLANS) {
    const result = changePlan(sub, planId, today, plans);
    if (!result.ok) throw new Error(`refused: ${result.reason}`);
    return result;
}

function refusal(sub: Subscription, planId: string, plans: Plan[] = PLANS) {
    const result = changePlan(sub, planId, '2026-03-16', plans);
    return result.ok ? 'accepted' : result.reason;
}

const plan = (id: string, priceCents: number): Plan => ({ id, name: id, priceCents, interval: 'month', maxSeats: 25 });

describe('changePlan upgrades', () => {
    it('applies at once and charges the difference for the unused days, today included', () => {
        // (4900 - 2400) * 3 * 16 / 31 = 3870.97
        const result = ok(base, 'business-month');
        expect(result).toEqual({
            ok: true,
            effective: 'now',
            chargeCents: 3871,
            subscription: { ...base, planId: 'business-month' },
        });
    });

    it('costs the full difference on the first day', () => {
        expect(ok(base, 'business-month', '2026-03-01').chargeCents).toBe(7500);
    });

    it('costs one day on the last day', () => {
        // 7500 / 31 = 241.94
        expect(ok(base, 'business-month', '2026-03-31').chargeCents).toBe(242);
    });

    it.each([
        [101, 1], // 1 * 15 / 30 = 0.5
        [103, 2], // 3 * 15 / 30 = 1.5
        [105, 3], // 5 * 15 / 30 = 2.5
    ])('rounds half a cent up (new price %i)', (price, charge) => {
        const sub = { ...base, planId: 'a', seats: 1, periodStart: '2026-04-01', periodEnd: '2026-05-01' };
        expect(ok(sub, 'b', '2026-04-16', [plan('a', 100), plan('b', price)]).chargeCents).toBe(charge);
    });

    it('prorates an annual upgrade over the days of the year', () => {
        // (49000 - 24000) * 3 * 182 / 365 = 37397.26
        const sub = { ...base, planId: 'team-year', periodStart: '2026-01-01', periodEnd: '2027-01-01' };
        expect(ok(sub, 'business-year', '2026-07-03').chargeCents).toBe(37397);
    });

    it('removes a pending change', () => {
        const result = ok({ ...base, pendingPlanId: 'starter-month' }, 'business-month');
        expect(result.subscription).not.toHaveProperty('pendingPlanId');
    });
});

describe('changePlan scheduled changes', () => {
    it.each(['starter-month', 'team-year', 'business-year'])('schedules %s for the renewal', (planId) => {
        expect(ok(base, planId)).toEqual({
            ok: true,
            effective: 'renewal',
            chargeCents: 0,
            subscription: { ...base, pendingPlanId: planId },
        });
    });

    it('schedules a switch from annual to monthly', () => {
        const result = ok({ ...base, planId: 'team-year' }, 'business-month');
        expect(result.effective).toBe('renewal');
        expect(result.subscription.planId).toBe('team-year');
    });

    it('schedules a move to an equal price', () => {
        const sub = { ...base, planId: 'a' };
        const result = ok(sub, 'b', '2026-03-16', [plan('a', 100), plan('b', 100)]);
        expect(result.effective).toBe('renewal');
        expect(result.chargeCents).toBe(0);
    });

    it('replaces an earlier pending change', () => {
        const result = ok({ ...base, pendingPlanId: 'starter-month' }, 'team-year');
        expect(result.subscription.pendingPlanId).toBe('team-year');
    });

    it('cancels the pending change when the current plan is asked for', () => {
        const result = ok({ ...base, pendingPlanId: 'starter-month' }, 'team-month');
        expect(result).toEqual({ ok: true, effective: 'now', chargeCents: 0, subscription: base });
        expect(result.subscription).not.toHaveProperty('pendingPlanId');
    });
});

describe('changePlan trials', () => {
    it.each(['business-month', 'starter-month', 'team-year', 'business-year'])(
        'applies %s at once for free and keeps the dates',
        (planId) => {
            expect(ok(trial, planId, '2026-03-05')).toEqual({
                ok: true,
                effective: 'now',
                chargeCents: 0,
                subscription: { ...trial, planId },
            });
        },
    );
});

describe('changePlan refusals', () => {
    it('refuses an unknown plan', () => {
        expect(refusal(base, 'gold')).toBe('unknown_plan');
        expect(refusal({ ...base, planId: 'gone' }, 'team-month')).toBe('unknown_plan');
    });

    it.each(['cancelled', 'past_due'] as const)('refuses a %s subscription', (status) => {
        expect(refusal({ ...base, status }, 'business-month')).toBe('not_allowed');
    });

    it('refuses the current plan and the pending plan', () => {
        expect(refusal(base, 'team-month')).toBe('same_plan');
        expect(refusal(trial, 'team-month')).toBe('same_plan');
        expect(refusal({ ...base, pendingPlanId: 'starter-month' }, 'starter-month')).toBe('same_plan');
    });

    it.each([
        ['immediate', { ...base, planId: 'starter-month', seats: 26 }, 'team-month'],
        ['scheduled', { ...base, seats: 4 }, 'starter-month'],
        ['other interval', { ...base, planId: 'business-month', seats: 26 }, 'team-year'],
        ['trial', { ...trial, seats: 4 }, 'starter-month'],
    ])('refuses too many seats (%s)', (_name, sub, planId) => {
        expect(refusal(sub, planId)).toBe('too_many_seats');
    });

    it('allows exactly the maximum number of seats', () => {
        expect(refusal(base, 'starter-month')).toBe('accepted');
    });

    it('reports the first of several refusals', () => {
        const cancelled: Subscription = { ...base, status: 'cancelled', seats: 300 };
        expect(refusal(cancelled, 'gold')).toBe('unknown_plan');
        expect(refusal(cancelled, 'team-month')).toBe('not_allowed');
        expect(refusal({ ...base, seats: 30 }, 'team-month')).toBe('same_plan');
        expect(refusal({ ...base, seats: 30, pendingPlanId: 'team-year' }, 'team-year')).toBe('same_plan');
    });
});

describe('changePlan input', () => {
    it.each(['business-month', 'starter-month', 'team-month'])('does not modify the given subscription (%s)', (planId) => {
        const sub = Object.freeze({ ...base, pendingPlanId: 'team-year' });
        const result = ok(sub, planId);
        expect(result.subscription).not.toBe(sub);
        expect(sub).toEqual({ ...base, pendingPlanId: 'team-year' });
    });
});

describe('renew with a pending change', () => {
    it('moves to the pending plan, its interval and its price', () => {
        const sub = Object.freeze({ ...base, pendingPlanId: 'business-year' });
        const { subscription, chargeCents } = renew(sub, PLANS);
        expect(subscription).toEqual({
            ...base,
            planId: 'business-year',
            periodStart: '2026-04-01',
            periodEnd: '2027-04-01',
        });
        expect(subscription).not.toHaveProperty('pendingPlanId');
        expect(chargeCents).toBe(147000);
        expect(sub.planId).toBe('team-month');
    });

    it('moves from annual to monthly', () => {
        const sub = { ...base, planId: 'team-year', periodStart: '2025-04-01', pendingPlanId: 'starter-month' };
        const { subscription, chargeCents } = renew(sub, PLANS);
        expect(subscription.periodEnd).toBe('2026-05-01');
        expect(chargeCents).toBe(2700);
    });

    it('throws when the pending plan no longer exists', () => {
        expect(() => renew({ ...base, pendingPlanId: 'gone' }, PLANS)).toThrow('gone');
    });
});
