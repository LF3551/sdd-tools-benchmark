import { describe, expect, it } from 'vitest';
import { PLANS, changePlan, renew, type ChangeResult, type Plan, type Subscription } from '../src/subscriptions';

/** March 2026 has 31 days. */
function subscription(overrides: Partial<Subscription> = {}): Subscription {
    return {
        id: 'sub_1',
        customerId: 'cus_1',
        planId: 'team-month',
        status: 'active',
        seats: 4,
        periodStart: '2026-03-01',
        periodEnd: '2026-04-01',
        ...overrides,
    };
}

function change(sub: Subscription, planId: string, today = '2026-03-16', plans: Plan[] = PLANS): ChangeResult {
    return changePlan(Object.freeze({ ...sub }), planId, today, plans);
}

function accepted(result: ChangeResult) {
    if (!result.ok) throw new Error(`refused: ${result.reason}`);
    return result;
}

describe('changePlan: immediate upgrade', () => {
    it('charges the difference for the unused days including today', () => {
        const result = accepted(change(subscription(), 'business-month'));
        // 2500 * 4 * 16 / 31 = 5161.29
        expect(result).toEqual({
            ok: true,
            subscription: subscription({ planId: 'business-month' }),
            chargeCents: 5161,
            effective: 'now',
        });
    });

    it('charges the full difference on the first day', () => {
        expect(accepted(change(subscription(), 'business-month', '2026-03-01')).chargeCents).toBe(10000);
    });

    it('charges one day on the last day', () => {
        // 10000 / 31 = 322.58
        expect(accepted(change(subscription(), 'business-month', '2026-03-31')).chargeCents).toBe(323);
    });

    it('rounds half a cent up', () => {
        const plans: Plan[] = [
            { id: 'a', name: 'A', priceCents: 100, interval: 'month', maxSeats: 10 },
            { id: 'b', name: 'B', priceCents: 101, interval: 'month', maxSeats: 10 },
        ];
        // 30-day April, 15 unused days: 1 * 1 * 15 / 30 = 0.5
        const sub = subscription({ planId: 'a', seats: 1, periodStart: '2026-04-01', periodEnd: '2026-05-01' });
        expect(accepted(change(sub, 'b', '2026-04-16', plans)).chargeCents).toBe(1);
    });

    it('does not modify the given subscription', () => {
        const sub = subscription();
        const result = accepted(changePlan(sub, 'business-month', '2026-03-16', PLANS));
        expect(sub).toEqual(subscription());
        expect(result.subscription).not.toBe(sub);
    });
});

describe('changePlan: scheduled for the renewal', () => {
    const scheduled = (from: Subscription, to: string) => {
        expect(accepted(change(from, to))).toEqual({
            ok: true,
            subscription: { ...from, pendingPlanId: to },
            chargeCents: 0,
            effective: 'renewal',
        });
    };

    it('schedules a downgrade', () => {
        scheduled(subscription({ planId: 'business-month' }), 'team-month');
    });

    it('schedules a different plan with an equal price', () => {
        const plans: Plan[] = [...PLANS, { id: 'crew-month', name: 'Crew', priceCents: 2400, interval: 'month', maxSeats: 25 }];
        const result = accepted(change(subscription(), 'crew-month', '2026-03-16', plans));
        expect(result.effective).toBe('renewal');
        expect(result.chargeCents).toBe(0);
        expect(result.subscription.pendingPlanId).toBe('crew-month');
    });

    it('schedules a switch from monthly to annual even when the price is higher', () => {
        scheduled(subscription(), 'business-year');
    });

    it('schedules a switch from annual to monthly even when the price is higher', () => {
        const plans: Plan[] = [...PLANS, { id: 'max-month', name: 'Max', priceCents: 99000, interval: 'month', maxSeats: 25 }];
        const sub = subscription({ planId: 'team-year', periodStart: '2026-01-01', periodEnd: '2027-01-01' });
        const result = accepted(change(sub, 'max-month', '2026-03-16', plans));
        expect(result.effective).toBe('renewal');
        expect(result.chargeCents).toBe(0);
    });

    it('replaces an earlier pending change', () => {
        const sub = subscription({ planId: 'business-month', pendingPlanId: 'team-month', seats: 3 });
        expect(accepted(change(sub, 'starter-month')).subscription.pendingPlanId).toBe('starter-month');
    });

    it('removes the pending change on an immediate upgrade', () => {
        const result = accepted(change(subscription({ pendingPlanId: 'team-year' }), 'business-month'));
        expect(result.effective).toBe('now');
        expect(result.subscription).not.toHaveProperty('pendingPlanId');
    });
});

