# PAY-06: remove the payment mock and SePay

**Why.** The owner decided the app uses payOS (PAY-04/05) for real payments. The development payment mock (`PAYMENT_PROVIDER=mock`, its "pay" page and its simulate endpoint) and the SePay provider (PAY-03) were no longer used and only added code, UI and environment variables to keep correct.

## What was removed

- **API:** `MockPaymentProvider`, `SepayPaymentProvider`, `sepayConfigFromEnv`, `sepay.rules.ts`, the `PaymentInstruction` type, `instructionFor`, the `instruction` / `paymentInstruction` fields of the booking responses, the SePay `{"success": true}` special case (payOS keeps it), `POST /api/v1/payments/test/complete` (and `BookingsService.completeTestPayment`), `SIGNATURE_HEADER`, and the variables `PAYMENT_MOCK_SECRET` and `SEPAY_*` in `.env.example`.
- **Web:** `/payments/test` (`PaymentTestPage`), `BankTransferPayment` and its CSS, the transfer / QR UI of the booking panel and My lessons, the "Thanh toan" test link, the SePay banner text; `PaymentInstruction` and `completeTestPayment` in `tutorsClient`.
- **Mobile:** the `tutors/pay` (mock gateway) and `tutors/transfer` (SePay QR) screens and their routes, `paymentReferenceOf`, `paymentErrorText`, `completeTestPayment`, `TRIAL_BANNER`, the instruction types, and the mock / SePay branches in the tutor page and My lessons.
- **Tests:** `sepay.e2e-spec.ts` (code and payload rules, the API-key header, QR URL: all SePay-specific).

## What stays

PaymentEvent, reconciliation (`unappliedReason`, admin resolve), atomic apply with rollback, manual refunds (`manualRefundDueAt/DoneAt`, `refundPendingAt`), the sweep, the ledger, and the admin payments page. The payOS flow is unchanged: redirect to its page, return banner and polling on My lessons.

## Providers now

`createPaymentProvider` accepts `PAYMENT_PROVIDER=payos` or `none`, and the default is `none` in every environment, development included (before: `mock` outside production). Any other value, including `mock` and `sepay`, stops the server at start-up with `Unknown PAYMENT_PROVIDER "...". Supported: payos, none.` (plus a note that mock and sepay were removed and that tests inject their own fake).

A test-mode order whose provider is not the running one (the demo seed's `"seed"`, an old dev `"mock"`) has no gateway and no real money: `refund()` and `recordRefundInTransaction()` skip `provider.refund` and reverse the ledger at once (no `manualRefundDueAt`, no admin notification). So a seeded lesson can be cancelled or its report refunded. A real-money (non-test) order of a provider that is no longer running is not treated this way: it is never silently "refunded".

`refundsByHand(providerName)` still returns true for `"payos"` and for `"sepay"`: an old SePay order is refunded by hand, decided by the order's own provider, whatever the server runs now.

## `testMode` decision

`PaymentProvider.isTestMode`, `Order.testMode`, `LedgerEntry.testMode` and the `testMode` response fields stay. They are data, not a mock switch: they keep test money apart from real money in the ledger, the admin totals and the tutor's earnings, and they are how rows from before PAY-06 (and demo seed rows) are labelled. Real providers report `false`; only the test fake reports `true`. Nothing in the web or mobile app branches on the provider name `mock` any more (the booking panel no longer shows a "simulation" banner).

## Migration impact

None. No schema change and no migration. Existing rows with provider `"mock"` or `"sepay"` stay readable (admin payments, My lessons, earnings); they keep their `provider` text and `testMode`. `PaymentEvent.payload` of SePay events keeps its old shape, and the admin overview still reads `content` / `transferAmount` from it for those rows.

## Tests: the fake provider

`apps/api/test/support/fake-payment-provider.ts` (`FakePaymentProvider`, name `fake`, signature header `x-fake-signature`) is the old mock, moved out of the app. Tests inject it by overriding the `PAYMENT_PROVIDER` token (`bookings.e2e-spec.ts`); it is never reachable from `createPaymentProvider`. The simulate endpoint is replaced by the test signing the fake webhook itself and posting it to `/api/v1/payments/webhook/fake`, so signed webhooks, replay, refunds, ledger, holds and disputes keep their coverage.

The non-SePay-specific SePay tests moved to `payos.e2e-spec.ts` ("manual refunds, reconciliation and races"): late money and the manual refund workflow, a refunded cancellation, admin resolve of a kept payment (audited), an unreadable amount, two simultaneous payments, rollback and retry, payment racing a cancellation, a failing notification after commit, a disputed lesson refunded by hand, and refunds decided by the order's own provider. The refund-pending sweep stays in `bookings.e2e-spec.ts`. The production guard test now asserts that `mock` and `sepay` are rejected as unknown providers.

## Demo impact

- `npm run demo:start` no longer forces `PAYMENT_PROVIDER=mock`. It leaves `PAYMENT_PROVIDER` as configured (`payos` or `none`), prints the active one, and the identity mock is still forced.
- `demo:setup` no longer goes through a payment provider. The finished lessons, reviews, the open report and the one upcoming confirmed lesson are written directly: booking, order, payment event and balanced ledger rows exactly as a webhook would write them, with provider `"seed"` (a neutral label; no provider is involved) and test mode on, so the money is shown as test money and never mixed with real money.
- Seeded orders can be refunded (see above). A demo that must take a new payment needs payOS and a public HTTPS URL for its webhook (a tunnel). Without it the demo can browse tutors and reach the booking step, which says payments are not available, and all seeded lessons, reviews, earnings and the report work as before, including cancelling or refunding a seeded lesson. See `docs/demo/README.md`.
