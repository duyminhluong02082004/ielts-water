# apps/web

The IELTS Water web client — Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind 4.

Start at the [repository README](../../README.md) for what the product is, how the repo is laid out, and the working rules. This file covers only what is specific to this application.

## Commands

Requires Node 24. Install once from the **repository root** (`npm ci`): this app is part of the root npm workspace. Then, from this directory:

```bash
npm run dev                        # dev server on http://localhost:3000
npm run build                      # production build
npm run start                      # serve the build
npx tsc --noEmit -p tsconfig.json  # typecheck
npm run lint                       # ESLint
```

The web needs the API (`apps/api`, port 3001) for accounts and everything stored on the server. For a complete local setup with demo data, follow [`docs/demo/README.md`](../../docs/demo/README.md).

## Talking to the API

The browser calls the API on the web's own origin: `next.config.ts` proxies `/api/v1/*` to `API_INTERNAL_URL` (default `http://localhost:3001`). One public URL therefore serves both web and API. See [`.env.example`](.env.example) for the optional variables. Typed clients for each API area live in `src/lib/api/`.

## Where things are

```
src/app/                    routes (reading, listening, writing, speaking, vocabulary, placement,
                            progress, arena, community, tutors, bookings, premium, admin, account pages, ...)
src/components/             UI, one folder per area (admin, arena, community, placement, premium,
                            reading-exam, reading-study, listening-exam, speaking, tutors, vocabulary, writing, ...)
src/data/reading/           Reading lessons as structured data
src/lib/                    logic: scoring, scheduling, resolvers; src/lib/api holds the API clients
src/storage/                localStorage adapters (Reading, Study Mode, Writing drafts)
src/types/                  shared types
src/styles/                 CSS Modules
```

## Guest data and account data

- **Signed-out visitors** can open the skill lists, do Reading exercises and save vocabulary. That work is kept only in this browser's `localStorage` (keys under `ielts-water:*`): clearing site data removes it, and it is not shared between browsers or devices.
- **Signed-in accounts** are stored on the server (PostgreSQL through the API): Reading and Listening attempts, Writing submissions, Speaking recordings, saved vocabulary (synced on sign-in and periodically), placement result and goal, study plan, community, Arena, bookings, payments, Premium.
- Some pages still read the browser copy as well. For example, the Reading attempt review page reads attempts saved in this browser.
- Storage reads must tolerate absent or malformed values. The adapters in `src/storage` already do: do not bypass them and read keys directly.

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
