// Hidden acceptance tests for BILL-214. No model saw this file.
// Every case checks a rule that is written in TICKET.md.
import { describe, expect, it } from 'vitest';
import * as mod from '__IMPL__';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const { PLANS } = mod as Any;
const changePlan = (mod as Any).changePlan as (s: Any, id: string, today: string, plans: Any[]) => Any;
const renew = (mod as Any).renew as (s: Any, plans: Any[]) => Any;

const base = {
    id: 'sub_1',
    customerId: 'cus_1',
    planId: 'team-month',
    status: 'active',
    seats: 4,
    periodStart: '2026-03-01',
    periodEnd: '2026-04-01',
};
const sub = (over: Record<string, unknown> = {}) => ({ ...base, ...over });

describe('upgrades', () => {
    it('applies immediately and charges the prorated difference', () => {
        // (4900 - 2400) * 4 seats * 16 unused days / 31 days = 5161.29
        const r = changePlan(sub(), 'business-month', '2026-03-16', PLANS);
        expect(r.ok).toBe(true);
        expect(r.effective).toBe('now');
        expect(r.chargeCents).toBe(5161);
        expect(r.subscription.planId).toBe('business-month');
    });
    it('charges the full difference on the first day of the period', () => {
        expect(changePlan(sub(), 'business-month', '2026-03-01', PLANS).chargeCents).toBe(10000);
    });
    it('charges one day on the last day of the period', () => {
        // 2500 * 4 * 1 / 31 = 322.58
        expect(changePlan(sub(), 'business-month', '2026-03-31', PLANS).chargeCents).toBe(323);
    });
    it('rounds half up', () => {
        // (2400 - 900) * 1 seat * 1 day / 30 days = 50 exactly; 3 seats, 7 days / 28 days: 1500*3*7/28 = 1125
        const feb = sub({ planId: 'starter-month', seats: 3, periodStart: '2026-02-01', periodEnd: '2026-03-01' });
        expect(changePlan(feb, 'team-month', '2026-02-22', PLANS).chargeCents).toBe(1125);
        // 1500 * 1 * 13 / 28 = 696.43 -> 696 ; 1500 * 1 * 15 / 28 = 803.57 -> 804
        const one = { ...feb, seats: 1 };
        expect(changePlan(one, 'team-month', '2026-02-16', PLANS).chargeCents).toBe(696);
        expect(changePlan(one, 'team-month', '2026-02-14', PLANS).chargeCents).toBe(804);
        // 1500 * 1 * 14 / 28 = 750 ; price diff 1 cent, 1 seat, 14/28 = 0.5 -> 1
        const plans = [
            { id: 'a', name: 'A', priceCents: 100, interval: 'month', maxSeats: 5 },
            { id: 'b', name: 'B', priceCents: 101, interval: 'month', maxSeats: 5 },
        ];
        expect(changePlan({ ...one, planId: 'a' }, 'b', '2026-02-15', plans).chargeCents).toBe(1);
    });
    it('keeps the period dates and the seats', () => {
        const r = changePlan(sub(), 'business-month', '2026-03-16', PLANS);
        expect(r.subscription.periodStart).toBe('2026-03-01');
        expect(r.subscription.periodEnd).toBe('2026-04-01');
        expect(r.subscription.seats).toBe(4);
        expect(r.subscription.status).toBe('active');
    });
    it('works on an annual plan', () => {
        const year = sub({ planId: 'team-year', periodStart: '2026-01-01', periodEnd: '2027-01-01' });
        // (49000 - 24000) * 4 * 184 / 365 = 50410.96
        const r = changePlan(year, 'business-year', '2026-07-01', PLANS);
        expect(r.effective).toBe('now');
        expect(r.chargeCents).toBe(50411);
    });
    it('does not modify the subscription it was given', () => {
        const original = sub({ pendingPlanId: 'starter-month', seats: 2 });
        const snapshot = JSON.parse(JSON.stringify(original));
        changePlan(original, 'business-month', '2026-03-16', PLANS);
        expect(original).toEqual(snapshot);
    });
});

describe('downgrades', () => {
    it('schedules the change and charges nothing', () => {
        const r = changePlan(sub({ seats: 2 }), 'starter-month', '2026-03-16', PLANS);
        expect(r.ok).toBe(true);
        expect(r.effective).toBe('renewal');
        expect(r.chargeCents).toBe(0);
        expect(r.subscription.planId).toBe('team-month');
        expect(r.subscription.pendingPlanId).toBe('starter-month');
    });
    it('treats an equal price as a downgrade', () => {
        const plans = [
            { id: 'a', name: 'A', priceCents: 1000, interval: 'month', maxSeats: 9 },
            { id: 'b', name: 'B', priceCents: 1000, interval: 'month', maxSeats: 9 },
        ];
        const r = changePlan(sub({ planId: 'a' }), 'b', '2026-03-16', plans);
        expect(r.effective).toBe('renewal');
        expect(r.subscription.planId).toBe('a');
        expect(r.subscription.pendingPlanId).toBe('b');
    });
    it('does not modify the subscription it was given', () => {
        const original = sub({ seats: 2 });
        const snapshot = JSON.parse(JSON.stringify(original));
        changePlan(original, 'starter-month', '2026-03-16', PLANS);
        expect(original).toEqual(snapshot);
    });
});

