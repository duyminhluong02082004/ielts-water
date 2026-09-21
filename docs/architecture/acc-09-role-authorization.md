# ACC-09 — Role Authorization

**Status:** Backend delivered. The frontend half of the DoD is **deliberately not built** — §5 says why, and what unblocks it
**Date:** 21 September 2026
**Scope:** `@Roles` + `RolesGuard`, and the rules about what a role is and is not
**Where:** `apps/api/src/auth/roles.decorator.ts`, `roles.guard.ts`, `current-user.ts`, `test/roles.e2e-spec.ts`
**Backlog task:** `ACC-09` (P1) — gates `TCH-01`, `ADM-01`
**Builds on:** `ACC-01` (identity and `AuthenticatedUser.role`), `BE-02` (`User.role`), `BE-03` §2.2 (ownership by query scoping)

---

## 1. What a role is, and what it is not

**Roles are authorization. They are not ownership.**

`BE-03` already enforces ownership by scoping every query to the resolved user, and that stays the primary control. A `TEACHER` role does **not** make another learner's saved words readable, because no query is written that would allow it. This guard answers a different and narrower question: *may this caller reach this route at all.*

Keeping the two apart matters, because the tempting shortcut — "a teacher can see everything" — turns a role into a master key over learner data. Nothing here does that, and nothing should without a task that owns the decision.

---

## 2. `@Roles` and `RolesGuard`

```ts
@Roles("TEACHER", "ADMIN")
@UseGuards(AuthenticatedUserGuard)
@Get("readiness")
readiness() { … }
```

`RolesGuard` is registered as an `APP_GUARD`, globally. Per-controller registration would mean a route added later is unguarded until someone remembers — and **metadata without a guard is a comment that looks like a control**, which is the worst shape a security decision can take.

### 2.1 Roles are a list, not a ladder

`ADMIN` is **not** defined as "`TEACHER` plus more". A route that wants both says both. An implied hierarchy is a rule nobody writes down and everybody assumes differently, and the first disagreement about it is discovered in production. Asserted directly: an `ADMIN` is refused from a `TEACHER`-only route.

### 2.2 `403`, not `404`

`BE-03` §2.2 answers `404` for an ownership failure so that one learner cannot discover whether another learner's row exists. That reasoning does not transfer here: a role-gated **route** is not a row, its existence is already in the client bundle, and telling the caller plainly that they lack the role concedes nothing while being far more useful. So `403 INSUFFICIENT_ROLE`.

An unauthenticated caller gets `401 UNAUTHENTICATED` instead — they are told what to fix (sign in) rather than that they are the wrong kind of person when they are nobody yet.

### 2.3 No route grants a role

There is no endpoint anywhere that writes `User.role`. `ACC-01`'s registration schema is strict, so `role` in a request body is a `400 UNKNOWN_FIELD`. Roles are granted out of band until `ADM-01` builds an admin surface that owns the decision.

That is an **absence**, and an absence cannot be demonstrated by calling something — so the spec asserts it structurally, by scanning `apps/api/src` for a `role:` assignment inside a Prisma user write. If someone adds one, that check is what notices.

---

## 3. The ordering bug this found, which is the real content of this task

The first version of `RolesGuard` read the user that `AuthenticatedUserGuard` parks on the request. Every role test failed with `401` instead of `403`, and the reason is worth recording because it is not obvious and it is silent:

> **Nest runs global guards before controller- and route-level guards.**

So the globally registered `RolesGuard` ran *before* `AuthenticatedUserGuard` had resolved anything. It found no user, failed closed, and answered `401`. Shipped, that would have meant **every role-gated route answering `401` to a legitimate `TEACHER`** — and `TCH-01` would have been the task to discover it, with no reason to suspect `ACC-09`.

The fix removes the ordering question rather than working around it: `resolveAuthenticatedUser(request, provider)` in `current-user.ts` resolves once and caches on the request. Whichever guard runs first does the lookup; the other reuses it; no request pays for two.

It has a second, better consequence. Because `RolesGuard` now resolves identity itself instead of trusting another guard to have run, **a route that carries `@Roles` but forgets `AuthenticatedUserGuard` is still gated.** The earlier design would have fallen through to "no user, so there is no role to check" — an anonymous caller through an `ADMIN`-only route. That case is now asserted in all three directions: `ADMIN` allowed, `LEARNER` `403`, anonymous `401`.

---

## 4. What was verified

`test/roles.e2e-spec.ts`, **10 tests**; whole API suite **115 tests, 8 files**.

