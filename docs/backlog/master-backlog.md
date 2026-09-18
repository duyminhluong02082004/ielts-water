# IELTS Water — Master Development Backlog

This is the single shared, product/capability-oriented development backlog for IELTS Water. It replaces no other document — it consolidates the roadmap, the capability audit, and the missing-surfaces audit into one reference.

## 1. Purpose / How to Use

A contributor should be able to open this one file and understand: what capabilities exist, what is already complete, what still needs work, what is blocking, what is ready, what depends on what, which technical surface/repository a task will probably affect, and what "done" means for that task.

### Tracking model

Agreed 9 September 2026, after a Notion mirror and this file drifted 14 days apart and one task was built twice from a stale branch:

| Holds | Where |
|---|---|
| Task, status, dependencies, scope/DoD — **the source of truth** | **this file** |
| Branch, PR, review and merge evidence | GitHub |
| Claiming a task, and telling each other when something is ready to review or has merged | direct chat |
| Everything before 26 August 2026 | the Notion Project Hub — **archive only, no longer operational** |

Nothing is true because it was said in chat. Chat starts a claim; this file records it. If the two disagree, this file wins and the chat is stale.

### Ownership

This file **does** record who currently holds a task, because a source of truth that cannot answer "who is working on this right now" is the exact gap that let one task be built twice.

Ownership is recorded in the `Status` column, not a separate one — a new column would touch every row on every edit and collide with whatever else is in flight:

- `In Progress — @handle`
- `In Review — @handle`

#### Claiming, with `main` protected

`main` takes no direct pushes, so a claim cannot appear there before the work does. It becomes visible the moment the branch is pushed:

```bash
git checkout main && git pull --ff-only origin main    # start from current main
git checkout -b <task-id>/<short-slug>                 # branch first
# edit only that task's Status cell -> In Progress — @handle
git commit -am "chore(backlog): claim <TASK-ID>"
git push -u origin <task-id>/<short-slug>              # claim is now visible
```

Branch **first**, then claim on the branch. Committing the claim on local `main` and branching from it also works, but leaves local `main` ahead of `origin/main` for the whole task — and `git pull --ff-only origin main`, the first line above and the one habit that prevents stale-branch duplication, fails while that is true. Keeping `main` clean keeps that habit cheap.

Touch only that one row. `Ready`, `Blocked`, `Later` and `Done` carry no handle: nobody holds a task that is not being worked on, and a finished one is attributed by its commits and PR.

The push is the claim. A task held only in chat is not claimed — that is the failure this section exists to prevent.

Long-term ownership beyond the task in hand is still decided between the two project members; this records the current holder, not a permanent assignment.

This is one backlog, not separate FE/BE backlogs. IELTS Water is expected to eventually span a Web client, a Backend/API, possibly a Python-based AI service, and possibly a Mobile client. `PLAT-01` has since settled the shape — a **staged monorepo**, `apps/*` as independent applications in one repository — so the `Likely Repo` column reads as which application a task lands in, not which repository. Only `apps/web` exists today; `apps/api` arrives with `BE-01`.

## 2. Current Verified Baseline

| Item | Value |
|---|---|
| Branch | `main` |
| HEAD | `0ec1669` |
| `origin/main` | `0ec1669` (in sync) |
| Working tree | Clean |
| Preserved milestone | `feature/initial-product-surface-redesign` (HEAD `55806b0`), merged into `main` via `0e6e409` — Milestone 1, Initial Product Surface Redesign |
| Latest Reading milestone | `feature/reading-review-learning-flow-cleanup` (HEAD `8962e23`, preserved locally and on `origin`), merged into `main` via `3c97087` — Task #2, Contextual Free Review Study Help. Preceded on `main` by a Reading Review/My Lexicon merge series (attempt lifecycle & review flow, entry/discovery UX, Question Help integrity, question-side My Lexicon base, the composed 3-passage/40-question Reading Exam, Review navigation/toolbar integrity, advanced question-side My Lexicon regions, Evidence display integrity, and complete question-side My Lexicon coverage at `97323ce`) — see `RD-06`/`RD-07` below for the capability-level record. Followed by the `RD-08`–`RD-20` Reading refinement/polish/audit queue, the `feature/voc-01-standalone-vocabulary` merge (PR #34, `16c81ff` — `VOC-01`, `VOC-02`, and the `PLAT-01` decision record), and `LI-01A` Study Help usage summary (PR #35, `79411b6`). |

