import { describe, expect, it } from 'vitest';
import {
    PLANS,
    changePlan,
    prorateCents,
    renew,
    type ChangeResult,
    type Plan,
    type Subscription,
} from '../src/subscriptions';

const base: Subscription = {
    id: 'sub_1',
    customerId: 'cus_1',
    planId: 'starter-month',
    status: 'active',
    seats: 3,
    periodStart: '2026-03-01',
    periodEnd: '2026-04-01',
};

/** Builds a subscription from the base fixture without touching the fixture. */
function withSub(overrides: Partial<Subscription>): Subscription {
    return { ...base, ...overrides };
}

/** Narrows a result to its success branch, failing the test if it was a refusal. */
function ok(result: ChangeResult): Extract<ChangeResult, { ok: true }> {
    if (!result.ok) throw new Error(`Expected success, got refusal: ${result.reason}`);
    return result;
}

describe('prorateCents', () => {
    it('returns an exact integer share', () => {
        expect(prorateCents(3000, 1, 31, 31)).toBe(3000);
    });

    it('rounds an exact half cent up', () => {
        // 1 cent * 1 seat * 1 day / 2 days = 0.5 cent, rounds up to 1
        expect(prorateCents(1, 1, 1, 2)).toBe(1);
    });

    it('rounds below half down', () => {
        // 1 / 3 = 0.33 cent, rounds down to 0
        expect(prorateCents(1, 1, 1, 3)).toBe(0);
    });

    it('returns 0 when no days are unused', () => {
        expect(prorateCents(4500, 3, 0, 31)).toBe(0);
    });
});

describe('changePlan: upgrades apply immediately with a prorated charge', () => {
    it('charges the prorated difference for a mid-period upgrade', () => {
        // (2400 - 900) * 3 seats * 16 unused days / 31 days = 2322.58, rounded to 2323
        const result = ok(changePlan(base, 'team-month', '2026-03-16', PLANS));
        expect(result.chargeCents).toBe(2323);
        expect(result.effective).toBe('now');
        expect(result.subscription.planId).toBe('team-month');
        expect(result.subscription.pendingPlanId).toBeUndefined();
    });

    it('charges the full difference on the first day of the period', () => {
        // (2400 - 900) * 3 * 31 / 31 = 4500
        const result = ok(changePlan(base, 'team-month', '2026-03-01', PLANS));
        expect(result.chargeCents).toBe(4500);
    });

    it('charges one day of the difference on the last day of the period', () => {
        // 4500 * 1 / 31 = 145.16, rounded to 145
        const result = ok(changePlan(base, 'team-month', '2026-03-31', PLANS));
        expect(result.chargeCents).toBe(145);
    });

    it('keeps the period dates unchanged', () => {
        const result = ok(changePlan(base, 'team-month', '2026-03-16', PLANS));
        expect(result.subscription.periodStart).toBe('2026-03-01');
        expect(result.subscription.periodEnd).toBe('2026-04-01');
    });

    it('removes a pending change when an upgrade is applied', () => {
        const sub = withSub({ planId: 'team-month', pendingPlanId: 'starter-month' });
        const result = ok(changePlan(sub, 'business-month', '2026-03-16', PLANS));
        expect(result.subscription.planId).toBe('business-month');
        expect(result.subscription.pendingPlanId).toBeUndefined();
    });

    it('does not modify the input subscription', () => {
        const sub = withSub({ pendingPlanId: 'starter-month', planId: 'team-month' });
        const before = structuredClone(sub);
        changePlan(sub, 'business-month', '2026-03-16', PLANS);
        changePlan(sub, 'team-month', '2026-03-16', PLANS);
        changePlan(sub, 'starter-month', '2026-03-16', PLANS);
        expect(sub).toEqual(before);
    });
});

