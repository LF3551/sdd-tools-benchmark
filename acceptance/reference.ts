// Reference implementation used only to check that the acceptance tests are consistent with the ticket.
// No model saw this file.
import { daysBetween, findPlan, nextPeriodStart, type Plan, type Subscription as Base } from '../base/src/subscriptions';

export type Subscription = Base & { pendingPlanId?: string };
export type ChangeResult =
    | { ok: true; subscription: Subscription; chargeCents: number; effective: 'now' | 'renewal' }
    | { ok: false; reason: 'unknown_plan' | 'not_allowed' | 'same_plan' | 'too_many_seats' };

export function changePlan(sub: Subscription, newPlanId: string, today: string, plans: Plan[]): ChangeResult {
    const next = findPlan(plans, newPlanId);
    const current = findPlan(plans, sub.planId);
    if (!next || !current) return { ok: false, reason: 'unknown_plan' };
    if (sub.status === 'cancelled' || sub.status === 'past_due') return { ok: false, reason: 'not_allowed' };
    const without = (): Subscription => {
        const copy = { ...sub };
        delete copy.pendingPlanId;
        return copy;
    };
    if (newPlanId === sub.planId) {
        if (sub.pendingPlanId === undefined) return { ok: false, reason: 'same_plan' };
        return { ok: true, subscription: without(), chargeCents: 0, effective: 'now' };
    }
    if (newPlanId === sub.pendingPlanId) return { ok: false, reason: 'same_plan' };
    if (sub.seats > next.maxSeats) return { ok: false, reason: 'too_many_seats' };
    if (sub.status === 'trialing') {
        return { ok: true, subscription: { ...without(), planId: newPlanId }, chargeCents: 0, effective: 'now' };
    }
    if (next.interval === current.interval && next.priceCents > current.priceCents) {
        const total = daysBetween(sub.periodStart, sub.periodEnd);
        const unused = daysBetween(today, sub.periodEnd);
        const chargeCents = Math.round(((next.priceCents - current.priceCents) * sub.seats * unused) / total);
        return { ok: true, subscription: { ...without(), planId: newPlanId }, chargeCents, effective: 'now' };
    }
    return { ok: true, subscription: { ...sub, pendingPlanId: newPlanId }, chargeCents: 0, effective: 'renewal' };
}

export function renew(sub: Subscription, plans: Plan[]): { subscription: Subscription; chargeCents: number } {
    if (sub.status === 'cancelled') throw new Error('Cannot renew a cancelled subscription');
    const planId = sub.pendingPlanId ?? sub.planId;
    const plan = findPlan(plans, planId);
    if (!plan) throw new Error(`Unknown plan: ${planId}`);
    const subscription: Subscription = {
        ...sub,
        planId,
        status: sub.status === 'trialing' ? 'active' : sub.status,
        periodStart: sub.periodEnd,
        periodEnd: nextPeriodStart(sub.periodEnd, plan.interval),
    };
    delete subscription.trialEnd;
    delete subscription.pendingPlanId;
    return { subscription, chargeCents: plan.priceCents * sub.seats };
}