Re-verified 9 September 2026. Local `main` and `origin/main` match exactly at `0ec166927a53d205d244e2858d88f599816929fc`. Merged since `LI-01A` (PR #35):

| Merge | Task |
|---|---|
| `9c3d45a` | `GOV-01B` — project tracking and architecture records reconciled |
| `8ec178f` (PR #38) | `DEP-03` — minimal CI: typecheck → lint → build |
| `6b9a4ea` (PR #39) | CI fix — lockfile regenerated on Linux; `npm ci` had failed on every run because npm on Windows omits the `@emnapi/*` transitive deps of the wasm optional packages |
| `233a756` (PR #40) | `DOC-02` — root README |
| `0ec1669` (PR #37) | `PLAT-02` — cross-client API contract and ID strategy |

CI has been green on `main` since `233a756`.

## 3. Capability Map

| Group | Capability | One-line description |
|---|---|---|
| A | Platform & Shared Architecture | Repo/runtime topology, cross-client contracts, shared UI shell system |
| B | Account, Authentication & Authorization | Identity lifecycle, sessions, roles, role enforcement |
| C | Reading | The mature reference skill — Study/Practice/Exam/Review |
| D | Vocabulary | Cross-skill personal vocabulary learning loop |
| E | Writing | Second major skill — structured composition, revision, self-review |
| F | Listening | Deliberately smaller third skill — Audio→Questions→Score→Review |
| G | Speaking | Booking-based human-teacher session model, no AI examiner |
| H | Progress & Learning Analytics | Real-data learner progress, later recommendations |
| I | AI Services | Language-independent AI service boundary, Writing-triggered only |
| J | Mobile & Cross-device | Responsive web now; contract-level readiness for a future native client |
| K | Messaging & Notifications | One shared transactional-email + reminder capability |
| L | Backend & Data Platform | Stack, schema, persistence migration |
| M | Deployment / DevOps | Staging, production, CI, monitoring |
| N | Testing, Security & Quality | Regression discipline, auth security, access-control verification |
| O | Documentation & Project Operations | This backlog, README, roadmap mirror, legal surface |
| P | Teacher Experience | Teacher-facing surfaces, mostly Later |
| Q | Admin & Operations | Narrow, IELTS-Water-specific admin, not e-commerce-style |
| R | Content Authoring & Management | Who authors content, content identity/versioning, future editing UI |

## 4. Priority Definitions

- **P0 — Blocking/Foundation**: genuinely cross-cutting; other work cannot sensibly proceed without it. P0 is fixed at exactly five tasks and is not to be expanded merely because something feels important:
  `PLAT-01`, `PLAT-02`, `BE-01`, `BE-02`, `ACC-01`.
- **P1 — Must Have**: required for the product to be credible at its current stage; blocks only work *within its own track*, not the whole roadmap.
- **P2 — Should Have**: real value, not required for the core story to hold together.
- **P3 — Later/Experimental**: explicitly deferred; not part of near-term execution regardless of dependency state.

## 5. Status Definitions

- **Done** — complete and verified.
- **Existing / Needs Audit** — real code already exists (per repo evidence) and this task extends, audits, or generalizes it.
- **Ready** — no unmet dependency; can be picked up now.
- **In Progress — @handle** — actively being worked on right now, by that person. Set as the first commit on the task branch; the handle is required, since an unowned "In Progress" tells a reader nothing they could act on.
- **In Review — @handle** — work is complete and open as a PR awaiting review before it counts as Done.
- **Blocked** — depends on another task that is not yet Done.
- **Later** — deliberately deferred (always true for P3 items, regardless of dependency state).

---

## 6. Complete Master Task List

### A. Platform & Shared Architecture

| ID | Task | Priority | Status | Dependencies | Surface | Likely Repo | Scope & Definition of Done |
|---|---|---|---|---|---|---|---|
| PLAT-01 | Repository / Runtime Topology Decision | **P0** | **Done** | None | Architecture | Cross-repo | Decide monorepo vs. multi-repo vs. Next.js-API-routes-only before any backend code exists. DoD: written decision, no code required. **Delivered** as `docs/architecture/plat-01-repository-runtime-topology-decision.md`, the repository-side record of `DEC-002`–`DEC-005` (approved 25/08/2026 in the Notion Project Hub). Decision: **staged monorepo** — Web, API and future Mobile as independent applications under `apps/`, sharing code only through explicit `packages/`. Multi-repo rejected (contract drift costs a two-person team more than repository isolation buys); Next.js-API-routes-only rejected (it makes Web privileged by construction and contradicts `DEC-005`'s peer-client requirement, though Web-only route handlers remain legitimate). One repository does not mean one deployed process: `apps/web` and `apps/api` stay independently deployable and are coupled only by HTTP under `/api/v1`, with PostgreSQL reachable from `apps/api` alone. The migration is staged and each stage is trigger-gated by real work — Stage 1 (npm workspace root) at `BE-01`, Stage 2 (`apps/api` bootstrap) at `BE-01`, Stage 3 (`packages/contracts`) at the first endpoint a client calls, Stage 4 (`apps/mobile`) only if a native client is decided — so no stage is built in anticipation of a later one. Records the strict admission rule for `packages/contracts` (a type qualifies only if it crosses the network boundary; today's local-storage shapes in `readingStudy.types.ts` do not automatically qualify — that split is `VOC-03`’s question), the revisit triggers, and what is deliberately still open: hosting (`DEP-01`), auth transport (`ACC-01`), the ORM (Prisma is a preference in `DEC-003`, not a decision), and the data model (`BE-02`). |
| PLAT-02 | Cross-Client API Contract & ID Strategy | **P0** | **Done** | PLAT-01 (Done) | Architecture | Cross-repo | Entity-ID strategy, request/response conventions, versioning approach — referenced by every backend/mobile task after. DoD: a short contract-conventions note. **Delivered** as `docs/architecture/plat-02-cross-client-api-contract.md`. **IDs:** server-assigned UUIDv7 primary keys, opaque to clients, generated in the application layer so the choice survives the ORM being replaced. Authored content IDs (`kakapo-demo`, `lex-critically-endangered`, question `id: number`, `paragraphId`) are content *references*, never keys — carried as a `contentRef` tuple, generalising the `(lessonId, entryId)` matching `vocabPackStorage` already does, per `VOC-03` invariant 7. Local IDs are not promoted on sync; `POST` honours an `Idempotency-Key` so a flaky mobile retry cannot duplicate a saved word. **Wire:** bare object for a single resource (no success envelope), `{ items, nextCursor }` cursor pagination for collections, camelCase, `SCREAMING_SNAKE` enums, ISO-8601 UTC timestamps, omit-don’t-null — ratifying the conventions `learning.types.ts` already uses rather than inventing a second style. Clients must ignore unknown response fields, which is what keeps additive changes non-breaking. **Errors:** one shape everywhere, `{ error: { code, message, details? } }`; `code` is the contract and the only thing clients branch on, `message` is English developer copy never shown to a learner — learner-facing Vietnamese stays client-owned so this does not quietly settle the deferred localisation policy. **Versioning:** enumerates additive vs. breaking, `v1` supported ≥ 6 months past `v2` with a `Deprecation` header, written now because it is free before a native client exists and expensive to retrofit after. **`packages/contracts`:** admission rule extended from `PLAT-01` with the `ManualLexiconSelection` split as the worked example — text/note/contentRef cross the boundary, `paragraphId`/`startOffset`/`endOffset` stay a Reading-owned provenance payload per `VOC-03` invariants 5 and 8. Deliberately not decided: auth transport (`ACC-01`), endpoint/resource naming (`BE-03`), schema (`BE-02`), rate limiting/caching, and the migration algorithm (`BE-04`). |
| PLAT-03 | ProductShell Extension for New Skill Shells | P2 | Existing / Needs Audit | None | FE | Current/Web | Extend the existing Standard/Learning/Focused/Assessment/Review shell taxonomy to Vocabulary and Writing. DoD: both routes resolve to a coherent, documented shell variant. |

### B. Account, Authentication & Authorization

| ID | Task | Priority | Status | Dependencies | Surface | Likely Repo | Scope & Definition of Done |
|---|---|---|---|---|---|---|---|
| ACC-01 | Identity / Authentication Foundation | **P0** | Ready | BE-01 (Done), BE-02 (Done) | FE + BE | Web+API | Register, login, logout, session handling. The identity record includes the role field defined in `BE-02` (default `LEARNER`) — no separate role-field task exists; it is folded in here. DoD: a learner can create an account, log in, and log out; the header's reserved account slot becomes real. |
| ACC-02 | Profile Surface (Minimal) | P1 | Blocked (ACC-01) | ACC-01 | FE + BE | Web+API | Minimal profile view + sign-out wired into `ProductShell` header. |
| ACC-03 | Local-Data Claim & Migration Flow | P1 | Blocked (ACC-01, BE-04) | ACC-01, BE-04 | FE + BE | Web+API | When a learner with existing local attempts/vocab signs up, offer to attach that local data instead of discarding it. |
| ACC-04 | Email Verification | P1 | Blocked (ACC-01, MSG-01) | ACC-01, MSG-01 | FE + BE | Web+API | Post-registration verify-email link; verified state is tracked and can gate sensitive actions. |
| ACC-05 | Forgot / Reset Password | P1 | Blocked (ACC-01, MSG-01) | ACC-01, MSG-01 | FE + BE | Web+API | Request reset → emailed single-use, expiring link → set new password. This is the account-recovery path at this scale; no separate recovery flow exists. DoD: tokens are single-use, expire, and invalidate the old password. |
| ACC-06 | Change Password (logged-in) | P2 | Blocked (ACC-01) | ACC-01 | FE + BE | Web+API | Authenticated change requiring current-password confirmation. |
| ACC-07 | Session Lifecycle & Session Revocation | P2 | Blocked (ACC-01) | ACC-01 | BE | API | Baseline token expiry ships with `ACC-01`; this adds an explicit "log out of other sessions" control. |
| ACC-08 | Account Deactivation / Deletion | P1 | Blocked (ACC-01) | ACC-01 | FE + BE | Web+API | Self-service deactivation; deletion is a modest soft-delete/anonymize flow, not a full data-export pipeline. |
| ACC-09 | Role-Based Authorization | P1 | Blocked (ACC-01) | ACC-01 | FE + BE | Web+API | The real downstream task covering backend authorization, frontend route protection, resource-ownership checks, and role-aware navigation together. DoD: a LEARNER cannot reach a TEACHER/ADMIN route or call a role-gated endpoint; nav shows only what the current role can use. |
| ACC-10 | Settings Hub (Consolidated) | P2 | Blocked (ACC-02, ACC-06, ACC-08, NOTIF-01) | ACC-02, ACC-06, ACC-08, NOTIF-01 | FE + BE | Web+API | One settings page: profile, password/security, notification preferences, timezone, account-deletion entry point. Deliberately one surface, not five, to avoid settings bloat. |
| ACC-11 | Social Login | P3 | Later | ACC-01 | FE + BE | Web+API | A later convenience, not core. |

**Note:** no standalone "add a role enum" task exists — folded into `ACC-01`/`BE-02` per explicit owner direction.

### C. Reading

| ID | Task | Priority | Status | Dependencies | Surface | Likely Repo | Scope & Definition of Done |
|---|---|---|---|---|---|---|---|
| RD-01 | Reading Attempts/Drafts → Backend Persistence | P1 | Blocked (ACC-01, BE-03) | ACC-01, BE-03 | FE + BE | Web+API | Migrate `attemptDraftStorage`-backed state to the backend with local-fallback recovery. |
| RD-02 | Manual Selection to Lexicon — Phase 2 | P1 | **Done** | None | FE | Current/Web | Verified against the Phase 2 DoD in `apps/web/CLAUDE.md`: editable selected text, full context sentence, required note/meaning before save, Enter-to-save, click-outside autosave of a valid draft, Manual Selections pool, immediate upsert into My Lexicon on save, bulk ("Save N manual selections") and individual save-state management, My Lexicon "Manual Selection" badge, and source Delete vs. My Lexicon Remove semantics (Remove clears only the saved state, never the source). Two deliberate deviations from the original DoD wording, confirmed intentional in code, not defects: (1) the note is required, not optional — Save stays disabled until one is typed; (2) Save writes the item into My Lexicon immediately at creation rather than as a separate later step, so the Manual Selections pool and My Lexicon are populated by the same action. Post-submit Reading Review (in-place post-submit and the historical Attempt Review route) already reuses this same canonical popover and storage (`ReviewVocabularySelection.tsx` → `PassageSelectionPopover` + `manualLexiconStorage`/`vocabPackStorage`). Closed per 2026-08-20 audit; see `RD-06` for the new post-submit capture-toggle/annotation work this does not cover. |
| RD-03 | Reading Lesson Authoring Throughput | P2 | Existing / Needs Audit | None | Content + FE | Current/Web | Reduce manual effort to add a 4th/5th lesson by strengthening the existing adapter/validator/readiness pipeline (already proven on 3 lessons). |
| RD-04 | Reading Mobile Practice/Exam UX | P2 | Ready | None | FE | Current/Web | Address the specific large-passage-before-questions friction already named in Product Architecture V1. One prototyped, tested solution, not a redesign. |
| RD-05 | Reading Review Diagnostic Depth | P3 | Later | RD-01 | FE + BE | Web+API | Evidence-guess highlight, evidence comparison, mistake-pattern taxonomy. Explicitly deferred. |
| RD-06 | Post-Submit Vocabulary Capture Toggle & Persistent Annotations | P1 | **Done** | None | FE | Current/Web | Applies only to post-submit Reading Review surfaces (in-place post-submit on `/exam` and the historical Attempt Review route at `/reading/[testId]/attempts/[attemptId]`); active Practice/Exam `SelectionToolbar` highlight/note behavior remains untouched. Delivered: an explicit learner-facing "My Lexicon" ON/OFF toggle (default OFF), reusing the canonical `PassageSelectionPopover`, `manualLexiconStorage`, and `SavedLexiconItem`/My Lexicon destination as originally specified — no second, Practice-specific Lexicon storage system was created. Persistent, clickable annotations render on saved occurrences and restore after reload. **Delivered scope grew beyond the original passage-only wording**: a follow-on batch series (question-side My Lexicon base → advanced question-side regions → Evidence display integrity → complete question-side coverage, landing at `97323ceb0d40e76e7db727a45920eddabf7aa020`) extended the same capture mechanism to the full question-side surface — stems, options, group-options, instructions, Evidence, Guidance, Summary/Analysis text, and keyword-bridge pairs — using semantic (never array-index) identity throughout. Still out of scope, unchanged from the original DoD: redesigning Assist Credits, learning analytics, interpreting Assist usage as learner weakness, backend persistence, generic vocabulary data-model redesign. |
| RD-07 | Review Study Help — Contextual Free Post-Submit Assist | P1 | **Done** | RD-06 | FE | Current/Web | Task #2 (merged to `main` via `3c970871f43dd016c20bd6d793c96cb4b638e234`). Replaced Review's drawer-style "Assist" with a free, contextual "Study Help" ON/OFF toggle that reuses Practice's existing inline hint surfaces (per-paragraph Gist, per-sentence Sentence Help, in-text/fallback Teacher Lexicon) with no wallet, no unlock step — content upgraded to the fuller Study/Review fields rather than Practice's spoiler-safe wording, since spoiler protection has no purpose post-submit. Activating Study Help hides saved Marks once (reversible; learner can re-enable immediately; re-triggers on the next OFF→ON cycle); My Lexicon is untouched. The former Assist drawer survives, relabeled "Vocabulary pack," solely for its one capability the inline pattern can't reproduce (bulk Essential Pack save, per-entry Teacher Lexicon → My Lexicon save). Global "Study this lesson" removed; replaced by a contextual "Study this paragraph →" link on each question's Evidence block, resolved from the question's real evidence-paragraph id. Fixed a Study Mode defect where a composed multi-passage exam's deep link (e.g. Passage 3) silently failed because the passage selector still defaulted to Passage 1. Reorganized the Review toolbar into three whitespace-separated zones (Marks/My Lexicon · Study Help/Vocabulary pack · Dark/A−/A+/History/Summary) and relocated "Practice again" into the header beside the score card. Explicitly unchanged: Practice, Strict Exam, and the Assist Credits economy (`practiceAssistEconomy.ts`); Question Language Help and "How to answer this" Question-Type Guidance, both already free/contextual and untouched by this task. |
| RD-08 | Practice Hint Interaction Polish | P2 | **Done** | None | FE | Current/Web | **Delivered** (merged to `main` via `4b198bb`, code `d0263a9`): Sentence Help now distinguishes locked / revealed-collapsed / revealed-expanded using the same class-swap grammar Paragraph Gist already used, reading only the existing `isRevealed`/`isExpanded` fields — no new state or wallet logic; unlock confirmations for Gist/Sentence Help/Teacher Lexicon scroll into view on open and Cancel returns to the originating trigger; the passage-wide "Show/Hide Hint Locations" toggle coordinates each question group's local hint panel by explicit prop-forwarding and a transition-synced comparison adjusted during render (not in an effect), per this repo's `react-hooks/set-state-in-effect` rule. Original scope statement follows. Follow-up observed while building `RD-07`. A clearer unlocked (vs. locked) visual state for Sentence Help; collapse/reopen for an individually revealed Sentence Help/Gist/Teacher Lexicon hint without losing its unlocked state; better scroll/focus behavior around the unlock-confirmation prompt and its Cancel return path; and synchronizing the passage's "Show hint locations" toggle with the question-side hint-location affordance so both reflect one consistent Assist Mode state. Practice-side only; does not touch the Assist Credits economy or Review's `RD-07` surfaces. |
| RD-09 | Review Learning / Lexicon Surface Refinement | P2 | **Done** | RD-06, RD-07 | FE | Current/Web | **Delivered** (merged to `main` via `f91b981`, code `49cbd6b`): the Lexicon browsing UI was extracted out of `LexiconOverviewModal` into a dedicated `reading-study/LexiconCards.tsx`, `StudyAssistDrawer` was rewritten around it, and My Lexicon capture was extended to the rendered Gist / Sentence Help / Teacher Lexicon learning regions via `QuestionAnnotationText` + `QuestionLanguageHelpUnit` + `useReviewManualLexiconSelections`. Original scope statement follows. Follow-up observed while building `RD-07`. Rethink "Vocabulary pack" into a more focused Lexicon/Vocabulary surface rather than preserving the old Study Assist browsing UI unchanged underneath a new label. Extend My Lexicon capture (Manual Selection) so it can originate from the rendered Gist, Sentence Help, and Teacher Lexicon learning regions Study Help now surfaces inline, not only from raw passage/question text. Display the sentence number/context alongside Review's Sentence Help content. Preserve genuinely useful Teacher Lexicon save/bulk-save capability when reworking the surface — do not regress `RD-06`'s delivered save actions. Explore surfacing a learner's saved/used-help history later; not designed here. |
| RD-10 | Reading Integrity & Navigation Fixes | **P1** | **Done** | None | FE | Current/Web | **Delivered** (merged to `main` via `6213ce5`, code `2f1f6e3`), all three items: the active Evidence badge is now marked `data-annotation-ui="true"` so its decorative label no longer leaks into the plain-text offset walk that computes Manual Lexicon offsets — this was the HIGH-severity data-integrity item; opening the attempt-review History panel now routes through the previously-unused `handleShowAttemptHistory()` helper so it scrolls/focuses like Summary; and grouped Completion navigation now hands `id="question-{id}"` from the inline blank (pre-submit) to the per-question review card (post-submit) with the navigator resolving anchors by DOM presence rather than submission state, so Q12 vs Q13 resolve distinctly in both phases. Original scope statement follows. Follow-up observed while building `RD-07`; grouped as one package but not uniform severity — pick up in listed order. **HIGH priority**: Manual My Lexicon selection offsets become incorrect when the learner selects Evidence text after learner-facing "EVIDENCE FOR Qx" content has been inserted into the passage/question region — a real data-integrity risk for saved selections, not cosmetic. Also: the attempt-review History panel should focus/scroll to its relevant top region on open, matching Summary's existing behavior; and Kakapo's grouped Q12–13 question navigation does not focus correctly during an active Practice attempt. |
| RD-11 | Reading Display Polish — Font Scale Coverage | P2 | **Done** | RD-07 | FE | Current/Web | **Delivered** (merged to `main` via `c6bdfa3`, code `d69bf3c`): the existing `--reading-font-scale` mechanism was extended to cover the inline Gist / Sentence Help / Teacher Lexicon learning regions, so A−/A+ now scales learning content alongside passage and question text. Original scope statement follows. Follow-up observed while building `RD-07`. The Review font-scale controls (A−/A+) currently resize question/passage text but not the rendered Gist, Sentence Help, and Teacher Lexicon learning content Study Help now shows inline — extend the existing `--reading-font-scale` mechanism to cover those regions too. |
| RD-12 | Retire Legacy Study Assist Surface | P2 | **Done** | RD-09 | FE | Current/Web | Registered retroactively — this task was executed and merged (`a81fb55`, code `126deeb`) before it was ever written into this backlog. Removed the legacy Study Assist surface left standing after `RD-09` rehomed its browsing UI into `LexiconCards`: `StudyAssistDrawer` shrank by ~682 lines and `ReadingExamPage` dropped the wiring that kept the old surface alive. No learner-facing capability was intended to be lost — `RD-09`'s Lexicon surface is the replacement. |
| RD-13 | Hint Ordering & Unlock-Viewport Polish | P2 | **Done** | None | FE | Current/Web | Registered retroactively — executed and merged (`f750e7be1f600b6e8ac473c1f4ffaa0b302efe8a`, code `278b477f0f65508f34786e28f87cce74a493160b`) before it was written into this backlog. Continuation of the `RD-08`–`RD-12` Reading refinement queue: reordered hint strips and improved unlock-confirmation scrolling behavior. |
| RD-14 | Review Integrity Audit (Study Help / Submitted Review) | P2 | **Done — audit-only / no code required** | None | FE | Current/Web | Registered retroactively, per the `RD-02` audit-only precedent above: no implementation branch/merge exists **by design**. Closure established that submitted Review is canonical, Review Study Help remains free, save interactions stay read-only relative to `LearningAttempt`, and attempt immutability was explicitly verified — no code change was required. |
| RD-15 | Study Help Dark Styling in Review | P2 | **Done** | None | FE | Current/Web | Registered retroactively — executed and merged (`b07021aef81bdc0672ecd94e6568fa55b4ffae96`, code `9ebd17dc89d1f15da0d58ea3bcc719ad788ec0df`) before it was written into this backlog. Applied Study Help dark styling in Review. |
| RD-16 | Paragraph Quick-Collapse & Study Help Reopen | P2 | **Done** | None | FE | Current/Web | Registered retroactively — executed and merged (`095ab80118391c42a304a92965df904b56511cce`, code `ef9e28a3364bfa7dc131b32435558aa02a3d522d`) before it was written into this backlog. Added a paragraph quick-collapse control and reopens unlocked Study Help on show. |
| RD-17 | Unlock Confirmation Viewport Placement | P2 | **Done** | None | FE | Current/Web | Registered retroactively — executed and merged (`704936fdc4128b7f9a15d589a29809ab578063c1`, code `d3a8c6f5d6d684eff14c00a4b005da5f894978c4`) before it was written into this backlog. Positioned the unlock confirmation lower in the passage viewport. |
| RD-18 | Mobile Overflow Polish | P2 | **Done** | None | FE | Current/Web | Registered retroactively — executed and merged (`f738ffd67052d805e885a677badd8db08a63d962`, code `0aff6bea91610a4d2275c889cb202156a92d5692`) before it was written into this backlog. Polished Reading mobile overflow behavior. |
| RD-19 | Study Mode Essential Vocabulary Pack | P2 | **Done** | None | FE | Current/Web | Registered retroactively — executed and merged (`8a5007647f5e81b65a12919c3bfb0f7180e8e9f6`, code `d63c3a076fa4a42ff45c50c73d14d208cae4acd3`) before it was written into this backlog. Added the Essential Pack to Reading Study Mode. |
| RD-20 | Remaining Reading Gaps Audit | P2 | **Done — audit-only / no code required** | None | FE | Current/Web | Registered retroactively, per the `RD-02`/`RD-14` audit-only precedent above: no implementation branch/merge exists **by design**. Canonical verdict: **the Reading easy-win backlog is exhausted** — no regression was found requiring a small follow-up task, `navigatorQuickActions` is dead/unreachable code rather than a learner-facing gap, `navigatorPassageTabs` overflow already has an adequate scroll cue and is not a defect, and remaining items are parked as larger-scope architecture/storage debt rather than quick wins. |
| RD-21 | Reading Vocabulary Loop V1 — Core | P1 | **Done** | None (all technical prerequisites — `RD-06`, `RD-07`, `VOC-01`, `VOC-02`, `LI-01A` — already Done) | FE | Current/Web | Owner-approved product direction recorded at `docs/product/reading-vocabulary-loop-v1.md` (Surfaces A/B/C, "P0 Core" section — see that doc's Backlog mapping for why this is `P1` here, not `P0`: this backlog's `P0` set is fixed at exactly five foundational tasks per Section 4). Deliver the vertical slice: (1) Practice-time selection→save capture gated behind the existing passage-wide `isAssistModeActive` ("Show hint locations") state, reusing the `PassageSelectionPopover`/`ReviewVocabularySelection` capture pattern rather than a new one — today zero lexicon capture exists during an active Practice attempt (`ReadingExamPage.tsx` hardcodes `manualLexiconSelections={[]}`); (2) new Teacher-Lexicon-preferred selection-time resolution (no such lookup exists today — Teacher Lexicon is currently a static, pre-rendered passage decoration, never matched against a live selection), reusing the existing `LexiconEntry.normalizedText` field, falling through to an explicit "no match" state that `RD-22` will attach Quick Translate to; (3) one-click Save to My Lexicon reusing `upsertSavedLexiconItem` as-is, no new storage, no modal/folder picker; (4) a Review → Vocabulary bridge using truthful lesson-level copy ("N saved words from this lesson," never attempt-level, since `SavedLexiconItem`/`ManualLexiconSelection` carry `lessonId` but no `attemptId`), linking to `/vocabulary?lessonId=`; (5) a `/vocabulary` IA reshape into Today's Review / From Your Reading (lesson cards, including a new per-lesson "last studied" aggregate — the one genuinely missing computation; saved/due counts per lesson are cheap aggregates over already-present `UnifiedVocabularyItem.lessonId`/`lessonTitle` fields) / Recently Saved / Browse All, layered on the existing `vocabularyData.ts`/`reviewQueue.ts`/`VocabularyFilterBar` engines with no schema change. Assist-usage counting must fire once per reveal per attempt using the existing idempotent `spendPoints`/`revealedHintIds` pattern — reopening already-revealed help must not double-count. Explicitly excludes: the live Quick Translate provider call and its credit-cost decision (`RD-22`), Adaptive Review/Smart Collections (`VOC-06`), Vocabulary Rhythm (`VOC-07`), and cross-lesson vocabulary identity/dedup (stays `VOC-03`/`VOC-04`'s responsibility — not to be solved here). |
| RD-22 | Contextual Quick Translate | P1 | **Done** | RD-21 | FE (backend proxy surface, if any, undecided — no provider chosen) | Current/Web | Owner-approved product direction recorded at `docs/product/reading-vocabulary-loop-v1.md`, Surface A. Delivers the Quick Translate fallback: fires only when `RD-21`'s Teacher-Lexicon-preferred resolution finds no match on a selection made while Show Hint is ON. A utility, not an AI feature. Must retain containing-sentence context for disambiguation — reuse the sentence-context capture already built for Manual Selection (`findContextSentence`/`getParagraphSentenceSpans` in `ReviewVocabularySelection.tsx`, the equivalent in `ReadingStudyPage.tsx`) rather than rebuilding it — while returning only the selected word/phrase meaning, not a full-sentence translation. Result feeds `RD-21`'s one-click Save to My Lexicon path with no new vocabulary store. Must integrate into the existing Assist-usage model (`PracticeAssistUsage.revealedHintIds`) as one new namespaced id kind, following the existing `isXHintId`/`getXHintId` exported-helper convention (not the ad hoc local-constant duplication found on Question Language Help's checker) — one usage event per reveal per attempt, no double-count on reopen. Explicitly **not decided by this task**: the translation provider/vendor, any backend proxy it implies, and whether a reveal costs a credit. Does not revive `dictionaryTranslator.ts` (confirmed dead code, confined to unmerged branches). |
| LI-01A | Study Help Usage Summary | P2 | **Done** | RD-07 | FE | Current/Web | **Delivered** (PR #35, merge `79411b6bea00bc467e91156c78835a1d33807c39`, code `0ba008eed67b7ff47f48be9af81a56a737b8dea1`): a read-only Review Summary Bar block restating a finalized attempt's own Study Help usage — credits spent, unique unlocked total, and a per-kind breakdown (Gist, Sentence Help, Teacher Lexicon, Question Language) — proving unlock/reveal entitlement and credit spend only. Scoped to Reading Review / submitted Practice Review; explicitly no timing, causal, or recommendation analytics. |

**Note:** `LI-01A` is registered here rather than under a new "Learning" capability group, because its implementation is Reading-specific and no cross-skill Learning Analytics architecture has been approved (see the future-diagnostics note under Section 9). `LI-01B` (future question-linked / cross-attempt learning signals) remains parked and is **not** registered as active work.

**Note:** The `P2` priority on `RD-13`–`RD-20` and `LI-01A` was assigned during this governance reconciliation as the canonical backlog classification (Reading refinement/polish/audit/learning-surface work, non-foundational relative to the P0 platform/backend items) — it is not being claimed as recovered historical task metadata.

**Note:** `RD-21`/`RD-22` are registered 2026-09-14 from an owner-approved product spec (`docs/product/reading-vocabulary-loop-v1.md`), preceded by a read-only implementation audit the same day. Both are unclaimed — no branch exists for either yet. `RD-21` is `Ready`, not `Blocked`, because every task it lists as a technical prerequisite (`RD-06`, `RD-07`, `VOC-01`, `VOC-02`, `LI-01A`) is already `Done`; `RD-22` is `Blocked` on `RD-21` because Quick Translate has nothing to fall back from until `RD-21`'s Teacher-Lexicon-preferred resolution and its "no match" state exist. **Update:** `RD-21` was subsequently claimed, implemented (checkpoints RD-21A–RD-21D), reviewed, and merged to `main` via PR #48 — its table row above now reads `Done`. `RD-22`'s only dependency is therefore satisfied: it was briefly `Ready`, then claimed, implemented (RD-22A, its hardening pass, RD-22B, RD-22C), reviewed, and merged to `main` via PR #50 — its table row above now reads `Done`.

### D. Vocabulary

| ID | Task | Priority | Status | Dependencies | Surface | Likely Repo | Scope & Definition of Done |
|---|---|---|---|---|---|---|---|
| VOC-01 | Standalone Vocabulary Destination | P1 | **Done** | None (product-sequencing note: recommended after the `VOC-03` audit, and ideally after `RD-02`; not a hard technical blocker) | FE | Current/Web | Promote the existing embedded Lexicon subsystem into its own routed page/nav destination. DoD: "Từ vựng" flips from `comingSoon` to `available` with a real cross-lesson browse view. **Delivered** at `/vocabulary`: `lib/vocabulary/vocabularyData.ts` merges every lesson's Teacher Lexicon with `ManualLexiconSelection` records into one `UnifiedVocabularyItem` list, surfaced by `VocabularyPage` with search, per-lesson/CEFR/source/status filters and sort, a KPI hero (`VocabularyStatsHero`), and the pre-existing global quiz reused as-is. Writes go through `vocabPackStorage`/`manualLexiconStorage` — no second storage system. |
| VOC-02 | Vocabulary Review Queue V1 | **P1** | **Done** | VOC-01 | FE + BE | Current/Web (local-first) | A due-based recognition/recall review loop, distinct from the existing quiz. **Kept P1**: saved vocabulary without a real review loop is an incomplete learning feature. **Delivered** local-first at `/vocabulary`: `lib/vocabulary/reviewScheduler.ts` is a pure SM-2-lite scheduler (Học lại / Khó / Tốt / Dễ → interval, ease, `nextReviewAt`, graduation to `known` at ≥21 days, 180-day cap), `lib/vocabulary/reviewQueue.ts` selects and orders what is due, and `VocabularyReviewQueueModal` runs the recall loop (hidden answer, self-grade showing the resulting interval on each button, `Học lại` requeued inside the same sitting, Space/1–4/Esc shortcuts). Each grade appends a `VocabReviewLog` (`quick_recall`) and writes the schedule onto the `SavedLexiconItem` via the new `applySavedLexiconItemReviewSchedule`; the pre-existing quiz write path (`recordSavedLexiconItemReviewResult`) is deliberately untouched, so accuracy tracking and scheduling stay separable. Backend sync remains `VOC-04`. |
| VOC-03 | Vocabulary Data Model Audit for Cross-Skill Reuse | P1 | **Done** | None | Architecture | TBD | Confirm Teacher Lexicon/Manual Selection/My Lexicon shapes generalize beyond Reading before `VOC-04` locks a backend schema. **Delivered as an architecture/decision task, not an implementation** — `DEC-006`, approved 25/08/2026 by both project members, recorded at `docs/architecture/voc-03-cross-skill-vocabulary-architecture-decision.md`. Approved boundary: vocabulary identity is shared, provenance is per-skill (`VocabularyItem` → learner-owned `SavedVocabularyItem`, carrying per-skill `ProvenanceRecord[]` and a shared `ReviewLog[]`). Explicitly **not** decided by `VOC-03`: the Prisma schema, DB tables, REST endpoints, exact provenance payload for future skills, sense-level identity, a universal annotation/span model, or migration implementation — those remain open for `VOC-04` and later tasks. |
| VOC-04 | Vocabulary → Backend Persistence | P1 | Blocked (ACC-01, BE-03) | ACC-01, BE-03 | FE + BE | Web+API | Cross-device vocabulary sync for a logged-in learner. `VOC-03`'s architecture boundary (`DEC-006`) is now decided; remaining blockers are identity (`ACC-01`) and CRUD/API endpoints (`BE-03`), both still unresolved. |
| VOC-05 | Vocabulary Reminder Preferences | P2 | Blocked (VOC-02, NOTIF-01) | VOC-02, NOTIF-01 | FE + BE | Web+API | Opt-in due-review nudges: frequency, preferred time, snooze. Spaced repetition, richer exercise types, and gamification remain P2/P3, not committed here. |
| VOC-06 | Adaptive Vocabulary Review & Smart Collections | P1 | Ready | VOC-02 (product-sequencing note: most valuable once `RD-21` is feeding real Practice-side saves, but `VOC-02`'s review engine/grade history is already Done and self-sufficient — not a hard technical blocker) | FE | Current/Web | Owner-approved product direction recorded at `docs/product/reading-vocabulary-loop-v1.md`. Derive learner-facing states (Needs Attention / Still Learning / Getting Stronger / Mastered) purely from existing `VOC-02` review state/history (`SavedLexiconItem` review fields, `VocabReviewLog`), computed at read time — no new persisted folder/collection model, the same "derived, not stored" precedent already used for Study Help usage kinds (`LI-01A`). Review completion may summarize counts per state (e.g. "12 reviewed · 3 need attention · 4 still learning · 5 getting stronger"). May surface in-product (not external) due/difficulty reminders. Explicitly excludes external push/email/browser notifications (stays `NOTIF-01`/`VOC-05` scope) and any change to the scheduling algorithm itself in `reviewScheduler.ts`. |
| VOC-07 | Vocabulary Rhythm / Calendar & Streak | P2 | Ready | VOC-02 (product-sequencing note: pairs naturally after `VOC-06`'s state model; not a hard blocker, and must not block `RD-21`/`RD-22`) | FE | Current/Web | Owner-approved product direction recorded at `docs/product/reading-vocabulary-loop-v1.md`. A monthly learning-activity calendar: active vocabulary days, current streak, best streak if justified, per-date activity inspection, and future review projection from `nextReviewAt`. Past (recorded activity), today (current actions), and future (projected, subject to change) states must stay visually/semantically distinct. Streak counts only meaningful learning actions (saving vocabulary, completing a review) — never a page view. Supportive framing only, no guilt-based mechanics. Desirable October polish, explicitly not on the P0/Core critical path. |
| VOC-08 | Vocabulary Learner-Owned Identity Foundation (Local-First) | P1 | **Done** | VOC-02 (Done); sequenced alongside `VOC-06` (In Progress, same owner) — not blocked by either | FE | Current/Web | Introduces an opaque, learner-owned identity underneath today's Reading-only, `entryId`-keyed `SavedLexiconItem`/`VocabReviewLog` shapes, migrating existing local data with zero merging and zero learner-visible behavior change. Registered as its own task rather than folded into a neighbor: `VOC-03` (`DEC-006`) is architecture-decision-only and explicitly defers "migration implementation for existing local-storage data" to `VOC-04`; `VOC-04` is blocked on `ACC-01`/`BE-03` (backend/auth) and must not gate a local-first fix; `VOC-06`'s own DoD explicitly excludes any new persisted model, so this identity work should not be absorbed into it either. **Delivered**, phased and independently reviewable: **Foundation A** — opaque `SavedVocabularyItem` (learner-owned identity, canonical `term`/`normalizedTerm`, never a source id) + `VocabularyProvenance` (explicit per-skill source/occurrence reference: `sourceRef`/`sourceKind`/`authoredContentRef`/`occurrenceRef`), a pure/testable migration core, new versioned `ielts-water:vocabulary:*` storage keys, `verify:vocabulary-identity-migration` (31 checks) — no live cutover. **Foundation B** — repointed `vocabPackStorage.ts`/`vocabReviewStorage.ts`/`vocabularyData.ts` to the new identity behind unchanged public signatures (one deliberate exception: `removeSavedLexiconItem` gained an explicit `lessonId` parameter, updated at all ~9 call sites); a provenance-first runtime resolver (`resolveSavedVocabularyItemId`/`resolveOrCreateSavedVocabularyItemId`) that searches persisted `VocabularyProvenance` directly rather than re-deriving it from current Teacher/Manual source state; legacy `SavedLexiconItem`/`VocabReviewLog` stores retained untouched as an immutable recovery snapshot (migration-bootstrap read-only, zero live writes, confirmed by code-search audit); unresolved legacy rows (no resolvable source) quarantined into a separate, truthfully-inspectable `unresolvedCount` — never fabricated, never rendered, never entering Review/Quiz/bridge counts; no automatic lexical dedup (two saves that normalize to the same text remain two separate learner-owned items — `normalizedTerm` is descriptive only, never a merge key); `verify:vocabulary-cutover` (33 checks). **Foundation C** — a real-browser regression QA pass found and fixed a genuine Foundation-B delete-cascade regression (deleting a Manual/Quick-Translate item silently left its `SavedVocabularyItem`/`VocabularyProvenance` behind, because the resolver depended on the source record still existing at delete time); fixed by making resolution provenance-first, unconditionally, not by reordering the UI's delete calls (`0f1def1`, `verify:vocabulary-cutover` extended to 50 checks reproducing the exact real call order) — followed by a full closure audit (dead-code/stale-comment sweep, live-write-path proof, delete-integrity re-confirmation) and this backlog/PR-readiness pass. A prerequisite for Favorites, Collections/albums, and freestanding manual-add — none of which are in this task's scope, and none begun. Preceded by four same-day (2026-09-17) read-only exploration/audit rounds: cross-skill IA directions, a Library/Photos-style reframe, an identity audit (found `entryId` to be a borrowed authored/occurrence id, never a learner-owned one), and this task's own implementation plan. |
| VOC-09 | Vocabulary Quiz Completion Screen Reset Bug | P2 | Ready | None | FE | Current/Web | Found during `VOC-08` Foundation B/C browser regression QA (2026-09-17) — confirmed by source inspection to be pre-existing and unrelated to the `VOC-08` identity cutover (it never touches classification, resolution, or storage) and deliberately **not** fixed as part of `VOC-08`. After the learner answers the Quiz's final question and clicks "See Results," `VocabQuizModal`'s `onSessionComplete` callback fires `VocabularyPage.reloadItems()`, which gives `quizPool` (a `useMemo` derived from `items`) a new array reference; that new reference re-triggers `VocabQuizModal`'s own `useEffect([isOpen, poolItems])`, which calls `startNewSession()` again — resetting the just-completed quiz straight back to Question 1 before the learner can see their score/summary screen. Reproduces every time in a real browser, not a flake. DoD: after the last question is answered, the summary/score screen renders and stays visible regardless of any parent-page state change `onSessionComplete` triggers. Likely fix approach, not decided here: stop keying the modal's session-reset effect on `poolItems`' object identity (depend only on `isOpen`, compare pool contents by id instead of array reference, or defer `onSessionComplete`'s `reloadItems()` call until the modal actually closes). Explicitly out of scope: any Quiz redesign, Vocabulary Library features, `VOC-06E`. |

**Note:** `VOC-08` merged to `main` via PR #54 (merge commit `ff3f2c64f43a328a3abc618bc80e0389d4c83a90`, merging the reviewed branch tip `3ccc8764822c10855557abfbfe3eb828103ec6b8` onto `VOC-06A`'s `223c78f8e762298af4a49934333f65d6f5d50acd`), 2026-09-18 — its table row above now reads `Done`. The historical feature branches (`voc-08/learner-owned-identity-foundation`, `voc-08/learner-owned-identity-foundation-mainline`) are preserved, not deleted, per standing instruction. `VOC-09` (the unrelated Quiz reset bug found during this task's browser QA) remains `Ready`, unclaimed.

| VOC-10 | Vocabulary Library V1 | P1 | In Progress — @duyminhluong02082004 | VOC-08 (Done) — needs the learner-owned identity foundation before Phase 0 can expose it to the read model; not blocked by `VOC-06`/`VOC-07` (product-sequencing only, per those tasks' own rows) | FE | Current/Web | A new task, not a continuation of `VOC-06`'s four-state learner-facing direction: `VOC-06` remains registered separately (`Ready`, unclaimed) but its own DoD explicitly excludes "any new persisted folder/collection model," which directly conflicts with this task's Collections/Albums scope, and its description text is still anchored to the four-state model (Needs Attention/Still Learning/Getting Stronger/Mastered) this task does not revive — mirrors exactly why `VOC-08` itself was registered standalone rather than folded into `VOC-06`. Reframes the learner-facing Vocabulary Library toward a calm, review-first, Photos/Albums-style personal collection rather than a learning-analytics dashboard; any existing four-state derivation may remain as an internal/secondary signal, never primary learner-facing IA. Delivered in five independently reviewable phases, following the `VOC-08` Foundation A/B/C precedent: **Phase 0** — expose the real learner-owned identity to the vocabulary read model: add `savedVocabularyItemId: string` to `UnifiedVocabularyItem` (`lib/vocabulary/vocabularyData.ts`), sourced from the `SavedVocabularyItem.id` already resolved inside `loadAllSavedVocabularyItems()`. Purely additive — the existing `.id` field (today's legacy source ref: a Teacher Lexicon `entryId` or a `ManualLexiconSelection` id) is kept unchanged and temporarily co-exists, since existing consumers already key off it. No behavior change, no scheduler change. **Decision Gate A — LOCKED, not yet implemented.** A newly saved vocabulary item is never due immediately: it remains visible under Recently Added, but enters the review queue only from the next calendar day onward. For larger batches, first reviews may be spread across the next 1–3 days to avoid dumping an entire lesson's intake into one review session. The exact spreading algorithm is deliberately left open for the scheduling phase that implements it — this locks the policy, not the algorithm. Today's code still gives a freshly saved word no `nextReviewAt`, and `isVocabularyItemDue` still treats that as due immediately; neither changes until the phase that implements this policy (not Phase 0, not Phase 1). **Phase 1** — binary learner-facing review UX (Chưa nhớ/Nhớ, mapping onto the existing `again`/`good` grades — `computeNextSchedule`'s default branch is already `good`, so this requires zero `reviewScheduler.ts` changes) plus Favorites (`isFavorite?: boolean` on `SavedVocabularyItem`, the same additive pattern as the existing `userNote` field). Bundled because both are additive, low-risk, and should ship before the IA rework below. **Phase 2** — the review-first Library IA: a left navigation rail (All / Favorites / Recently added / Needs review / Sources / My Collections), a center searchable/multi-selectable list, and a right contextual rail (no selection → review-queue preview, one selected → inspector, multiple selected → bulk actions). Retires the current dashboard-style `VocabularyStatsHero` KPI banner and the 4-tab status filter from primary IA; does not revive the unmerged `VOC-06B/C/D` four-state Smart Collections UI. **Phase 3** — user-created Collections/Albums: a new `VocabularyCollection` + `VocabularyCollectionMembership` join-table store (many-to-many, never duplicating the underlying learner-owned item), multi-select with "Select All filtered", Add to collection, keyed on Phase 0's `savedVocabularyItemId`. Bulk "mark remembered" is explicitly excluded from bulk actions — it would bypass the real review process. Explicitly excludes: freestanding Manual Add (word/phrase/collocation with no lesson identity — needs its own identity-minting path, deliberately deferred); Writing/Listening/Speaking vocabulary ingestion; automatic duplicate/sense merging (`normalizedTerm` stays descriptive-only, never a merge key, per `VOC-08`); backend persistence (stays `VOC-04`); any revival of `VOC-06B/C/D`'s four-state UI. |

**Note:** `VOC-10` was registered 2026-09-18, following a read-only inspection of `/vocabulary` on current `main` (post-`VOC-08` merge) explicitly requested ahead of any implementation, then claimed the same week: `Status = In Progress — @duyminhluong02082004`, branch `voc-10/vocabulary-library-v1`. Decision Gate A's policy is locked (see the row above); its spreading algorithm is not. See `docs/architecture/voc-08-learner-owned-identity-foundation.md` for the identity foundation this task's Phase 0 builds on.

### E. Writing

*Product philosophy, preserved unchanged: IELTS Water Writing is a structured writing, revision and self-review workspace with transparent assistance — not an automated IELTS examiner. Objective indicators (word count, time spent, paragraph count, repeated phrases) are deterministic; anything else is clearly advisory. Exact Band scoring stays Later/Experimental. Human expert judgement remains important.*

| ID | Task | Priority | Status | Dependencies | Surface | Likely Repo | Scope & Definition of Done |
|---|---|---|---|---|---|---|---|
| WRT-01 | Writing MVP Specification | P1 | **Done** | None | Product / Docs | Current/Web | Lock required-vs-stretch scope, prompt taxonomy, rubric-as-framework content approach. Planning/content deliverable, not code. **Delivered** as `docs/product/wrt-01-writing-mvp-specification.md`, status Decided. One constraint shapes it: a Reading answer can be checked, an essay cannot — so the spec does not relitigate the backlog’s "never a fake numeric auto-score" rule, it draws the line under it. **Scope:** required = Task 2 across all five categories, Task 1 Academic restricted to types renderable from authored data (line, bar, table), a workspace with real limits and local-first drafts, submit → review → history, objective signals; stretch = `WRT-06` advisories, illustrated Task 1 types, persistence, revision, teacher review; out with reasons = any band score, AI, General Training, model essays. **Taxonomy:** Task 2 `OPINION` / `DISCUSSION` / `PROBLEM_SOLUTION` / `ADVANTAGE_DISADVANTAGE` (with an `OUTWEIGH` vs `BOTH` variant, since the two wordings demand different answers) / `TWO_PART`; Task 1 seven categories, three in the MVP. The category selects the self-check questions and the structure outline a prompt ships with. **Charts are data, not images** — a Task 1 prompt declares its series and the workspace renders it, settling licensing (`CNT-01`), asset pipeline and prompt/chart consistency at once. **Rubric as framework**, spelled out: the four criteria are a lens the learner reads their own essay through, never a scale — a generic layer per task type (what examiners look for, yes/no self-check questions, what distinguishes bands as observable features) and a specific layer per prompt (requirement checklist from the category, paragraph-function outline instead of a model essay, deliberately incomplete key ideas, Task 1 key features). §6.4 fixes what it never does: no number, no "you failed", no objective signal dressed as a verdict. **Six product decisions** recorded in §9 with reasoning and the cost of the alternative: Academic only; Task 1 in, data-renderable only; outlines not model essays; soft time limit with recorded overrun; self-check questions answerable and saved; band-range difficulty as Reading. A submission is a `LearningAttempt` with `skill: "WRITING"` and one `ESSAY` response — both already exist, no new model. |
| WRT-02 | Writing Prompt Library | P1 | **Done** | WRT-01 (Done) | Content + FE | Current/Web | ~4–6 Task 2 + ~2–3 Task 1 prompts, authored data-driven like Reading's lessons. **Delivered**: 6 Task 2 + 3 Task 1, all original, all `PUBLISHED`, every string of learner guidance in Vietnamese. `types/writing.types.ts` is the `WRT-01` §7 shape made real — a discriminated `WritingPrompt` (Task 1 carries a `chart`, Task 2 may carry an `ADVANTAGE_DISADVANTAGE` `variant`), chart data as `LINE_GRAPH` / `BAR_CHART` / `TABLE` unions so the workspace renders and nothing is an image, and the §6.2 `WritingRubricFramework`. `data/writing/prompts/*` is one file per prompt, mirroring `data/reading/lessons`; `writing-prompts.ts` is the registry `WRT-03`/`WRT-04` read from. Task 2 covers every §5.1 category once, with both `ADVANTAGE_DISADVANTAGE` wordings (`OUTWEIGH` and `BOTH`) adjacent so the difference is visible; Task 1 covers the three MVP categories. `writingRubricFramework.ts` ships the generic layer per task — what examiners look for, 3–5 yes/no self-check questions per criterion, band distinctions as observable features — with CC/LR/GRA built from shared functions so Task 1 checks trend language and Task 2 checks argument language. `validateWritingPrompt.ts` mirrors the Reading validator (`{ errors, warnings }`): id ↔ task, limits against `WRITING_TASK_LIMITS`, chart kind ↔ category, series lengths, `variant` required on A/D and forbidden elsewhere with a lexical check that the prompt text and variant agree, Task 1 `keyFeatures` required, and — for tables with a `%` column — the stated change **recomputed** from the two count columns so an author typo cannot reach a learner. A library-level pass checks id uniqueness, full category coverage, both A/D variants, and the `WRT-02` sizing. Evidence is in the repo: `apps/web/scripts/verify-writing-library.ts` (`npm run verify:writing` from `apps/web`, with `tsx` pinned as a devDependency so the run is reproducible; not in CI yet — CI edits are held until `BE-01`'s workspace-root changes land, then it becomes a step after Typecheck). 55 assertions in five groups: every real prompt and the library at 0 errors / 0 warnings; rubric shape and tone; fourteen mutation cases each caught by the intended check — the first run of that group found and fixed an off-by-one that had silently disabled the table `%` recompute; and, added after review, the specific numeric claims each Task 1 key feature makes recomputed from its chart data. `tsc`, lint ratchet and `next build` clean. Not built here, by design: any UI (`WRT-03`), any submission or review surface (`WRT-04`). **The review read did its job**: two factual errors in the Task 1 key features — the bar chart's "sport is lowest for both groups" (reading is lower for 16–24) and the table's "Australia has the largest absolute increase" (Canada, +230k, does; Australia only has the highest 2023 total) — passed every machine check and were caught by a human reading the prose against the data. Both fixed, plus a table requirement that warned about a distinction this dataset does not exhibit. The English prompts and Vietnamese guidance have now had that read once; a second pair of eyes before learners see them is still worth it. |
| WRT-03 | Writing Workspace Foundation | P1 | **Done** | WRT-01 (Done), WRT-02 (Done) | FE | Current/Web | Editor, timer, live word count, prompt display, local-first autosave/draft persistence — same bootstrap pattern Reading itself used. **Delivered** as `/writing` (list) and `/writing/[promptId]` (workspace), reading only from the `WRT-02` registry; unknown or unpublished ids 404, like `/reading/[testId]`. **Workspace** uses Focused-Practice chrome, not `ProductShell`: a sticky top bar with timer, live word count and save state; prompt, instruction and — for Task 1 — the chart rendered from data on the left; the editor on the right; a collapsible "Đề này yêu cầu gì?" showing the prompt's §6.3 requirement checklist. A start panel offers **timed** (the real limit) or **untimed**; per `WRT-01` §4 the timed limit is soft — at 0:00 the timer turns red and counts overrun as `+m:ss quá giờ`, the editor stays open. Word count is shown as a fact, `231 / tối thiểu 250`, never as a verdict (§6.4). **Drafts** live in `storage/writing/writingDraftStorage.ts`, mirroring `attemptDraftStorage`: one per prompt under `ielts-water:writing-draft:{promptId}`, a change event, malformed values removed on read, `elapsedSeconds` accumulated across sittings so time away from the page does not count. Text autosaves 600 ms after the last keystroke; elapsed persists every 10 s and on leave. The list page shows `Bản nháp · N từ` on any prompt with saved work. `lib/writing/wordCount.ts` is pure (tokens with a letter or digit; hyphenated and numeric count as one) so `WRT-05` reuses it. **Charts**: `WritingChart.tsx` renders `LINE_GRAPH` and `BAR_CHART` as plain SVG and `TABLE` as an HTML table — no charting dependency, deterministic output. **Deliberately no submit**: submission, review and history are `WRT-04`, and a button leading nowhere would break the Product Truth Principle; the editor carries a one-line note saying so. The Writing destination stays `comingSoon` until `WRT-04` makes the loop complete. Verified in a real browser on both routes: start panel → timed start at 20:00 → live count → autosave to storage → reload resumes text and no start panel → list shows the draft badge → seeded overrun renders red and the editor stays enabled → line/bar SVG and table render → Task 2 shows no chart → requirements toggle → unknown id 404. Timer measured against wall clock under idle, continuous typing and type-pause rhythms: 8 s → 8 s each. One design fault fixed before shipping — the tick interval depended on the draft object, which every autosave replaces; it now depends on whether a sitting exists. `tsc`, lint ratchet (a `react-hooks/refs` error caught and fixed) and `next build` clean. |
| WRT-04 | Writing Submission, Review & History | P1 | Ready | WRT-03 (Done) | FE | Current/Web | Submit flow; Review screen showing the saved essay + the 4 IELTS criteria as a descriptive framework (never a fake numeric auto-score); learner self-review notes; submission history. |
| WRT-05 | Writing Objective Signals V1 | P1 | Blocked (WRT-04) | WRT-04 | FE | Current/Web | Genuinely objective/repeatable only: word count, time spent, paragraph count, repeated words/phrases. |
| WRT-06 | Writing Heuristic Advisories | P2 | Blocked (WRT-05) | WRT-05 | FE | Current/Web | Prompt coverage, structural completeness — phrased as *"You may want to review…"*, never *"You failed to…"*. |
| WRT-07 | Writing → Backend Persistence | P1 | Blocked (ACC-01, BE-03, WRT-04) | ACC-01, BE-03, WRT-04 | FE + BE | Web+API | Durable, cross-device submissions/drafts. |
| WRT-08 | Writing Revision Workflow | P3 | Later | WRT-04 | FE | Current/Web | Compare-with-previous-draft view. Stretch. |
| WRT-09 | Human Review Readiness Exploration | P3 | Later | WRT-04 | Architecture + Product / Docs | TBD | Planning-level only — explore what a future lightweight teacher-review surface would need. No schema, no UI built now. |

### F. Listening

| ID | Task | Priority | Status | Dependencies | Surface | Likely Repo | Scope & Definition of Done |
|---|---|---|---|---|---|---|---|
| LST-01 | Listening MVP Definition | P2 | Ready | None | Product / Docs | TBD | Confirm the simple `Audio → Questions → Answers → Score → Review` scope. Explicitly no AI. Deliberately smaller than Reading. |
| LST-02 | Audio Player & Playback Rules by Mode | P2 | Blocked (LST-01) | LST-01 | FE | Current/Web | Playback state + Study/Practice/Exam-specific rules (e.g. limited replays in Exam). |
| LST-03 | Listening Question Rendering + Scoring | P2 | Blocked (LST-01, LST-02) | LST-01, LST-02 | FE + BE | Web+API | Reuse Reading's question-type renderer patterns where the interaction is the same. |
| LST-04 | Listening Transcript & Post-Submit Review | P3 | Later | LST-03 | FE | Current/Web | Transcript policy + post-submit evidence review. |
| LST-05 | Listening Real Content Pack & Provenance Review | P2 | Blocked (LST-01, CNT-01) | LST-01, CNT-01 | Content | TBD | Unlike Reading's text, real audio raises an actual licensing question. Decide a compliant sourcing strategy before any Listening lesson ships. Feeds `CNT-01`'s provenance matrix as the Listening row. |
| LST-06 | Media Asset Storage & Delivery Strategy | P2 | Ready | None | Architecture + DevOps | Cross-repo | Object-storage/CDN-style direction for audio and future media, without picking a vendor yet. Cross-cutting — relevant to any future media asset, not only Listening. |
| LST-07 | Listening Attempt & History Persistence | P2 | Blocked (LST-03) | LST-03 | FE + BE | Web+API | Listening attempt/submission record and a learner history view, structured to reuse the same shared attempt/history conventions as Reading rather than forcing Reading-specific semantics. Starts local-first, same bootstrap pattern as `RD-01`/`WRT-04`; cross-device durability follows the same `BE-03` persistence pattern once available — not a hard blocker on this task's local-first scope. DoD: a Listening attempt is recorded with reusable structure; a history view lists past attempts. |

### G. Speaking

*Direction preserved: `Teacher availability → booking → external meeting URL → session → teacher rubric feedback → learner history`. No proprietary WebRTC. No AI examiner. Advanced pronunciation/fluency AI stays experimental.*

| ID | Task | Priority | Status | Dependencies | Surface | Likely Repo | Scope & Definition of Done |
|---|---|---|---|---|---|---|---|
| SPK-01 | Speaking Product Model Definition | P3 | Later | None | Product / Docs | TBD | Booking-based model only. Not an AI examiner, not an in-house WebRTC platform. |
| SPK-03 | Booking Core Flow | P3 | Later | SPK-01, TCH-03, ACC-01, BE-03 | FE + BE | Web+API | Timezone-aware booking against `TCH-03` availability; booking status field (booked/completed/cancelled/no-show); external meeting URL attached at booking time. |
| SPK-04 | Booking Lifecycle — Reschedule & Cancellation | P3 | Later | SPK-03 | FE + BE | Web+API | |
| SPK-05 | Speaking Rubric & Teacher Feedback Capture | P3 | Later | SPK-03 | FE + BE | Web+API | Teacher-facing capture of IELTS Speaking rubric feedback after a session, visible to the learner. Single coherent end-to-end Speaking feedback deliverable. |
| SPK-06 | Speaking Session Reminders & Confirmations | P3 | Later | SPK-03, MSG-01 | BE | API | |
| SPK-07 | Learner Speaking History | P3 | Later | SPK-05 | FE | Current/Web | |

**Note:** `SPK-02` (Teacher Profile & Availability) has been removed — it duplicated `TCH-03`. Speaking availability is now owned solely by `TCH-03` under Teacher Experience. `SPK-03`'s dependency on it has been replaced with a direct dependency on `TCH-03`. `TCH-06` (Speaking Rubric Feedback Entry, formerly under Teacher Experience) has also been removed — it duplicated this table's `SPK-05`, which is now the single coherent Speaking-feedback deliverable. IDs were not renumbered to minimize churn to existing cross-references.

### H. Progress & Learning Analytics

*Sequence preserved: `collect → normalize → aggregate → explain → recommend`. Progress MVP must use real data. Never fabricate analytics.*

| ID | Task | Priority | Status | Dependencies | Surface | Likely Repo | Scope & Definition of Done |
|---|---|---|---|---|---|---|---|
| PROG-01 | Learning Event Taxonomy & Instrumentation | P1 | Ready | None | FE + BE | Web+API | Turn the named-but-uncoded event list in `CLAUDE.md`/`AGENTS.md` into real instrumentation. |
| PROG-02 | Progress MVP (modest) | P2 | Blocked (PROG-01, RD-01, VOC-04, WRT-07) | PROG-01, RD-01, VOC-04, WRT-07 | FE + BE | Web+API | Recent attempts, basic accuracy, vocabulary activity, Writing submission count — deliberately small, built only on real data. |
| PROG-03 | Weakness Detection & Recommendation Engine | P3 | Later | PROG-02 | BE + AI | API | Explicitly future — no fake analytics. |

### I. AI Services

*Boundary preserved: `Web/TS → Application Backend/API → AI Service → Model/Provider`. The AI service may later use Python, but the contract stays language-independent. Do not build ahead of a concrete Writing use case.*

| ID | Task | Priority | Status | Dependencies | Surface | Likely Repo | Scope & Definition of Done |
|---|---|---|---|---|---|---|---|
| AI-01 | AI Service Boundary & Contract Definition | P2 | Later (condition: gated on a concrete Writing AI use case existing — not currently triggered, not a task dependency) | None | Architecture | Cross-repo | Define the boundary conceptually before any implementation, and only once a real need exists. |
| AI-02 | Model/Provider Abstraction, Timeout/Fallback/Logging | P3 | Later | AI-01 | AI | AI | |
| AI-03 | Writing AI Feedback Experiment | P3 | Later | AI-01, AI-02 | AI | AI | Experimental only — see Section 9. |

### J. Mobile & Cross-device

*No native mobile implementation task exists in near-term execution. Windows development is not an architectural conflict with future iPhone support — native iOS build/sign/test tooling may later require macOS/Xcode, but that is a future tooling concern, not a present architecture blocker.*

| ID | Task | Priority | Status | Dependencies | Surface | Likely Repo | Scope & Definition of Done |
|---|---|---|---|---|---|---|---|
| MOB-01 | Responsive Web Completeness Pass | P2 | Ready | None | FE | Current/Web | Reading/Vocabulary/Writing usable at phone widths — not a native app. Most valuable once those surfaces exist; not gated on any specific task. |
| MOB-02 | Cross-Device Auth & Contract Compatibility Check | P1 | Blocked (PLAT-02, ACC-01) | PLAT-02, ACC-01 | Architecture | Cross-repo | Review that token/auth and contract decisions don't block a future native client. A review task, not a build task. |

### K. Messaging & Notifications

*One shared capability, not several feature-specific hacks: transactional email (verification, reset), in-app reminders, future Speaking booking messages, future browser/mobile push.*

| ID | Task | Priority | Status | Dependencies | Surface | Likely Repo | Scope & Definition of Done |
|---|---|---|---|---|---|---|---|
| MSG-01 | Transactional Email Provider & Templates Foundation | P1 | Blocked (ACC-01) | ACC-01 | BE | API | Pick a provider, wire basic templates (verification, reset). Must land before `DEP-02` (production) at the latest. |
| MSG-02 | Speaking Booking Transactional Messages | P3 | Later | MSG-01, SPK-03 | BE | API | Confirmation, reschedule, cancellation emails. |
| NOTIF-01 | Shared Notification Architecture Definition | P2 | Blocked (ACC-01) | ACC-01 | Architecture + FE + BE | Web+API | One shared system (preference model: frequency/time/snooze; in-app first). |
| NOTIF-02 | Vocabulary Review Due Reminders | P2 | Blocked (NOTIF-01, VOC-02) | NOTIF-01, VOC-02 | FE + BE | Web+API | First real consumer of `NOTIF-01`, in-app only. |

### L. Backend & Data Platform

| ID | Task | Priority | Status | Dependencies | Surface | Likely Repo | Scope & Definition of Done |
|---|---|---|---|---|---|---|---|
| BE-01 | Backend Stack & Development Environment Foundation | **P0** | **Done** | PLAT-01 (Done) | Architecture + BE | API | Choose stack/DB, stand up a dev environment. **Explicitly excludes production hosting** — that decision moves to `DEP-01`, decided closer to when it's actually needed. **Delivered** across `apps/api`: NestJS 12.0.1 (Express adapter, Node 24, CommonJS) at `/api/v1`, the PLAT-02 error envelope via a global exception filter, a liveness-only `GET /api/v1/health`, Zod-validated env config (`NODE_ENV`/`PORT`/`DATABASE_URL`, fail-fast, no silent defaults), and a Prisma 7.10.0 ORM foundation — model-less schema, generated client, `@prisma/adapter-pg` driver adapter, a lazy `PrismaService` that constructs at boot and never `$connect()`s until a real query runs. Local PostgreSQL 16 ships as a `docker compose` file (`127.0.0.1:55432` → container `5432`, chosen to avoid the native PostgreSQL already on 5432/5433; explicitly not production infrastructure). `npm run db:check` is the real connectivity proof (`.env` → Zod → `ConfigService` → `PrismaPg` → generated client → PostgreSQL, `SELECT 1`) — deliberately separate from `/health`, which never touches the database. CI gained an independent `apps/api` job (Prisma generate → typecheck → lint → build → e2e) needing no live database (placeholder `DATABASE_URL`), alongside `apps/web`'s unchanged job. Zero business models, zero migrations, zero endpoints beyond liveness — `BE-02` owns the real Core Data Model. Known dependency findings, recorded rather than force-fixed: root `overrides` pins `multer` and `mysql2` to their already-patched versions (Prisma's own bundled pins predate the patches); the remaining `npm audit` findings are the previously-investigated Prisma `deepmerge-ts` issue (no safe non-major fix exists yet) plus the pre-existing `next`/`postcss`/`sharp` findings from `apps/web` — none newly introduced, `npm audit fix --force` never run. Developer setup documented in `apps/api/README.md`. |
| BE-02 | Core Data Model V1 | **P0** | **Done** | BE-01 (Done), PLAT-02 (Done) | BE | API | Deliberately scoped to: identity + role (LEARNER/TEACHER/ADMIN, default LEARNER), Reading attempts/drafts, Vocabulary, Writing drafts/submissions. Does **not** immediately migrate every Assist-unlock/annotation/UI-preference field. Reserves the minimal content-reference field(s) that `CNT-02` will specify in full. **Delivered** in `apps/api/prisma/schema.prisma` with the project's first migration (`20260914040216_core_data_model_v1`: 7 tables, 9 enums, 11 indexes, 6 FKs), recorded in `docs/architecture/be-02-core-data-model.md`. Seven models: `User` (email, `role` default LEARNER), `Attempt` + `AttemptResponse` for every skill discriminated by `skill` — a Writing submission is an attempt with one `ESSAY` response per `WRT-01` §7, a draft is `IN_PROGRESS` with a skill-owned `draftState` JSON cleared on submit — and the `VOC-03` four: `VocabularyItem` (shared identity, `normalizedTerm @unique`), `SavedVocabularyItem` (learner-owned, carries the `VOC-02` schedule), `VocabularyProvenance` (per skill, location payload opaque), `VocabularyReviewLog`. IDs are UUIDv7 generated by the client, not a DB default; `lessonId`/`entryId`/`questionId` are content references with no FK; `contentVersion` is reserved for `CNT-02`; enums are `SCREAMING_SNAKE` and identical to `learning.types.ts`. Cascade on user delete; restrict on deleting a still-saved word. Verified two ways: `test/data-model.e2e-spec.ts` in CI (no DB — 7 delegates, 9 enums with the exact `apps/web` values; e2e now 14 tests) and `npm run db:model-check` against the Compose Postgres (16 checks — UUIDv7, both uniqueness constraints refusing duplicates, restrict, cascade; fixtures deleted, no rows left). Not here, by design and by task: credentials (`ACC-01`), annotations/assist/preferences (`BE-05`), draft uniqueness and reconciliation (`BE-04`), sync endpoints and normalisation (`VOC-04`), any endpoint (`BE-03`). |
| BE-03 | CRUD/API Endpoints for Core Domains | P1 | Ready | BE-02 (Done) | BE | API | |
| BE-04 | Local→Backend Migration & Fallback Strategy | P1 | Blocked (BE-03) | BE-03 | FE + BE | Web+API | Safe migration path + recovery behavior, feeds `ACC-03`. |
| BE-05 | Secondary Domain Persistence | P3 | Later | BE-04 | BE | API | Assist-unlock detail, annotations, misc UI preferences — explicitly not P0/P1. |

### M. Deployment / DevOps

| ID | Task | Priority | Status | Dependencies | Surface | Likely Repo | Scope & Definition of Done |
|---|---|---|---|---|---|---|---|
| DEP-01 | Staging Environment | P1 | Blocked (BE-01, BE-02) | BE-01, BE-02 | DevOps | Cross-repo | Environment/secrets setup. **This is where the production hosting choice actually gets decided**, deliberately deferred out of `BE-01`. |
| DEP-02 | Production Deployment + Smoke/Regression Checks | P1 | Blocked (DEP-01) | DEP-01 | DevOps | Cross-repo | |
| DEP-03 | Minimal CI (build/typecheck on push) | P2 | **Done** | None | DevOps | Cross-repo | Not a full pipeline — a safety net. **Independent of the DEP-01→DEP-02 chain**: does not require staging or production to exist first. **Delivered** as `.github/workflows/ci.yml`, running on every push and pull request to `main`: typecheck (`tsc --noEmit`) → lint → build (`next build`), Node 24, npm cache keyed on `apps/web/package-lock.json`, superseded runs cancelled. Per `PLAT-01` the workspace root does not exist yet (Stage 1 arrives with `BE-01`), so the job runs **per application** from `apps/web` and assumes no root `package.json`; adding `apps/api` later means copying the job and adding a baseline entry. The previously reported ESLint failures were **not** fixed here — they are Reading-lane work, and blocking on zero would have made `DEP-03` undeliverable until someone else’s cleanup landed, while advisory-only lint would have been ignored. Instead `.github/scripts/eslint-ratchet.mjs` compares the error count against `.github/eslint-baseline.json` (currently 8 for `apps/web`) and fails **both** when the count rises (a new error was introduced) and when it drops (errors were fixed — lower the baseline). The ratchet becomes a plain clean-lint gate the moment the baseline reaches 0. Verified locally on all four paths: at baseline (pass), above (fail), below (fail with the instruction to lower it), and unknown app (exit 2); `npm ci` lockfile sync, workflow YAML and the full typecheck → lint → build sequence all confirmed before merge. |
| DEP-04 | Backups/Recovery & Basic Monitoring | P2 | Blocked (DEP-02) | DEP-02 | DevOps | Cross-repo | |

### N. Testing, Security & Quality

| ID | Task | Priority | Status | Dependencies | Surface | Likely Repo | Scope & Definition of Done |
|---|---|---|---|---|---|---|---|
| QA-01 | Reading Regression Checklist Formalization | P2 | Existing / Needs Audit | None | Product / Docs | Current/Web | Turn the informal per-PR QA-checklist habit already visible in commit history into a repeatable checklist. |
| QA-02 | Auth/Backend Security Basics | P1 | Blocked (ACC-01, BE-01) | ACC-01, BE-01 | BE | API | Server-side input validation on all endpoints, secrets via environment config never committed, basic rate limiting on auth endpoints. |
| QA-03 | Cross-Skill Functional/UX Evaluation Pass | P1 | Blocked (WRT-04, VOC-01) | WRT-04, VOC-01 | FE + BE | Web+API | The thesis evaluation-evidence deliverable, covering Reading + Vocabulary + Writing. |
| QA-04 | Accessibility & Resilience Pass | P2 | Ready | None | FE | Current/Web | Error handling/state recovery, basic a11y. Incremental — most useful once relevant features exist, not gated on any specific task. |
| QA-05 | Data Ownership & Access-Control Verification Pass | P1 | Blocked (ACC-09, BE-03) | ACC-09, BE-03 | BE | API | Confirm a learner only reaches their own attempts/vocab/essays; a teacher only reaches records legitimately routed to them; admin actions are role-gated. DoD: a documented manual test matrix. |

### O. Documentation & Project Operations

| ID | Task | Priority | Status | Dependencies | Surface | Likely Repo | Scope & Definition of Done |
|---|---|---|---|---|---|---|---|
| DOC-01 | Shared Master Backlog Document | P1 | **Done** | None | Product / Docs | Current/Web | This document — owner review approved. |
| DOC-02 | Root README Refresh | P1 | **Done** | None | Product / Docs | Current/Web | Current state, how to run, where things live. **Delivered** as a root `README.md` — the repository had none at all, only `create-next-app` boilerplate at `apps/web/README.md`. Covers what actually runs today (every live route, the six shipped Reading lessons, and the fact that there is no backend or account system — all learner data is `localStorage`), how to run and check it, the `apps/*` layout with `PLAT-01`’s reason there is no workspace root yet, the lesson-data-not-components rule, an index of the decision records with the two rules that bite earliest (authored IDs are not database IDs; the backend stack is decided, not open), the lane split and branch/PR workflow including why branching from a stale `main` duplicated work once, and how the `DEP-03` lint ratchet fails in both directions. `apps/web/README.md` was replaced in the same change: the boilerplate told a reader to edit `app/page.tsx` and deploy on Vercel, which is wrong on both counts and pre-empts `DEP-01`. It now documents this app specifically — commands, directory map, the `localStorage`-only consequences worth knowing while developing, how to add a lesson, and the manual Reading check from `AGENTS.md`. |
| DOC-03 | `docs/roadmap/` Internal Mirror | P1 | Ready | None | Product / Docs | Current/Web | A lightweight internal reference to the approved 14-week plan — not the formal Word/Excel submission. |
| DOC-04 | Architecture Docs Upkeep | P2 | Existing / Needs Audit | None | Product / Docs | Current/Web | Extend `docs/architecture/` and `docs/product/` as Vocabulary/Writing/Backend land. Continuous — not gated on any specific task. |
| DOC-05 | Evidence Log for Reporting | P1 | Existing / Needs Audit | None | Product / Docs | Current/Web | Git history already serves this informally; formalize a weekly branch/PR/commit trail for internship reporting. Continuous — not gated on any specific task. |
| DOC-06 | Minimal Legal/Compliance Surface | P1 | Blocked (ACC-01) | ACC-01 | Product / Docs + FE | Current/Web | Plain-language Terms of Service + Privacy Notice: what data is collected and why. Must exist before `DEP-02` (production, real accounts). |

### P. Teacher Experience

*Near-term architecture is limited to `TCH-01`/`TCH-03`; everything else is explicitly Later. No teacher marketplace.*

| ID | Task | Priority | Status | Dependencies | Surface | Likely Repo | Scope & Definition of Done |
|---|---|---|---|---|---|---|---|
| TCH-01 | Teacher Role Activation & Minimal Profile | P2 | Blocked (ACC-09) | ACC-09 | FE + BE | Web+API | Name, bio, skill(s) supported. Near-term architecture — cheap, unblocks the rest of this group. |
| TCH-02 | Teacher Dashboard Shell | P3 | Later | TCH-01 (plus at least one real feed — e.g. `TCH-04` or `TCH-05` — to justify building this) | FE | Current/Web | |
| TCH-03 | Teacher Availability & Time Slots | P3 | Later | TCH-01 | FE + BE | Web+API | Covers teacher availability/time-slot management, including for Speaking sessions — the sole owner of this responsibility. Feeds `SPK-03`. |
| TCH-04 | Writing Teacher Review Queue & Feedback | P3 | Later | WRT-04, WRT-07, WRT-09, ACC-09 | FE + BE | Web+API | The concrete later-implementation counterpart to `WRT-09`'s architecture-only exploration. Not built until real submission volume justifies it. |
| TCH-05 | Speaking Booking Management (teacher view) | P3 | Later | SPK-03 | FE | Current/Web | |
| TCH-07 | Teacher Notifications | P3 | Later | MSG-01, TCH-04, TCH-05 | BE | API | |

**Note:** `TCH-06` has been removed — see Speaking (`SPK-05`) for the consolidated Speaking-feedback deliverable. `TCH-06`'s ID is retired, not reused, to avoid confusing historical references.

### Q. Admin & Operations

*Narrow and IELTS-Water-specific: users/teachers/content/roles for this product. No inventory, orders, or payment concepts.*

| ID | Task | Priority | Status | Dependencies | Surface | Likely Repo | Scope & Definition of Done |
|---|---|---|---|---|---|---|---|
| ADM-01 | Admin Role Bootstrap & Minimal Console Shell | P2 | Blocked (ACC-09) | ACC-09 | FE + BE | Web+API | A route only ADMIN can reach. No feature beyond the shell yet. |
| ADM-02 | User & Teacher Management | P2 | Blocked (ADM-01, ACC-08) | ADM-01, ACC-08 | FE + BE | Web+API | View list, change role/status, deactivate/lock an account. |
| ADM-04 | Basic Operational Dashboard | P3 | Later | BE-03, PROG-01 | FE + BE | Web+API | Operational counts — not analytics dressed up as a dashboard. |
| ADM-05 | Reports/Issues Intake | P3 | Later | ADM-01 | FE + BE | Web+API | Home for the "report wrong answer/evidence" idea already named future in `AGENTS.md`. |
| ADM-06 | Audit Trail for Sensitive Admin Actions | P2 | Blocked (ADM-02) | ADM-02 | BE | API | Who changed a role / deactivated an account / edited content, and when. Ships alongside `ADM-02`. |

**Note:** `ADM-03` (Content Management Surface) has been removed — it duplicated `CNT-05`. Content editing/CMS-lite ownership stays entirely under Content Authoring & Management; no genuinely admin-specific responsibility remained once the overlap was resolved, so no replacement task was invented.

### R. Content Authoring & Management

*Distinct from a future CMS. `CNT-04`/`CNT-05` remain explicitly Later.*

| ID | Task | Priority | Status | Dependencies | Surface | Likely Repo | Scope & Definition of Done |
|---|---|---|---|---|---|---|---|
| CNT-01 | Content Authoring & Provenance Decision Matrix | P1 | Ready | None | Product / Docs | TBD | Per content type (Reading lessons, Vocabulary packs, Writing prompts, Listening audio/transcripts/questions): what stays developer-authored vs. eventually Teacher/Admin-editable, and confirm provenance/licensing is clean. |
| CNT-02 | Content Identity & Version Reference Strategy | P1 | Blocked (CNT-01) | CNT-01 | Architecture | Cross-repo | Stable content IDs, revision/version identifier, attempt/submission linkage, behavior when current content changes after attempts already reference it. **Informs, but does not hard-block, `BE-02`** — `BE-02` reserves a minimal reference field; this task supplies the full strategy, ideally in the same wave. |
| CNT-03 | Content Validation/Readiness Generalization | P2 | Blocked (CNT-01, WRT-02, LST-01) | CNT-01, WRT-02, LST-01 | FE + BE | Web+API | Extend the existing Reading readiness-scoring pattern to Writing prompts and Listening lessons. |
| CNT-04 | Content Versioning & Publish/Draft Status | P3 | Later | CNT-03 | Content | TBD | Git already serves as versioning today; doesn't earn its keep until `CNT-05` exists. |
| CNT-05 | Teacher/Admin Content Editing UI | P3 | Later | CNT-01, ACC-09, TCH-01, ADM-01 | FE + BE | Web+API | The actual CMS-lite. Not built until `CNT-01`'s decision says a content type should move off developer-only authoring. Absorbs the content-editing responsibility formerly duplicated in `ADM-03` (removed). |

---

## 7. Dependency Overview

Some dependencies below are hard technical blockers; a few (noted inline) are product-sequencing preferences rather than strict technical requirements — those are called out explicitly rather than silently treated the same as a hard block.

```text
PLAT-01 (Done) → PLAT-02 (Done) ┬──────────────────────────────┐
   │                            │                              │
   ▼                            ▼                              ▼
 BE-01 → BE-02 → BE-03 → BE-04  MOB-02 (compat check)      CNT-02 (informs, doesn't block)
   │        │        │
   │        │        └────► ACC-03 (local claim)
   │        │
   │        └────► ACC-01 → ACC-02, ACC-08, ACC-09 → TCH-01, ADM-01
   │                  │
   │                  ├──► MSG-01 → ACC-04, ACC-05, MSG-02, SPK-06
   │                  ├──► RD-01, VOC-04, WRT-07 (persistence)
   │                  ├──► NOTIF-01 → NOTIF-02, VOC-05, ACC-10
   │                  ├──► QA-02, QA-05
   │                  └──► DOC-06 (legal, before DEP-02)
   │
   └──► DEP-01 → DEP-02 → DEP-04

DEP-03 (Minimal CI) — independent, no dependency, can start anytime

RD-02 (Done) → VOC-01 (Done) → VOC-02 (Done) → VOC-05 (still blocked on NOTIF-01)
VOC-03 (Done — DEC-006, cross-skill vocabulary architecture boundary) → VOC-04 (Blocked — ACC-01, BE-03)
(VOC-03 ran independently of RD-02, per Section 8 — historical note, no longer a live sequencing question now that RD-02 is Done)

RD-06 (Done — delivered as full question-side My Lexicon coverage)
  → RD-07 (Done — Review Study Help redesign, `3c97087`)
  → RD-08, RD-09, RD-11 (Done — Reading refinement queue)
  → RD-12 (Done — legacy Study Assist surface retired, `a81fb55`)
RD-10 (Done — independent integrity/navigation fixes, `6213ce5`)
(RD-06 and RD-07 were both independent of VOC-03 and did not block or get blocked by it.)

Reading historical execution sequence after RD-12 (chronological merge order, not a
formal blocking chain — non-blocking unless a task row's own Dependencies column says
otherwise):
- RD-13 — Done
- RD-14 — Done, audit-only
- RD-15 — Done
- RD-16 — Done
- RD-17 — Done
- RD-18 — Done
- RD-19 — Done
- RD-20 — Done, audit-only

LI-01A — Done; actual dependency: `RD-07` (per its table row, not `RD-12`/`RD-20`).

RD-21 (Done — PR #48, merged to main) → RD-22 (Done — PR #50, merged to main;
  RD-21's Teacher-Lexicon "no match" state to fall back from now exists; RD-22A
  (the server-side translation boundary), its hardening pass, RD-22B (the
  learner flow), and RD-22C (integrated QA) are all delivered — owner product
  review has passed)
RD-21 → VOC-06 (product-sequencing preference, not a hard blocker — VOC-06's hard
  dependency is VOC-02, already Done) → VOC-07 (product-sequencing preference only)
(RD-21/RD-22/VOC-06/VOC-07 registered 2026-09-14 from `docs/product/reading-vocabulary-loop-v1.md`;
  RD-21 is now Done, RD-22 is now Done as well (PR #50, merged to main) —
  VOC-06/VOC-07 remain unclaimed, and none block anything outside this group.)
VOC-08 (Done) → VOC-10 (In Progress — @duyminhluong02082004, branch
  voc-10/vocabulary-library-v1; not a continuation of VOC-06, see VOC-10's own row;
  Decision Gate A's policy is now locked, its algorithm is not — see VOC-10's row)

WRT-01 → WRT-02 → WRT-03 → WRT-04 → WRT-05 → WRT-06
                              │
                              └──► WRT-07 (needs ACC-01, BE-03 too)
                              └──► WRT-09 (exploration only) → TCH-04 (later, real)

LST-01 → LST-02 → LST-03 → LST-07 (attempt/history persistence; cross-device
                                    durability follows BE-03, same as Reading/Vocab/Writing)

CNT-01 → CNT-02 (informs BE-02) → CNT-03 → CNT-04 → CNT-05
       → LST-05 (Listening provenance row)

PROG-01 → PROG-02 (needs RD-01 + VOC-04 + WRT-07 too) → PROG-03

ACC-09 → TCH-01 → TCH-02/03 → SPK-* → TCH-05/07
ACC-09 → ADM-01 → ADM-02 → ADM-06
```

**Specific chains, as requested:**
- **Account → Role → Teacher/Admin**: `ACC-01` (identity, carries the role field from `BE-02`) → `ACC-09` (enforcement) → `TCH-01`/`ADM-01` (the first surfaces that actually check role).
- **Account → Email verification/reset**: `ACC-01` → `MSG-01` (email capability) → `ACC-04`, `ACC-05`.
- **Content model → Admin/Teacher authoring**: `CNT-01` (decision + provenance) → `CNT-02` (identity/versioning, informs `BE-02`) → `CNT-05` (editing UI, needs `ACC-09` + `TCH-01`/`ADM-01`).
- **Speaking → Teacher availability → Booking → Notifications → Feedback**: `TCH-01` → `TCH-03` (Speaking availability, sole owner after consolidation) → `SPK-03` → `SPK-04` (reschedule/cancel) + `SPK-06` (reminders, needs `MSG-01`) → `SPK-05` (feedback, sole owner after consolidation) → `SPK-07`/`TCH-05` (history).
- **Writing submission → optional human review**: `WRT-04` (local-first submission) → `WRT-09` (near-term exploration, no schema/UI) → `TCH-04` (later, concrete, only once role infra + real volume justify it).

## 8. Current Execution Waves

Waves, not a ten-week sequential schedule. Lanes inside a wave run in parallel — nothing here implies a false sequential dependency, and nothing here is a calendar commitment.

| Wave | Lane A | Lane B |
|---|---|---|
| **Wave 1 — Close the current learning loop** | `VOC-03` Vocabulary cross-skill/data-model audit — **Done** (`DEC-006`); ran independently of Lane B | `RD-02` Manual Selection to Lexicon Phase 2 — **Done** |
| *then* | `VOC-01` Standalone Vocabulary destination — **Done**; `VOC-02` Vocabulary Review Queue V1 — **Done** | `RD-06` Post-Submit Vocabulary Capture Toggle & Persistent Annotations — **Done** (delivered as full question-side My Lexicon coverage); `RD-07` Review Study Help redesign — **Done** (Task #2, `3c97087`); `RD-08`/`RD-09`/`RD-10`/`RD-11`/`RD-12` Reading polish, refinement, integrity and legacy-surface retirement — **Done** |
| **Wave 2 — Lock platform foundations** | Architecture/Backend lane: `PLAT-01` — **Done** → `PLAT-02` — **Done** → `BE-01` — **Done** | Writing planning lane: `WRT-01` — **Done** → `WRT-02` — **Done** → `WRT-03` — **Done** → `WRT-04` — **Ready** — overlaps Lane A |
| **Wave 3 — First real backend / Writing builds** | Backend lane: `BE-02` | Writing lane: `WRT-02` → `WRT-03` — overlaps Lane A |

**Immediately following, by dependency reality — not a separate numbered wave:** once Wave 2/3 land, `ACC-01` (identity/auth) becomes buildable, and `RD-01`/`VOC-04`/`WRT-07` (persistence migrations) follow immediately behind it — auth and persistence are not pushed to the end of the roadmap, they are the natural next step the dependency graph produces.

## 9. Future / Experimental

Explicitly isolated — should not distract current implementation:

- Exact automated Writing Band scoring (numeric, official-sounding)
- Advanced Writing AI feedback beyond `WRT-05`/`WRT-06`
- AI Speaking examiner / automated pronunciation-fluency scoring
- A proprietary video-call/WebRTC platform for Speaking
- Native mobile app (iOS/Android)
- Actual push-notification delivery, mobile or browser
- Advanced personalization / recommendation engine (`PROG-03`) — including a future idea surfaced while building `RD-07`: retained Assist/help-usage signals (e.g. repeated Paragraph Gist use suggesting main-idea difficulty, Question Language Help use suggesting wording difficulty, Sentence Help use suggesting sentence-comprehension difficulty) could one day feed learner diagnostics. Explicitly future exploration, not a current implementation commitment — no analytics are designed or scheduled now.
- A teacher marketplace or full teacher-management system
- Writing revision-diff / AI-assisted rewrite suggestions (`WRT-08`)
- Speaking booking build-out beyond the concept definition (`SPK-03`–`SPK-07`)
- Community/teacher-verification workflows (comments, multi-user report/verify)
- Full CMS publish/version history (`CNT-04`, `CNT-05`)

## 10. Deferred Product / Architecture Decisions

Deliberately open, revisited only when their relevant milestone requires them:

- Backend framework and database technology — **no longer open**: `DEC-003` (PostgreSQL as canonical system of record) and `DEC-004` (Node + TypeScript + NestJS modular monolith) were approved 25/08/2026 and are recorded in `docs/architecture/plat-01-repository-runtime-topology-decision.md`. `BE-01` now implements them rather than deciding them. The ORM (currently Prisma) remains a replaceable preference, not a decision
- Production hosting/deployment architecture specifics (pending `DEP-01`)
- AI provider/model choice (pending `AI-01` and a concrete triggering use case)
- Dedicated mobile technology and timing (explicitly not near-term; see `J. Mobile & Cross-device`)
- Exact UI language/localization policy (already deferred in Product Architecture V1)
- Exact design palette and semantic accent colors (already deferred in Product Architecture V1)
- Official IELTS Water logo integration — pending the finalized asset/timing; not scheduled and not to be marked done until it lands
- **Payment / Subscription model** — not created as a task anywhere in this backlog. Speaking may someday involve paid teacher sessions, but the business model is not decided. Mentioned here only, deliberately not modeled as work.

**Standing clarification (not a task):** Windows-based development is not an architectural conflict with future iPhone/iOS support. Native iOS build/sign/test tooling may eventually require macOS/Xcode, but that is a future implementation/tooling concern, not a present architecture blocker — nothing about deciding `PLAT-01`/`PLAT-02` on Windows forecloses a future iOS client.
