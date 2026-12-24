import { describe, expect, it } from 'vitest';
import { PLANS, changePlan, renew, type Plan, type Subscription } from '../src/subscriptions';

const active: Subscription = {
    id: 'sub_1',
    customerId: 'cus_1',
    planId: 'team-month',
    status: 'active',
    seats: 4,
    periodStart: '2026-03-01',
    periodEnd: '2026-04-01',
};

const trialing: Subscription = { ...active, status: 'trialing', trialEnd: '2026-03-15' };

const plan = (id: string, priceCents: number, extra: Partial<Plan> = {}): Plan => ({
    id,
    name: id,
    priceCents,
    interval: 'month',
    maxSeats: 100,
    ...extra,
});

function change(sub: Subscription, planId: string, today = '2026-03-16', plans: Plan[] = PLANS) {
    const result = changePlan(sub, planId, today, plans);
    if (!result.ok) throw new Error(`refused: ${result.reason}`);
    return result;
}

function reason(sub: Subscription, planId: string, plans: Plan[] = PLANS) {
    const result = changePlan(sub, planId, '2026-03-16', plans);
    return result.ok ? 'ok' : result.reason;
}

describe('changePlan refusals', () => {
    const cancelled: Subscription = { ...active, status: 'cancelled' };

    it('refuses an unknown plan', () => {
        expect(reason(active, 'nope')).toBe('unknown_plan');
    });

    it.each(['cancelled', 'past_due'] as const)('does not allow a %s subscription to change', (status) => {
        expect(reason({ ...active, status }, 'business-month')).toBe('not_allowed');
    });

    it('refuses the current plan', () => {
        expect(reason(active, 'team-month')).toBe('same_plan');
    });

    it.each([
        ['immediate', active, 'business-month'],
        ['scheduled', active, 'starter-month'],
        ['interval switch', active, 'team-year'],
        ['trial', trialing, 'starter-month'],
    ])('refuses too many seats for a %s change', (_kind, sub, planId) => {
        const plans = PLANS.map((p) => (p.id === planId ? { ...p, maxSeats: 3 } : p));
        expect(reason(sub, planId, plans)).toBe('too_many_seats');
    });

    it('accepts seats equal to the limit', () => {
        expect(reason({ ...active, seats: 3 }, 'starter-month')).toBe('ok');
    });

    it('reports unknown_plan before not_allowed', () => {
        expect(reason(cancelled, 'nope')).toBe('unknown_plan');
    });

    it('reports not_allowed before same_plan and too_many_seats', () => {
        expect(reason(cancelled, 'team-month')).toBe('not_allowed');
        expect(reason({ ...cancelled, seats: 4 }, 'starter-month')).toBe('not_allowed');
    });

    it('reports same_plan before too_many_seats', () => {
        expect(reason({ ...active, seats: 30 }, 'team-month')).toBe('same_plan');
        expect(reason({ ...active, seats: 30, pendingPlanId: 'starter-month' }, 'starter-month')).toBe('same_plan');
    });

    it('throws when the current plan is missing from the catalogue', () => {
        expect(() => changePlan({ ...active, planId: 'gone' }, 'team-month', '2026-03-16', PLANS)).toThrow('gone');
    });
});

describe('changePlan upgrades', () => {
    it('applies at once and charges the unused part of the difference', () => {
        const result = change(active, 'business-month');
        // 2500 * 4 * 16 / 31 = 5161.29
        expect(result.chargeCents).toBe(5161);
        expect(result.effective).toBe('now');
        expect(result.subscription).toEqual({ ...active, planId: 'business-month' });
    });

    it('charges the full difference on the first day', () => {
        expect(change(active, 'business-month', '2026-03-01').chargeCents).toBe(10000);
    });

    it('charges one day on the last day', () => {
        // 10000 / 31 = 322.58
        expect(change(active, 'business-month', '2026-03-31').chargeCents).toBe(323);
    });

    it.each([
        [1, 1],
        [3, 2],
        [5, 3],
    ])('rounds half up (difference %i over half the period gives %i)', (diff, charge) => {
        const plans = [plan('a', 100), plan('b', 100 + diff)];
        const sub: Subscription = { ...active, planId: 'a', seats: 1, periodStart: '2026-04-01', periodEnd: '2026-05-01' };
        expect(change(sub, 'b', '2026-04-16', plans).chargeCents).toBe(charge);
    });

    it('pro-rates an annual upgrade over the days of the year', () => {
        const sub: Subscription = { ...active, planId: 'team-year', periodStart: '2026-01-01', periodEnd: '2027-01-01' };
        // 25000 * 4 * 184 / 365 = 50410.96
        expect(change(sub, 'business-year', '2026-07-01').chargeCents).toBe(50411);
    });

    it('removes a pending change', () => {
        const result = change({ ...active, pendingPlanId: 'starter-month', seats: 3 }, 'business-month');
        expect(result.subscription).not.toHaveProperty('pendingPlanId');
    });

    it('does not modify the given subscription', () => {
        const sub: Subscription = Object.freeze({ ...active, pendingPlanId: 'team-year' });
        const result = change(sub, 'business-month');
        expect(result.subscription).not.toBe(sub);
        expect(sub).toEqual({ ...active, pendingPlanId: 'team-year' });
    });
});