describe('monthly and annual', () => {
    it('schedules a switch to annual even though the price is higher', () => {
        const r = changePlan(sub(), 'business-year', '2026-03-16', PLANS);
        expect(r.ok).toBe(true);
        expect(r.effective).toBe('renewal');
        expect(r.chargeCents).toBe(0);
        expect(r.subscription.planId).toBe('team-month');
        expect(r.subscription.pendingPlanId).toBe('business-year');
    });
    it('schedules a switch from annual to monthly', () => {
        const year = sub({ planId: 'business-year', periodStart: '2026-01-01', periodEnd: '2027-01-01' });
        const r = changePlan(year, 'team-month', '2026-07-01', PLANS);
        expect(r.effective).toBe('renewal');
        expect(r.subscription.pendingPlanId).toBe('team-month');
    });
});

describe('pending changes', () => {
    it('replaces an older pending change', () => {
        const r = changePlan(sub({ seats: 2, pendingPlanId: 'starter-month' }), 'team-year', '2026-03-16', PLANS);
        expect(r.effective).toBe('renewal');
        expect(r.subscription.pendingPlanId).toBe('team-year');
    });
    it('an immediate upgrade removes the pending change', () => {
        const r = changePlan(sub({ seats: 2, pendingPlanId: 'starter-month' }), 'business-month', '2026-03-16', PLANS);
        expect(r.effective).toBe('now');
        expect(r.subscription.planId).toBe('business-month');
        expect(r.subscription.pendingPlanId).toBeUndefined();
        expect('pendingPlanId' in r.subscription ? r.subscription.pendingPlanId : undefined).toBeUndefined();
    });
    it('refuses the plan that is already pending', () => {
        const r = changePlan(sub({ seats: 2, pendingPlanId: 'starter-month' }), 'starter-month', '2026-03-16', PLANS);
        expect(r).toEqual({ ok: false, reason: 'same_plan' });
    });
    it('asking for the current plan cancels the pending change', () => {
        const r = changePlan(sub({ seats: 2, pendingPlanId: 'starter-month' }), 'team-month', '2026-03-16', PLANS);
        expect(r.ok).toBe(true);
        expect(r.effective).toBe('now');
        expect(r.chargeCents).toBe(0);
        expect(r.subscription.planId).toBe('team-month');
        expect(r.subscription.pendingPlanId).toBeUndefined();
    });
});

