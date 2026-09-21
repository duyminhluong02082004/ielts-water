# ACC-01 — Identity, Credentials and Sessions

**Status:** Delivered
**Date:** 21 September 2026
**Scope:** Register, log in, log out, session handling, and the role field `BE-02` reserved. The auth transport `PLAT-02` deferred to this task
**Where:** `apps/api/src/auth/**`, migration `20260921043907_acc_01_credentials_and_sessions`, `apps/web/src/components/auth/**`, `apps/web/src/lib/api/authClient.ts`
**Backlog task:** `ACC-01` (**P0**) — unblocks `ACC-02` … `ACC-09`, `RD-01`, `VOC-04`, `WRT-07`, `MSG-01`, `MOB-02`, `QA-02`, `DOC-06`
**Implements:** `PLAT-02` §5 (auth transport, left open there), `BE-02`'s `User.role`, `BE-03`'s `AuthenticatedUserProvider` seam

---

## 1. What this closes

`BE-03` built every core endpoint against a seam rather than against auth: an `AuthenticatedUserProvider` interface, a guard that answers `401` whenever a request cannot be attributed, and a placeholder that trusted an `x-dev-user-id` header and threw at bootstrap under `NODE_ENV=production`.

ACC-01 fills that in. **The whole of the change to existing code is one binding**, exactly as `BE-03` §7 promised:

```diff
- { provide: AUTHENTICATED_USER_PROVIDER, useClass: DevHeaderUserProvider }
+ { provide: AUTHENTICATED_USER_PROVIDER, useClass: SessionUserProvider }
```

No controller, no service and no test in `apps/api` changed shape. The 57 tests that existed before this task still pass untouched, which is the seam being worth what it cost.

`DevHeaderUserProvider` is **deleted**, not left disabled behind a flag. A provider that trusts a header is one wiring mistake away from being a total authorization bypass, and nothing in the repository needs it any more.

---

## 2. Password hashing — scrypt, from `node:crypto`

`apps/api/src/auth/password.ts`. Stored as `scrypt$N$r$p$salt$hash`, N = 65536, r = 8, p = 1.

**Why not argon2 or bcrypt.** Both are native modules. This repository has already lost four consecutive CI runs to a lockfile that resolved differently on Windows and Linux because of optional native packages, and the fix was to regenerate it inside a Linux container — the story is written into the Install step of `.github/workflows/ci.yml`. Putting a native dependency on the one code path that must never fail to build is buying that problem back on purpose.

Argon2id is the stronger primitive and this record does not pretend otherwise. What makes scrypt the right choice *here* is that it is memory-hard, OWASP lists it as acceptable, it ships with the runtime, and the parameters below put it far from being the weakest thing in this system. **What would change the decision:** a hosting target where 64 MiB per login is too much, or a security review that wants argon2id specifically. At that point `needsRehash` already exists to migrate every stored password on next login, which is the reason the parameters travel inside the hash instead of living in a constant.

Two details that are easy to get wrong and were not:

- **`maxmem` must be raised.** N = 65536 with r = 8 needs 128·N·r = 64 MiB, and Node's default cap is 32 MiB, so scrypt throws. The tempting fix is to lower N — which silently halves the work an attacker has to do — so the cap is raised explicitly instead.
- **Unicode is normalised (NFKC) before hashing.** `é` typed as one codepoint and as `e` + combining acute are different bytes and would be different passwords. In a Vietnamese-facing product that arrives from real keyboards, and being locked out by which one you used is not an acceptable failure.

`verifyPassword` returns `false` for every malformed stored value rather than throwing: a corrupted row must fail closed as "wrong password", never as a `500` that tells an attacker their guess was special.

---

## 3. Sessions — an opaque token, server-side and revocable

`apps/api/src/auth/session.ts` and the `Session` table.

**Why not a JWT.** A JWT's one advantage is that it verifies without touching the database; its cost is that it cannot be revoked with one. This product needs revocation: `ACC-08` deletes accounts, `ACC-06` will list and end sessions, and "log out" must actually end a session rather than ask the browser to forget it. One indexed lookup per request is a good price for that at any scale this project will see — and an opaque token has no algorithm to confuse, no claims to mis-parse and nothing to forge.

**Only a hash is stored.** The row holds `SHA-256(token)`. A leak of the `Session` table yields no usable cookies, for the same reason the `User` table holds no passwords. SHA-256 rather than a KDF is correct here, not a shortcut: the token is 32 bytes of CSPRNG output, so there is no low-entropy guess to slow down, and the lookup has to be fast.

**Absolute expiry plus a sliding touch.** 30 days absolute — a stolen cookie cannot be renewed forever — with `lastUsedAt` updated at most hourly, because touching it per request would turn every page view into a database write.

Expired sessions are deleted when encountered rather than merely ignored, so the table does not accumulate dead rows waiting for a cleanup job that does not exist.

---

## 4. The cookie, and the one thing that can silently break in production

