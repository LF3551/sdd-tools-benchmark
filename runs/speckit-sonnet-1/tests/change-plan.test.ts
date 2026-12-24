import { describe, expect, it } from 'vitest';
import { PLANS, changePlan, renew, type ChangeResult, type Plan, type Subscription } from '../src/subscriptions';

const sub: Subscription = {
    id: 'sub_1',
    customerId: 'cus_1',
    planId: 'team-month',
    status: 'active',
    seats: 4,
    periodStart: '2026-03-01',
    periodEnd: '2026-04-01',
};

function succeeded(result: ChangeResult): Extract<ChangeResult, { ok: true }> {
    if (!result.ok) throw new Error(`Refused: ${result.reason}`);
    return result;
}

function monthly(id: string, priceCents: number): Plan {
    return { id, name: id, priceCents, interval: 'month', maxSeats: 10 };
}

describe('changePlan: immediate upgrade', () => {
    it.each([
        ['2026-03-01', 10000],
        ['2026-03-16', 5161],
        ['2026-03-31', 323],
    ])('charges the unused days, including %s', (today, chargeCents) => {
        const result = succeeded(changePlan(sub, 'business-month', today, PLANS));
        expect(result.effective).toBe('now');
        expect(result.chargeCents).toBe(chargeCents);
        expect(result.subscription).toEqual({ ...sub, planId: 'business-month' });
    });

    it('rounds half a cent up', () => {
        // 1 cent x 1 seat x 15 of 30 days = 0.5
        const plans = [monthly('low', 100), monthly('high', 101)];
        const april: Subscription = { ...sub, planId: 'low', seats: 1, periodStart: '2026-04-01', periodEnd: '2026-05-01' };
        expect(succeeded(changePlan(april, 'high', '2026-04-16', plans)).chargeCents).toBe(1);
    });

    it('prorates an annual upgrade over the days of the year', () => {
        const annual: Subscription = { ...sub, planId: 'team-year', periodStart: '2026-01-01', periodEnd: '2027-01-01' };
        // 25000 x 4 x 184 / 365 = 50410.96
        expect(succeeded(changePlan(annual, 'business-year', '2026-07-01', PLANS)).chargeCents).toBe(50411);
    });

    it('does not modify the subscription it was given', () => {
        const original = Object.freeze({ ...sub });
        const result = succeeded(changePlan(original, 'business-month', '2026-03-16', PLANS));
        expect(result.subscription).not.toBe(original);
        expect(original).toEqual(sub);
    });
});

describe('changePlan: refusals', () => {
    const today = '2026-03-16';
    const refused = (reason: string) => ({ ok: false, reason });

    it('refuses a plan that does not exist', () => {
        expect(changePlan(sub, 'gold', today, PLANS)).toEqual(refused('unknown_plan'));
    });

    it.each(['cancelled', 'past_due'] as const)('refuses a %s subscription', (status) => {
        expect(changePlan({ ...sub, status }, 'business-month', today, PLANS)).toEqual(refused('not_allowed'));
    });

    it('refuses the plan the customer is already on', () => {
        expect(changePlan(sub, 'team-month', today, PLANS)).toEqual(refused('same_plan'));
    });

    it('accepts seats equal to the limit and refuses one more', () => {
        expect(changePlan({ ...sub, seats: 25 }, 'team-year', today, PLANS).ok).toBe(true);
        expect(changePlan({ ...sub, seats: 26 }, 'team-year', today, PLANS)).toEqual(refused('too_many_seats'));
    });

    it.each(['active', 'trialing'] as const)('refuses a dearer plan with too few seats while %s', (status) => {
        const plans = [monthly('roomy', 100), { ...monthly('tight', 200), maxSeats: 3 }];
        const current: Subscription = { ...sub, planId: 'roomy', status };
        expect(changePlan(current, 'tight', today, plans)).toEqual(refused('too_many_seats'));
    });

    it('reports unknown_plan before not_allowed', () => {
        expect(changePlan({ ...sub, status: 'cancelled' }, 'gold', today, PLANS)).toEqual(refused('unknown_plan'));
    });

    it('reports not_allowed before same_plan and too_many_seats', () => {
        const cancelled: Subscription = { ...sub, status: 'cancelled' };
        expect(changePlan(cancelled, 'team-month', today, PLANS)).toEqual(refused('not_allowed'));
        expect(changePlan(cancelled, 'starter-month', today, PLANS)).toEqual(refused('not_allowed'));
    });

    it('reports same_plan before too_many_seats', () => {
        expect(changePlan({ ...sub, seats: 30 }, 'team-month', today, PLANS)).toEqual(refused('same_plan'));
    });

    it('fails loudly when the current plan is missing from the catalogue', () => {
        expect(() => changePlan({ ...sub, planId: 'gone' }, 'team-month', today, PLANS)).toThrow('Unknown plan: gone');
    });
});

