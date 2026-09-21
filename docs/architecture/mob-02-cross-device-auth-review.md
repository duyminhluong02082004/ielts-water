# MOB-02 — Cross-Device Auth and Contract Compatibility Review

**Status:** Delivered — a review, as the task asked. **One decision would block a native client, and it is fixable later at known cost**
**Date:** 21 September 2026
**Scope:** Do the auth and contract decisions taken so far leave room for a future native client
**Backlog task:** `MOB-02` (P1) — *"a review task, not a build task"*
**Reviews:** `PLAT-02`, `ACC-01`, `BE-03`, `BE-04`, `QA-02`

---

## 1. The finding, up front

**Everything in the wire contract is fine. One thing in the auth transport is not, and it is the session cookie.**

Nothing needs changing now. What this record does is make the cost visible before someone discovers it mid-way through building a client, and name the two ways out so the choice is made deliberately rather than under pressure.

---

## 2. What a native client would find easy

These were decided for other reasons and happen to be exactly right for a second client. Recording them matters as much as the problem — a review that lists only obstacles implies the rest is untested.

| Decision | Why it travels well |
|---|---|
| `PLAT-02` §4.1 — bare object for one resource, `{ items, nextCursor }` for a collection | No envelope to unwrap, no framework-shaped payloads. A `Codable` struct or a Kotlin data class maps straight onto it |
| `PLAT-02` §4.2 — ISO-8601 UTC strings, `SCREAMING_SNAKE` enums, camelCase | Every platform parses these without a custom decoder. Enum values are identical in the browser, on the wire and in the database |
| `PLAT-02` §5 — `{ error: { code, message, details? } }`, with `code` as the contract | A client branches on `code`. `message` is English developer copy that is never shown, so a native client owns its own localisation without fighting the server |
| `PLAT-02` §3.1 — server-assigned UUIDv7, opaque to clients | No client-side id generation to coordinate, and no ordering assumption baked into a native cache |
| `PLAT-02` §3.2 — content references, never keys | A native client can ship its own content bundle and still match `lessonId`/`entryId` |
| `BE-03` §3.2 — cursor pagination, opaque cursor | Nothing for a client to parse or reconstruct; the exact case the decision named was "a list scrolled over minutes on mobile" |
| `BE-03` §6.2 — submit is idempotent on the attempt id | The flaky-connection retry is already safe. This is the single most valuable property for a mobile client, and it was decided before there was one |
| `BE-04` — `clientRef` for draft identity and idempotent attach | A native client computes its own draft key and replays safely. Designed for two devices, which is what "native client" means |
| `ACC-09` — roles are authorization, not ownership | No client-side role logic is load-bearing; the server refuses regardless |

**Nothing in the contract layer needs to change.** A native client could be written against `/api/v1` today and the only thing it would struggle with is getting authenticated.

---

## 3. The obstacle: the session is an httpOnly cookie

`ACC-01` §4 put the session token in an `httpOnly`, `SameSite=Lax` cookie and **never in a response body**. For a browser that is the right answer and this review does not second-guess it: it is what keeps the token away from injected script, and the alternative — a token in `localStorage` — is the mistake that decision exists to avoid.

For a native client it is awkward in three distinct ways, and they are worth separating because only one of them is actually hard:

1. **Cookie storage.** Not hard. `URLSession` on iOS and `OkHttp` with a `CookieJar` on Android both persist cookies; so do most HTTP clients. A client that simply keeps the jar works today.
2. **`SameSite=Lax` and CORS.** Irrelevant to a native client — neither concept applies outside a browser. The `Origin` check in `ACC-01` §5 allows a request with no `Origin` header for exactly this reason, and `QA-05` verified it.
3. **Token lifetime handling.** Awkward. The cookie's 30-day absolute expiry is invisible to the client: there is no expiry field in any response, so a native client learns its session ended by getting a `401` and has no way to refresh proactively.

So a native client **can** authenticate today by keeping a cookie jar. What it cannot do is reason about its own session.

---

## 4. The rule this review exists to write down

> **Do not weaken the cookie to make a native client simpler.**

The tempting shortcut — return the token in the login response body so a native client can store it in the keychain — would also make it available to browser script, because the same endpoint serves both. That trades a real browser protection for a convenience on a platform that does not need it.

If a bearer path is wanted, it is **additive and separate**: a distinct endpoint (or a header on the existing one) that issues a token only to clients that identify as native, with the cookie path untouched. `ACC-01` §3's session model already supports it — the `Session` row is the credential, and how the token reaches the caller is a transport detail. The table, the hashing and the revocation all stay as they are.

**Cost of deferring: low.** No migration, no contract change, no client rewrite — a new endpoint issuing a token against the same `Session` table. That is why this is a review with a recommendation and not a build task.

---

## 5. Three smaller things a native client would want, none blocking

| Want | Today | When it matters |
|---|---|---|
| Know when the session expires | Not exposed. `GET /auth/sessions` returns `expiresAt`, but only for the session list — the client would have to find its own row by `current: true` | A client can use that today. Worth surfacing on `/auth/me` if a native client is ever built |
| Refresh without re-entering a password | No refresh token. The 30-day absolute window plus the hourly sliding touch means an active user never re-authenticates; an inactive one does | Acceptable. A refresh token is a second credential to store and revoke, and this product has no reason for one yet |
| An API version it can pin | `/api/v1` in the path, and `PLAT-02` §6 promises v1 for ≥6 months past v2 with a `Deprecation` header | Already handled, and better than most |

---

## 6. `QA-02`'s rate limiter, checked against this

The limiter added today keys on **address**, not session — which is right here too. A native client behind carrier NAT shares an address with many others, so an address-keyed limiter is the one that could plausibly hit a real user.

At the shipped ceilings this is not a concern: `default` is 1000/min and `auth` 200/min, which a shared mobile gateway would reach only with thousands of simultaneous users of this specific app. Worth naming so that whoever tightens those numbers later knows a mobile client is the constituency most likely to be hurt by it.

---

## 7. Verdict

| Layer | Blocks a native client? |
|---|---|
| Wire format, errors, pagination, ids, content refs | **No** — §2 |
| Idempotency and draft reconciliation | **No** — better than required |
| Authorization model | **No** |
| Rate limiting | **No**, at current ceilings — §6 |
| **Auth transport** | **Not blocked, but awkward.** Cookie-jar works; session lifetime is invisible. §4 is the rule, and the fix is additive |

**Recommendation: change nothing now.** Revisit when `MOB-01` or an actual client is scheduled, and when it is, follow §4 rather than reaching for the shortcut.

---

## 8. Traceability

| Source | Contribution |
|---|---|
| `docs/architecture/plat-02-cross-client-api-contract.md` §3–§6 | Everything in §2 |
| `docs/architecture/acc-01-identity-and-sessions.md` §3, §4, §5, §10 | The cookie decision, the `Origin` rule, and the handoff line this record expands |
| `docs/architecture/be-03-api-endpoints.md` §3.2, §6.2 | Cursor paging and idempotent submit |
| `docs/architecture/be-04-draft-reconciliation.md` | `clientRef`, designed for two devices |
| `docs/architecture/qa-02-backend-security-basics.md` §3.2 | The address-keyed limiter §6 checks |
| `docs/architecture/qa-05-data-ownership-verification.md` | The `Origin`-absent case §3 relies on |
