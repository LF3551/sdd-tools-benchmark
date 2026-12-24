import { describe, expect, it } from 'vitest';
import { PLANS, changePlan, renew, type ChangeResult, type Plan, type Subscription } from '../src/subscriptions';

/** March 2026 has 31 days. */
const base: Subscription = {
    id: 'sub_1',
    customerId: 'cus_1',
    planId: 'team-month',
    status: 'active',
    seats: 3,
    periodStart: '2026-03-01',
    periodEnd: '2026-04-01',
};

const trial: Subscription = { ...base, status: 'trialing', trialEnd: '2026-03-20' };

function ok(result: ChangeResult) {
    if (!result.ok) throw new Error(`refused: ${result.reason}`);
    return result;
}

const refused = (reason: string) => ({ ok: false, reason });

describe('changePlan: upgrades', () => {
    it('applies at once and charges the difference for the unused days, today included', () => {
        // (4900 - 2400) * 3 * 16 / 31 = 3870.97
        const result = changePlan(base, 'business-month', '2026-03-16', PLANS);
        expect(result).toEqual({
            ok: true,
            subscription: { ...base, planId: 'business-month' },
            chargeCents: 3871,
            effective: 'now',
        });
    });

    it('costs the full difference on the first day', () => {
        expect(ok(changePlan(base, 'business-month', '2026-03-01', PLANS)).chargeCents).toBe(7500);
    });

    it('costs one day on the last day', () => {
        // 7500 / 31 = 241.94
        expect(ok(changePlan(base, 'business-month', '2026-03-31', PLANS)).chargeCents).toBe(242);
    });

    it('works on annual plans with the length of the year', () => {
        const annual: Subscription = { ...base, planId: 'team-year', periodStart: '2026-01-01', periodEnd: '2027-01-01' };
        // (49000 - 24000) * 3 * 184 / 365 = 37808.22
        expect(ok(changePlan(annual, 'business-year', '2026-07-01', PLANS)).chargeCents).toBe(37808);
    });

    const tiny: Plan[] = [
        { id: 'a', name: 'A', priceCents: 100, interval: 'month', maxSeats: 10 },
        { id: 'b', name: 'B', priceCents: 101, interval: 'month', maxSeats: 10 },
    ];
    // April has 30 days, so one cent over 15 days is exactly half a cent.
    const april: Subscription = { ...base, planId: 'a', seats: 1, periodStart: '2026-04-01', periodEnd: '2026-05-01' };

    it.each([
        ['2026-04-16', 1], // 15/30 = 0.5
        ['2026-04-17', 0], // 14/30 = 0.47
    ])('rounds half up (%s)', (today, cents) => {
        expect(ok(changePlan(april, 'b', today, tiny)).chargeCents).toBe(cents);
    });

    it('removes a pending change', () => {
        const result = ok(changePlan({ ...base, pendingPlanId: 'starter-month' }, 'business-month', '2026-03-16', PLANS));
        expect(result.subscription).not.toHaveProperty('pendingPlanId');
        expect(result.subscription.planId).toBe('business-month');
    });
});