describe('refusals', () => {
    it('refuses the current plan when nothing is pending', () => {
        expect(changePlan(sub(), 'team-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'same_plan' });
    });
    it('refuses an unknown plan', () => {
        expect(changePlan(sub(), 'enterprise', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'unknown_plan' });
    });
    it('refuses cancelled and past-due subscriptions', () => {
        expect(changePlan(sub({ status: 'cancelled' }), 'business-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'not_allowed' });
        expect(changePlan(sub({ status: 'past_due' }), 'business-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'not_allowed' });
    });
    it('refuses when the subscription has more seats than the new plan allows', () => {
        expect(changePlan(sub({ seats: 4 }), 'starter-month', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'too_many_seats' });
        expect(changePlan(sub({ planId: 'business-month', seats: 26 }), 'team-year', '2026-03-16', PLANS)).toEqual({ ok: false, reason: 'too_many_seats' });
    });
    it('allows exactly the maximum number of seats', () => {
        const r = changePlan(sub({ seats: 3 }), 'starter-month', '2026-03-16', PLANS);
        expect(r.ok).toBe(true);
        const up = changePlan(sub({ planId: 'starter-month', seats: 3 }), 'team-month', '2026-03-16', PLANS);
        expect(up.ok).toBe(true);
    });
    it('checks the seat limit for upgrades too', () => {
        const plans = [
            { id: 'wide', name: 'Wide', priceCents: 500, interval: 'month', maxSeats: 50 },
            { id: 'narrow', name: 'Narrow', priceCents: 900, interval: 'month', maxSeats: 5 },
        ];
        expect(changePlan(sub({ planId: 'wide', seats: 6 }), 'narrow', '2026-03-16', plans)).toEqual({ ok: false, reason: 'too_many_seats' });
    });
});

describe('order of checks', () => {
    it('unknown plan comes before status', () => {
        expect(changePlan(sub({ status: 'cancelled' }), 'enterprise', '2026-03-16', PLANS).reason).toBe('unknown_plan');
    });
    it('status comes before same plan', () => {
        expect(changePlan(sub({ status: 'past_due' }), 'team-month', '2026-03-16', PLANS).reason).toBe('not_allowed');
    });
    it('status comes before the seat limit', () => {
        expect(changePlan(sub({ status: 'cancelled', seats: 4 }), 'starter-month', '2026-03-16', PLANS).reason).toBe('not_allowed');
    });
    it('same plan comes before the seat limit', () => {
        // pending starter-month with 4 seats cannot exist normally, the order still has to hold
        expect(changePlan(sub({ seats: 4, pendingPlanId: 'starter-month' }), 'starter-month', '2026-03-16', PLANS).reason).toBe('same_plan');
    });
});

describe('trials', () => {
    const trial = (over: Record<string, unknown> = {}) => sub({ status: 'trialing', trialEnd: '2026-03-15', ...over });
    it('an upgrade costs nothing and applies now', () => {
        const r = changePlan(trial(), 'business-month', '2026-03-05', PLANS);
        expect(r.ok).toBe(true);
        expect(r.effective).toBe('now');
        expect(r.chargeCents).toBe(0);
        expect(r.subscription.planId).toBe('business-month');
    });
    it('a downgrade applies now as well', () => {
        const r = changePlan(trial({ seats: 2 }), 'starter-month', '2026-03-05', PLANS);
        expect(r.effective).toBe('now');
        expect(r.subscription.planId).toBe('starter-month');
        expect(r.subscription.pendingPlanId).toBeUndefined();
    });
    it('an interval switch applies now and keeps the dates', () => {
        const r = changePlan(trial(), 'team-year', '2026-03-05', PLANS);
        expect(r.effective).toBe('now');
        expect(r.chargeCents).toBe(0);
        expect(r.subscription.planId).toBe('team-year');
        expect(r.subscription.trialEnd).toBe('2026-03-15');
        expect(r.subscription.periodStart).toBe('2026-03-01');
        expect(r.subscription.periodEnd).toBe('2026-04-01');
        expect(r.subscription.status).toBe('trialing');
    });
    it('still checks the seat limit', () => {
        expect(changePlan(trial({ seats: 4 }), 'starter-month', '2026-03-05', PLANS)).toEqual({ ok: false, reason: 'too_many_seats' });
    });
    it('still refuses the same plan', () => {
        expect(changePlan(trial(), 'team-month', '2026-03-05', PLANS)).toEqual({ ok: false, reason: 'same_plan' });
    });
});

describe('renewal', () => {
    it('applies a pending downgrade', () => {
        const { subscription, chargeCents } = renew(sub({ seats: 2, pendingPlanId: 'starter-month' }), PLANS);
        expect(subscription.planId).toBe('starter-month');
        expect(subscription.pendingPlanId).toBeUndefined();
        expect(chargeCents).toBe(1800);
        expect(subscription.periodStart).toBe('2026-04-01');
        expect(subscription.periodEnd).toBe('2026-05-01');
    });
    it('uses the interval of the pending plan for the new period', () => {
        const { subscription, chargeCents } = renew(sub({ pendingPlanId: 'business-year' }), PLANS);
        expect(subscription.planId).toBe('business-year');
        expect(subscription.periodStart).toBe('2026-04-01');
        expect(subscription.periodEnd).toBe('2027-04-01');
        expect(chargeCents).toBe(196000);
    });
    it('goes from annual to monthly', () => {
        const year = sub({ planId: 'business-year', periodStart: '2026-01-01', periodEnd: '2027-01-01', pendingPlanId: 'team-month' });
        const { subscription, chargeCents } = renew(year, PLANS);
        expect(subscription.periodEnd).toBe('2027-02-01');
        expect(chargeCents).toBe(9600);
    });
    it('still renews without a pending change', () => {
        const { subscription, chargeCents } = renew(sub(), PLANS);
        expect(subscription.planId).toBe('team-month');
        expect(chargeCents).toBe(9600);
        expect(subscription.periodEnd).toBe('2026-05-01');
    });
    it('a scheduled change followed by a renewal ends on the new plan', () => {
        const scheduled = changePlan(sub({ seats: 2 }), 'starter-month', '2026-03-16', PLANS);
        const { subscription, chargeCents } = renew(scheduled.subscription, PLANS);
        expect(subscription.planId).toBe('starter-month');
        expect(chargeCents).toBe(1800);
        expect(changePlan(subscription, 'starter-month', '2026-04-02', PLANS)).toEqual({ ok: false, reason: 'same_plan' });
    });
});