describe('changePlan: downgrades and interval switches are scheduled', () => {
    it('schedules a downgrade with no charge and no refund', () => {
        const sub = withSub({ planId: 'team-month' });
        const result = ok(changePlan(sub, 'starter-month', '2026-03-16', PLANS));
        expect(result.chargeCents).toBe(0);
        expect(result.effective).toBe('renewal');
        expect(result.subscription.planId).toBe('team-month');
        expect(result.subscription.pendingPlanId).toBe('starter-month');
    });

    it('schedules a plan with the same price per seat on the same interval', () => {
        const samePrice: Plan = { id: 'alt-month', name: 'Alt', priceCents: 900, interval: 'month', maxSeats: 3 };
        const result = ok(changePlan(base, 'alt-month', '2026-03-16', [...PLANS, samePrice]));
        expect(result.chargeCents).toBe(0);
        expect(result.effective).toBe('renewal');
        expect(result.subscription.planId).toBe('starter-month');
        expect(result.subscription.pendingPlanId).toBe('alt-month');
    });

    it('schedules a monthly to annual switch even when the new total is higher', () => {
        const result = ok(changePlan(base, 'team-year', '2026-03-16', PLANS));
        expect(result.chargeCents).toBe(0);
        expect(result.effective).toBe('renewal');
        expect(result.subscription.planId).toBe('starter-month');
        expect(result.subscription.pendingPlanId).toBe('team-year');
    });

    it('schedules an annual to monthly switch', () => {
        const sub = withSub({ planId: 'business-year', seats: 10, periodEnd: '2027-03-01' });
        const result = ok(changePlan(sub, 'team-month', '2026-06-01', PLANS));
        expect(result.effective).toBe('renewal');
        expect(result.subscription.pendingPlanId).toBe('team-month');
    });

    it('does not modify the input subscription when scheduling', () => {
        const before = structuredClone(base);
        changePlan(base, 'starter-month', '2026-03-16', PLANS);
        expect(base).toEqual(before);
    });
});

