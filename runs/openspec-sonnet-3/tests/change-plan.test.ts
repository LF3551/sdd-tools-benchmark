import { describe, expect, it } from 'vitest';
import { PLANS, changePlan, renew, type Plan, type Status, type Subscription } from '../src/subscriptions';

const sub: Subscription = {
    id: 'sub_1',
    customerId: 'cus_1',
    planId: 'team-month',
    status: 'active',
    seats: 3,
    periodStart: '2026-03-01',
    periodEnd: '2026-04-01',
};

const change = (over: Partial<Subscription>, planId: string, today = '2026-03-16', plans: Plan[] = PLANS) =>
    changePlan({ ...sub, ...over }, planId, today, plans);

function accepted(result: ReturnType<typeof changePlan>) {
    if (!result.ok) throw new Error(`refused: ${result.reason}`);
    return result;
}

const refused = (reason: string) => ({ ok: false, reason });

describe('changePlan refusals', () => {
    it('reports an unknown plan before anything else', () => {
        expect(change({ status: 'cancelled' }, 'nope')).toEqual(refused('unknown_plan'));
        expect(change({ planId: 'gone' }, 'team-month')).toEqual(refused('unknown_plan'));
    });

    it.each<Status>(['cancelled', 'past_due'])('does not allow %s subscriptions, even for the same plan', (status) => {
        expect(change({ status }, 'team-month')).toEqual(refused('not_allowed'));
        expect(change({ status, seats: 30 }, 'starter-month')).toEqual(refused('not_allowed'));
    });

    it('reports same_plan before too_many_seats', () => {
        expect(change({ seats: 30 }, 'team-month')).toEqual(refused('same_plan'));
        expect(change({ seats: 30, pendingPlanId: 'starter-month' }, 'starter-month')).toEqual(refused('same_plan'));
    });

    it.each([
        ['scheduled downgrade', { seats: 4 }, 'starter-month'],
        ['immediate upgrade', { seats: 251 }, 'business-month'],
        ['scheduled interval switch', { seats: 26 }, 'team-year'],
        ['trial', { seats: 4, status: 'trialing' as const }, 'starter-month'],
        ['cancelling a pending change', { seats: 30, pendingPlanId: 'business-year' }, 'team-month'],
    ])('refuses too many seats: %s', (_name, over, planId) => {
        expect(change(over, planId)).toEqual(refused('too_many_seats'));
    });

    it('accepts seats equal to the limit', () => {
        expect(change({ seats: 3 }, 'starter-month').ok).toBe(true);
    });
});

describe('changePlan upgrades', () => {
    it('charges the difference for the unused days, today included', () => {
        // 2500 * 4 * 16 / 31 = 5161.29
        const result = accepted(change({ seats: 4 }, 'business-month'));
        expect(result).toMatchObject({ chargeCents: 5161, effective: 'now' });
        expect(result.subscription).toEqual({ ...sub, seats: 4, planId: 'business-month' });
    });

    it('charges the full difference on the first day', () => {
        expect(accepted(change({}, 'business-month', '2026-03-01')).chargeCents).toBe(7500);
    });

    it('charges one day on the last day', () => {
        // 7500 / 31 = 241.94
        expect(accepted(change({}, 'business-month', '2026-03-31')).chargeCents).toBe(242);
    });

    it('rounds half a cent up', () => {
        // 1 cent * 1 seat * 15 / 30 = 0.5
        const plans: Plan[] = [
            { id: 'a', name: 'A', priceCents: 100, interval: 'month', maxSeats: 5 },
            { id: 'b', name: 'B', priceCents: 101, interval: 'month', maxSeats: 5 },
        ];
        const april = { planId: 'a', seats: 1, periodStart: '2026-04-01', periodEnd: '2026-05-01' };
        expect(accepted(change(april, 'b', '2026-04-16', plans)).chargeCents).toBe(1);
    });

    it('removes a pending change and leaves the input alone', () => {
        const input: Subscription = Object.freeze({ ...sub, pendingPlanId: 'starter-month' });
        const result = accepted(changePlan(input, 'business-month', '2026-03-16', PLANS));
        expect(result.subscription).not.toHaveProperty('pendingPlanId');
        expect(result.subscription).not.toBe(input);
        expect(input).toEqual({ ...sub, pendingPlanId: 'starter-month' });
    });
});

describe('changePlan scheduled changes', () => {
    it.each(['starter-month', 'team-year', 'business-year'])('schedules a move to %s', (planId) => {
        const input = Object.freeze({ ...sub });
        const result = accepted(changePlan(input, planId, '2026-03-16', PLANS));
        expect(result).toMatchObject({ chargeCents: 0, effective: 'renewal' });
        expect(result.subscription).toEqual({ ...sub, pendingPlanId: planId });
    });

    it('schedules an equally priced plan', () => {
        const plans: Plan[] = [...PLANS, { id: 'team-b', name: 'B', priceCents: 2400, interval: 'month', maxSeats: 25 }];
        expect(accepted(change({}, 'team-b', '2026-03-16', plans)).effective).toBe('renewal');
    });

    it('schedules a switch from annual to monthly', () => {
        expect(accepted(change({ planId: 'team-year' }, 'business-month')).effective).toBe('renewal');
    });

    it('replaces the pending change', () => {
        const result = accepted(change({ pendingPlanId: 'starter-month' }, 'team-year'));
        expect(result.subscription.pendingPlanId).toBe('team-year');
    });

    it('cancels the pending change when the current plan is asked for', () => {
        const result = accepted(change({ pendingPlanId: 'starter-month' }, 'team-month'));
        expect(result).toMatchObject({ chargeCents: 0, effective: 'now' });
        expect(result.subscription).toEqual(sub);
        expect(result.subscription).not.toHaveProperty('pendingPlanId');
    });
});

describe('changePlan during a trial', () => {
    it.each(['starter-month', 'business-month', 'business-year'])('switches to %s at once for free', (planId) => {
        const trial = { status: 'trialing' as const, trialEnd: '2026-03-15' };
        const result = accepted(change(trial, planId, '2026-03-05'));
        expect(result).toMatchObject({ chargeCents: 0, effective: 'now' });
        expect(result.subscription).toEqual({ ...sub, ...trial, planId });
    });
});

describe('renew with a pending change', () => {
    it.each([
        ['team-month', 'business-year', '2027-04-01', 147000],
        ['team-year', 'team-month', '2026-05-01', 7200],
        ['team-month', 'starter-month', '2026-05-01', 2700],
    ])('moves from %s to %s', (planId, pendingPlanId, periodEnd, charge) => {
        const { subscription, chargeCents } = renew({ ...sub, planId, pendingPlanId }, PLANS);
        expect(subscription).toEqual({ ...sub, planId: pendingPlanId, periodStart: '2026-04-01', periodEnd });
        expect(subscription).not.toHaveProperty('pendingPlanId');
        expect(chargeCents).toBe(charge);
    });

    it('throws when the pending plan is unknown', () => {
        expect(() => renew({ ...sub, pendingPlanId: 'gone' }, PLANS)).toThrow('gone');
    });
});
