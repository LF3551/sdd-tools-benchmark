import { describe, expect, it } from 'vitest';
import { PLANS, changePlan, renew, type ChangeResult, type Plan, type Subscription } from '../src/subscriptions';

// March 2026 has 31 days: periodStart 2026-03-01, periodEnd 2026-04-01.
const base: Subscription = {
    id: 'sub_1',
    customerId: 'cus_1',
    planId: 'team-month',
    status: 'active',
    seats: 4,
    periodStart: '2026-03-01',
    periodEnd: '2026-04-01',
};

const annualBase: Subscription = {
    ...base,
    planId: 'team-year',
    periodStart: '2026-03-01',
    periodEnd: '2027-03-01',
};

function expectOk(result: ChangeResult) {
    if (!result.ok) throw new Error(`expected ok, got ${result.reason}`);
    return result;
}

describe('changePlan upgrades', () => {
    it('charges the prorated difference for the unused days, today included', () => {
        // (4900 - 2400) * 4 seats * 16 days (Mar 16..Apr 1) / 31 days = 5161.29 -> 5161
        const r = expectOk(changePlan(base, 'business-month', '2026-03-16', PLANS));
        expect(r.chargeCents).toBe(5161);
        expect(r.effective).toBe('now');
        expect(r.subscription.planId).toBe('business-month');
        expect(r.subscription.periodStart).toBe('2026-03-01');
        expect(r.subscription.periodEnd).toBe('2026-04-01');
    });

    it('charges the full difference on the first day of the period', () => {
        const r = expectOk(changePlan(base, 'business-month', '2026-03-01', PLANS));
        expect(r.chargeCents).toBe(10000);
    });

    it('charges one day on the last day of the period', () => {
        // 2500 * 4 * 1 / 31 = 322.58 -> 323
        const r = expectOk(changePlan(base, 'business-month', '2026-03-31', PLANS));
        expect(r.chargeCents).toBe(323);
    });

    it('rounds half up, not to even', () => {
        const plans: Plan[] = [
            { id: 'low', name: 'Low', priceCents: 1, interval: 'month', maxSeats: 10 },
            { id: 'high', name: 'High', priceCents: 6, interval: 'month', maxSeats: 10 },
        ];
        // Four-day period: 2026-03-01 to 2026-03-05.
        const sub: Subscription = { ...base, planId: 'low', seats: 1, periodStart: '2026-03-01', periodEnd: '2026-03-05' };
        // Two unused days: 5 * 1 * 2 / 4 = 2.5 -> 3 (half to even would give 2).
        expect(expectOk(changePlan(sub, 'high', '2026-03-03', plans)).chargeCents).toBe(3);
        // Two unused days with a difference of 1: 1 * 1 * 2 / 4 = 0.5 -> 1.
        const plans2: Plan[] = [...plans, { id: 'mid', name: 'Mid', priceCents: 2, interval: 'month', maxSeats: 10 }];
        expect(expectOk(changePlan(sub, 'mid', '2026-03-03', plans2)).chargeCents).toBe(1);
    });

    it('removes a pending change', () => {
        const pending: Subscription = { ...base, pendingPlanId: 'starter-month' };
        const r = expectOk(changePlan(pending, 'business-month', '2026-03-10', PLANS));
        expect(r.subscription.pendingPlanId).toBeUndefined();
        expect('pendingPlanId' in r.subscription).toBe(false);
        expect(r.subscription.planId).toBe('business-month');
    });
});

