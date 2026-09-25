# ACC-05 — Forgot / Reset Password

## 1. Why now

Blocked on `ACC-01` (exists) and `MSG-01` (landed same day) — the moment both
were true, `AuthForm.tsx` had a standing placeholder that said so explicitly:
*"Tính năng đặt lại mật khẩu chưa có — hiện tại bạn cần nhớ mật khẩu của
mình."* This closes that placeholder rather than adding a new one, the same
way `WRT-03`'s rule against shipping a dead-end button says to.

## 2. Shape: `PasswordResetToken`, and why it is not `VerificationToken`

A new table, not a reuse of `Session`: a session proves *who you are for the
next 30 days*; a reset token proves *you clicked a link once, just now*. Same
underlying shape as `Session` for the same reason — an opaque random token,
only its SHA-256 hash stored, `usedAt` rather than a delete so a reused link
fails the same way an expired one does rather than looking like "not found".

Deliberately **not** a generic `purpose`-typed `VerificationToken` shared with
`ACC-04` (email verification), even though the shapes would be nearly
identical. `ACC-04` does not exist yet, and its actual requirements — does a
verification link need to survive being clicked from a different device than
it was requested on, does it need a longer lifetime, does resending invalidate
the previous link the same way a reset does — are `ACC-04`'s to decide, not
this task's to guess forward. A second table later, if `ACC-04` turns out to
want one, is a small migration; a shared table designed around one task's
assumptions is a worse foundation for the second task than starting fresh.

## 3. Non-enumeration, now that it can exist

`ACC-01` §6 recorded a real trade: **registration** answers
`409 EMAIL_ALREADY_REGISTERED` — enumerable — because the honest alternative
("we'll email you if that's a real account") needed working email delivery,
which did not exist yet. `MSG-01` is that delivery. `requestPasswordReset`
is the shape login already uses: **the same response, the same status,
whatever it finds** — no account, no password set, a real account, all
answer `202` with an email that may or may not go out. There is nothing left
for a caller to time or read that would tell the two apart.

One exception, deliberately not excluded: a **deactivated** account can still
request and use a reset. `reactivate()` itself requires the current password
(`ACC-08`), so a learner who forgot their password and deactivated needs this
path to get back into their account at all — refusing it here would be a
silent dead end with no route out.

## 4. Confirming revokes every session, like `ACC-06`

`confirmPasswordReset` sets the new password and deletes every `Session` row
for the account, exactly like `changePassword`. The reasoning is the same:
"I forgot my password" and "someone else has my password" look identical
from outside, so the session a possible attacker holds has to die along with
the credential that got them it. Unlike `changePassword`, there is no
"current session gets a fresh token" step — the caller here has no session to
begin with; the reset page sends them to `/login` afterward instead.

## 5. One error code for three different reasons

Missing, already-used and expired tokens all answer
`401 PASSWORD_RESET_TOKEN_INVALID`. Same instinct as `ACC-01` §6: a caller
that could tell "this token never existed" apart from "this token already
worked" learns something about a request they did not make.

## 6. What was verified

- `test/auth.e2e-spec.ts` — the contract, without a database: both routes
  need no session (the token/email *is* the credential), request validates
  the email shape, confirm validates the password floor, a service failure
  surfaces as `401 PASSWORD_RESET_TOKEN_INVALID`. `test:e2e` 156 → 161.
- `npm run api:check` — the real thing, over real HTTP against real
  Postgres, with the real `EMAIL_PROVIDER` wrapped (not overridden) so the
  actual rendered link can be read back: request → real email sent → real
  token in the link → confirm → old password dead, new one works, every
  prior session dead, the same token refused a second time, a second request
  invalidates the first link, and an expired token (moved into the past
  directly on the row) answers the same code as an invalid one. 156 → 170.
- `npm run access:check` — both routes confirmed public and the guarded list
  otherwise unchanged. 43 → 45.
- Manual: registered a learner, requested a reset against a running dev
  server, read the real link out of the console-logged email, confirmed with
  the browser-facing pages (`/forgot-password`, `/reset-password`), and
  watched login flip from the old password to the new one.

## 7. FE

`ForgotPasswordForm` and `ResetPasswordForm` (`apps/web/src/components/auth/`),
routed at `/forgot-password` and `/reset-password`. Both follow `AuthForm`'s
existing shape (Tailwind, not CSS Modules — matching the sibling component
in this same directory rather than the general new-component default) and
Vietnamese, plain-tone copy. `AuthForm` itself gained a `?reset=1` success
banner on the login page, which is where `ResetPasswordForm` redirects after
a confirmed reset. `AuthFailure` gained one new variant,
`reset_token_invalid`; `AuthForm`'s existing `messageFor` switch needed a case
for it purely for exhaustiveness — the code is unreachable from login/register.

## 8. Traceability

- Backlog: `ACC-05`, dependencies `ACC-01`, `MSG-01` (both satisfied).
- Code: `apps/api/src/auth/password-reset-token.ts`, `auth.service.ts`,
  `auth.controller.ts`, `auth.schema.ts`; migration
  `20260925050000_acc_05_password_reset_tokens`;
  `apps/web/src/components/auth/{Forgot,Reset}PasswordForm.tsx`,
  `apps/web/src/app/{forgot-password,reset-password}/page.tsx`.
- Tests: `apps/api/test/auth.e2e-spec.ts`, `apps/api/src/scripts/api-check.ts`,
  `apps/api/src/scripts/access-check.ts`.
