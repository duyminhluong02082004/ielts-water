# apps/web

The IELTS Water web client — Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind 4.

Start at the [repository README](../../README.md) for what the product is, how the repo is laid out, and the working rules. This file covers only what is specific to this application.

## Commands

Run from this directory. Requires Node 24.

```bash
npm ci                             # install from the lockfile
npm run dev                        # dev server on http://localhost:3000
npm run build                      # production build
npm run start                      # serve the build
npx tsc --noEmit -p tsconfig.json  # typecheck
npm run lint                       # ESLint
```

There is no root `package.json` — this application is installed and run from its own directory. `PLAT-01` puts the npm workspace root at Stage 1, arriving with `apps/api`.

## Where things are

```
src/app/                    routes
src/components/
  home/                     landing page, destination cards, nav config
  reading-exam/             Exam, Practice and Review surfaces
  reading-study/            Study Mode and the Lexicon surfaces
  vocabulary/               the /vocabulary destination
src/data/reading/           lessons as structured data
src/lib/                    pure logic — scoring, scheduling, resolvers, no React
src/storage/                localStorage adapters
src/types/                  shared types
src/styles/                 CSS Modules
```

`src/lib` is deliberately free of React and DOM access so it stays testable and reusable by a future backend.

## Data lives in the browser

There is no API yet. Everything a learner produces is written to `localStorage` under the `ielts-water:*` key namespace — attempt drafts, saved vocabulary, manual selections, review logs and schedules.

Consequences worth knowing while developing:

- Clearing site data resets a learner completely.
- Nothing is shared between browsers, devices or profiles.
- A private window always starts empty, which is the fastest way to test a first-run state.
- Storage reads must tolerate absent or malformed values — the adapters in `src/storage` already do; do not bypass them and read keys directly.

Backend persistence is `BE-01` → `BE-02` → `BE-03`, then `BE-04` for the migration.

## Adding a Reading lesson

Add data, not components. A lesson is a structured object in `src/data/reading/` registered in `reading-lessons.ts`; Exam, Practice, Review, Study Mode and the readiness audit all render from it. If a change requires touching a component to support one specific lesson, the data model is wrong — fix the model.

## Manual check after Reading changes

```
/reading/full-reading-test-demo/study
/reading/full-reading-test-demo/study?teacher=1
/reading/full-reading-test-demo/exam?mode=practice
/reading/full-reading-test-demo/exam?mode=timed
```

Teacher Preview must appear only with `teacher=1` or `debug=readiness`. Study tools must degrade gracefully when a lesson has no study data. Paragraph labels must read "Đoạn 1", never `p1`.