describe('changePlan: scheduled changes', () => {
    it.each([
        ['a downgrade', 'starter-month'],
        ['monthly to a more expensive annual plan', 'business-year'],
    ])('schedules %s for the renewal', (_name, planId) => {
        expect(changePlan(base, planId, '2026-03-16', PLANS)).toEqual({
            ok: true,
            subscription: { ...base, pendingPlanId: planId },
            chargeCents: 0,
            effective: 'renewal',
        });
    });

    it('schedules annual to monthly', () => {
        const annual: Subscription = { ...base, planId: 'team-year', periodEnd: '2027-03-01' };
        const result = ok(changePlan(annual, 'business-month', '2026-03-16', PLANS));
        expect(result.effective).toBe('renewal');
        expect(result.subscription.planId).toBe('team-year');
    });

    it('schedules a move to an equally priced plan', () => {
        const plans: Plan[] = [...PLANS, { id: 'twin', name: 'Twin', priceCents: 2400, interval: 'month', maxSeats: 25 }];
        const result = ok(changePlan(base, 'twin', '2026-03-16', plans));
        expect(result).toMatchObject({ chargeCents: 0, effective: 'renewal' });
    });

    it('replaces an older pending change', () => {
        const result = ok(changePlan({ ...base, pendingPlanId: 'starter-month' }, 'team-year', '2026-03-16', PLANS));
        expect(result.subscription.pendingPlanId).toBe('team-year');
    });

    it('cancels the pending change when the current plan is asked for', () => {
        const pending: Subscription = { ...base, pendingPlanId: 'starter-month' };
        const result = ok(changePlan(pending, 'team-month', '2026-03-16', PLANS));
        expect(result).toMatchObject({ chargeCents: 0, effective: 'now' });
        expect(result.subscription).toStrictEqual(base);
        expect(pending.pendingPlanId).toBe('starter-month');
    });
});

describe('changePlan: trials', () => {
    it.each(['starter-month', 'business-month', 'team-year', 'business-year'])(
        'switches to %s at once for free',
        (planId) => {
            expect(changePlan(trial, planId, '2026-03-10', PLANS)).toStrictEqual({
                ok: true,
                subscription: { ...trial, planId },
                chargeCents: 0,
                effective: 'now',
            });
        },
    );
});

describe('changePlan: refusals', () => {
    const change = (sub: Subscription, planId: string) => changePlan(sub, planId, '2026-03-16', PLANS);

    it.each(['cancelled', 'past_due'] as const)('refuses a %s subscription', (status) => {
        expect(change({ ...base, status }, 'business-month')).toEqual(refused('not_allowed'));
    });

    it('refuses the current plan and the pending plan', () => {
        expect(change(base, 'team-month')).toEqual(refused('same_plan'));
        expect(change({ ...base, pendingPlanId: 'starter-month' }, 'starter-month')).toEqual(refused('same_plan'));
        expect(change(trial, 'team-month')).toEqual(refused('same_plan'));
    });

    it.each([
        ['immediate', { ...base, planId: 'starter-month', seats: 26 }, 'team-month'],
        ['scheduled', { ...base, seats: 4 }, 'starter-month'],
        ['trial', { ...trial, seats: 4 }, 'starter-month'],
    ])('refuses too many seats on an %s change', (_name, sub, planId) => {
        expect(change(sub, planId)).toEqual(refused('too_many_seats'));
    });

    it('accepts exactly the seat limit', () => {
        expect(change(base, 'starter-month').ok).toBe(true);
    });

    it('reports the first refusal in order', () => {
        const cancelled: Subscription = { ...base, status: 'cancelled' };
        expect(change(cancelled, 'nope')).toEqual(refused('unknown_plan'));
        expect(change(cancelled, 'team-month')).toEqual(refused('not_allowed'));
        expect(change({ ...base, seats: 4, pendingPlanId: 'starter-month' }, 'starter-month')).toEqual(refused('same_plan'));
    });

    it('throws when the current plan is not in the list', () => {
        expect(() => change({ ...base, planId: 'gone' }, 'team-month')).toThrow('Unknown plan: gone');
    });
});

describe('renew with a pending change', () => {
    it('moves to the pending plan, with its interval and price', () => {
        const pending: Subscription = { ...base, pendingPlanId: 'team-year' };
        const { subscription, chargeCents } = renew(pending, PLANS);
        expect(subscription).toStrictEqual({
            ...base,
            planId: 'team-year',
            periodStart: '2026-04-01',
            periodEnd: '2027-04-01',
        });
        expect(chargeCents).toBe(72000);
        expect(pending).toStrictEqual({ ...base, pendingPlanId: 'team-year' });
    });

    it('throws when the pending plan is not in the list', () => {
        expect(() => renew({ ...base, pendingPlanId: 'gone' }, PLANS)).toThrow('Unknown plan: gone');
    });
});
