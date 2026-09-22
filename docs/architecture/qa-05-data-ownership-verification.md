# QA-05 — Data Ownership and Access-Control Verification

**Status:** Delivered — one finding, in the Reading lane, not fixed here
**Date:** 21 September 2026
**Scope:** Every route in `apps/api`: is it deliberately public or actually closed, and can one learner reach another's rows through any of them
**Where:** `apps/api/src/scripts/access-check.ts` — `npm run access:check`
**Backlog task:** `QA-05` (P1)
**Verifies:** `BE-03` §2 (the seam), `ACC-01`, `ACC-09`, and every endpoint since

---

## 1. Why this is a script and not a checklist

The failure this guards against is **a route somebody adds later and forgets to guard.** A written checklist cannot notice a route it does not know about; neither can a spot check.

So `access:check` enumerates every route explicitly, in two lists — guarded and public — and asserts the public list is **exactly** what is expected. A new unguarded route fails the script rather than going unnoticed, and adding one deliberately means writing down why, in the list, where the next reader will see it.

This is the same "pin the audit" mechanism `CNT-01` used for content provenance, applied to access control.

---

## 2. What was verified — 43 checks, all passing

**1. Every guarded route refuses an anonymous caller.** All 19 of them: the eight `/auth` routes that need a session, the six vocabulary routes, the five attempt routes. Each answered `401` with no cookie.

**2. The public surface is exactly six routes**, each with a stated reason:

| Route | Why it may be public |
|---|---|
| `GET /health` | Liveness. Returns nothing about anyone |
| `POST /auth/register` | Creates the identity; cannot require one |
| `POST /auth/login` | Same |
| `POST /auth/logout` | Logging out with no session is the state being asked for (`ACC-01`) |
| `POST /auth/reactivate` | A deactivated learner has no session — that is the point (`ACC-08`) |
| `POST /quick-translate` | **Flagged — see §4** |

**3. One learner cannot reach another's rows.** Learner B was pointed at learner A's saved word and A's attempt across all seven mutating and reading routes — `GET`, `PATCH`, `DELETE`, `POST …/reviews`, `GET`, `PATCH`, `POST …/submit`. Every one answered **`404`, never `403`**: a `403` would confirm the row exists and belongs to someone else, which is information B has no right to (`BE-03` §2.2). Afterwards A's word was still there, A's attempt was still `IN_PROGRESS`, and both of B's own lists were empty.

**4. No route lets a caller name a different learner.** A stray `userId` in a query string or a request body is a `400`, not a silently-honoured parameter — the strict schemas make an attempt visible rather than merely ineffective. Learner B gained nothing from any of it, confirmed in the database.

---

## 3. What made this pass, structurally

Nothing was fixed to make these checks pass, and that is the point worth recording. Ownership holds because of two decisions made earlier and kept:

- **`BE-03` §2.2** — ownership is enforced by *scoping the query*, not by a check after the fact. There is no code path that loads a row and then asks whether the caller may have it, so there is no code path that can forget to ask.
- **`ACC-09` §1** — roles are authorization, not ownership. A `TEACHER` role does not widen any of these queries, because none of them branch on role at all.

A design where a service loaded by id and then compared `row.userId` would pass these same checks today and fail them the first time somebody wrote a new method without the comparison. This one cannot.

---

## 4. The finding: `POST /quick-translate` is open, and it costs money

`apps/api/src/quick-translate/quick-translate.controller.ts` has **no guard and no rate limit**, and it proxies **DeepL** — a paid third-party API.

**Why this is real rather than theoretical.** CORS restricts browsers, not `curl`. Once `DEP-02` puts this on a public host, anyone who finds the path can spend the project's translation quota in a loop, from anywhere, with no account. There is no per-caller limit to hit first, because there is no caller identity at all.

**Why it is not a defect in `RD-22A`.** It shipped before accounts existed. Anonymous was the only option at the time, and the record says so. What changed is `ACC-01`.

**Why it was not fixed here directly.** The one-line fix — `@UseGuards(AuthenticatedUserGuard)` on the controller — is not purely a security change. It alters the product: today a signed-out visitor reading a lesson can use Quick Translate, and requiring a session would take that away. That is a genuine product call about how much of the demo works before sign-up, and Reading is the other lane's — so the code was left untouched rather than edited from this lane.

**Decided, 22 September 2026: option 2 — stay anonymous, close the cost hole with a rate limit instead of a login wall.**

`QA-02`'s `expensive` tier (60 requests/minute per address, already shipped and covering this exact route via `tierForPath`) is the mitigation. It requires no change to Reading's code, it keeps the anonymous demo intact, and it caps the exposure from "unbounded" to "a bounded drip per address" — which is the actual problem `QA-05` found. It is not the same as *requiring* a session, and that is deliberate: the product question ("should Quick Translate need an account") stays open and stays the Reading lane's to answer whenever it comes up on its own terms, rather than being settled as a side effect of a security fix.

This is revisited, not final, at two points:

- **`DEP-01`/`DEP-02`.** A per-process limiter degrades on multiple instances (`QA-02` §3.4). If Quick Translate's cost becomes a real line item, a shared limiter or a stricter per-route ceiling is the next step — still without requiring a session.
- **If the Reading lane decides, on its own product reasoning, that Quick Translate should be a signed-in feature.** That remains option 1 or 3, unchanged, and is entirely theirs to pick up.

`access:check`'s public list keeps the route's entry as `expensive` rather than removing the flag, so a future reader sees the rate limit is the reason it is safe to leave public — not an oversight.

---

## 5. What this does not cover

| Not verified here | Where |
|---|---|
| Teacher/admin routes reaching "records legitimately routed to them" | There are none yet. `TCH-01`/`ADM-01` bring the first, and `ACC-09`'s guard is what they will use |
| Rate limiting, request size limits, brute-force beyond login | `QA-02` |
| The browser side — a signed-out visitor reaching a page they should not | No such page exists yet; `ACC-09` §5 explains why the frontend half is unbuilt |
| Anything in `apps/web` | This is a server-side audit. The server is the boundary that matters: a client-side check protects nobody |

---

## 6. Traceability

| Source | Contribution |
|---|---|
| `docs/architecture/be-03-api-endpoints.md` §2, §2.2 | The seam, and the 404-not-403 rule §2 verifies |
| `docs/architecture/acc-01-identity-and-sessions.md` | The sessions every guarded route now requires |
| `docs/architecture/acc-09-role-authorization.md` §1 | Roles do not widen ownership — §3 |
| `apps/api/src/quick-translate/**` (`RD-22A`) | The finding in §4 |
| `docs/product/cnt-01-content-authoring-and-provenance.md` §6 | The pinned-audit mechanism reused here |
