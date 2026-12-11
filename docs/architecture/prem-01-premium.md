# PREM-01: Premium AI tier sold through payOS

**Purpose.** Free learners get a small daily allowance of every AI feature; Premium (10.000đ for 30 days, paid through payOS) raises the allowance and adds the weekly AI Coach note. Staff accounts get the Premium caps for free. This is real money: the payment path reuses the PAY-04 checkout and webhook and adds no new provider and no new environment variable.

**Out of scope.** Auto-renewal, coupons, invoices/VAT, a second plan, refunds by API (payOS has none), the mobile app, any change to tutor lesson payments.

## Decisions (2026-12-11)

| Topic | Decision |
|---|---|
| Price and period | 10.000đ, 30 days, constants on the server (`premium.config.ts`). The client never sends an amount, a user or a plan other than `PREMIUM_30D`. |
| Renewal | Buying while Premium runs starts the new 30 days at the current expiry. Refused with `409 PREMIUM_MAX_AHEAD` if the result would run more than 365 days ahead. |
| Expiry | Computed on every check from the latest grant's `endsAt`; at that instant the learner is Free. No job. |
| Tiers | FREE: a learner without a running grant. PREMIUM: a learner whose latest grant has not ended. STAFF: ADMIN, MODERATOR and TEACHER, with Premium caps and the AI Coach, who cannot buy (`409 PREMIUM_INCLUDED`). A tutor account is a learner and must buy. |
| Free caps | Apply immediately to existing learners (no grace period). |
| Late payment | A payment on a Premium order that is already `EXPIRED` or `CANCELLED` (a lapsed link, or one superseded by a newer link) never grants Premium. It takes the existing late-payment path: the order is taken in, reversed in the ledger and flagged for a manual refund (`manualRefundDueAt`), and the learner and admins are told. Only a `PENDING` order paid with the exact amount grants. |

## Daily caps (rolling 24 hours, same windows and counters as before)

| Feature | Free | Premium / staff |
|---|---|---|
| Reading AI explanation | 5 | 30 |
| Listening AI explanation | 5 (counter now Listening only) | 30 |
| AI tutor messages | 10 | 40 |
| Writing AI assessment | 1 | 10 |
| Speaking AI assessment | 1 | 10 |
| Paraphrase map | 3 | 40 |
| Sentence upgrade | 5 | 30 |
| Speaking examiner AI follow-up | 6 (then the scripted question, no error) | 40 |
| AI Coach note | 0 (teaser only) | 3 |

