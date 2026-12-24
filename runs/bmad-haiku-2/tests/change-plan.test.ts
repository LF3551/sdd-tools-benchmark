import { describe, expect, it } from 'vitest';
import { PLANS, changePlan, renew, type ChangeResult, type Plan, type Subscription } from '../src/subscriptions';

// Team monthly: 2400 per seat. March 2026 has 31 days: 2026-03-01 to 2026-04-01.
const base: Subscription = {
    id: 'sub_1',
    customerId: 'cus_1',
    planId: 'team-month',
    status: 'active',
    seats: 4,
    periodStart: '2026-03-01',
    periodEnd: '2026-04-01',
};

const MID_MARCH = '2026-03-16'; // 16 unused days including today

function expectOk(result: ChangeResult) {
    if (!result.ok) throw new Error(`expected ok, got ${result.reason}`);
    return result;
}

describe('changePlan refusals', () => {
    it('refuses an unknown plan', () => {
        expect(changePlan(base, 'gold-month', MID_MARCH, PLANS)).toEqual({ ok: false, reason: 'unknown_plan' });
    });

    it.each(['cancelled', 'past_due'] as const)('refuses a %s subscription', (status) => {
        const sub = { ...base, status };
        expect(changePlan(sub, 'business-month', MID_MARCH, PLANS)).toEqual({ ok: false, reason: 'not_allowed' });
    });

    it('reports unknown_plan before not_allowed', () => {
        const sub = { ...base, status: 'cancelled' as const };
        expect(changePlan(sub, 'gold-month', MID_MARCH, PLANS)).toEqual({ ok: false, reason: 'unknown_plan' });
    });

    it('reports not_allowed before same_plan', () => {
        const sub = { ...base, status: 'cancelled' as const };
        expect(changePlan(sub, 'team-month', MID_MARCH, PLANS)).toEqual({ ok: false, reason: 'not_allowed' });
    });

    it('refuses the current plan', () => {
        expect(changePlan(base, 'team-month', MID_MARCH, PLANS)).toEqual({ ok: false, reason: 'same_plan' });
    });

    it('refuses the plan that is already pending', () => {
        const sub = { ...base, planId: 'business-month', pendingPlanId: 'team-month' };
        expect(changePlan(sub, 'team-month', MID_MARCH, PLANS)).toEqual({ ok: false, reason: 'same_plan' });
    });

    it('reports same_plan before too_many_seats', () => {
        const sub = { ...base, planId: 'starter-month', seats: 5 };
        expect(changePlan(sub, 'starter-month', MID_MARCH, PLANS)).toEqual({ ok: false, reason: 'same_plan' });
    });

    it('refuses a scheduled change when the seats do not fit the new plan', () => {
        expect(changePlan(base, 'starter-month', MID_MARCH, PLANS)).toEqual({ ok: false, reason: 'too_many_seats' });
    });

    it('refuses an immediate upgrade when the seats do not fit the new plan', () => {
        const plans: Plan[] = [
            { id: 'x', name: 'X', priceCents: 1000, interval: 'month', maxSeats: 50 },
            { id: 'y', name: 'Y', priceCents: 2000, interval: 'month', maxSeats: 10 },
        ];
        const sub = { ...base, planId: 'x', seats: 20 };
        expect(changePlan(sub, 'y', MID_MARCH, plans)).toEqual({ ok: false, reason: 'too_many_seats' });
    });
});

