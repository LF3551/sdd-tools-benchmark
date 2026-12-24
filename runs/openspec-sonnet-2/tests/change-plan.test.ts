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
const trial: Subscription = { ...sub, status: 'trialing', trialEnd: '2026-03-20' };
const TODAY = '2026-03-16';

function change(from: Subscription, planId: string, today = TODAY, plans = PLANS): ChangeResult {
    return changePlan(from, planId, today, plans);
}

const refused = (reason: string) => ({ ok: false, reason });
const applied = (subscription: Subscription, chargeCents = 0) => ({ ok: true, subscription, chargeCents, effective: 'now' });
const scheduled = (subscription: Subscription) => ({ ok: true, subscription, chargeCents: 0, effective: 'renewal' });

describe('changePlan: upgrades', () => {
    it('charges the difference for the unused days', () => {
        expect(change(sub, 'business-month')).toStrictEqual(applied({ ...sub, planId: 'business-month' }, 5161));
    });

    it('charges the full difference on the first day', () => {
        expect(change(sub, 'business-month', '2026-03-01')).toMatchObject({ chargeCents: 10000 });
    });

    it('charges one day on the last day', () => {
        expect(change(sub, 'business-month', '2026-03-31')).toMatchObject({ chargeCents: 323 });
    });

    it.each([
        [1, 1],
        [5, 3],
    ])('rounds half a cent up (difference %i)', (difference, expected) => {
        const plans: Plan[] = [
            { id: 'a', name: 'A', priceCents: 100, interval: 'month', maxSeats: 10 },
            { id: 'b', name: 'B', priceCents: 100 + difference, interval: 'month', maxSeats: 10 },
        ];
        const april: Subscription = { ...sub, planId: 'a', seats: 1, periodStart: '2026-04-01', periodEnd: '2026-05-01' };
        expect(change(april, 'b', '2026-04-16', plans)).toMatchObject({ chargeCents: expected });
    });

    it('removes a pending change', () => {
        const pending = { ...sub, pendingPlanId: 'starter-month' };
        expect(change(pending, 'business-month')).toStrictEqual(applied({ ...sub, planId: 'business-month' }, 5161));
    });
});

describe('changePlan: scheduled changes', () => {
    it('schedules a downgrade', () => {
        const business = { ...sub, planId: 'business-month' };
        expect(change(business, 'team-month')).toStrictEqual(scheduled({ ...business, pendingPlanId: 'team-month' }));
    });

    it('schedules a move to an equally priced plan', () => {
        const plans: Plan[] = [...PLANS, { id: 'twin', name: 'Twin', priceCents: 2400, interval: 'month', maxSeats: 25 }];
        expect(change(sub, 'twin', TODAY, plans)).toStrictEqual(scheduled({ ...sub, pendingPlanId: 'twin' }));
    });

    it.each([
        ['team-month', 'business-year'],
        ['team-year', 'business-month'],
    ])('schedules a switch from %s to %s', (from, to) => {
        const current = { ...sub, planId: from };
        expect(change(current, to)).toStrictEqual(scheduled({ ...current, pendingPlanId: to }));
    });

    it('replaces the pending change', () => {
        const pending = { ...sub, pendingPlanId: 'team-year' };
        expect(change(pending, 'business-year')).toStrictEqual(scheduled({ ...sub, pendingPlanId: 'business-year' }));
    });

    it('cancels the pending change when the current plan is requested', () => {
        expect(change({ ...sub, pendingPlanId: 'team-year' }, 'team-month')).toStrictEqual(applied(sub));
    });
});

describe('changePlan: trials', () => {
    it.each([
        ['business-month', 4],
        ['business-year', 4],
        ['starter-month', 3],
    ])('switches to %s at once and for free', (planId, seats) => {
        const current = { ...trial, seats };
        expect(change(current, planId)).toStrictEqual(applied({ ...current, planId }));
    });

    it('does not leave a pending change', () => {
        expect(change({ ...trial, pendingPlanId: 'team-year' }, 'business-month')).toStrictEqual(
            applied({ ...trial, planId: 'business-month' }),
        );
    });
});

describe('changePlan: refusals', () => {
    it('reports an unknown plan before the status', () => {
        expect(change({ ...sub, status: 'cancelled' }, 'nope')).toStrictEqual(refused('unknown_plan'));
    });

    it.each(['cancelled', 'past_due'] as const)('does not allow a %s subscription, even for the same plan', (status) => {
        expect(change({ ...sub, status }, 'team-month')).toStrictEqual(refused('not_allowed'));
        expect(change({ ...sub, status }, 'business-month')).toStrictEqual(refused('not_allowed'));
    });

    it('refuses the current plan', () => {
        expect(change(sub, 'team-month')).toStrictEqual(refused('same_plan'));
    });

    it('refuses the pending plan', () => {
        expect(change({ ...sub, pendingPlanId: 'team-year' }, 'team-year')).toStrictEqual(refused('same_plan'));
    });

    it('reports the same plan before the seat limit', () => {
        expect(change({ ...sub, planId: 'starter-month' }, 'starter-month')).toStrictEqual(refused('same_plan'));
    });

    it.each([
        ['scheduled', sub],
        ['trial', trial],
    ])('enforces the seat limit for a %s change', (_kind, current) => {
        expect(change(current, 'starter-month')).toStrictEqual(refused('too_many_seats'));
    });

    it('enforces the seat limit for an upgrade', () => {
        const starter = { ...sub, planId: 'starter-month' };
        expect(change({ ...starter, seats: 26 }, 'team-month')).toStrictEqual(refused('too_many_seats'));
    });

    it('allows seats equal to the limit', () => {
        expect(change({ ...sub, seats: 3 }, 'starter-month')).toMatchObject({ ok: true });
    });

    it('throws when the current plan is not in the list', () => {
        expect(() => change({ ...sub, planId: 'gone' }, 'team-month')).toThrow('Unknown plan: gone');
    });
});

describe('changePlan: input', () => {
    it.each(['business-month', 'starter-month', 'team-month'])('is not modified (%s)', (planId) => {
        const input: Subscription = Object.freeze({ ...sub, seats: 3, pendingPlanId: 'team-year' });
        const result = change(input, planId);
        expect(result.ok && result.subscription).not.toBe(input);
        expect(input).toStrictEqual({ ...sub, seats: 3, pendingPlanId: 'team-year' });
    });
});

describe('renew with a pending change', () => {
    it('moves to an annual plan', () => {
        const input = Object.freeze({ ...sub, pendingPlanId: 'team-year' });
        expect(renew(input, PLANS)).toStrictEqual({
            subscription: { ...sub, planId: 'team-year', periodStart: '2026-04-01', periodEnd: '2027-04-01' },
            chargeCents: 96000,
        });
    });

    it('moves to a monthly plan', () => {
        const annual: Subscription = { ...sub, planId: 'team-year', periodStart: '2025-04-01', pendingPlanId: 'team-month' };
        expect(renew(annual, PLANS)).toStrictEqual({
            subscription: { ...sub, periodStart: '2026-04-01', periodEnd: '2026-05-01' },
            chargeCents: 9600,
        });
    });

    it('rejects a pending plan that no longer exists', () => {
        expect(() => renew({ ...sub, pendingPlanId: 'gone' }, PLANS)).toThrow('Unknown plan: gone');
    });
});