`httpOnly`, `SameSite=Lax`, `Secure` outside development, `Path=/`.

`httpOnly` is the point of the whole design: **the token is never in a response body and never in `localStorage`**, so no injected script can read it. The browser client therefore has no credential handling at all — `credentials: "include"` and the browser does the rest. `api:check` asserts the token does not appear in the register response.

### 4.1 `SameSite=Lax` imposes a deployment constraint — `DEP-01` must honour it

"Same site" means the **registrable domain**, not the origin. So:

| | Same site? | Cookie sent? |
|---|---|---|
| `localhost:3000` → `localhost:3001` | yes | yes — local development works |
| `app.example.com` → `api.example.com` | yes | yes |
| `ielts-water.app` → `ielts-water-api.net` | **no** | **no — silently signed out, everywhere** |

**`DEP-01` must put `apps/web` and `apps/api` on one registrable domain.** If it cannot, this becomes `SameSite=None` plus real CSRF tokens, and §5's second layer stops being defence in depth and becomes the only defence. This is recorded loudly because the failure mode is not an error — it is every authenticated request quietly looking signed-out, with nothing in any log saying why.

---

## 5. CSRF — two layers, and why the second one is not a token

**Layer one is `SameSite=Lax`**, which stops a browser attaching the cookie to a cross-site `POST` at all. That is the primary defence.

**Layer two is `CsrfOriginGuard`**, an `APP_GUARD` over every route: on `POST`/`PUT`/`PATCH`/`DELETE`, if an `Origin` header is present it must be the allowlisted one, or the request is `403 ORIGIN_NOT_ALLOWED`.

It is registered globally rather than per controller so that a route added later is covered without anyone remembering to add it.

**Absent `Origin` is allowed, and that is not a hole.** Browsers attach `Origin` to every cross-origin request and to same-origin `POST`/`PUT`/`PATCH`/`DELETE`, so the attack this defends against — a page on another site causing a browser to make an authenticated request — always carries one, and an attacker cannot strip it. A request with no `Origin` is a non-browser client (`curl`, `api:check`, a future mobile app), and those carry no ambient cookie for anyone to ride.

**Why not CSRF tokens.** They need a token endpoint, client storage and a rotation story, all to defend something `SameSite` plus an origin check already covers. If §4.1's constraint ever fails, that trade changes — and the record says so rather than leaving a future reader to work out that the two decisions are linked.

---

## 6. Login does not enumerate accounts. Registration does, and that is a recorded trade

**Login.** Unknown email, wrong password, and an account with no password set all answer the same `401 INVALID_CREDENTIALS`. The timing is levelled too: an unknown email still verifies against a dummy hash generated at startup, so the "no such account" path costs the same ~100 ms as the real one. Careful wording is not enough on its own — a response that returns in 2 ms versus 100 ms is a usable oracle regardless of what it says.

**Registration.** A duplicate email answers `409 EMAIL_ALREADY_REGISTERED`, which does reveal that the address has an account here. That is a real trade and not an oversight. The alternative — always answering "check your inbox" — requires email delivery, which is `ACC-07`/`MSG-01`. Until that exists, a registration that silently appeared to succeed and then would not log in is both a worse product and a worse security story, because the learner cannot tell what happened. **Revisit when `ACC-07` lands.**

**Throttling.** Eight failed attempts locks an account for 15 minutes, counted per account on the `User` row. Deliberately not a general rate limiter — `PLAT-02` left that open and it belongs with a deployment story, not here. A locked account *does* answer differently from a wrong password, on purpose: it only happens after eight failures against an account the caller already knows exists, and telling a real learner why they cannot get in is worth more than the little it concedes.

---

## 7. The browser side

**Three states, not two.** `AccountProvider` exposes `loading` / `signed-out` / `signed-in`, and the header renders **nothing** while loading. Collapsing `loading` into `signed-out` is the obvious simplification and it produces a visible bug: a sign-in prompt flashing at an already-signed-in learner on every page load.

**No mirror in `localStorage`.** The session lives in a cookie the server can revoke; a copy of "who I am" in storage the server cannot reach would go stale the moment a session ended elsewhere, and would show a learner as signed in when they are not.

**The header placeholder is gone.** It rendered `Đăng nhập / Đăng ký / Sắp ra mắt` as muted spans with no `href` and no handler — the right call when it was written, since it reserved the space without pretending to work. Sign-in and sign-out are real now, so the dimming came off with it: leaving content dimmed after it works tells the learner something untrue. The notification bell keeps its muted treatment, because `NOTIF-01` has not happened.

The account controls are repeated inside the mobile sheet, because the desktop account area is `display: none` at that width — without it, signing in would be unreachable on a phone, which is most of this product's learners.

**Learner-facing copy is Vietnamese and chosen on the client** from an error `kind`. The API's `message` is English developer copy and is never displayed, per `PLAT-02` §5. The sign-in error says *"Email hoặc mật khẩu không đúng"* without narrowing it down — a message that did would hand back the enumeration signal §6 was careful not to give.

