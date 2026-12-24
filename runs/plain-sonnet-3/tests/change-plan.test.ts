import { describe, expect, it } from 'vitest';
import { PLANS, changePlan, renew, type Plan, type Status, type Subscription } from '../src/subscriptions';

// March 2026 has 31 days.
const sub: Subscription = Object.freeze({
    id: 'sub_1',
    customerId: 'cus_1',
    planId: 'team-month',
    status: 'active',
    seats: 3,
    periodStart: '2026-03-01',
    periodEnd: '2026-04-01',
});

const trial: Subscription = Object.freeze({ ...sub, status: 'trialing', trialEnd: '2026-03-20' });

function change(from: Subscription, planId: string, today = '2026-03-16', plans: Plan[] = PLANS) {
    const result = changePlan(from, planId, today, plans);
    if (!result.ok) throw new Error(`refused: ${result.reason}`);
    return result;
}

function refusal(from: Subscription, planId: string) {
    const result = changePlan(from, planId, '2026-03-16', PLANS);
    return result.ok ? 'accepted' : result.reason;
}

describe('upgrades', () => {
    it('applies at once and charges the difference for the unused days, today included', () => {
        // (4900 - 2400) * 3 * 16 / 31 = 3870.97
        expect(change(sub, 'business-month')).toEqual({
            ok: true,
            subscription: { ...sub, planId: 'business-month' },
            chargeCents: 3871,
            effective: 'now',
        });
    });

    it('charges the full difference on the first day', () => {
        expect(change(sub, 'business-month', '2026-03-01').chargeCents).toBe(7500);
    });

    it('charges one day on the last day', () => {
        // 7500 / 31 = 241.94
        expect(change(sub, 'business-month', '2026-03-31').chargeCents).toBe(242);
    });

    it.each([
        [1, 1], // 0.5
        [3, 2], // 1.5
        [5, 3], // 2.5
    ])('rounds half up: price difference %i over half a period costs %i', (difference, charge) => {
        const plans: Plan[] = [
            { id: 'a', name: 'A', priceCents: 100, interval: 'month', maxSeats: 9 },
            { id: 'b', name: 'B', priceCents: 100 + difference, interval: 'month', maxSeats: 9 },
        ];
        const april = { ...sub, planId: 'a', seats: 1, periodStart: '2026-04-01', periodEnd: '2026-05-01' };
        expect(change(april, 'b', '2026-04-16', plans).chargeCents).toBe(charge);
    });

    it('prorates an annual upgrade over the year', () => {
        const annual = { ...sub, planId: 'team-year', periodStart: '2026-01-01', periodEnd: '2027-01-01' };
        // (49000 - 24000) * 3 * 184 / 365 = 37808.22
        expect(change(annual, 'business-year', '2026-07-01').chargeCents).toBe(37808);
    });

    it('removes a pending change', () => {
        const result = change({ ...sub, pendingPlanId: 'starter-month' }, 'business-month');
        expect(result.effective).toBe('now');
        expect(result.subscription).not.toHaveProperty('pendingPlanId');
    });
});

describe('scheduled changes', () => {
    it.each([
        ['a downgrade', 'starter-month'],
        ['monthly to a more expensive annual plan', 'business-year'],
    ])('schedules %s without a charge', (_, planId) => {
        expect(change(sub, planId)).toEqual({
            ok: true,
            subscription: { ...sub, pendingPlanId: planId },
            chargeCents: 0,
            effective: 'renewal',
        });
    });

    it('schedules a move from annual to monthly', () => {
        const result = change({ ...sub, planId: 'team-year' }, 'business-month');
        expect(result.effective).toBe('renewal');
        expect(result.chargeCents).toBe(0);
    });

    it('schedules a move to an equally priced plan', () => {
        const plans: Plan[] = [...PLANS, { ...PLANS[1], id: 'team-alt' }];
        expect(change(sub, 'team-alt', '2026-03-16', plans).effective).toBe('renewal');
    });

    it('replaces an older pending change', () => {
        const result = change({ ...sub, pendingPlanId: 'starter-month' }, 'team-year');
        expect(result.subscription.pendingPlanId).toBe('team-year');
    });

    it('cancels the pending change when the current plan is requested', () => {
        const pending = Object.freeze({ ...sub, pendingPlanId: 'starter-month' });
        const result = change(pending, 'team-month');
        expect(result).toEqual({ ok: true, subscription: sub, chargeCents: 0, effective: 'now' });
        expect(result.subscription).not.toHaveProperty('pendingPlanId');
        expect(pending.pendingPlanId).toBe('starter-month');
    });
});

describe('trials', () => {
    it.each(['starter-month', 'business-month', 'team-year', 'business-year'])(
        'moves to %s at once, free, keeping the dates',
        (planId) => {
            expect(change(trial, planId)).toEqual({
                ok: true,
                subscription: { ...trial, planId },
                chargeCents: 0,
                effective: 'now',
            });
        },
    );
});

describe('refusals', () => {
    it('refuses an unknown plan', () => {
        expect(refusal(sub, 'nope')).toBe('unknown_plan');
    });

    it.each<Status>(['cancelled', 'past_due'])('refuses a %s subscription', (status) => {
        expect(refusal({ ...sub, status }, 'business-month')).toBe('not_allowed');
    });

    it('refuses the current plan', () => {
        expect(refusal(sub, 'team-month')).toBe('same_plan');
        expect(refusal(trial, 'team-month')).toBe('same_plan');
    });

    it('refuses the plan that is already pending', () => {
        expect(refusal({ ...sub, pendingPlanId: 'starter-month' }, 'starter-month')).toBe('same_plan');
    });

    it.each([
        ['scheduled', { ...sub, seats: 4 }, 'starter-month'],
        ['trial', { ...trial, seats: 4 }, 'starter-month'],
        ['immediate', { ...sub, seats: 26, planId: 'starter-month' }, 'team-month'],
    ])('refuses too many seats for a %s change', (_, from, planId) => {
        expect(refusal(from, planId)).toBe('too_many_seats');
    });

    it('allows exactly the seat limit', () => {
        expect(refusal(sub, 'starter-month')).toBe('accepted');
    });

    it('reports the first refusal in the agreed order', () => {
        const cancelled: Subscription = { ...sub, status: 'cancelled', seats: 999 };
        expect(refusal(cancelled, 'nope')).toBe('unknown_plan');
        expect(refusal(cancelled, 'team-month')).toBe('not_allowed');
        expect(refusal({ ...sub, seats: 999 }, 'team-month')).toBe('same_plan');
    });

    it('throws when the current plan is missing from the list', () => {
        expect(() => changePlan({ ...sub, planId: 'gone' }, 'team-month', '2026-03-16', PLANS)).toThrow(
            'Unknown plan: gone',
        );
    });
});

describe('renewal with a pending change', () => {
    it('runs the new period on the pending plan', () => {
        const pending = Object.freeze({ ...sub, pendingPlanId: 'business-year' });
        const { subscription, chargeCents } = renew(pending, PLANS);
        expect(subscription).toEqual({
            ...sub,
            planId: 'business-year',
            periodStart: '2026-04-01',
            periodEnd: '2027-04-01',
        });
        expect(subscription).not.toHaveProperty('pendingPlanId');
        expect(chargeCents).toBe(147000);
    });

    it('throws when the pending plan is missing from the list', () => {
        expect(() => renew({ ...sub, pendingPlanId: 'gone' }, PLANS)).toThrow('Unknown plan: gone');
    });
});
