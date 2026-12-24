import { describe, expect, it } from 'vitest';
import {
    PLANS,
    changePlan,
    daysBetween,
    nextPeriodStart,
    periodCharge,
    renew,
    type ChangeResult,
    type Subscription,
} from '../src/subscriptions';

const sub: Subscription = {
    id: 'sub_1',
    customerId: 'cus_1',
    planId: 'team-month',
    status: 'active',
    seats: 4,
    periodStart: '2026-03-01',
    periodEnd: '2026-04-01',
};

type Ok = Extract<ChangeResult, { ok: true }>;

/** Asserts the change was accepted and narrows the result. */
function accepted(result: ChangeResult): Ok {
    if (!result.ok) throw new Error(`refused: ${result.reason}`);
    return result;
}

describe('subscriptions', () => {
    it('counts whole days', () => {
        expect(daysBetween('2026-03-01', '2026-04-01')).toBe(31);
    });

    it('moves to the next period', () => {
        expect(nextPeriodStart('2026-01-31', 'year')).toBe('2027-01-31');
        expect(nextPeriodStart('2026-03-01', 'month')).toBe('2026-04-01');
    });

    it('charges price times seats', () => {
        expect(periodCharge(sub, PLANS)).toBe(9600);
    });

    it('renews an active subscription', () => {
        const { subscription, chargeCents } = renew(sub, PLANS);
        expect(subscription.periodStart).toBe('2026-04-01');
        expect(subscription.periodEnd).toBe('2026-05-01');
        expect(chargeCents).toBe(9600);
    });

    it('does not renew a cancelled subscription', () => {
        expect(() => renew({ ...sub, status: 'cancelled' }, PLANS)).toThrow('cancelled');
    });
});

describe('changePlan refusals', () => {
    it('refuses an unknown plan', () => {
        expect(changePlan(sub, 'gold-month', '2026-03-10', PLANS)).toEqual({ ok: false, reason: 'unknown_plan' });
    });

    it('refuses a cancelled or past-due subscription', () => {
        for (const status of ['cancelled', 'past_due'] as const) {
            expect(changePlan({ ...sub, status }, 'business-month', '2026-03-10', PLANS)).toEqual({
                ok: false,
                reason: 'not_allowed',
            });
        }
    });

    it('refuses the current plan when nothing is pending', () => {
        expect(changePlan(sub, 'team-month', '2026-03-10', PLANS)).toEqual({ ok: false, reason: 'same_plan' });
    });

    it('refuses the plan that is already pending', () => {
        const pending = { ...sub, pendingPlanId: 'team-year' };
        expect(changePlan(pending, 'team-year', '2026-03-10', PLANS)).toEqual({ ok: false, reason: 'same_plan' });
    });

    it('cancels a pending change when the current plan is requested', () => {
        const pending = { ...sub, pendingPlanId: 'starter-month' };
        const result = accepted(changePlan(pending, 'team-month', '2026-03-10', PLANS));
        expect(result.chargeCents).toBe(0);
        expect(result.effective).toBe('now');
        expect(result.subscription.planId).toBe('team-month');
        expect(result.subscription).not.toHaveProperty('pendingPlanId');
    });

    it('refuses a scheduled change that exceeds the seat limit', () => {
        expect(changePlan(sub, 'starter-month', '2026-03-10', PLANS)).toEqual({ ok: false, reason: 'too_many_seats' });
    });

    it('reports the first applicable refusal', () => {
        const big = { ...sub, seats: 30, status: 'cancelled' as const };
        expect(changePlan(big, 'nope', '2026-03-10', PLANS)).toEqual({ ok: false, reason: 'unknown_plan' });
        expect(changePlan(big, 'team-month', '2026-03-10', PLANS)).toEqual({ ok: false, reason: 'not_allowed' });
        const same = { ...sub, seats: 30 };
        expect(changePlan(same, 'team-month', '2026-03-10', PLANS)).toEqual({ ok: false, reason: 'same_plan' });
        expect(changePlan(same, 'starter-month', '2026-03-10', PLANS)).toEqual({ ok: false, reason: 'too_many_seats' });
    });
});

