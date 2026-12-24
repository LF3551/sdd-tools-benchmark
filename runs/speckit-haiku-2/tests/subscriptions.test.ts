import { describe, expect, it } from 'vitest';
import {
    PLANS,
    changePlan,
    daysBetween,
    nextPeriodStart,
    periodCharge,
    renew,
    type Plan,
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

/** Two-seat subscription on Team, so downgrades to Starter (max 3 seats) are allowed. */
const small: Subscription = { ...sub, seats: 2 };

const trialing: Subscription = { ...sub, status: 'trialing', trialEnd: '2026-03-20' };

/** Deep snapshot used to prove that inputs are never mutated. */
const snapshot = (value: unknown) => JSON.stringify(value);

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

describe('changePlan: upgrades (User Story 1)', () => {
    it('applies an upgrade now and charges the prorated difference', () => {
        // Unused days from 2026-03-16 to 2026-04-01 = 16 of 31. (2400 -> 4900) * 4 * 16 / 31 = 5161.29
        const result = changePlan(sub, 'business-month', '2026-03-16', PLANS);
        expect(result).toMatchObject({ ok: true, effective: 'now', chargeCents: 5161 });
        if (!result.ok) throw new Error('expected success');
        expect(result.subscription.planId).toBe('business-month');
        expect(result.subscription.periodStart).toBe('2026-03-01');
        expect(result.subscription.periodEnd).toBe('2026-04-01');
    });

    it('charges the full difference for a change on the first day of the period', () => {
        // Today counts as unused: 31 of 31 days. (4900 - 2400) * 4 = 10000
        const result = changePlan(sub, 'business-month', '2026-03-01', PLANS);
        expect(result).toMatchObject({ ok: true, effective: 'now', chargeCents: 10000 });
    });

    it('rounds the prorated charge to the nearest cent, half up', () => {
        const plans: Plan[] = [
            { id: 'a', name: 'A', priceCents: 1000, interval: 'month', maxSeats: 10 },
            { id: 'b', name: 'B', priceCents: 1001, interval: 'month', maxSeats: 10 },
        ];
        // Period of 2 days, 1 unused day: 1 * 1 * 1 / 2 = 0.5 -> 1
        const halfCase: Subscription = {
            ...sub,
            planId: 'a',
            seats: 1,
            periodStart: '2026-03-30',
            periodEnd: '2026-04-01',
        };
        expect(changePlan(halfCase, 'b', '2026-03-31', plans)).toMatchObject({ ok: true, chargeCents: 1 });

        // Period of 3 days, 1 unused day: 1 / 3 = 0.333 -> 0
        const thirdCase: Subscription = { ...halfCase, periodStart: '2026-03-29' };
        expect(changePlan(thirdCase, 'b', '2026-03-31', plans)).toMatchObject({ ok: true, chargeCents: 0 });
    });

    it('does not modify the subscription it was given', () => {
        const before = snapshot(sub);
        changePlan(sub, 'business-month', '2026-03-16', PLANS);
        expect(snapshot(sub)).toBe(before);
    });

    it('removes an existing pending change when upgrading immediately', () => {
        const pending: Subscription = { ...sub, pendingPlanId: 'starter-month' };
        const result = changePlan(pending, 'business-month', '2026-03-16', PLANS);
        expect(result.ok).toBe(true);
        if (!result.ok) throw new Error('expected success');
        expect(result.subscription).not.toHaveProperty('pendingPlanId');
    });
});

describe('changePlan: scheduled downgrades (User Story 2)', () => {
    it('schedules a cheaper plan for renewal without a refund', () => {
        const result = changePlan(small, 'starter-month', '2026-03-16', PLANS);
        expect(result).toMatchObject({ ok: true, chargeCents: 0, effective: 'renewal' });
        if (!result.ok) throw new Error('expected success');
        expect(result.subscription.planId).toBe('team-month');
        expect(result.subscription.pendingPlanId).toBe('starter-month');
    });

    it('schedules a change to a plan with the same price per seat on the same interval', () => {
        const plans: Plan[] = [
            { id: 'a', name: 'A', priceCents: 1000, interval: 'month', maxSeats: 10 },
            { id: 'b', name: 'B', priceCents: 1000, interval: 'month', maxSeats: 10 },
        ];
        const onA: Subscription = { ...sub, planId: 'a', seats: 2 };
        const result = changePlan(onA, 'b', '2026-03-16', plans);
        expect(result).toMatchObject({ ok: true, chargeCents: 0, effective: 'renewal' });
        if (!result.ok) throw new Error('expected success');
        expect(result.subscription.pendingPlanId).toBe('b');
    });

    it('replaces an existing pending change with a new scheduled change', () => {
        const pending: Subscription = { ...small, planId: 'business-month', pendingPlanId: 'team-month' };
        const result = changePlan(pending, 'starter-month', '2026-03-16', PLANS);
        expect(result).toMatchObject({ ok: true, effective: 'renewal' });
        if (!result.ok) throw new Error('expected success');
        expect(result.subscription.pendingPlanId).toBe('starter-month');
    });

    it('refuses to schedule the plan that is already pending with same_plan', () => {
        const pending: Subscription = { ...small, pendingPlanId: 'starter-month' };
        expect(changePlan(pending, 'starter-month', '2026-03-16', PLANS)).toEqual({
            ok: false,
            reason: 'same_plan',
        });
    });
});

describe('changePlan: interval switch and pending cancellation (User Story 3)', () => {
    it('schedules a monthly to annual switch even when the annual price per seat is higher', () => {
        // team-year costs 24000 per seat per year, more than team-month, but it still waits for renewal.
        const result = changePlan(small, 'team-year', '2026-03-16', PLANS);
        expect(result).toMatchObject({ ok: true, chargeCents: 0, effective: 'renewal' });
        if (!result.ok) throw new Error('expected success');
        expect(result.subscription.pendingPlanId).toBe('team-year');
        expect(result.subscription.planId).toBe('team-month');
    });

    it('cancels a pending change when the customer asks for the current plan', () => {
        const pending: Subscription = { ...small, pendingPlanId: 'starter-month' };
        const result = changePlan(pending, 'team-month', '2026-03-16', PLANS);
        expect(result).toMatchObject({ ok: true, chargeCents: 0, effective: 'now' });
        if (!result.ok) throw new Error('expected success');
        expect(result.subscription.planId).toBe('team-month');
        expect(result.subscription).not.toHaveProperty('pendingPlanId');
    });

    it('refuses the current plan with same_plan when no change is pending', () => {
        expect(changePlan(small, 'team-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'same_plan' });
    });
});

describe('changePlan: trials (User Story 4)', () => {
    it('applies any change immediately at no cost, keeping trial and period dates', () => {
        const result = changePlan(trialing, 'business-year', '2026-03-16', PLANS);
        expect(result).toMatchObject({ ok: true, chargeCents: 0, effective: 'now' });
        if (!result.ok) throw new Error('expected success');
        expect(result.subscription.planId).toBe('business-year');
        expect(result.subscription.status).toBe('trialing');
        expect(result.subscription.trialEnd).toBe('2026-03-20');
        expect(result.subscription.periodStart).toBe('2026-03-01');
        expect(result.subscription.periodEnd).toBe('2026-04-01');
        expect(result.subscription).not.toHaveProperty('pendingPlanId');
    });

    it('applies a downgrade on a trial immediately, not at renewal', () => {
        const result = changePlan({ ...trialing, seats: 2 }, 'starter-month', '2026-03-16', PLANS);
        expect(result).toMatchObject({ ok: true, chargeCents: 0, effective: 'now' });
        if (!result.ok) throw new Error('expected success');
        expect(result.subscription.planId).toBe('starter-month');
    });
});

describe('renew with a pending change (User Story 4)', () => {
    it('applies the pending plan, its interval, its price, and clears the pending plan', () => {
        const pending: Subscription = { ...sub, pendingPlanId: 'team-year' };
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
        expect(subscription.periodEnd).toBe('2026-05-01');
    });
});

describe('changePlan: refusals (cross-story)', () => {
    it('refuses cancelled and past-due subscriptions with not_allowed', () => {
        expect(changePlan({ ...sub, status: 'cancelled' }, 'business-month', '2026-03-16', PLANS)).toEqual({
            ok: false,
            reason: 'not_allowed',
        });
        expect(changePlan({ ...sub, status: 'past_due' }, 'business-month', '2026-03-16', PLANS)).toEqual({
            ok: false,
            reason: 'not_allowed',
        });
    });

    it('refuses an unknown plan with unknown_plan', () => {
        expect(changePlan(sub, 'nope', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'unknown_plan' });
    });

    it('reports unknown_plan before not_allowed', () => {
        expect(changePlan({ ...sub, status: 'cancelled' }, 'nope', '2026-03-16', PLANS)).toEqual({
            ok: false,
            reason: 'unknown_plan',
        });
    });

    it('reports not_allowed before same_plan', () => {
        expect(changePlan({ ...sub, status: 'cancelled' }, 'team-month', '2026-03-16', PLANS)).toEqual({
            ok: false,
            reason: 'not_allowed',
        });
    });

    it('reports same_plan before too_many_seats', () => {
        const overStarter: Subscription = { ...sub, planId: 'starter-month', seats: 4 };
        expect(changePlan(overStarter, 'starter-month', '2026-03-16', PLANS)).toEqual({
            ok: false,
            reason: 'same_plan',
        });
    });

    it('refuses an immediate upgrade when seats exceed the new plan maximum', () => {
        const plans: Plan[] = [
            { id: 'a', name: 'A', priceCents: 1000, interval: 'month', maxSeats: 10 },
            { id: 'b', name: 'B', priceCents: 2000, interval: 'month', maxSeats: 3 },
        ];
        const onA: Subscription = { ...sub, planId: 'a', seats: 5 };
        expect(changePlan(onA, 'b', '2026-03-16', plans)).toEqual({ ok: false, reason: 'too_many_seats' });
    });

    it('refuses a scheduled change when seats exceed the new plan maximum', () => {
        // Team has 4 seats; Starter allows 3.
        expect(changePlan(sub, 'starter-month', '2026-03-16', PLANS)).toEqual({
            ok: false,
            reason: 'too_many_seats',
        });
    });

    it('refuses a trial change when seats exceed the new plan maximum', () => {
        expect(changePlan(trialing, 'starter-month', '2026-03-16', PLANS)).toEqual({
            ok: false,
            reason: 'too_many_seats',
        });
    });

    it('does not modify the subscription on a refusal', () => {
        const before = snapshot(sub);
        changePlan(sub, 'starter-month', '2026-03-16', PLANS);
        expect(snapshot(sub)).toBe(before);
    });
});

describe('guards and renewal edge cases', () => {
    it('throws when the subscription references an unknown plan', () => {
        expect(() => periodCharge({ ...sub, planId: 'ghost' }, PLANS)).toThrow('Unknown plan: ghost');
        expect(() => renew({ ...sub, planId: 'ghost' }, PLANS)).toThrow('Unknown plan: ghost');
        expect(() => changePlan({ ...sub, planId: 'ghost' }, 'business-month', '2026-03-16', PLANS)).toThrow(
            'Unknown plan: ghost',
        );
    });

    it('throws when a pending change points at an unknown plan on renewal', () => {
        expect(() => renew({ ...sub, pendingPlanId: 'ghost' }, PLANS)).toThrow('Unknown plan: ghost');
    });

    it('renews a trialing subscription as active and drops the trial end', () => {
        const { subscription, chargeCents } = renew({ ...trialing }, PLANS);
        expect(subscription.status).toBe('active');
        expect(subscription).not.toHaveProperty('trialEnd');
        expect(subscription.periodStart).toBe('2026-04-01');
        expect(chargeCents).toBe(9600);
    });

    it('renews a past-due subscription without changing its status', () => {
        const { subscription } = renew({ ...sub, status: 'past_due' }, PLANS);
        expect(subscription.status).toBe('past_due');
    });
});