---

## 8. What was verified

**In CI, no database** — `test/auth.e2e-spec.ts`, 22 tests. Whole API suite after merging `BE-03` pass 2: **105 tests, 7 files** — 83 of them pre-existing and unchanged, which is the seam holding across two tasks rather than one. The cookie is asserted directly — `HttpOnly`, `SameSite=Lax`, `Path=/`, cleared on logout, and **the token absent from the response body**. Plus: an unknown field rejected (specifically `role`, so registration can never grant one), the password floor enforced on register but *not* on login, and the origin guard refusing a foreign origin, allowing the configured one, allowing no origin, and leaving `GET` alone.

The password functions are **not stubbed**. They are pure, they are where a mistake is silent and permanent, and they are cheap to run: round trip, wrong password, distinct salts, parameters carried, nothing recoverable, unicode normalisation, and failing closed on five kinds of corrupted stored value.

**Against real PostgreSQL over real HTTP** — `npm run api:check`, **84 checks** once `BE-03` pass 2's attempt checks are included. Since this task the two learners are created by *registering through the API and carrying the session cookie*, not by inserting rows and naming a user in a header. That makes this the one place register → cookie → session lookup → ownership scoping runs end to end, and it means the pre-existing isolation checks now prove something about real sessions. Every attempt check inherited from pass 2 now runs against a real session too, without being rewritten: `as` changed meaning from "a user id in a header" to "a session cookie", and because it changed consistently the ownership and isolation checks simply became stronger. Newly covered: the session row holds a 64-character hash that is not the token; the stored password starts `scrypt$` and does not contain the plaintext; duplicate registration is case-insensitive; wrong password and unknown email answer identically and neither sets a cookie; a forged cookie creates nothing; logout deletes the row server-side and is idempotent; and a foreign-origin write is refused **and wrote nothing**.

**By hand over HTTP**, with both apps built and running: `Access-Control-Allow-Credentials: true`, the cookie exactly as specified, `/auth/me` returning the account, a UUIDv7 id, and a cross-origin `POST` answered `403`. `/login` and `/register` serve; fixtures removed afterwards and the database confirmed empty.

**Not verified:** a real browser session across a restart, and the mobile sheet on an actual phone. Both are worth a manual pass.

---

## 9. What ACC-01 deliberately does not do

| Not here | Task | Why |
|---|---|---|
| Email verification | `ACC-04` | The column exists and is truthfully `false`; nothing is gated on it |
| Password reset | `ACC-04` | Needs email delivery (`MSG-01`) |
| Session list / "sign out everywhere" UI | `ACC-07` | `POST /auth/logout-all` exists because it was two lines; the screen does not |
| Role gates on endpoints | `ACC-09` | `role` is on the identity and in `AuthenticatedUser`; no route branches on it yet |
| Profile editing, avatars | `ACC-02` | |
| Account deletion | `ACC-08` | The cascade `BE-02` §2.8 set up is what it will use |
| OAuth, 2FA | not scheduled | |
| A general rate limiter | open (`PLAT-02`) | §6 throttles login only |

---

## 10. Handoff

| Task | What it may now assume |
|---|---|
| `RD-01`, `VOC-04`, `WRT-07` | A real learner identity behind every core endpoint. Browser calls need `credentials: "include"` — `authClient.ts` is the worked example |
| `ACC-09` | `AuthenticatedUser` carries `role`; add checks on top, ownership is already enforced by query scoping |
| `ACC-07` | `Session` carries `createdAt`, `lastUsedAt` and `userAgent`; `logoutEverywhere` exists |
| `MOB-02` | Cookies are awkward for a native client. Either the client holds a cookie jar, or this grows a bearer-token path — **do not** weaken the cookie to make a mobile client simpler |
| `DEP-01` | §4.1 — one registrable domain for web and API, and `WEB_APP_ORIGIN` set to the real origin. `NODE_ENV=production` also turns on `Secure` |
| `QA-02` | Sign-in, sign-out and the locked-account path are the flows to cover |

---

## 11. Traceability

| Source | Contribution |
|---|---|
| `docs/architecture/plat-02-cross-client-api-contract.md` §5 | Auth transport deferred to this task; the error envelope and the rule that `message` is never learner-facing |
| `docs/architecture/be-03-api-endpoints.md` §2, §7 | The seam, the 401 rule, the "one binding" promise this task kept |
| `docs/architecture/be-02-core-data-model.md` §2.7, §2.8 | `User.role`, UUIDv7 in the application layer, the cascade `ACC-08` will use |
| `.github/workflows/ci.yml` (Install step) | The native-dependency lockfile history behind §2's choice |
| `apps/web/src/lib/reading-exam/quickTranslateClient.ts` (`RD-22B`) | The fetch/error-shape pattern `authClient.ts` follows |
| `apps/web/src/components/layout/AppHeader.tsx` | The placeholder account area this task replaced |
