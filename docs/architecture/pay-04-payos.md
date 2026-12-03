# PAY-04: payOS as a third payment provider

> PAY-06 note: references below to SePay and the mock describe the state at PAY-04 time; both providers are gone now. The shared machinery (reconciliation, manual refunds, atomic apply) stayed and is tested through payOS.

**Purpose.** SePay (PAY-03) shows a bank transfer the learner must type correctly. payOS (payos.vn) gives a hosted payment page with a VietQR and a signed webhook, so the learner is redirected, pays, and comes back. `PAYMENT_PROVIDER=payos` first sat next to `sepay` and `mock`; both were removed in PAY-06 (see `pay-06-remove-mock-sepay.md`), so payOS is now the only real provider.

**Out of scope.** Paying tutors out, any automatic refund (payOS has **no refund API**, so a refund is by hand exactly like SePay), and a "pay again" button for an open order (see Limits).

## Flow

1. `PAYMENT_PROVIDER=payos` selects `PayosPaymentProvider` (`apps/api/src/payments/payment-provider.ts`). Pure rules (signatures, order code, payload reading) are in `payos.rules.ts`.
2. **Booking.** `POST /api/v1/tutors/:id/bookings` holds the slot as before (booking `PENDING_PAYMENT`, order `PENDING`, hold `BOOKING_HOLD_MINUTES`). The provider calls `POST {base}/v2/payment-requests` with `x-client-id` and `x-api-key` and a body signed with the checksum key:
   `HMAC_SHA256(checksumKey, "amount=..&cancelUrl=..&description=..&orderCode=..&returnUrl=..")` (hex). `expiredAt` is the end of the hold (unix seconds), so the link cannot be paid after the hold lapses. The call times out after 10 s. The answer's `checkoutUrl` is returned as `redirectUrl`; the order's `providerReference` is the `orderCode` as text.