The routes under test are declared **in the test module and nowhere else**. `ACC-09` ships no teacher or admin endpoint — `TCH-01` and `ADM-01` are its first real consumers — and adding one "so there is something to protect" would put a fake endpoint in the product forever.

Covered: a route with no `@Roles` is unaffected by this guard but still closed by `AuthenticatedUserGuard`; `LEARNER` refused with `403 INSUFFICIENT_ROLE`; the named role admitted; `ADMIN` refused from a `TEACHER`-only route (§2.1); every listed role admitted on a two-role route; anonymous gets `401` not `403`; the missing-`AuthenticatedUserGuard` route gated in all three directions (§3); registration refusing `role`; and the structural scan for a role write (§2.3).

`api:check` still passes at 84 checks and the lint ratchet holds — this task adds no endpoint, so there is nothing new for it to exercise.

---

## 5. The frontend half is deliberately not built

`ACC-09`'s DoD reads: *"a LEARNER cannot reach a TEACHER/ADMIN route or call a role-gated endpoint; nav shows only what the current role can use."*

The second clause **cannot be satisfied yet, and pretending otherwise would be worse than leaving it**:

- There is no `TEACHER` or `ADMIN` route in `apps/web` — no directory under `src/app` for one.
- No navigation destination is role-specific; `destinations.constants.ts` splits on `available` / `comingSoon`, not on role.

So a `RequireRole` wrapper and role-aware nav filtering would be machinery with **no user**, shipped on the guess that `TCH-01` will want exactly that shape. This repository has consistently refused that trade — `WRT-03` shipped without a submit button rather than one that led nowhere. The same reasoning applies.

**What unblocks it:** `TCH-01` or `ADM-01`, whichever lands first, brings the first role-specific route. The frontend half should be built with it, against a real screen, by whoever builds that screen.

### 5.1 One real teacher surface exists today, and it is gated by a query string

`apps/web/src/components/reading-study/ReadingStudyPage.tsx:2934`:

```ts
const isTeacherPreviewEnabled =
  getSearchParamValue(searchParams, "teacher") === "1" ||
  getSearchParamValue(searchParams, "debug") === "readiness";
```

Anyone who appends `?teacher=1` sees `ReadingLessonReadinessPanel`.

**Stated proportionately: this is not a data leak.** The panel shows authoring-readiness metadata about a lesson — which questions lack study data — not any learner's information. It is a surface that is meant for teachers and is currently open to everyone, which is a real if low-severity gap, not an incident.

It is **not fixed here**, because it is in the Reading lane and the standing agreement is that the learner-facing flows are worked from one side. The fix is one expression, once `useAccount()` is in scope:

```ts
const { state } = useAccount();
const isTeacherPreviewEnabled =
  state.status === "signed-in" &&
  (state.account.role === "TEACHER" || state.account.role === "ADMIN") &&
  (getSearchParamValue(searchParams, "teacher") === "1" ||
   getSearchParamValue(searchParams, "debug") === "readiness");
```

Keeping the query parameter as well as the role is deliberate: it stays an explicit opt-in, so a teacher reading a lesson as a learner is not shown authoring chrome they did not ask for.

---

## 6. Handoff

| Task | What it may now assume |
|---|---|
| `TCH-01` | `@Roles("TEACHER")` works on any route. Also owns the frontend half of §5 and the fix in §5.1 |
| `ADM-01` | `@Roles("ADMIN")` works. Owns granting roles (§2.3) — the first endpoint that writes `User.role`, and the structural test that will flag it |
| Reading lane | §5.1 — one expression |
| `BE-05`, `RD-01`, `VOC-04`, `WRT-07` | Nothing changes. Ownership was already enforced by query scoping and roles do not override it (§1) |

---

## 7. Traceability

| Source | Contribution |
|---|---|
| `docs/architecture/acc-01-identity-and-sessions.md` | The identity this guard reads, and the strict registration schema §2.3 relies on |
| `docs/architecture/be-03-api-endpoints.md` §2.2 | The 404-for-ownership rule §2.2 deliberately does not copy |
| `docs/architecture/be-02-core-data-model.md` | `User.role`, default `LEARNER`, granted never self-assigned |
| `apps/web/src/components/reading-study/ReadingStudyPage.tsx` | The surface in §5.1 |
| `docs/product/wrt-04-submit-review-history.md` / `WRT-03` | The precedent for not shipping machinery ahead of its user |