Every cap lives in `AI_DAILY_CAPS` and is read through `EntitlementService.assertUnder` (429 `AI_DAILY_LIMIT` with `details: { feature, limit, tier, upgradable, upgradeUrl }`; `upgradeUrl` is `/premium` for Free only). No service keeps its own number (a test greps for it). If the plan cannot be read, the Free caps apply: never more than the learner paid for. The entitlement is read once per decision; nothing is cached across requests (the plan's per-request memo was not needed: each cap site decides once).

## Data (migration `20261211150000_prem_01_premium`, additive)

- `OrderProduct` enum (`TUTOR_LESSON`, `PREMIUM`); `Order.product` (default `TUTOR_LESSON`, so every existing row is unchanged) and `Order.premiumDays`. A CHECK keeps the shapes apart: a lesson order has no `premiumDays`; a Premium order has `premiumDays > 0`, no booking, no tutor profile and `tutorEarningVnd = 0`. Index `(learnerId, product, status)`.
- `PremiumGrant`: one row per paid 30 days; `orderId` is UNIQUE (one paid order grants at most once); `days > 0`, `endsAt > startsAt`; a learner's plan is the latest `endsAt`. Cascades with the user; restricts deleting its order.
- `AiCoachNote`: the cached coach notes, unique `(userId, weekStart, inputHash)`.
- Ledger: a Premium payment writes two rows summing to zero (learner charge, platform commission of the full amount), no tutor row; a refund reverses the same two.

Rollback is dropping the new tables, columns and enum; no existing column changes meaning.

## Money flow and its guards

1. `POST /api/v1/premium/checkout` (session): provider available, then the buy check, then at most 5 links per hour (`429 CHECKOUT_LIMIT`). In one transaction the learner's older `PENDING` Premium orders become `CANCELLED` and a new `PENDING` order is created from the constants (15 minutes). The payOS link is created with `returnUrl = cancelUrl = {WEB_APP_ORIGIN}/premium`. If payOS fails the order is cancelled and the answer is `503 PAYMENTS_UNAVAILABLE`. After the commit the superseded links are cancelled at payOS (best effort). The answer holds `{ redirectUrl, amountVnd, days, expiresAt }` and no id of ours.
2. The signed webhook is unchanged up to `PaymentsService.applyInTransaction`: signature first, one `PaymentEvent` per event id (a replay is `duplicate`), amount must equal the order's (`AMOUNT_MISMATCH` otherwise, nothing granted), unknown codes kept (`UNKNOWN_CODE`).
3. A Premium order with no learner left (account deleted) is kept for an admin as `NO_LEARNER`; nothing is claimed.
4. The order is claimed (`PENDING`/`EXPIRED`/`CANCELLED` to `PAID`) in one conditional update; a second payment finds it settled and is kept as `ALREADY_SETTLED`.
5. **The Premium branch comes before the booking branch and before the "no booking, so refund" branch.** For a Premium order that was `PENDING` it writes the two ledger rows and the grant and returns "applied": a normal Premium payment can never fall into the refund branch. For one that was `EXPIRED` or `CANCELLED` it falls to the refund recording, as a late booking payment does.
6. The grant locks the learner's row (`SELECT ... FOR UPDATE`), reads the latest `endsAt`, and writes `startsAt = max(now, latest)`, `endsAt = startsAt + 30 days`. Two payments committing together get consecutive, non-overlapping periods.
7. Double-grant protection has three independent layers: `PaymentEvent (provider, eventId)` unique, the order status claim, and `PremiumGrant.orderId` unique (a unique violation rolls the whole payment transaction back and is answered as `duplicate`).
8. After the commit the learner gets a `premium.activated` notification (a late payment gets `payment.refunded` with the Premium wording, and admins see the order in the manual refund list, labelled "Premium 30 ngày").

## AI Coach

`GET/POST /api/v1/learner/coach` (Premium and staff). Facts come from the weekly plan and the band progress the platform already computes (goal, baseline, current band, gap, ETA, trend, plan items): no name, email, id, essay or answer is sent. A note is cached per `(user, week, hash of the facts and the prompt version)`: asking again with the same facts returns the stored note and uses none of the 3 daily calls. The reply is checked by a guard: schema (headline, 1 to 4 points), Markdown removed, no band number that is not in the facts, no "official" claim about a band, no link/email/phone, no lesson title that is not in the plan. A refused reply is replaced by a deterministic note built from the facts and stored as `guarded`; only reasons are logged. Free learners get `LOCKED` on GET and `403 PREMIUM_REQUIRED` on POST, never an AI call.

## Web

`/premium` (comparison table from the API's numbers, price card, buy or renew button, return handling), a plan badge on Profile and Settings, a "Premium" entry in the account menu, an upgrade prompt under the seven daily-limit messages (Free learners only), and the AI Coach card on the progress page. Coming back from payOS only ever says "waiting for confirmation" or "cancelled": the page polls `GET /premium/me` (every 3 s, about 60 s) and says Premium is on only when the server's plan says so.

## Risks and limits

- Real money: the webhook URL must be registered with payOS (`npm run payos:webhook`) before any sale.
- Free learners lose capacity at once (decided).
- The Listening counter fix lowers the use shown to learners who also used Reading explanations.
- The hourly checkout limit and the route rate limit are in-memory and approximate across several instances.
- Two parallel coach requests with new facts can both pass the 3 per day check once (the cost is one extra note).
- The coach guard can refuse a good reply (it then falls back to the plain note).
- Terms, refund policy and VAT/invoicing are outside the code.