describe('changePlan scheduled changes', () => {
    it('schedules a downgrade without a charge', () => {
        const sub: Subscription = { ...base, seats: 2 };
        const r = expectOk(changePlan(sub, 'starter-month', '2026-03-10', PLANS));
        expect(r.chargeCents).toBe(0);
        expect(r.effective).toBe('renewal');
        expect(r.subscription.planId).toBe('team-month');
        expect(r.subscription.pendingPlanId).toBe('starter-month');
    });

    it('schedules a move to a plan with an equal price per seat', () => {
        const plans: Plan[] = [
            { id: 'a', name: 'A', priceCents: 500, interval: 'month', maxSeats: 10 },
            { id: 'b', name: 'B', priceCents: 500, interval: 'month', maxSeats: 10 },
        ];
        const sub: Subscription = { ...base, planId: 'a', seats: 1 };
        const r = expectOk(changePlan(sub, 'b', '2026-03-10', plans));
        expect(r.effective).toBe('renewal');
        expect(r.chargeCents).toBe(0);
        expect(r.subscription.pendingPlanId).toBe('b');
    });

    it('schedules a monthly to annual switch even when the price is higher', () => {
        const r = expectOk(changePlan(base, 'team-year', '2026-03-10', PLANS));
        expect(r.effective).toBe('renewal');
        expect(r.chargeCents).toBe(0);
        expect(r.subscription.planId).toBe('team-month');
        expect(r.subscription.pendingPlanId).toBe('team-year');
    });

    it('schedules an annual to monthly switch', () => {
        const r = expectOk(changePlan({ ...annualBase, seats: 2 }, 'starter-month', '2026-06-01', PLANS));
        expect(r.effective).toBe('renewal');
        expect(r.subscription.planId).toBe('team-year');
        expect(r.subscription.pendingPlanId).toBe('starter-month');
    });

    it('replaces an existing pending change', () => {
        const pending: Subscription = { ...base, pendingPlanId: 'starter-month' };
        const r = expectOk(changePlan(pending, 'team-year', '2026-03-10', PLANS));
        expect(r.subscription.pendingPlanId).toBe('team-year');
    });
});

describe('changePlan same plan', () => {
    it('refuses the current plan when nothing is pending', () => {
        expect(changePlan(base, 'team-month', '2026-03-10', PLANS)).toEqual({ ok: false, reason: 'same_plan' });
    });

    it('refuses the plan that is already pending', () => {
        const pending: Subscription = { ...base, pendingPlanId: 'starter-month' };
        expect(changePlan(pending, 'starter-month', '2026-03-10', PLANS)).toEqual({ ok: false, reason: 'same_plan' });
    });

    it('cancels a pending change when the current plan is requested', () => {
        const pending: Subscription = { ...base, pendingPlanId: 'starter-month' };
        const r = expectOk(changePlan(pending, 'team-month', '2026-03-10', PLANS));
        expect(r.chargeCents).toBe(0);
        expect(r.effective).toBe('now');
        expect(r.subscription.planId).toBe('team-month');
        expect('pendingPlanId' in r.subscription).toBe(false);
    });
});

describe('changePlan refusals', () => {
    it('refuses an unknown plan', () => {
        expect(changePlan(base, 'nope', '2026-03-10', PLANS)).toEqual({ ok: false, reason: 'unknown_plan' });
    });

    it('refuses cancelled and past-due subscriptions', () => {
        expect(changePlan({ ...base, status: 'cancelled' }, 'business-month', '2026-03-10', PLANS))
            .toEqual({ ok: false, reason: 'not_allowed' });
        expect(changePlan({ ...base, status: 'past_due' }, 'business-month', '2026-03-10', PLANS))
            .toEqual({ ok: false, reason: 'not_allowed' });
    });

    it('allows an upgrade that fits the seat limit and refuses one that does not', () => {
        const plans: Plan[] = [
            { id: 'small', name: 'Small', priceCents: 100, interval: 'month', maxSeats: 3 },
            { id: 'big', name: 'Big', priceCents: 900, interval: 'month', maxSeats: 5 },
            { id: 'tiny', name: 'Tiny', priceCents: 1000, interval: 'month', maxSeats: 2 },
        ];
        const threeSeats: Subscription = { ...base, planId: 'small', seats: 3 };
        expect(expectOk(changePlan(threeSeats, 'big', '2026-03-10', plans)).subscription.planId).toBe('big');
        expect(changePlan(threeSeats, 'tiny', '2026-03-10', plans)).toEqual({ ok: false, reason: 'too_many_seats' });
    });

    it('refuses too many seats for a scheduled change', () => {
        expect(changePlan(base, 'starter-month', '2026-03-10', PLANS)).toEqual({ ok: false, reason: 'too_many_seats' });
    });

    it('refuses too many seats for an interval switch', () => {
        const sub: Subscription = { ...base, seats: 30, planId: 'business-month' };
        expect(changePlan(sub, 'team-year', '2026-03-10', PLANS)).toEqual({ ok: false, reason: 'too_many_seats' });
    });

    it('reports unknown_plan before not_allowed', () => {
        expect(changePlan({ ...base, status: 'cancelled' }, 'nope', '2026-03-10', PLANS))
            .toEqual({ ok: false, reason: 'unknown_plan' });
    });

    it('reports not_allowed before same_plan', () => {
        expect(changePlan({ ...base, status: 'past_due' }, 'team-month', '2026-03-10', PLANS))
            .toEqual({ ok: false, reason: 'not_allowed' });
    });

    it('reports same_plan before too_many_seats', () => {
        const sub: Subscription = { ...base, seats: 4, planId: 'starter-month' };
        expect(changePlan(sub, 'starter-month', '2026-03-10', PLANS)).toEqual({ ok: false, reason: 'same_plan' });
    });
});

