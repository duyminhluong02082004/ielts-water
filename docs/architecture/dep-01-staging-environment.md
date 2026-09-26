# DEP-01 — Staging Environment

## 1. Status: hosting decided, two code-side prerequisites done, project setup still pending

Hosting: **Railway**, decided by @duyminhluong02082004 (25/09/2026) — one
project, three services: `app.<domain>` (Next.js web), `api.<domain>`
(NestJS API), and a Postgres instance, all in the same Railway project.
Domain and billing are explicitly **not done yet** — deferred to whoever
sets up the Railway project itself.

This record covers only the two things that were code, not account setup,
and could be prepared without a live Railway project to test against:
**`trust proxy`** and a **migration-on-deploy script**. Both were named
directly by the hosting decision itself as needed "before staging."

## 2. `trust proxy`

`QA-02` §3.3 named this exact setting as the thing to flip once a known
reverse proxy exists, rather than reading `X-Forwarded-For` by hand — which
that record explicitly refused to do, because a caller who could set that
header directly could reset their own rate-limit bucket. Railway's edge is
now that known proxy.

`apps/api/src/main.ts` sets `app.set("trust proxy", 1)` — trusting exactly
the nearest hop — but **only under `NODE_ENV=production`**. Left off
elsewhere on purpose: with it always on, a local caller (or CI) could hand
itself any address it likes via its own `X-Forwarded-For` header, which is
precisely the bypass `QA-02` was written to prevent. `RateLimitGuard`
already reads `request.ip` (`rate-limit.guard.ts`'s `clientAddress`), which
is Express's own proxy-aware getter — no other code needed to change for
this to take effect.

## 3. `migrate:deploy` / `start:prod`

New scripts in `apps/api/package.json`:

```
"migrate:deploy": "prisma migrate deploy",
"start:prod": "npm run migrate:deploy && npm run start"
```

`prisma migrate deploy` applies pending migrations non-interactively — the
production-safe counterpart to `migrate dev`, which needs a TTY this
environment (and a container) does not have. Whoever configures the Railway
service should point its **start command** at `npm run start:prod`, not
plain `start` — the schema in a fresh deploy has no other route to staying
current with `apps/api/prisma/migrations/`.

## 4. Still needed before staging actually exists

- The Railway project itself: account, billing, the three services wired
  together, `DATABASE_URL`/`WEB_APP_ORIGIN`/`NODE_ENV=production` set as
  Railway env vars. Owned by whoever does the domain/billing step.
- **Root Directory / install step**, for whoever sets up the two app
  services: this is an npm-workspaces monorepo with **one lockfile at the
  repo root** (`.github/workflows/ci.yml`'s own install step runs `npm ci`
  from the root, never from `apps/api` or `apps/web`, for exactly this
  reason). A Railway service whose Root Directory is set to `apps/api` (or
  `apps/web`) and which installs from there will not see that lockfile and
  will resolve dependencies fresh against that workspace's own
  `package.json` ranges instead of the exact versions CI tests against —
  not necessarily broken, but a real version-drift risk worth knowing about
  before debugging a staging-only failure that does not reproduce locally.
- `app.<domain>` and `api.<domain>` being **the same registrable domain**
  is a hard requirement, not a nice-to-have: `session.ts`'s cookie is
  `sameSite: "lax"`, and `ACC-01` §5 already recorded that a genuinely
  cross-site pair of subdomains would simply stop sending the cookie. Two
  subdomains of one domain (the plan above) satisfy this; two different
  registered domains would not.

## 5. Traceability

- Backlog: `DEP-01`.
- Code: `apps/api/src/main.ts`, `apps/api/package.json`.
- Related: `docs/architecture/qa-02-backend-security-basics.md` §3.3 and §6
  (this closes that row), `docs/architecture/acc-01-identity-and-sessions.md`
  §5 (the same-registrable-domain constraint this depends on).
