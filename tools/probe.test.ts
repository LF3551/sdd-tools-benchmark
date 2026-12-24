// Asks one implementation the same eight questions and prints what it does.
// The short ticket fixes neither the result type nor these cases, so the answers are normalised:
// outcome (now / renewal / refused), the plan after the call, the waiting plan and the charge.
import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import * as mod from '../src/subscriptions';

const { PLANS, changePlan } = mod as any;
const base = { id: 's', customerId: 'c', planId: 'team-month', status: 'active', seats: 2, periodStart: '2026-03-01', periodEnd: '2026-04-01' };
const cases: [string, any, string][] = [
    ['upgrade mid-month', base, 'business-month'],
    ['downgrade', base, 'starter-month'],
    ['monthly to annual, same tier', base, 'team-year'],
    ['monthly to dearer annual', base, 'business-year'],
    ['annual to dearer monthly', { ...base, planId: 'team-year', periodStart: '2026-01-01', periodEnd: '2027-01-01' }, 'business-month'],
    ['past due asks for upgrade', { ...base, status: 'past_due' }, 'business-month'],
    ['past due asks for downgrade', { ...base, status: 'past_due' }, 'starter-month'],
    ['trial asks for downgrade', { ...base, status: 'trialing', trialEnd: '2026-03-20' }, 'starter-month'],
    ['too many seats for the new plan', { ...base, seats: 4 }, 'starter-month'],
    ['same plan again', base, 'team-month'],
];
const find = (o: any, re: RegExp): any => {
    if (!o || typeof o !== 'object') return undefined;
    for (const [k, v] of Object.entries(o)) {
        if (re.test(k) && (typeof v === 'number' || typeof v === 'string')) return v;
        const inner = find(v, re);
        if (inner !== undefined) return inner;
    }
    return undefined;
};
it('probe', () => {
    const out: Record<string, string> = {};
    for (const [name, sub, target] of cases) {
        try {
            const r = changePlan(structuredClone(sub), target, '2026-03-16', PLANS);
            if (r && r.ok === false) { out[name] = `refused (${r.reason ?? find(r, /reason|error|code/i) ?? ''})`; continue; }
            const s = r?.subscription ?? r?.sub ?? r;
            const plan = s?.planId;
            const waiting = find(s, /pending|scheduled|next|waiting/i);
            const charge = find(r, /charge|amount|due|proration|cents/i);
            const moved = s?.periodStart !== sub.periodStart || s?.periodEnd !== sub.periodEnd;
            const when = plan === target ? 'now' : waiting === target ? 'renewal' : 'unchanged';
            out[name] = `${when}, charge ${charge ?? '?'}${moved ? ', new period' : ''}`;
        } catch (e: any) {
            out[name] = `throws (${String(e.message).slice(0, 40)})`;
        }
    }
    writeFileSync('probe.json', JSON.stringify(out));
});