describe('changePlan trials', () => {
    const trial: Subscription = { ...base, status: 'trialing', trialEnd: '2026-03-20' };

    it('applies an upgrade immediately at no cost', () => {
        const r = expectOk(changePlan(trial, 'business-year', '2026-03-05', PLANS));
        expect(r.chargeCents).toBe(0);
        expect(r.effective).toBe('now');
        expect(r.subscription.planId).toBe('business-year');
        expect(r.subscription.status).toBe('trialing');
        expect(r.subscription.trialEnd).toBe('2026-03-20');
        expect(r.subscription.periodStart).toBe('2026-03-01');
        expect(r.subscription.periodEnd).toBe('2026-04-01');
    });

    it('applies a downgrade immediately at no cost', () => {
        const sub: Subscription = { ...trial, planId: 'business-month', seats: 2 };
        const r = expectOk(changePlan(sub, 'starter-month', '2026-03-05', PLANS));
        expect(r.effective).toBe('now');
        expect(r.chargeCents).toBe(0);
        expect(r.subscription.planId).toBe('starter-month');
        expect('pendingPlanId' in r.subscription).toBe(false);
    });

    it('still refuses too many seats', () => {
        expect(changePlan(trial, 'starter-month', '2026-03-05', PLANS)).toEqual({ ok: false, reason: 'too_many_seats' });
    });
});

describe('changePlan does not mutate its input', () => {
    it('leaves the original subscription unchanged after each kind of change', () => {
        const pending: Subscription = { ...base, pendingPlanId: 'starter-month', seats: 2 };
        const snapshot = JSON.stringify(pending);
        changePlan(pending, 'business-month', '2026-03-10', PLANS);
        changePlan(pending, 'team-year', '2026-03-10', PLANS);
        changePlan(pending, 'team-month', '2026-03-10', PLANS);
        expect(JSON.stringify(pending)).toBe(snapshot);
    });
});

describe('renew applies a pending change', () => {
    it('moves to the pending plan and its interval', () => {
        const pending: Subscription = { ...base, pendingPlanId: 'business-year' };
        const { subscription, chargeCents } = renew(pending, PLANS);
        expect(subscription.planId).toBe('business-year');
        expect(subscription.periodStart).toBe('2026-04-01');
        expect(subscription.periodEnd).toBe('2027-04-01');
        expect(chargeCents).toBe(49000 * 4);
        expect('pendingPlanId' in subscription).toBe(false);
    });

    it('uses the monthly interval of a pending monthly plan', () => {
        const pending: Subscription = { ...annualBase, seats: 2, pendingPlanId: 'starter-month' };
        const { subscription, chargeCents } = renew(pending, PLANS);
        expect(subscription.planId).toBe('starter-month');
        expect(subscription.periodStart).toBe('2027-03-01');
        expect(subscription.periodEnd).toBe('2027-04-01');
        expect(chargeCents).toBe(900 * 2);
        expect('pendingPlanId' in subscription).toBe(false);
    });

    it('keeps the plan when nothing is pending', () => {
        const { subscription } = renew(base, PLANS);
        expect(subscription.planId).toBe('team-month');
    });
});