describe('changePlan scheduled changes', () => {
    const business: Subscription = { ...active, planId: 'business-month' };
    const annual: Subscription = {
        ...active,
        planId: 'business-year',
        periodStart: '2026-01-01',
        periodEnd: '2027-01-01',
    };

    it.each([
        ['downgrade', business, 'team-month'],
        ['monthly to a dearer annual plan', active, 'business-year'],
        ['monthly to annual', active, 'team-year'],
        ['annual to a monthly plan that costs more per year', { ...annual, planId: 'team-year' }, 'business-month'],
        ['annual to monthly', annual, 'team-month'],
    ])('schedules a %s', (_kind, sub, planId) => {
        const result = change(sub, planId);
        expect(result).toEqual({
            ok: true,
            chargeCents: 0,
            effective: 'renewal',
            subscription: { ...sub, pendingPlanId: planId },
        });
        expect(sub).not.toHaveProperty('pendingPlanId');
    });

    it('schedules an annual to monthly switch even when the new price is higher', () => {
        const result = change(annual, 'premium', '2026-03-16', [...PLANS, plan('premium', 99000)]);
        expect(result.effective).toBe('renewal');
        expect(result.chargeCents).toBe(0);
    });

    it('treats an equal price as a downgrade', () => {
        const result = change(active, 'twin', '2026-03-16', [...PLANS, plan('twin', 2400)]);
        expect(result.effective).toBe('renewal');
        expect(result.chargeCents).toBe(0);
    });

    it('replaces the previous pending change', () => {
        const result = change({ ...business, pendingPlanId: 'team-month' }, 'team-year');
        expect(result.subscription.pendingPlanId).toBe('team-year');
    });
});

describe('changePlan with a pending change', () => {
    const pending: Subscription = { ...active, planId: 'business-month', pendingPlanId: 'team-month' };

    it('cancels it when the current plan is requested', () => {
        const result = change(pending, 'business-month');
        expect(result.chargeCents).toBe(0);
        expect(result.effective).toBe('now');
        expect(result.subscription).toEqual({ ...active, planId: 'business-month' });
        expect(result.subscription).not.toHaveProperty('pendingPlanId');
        expect(pending.pendingPlanId).toBe('team-month');
    });

    it('refuses to cancel it when the seats exceed the current plan', () => {
        expect(reason({ ...pending, seats: 300 }, 'business-month')).toBe('too_many_seats');
    });

    it('refuses the pending plan as same_plan', () => {
        expect(reason(pending, 'team-month')).toBe('same_plan');
    });
});

describe('changePlan during a trial', () => {
    it.each(['business-month', 'starter-month', 'team-year', 'business-year'])(
        'switches to %s at once for free',
        (planId) => {
            const sub = { ...trialing, seats: 3 };
            const result = change(sub, planId, '2026-03-05');
            expect(result).toEqual({ ok: true, chargeCents: 0, effective: 'now', subscription: { ...sub, planId } });
            expect(result.subscription).not.toHaveProperty('pendingPlanId');
        },
    );
});

describe('renew with a pending change', () => {
    it('starts the new period on the pending plan', () => {
        const sub: Subscription = { ...active, planId: 'business-month', pendingPlanId: 'team-month' };
        const { subscription, chargeCents } = renew(sub, PLANS);
        expect(subscription).toEqual({
            ...active,
            periodStart: '2026-04-01',
            periodEnd: '2026-05-01',
        });
        expect(subscription).not.toHaveProperty('pendingPlanId');
        expect(chargeCents).toBe(9600);
        expect(sub.pendingPlanId).toBe('team-month');
    });

    it('uses the interval of a pending annual plan', () => {
        const { subscription, chargeCents } = renew({ ...active, pendingPlanId: 'team-year' }, PLANS);
        expect(subscription.planId).toBe('team-year');
        expect(subscription.periodEnd).toBe('2027-04-01');
        expect(chargeCents).toBe(96000);
    });

    it('uses the interval of a pending monthly plan', () => {
        const sub: Subscription = { ...active, planId: 'team-year', pendingPlanId: 'team-month' };
        expect(renew(sub, PLANS).subscription.periodEnd).toBe('2026-05-01');
    });

    it('throws when the pending plan is missing from the catalogue', () => {
        expect(() => renew({ ...active, pendingPlanId: 'gone' }, PLANS)).toThrow('gone');
    });
});
