# PAY-03: VietQR bank transfer confirmed by SePay (trial)

> **Superseded by PAY-06.** SePay and the development payment mock were removed; payOS (PAY-04) is the only real payment provider. This file is kept as history. See `pay-06-remove-mock-sepay.md`.

**Purpose.** A real, if small, payment path for the tutor marketplace demo: the learner scans a VietQR code, the money goes to the **project owner's own bank account**, and SePay (sepay.vn) tells the server by webhook when the transfer arrives. The UI says it is a trial on every payment screen: "Thanh toán thử nghiệm bằng chuyển khoản thật – chỉ dùng cho mục đích demo".

**Out of scope.** Paying tutors out (the ledger still records the tutor's share, but nothing is sent to anyone), automatic refunds, and any bank or SePay API call from our side. The server only *receives* a webhook.

## Legal note

Taking money from learners on behalf of tutors may count as running a payment intermediary or an e-commerce marketplace, which can need a business registration, a merchant arrangement with a licensed provider, and tax handling. This provider is for a demo with the owner's own money only. Do not point it at real customers' money before that is settled with a lawyer or accountant (see SOC-00 §4 for the open product decision on a licensed provider such as PayOS, VNPay or MoMo).

## How it works

1. `PAYMENT_PROVIDER=sepay` selects `SepayPaymentProvider` (`apps/api/src/payments/payment-provider.ts`). The pure rules (code, QR URL, payload reading) are in `sepay.rules.ts`.
2. **Booking.** `POST /api/v1/tutors/:id/bookings` holds the slot as before (booking `PENDING_PAYMENT`, order `PENDING`, hold `BOOKING_HOLD_MINUTES`). Instead of a redirect it returns `redirectUrl: null` and an `instruction`: amount (integer VND), `transferContent` (the order code), bank code, account number, account name, `qrUrl` and `expiresAt`. The order's `providerReference` **is** the transfer code, so the webhook finds the order by it.
3. **Transfer code.** Prefix (default `IW`) + 10 random characters from `23456789ABCDEFGHJKLMNPQRSTUVWXYZ` (about 50 bits; no 0/O/1/I; uppercase only, no spaces).
4. **QR.** `https://vietqr.app/img?acc=…&bank=…&amount=…&des=…` (SePay's documented format).
5. **Webhook.** `POST /api/v1/payments/webhook/sepay`:
   - `Authorization: Apikey <SEPAY_API_KEY>` is required, compared in constant time (both sides hashed with SHA-256, then `timingSafeEqual`). Anything else is `401`.
   - Only `transferType: "in"` counts. Money going out, a test send (`id` 0) and an unreadable body are acknowledged and ignored.
   - The code is found in `content` (and in SePay's `code` field): upper-cased, everything but letters and digits removed, then every "prefix + 10 characters" window is a candidate. So `mbvcb.123.iw ab23 cd45ef.ct tu …` still finds `IWAB23CD45EF`. The first candidate that is a real SePay order wins.
   - `id` (SePay's transaction id) is the idempotency key: `PaymentEvent` is unique on (`provider`, `eventId`), so a retry is acknowledged and changes nothing. The raw payload is stored with the event.
   - The event is stored and applied in **one transaction**. If applying fails, the event row is rolled back with it, the server answers 5xx, and SePay's retry applies it; a true duplicate (same id) is answered success and changes nothing.
   - `transferAmount` (a number, or a numeric string such as `"350000"`) must equal the order amount exactly, otherwise the money is kept for reconciliation (below) and nothing is confirmed.
   - Orders move only through conditional updates (`updateMany` where the status is still one that expects money). So two simultaneous transfers for one order cannot both write ledger rows: the second finds the order already PAID and goes to reconciliation. Cancelling a booking takes the same locks in the same order (order, then booking) and is conditional too, so a cancel and a payment racing each other end in either a confirmed lesson or a cancelled one with the money marked for return, never a lost payment.
   - A transfer for a `PENDING` order with a held booking confirms the booking and writes the ledger rows (as for the mock). A transfer for an order that has expired, was cancelled or lost its booking is **taken in and refunded**: see below.
   - The answer is exactly `{"success": true}` with HTTP 200, which is what SePay counts as delivered. Errors (a thrown exception) are HTTP 5xx, so SePay retries.
6. **Reconciliation: money that arrives is never silently dropped.** When an incoming transfer cannot be applied, the `PaymentEvent` row is kept with `unappliedReason` set: `UNKNOWN_CODE` (no order has that code), `AMOUNT_MISMATCH`, `ALREADY_SETTLED` (a second transfer for an order that is already paid or refunded) or `UNREADABLE` (an id but a body we cannot read, e.g. an amount that is not a number). Admins get the notification "Có khoản chuyển khoản cần xử lý", and the learner too when the order is known. `/admin/payments` lists these items (amount, memo, SePay id, date, reason) with a button "Đã hoàn tiền / Đã xử lý" (`POST /api/v1/admin/payments/events/:id/resolve`, ADMIN only, idempotent), which records `resolvedAt`/`resolvedById` and an audit-log entry. Design choice: the fields live on `PaymentEvent` (nullable `unappliedReason`, `amountVnd`, `resolvedAt`, `resolvedById`) rather than a new table, because the event already holds the payload, the SePay id and the order link, and an additive migration (`20261129150000_payment_reconciliation`) keeps old rows valid. The same `resolve` flow is used whether the admin returned the money or sorted it out another way; the actual bank refund is done in the bank app.
7. **A refund is never separate from the payment or the cancellation.** For a bank transfer the full reversal (REFUNDED, `manualRefundDueAt`, reversing ledger rows) is written in the **same transaction** as the late payment or as the cancellation; admins are notified after the commit. For any provider that refunds through an API, the same transaction sets `Order.refundPendingAt`; the refund is then made after the commit and clears it. If it fails (or the server stops), the flag stays: the order shows "Đang chờ hoàn tiền" on `/admin/payments`, the sweep retries it (after 2 minutes), and the tutor's earning is never released while it is set. The sweep also never releases the earning of an order whose booking is expired, or cancelled before the payment arrived. A learner who cancels an unpaid hold and loses the race to their own payment gets the full refund. Post-commit notifications are logged when they fail and never turn the webhook into an error.
8. **Refunds are manual.** A bank transfer cannot be returned through an API. When the existing rules call for a refund (a late transfer, a cancellation that is refunded, a dispute decided for the learner) the ledger is reversed at once and the order becomes `REFUNDED` with `manualRefundDueAt` set. The learner gets a notification saying the money will be sent back by hand, every admin gets "Cần hoàn tiền thủ công", and `/admin/payments` shows the order with a "Cần hoàn tiền thủ công" marker. After sending the money from the bank app the admin presses "Đã hoàn tiền" (`POST /api/v1/admin/payments/:orderId/manual-refund-done`, conditional and idempotent), which sets `manualRefundDoneAt` and `manualRefundDoneById` and writes an audit-log entry. Whether a refund is manual is decided by the **order's own provider**, so a sepay order is still marked for manual return if the server now runs another provider. The learner who cancels is told the refund is manual (`refundManual` in the cancel answer).
9. **UI.** Web (`BankTransferPayment`) and mobile (`/tutors/transfer`) show the trial banner, the QR, bank, account number, account name, exact amount and transfer content (copy buttons on web; the app uses the share sheet since it has no clipboard module yet), a countdown of the hold, and poll `GET /bookings/mine` every 4 seconds until the booking is confirmed. My lessons shows "Chờ chuyển khoản" for a pending order and can open the QR again (`paymentInstruction` is rebuilt from the order). The admin payments table shows provider and transaction id.

Data change: migrations `20261129120000_manual_refund` (nullable `manualRefundDueAt`, `manualRefundDoneAt` on `Order`) , `20261129150000_payment_reconciliation` and `20261129170000_refund_pending` (nullable `Order.refundPendingAt`) (nullable `manualRefundDoneById` on `Order`; `unappliedReason`, `amountVnd`, `resolvedAt`, `resolvedById` and an index on `PaymentEvent`). Nothing else changes; existing mock orders are unaffected.

## Environment (`apps/api/.env`, documented in `.env.example`)

| Variable | Meaning |
|---|---|
| `PAYMENT_PROVIDER=sepay` | Select this provider. Allowed in production (real money); the mock is still refused there. |
| `SEPAY_API_KEY` | The key entered in SePay's webhook ("API Key" authentication). At least 16 characters. Never logged. |
| `SEPAY_BANK_CODE` | SePay's short bank name used by the QR, e.g. `MBBank` (list: `vietqr.app/banks.json`). |
| `SEPAY_BANK_ACCOUNT` | The account number that receives the money. |
| `SEPAY_ACCOUNT_NAME` | The account holder's name, shown to the learner. |
| `SEPAY_TRANSFER_PREFIX` | Optional, 2 to 6 letters or digits, default `IW`. |

The server refuses to start with `PAYMENT_PROVIDER=sepay` when any of the first four is missing, and names the variable (never its value).

**`npm run demo:start` forces `PAYMENT_PROVIDER=mock`** (the demo guards set it, with a throwaway database), so it can never take real money. To use SePay, start the API the normal way with the `.env` values above (for example `npm run start:dev` or `npm run start:prod` in `apps/api`), not with `demo:start`.

## SePay's documentation used (read 29/11/2026)

- Payload: `id`, `gateway`, `transactionDate`, `accountNumber`, `subAccount`, `code`, `content`, `transferType` (`in` or `out`), `description`, `transferAmount`, `accumulated`, `referenceCode`. `id` is "the dedup key"; `content` is "the original transfer memo from the bank".
- API Key authentication: header `Authorization: Apikey YOUR_API_KEY`.
- A delivery is a success only for HTTP 200 or 201 with body exactly `{"success": true}` within 30 seconds.
- A test send ("Gửi thử") uses a mock `id` (typically 0).

## Setting it up and testing it (owner)

1. Create a SePay account (my.sepay.vn) and link the bank account that should receive the money.
2. Company settings, General, "Cấu trúc mã thanh toán": set the prefix to the same value as `SEPAY_TRANSFER_PREFIX` (default `IW`). Our server finds the code in `content` by itself, so this is only so SePay's own `code` field is filled too.
3. Webhooks, Add: URL `https://<public host>/api/v1/payments/webhook/sepay`, event "Money in", all accounts (or the one account), authentication "API Key" with the value you put in `SEPAY_API_KEY`, content type `application/json`, auto-retry on. SePay must reach the URL over the internet, so a local server needs a public HTTPS tunnel or a deployment.
4. **Test mode (sandbox).** In my.sepay.vn turn on "Test mode", create a test bank account and a test webhook with the same URL and key, then use "Mô phỏng giao dịch" (simulate transaction) with the transfer content of a held booking (shown on the payment screen) and the exact amount. Test-mode transactions never touch real accounts. The test webhook is a separate one from the live one.
5. Live: transfer a small real amount (10,000 VND is SePay's suggestion) to the linked account with the code as content. Delivery logs in SePay show the request and our answer.
6. If the webhook is missing, confirming the booking by hand is **not** possible in the app; check SePay's delivery log first, then the `PaymentEvent` rows and the reconciliation list on `/admin/payments`.

## Tests

`apps/api/test/sepay.e2e-spec.ts`: code parsing (bank-formatted variants), QR URL, payload reading, API-key failures (missing, wrong scheme, wrong key), outgoing and test-send transfers, env validation and the production rules, and, against the real database with a fake SePay, booking instructions, wrong amount, unknown code, duplicates, a bank-formatted memo, a late transfer with the manual-refund marker and notifications, the admin confirmation, and a refunded cancellation. No call leaves the machine.
