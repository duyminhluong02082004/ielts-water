# MSG-01 — Transactional Email Provider & Templates Foundation

## 1. What this task is, and what it is not

The backlog row says "pick a provider, wire basic templates." Picking a real
vendor (Resend, SES, Postmark, …) means an account, a cost, and a
deliverability tradeoff — a product/ops decision, not a technical one, and
one this task does not make. What it does build is everything that decision
does not block: the seam a vendor plugs into, a safe default that runs
without one, and the two templates `ACC-04` and `ACC-05` need.

This mirrors how `BE-03` built the `AUTHENTICATED_USER_PROVIDER` seam before
`ACC-01` existed to fill it — the seam is real, reviewable, and testable work
on its own, and the later vendor choice becomes a one-binding swap instead of
something every future caller has to wait on.

## 2. The seam

`apps/api/src/messaging/email-provider.ts` defines:

- `EmailMessage` — `{ to, subject, html, text }`.
- `EmailProvider` — one method, `send(message): Promise<void>`.
- `EMAIL_PROVIDER` — the DI token, injected everywhere by interface, never by
  concrete class.
- `ConsoleEmailProvider` — the only implementation today. It logs instead of
  sending.

`MessagingModule` binds `EMAIL_PROVIDER` to `ConsoleEmailProvider` and is
imported at the application root (`AppModule`), the same way `AuthModule` is,
so `ACC-04`/`ACC-05` can inject `MessagingService` later without importing
`MessagingModule` themselves.

Swapping in a real vendor later is exactly one line in `MessagingModule`:
`{ provide: EMAIL_PROVIDER, useClass: ConsoleEmailProvider }` becomes
`useClass: <VendorEmailProvider>`. Nothing in `MessagingService` or any
future caller changes.

## 3. Why a warning, not a throw

`DevHeaderUserProvider` (BE-03's placeholder auth provider) threw at
bootstrap under `NODE_ENV=production`, because an unresolved auth provider is
a security hole — trusting a header would have been an authorization bypass
if it ever shipped. `ConsoleEmailProvider` is not that. Leaving it bound in
production is a missing feature (learners never get a verification or reset
email), not a breach. Throwing would take the whole API down over a channel
that, as of this task, nothing yet depends on. It instead logs a warning
once, at construction, naming exactly what to fix and where.

## 4. Templates

`apps/api/src/messaging/email-templates.ts` renders two, both pure functions
— no I/O, no provider dependency, so they are testable without booting
anything:

- `renderVerificationEmail({ displayName, verifyUrl, expiresInMinutes })`
- `renderPasswordResetEmail({ displayName, resetUrl, expiresInMinutes })`

`expiresInMinutes` is a caller-supplied parameter, not a constant here — real
token lifetime is `ACC-04`'s and `ACC-05`'s decision to make when they exist,
not this task's to assume.

### 4.1 `displayName` is the first unescaped HTML sink

`displayName` (`ACC-02`) is learner-chosen free text, up to 100 characters,
accepted without HTML sanitisation on the way in — safe everywhere else in
the system because it either stays JSON or is rendered by React, which
escapes interpolated text automatically. A hand-built HTML email string does
not auto-escape. `email-templates.ts` escapes `displayName` (and the
target URL) explicitly before interpolating either into HTML; the plaintext
body needs no escaping. `messaging.e2e-spec.ts` proves this directly with a
`<script>` payload as the display name.

## 5. `MessagingService`

`apps/api/src/messaging/messaging.service.ts` is the actual call site future
tasks use — `sendVerificationEmail(to, params)` and
`sendPasswordResetEmail(to, params)`, each rendering the template and calling
`EmailProvider.send()`. One method per email, so a caller needs to know one
API, not two.

## 6. What was verified

`test/messaging.e2e-spec.ts` boots the real `AppModule` (no database
required — same pattern as `data-model.e2e-spec.ts`) with `EMAIL_PROVIDER`
overridden to a recording stub, and proves:

- `MessagingService.sendVerificationEmail` reaches the bound provider with
  the rendered subject/html/text.
- `sendPasswordResetEmail` does the same, and a `null` `displayName` falls
  back to a generic greeting rather than rendering the literal word "null".
- A `<script>` display name is escaped in the HTML body and never appears
  unescaped.
- With nothing overriding `EMAIL_PROVIDER`, the app resolves
  `ConsoleEmailProvider` — the DI wiring itself, not just the stubbed path.

4 new tests; `test:e2e` totals 152 → 156. `tsc --noEmit`, `eslint`, and
`nest build` all pass. No schema change, no new route, so `api:check`,
`access:check`, and `db:model-check` are unaffected and were not re-run for
this task.

## 7. Still open

- **Real vendor.** Needs an account and a cost/deliverability decision —
  explicitly left to the product owner, not guessed here.
- **`ACC-04`/`ACC-05` themselves.** Neither exists yet. This task only
  builds what they will call.
- **Verification/reset token generation, storage, and expiry.** Entirely
  `ACC-04`'s and `ACC-05`'s to design — this task only accepts a URL and an
  expiry number as opaque strings to render, and does not generate, store, or
  validate a token.

## 8. Traceability

- Backlog: `MSG-01`, dependency `ACC-01` (existing session/user model, used
  only for the pattern this seam follows — no runtime dependency on it).
  Unblocks `ACC-04`, `ACC-05`, `MSG-02`, `SPK-06`.
- Code: `apps/api/src/messaging/`, wired into `apps/api/src/app.module.ts`.
- Tests: `apps/api/test/messaging.e2e-spec.ts`.
