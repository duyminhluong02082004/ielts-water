# IELTS Water

An IELTS learning platform built around one idea: a learner should understand *why* an answer was wrong, not just that it was.

Reading is the module that exists. Listening, Writing and Speaking are planned and currently render as Coming Soon.

---

## Current state

Everything below runs today, in the browser, with **no backend and no accounts**. All learner data lives in that browser's `localStorage`.

| Surface | Route | State |
|---|---|---|
| Home | `/` | Live |
| Reading — lesson list | `/reading` | Live |
| Reading — scope & start | `/reading/[testId]/start` | Live |
| Reading — Exam / Practice | `/reading/[testId]/exam` | Live |
| Reading — Study Mode | `/reading/[testId]/study` | Live |
| Reading — attempt review | `/reading/[testId]/attempts/[attemptId]` | Live |
| Vocabulary | `/vocabulary` | Live |
| Listening · Writing · Speaking · Progress | — | Coming Soon |

Six Reading lessons ship as data: `kakapo-demo`, `urban-farming-demo`, `urban-noise-demo`, `expertise-practice-demo`, `full-reading-test-demo`, `complete-ielts-reading-exam`.

What a learner can do end to end today: pick a lesson and a scope, sit it as a timed exam or an assisted practice, submit, review each question against passage evidence, read inline Study Help, save vocabulary from the passage or the questions, then review those words on a spaced-repetition schedule at `/vocabulary`.

**No learner data persists server-side yet.** Clearing site data clears everything. `BE-01` stood up the backend's dev environment (NestJS app, local PostgreSQL, Prisma toolchain) with zero business models — see [`apps/api/README.md`](apps/api/README.md). Actually persisting learner data is `BE-02` → `BE-03`, with `ACC-01` for identity.

---

## Running it

Requires **Node 24** (the version CI pins) and npm.

```bash
npm ci               # from the repo root — installs the whole workspace
cd apps/web
npm run dev          # http://localhost:3000
```

Other commands, all from `apps/web`:

```bash
npm run build                      # production build
npm run start                      # serve the build
npx tsc --noEmit -p tsconfig.json  # typecheck
npm run lint                       # ESLint
```

---

## Repository layout

```
package.json            npm workspace root — "workspaces": ["apps/*"]
package-lock.json       the one canonical lockfile, for every app
apps/
  web/                 Next.js 16 app (React 19, Tailwind 4, TypeScript)
    src/app/           routes
    src/components/    UI, grouped by surface (reading-exam, reading-study, vocabulary, home)
    src/data/reading/  lessons as structured data — passages, questions, lexicon
    src/lib/           pure logic: scoring, scheduling, resolvers
    src/storage/       localStorage adapters
    src/types/         shared types
  api/                 NestJS app — dev-environment foundation only (BE-01), see apps/api/README.md
    src/               main.ts, health/, config/ (env validation), prisma/ (PrismaService)
    prisma/            schema.prisma — zero models, zero migrations
docs/
  architecture/        decision records
  backlog/             the master backlog — the real task list
  product/             product architecture decisions
.github/
  workflows/ci.yml     typecheck → lint → build
  scripts/             CI tooling
AGENTS.md              working instructions and product vision
```

`apps/*` is an npm workspace as of `BE-01` — the plain `workspaces: ["apps/*"]` root `PLAT-01` called for, no Turborepo/Nx/Lerna. `apps/api` now exists as `BE-01`'s dev-environment foundation (NestJS, local Postgres, Prisma toolchain — zero business models); see [`apps/api/README.md`](apps/api/README.md) for running it locally.

### Lessons are data, not components

A Reading lesson is structured data that flows through `adapter → validator → resolver → reusable UI`. Exam, Practice, Review, Study Mode and the Teacher readiness audit all render from the same lesson object. **Do not hard-code a lesson into a component** — adding a lesson should mean adding data.

---

## Decisions

Read these before changing anything architectural. They exist so settled questions are not silently reopened.

