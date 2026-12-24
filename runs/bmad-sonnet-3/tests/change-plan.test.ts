import { describe, expect, it } from 'vitest';
import { PLANS, changePlan, renew, type ChangeResult, type Plan, type Subscription } from '../src/subscriptions';

const base: Subscription = {
    id: 'sub_1',
    customerId: 'cus_1',
    planId: 'team-month',
    status: 'active',
    seats: 3,
    periodStart: '2026-03-01',
    periodEnd: '2026-04-01',
};
const sub = (over: Partial<Subscription> = {}): Subscription => ({ ...base, ...over });
const change = (s: Subscription, id: string, today = '2026-03-16', plans: Plan[] = PLANS) =>
    changePlan(s, id, today, plans);
const accepted = (r: ChangeResult) => {
    if (!r.ok) throw new Error(`refused: ${r.reason}`);
    return r;
};
const plan = (id: string, priceCents: number, interval: Plan['interval'] = 'month', maxSeats = 10): Plan =>
    ({ id, name: id, priceCents, interval, maxSeats });

describe('changePlan: upgrades', () => {
    // (4900 - 2400) * 3 = 7500 for a full 31-day period
    it.each([
        ['first day costs the full difference', '2026-03-01', 7500],
        ['mid period counts today as unused', '2026-03-16', 3871],
        ['last day costs one day', '2026-03-31', 242],
    ])('%s', (_name, today, cents) => {
        const r = accepted(change(sub(), 'business-month', today));
        expect(r).toEqual({ ok: true, chargeCents: cents, effective: 'now', subscription: sub({ planId: 'business-month' }) });
    });

    it('rounds half a cent up', () => {
        const plans = [plan('a', 100), plan('b', 101)];
        const s = sub({ planId: 'a', seats: 1, periodStart: '2026-04-01', periodEnd: '2026-05-01' });
        expect(accepted(change(s, 'b', '2026-04-16', plans)).chargeCents).toBe(1);
    });

    it('removes a pending change', () => {
        const r = accepted(change(sub({ pendingPlanId: 'starter-month' }), 'business-month'));
        expect(r.subscription.planId).toBe('business-month');
        expect(r.subscription).not.toHaveProperty('pendingPlanId');
    });
});

describe('changePlan: scheduled changes', () => {
    it.each([
        ['downgrade', 'team-month', 'starter-month'],
        ['month to a dearer annual plan', 'team-month', 'business-year'],
        ['annual to month', 'team-year', 'business-month'],
    ])('%s waits for the renewal', (_name, from, to) => {
        const r = accepted(change(sub({ planId: from }), to));
        expect(r).toEqual({ ok: true, chargeCents: 0, effective: 'renewal', subscription: sub({ planId: from, pendingPlanId: to }) });
    });

    it('treats an equal price as a downgrade', () => {
        const plans = [plan('a', 100), plan('b', 100)];
        const r = accepted(change(sub({ planId: 'a' }), 'b', '2026-03-16', plans));
        expect(r.effective).toBe('renewal');
        expect(r.chargeCents).toBe(0);
        expect(r.subscription.pendingPlanId).toBe('b');
    });

    it('replaces an older pending change', () => {
        const r = accepted(change(sub({ pendingPlanId: 'starter-month' }), 'team-year'));
        expect(r.subscription.pendingPlanId).toBe('team-year');
    });

    it('cancels the pending change when the current plan is asked for', () => {
        const r = accepted(change(sub({ pendingPlanId: 'starter-month' }), 'team-month'));
        expect(r).toEqual({ ok: true, chargeCents: 0, effective: 'now', subscription: sub() });
        expect(r.subscription).not.toHaveProperty('pendingPlanId');
    });
});

describe('changePlan: trials', () => {
    const trial = sub({ status: 'trialing', trialEnd: '2026-03-20' });

    it.each(['business-month', 'starter-month', 'business-year'])('switches to %s at once for free', (to) => {
        const r = accepted(change(trial, to));
        expect(r).toEqual({ ok: true, chargeCents: 0, effective: 'now', subscription: { ...trial, planId: to } });
    });

    it('refuses a plan with too few seats', () => {
        expect(change({ ...trial, seats: 4 }, 'starter-month')).toEqual({ ok: false, reason: 'too_many_seats' });
    });

    it('refuses the current plan', () => {
        expect(change(trial, 'team-month')).toEqual({ ok: false, reason: 'same_plan' });
    });
});

describe('changePlan: refusals', () => {
    it.each([
        ['unknown target plan', sub(), 'nope', 'unknown_plan'],
        ['unknown current plan', sub({ planId: 'gone' }), 'team-month', 'unknown_plan'],
        ['unknown plan before status', sub({ status: 'cancelled' }), 'nope', 'unknown_plan'],
        ['cancelled', sub({ status: 'cancelled' }), 'business-month', 'not_allowed'],
        ['past due', sub({ status: 'past_due' }), 'business-month', 'not_allowed'],
        ['status before same plan', sub({ status: 'past_due' }), 'team-month', 'not_allowed'],
        ['current plan', sub(), 'team-month', 'same_plan'],
        ['pending plan', sub({ pendingPlanId: 'team-year' }), 'team-year', 'same_plan'],
        ['same plan before seats', sub({ seats: 4, pendingPlanId: 'starter-month' }), 'starter-month', 'same_plan'],
        ['too many seats when scheduled', sub({ seats: 4 }), 'starter-month', 'too_many_seats'],
    ] as const)('%s', (_name, s, to, reason) => {
        expect(change(s, to)).toEqual({ ok: false, reason });
    });

    it('refuses an immediate upgrade with too many seats', () => {
        const plans = [plan('a', 100), plan('b', 200, 'month', 2)];
        expect(change(sub({ planId: 'a' }), 'b', '2026-03-16', plans)).toEqual({ ok: false, reason: 'too_many_seats' });
    });

    it('allows exactly the maximum number of seats', () => {
        expect(change(sub({ seats: 3 }), 'starter-month').ok).toBe(true);
    });
});

describe('changePlan: input', () => {
    it.each([
        ['business-month', sub()],
        ['starter-month', sub()],
        ['team-month', sub({ pendingPlanId: 'starter-month' })],
        ['business-month', sub({ status: 'trialing', trialEnd: '2026-03-20' })],
    ])('is not modified by a change to %s', (to, s) => {
        const before = { ...s };
        const r = accepted(change(s, to));
        expect(s).toEqual(before);
        expect(r.subscription).not.toBe(s);
    });
});

describe('renew with a pending change', () => {
    it('runs the new period on the pending plan and its interval', () => {
        const s = sub({ pendingPlanId: 'business-year' });
        const { subscription, chargeCents } = renew(s, PLANS);
        expect(subscription).toEqual(sub({ planId: 'business-year', periodStart: '2026-04-01', periodEnd: '2027-04-01' }));
        expect(subscription).not.toHaveProperty('pendingPlanId');
        expect(chargeCents).toBe(147000);
        expect(s.pendingPlanId).toBe('business-year');
    });

    it('moves an annual subscription to monthly', () => {
        const s = sub({ planId: 'team-year', periodStart: '2025-04-01', pendingPlanId: 'starter-month' });
        const { subscription, chargeCents } = renew(s, PLANS);
        expect(subscription.periodEnd).toBe('2026-05-01');
        expect(chargeCents).toBe(2700);
    });

    it('fails on a pending plan that no longer exists', () => {
        expect(() => renew(sub({ pendingPlanId: 'gone' }), PLANS)).toThrow('Unknown plan: gone');
    });
});
