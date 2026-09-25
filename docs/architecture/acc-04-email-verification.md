# ACC-04 — Email Verification

## 1. Scope, exactly as the backlog states it

*"Post-registration verify-email link; verified state is tracked and can
gate sensitive actions."* Two clauses, and only the first is this task's:
send the link, track the state. "**Can** gate" is not "**does** gate" —
nothing here changes what `emailVerified` does anywhere else in the app.
`User.emailVerified` has existed since `ACC-01`, always `false` at creation,
documented there as "nothing is gated on it yet." That sentence is still
true after this task. Whatever gates on it — requiring verification before
some action, warning on an unverified account somewhere — is a separate,
later decision this task does not make on its behalf.

## 2. `EmailVerificationToken` is its own table, not `PasswordResetToken`'s

`ACC-05`'s record §2 left this exact question open, on purpose: *"a second
table later, if ACC-04 turns out to want one, is a small migration; a shared
table designed around one task's assumptions is a worse foundation for the
second task than starting fresh."* This is that second table. Same shape —
opaque token, only its SHA-256 hash stored, `usedAt` rather than delete — but
one deliberate difference: `EMAIL_VERIFICATION_TOKEN_LIFETIME_MS` is 24
hours, not 30 minutes. A password reset link is bait worth minimising the
window on; a missed verification email is a lower-stakes miss with nothing
time-sensitive riding on it.

## 3. Registration sends one automatically, and the send cannot fail registration

`register()` now calls `issueEmailVerification` right after creating the
account, `.catch(() => undefined)`. This is the one place in this codebase
that deliberately swallows a messaging failure, and the reason is specific
to this call site: **an account was already created** by the time the email
step runs. `requestPasswordReset` never suppresses a `messaging` failure,
because if that call fails there is nothing else of value the request did —
propagating is correct there. Here, propagating would mean a learner's brand
new account throwing a `500` back at them over an email hiccup, discarding a
real resource (the account, the session about to be issued) to protect a
side effect. Nothing in `ConsoleEmailProvider` throws today, so this has not
yet been exercised for real — the day a real vendor is wired in (`MSG-01`'s
still-open item) is the day it matters.

## 4. `resend` is authenticated; `request` (ACC-05) is public — and that is not an inconsistency

`ACC-05`'s reset-request endpoint has to be public and non-enumerating,
because a learner who forgot their password **cannot sign in** — there is no
session to scope the request to. A learner who needs another verification
link is in the opposite position: `register()` issues a session
automatically, so by definition they still have one (or can get one back via
login, which is not gated on verification). `POST
/auth/email-verification/resend` is therefore behind
`AuthenticatedUserGuard` and scoped to the caller. There is no locked-out
case here to design a public, non-enumerating endpoint for, and building one
anyway would be inventing a problem this task does not have.

`resendEmailVerification` is a no-op for an already-verified account —
proved by `api:check`, which resends after confirming and asserts nothing
new was sent.

## 5. One error code for three reasons, same as `ACC-05`

Missing, already-used and expired tokens all answer
`401 EMAIL_VERIFICATION_TOKEN_INVALID`. Same reasoning as `PASSWORD_RESET_
TOKEN_INVALID`: a caller that could tell the three apart learns something
about a request they did not make.

## 6. What was verified

- `test/auth.e2e-spec.ts` — the contract without a database: resend needs a
  session (registration already issued one), confirm does not (the token is
  the credential), an empty token is rejected before the service, a service
  failure surfaces as `401 EMAIL_VERIFICATION_TOKEN_INVALID`. `test:e2e`
  161 → 166.
- `npm run api:check` — real HTTP, real Postgres, the real `EMAIL_PROVIDER`
  wrapped so the actual rendered link can be read back (same mechanism
  `ACC-05` built): registering sends a real verification email
  automatically; confirming flips `emailVerified` in the database; the same
  token cannot be reused; a second resend invalidates the first link,
  proved directly against the token table; resending once already verified
  sends nothing; an expired token (moved into the past directly on the row)
  answers the same code as an invalid one. 170 → 182.
- `npm run access:check` — `email-verification/confirm` confirmed public,
  `email-verification/resend` confirmed guarded, the rest of the surface
  unchanged. 45 → 47.
- Manual: registered a learner against a live dev server, read the real
  verification link out of the console-logged email, confirmed it, watched
  `/auth/me` flip `emailVerified` to `true`, confirmed the same token a
  second time (refused), and confirmed a resend on an already-verified
  account sends nothing.

## 7. FE

`VerifyEmailPage` (`apps/web/src/components/auth/`), routed at
`/verify-email`, auto-confirms on load — no button, since the token in the
URL already is the whole action a click would otherwise trigger. On success
it re-reads the account via `AccountProvider.refresh()` so a learner still
signed in sees the state flip without a manual reload.

`AccountPage`'s email row lost its standing "tính năng xác minh email chưa
có" note — the truthful-about-what's-missing copy `ACC-02`'s record
describes — and gained a real "Gửi lại email xác thực" button, wired to
`resendEmailVerification()`.

## 8. Traceability

- Backlog: `ACC-04`, dependencies `ACC-01`, `MSG-01` (both satisfied).
- Code: `apps/api/src/auth/email-verification-token.ts`, `auth.service.ts`,
  `auth.controller.ts`, `auth.schema.ts`; migration
  `20260925090000_acc_04_email_verification_tokens`;
  `apps/web/src/components/auth/VerifyEmailPage.tsx`,
  `apps/web/src/app/verify-email/page.tsx`, `AccountPage.tsx`.
- Tests: `apps/api/test/auth.e2e-spec.ts`, `apps/api/src/scripts/api-check.ts`,
  `apps/api/src/scripts/access-check.ts`.