describe('changePlan upgrades', () => {
    it('charges the price difference for the unused days, rounded to the cent', () => {
        // (4900 - 2400) * 4 seats * 16 unused days / 31 days = 5161.29
        const result = expectOk(changePlan(base, 'business-month', MID_MARCH, PLANS));
        expect(result.chargeCents).toBe(5161);
        expect(result.effective).toBe('now');
        expect(result.subscription).toMatchObject({
            planId: 'business-month',
            periodStart: '2026-03-01',
            periodEnd: '2026-04-01',
        });
    });

    it('charges the full difference on the first day of the period', () => {
        // (4900 - 2400) * 4 * 31 / 31 = 10000
        const result = expectOk(changePlan(base, 'business-month', '2026-03-01', PLANS));
        expect(result.chargeCents).toBe(10000);
    });

    it('rounds half up', () => {
        const plans: Plan[] = [
            { id: 'a', name: 'A', priceCents: 100, interval: 'month', maxSeats: 10 },
            { id: 'b', name: 'B', priceCents: 101, interval: 'month', maxSeats: 10 },
            { id: 'c', name: 'C', priceCents: 105, interval: 'month', maxSeats: 10 },
        ];
        // Two-day period, one unused day: 1 / 2 = 0.5 -> 1.
        const sub = { ...base, planId: 'a', seats: 1, periodStart: '2026-03-01', periodEnd: '2026-03-03' };
        expect(expectOk(changePlan(sub, 'b', '2026-03-02', plans)).chargeCents).toBe(1);
        // 5 / 2 = 2.5 -> 3.
        expect(expectOk(changePlan(sub, 'c', '2026-03-02', plans)).chargeCents).toBe(3);
    });

    it('rounds down below half', () => {
        const plans: Plan[] = [
            { id: 'a', name: 'A', priceCents: 100, interval: 'month', maxSeats: 10 },
            { id: 'b', name: 'B', priceCents: 101, interval: 'month', maxSeats: 10 },
        ];
        // Three-day period, one unused day: 1 / 3 = 0.33 -> 0.
        const sub = { ...base, planId: 'a', seats: 1, periodStart: '2026-03-01', periodEnd: '2026-03-04' };
        expect(expectOk(changePlan(sub, 'b', '2026-03-03', plans)).chargeCents).toBe(0);
    });

    it('removes a pending change', () => {
        const sub = { ...base, pendingPlanId: 'team-year' };
        const result = expectOk(changePlan(sub, 'business-month', MID_MARCH, PLANS));
        expect(result.subscription.pendingPlanId).toBeUndefined();
        expect(result.subscription.planId).toBe('business-month');
        expect(result.chargeCents).toBe(5161);
    });

    it('does not modify the subscription it was given', () => {
        const sub = { ...base, pendingPlanId: 'team-year' };
        const before = JSON.stringify(sub);
        const result = expectOk(changePlan(sub, 'business-month', MID_MARCH, PLANS));
        expect(JSON.stringify(sub)).toBe(before);
        expect(result.subscription).not.toBe(sub);
    });
});

