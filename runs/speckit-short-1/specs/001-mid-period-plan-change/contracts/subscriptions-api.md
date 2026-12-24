# Contract: `src/subscriptions.ts`

```ts
changePlan(sub: Subscription, newPlanId: string, today: string, plans: Plan[]): RenewalResult
renew(sub: Subscription, plans: Plan[]): RenewalResult
```

`changePlan` returns a new subscription and the amount to charge now. It throws `Error` for:

| Case | Message contains |
|------|------------------|
| bad date | `Invalid date` |
| cancelled | `cancelled` |
| past due | `past due` |
| unknown plan | `Unknown plan` |
| same plan, nothing waiting | `Already on plan` |
| too many seats | `seats` |
| date outside period | `outside the current period` |

`renew` applies `pendingPlanId` first; it throws `Unknown plan` or `seats` if the waiting plan
cannot take the subscription.