describe('changePlan: scheduled changes and renewal', () => {
    const today = '2026-03-16';
    const business: Subscription = { ...sub, planId: 'business-month' };
    const annual: Subscription = { ...sub, planId: 'team-year', periodStart: '2026-01-01', periodEnd: '2027-01-01' };

    it.each([
        ['a downgrade', business, 'team-month'],
        ['a dearer annual plan', sub, 'business-year'],
        ['annual to a dearer-per-period monthly plan', annual, 'business-month'],
    ])('schedules %s for renewal', (_label, from, planId) => {
        expect(changePlan(from, planId, today, PLANS)).toEqual({
            ok: true,
            subscription: { ...from, pendingPlanId: planId },
            chargeCents: 0,
            effective: 'renewal',
        });
    });

    it('schedules annual to monthly even when the monthly price is higher', () => {
        const plans: Plan[] = [{ ...monthly('yearly', 1000), interval: 'year' }, monthly('pricey', 2000)];
        const result = succeeded(changePlan({ ...annual, planId: 'yearly' }, 'pricey', today, plans));
        expect(result.effective).toBe('renewal');
        expect(result.chargeCents).toBe(0);
        expect(result.subscription.planId).toBe('yearly');
    });

    it('schedules a plan with an equal price', () => {
        const plans = [monthly('a', 500), monthly('b', 500)];
        const result = succeeded(changePlan({ ...sub, planId: 'a' }, 'b', today, plans));
        expect(result.effective).toBe('renewal');
        expect(result.chargeCents).toBe(0);
    });

    it('refuses a scheduled change over the seat limit', () => {
        expect(changePlan(business, 'starter-month', today, PLANS)).toEqual({ ok: false, reason: 'too_many_seats' });
    });

    it('renews on a pending monthly plan', () => {
        const { subscription, chargeCents } = renew({ ...business, pendingPlanId: 'team-month' }, PLANS);
        expect(chargeCents).toBe(9600);
        expect(subscription).toEqual({ ...sub, periodStart: '2026-04-01', periodEnd: '2026-05-01' });
        expect(subscription).not.toHaveProperty('pendingPlanId');
    });

    it('renews on a pending annual plan for a year', () => {
        const pending: Subscription = { ...sub, pendingPlanId: 'business-year' };
        const { subscription, chargeCents } = renew(pending, PLANS);
        expect(subscription.planId).toBe('business-year');
        expect(subscription.periodEnd).toBe('2027-04-01');
        expect(chargeCents).toBe(196000);
        expect(pending.pendingPlanId).toBe('business-year');
    });

    it('renews from annual to a pending monthly plan for a month', () => {
        const { subscription } = renew({ ...annual, pendingPlanId: 'team-month' }, PLANS);
        expect(subscription.periodStart).toBe('2027-01-01');
        expect(subscription.periodEnd).toBe('2027-02-01');
    });

    it('applies a pending change to a past-due renewal without changing the status', () => {
        const { subscription } = renew({ ...business, status: 'past_due', pendingPlanId: 'team-month' }, PLANS);
        expect(subscription.status).toBe('past_due');
        expect(subscription.planId).toBe('team-month');
    });
});

describe('changePlan: pending changes', () => {
    const today = '2026-03-16';
    const pending: Subscription = { ...sub, pendingPlanId: 'starter-month', seats: 3 };

    it('replaces the pending change with a new one', () => {
        const result = succeeded(changePlan(pending, 'team-year', today, PLANS));
        expect(result.subscription.pendingPlanId).toBe('team-year');
        expect(result.subscription.planId).toBe('team-month');
    });

    it('refuses the plan that is already pending', () => {
        expect(changePlan(pending, 'starter-month', today, PLANS)).toEqual({ ok: false, reason: 'same_plan' });
    });

    it('cancels the pending change when the current plan is requested', () => {
        const result = succeeded(changePlan(pending, 'team-month', today, PLANS));
        expect(result.chargeCents).toBe(0);
        expect(result.effective).toBe('now');
        expect(result.subscription).not.toHaveProperty('pendingPlanId');
        expect(pending.pendingPlanId).toBe('starter-month');
    });

    it('refuses to cancel when the seats no longer fit the current plan', () => {
        const crowded: Subscription = { ...pending, seats: 26 };
        expect(changePlan(crowded, 'team-month', today, PLANS)).toEqual({ ok: false, reason: 'too_many_seats' });
    });

    it('removes the pending change on an immediate upgrade', () => {
        const result = succeeded(changePlan(pending, 'business-month', today, PLANS));
        expect(result.effective).toBe('now');
        expect(result.subscription).not.toHaveProperty('pendingPlanId');
    });

    it('keeps the pending change when a request is refused', () => {
        const crowded: Subscription = { ...pending, seats: 30 };
        expect(changePlan(crowded, 'team-year', today, PLANS).ok).toBe(false);
        expect(crowded.pendingPlanId).toBe('starter-month');
    });
});

describe('changePlan: trials', () => {
    const today = '2026-03-16';
    const trial: Subscription = { ...sub, status: 'trialing', trialEnd: '2026-03-20' };

    it.each([
        ['dearer', 'business-month'],
        ['annual', 'team-year'],
        ['dearer annual', 'business-year'],
    ])('applies a %s plan at once and for free', (_label, planId) => {
        expect(changePlan(trial, planId, today, PLANS)).toEqual({
            ok: true,
            subscription: { ...trial, planId },
            chargeCents: 0,
            effective: 'now',
        });
    });

    it('applies a cheaper plan at once and for free', () => {
        const result = succeeded(changePlan({ ...trial, seats: 3 }, 'starter-month', today, PLANS));
        expect(result.effective).toBe('now');
        expect(result.chargeCents).toBe(0);
        expect(result.subscription.planId).toBe('starter-month');
        expect(result.subscription).not.toHaveProperty('pendingPlanId');
    });

    it('still refuses the same plan and too many seats', () => {
        expect(changePlan(trial, 'team-month', today, PLANS)).toEqual({ ok: false, reason: 'same_plan' });
        expect(changePlan(trial, 'starter-month', today, PLANS)).toEqual({ ok: false, reason: 'too_many_seats' });
    });
});