describe('changePlan upgrades', () => {
    it('charges the full difference on the first day of the period', () => {
        const result = accepted(changePlan(sub, 'business-month', '2026-03-01', PLANS));
        expect(result.chargeCents).toBe((4900 - 2400) * 4);
        expect(result.effective).toBe('now');
        expect(result.subscription.planId).toBe('business-month');
        expect(result.subscription.periodStart).toBe('2026-03-01');
        expect(result.subscription.periodEnd).toBe('2026-04-01');
    });

    it('prorates the difference for the unused days, counting today', () => {
        // 10 unused days of 31: 2500 * 4 * 10 / 31 = 3225.8 -> 3226
        const result = accepted(changePlan(sub, 'business-month', '2026-03-22', PLANS));
        expect(result.chargeCents).toBe(3226);
    });

    it('rounds an exact half cent up', () => {
        // 8-day period, 1 unused day: 2500 * 1 * 1 / 8 = 312.5 -> 313
        const short = { ...sub, seats: 1, periodStart: '2026-03-01', periodEnd: '2026-03-09' };
        const result = accepted(changePlan(short, 'business-month', '2026-03-08', PLANS));
        expect(result.chargeCents).toBe(313);
    });

    it('removes a pending change', () => {
        const pending = { ...sub, pendingPlanId: 'starter-month' };
        const result = accepted(changePlan(pending, 'business-month', '2026-03-01', PLANS));
        expect(result.subscription).not.toHaveProperty('pendingPlanId');
    });

    it('does not modify the subscription it was given', () => {
        const before = structuredClone(sub);
        changePlan(sub, 'business-month', '2026-03-22', PLANS);
        expect(sub).toEqual(before);
    });
});

describe('changePlan scheduled changes', () => {
    const small = { ...sub, seats: 2 };

    it('schedules a downgrade without a refund', () => {
        const result = accepted(changePlan(small, 'starter-month', '2026-03-10', PLANS));
        expect(result.chargeCents).toBe(0);
        expect(result.effective).toBe('renewal');
        expect(result.subscription.planId).toBe('team-month');
        expect(result.subscription.pendingPlanId).toBe('starter-month');
    });

    it('schedules a monthly to annual switch even when it costs more', () => {
        const result = accepted(changePlan(sub, 'business-year', '2026-03-10', PLANS));
        expect(result.chargeCents).toBe(0);
        expect(result.effective).toBe('renewal');
        expect(result.subscription.planId).toBe('team-month');
        expect(result.subscription.pendingPlanId).toBe('business-year');
    });

    it('replaces an earlier pending change', () => {
        const pending = { ...small, pendingPlanId: 'starter-month' };
        const result = accepted(changePlan(pending, 'team-year', '2026-03-10', PLANS));
        expect(result.subscription.pendingPlanId).toBe('team-year');
    });
});

describe('changePlan trials', () => {
    const trial: Subscription = { ...sub, status: 'trialing', trialEnd: '2026-03-15' };

    it('applies any change now at no cost, across intervals', () => {
        const result = accepted(changePlan(trial, 'business-year', '2026-03-05', PLANS));
        expect(result.chargeCents).toBe(0);
        expect(result.effective).toBe('now');
        expect(result.subscription.planId).toBe('business-year');
        expect(result.subscription.status).toBe('trialing');
        expect(result.subscription.trialEnd).toBe('2026-03-15');
        expect(result.subscription.periodStart).toBe('2026-03-01');
        expect(result.subscription.periodEnd).toBe('2026-04-01');
        expect(result.subscription).not.toHaveProperty('pendingPlanId');
    });

    it('refuses a trial change when the seats do not fit the new plan', () => {
        expect(changePlan(trial, 'starter-month', '2026-03-05', PLANS)).toEqual({ ok: false, reason: 'too_many_seats' });
    });
});

describe('renew with a pending change', () => {
    it('runs the new period on the pending annual plan and charges it', () => {
        const pending = { ...sub, pendingPlanId: 'team-year' };
        const { subscription, chargeCents } = renew(pending, PLANS);
        expect(subscription.planId).toBe('team-year');
        expect(subscription.periodStart).toBe('2026-04-01');
        expect(subscription.periodEnd).toBe('2027-04-01');
        expect(chargeCents).toBe(24000 * 4);
        expect(subscription).not.toHaveProperty('pendingPlanId');
    });

    it('keeps the current plan when nothing is pending', () => {
        const { subscription } = renew(sub, PLANS);
        expect(subscription.planId).toBe('team-month');
        expect(subscription).not.toHaveProperty('pendingPlanId');
    });
});