describe('changePlan: pending change lifecycle', () => {
    it('replaces an existing pending change with a new scheduled one', () => {
        const sub = withSub({ planId: 'business-month', seats: 2, pendingPlanId: 'team-month' });
        const result = ok(changePlan(sub, 'starter-month', '2026-03-16', PLANS));
        expect(result.effective).toBe('renewal');
        expect(result.subscription.planId).toBe('business-month');
        expect(result.subscription.pendingPlanId).toBe('starter-month');
    });

    it('refuses the plan that is already pending with same_plan', () => {
        const sub = withSub({ planId: 'business-month', seats: 10, pendingPlanId: 'team-month' });
        expect(changePlan(sub, 'team-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'same_plan' });
    });

    it('cancels a pending change when the current plan is requested', () => {
        const sub = withSub({ planId: 'team-month', pendingPlanId: 'starter-month' });
        const result = ok(changePlan(sub, 'team-month', '2026-03-16', PLANS));
        expect(result.chargeCents).toBe(0);
        expect(result.effective).toBe('now');
        expect(result.subscription.planId).toBe('team-month');
        expect(result.subscription.pendingPlanId).toBeUndefined();
    });

    it('refuses the current plan with same_plan when nothing is pending', () => {
        expect(changePlan(base, 'starter-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'same_plan' });
    });
});

describe('renew applies a pending change', () => {
    it('runs the new period on the pending plan and charges its price times seats', () => {
        const sub = withSub({ planId: 'team-month', seats: 4, pendingPlanId: 'starter-month' });
        const { subscription, chargeCents } = renew(sub, PLANS);
        expect(subscription.planId).toBe('starter-month');
        expect(subscription.periodStart).toBe('2026-04-01');
        expect(subscription.periodEnd).toBe('2026-05-01');
        expect(subscription.pendingPlanId).toBeUndefined();
        expect(chargeCents).toBe(900 * 4);
    });

    it('uses the pending plan interval for the new period length', () => {
        const sub = withSub({ pendingPlanId: 'team-year' });
        const { subscription, chargeCents } = renew(sub, PLANS);
        expect(subscription.periodStart).toBe('2026-04-01');
        expect(subscription.periodEnd).toBe('2027-04-01');
        expect(subscription.pendingPlanId).toBeUndefined();
        expect(chargeCents).toBe(24000 * 3);
    });

    it('keeps the current plan when nothing is pending', () => {
        const { subscription } = renew(base, PLANS);
        expect(subscription.planId).toBe('starter-month');
        expect(subscription.pendingPlanId).toBeUndefined();
    });
});

describe('changePlan: trials change for free and immediately', () => {
    const trial = withSub({ status: 'trialing', trialEnd: '2026-03-20', periodEnd: '2026-04-01' });

    it('applies an upgrade immediately at no cost', () => {
        const result = ok(changePlan(trial, 'business-month', '2026-03-16', PLANS));
        expect(result.chargeCents).toBe(0);
        expect(result.effective).toBe('now');
        expect(result.subscription.planId).toBe('business-month');
    });

    it('applies a downgrade immediately with no pending change', () => {
        const sub = withSub({ ...trial, planId: 'team-month', seats: 2 });
        const result = ok(changePlan(sub, 'starter-month', '2026-03-16', PLANS));
        expect(result.effective).toBe('now');
        expect(result.subscription.planId).toBe('starter-month');
        expect(result.subscription.pendingPlanId).toBeUndefined();
    });

    it('applies a monthly to annual switch immediately at no cost', () => {
        const result = ok(changePlan(trial, 'team-year', '2026-03-16', PLANS));
        expect(result.chargeCents).toBe(0);
        expect(result.effective).toBe('now');
        expect(result.subscription.planId).toBe('team-year');
    });

    it('keeps the trial end and period dates unchanged', () => {
        const result = ok(changePlan(trial, 'business-year', '2026-03-16', PLANS));
        expect(result.subscription.trialEnd).toBe('2026-03-20');
        expect(result.subscription.periodStart).toBe('2026-03-01');
        expect(result.subscription.periodEnd).toBe('2026-04-01');
    });
});

describe('changePlan: refusals', () => {
    it('refuses cancelled and past-due subscriptions with not_allowed', () => {
        expect(changePlan(withSub({ status: 'cancelled' }), 'team-month', '2026-03-16', PLANS)).toEqual({
            ok: false,
            reason: 'not_allowed',
        });
        expect(changePlan(withSub({ status: 'past_due' }), 'team-month', '2026-03-16', PLANS)).toEqual({
            ok: false,
            reason: 'not_allowed',
        });
    });

    it('refuses an unknown plan id with unknown_plan', () => {
        expect(changePlan(base, 'no-such-plan', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'unknown_plan' });
    });

    it('refuses too many seats for an immediate upgrade', () => {
        const plans: Plan[] = [
            { id: 'small', name: 'Small', priceCents: 100, interval: 'month', maxSeats: 10 },
            { id: 'tiny', name: 'Tiny', priceCents: 900, interval: 'month', maxSeats: 3 },
        ];
        const sub = withSub({ planId: 'small', seats: 5 });
        expect(changePlan(sub, 'tiny', '2026-03-16', plans)).toEqual({ ok: false, reason: 'too_many_seats' });
    });

    it('refuses too many seats for a scheduled change', () => {
        const sub = withSub({ planId: 'business-month', seats: 30 });
        expect(changePlan(sub, 'starter-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'too_many_seats' });
    });

    it('refuses too many seats for a trial change', () => {
        const trial = withSub({ status: 'trialing', planId: 'business-month', seats: 30, trialEnd: '2026-03-20' });
        expect(changePlan(trial, 'starter-month', '2026-03-16', PLANS)).toEqual({
            ok: false,
            reason: 'too_many_seats',
        });
    });

    it('reports the first refusal in the order unknown_plan, not_allowed, same_plan, too_many_seats', () => {
        // cancelled + unknown plan: unknown_plan wins
        expect(changePlan(withSub({ status: 'cancelled' }), 'no-such-plan', '2026-03-16', PLANS)).toEqual({
            ok: false,
            reason: 'unknown_plan',
        });
        // cancelled + current plan: not_allowed wins over same_plan
        expect(changePlan(withSub({ status: 'cancelled' }), 'starter-month', '2026-03-16', PLANS)).toEqual({
            ok: false,
            reason: 'not_allowed',
        });
        // same plan + too many seats: same_plan wins
        const crowded = withSub({ planId: 'business-month', seats: 30 });
        expect(changePlan(crowded, 'business-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'same_plan' });
    });
});