describe('changePlan scheduled changes', () => {
    it('schedules a downgrade for the renewal and charges nothing', () => {
        const sub = { ...base, planId: 'business-month' };
        const result = expectOk(changePlan(sub, 'team-month', MID_MARCH, PLANS));
        expect(result).toMatchObject({ chargeCents: 0, effective: 'renewal' });
        expect(result.subscription).toMatchObject({ planId: 'business-month', pendingPlanId: 'team-month' });
    });

    it('schedules a change to a plan with the same price per seat', () => {
        const plans: Plan[] = [
            ...PLANS,
            { id: 'team-clone-month', name: 'Team clone', priceCents: 2400, interval: 'month', maxSeats: 25 },
        ];
        const result = expectOk(changePlan(base, 'team-clone-month', MID_MARCH, plans));
        expect(result).toMatchObject({ chargeCents: 0, effective: 'renewal' });
        expect(result.subscription).toMatchObject({ planId: 'team-month', pendingPlanId: 'team-clone-month' });
    });

    it('schedules a switch from monthly to annual even when the price is higher', () => {
        const result = expectOk(changePlan(base, 'team-year', MID_MARCH, PLANS));
        expect(result).toMatchObject({ chargeCents: 0, effective: 'renewal' });
        expect(result.subscription).toMatchObject({ planId: 'team-month', pendingPlanId: 'team-year' });
    });

    it('schedules a switch from annual to monthly', () => {
        const sub = { ...base, planId: 'team-year', periodEnd: '2027-03-01' };
        const result = expectOk(changePlan(sub, 'team-month', MID_MARCH, PLANS));
        expect(result).toMatchObject({ chargeCents: 0, effective: 'renewal' });
        expect(result.subscription).toMatchObject({ planId: 'team-year', pendingPlanId: 'team-month' });
    });

    it('replaces an existing pending change', () => {
        const sub = { ...base, planId: 'business-month', seats: 2, pendingPlanId: 'team-month' };
        const result = expectOk(changePlan(sub, 'starter-month', MID_MARCH, PLANS));
        expect(result.subscription).toMatchObject({ planId: 'business-month', pendingPlanId: 'starter-month' });
    });

    it('cancels the pending change when the current plan is requested again', () => {
        const sub = { ...base, pendingPlanId: 'team-year' };
        const result = expectOk(changePlan(sub, 'team-month', MID_MARCH, PLANS));
        expect(result.chargeCents).toBe(0);
        expect(result.effective).toBe('now');
        expect(result.subscription.pendingPlanId).toBeUndefined();
        expect(result.subscription).toMatchObject({ planId: 'team-month', periodEnd: '2026-04-01' });
    });
});

describe('changePlan during a trial', () => {
    const trial: Subscription = { ...base, status: 'trialing', trialEnd: '2026-03-20' };

    it('applies an upgrade at once, for free, without moving the dates', () => {
        const result = expectOk(changePlan(trial, 'business-year', MID_MARCH, PLANS));
        expect(result).toMatchObject({ chargeCents: 0, effective: 'now' });
        expect(result.subscription).toMatchObject({
            planId: 'business-year',
            status: 'trialing',
            trialEnd: '2026-03-20',
            periodStart: '2026-03-01',
            periodEnd: '2026-04-01',
        });
    });

    it('applies a downgrade at once, for free', () => {
        const sub = { ...trial, seats: 2 };
        const result = expectOk(changePlan(sub, 'starter-month', MID_MARCH, PLANS));
        expect(result).toMatchObject({ chargeCents: 0, effective: 'now' });
        expect(result.subscription.planId).toBe('starter-month');
        expect(result.subscription.pendingPlanId).toBeUndefined();
    });

    it('applies a switch to annual at once, for free', () => {
        const result = expectOk(changePlan(trial, 'team-year', MID_MARCH, PLANS));
        expect(result).toMatchObject({ chargeCents: 0, effective: 'now' });
        expect(result.subscription.planId).toBe('team-year');
    });

    it('still refuses seats that do not fit the new plan', () => {
        expect(changePlan(trial, 'starter-month', MID_MARCH, PLANS)).toEqual({ ok: false, reason: 'too_many_seats' });
    });
});

describe('renew with a pending change', () => {
    it('starts the period on the pending annual plan and charges its price', () => {
        const sub = { ...base, pendingPlanId: 'team-year' };
        const { subscription, chargeCents } = renew(sub, PLANS);
        expect(subscription).toMatchObject({
            planId: 'team-year',
            periodStart: '2026-04-01',
            periodEnd: '2027-04-01',
        });
        expect(subscription.pendingPlanId).toBeUndefined();
        expect(chargeCents).toBe(24000 * 4);
    });

    it('starts the period on the pending cheaper monthly plan', () => {
        const sub = { ...base, planId: 'business-month', seats: 2, pendingPlanId: 'starter-month' };
        const { subscription, chargeCents } = renew(sub, PLANS);
        expect(subscription).toMatchObject({ planId: 'starter-month', periodEnd: '2026-05-01' });
        expect(subscription.pendingPlanId).toBeUndefined();
        expect(chargeCents).toBe(900 * 2);
    });
});
