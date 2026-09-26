# QA-02 — Backend Security Basics

**Status:** Delivered — two of three already held; the third was a real gap and is now closed
**Date:** 21 September 2026
**Scope:** Server-side input validation on every endpoint, secrets kept out of the repository, and rate limiting
**Where:** `apps/api/src/common/rate-limit/**`, `test/rate-limit.e2e-spec.ts`
**Backlog task:** `QA-02` (P1)
**Neighbour:** `QA-05` audits access control; this audits the layer under it

---

## 1. What was audited, and what was actually found

| Requirement | Result |
|---|---|
| Server-side validation on every endpoint | **Already held.** Every controller that accepts a body validates it — `attempts`, `auth` and `vocabulary` through `ZodBodyPipe`, `quick-translate` through its own `safeParse`. No endpoint takes an unvalidated body |
| Secrets via environment config, never committed | **Already held.** `.gitignore` covers `.env` and `.env.*` with `!.env.example`; zero `.env` files are tracked |
| Basic rate limiting | **Gap.** Nothing existed beyond `ACC-01`'s per-account login throttle |

Two of three needed no work. Recording that is the point of an audit — a task that only reports what it changed leaves the reader unable to tell "checked and fine" from "not checked".

---

## 2. The gap: nothing limited anything

`ACC-01` §6 locks an *account* after eight failed sign-ins. That is real, and it is narrow: it cannot see an attacker spreading one attempt each across ten thousand accounts, and it does not apply to any other route at all.

`QA-05` §4 found the sharpest edge of this — `POST /quick-translate` proxies **DeepL**, a paid API, with no session and no limit. Anyone who found the path after deployment could spend the project's quota in a loop.

---

## 3. What was built, and what it honestly is

A fixed-window limiter, in memory, **with no new dependency**.

**Why not `@nestjs/throttler`.** Same reasoning `ACC-01` §2 used for scrypt over argon2: this repository has already lost four CI runs to a lockfile that resolved differently on Windows and Linux, and every dependency is another chance of that. This is sixty lines and it is the whole feature.

### 3.1 Three tiers

| Tier | Limit | Why that ceiling |
|---|---|---|
| `default` | 1000 / min | A learner clicking fast might do a few per second. A thousand a minute is a script |
| `auth` | 200 / min | The address-level backstop for attempts spread across many accounts, which per-account throttling cannot see |
| `expensive` | 60 / min | `/quick-translate` costs money per call. Until `QA-05` §4 is decided, this ceiling is the only thing between that endpoint and the translation bill |

Deliberately high enough that no real learner and no check run meets them, and low enough that an automated abuser is cut off within seconds. **A limit tight enough to inconvenience a person is a limit somebody disables.**

### 3.2 Keyed on address, not session

Rate limiting has to work for callers with no identity — an anonymous flood is the case it exists for. Keying on a session would also let an attacker reset their own bucket by signing out.

### 3.3 `X-Forwarded-For` is deliberately not read

Behind a proxy it is the real address; without one it is whatever the caller typed. Trusting it would let anyone reset their bucket by sending a different value — **turning the limiter off for exactly the people it exists to stop.** When `DEP-01` puts a known proxy in front, Express's `trust proxy` setting is the supported way to make `req.ip` correct, and that is one setting rather than a header read here.

### 3.4 What this is not

**Not distributed.** Counters live in this process: they reset on restart, and each instance counts separately. On the single instance `DEP-01` is scoping, that is the real behaviour and worth having. With two instances it becomes approximately half as strict — a degradation, not a failure. `DEP-02` is where a shared store or a limiter at the reverse proxy belongs.

**Fixed window, not sliding.** A caller can spend two windows' worth across a boundary. For these ceilings that is not worth a timestamp list per key.

**Memory is bounded.** Without a bound, a flood from many addresses grows the map one entry per address and never shrinks — the limiter becomes the denial of service it was added to prevent. Expired entries are dropped first, then the oldest windows.

---

## 4. One thing that broke, and why it is worth recording

The first version gave the guard a constructor parameter with a default, so a test could pass small numbers:

```ts
constructor(private readonly rules = RATE_LIMIT_RULES) {}
```

Nest's DI does not see a default — it sees a dependency it must resolve, and **every test file failed at bootstrap** with *"Nest can't resolve dependencies of the RateLimitGuard"*. Nine suites went red at once, which made it look like the limiter was rejecting requests rather than failing to construct.

Removed. The limiter's own unit test exercises the mechanism directly, which is where that testing belongs anyway: proving the shipped ceiling over HTTP would mean firing a thousand requests to reach it, and a test that lowered the ceiling would be testing a different configuration.

---

## 5. What was verified

**8 new tests**; suite **150 across 9 files**. Counting up to the limit and refusing the next; the window resetting; keys counted separately so one caller cannot exhaust another; `Retry-After` shrinking as the window runs down and **never reaching zero while refusing** — a `Retry-After: 0` invites an instant retry; the memory bound surviving 500 addresses against a 100-key cap and still counting correctly afterwards; and the tier mapping, including an assertion that `expensive < auth < default`, so reordering the numbers fails the test rather than the bill.

**Everything else still passes under the limiter**: `api:check` 148, `access:check` 43, `db:model-check` 16, lint at baseline. That is the check that mattered most — a limiter that breaks the project's own verification is one that gets turned off.

---

## 6. Still open

| Not here | Where |
|---|---|
| A distributed limiter | `DEP-02`, §3.4 |
| `trust proxy` configuration | **Done, 26 Sep 2026** — `DEP-01` §2, `apps/api/src/main.ts`. Production-only, trusting exactly one hop for Railway's edge |
| Whether `/quick-translate` should require a session at all | **Decided in `QA-05` §4 (22 Sep 2026): no, not for now.** This ceiling is the mitigation instead. The Reading lane may still choose to require a session later, on its own product reasoning — that question was never closed, only deferred |
| Request body size limits | Express defaults apply; not audited here |
| Security headers (HSTS, CSP) | `DEP-02` — they belong with TLS termination |

---

## 7. Traceability

| Source | Contribution |
|---|---|
| `docs/architecture/acc-01-identity-and-sessions.md` §2, §6 | The dependency reasoning §3 reuses, and the per-account throttle §2 explains the limits of |
| `docs/architecture/qa-05-data-ownership-verification.md` §4 | The `/quick-translate` finding that set the `expensive` ceiling |
| `docs/architecture/plat-02-cross-client-api-contract.md` | Left rate limiting open; this is the minimum that closes it |
| `.github/workflows/ci.yml` | The lockfile history behind "no new dependency" |