| Document | Settles |
|---|---|
| [`docs/product/product-architecture-v1-decision-record.md`](docs/product/product-architecture-v1-decision-record.md) | Product positioning, information architecture, the shell taxonomy, what is deliberately deferred |
| [`docs/architecture/plat-01-repository-runtime-topology-decision.md`](docs/architecture/plat-01-repository-runtime-topology-decision.md) | Staged monorepo; `apps/web` and `apps/api` independently deployable, coupled only by HTTP under `/api/v1` |
| [`docs/architecture/plat-02-cross-client-api-contract.md`](docs/architecture/plat-02-cross-client-api-contract.md) | Entity IDs, request/response shape, error shape, versioning, what may live in `packages/contracts` |
| [`docs/architecture/voc-03-cross-skill-vocabulary-architecture-decision.md`](docs/architecture/voc-03-cross-skill-vocabulary-architecture-decision.md) | Vocabulary identity is shared; provenance is owned per skill |
| [`docs/architecture/reading-sentence-breakdown-integrity.md`](docs/architecture/reading-sentence-breakdown-integrity.md) | Sentence-breakdown data integrity rules |

Two rules from those records that bite early:

- **Authored content IDs are not database IDs.** `kakapo-demo`, `lex-critically-endangered`, question `id: 14`, `paragraphId: "p3"` are all hand-written in lesson files, editable, and unique only within their own scope. They travel as content *references*, never as keys.
- **Backend stack is decided, not open.** PostgreSQL as the system of record, Node + TypeScript + NestJS as a modular monolith, versioned REST with shared Zod contracts. `BE-01` implements those; it does not re-decide them.

---

## Working on this

The backlog at [`docs/backlog/master-backlog.md`](docs/backlog/master-backlog.md) is the task list. Every task has an ID (`RD-*`, `VOC-*`, `PLAT-*`, `BE-*`, …), a status and its dependencies. **It is the source of truth.** A Notion Project Hub exists but is **archive only** as of 26 August 2026 — do not read task state from it.

Two people work in parallel lanes. The split is negotiated per wave rather than fixed by task prefix — `PLAT-02` and `BE-01` both unblocked at the same time and went to different people — so **check the backlog for who holds a task; do not infer it from the ID.** A task being worked on right now reads `In Progress — @handle` in its `Status` cell. Broadly, one lane has carried Reading and the other Vocabulary and Platform/Architecture.

Per task: one branch, one PR. `main` is PR-protected and is never pushed to directly.

```bash
git checkout main && git pull --ff-only origin main   # always branch from current main
git checkout -b <task-id>/<short-slug>                # e.g. plat-02/cross-client-api-contract
```

Branching from a stale `main` is how work gets duplicated — it has already happened once. Before starting, check `git log origin/main` for the task ID, then claim it: set the task's `Status` to `In Progress — @handle` as the first commit on your new branch, and push the branch straight away so the claim is visible.

When a PR merges, the person who merges it updates the backlog — status to **Done**, handle removed.

### CI

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on every push and PR to `main`, as two independent jobs so a failure in one never blocks or hides the other: `apps/web` (**typecheck → lint → build**) and `apps/api` (**Prisma generate → typecheck → lint → build → e2e**). Install runs at the workspace root for both. `apps/api`'s job needs no live PostgreSQL — a syntactically valid, non-secret placeholder `DATABASE_URL` lets env validation and Prisma's config load pass without ever connecting.

Lint is a **ratchet**, not a clean gate. `apps/web` carries pre-existing ESLint errors; `apps/api` currently sits at a baseline of 0, so its ratchet is in practice already a clean-lint gate. [`.github/eslint-baseline.json`](.github/eslint-baseline.json) records both counts, and CI fails in both directions:

- **more** errors than the baseline — you introduced one; fix it, do not raise the number
- **fewer** — you fixed some; lower the baseline so the new floor holds

The number only goes down. At zero the ratchet becomes an ordinary clean-lint gate.

---

## Conventions

- **CSS Modules** for reusable UI blocks. Inline styles only for dynamic or one-off states.
- **Learner-facing copy is Vietnamese and friendly.** Never leak internal identifiers into learner UI — "Đoạn 1", not `p1`. Teacher-facing surfaces may be more technical.
- **Small, focused changes.** Do not refactor unrelated code, delete features, or change data structures without stating the migration impact.
- Run typecheck and build before opening a PR. CI will, but a red PR wastes a review.

[`AGENTS.md`](AGENTS.md) carries the fuller version of this, plus the product vision and the Reading testing checklist.
