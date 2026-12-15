# apps/api

The IELTS Water backend: a NestJS modular monolith over PostgreSQL (Prisma), serving versioned REST under `/api/v1` to the web and mobile apps, plus a Socket.IO channel for Arena.

Each folder in `src/` is one module: `auth` (accounts, sessions, email codes, roles), `reading`, `listening`, `writing`, `speaking`, `vocabulary`, `attempts`, `placement`, `study-plan` (weekly plan, band progress, AI Coach), `progress`, `notifications`, `arena`, `community` (posts, reports, moderation), `tutors`, `tutor` (AI Tutor chat), `bookings`, `payments` (payOS), `premium` (plan and AI daily caps), `admin`, `ai` (Gemini), `quick-translate` (DeepL), `storage` (S3/MinIO), `content-visibility`, `messaging` (email). The schema is `prisma/schema.prisma`; migrations are in `prisma/migrations/`.

For a full local setup with demo accounts, follow [`docs/demo/README.md`](../../docs/demo/README.md). This file covers the development environment.

## Prerequisites

- **Node 24** (the version CI pins)
- **npm**
- **Docker Desktop** (or another Docker Compose-compatible engine) — only needed for the local PostgreSQL container, not for running the API itself

Nothing here needs a global NestJS or Prisma install. Both run through this workspace's own `node_modules` via `npx`/npm scripts.

## Install

From the **repository root** (this app is part of the npm workspace, not installed on its own):

```bash
npm ci
```

## Environment

[`.env.example`](.env.example) is the committed template — no secrets, local-development values only. Create your real, git-ignored `.env` from it:

```bash
cd apps/api
cp .env.example .env
```

`NODE_ENV`, `PORT` and `DATABASE_URL` are validated at startup (Zod, in [`src/config/env.schema.ts`](src/config/env.schema.ts) via `@nestjs/config`) — a missing or malformed value fails the app immediately with a clear error rather than falling back to something misleading. Never commit `.env`.

Every external service is optional and documented in `.env.example`: storage (`STORAGE_DRIVER`, `S3_*`), AI (`AI_PROVIDER`, `GEMINI_API_KEY`), pronunciation and examiner voice (`PRONUNCIATION_PROVIDER`, `AZURE_SPEECH_*`), Quick Translate (`DEEPL_API_KEY`), email (`SMTP_*`), payments (`PAYMENT_PROVIDER`, `PAYOS_*`). Left empty, the feature reports that it is not available; the rest of the API runs normally.

## Local PostgreSQL

A local, disposable Postgres 16 for development only — not production infrastructure. Start it from `apps/api`:

```bash
cd apps/api
docker compose up -d
```

This maps `127.0.0.1:55432` on the host to the container's `5432` (chosen deliberately to avoid colliding with any native PostgreSQL already using 5432/5433 on your machine), with database `ielts_water`, user `ielts_water`, and a local-development-only credential in `.env.example`. Data persists in a named Docker volume across restarts.

Stop it when you're done (keeps the volume, so your data survives):

```bash
docker compose stop
```

## Prisma

```bash
npx prisma validate   # checks prisma/schema.prisma is well-formed
npx prisma generate   # regenerates the client into src/generated/prisma (git-ignored)
```

The first models (identity, attempts, vocabulary) and the reasoning behind them are recorded in [`docs/architecture/be-02-core-data-model.md`](../../docs/architecture/be-02-core-data-model.md). Later tasks added the models for every other module; their decision records are in [`docs/architecture/`](../../docs/architecture/).

```bash
npx prisma migrate dev            # apply pending migrations to the local Postgres, creating a new one if the schema changed
npx prisma migrate dev --name x   # same, naming the new migration
npx prisma migrate status         # what is applied, what is pending
```

Migrations live in `prisma/migrations/` and are committed. `migrate dev` needs a reachable `DATABASE_URL` — the Compose Postgres above. CI never runs migrations; it only needs `prisma generate`, which reads the schema file and touches no database.

## Scripts

From `apps/api`:

| Script | What it does |
|---|---|
| `npm run start:dev` | Dev server, watch mode (`nest start --watch`) |
| `npm run build` | Production build (`nest build` → `dist/`) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint over `src/` |
| `npm run test:e2e` | The e2e suite (Vitest) |
| `npm run prisma:generate` | Same as `npx prisma generate` above |
| `npm run db:check` | Real database connectivity proof — see below |
| `npm run db:model-check` | Real behavioural proof of the V1 data model — see below |
| `npm run api:check` | Real behavioural proof of the endpoints, over HTTP — see below |
| `npm run start` / `start:prod` | Serve the build with the database in `.env` (`start:prod` runs `prisma migrate deploy` first) |
| `npm run db:seed-listening` / `db:seed-writing` / `db:seed-speaking` | Load the Listening, Writing and Speaking content into the database in `.env` |
| `npm run storage:init` | Create the storage bucket once |
| `npm run ai:check` | Check the AI configuration with one real call |
| `npm run demo:setup` / `demo:start` | Build and run the isolated demo database — see [`docs/demo/README.md`](../../docs/demo/README.md) |

## Health vs. database connectivity — two different questions

- **`GET /api/v1/health`** — process liveness only. It answers "is the Nest process up," nothing else. It never queries PostgreSQL, and a database outage does not make it fail.
- **`npm run db:check`** — the actual, separate proof that the real chain works: `.env` → Zod → `ConfigService` → `PrismaPg` (driver adapter) → generated `PrismaClient` → PostgreSQL, via a fixed `SELECT 1`. This is what tells you the database is genuinely reachable; `/health` deliberately does not.

Run it once Postgres is up and healthy:

```bash
npm run db:check
# db:check OK — SELECT 1 succeeded through Prisma.
```

PrismaService connects lazily — constructing it (which happens on every app boot, including e2e tests) never opens a real connection. Only an actual query, like `db:check`'s, does.

## Proving the data model, with and without a database

Two layers, same split as above:

- **`npm run test:e2e`** includes `test/data-model.e2e-spec.ts`, which boots the app against an unreachable `DATABASE_URL` and asserts the generated client exposes every V1 model and that the enums carry the exact values `apps/web` already uses. Runs in CI. Needs no database.
- **`npm run db:model-check`** is the behavioural proof and needs the Compose Postgres: it creates a learner, a Reading attempt with responses, a Writing attempt as one `ESSAY` response, a saved vocabulary item with provenance from two skills, and then checks the things a schema can only prove by being used — UUIDv7 ids, the `(userId, vocabularyItemId)` uniqueness, `normalizedTerm` identity, cascade on user delete, restrict on deleting a still-saved item. It deletes its own fixtures; the run leaves no rows behind.

```bash
npm run db:model-check
# db:model-check OK — 16 checks passed; fixtures deleted, no rows left behind.
```

## Endpoints

All endpoints live under `/api/v1` and share the conventions from [`docs/architecture/be-03-api-endpoints.md`](../../docs/architecture/be-03-api-endpoints.md): Zod request validation, cursor pagination, one error shape.

**Identity.** Accounts sign in with email and password and receive a session cookie ([`docs/architecture/acc-01-identity-and-sessions.md`](../../docs/architecture/acc-01-identity-and-sessions.md)). A route that needs an account returns `401 UNAUTHENTICATED` without a valid session. Roles (`LEARNER`, `TEACHER`, `MODERATOR`, `ADMIN`) are enforced by `@Roles(...)` ([`docs/architecture/acc-09-role-authorization.md`](../../docs/architecture/acc-09-role-authorization.md)); only an admin can change a role. The old development header `x-dev-user-id` no longer exists.

Same two proof layers as the data model:

- **`npm run test:e2e`** includes `test/vocabulary.e2e-spec.ts`, which stubs the service and asserts the contract — the seam refusing every unauthenticated route, strict requests, the field map, and the `{ items, nextCursor }` shape. Runs in CI, needs no database.
- **`npm run api:check`** starts the app on an ephemeral port and drives it over real HTTP against the Compose Postgres with two learners, so ownership isolation, the cursor and the VOC-03 re-save behaviour are proven rather than assumed.

```bash
npm run api:check
# api:check OK — 28 checks passed over real HTTP; fixtures deleted.
```
