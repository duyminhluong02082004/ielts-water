# apps/api

The backend application. Delivered by `BE-01` (backend stack & development environment foundation) — a NestJS foundation with a local PostgreSQL dev environment and a Prisma ORM toolchain wired up, and **zero business models, migrations, or endpoints beyond liveness**. Real data models are `BE-02`'s job.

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

BE-01 ships the Prisma **toolchain and generated client only** — the schema currently has **zero models and zero migrations**. There is nothing to `prisma migrate dev` or `prisma db push` yet; those commands belong to whichever task adds the first real model (`BE-02`).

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

## Health vs. database connectivity — two different questions

- **`GET /api/v1/health`** — process liveness only. It answers "is the Nest process up," nothing else. It never queries PostgreSQL, and a database outage does not make it fail.
- **`npm run db:check`** — the actual, separate proof that the real chain works: `.env` → Zod → `ConfigService` → `PrismaPg` (driver adapter) → generated `PrismaClient` → PostgreSQL, via a fixed `SELECT 1`. This is what tells you the database is genuinely reachable; `/health` deliberately does not.

Run it once Postgres is up and healthy:

```bash
npm run db:check
# db:check OK — SELECT 1 succeeded through Prisma.
```

PrismaService connects lazily — constructing it (which happens on every app boot, including e2e tests) never opens a real connection. Only an actual query, like `db:check`'s, does.