describe('renew with a pending change', () => {
    it('applies a pending annual plan with its interval and price', () => {
        const sub = subscription({ pendingPlanId: 'business-year' });
        const { subscription: renewed, chargeCents } = renew(sub, PLANS);
        expect(renewed).toEqual(
            subscription({ planId: 'business-year', periodStart: '2026-04-01', periodEnd: '2027-04-01' }),
        );
        expect(renewed).not.toHaveProperty('pendingPlanId');
        expect(chargeCents).toBe(196000);
        expect(sub.pendingPlanId).toBe('business-year');
    });

    it('applies a pending monthly plan to an annual subscription', () => {
        const sub = subscription({
            planId: 'team-year',
            pendingPlanId: 'team-month',
            periodStart: '2025-04-01',
            periodEnd: '2026-04-01',
        });
        const { subscription: renewed, chargeCents } = renew(sub, PLANS);
        expect(renewed.planId).toBe('team-month');
        expect(renewed.periodEnd).toBe('2026-05-01');
        expect(chargeCents).toBe(9600);
    });
});

describe('changePlan: refusals', () => {
    const refused = (sub: Subscription, planId: string, reason: string) => {
        expect(change(sub, planId)).toEqual({ ok: false, reason });
    };

    it('refuses an unknown plan', () => {
        refused(subscription(), 'nope', 'unknown_plan');
    });

    it.each(['cancelled', 'past_due'] as const)('refuses a %s subscription', (status) => {
        refused(subscription({ status }), 'business-month', 'not_allowed');
    });

    it('refuses the current plan when nothing is pending', () => {
        refused(subscription(), 'team-month', 'same_plan');
    });

    it('refuses the plan that is already pending', () => {
        refused(subscription({ pendingPlanId: 'team-year' }), 'team-year', 'same_plan');
    });

    it.each([
        ['immediate', { seats: 26, planId: 'starter-month' }, 'team-month'],
        ['scheduled downgrade', { seats: 26, planId: 'business-month' }, 'team-month'],
        ['scheduled interval switch', { seats: 26, planId: 'business-month' }, 'team-year'],
        ['trial', { seats: 26, planId: 'business-month', status: 'trialing' }, 'team-month'],
    ] as const)('refuses too many seats: %s', (_name, overrides, planId) => {
        refused(subscription(overrides), planId, 'too_many_seats');
    });

    it('allows exactly the seat limit', () => {
        expect(change(subscription({ planId: 'business-month', seats: 25 }), 'team-month').ok).toBe(true);
    });

    it('reports unknown_plan before not_allowed', () => {
        refused(subscription({ status: 'cancelled' }), 'nope', 'unknown_plan');
    });

    it('reports not_allowed before same_plan', () => {
        refused(subscription({ status: 'past_due' }), 'team-month', 'not_allowed');
    });

    it('reports not_allowed before too_many_seats', () => {
        refused(subscription({ status: 'cancelled', seats: 26 }), 'starter-month', 'not_allowed');
    });

    it('reports same_plan before too_many_seats', () => {
        refused(subscription({ seats: 26 }), 'team-month', 'same_plan');
        refused(subscription({ planId: 'business-month', pendingPlanId: 'team-month', seats: 26 }), 'team-month', 'same_plan');
    });
});

describe('changePlan: cancelling a pending change', () => {
    it('drops the pending change at no charge when the current plan is requested', () => {
        const sub = subscription({ planId: 'business-month', pendingPlanId: 'team-month' });
        const result = accepted(change(sub, 'business-month'));
        expect(result).toEqual({
            ok: true,
            subscription: subscription({ planId: 'business-month' }),
            chargeCents: 0,
            effective: 'now',
        });
        expect(result.subscription).not.toHaveProperty('pendingPlanId');
    });

    it('is still subject to the seat limit', () => {
        const sub = subscription({ pendingPlanId: 'business-year', seats: 26 });
        expect(change(sub, 'team-month')).toEqual({ ok: false, reason: 'too_many_seats' });
    });
});

describe('changePlan: during a trial', () => {
    const trial = subscription({ status: 'trialing', trialEnd: '2026-03-20' });

    it.each([
        ['upgrade', 'business-month'],
        ['downgrade', 'starter-month'],
        ['switch to annual', 'business-year'],
    ])('applies a %s immediately and free of charge', (_name, planId) => {
        const sub = { ...trial, seats: 3 };
        const result = accepted(change(sub, planId));
        expect(result).toEqual({ ok: true, subscription: { ...sub, planId }, chargeCents: 0, effective: 'now' });
        expect(result.subscription).not.toHaveProperty('pendingPlanId');
    });

    it('refuses the current plan', () => {
        expect(change(trial, 'team-month')).toEqual({ ok: false, reason: 'same_plan' });
    });

    it('bills the chosen plan at renewal', () => {
        const { subscription: changed } = accepted(change(trial, 'business-year'));
        const { subscription: renewed, chargeCents } = renew(changed, PLANS);
        expect(renewed.status).toBe('active');
        expect(renewed.periodEnd).toBe('2027-04-01');
        expect(chargeCents).toBe(196000);
    });
});
