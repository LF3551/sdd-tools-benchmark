import { describe, expect, it } from 'vitest';
import { PLANS, changePlan, daysBetween, nextPeriodStart, periodCharge, renew, type Plan, type Subscription } from '../src/subscriptions';

const sub: Subscription = {
    id: 'sub_1',
    customerId: 'cus_1',
    planId: 'team-month',
    status: 'active',
    seats: 4,
    periodStart: '2026-03-01',
    periodEnd: '2026-04-01',
};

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

describe('changePlan', () => {
    /** Changes the plan and fails the test if the change is refused. */
    function change(from: Subscription, planId: string, today = '2026-03-16', plans: Plan[] = PLANS) {
        const result = changePlan(from, planId, today, plans);
        if (!result.ok) throw new Error(`refused: ${result.reason}`);
        return result;
    }
    const refused = (reason: string) => ({ ok: false, reason });
    const pending: Subscription = { ...sub, pendingPlanId: 'starter-month', seats: 2 };
    const trial: Subscription = { ...sub, status: 'trialing', trialEnd: '2026-03-20' };

    describe('upgrades', () => {
        it('applies now and charges for the unused days, today included', () => {
            // (4900 - 2400) * 4 * 16 / 31 = 5161.29
            expect(change(sub, 'business-month')).toEqual({
                ok: true,
                subscription: { ...sub, planId: 'business-month' },
                chargeCents: 5161,
                effective: 'now',
            });
        });

        it('charges the full difference on the first day', () => {
            expect(change(sub, 'business-month', '2026-03-01').chargeCents).toBe(10000);
        });

        it('charges one day on the last day', () => {
            // 10000 / 31 = 322.58
            expect(change(sub, 'business-month', '2026-03-31').chargeCents).toBe(323);
        });

        it.each([
            [1, 1],
            [3, 2],
            [5, 3],
        ])('rounds half up (difference of %i cents)', (diff, expected) => {
            const plans: Plan[] = [
                { id: 'a', name: 'A', priceCents: 100, interval: 'month', maxSeats: 5 },
                { id: 'b', name: 'B', priceCents: 100 + diff, interval: 'month', maxSeats: 5 },
            ];
            const april: Subscription = { ...sub, planId: 'a', seats: 1, periodStart: '2026-04-01', periodEnd: '2026-05-01' };
            expect(change(april, 'b', '2026-04-16', plans).chargeCents).toBe(expected);
        });

        it('prorates an annual upgrade over the year', () => {
            const annual: Subscription = { ...sub, planId: 'team-year', periodStart: '2026-01-01', periodEnd: '2027-01-01' };
            // (49000 - 24000) * 4 * 184 / 365 = 50410.96
            expect(change(annual, 'business-year', '2026-07-01').chargeCents).toBe(50411);
        });

        it('removes a pending change', () => {
            const { subscription } = change(pending, 'business-month');
            expect(subscription.planId).toBe('business-month');
            expect(subscription).not.toHaveProperty('pendingPlanId');
        });
    });

    describe('scheduled changes', () => {
        it('schedules a downgrade without a refund', () => {
            expect(change({ ...sub, seats: 2 }, 'starter-month')).toEqual({
                ok: true,
                subscription: { ...sub, seats: 2, pendingPlanId: 'starter-month' },
                chargeCents: 0,
                effective: 'renewal',
            });
        });

        it('schedules a move to an equal price', () => {
            const plans: Plan[] = [...PLANS, { ...PLANS[1], id: 'team-alt' }];
            const result = change(sub, 'team-alt', '2026-03-16', plans);
            expect(result.effective).toBe('renewal');
            expect(result.chargeCents).toBe(0);
        });

        it.each([
            ['team-month', 'business-year'],
            ['business-year', 'team-month'],
        ])('schedules a switch of interval from %s to %s', (from, to) => {
            const result = change({ ...sub, planId: from }, to);
            expect(result.subscription.planId).toBe(from);
            expect(result.subscription.pendingPlanId).toBe(to);
            expect(result.chargeCents).toBe(0);
            expect(result.effective).toBe('renewal');
        });

        it('replaces an earlier pending change', () => {
            expect(change(pending, 'team-year').subscription.pendingPlanId).toBe('team-year');
        });

        it('cancels the pending change when the current plan is asked for', () => {
            const result = change(pending, 'team-month');
            expect(result.chargeCents).toBe(0);
            expect(result.effective).toBe('now');
            expect(result.subscription).toEqual({ ...sub, seats: 2 });
            expect(result.subscription).not.toHaveProperty('pendingPlanId');
        });
    });

    describe('trials', () => {
        it.each(['starter-month', 'business-month', 'team-year', 'business-year'])(
            'moves to %s now and for free',
            (planId) => {
                const from = { ...trial, seats: 3 };
                expect(change(from, planId)).toEqual({
                    ok: true,
                    subscription: { ...from, planId },
                    chargeCents: 0,
                    effective: 'now',
                });
            },
        );

        it('refuses a plan that is too small', () => {
            expect(changePlan(trial, 'starter-month', '2026-03-16', PLANS)).toEqual(refused('too_many_seats'));
        });
    });

    describe('refusals', () => {
        const attempt = (from: Subscription, planId: string) => changePlan(from, planId, '2026-03-16', PLANS);

        it('refuses an unknown new or current plan', () => {
            expect(attempt(sub, 'nope')).toEqual(refused('unknown_plan'));
            expect(attempt({ ...sub, planId: 'nope' }, 'team-month')).toEqual(refused('unknown_plan'));
        });

        it.each(['cancelled', 'past_due'] as const)('does not allow a %s subscription', (status) => {
            expect(attempt({ ...sub, status }, 'business-month')).toEqual(refused('not_allowed'));
        });

        it('refuses the current plan and the pending plan', () => {
            expect(attempt(sub, 'team-month')).toEqual(refused('same_plan'));
            expect(attempt(pending, 'starter-month')).toEqual(refused('same_plan'));
        });

        it('allows exactly the seat limit and refuses one more', () => {
            expect(attempt({ ...sub, seats: 3 }, 'starter-month').ok).toBe(true);
            expect(attempt(sub, 'starter-month')).toEqual(refused('too_many_seats'));
            expect(attempt({ ...sub, seats: 26 }, 'team-year')).toEqual(refused('too_many_seats'));
            expect(attempt({ ...sub, planId: 'business-month', seats: 26 }, 'team-month')).toEqual(
                refused('too_many_seats'),
            );
        });

        it('reports the first refusal in order', () => {
            expect(attempt({ ...sub, status: 'cancelled' }, 'nope')).toEqual(refused('unknown_plan'));
            expect(attempt({ ...sub, status: 'cancelled' }, 'team-month')).toEqual(refused('not_allowed'));
            expect(attempt({ ...sub, seats: 26 }, 'team-month')).toEqual(refused('same_plan'));
        });
    });

    it.each([
        ['an upgrade', pending, 'business-month'],
        ['a scheduled change', pending, 'team-year'],
        ['a cancelled pending change', pending, 'team-month'],
        ['a trial change', trial, 'business-month'],
    ])('does not modify its input on %s', (_name, from, planId) => {
        const input = Object.freeze({ ...from });
        const { subscription } = change(input, planId);
        expect(input).toEqual(from);
        expect(subscription).not.toBe(input);
    });
});

describe('renew with a pending change', () => {
    it('runs the new period on the pending plan and charges its price', () => {
        const { subscription, chargeCents } = renew({ ...sub, pendingPlanId: 'team-year' }, PLANS);
        expect(subscription).toEqual({ ...sub, planId: 'team-year', periodStart: '2026-04-01', periodEnd: '2027-04-01' });
        expect(subscription).not.toHaveProperty('pendingPlanId');
        expect(chargeCents).toBe(96000);
    });

    it('uses a monthly length when moving from annual to monthly', () => {
        const annual: Subscription = {
            ...sub,
            planId: 'team-year',
            pendingPlanId: 'team-month',
            periodStart: '2025-04-01',
        };
        expect(renew(annual, PLANS).subscription.periodEnd).toBe('2026-05-01');
    });

    it('names an unknown pending plan', () => {
        expect(() => renew({ ...sub, pendingPlanId: 'gone' }, PLANS)).toThrow('Unknown plan: gone');
    });
});