3. **Description** is `IW` + 7 digits (9 characters, the limit for accounts not linked through payOS). Orders are matched by `orderCode`, not by the description.
4. **Return page.** `returnUrl` and `cancelUrl` are both `{WEB_APP_ORIGIN}/bookings`. payOS appends its own query (`code`, `id`, `cancel`, `status`, `orderCode`). My lessons reads `cancel=true` (or `status=CANCELLED`) and says the payment was not completed, that the slot is still held for a few minutes and will not confirm by itself, and points to "Huỷ" on the lesson (then book again); otherwise it says "Đang chờ xác nhận thanh toán" and refreshes the list every 5 s while a real-money order is pending. **The query is never trusted as proof of payment**: only the signed webhook confirms. The mobile app opens the checkout URL in the browser and goes to My lessons, which polls the same way.
5. **Webhook.** `POST /api/v1/payments/webhook/payos`:
   - The signature is checked first: `data` only, keys sorted alphabetically, `key=value` joined by `&` (null, undefined and the strings "null"/"undefined" written as empty; arrays and objects as JSON with sorted keys), HMAC-SHA256 with the checksum key, compared in constant time. Missing, wrong or unparseable is `401` (`BAD_SIGNATURE`).
   - A **readable** `data.orderCode` outside our range (the sample payload, someone else's order) is acknowledged and **not stored** (logged at info level, no secrets). Signed as paid (`data.code` "00") with an order code that cannot be read at all is kept for an admin as `UNREADABLE` (empty reference).
   - **Only the signed `data` decides.** The envelope's `success` and `code` are not covered by the signature, so they are only compared and logged as a warning when they disagree. `data.code` other than `"00"` with a readable order code is acknowledged and not stored: a failure must never confirm or cancel a booking. There is no FAILED event for payOS; an unpaid link just lapses with the hold (`expiredAt`).
   - Signed `data.code` `"00"`, an in-range order code (a number or a numeric string) and a whole positive `amount`: a `PAID` event with `reference = orderCode`, whatever the envelope says. An unreadable amount becomes `UNREADABLE` and is kept for an admin, never applied.
   - `eventId` is `payos:<paymentLinkId>:<bank reference>` (`payos:order-<orderCode>:<bank reference>` without a link id; the link alone only when payOS sends no bank reference). One link can receive more than one real bank transaction (a part payment, then the rest, or a double payment); keying on the link alone would drop the second as a duplicate. An identical replay has the same bank reference and is still deduplicated.
   - From there the existing machinery is unchanged: one `PaymentEvent` per event id (replay changes nothing), amount must equal the order amount (otherwise `AMOUNT_MISMATCH`, kept), `UNKNOWN_CODE`, `ALREADY_SETTLED`, late or cancelled orders taken in and marked for a manual refund (`manualRefundDueAt`, admin notification), event and order change in one transaction.
   - The answer is `{"success": true}` with HTTP 200 (payOS asks for any 2XX).
6. **Refunds are manual**, via `refundsByHand("payos")`, which decides by the *order's own provider*. The admin sends the money back from the bank app and presses "Đã hoàn tiền" on `/admin/payments`.
7. **Admin payments** shows payOS orders and unapplied events like SePay's (provider, transaction id `payos:<link id>:<bank reference>`, amount, memo from `data.description`).
8. If payOS cannot make the link (error `code`, HTTP 429, timeout, unreachable) the hold is released at once and the learner sees "Thanh toán chưa sẵn sàng." (503 `PAYMENTS_UNAVAILABLE`). The server log has the payOS code and description, never a key.

## Environment (`apps/api/.env`, documented in `.env.example`)

| Variable | Meaning |
|---|---|
| `PAYMENT_PROVIDER=payos` | Select this provider. Allowed in production (real money). |
| `PAYOS_CLIENT_ID` | The channel's Client ID (header `x-client-id`). |
| `PAYOS_API_KEY` | The channel's API Key (header `x-api-key`). Never logged. |
| `PAYOS_CHECKSUM_KEY` | The channel's Checksum Key, used for every HMAC. Never logged. |
| `PAYOS_API_BASE` | Optional, default `https://api-merchant.payos.vn`. Must be https. |

The server refuses to start with `PAYMENT_PROVIDER=payos` when any of the first three is missing and names each missing variable, never a value. `npm run demo:start` no longer forces a payment provider (PAY-06): it leaves `PAYMENT_PROVIDER` as configured.

## Order code

payOS documents the code as a number with no stated maximum. We generate 13 to 15 digits (`1e12 <= code < 9e14`) from `crypto.randomBytes`: far below `Number.MAX_SAFE_INTEGER` (so JSON and any 64-bit reader agree), far above the documentation's samples (`123`), and unique enough that a duplicate (payOS answers an error code; the hold is then released and the learner sees "Thanh toán chưa sẵn sàng.") is vanishingly rare. `isOurOrderCode` tells the sample payload from ours. Honestly: a code **outside** the range is ignored (acknowledged, not stored, so a real payment with such a code would not be recorded); a foreign code **inside** the range that matches no order of ours is kept for an admin as `UNKNOWN_CODE`. Using the merchant account for anything else is therefore not supported.

## Setting up the webhook (owner)

1. In the payOS dashboard create a payment channel and copy Client ID, API Key and Checksum Key into `apps/api/.env`. Link the receiving bank account.
2. Set the webhook URL to `https://<public host>/api/v1/payments/webhook/payos` (dashboard, or `POST /confirm-webhook {"webhookUrl": ...}`). payOS then sends a signed **sample** payload (orderCode 123, amount 3000, description "VQRIO123") and expects 2XX; our server answers `{"success": true}`, stores nothing and flags nothing.
   Command line: `npm run payos:webhook -- https://<public host>/api/v1/payments/webhook/payos` (in `apps/api`; a bare https origin also works and the path is appended; run `npm run build` first). It reads the keys from `apps/api/.env` (names the missing variables, never prints a value), calls `POST {base}/confirm-webhook` with a 20 s timeout and succeeds only on HTTP 200 with `code` `"00"`; it prints the account name and the last 4 digits of the account number, or payOS's `code`/`desc` and exits non-zero. The API must already be reachable at that URL, because payOS tests it during the call.
3. payOS must reach the URL over the internet. With a quick tunnel (for example `cloudflared tunnel --url http://localhost:3001`) **the URL changes every run**, so the webhook must be set again each time the tunnel is restarted, and the sample is sent again. The owner's share launcher (outside the repo) does this automatically when `PAYMENT_PROVIDER=payos`, and also starts the API with `WEB_APP_ORIGIN` set to the tunnel so payOS returns the learner to the tunnel (process environment wins over `apps/api/.env`).
4. Make a booking with the smallest price, pay with the banking app, and watch My lessons turn to "Đã xác nhận".

## Limits and unknowns

- **Signature of nested values.** Arrays are signed as the official SDK is understood to do (each element's keys sorted, then JSON); a plain-object value is written as JSON with sorted keys, which may differ from the SDK. All documented `data` fields are scalars, so this is not met today; a difference would make the webhook fail closed (401), never accept a forged one.
- **Checkout URL.** The address payOS returns is used only if it is `https` on `payos.vn` or a subdomain; otherwise the checkout fails and the hold is released.
- **Order code collision** in our own database (a unique reference) fails the checkout the same way (503, hold released).

- **Retry policy** of payOS webhooks is not documented in what we read; we rely on the same rule as SePay: a failure while applying is rolled back with the event and answered 5xx, so a retry (if any) applies it.
- **Order code range** is our choice (see above), not a documented one.
- **Cancel link.** When the learner cancels an unpaid hold, or the sweep expires one, `PayosPaymentProvider.cancelCheckout` calls `POST /v2/payment-requests/{orderCode}/cancel` (`PaymentsService.cancelCheckout`, an optional method of the provider interface). It runs after the database change has committed, in the background, with the same 10 s timeout; a failure is logged (no keys) and never fails the cancel or the sweep. If it fails, `expiredAt` still ends the link, and money that arrives for a cancelled or expired order is taken in and marked for a manual refund by the existing rules.
- **No "pay again".** The checkout URL is not stored, so My lessons cannot reopen the payOS page for an open order; the learner waits, or cancels the hold and books again.
- `cancelUrl` equals `returnUrl`: payOS adds `cancel=true`, which is what My lessons reads. Not verified against the live service.
- Nothing here was tested against payOS itself (no merchant account in the test environment); the tests use a stubbed `fetch` and webhooks signed with a test key following the documented algorithm.
- Same legal note as PAY-03: use with the owner's own account for demos until the licensing question (SOC-00 section 4) is settled.

## Source

payos.vn/docs, read 2026-11-29: create payment link, cancel, get payment info, webhook, signature verification, confirm-webhook.
