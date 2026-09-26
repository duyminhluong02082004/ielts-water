# IELTS Water — V5 Working Thesis Roadmap (15 Weeks)

> **Working Thesis Roadmap — pending confirmation against official graduation-thesis documents.**
>
> This is a mirror of a live planning spreadsheet the team edits directly, not the plan itself. It is generated from `ielts_water_thesis_roadmap_v5_15week.xlsx` (created 25/09/2026 by @duyminhluong02082004; mirrored 26/09/2026), which lives on the team Drive, not in this repository. **It does not replace, edit, or supersede the signed internship plan** — see [`README.md`](./README.md) for that document and for what "approved" does and does not mean here.

If this file and the live spreadsheet ever disagree, the spreadsheet is current; re-mirror rather than hand-edit this file.

## 1. Status and planning basis

- **Record 1.** No authoritative graduation-thesis scope document (đề cương khóa luận, phiếu đăng ký đề tài, faculty thesis schedule) was available when V5 was created. A search of D:\z0_ThucTap\ on 25/09/2026 found only internship (TTDN) documents and report templates.
- **Record 2.** The 15-week period 10/08/2026 → 22/11/2026 is a WORKING PLANNING ASSUMPTION based on the owner's current understanding, not a verified academic schedule.
- **Record 3.** Mobile/PWA is a TEAM-SELECTED THESIS EXTENSION. It is not described as, and must not be presented as, a university requirement.
- **Record 4.** Listening, Speaking and AI are outside the current working scope. This may be revised if official academic requirements later state otherwise.
- **Record 5.** V4 (ielts_water_gantt_roadmap_v4_internship_14week.xlsx, 18/08/2026) remains the historical signed internship roadmap and must never be rewritten by V5.

**Targets:** all P0 working on staging by **08/11/2026** · functional completion **12–15/11/2026** · **HARD FEATURE FREEZE 15/11/2026** · W15 is report/evaluation/demo/submission/contingency only — no new feature work.

**Lanes** (as the spreadsheet proposes them, derived from commit history — **proposals, not assignments**, per its own Basis sheet): Lane A = Reading/Vocabulary/Mobile work (@duyminhluong02082004); Lane B = backend/account/Writing/deployment/CI work (@itsmire).

## 2. Calendar

| Week | Start (Mon) | End (Sun) | Phase | Key milestones |
|---|---|---|---|---|
| W1 | 10/08/2026 | 16/08/2026 | History (actual) | Checkpoint audit + supervisor meeting (10/08) |
| W2 | 17/08/2026 | 23/08/2026 | History (actual) | Signed internship plan + v4 Gantt (18/08); master backlog created |
| W3 | 24/08/2026 | 30/08/2026 | History (actual) | Architecture decisions DEC-002..005 approved (25/08) |
| W4 | 31/08/2026 | 06/09/2026 | History (actual) | Vocabulary page + spaced-repetition review merged (04/09) |
| W5 | 07/09/2026 | 13/09/2026 | History (actual) | CI, README, API contract, Writing spec + prompt library |
| W6 | 14/09/2026 | 20/09/2026 | History (actual) | Backend stack + data model; Vocabulary Library V1 (20/09) |
| W7 | 21/09/2026 | 27/09/2026 | History (actual) | Evidence date 25/09: endpoints, full account suite, email foundation merged |
| W8 | 28/09/2026 | 04/10/2026 | Build | Owner decisions (Mon 28/09); staging attempt #1; VOC-04 server contract (isFavorite + API/service) |
| W9 | 05/10/2026 | 11/10/2026 | Build | Staging complete |
| W10 | 12/10/2026 | 18/10/2026 | Build | University progress form (15/10); first two-device vocab check target 18/10 |
| W11 | 19/10/2026 | 25/10/2026 | Build | MOBILE GATE — two-device vocabulary sync on staging, latest 25/10 |
| W12 | 26/10/2026 | 01/11/2026 | Build | PWA core; RD-01 done; tag staging build for internship demo (end 01/11) |
| W13 | 02/11/2026 | 08/11/2026 | Build | Internship final demo (02–06/11); ALL P0 WORKING ON STAGING by 08/11 |
| W14 | 09/11/2026 | 15/11/2026 | Final integration / FEATURE FREEZE | Production cutover; cross-device QA; HARD FEATURE FREEZE 15/11 |
| W15 | 16/11/2026 | 22/11/2026 | Report / demo / contingency ONLY | Evaluation analysis, final chapters, demo video, rehearsal, submission |

### Key dates

| Milestone | Date | Note |
|---|---|---|
| Evidence date (V5 created) | 25/09/2026 | Repository and roadmap sources audited on this date |
| University progress form due | 15/10/2026 | Owner-reported date |
| Mobile gate — target | 18/10/2026 | Two-device vocabulary review sync verified on staging |
| Mobile gate — latest | 25/10/2026 | If missed: cut P1 first, never PWA screens |
| Internship demo build tag | 01/11/2026 | Tag staging build for internship final demo (v4 W14 = 02–06/11) |
| ALL P0 WORKING ON STAGING | 08/11/2026 | End W13 |
| Functional completion — window start | 12/11/2026 | Production + integration + cross-device QA |
| HARD FEATURE FREEZE | 15/11/2026 | End W14 — release tag; hotfix-only afterwards |
| Working thesis period end | 22/11/2026 | End W15 (working assumption) |

## 3. History W1–W7 — actual delivered work

Recorded 25/09/2026. V5 did not exist while this work happened — these rows are a record of what shipped, not retroactive planning. See §7 for the week-by-week variance against the earlier 09/08 personal working plan.

| ID | Pillar | Task | Backlog ID | Priority | Lane/owner | Week | Status | % | Dependency | Completion criterion | Notes |
|---|---|---|---|---|---|---|---|---|---|---|---|
| H-01 | Reading | Reading integrity & discovery hardening: answer-scoring normalization, resume/timer/submission integrity, review navigation integrity, paragraph gists, sentence-breakdown integrity, post-submit review assist | (pre-backlog numbering) | HIST | A (@duyminhluong02082004, per git) | W1 | Done | 100% | — | Merged to main | Replaced the planned Practice Assist Phase 4 (CHANGED) |
| H-02 | Report / Evidence | Progress checkpoint audit (v1, v2_VI) + supervisor meeting preparation | DOC-05 (informal) | HIST | A (owner) | W1 | Done | 100% | — | Checkpoint workbooks produced | Personal/planning evidence, not academic |
| H-03 | Reading | Initial product surface redesign (Milestone 1) + Homepage; question language help | PLAT-03 (related) | HIST | A (per git) | W2 | Done | 100% | — | Merged to main |  |
| H-04 | Reading | Post-submit vocabulary capture, unified attempt lifecycle, complete 3-passage / 40-question exam, question-side My Lexicon capture | RD-02, RD-06 | HIST | A (per git) | W2 | Done | 100% | — | Merged to main |  |
| H-05 | Governance | Signed internship plan + v4 internship Gantt; master development backlog created | DOC-01 | HIST | A + B | W2 | Done | 100% | — | Signed 18/08; backlog merged 18/08 | Internship artifacts — preserved unchanged |
| H-06 | Reading | Review Study Help and hint/unlock polish, A−/A+ scaling, legacy assist retired, integrity fixes | RD-07..RD-15 | HIST | A (per git) | W3 | Done | 100% | — | Merged to main |  |
| H-07 | Backend / Account / Data | Repository/runtime topology and stack decisions approved (staged monorepo, PostgreSQL, NestJS, versioned REST) | PLAT-01 (DEC-002..005) | HIST | A + B | W3 | Done | 100% | — | Decision record approved |  |
| H-08 | Reading | Paragraph quick-collapse, unlock placement, mobile overflow polish, Study Mode Essential Pack | RD-16..RD-19 | HIST | A (per git) | W4 | Done | 100% | — | Merged to main |  |
| H-09 | Vocabulary | Standalone Vocabulary destination + spaced-repetition review queue; cross-skill vocabulary data-model decision | VOC-01, VOC-02, VOC-03 | HIST | A (per git; VOC-02 shared) | W4 | Done | 100% | — | Merged to main | Arrived ~2–3 weeks earlier than the 09/08 plan |
| H-10 | Deployment | Minimal CI (typecheck → lint → build) + lockfile fix | DEP-03 | HIST | B (per git) | W5 | Done | 100% | — | CI green on main |  |
| H-11 | Backend / Account / Data | Cross-client API contract & ID strategy; tracking model; root README | PLAT-02, GOV-01B, GOV-02, DOC-02 | HIST | B (per git; shared) | W5 | Done | 100% | — | Merged to main |  |
| H-12 | Writing | Writing MVP specification + prompt library | WRT-01, WRT-02 | HIST | B (per git) | W5 | Done | 100% | — | Merged to main | Writing was not in the 09/08 thesis plan (CHANGED) |
| H-13 | Reading | Study Help usage summary | LI-01A | HIST | A (per git) | W5 | Done | 100% | — | Merged to main |  |
| H-14 | Backend / Account / Data | Backend stack & dev environment (NestJS, Postgres, Prisma) + core data model V1 | BE-01, BE-02 | HIST | B (per git; BE-01 shared) | W6 | Done | 100% | — | Merged to main |  |
| H-15 | Reading | Reading Vocabulary Loop V1 + contextual Quick Translate | RD-21, RD-22 | HIST | A (per git; RD-22 shared) | W6 | Done | 100% | — | Merged to main |  |
| H-16 | Vocabulary | Review-state integrity, learner-owned vocabulary identity foundation, Vocabulary Library V1 | VOC-06A, VOC-08, VOC-10 | HIST | A (per git) | W6 | Done | 100% | — | Merged to main |  |
| H-17 | Writing | Writing workspace foundation (timer, word count, autosave) | WRT-03 | HIST | B (per git) | W6 | Done | 100% | — | Merged to main |  |
| H-18 | Backend / Account / Data | API endpoints for all skills + draft uniqueness/reconciliation (clientRef, draftVersion 409) | BE-03, BE-04 | HIST | B (per git) | W7 | Done | 100% | — | Merged to main | Server side only — web not yet wired (see V5-07/08/10) |
| H-19 | Backend / Account / Data | Account suite: register/login/sessions, profile, change/reset password, email verification, sessions revoke, deactivate/delete, role authorization; transactional-email seam | ACC-01, ACC-02, ACC-04..ACC-09, MSG-01 | HIST | B (per git) | W7 | Done | 100% | — | Merged to main | Email provider is console-only (see V5-29) |
| H-20 | Backend / Account / Data | Security & ownership verification, cross-device auth review, content identity, legal pages, notification architecture | QA-02, QA-05, MOB-02, CNT-01, CNT-02, DOC-06, NOTIF-01 | HIST | B (per git) | W7 | Done | 100% | — | Merged to main |  |
| H-21 | Writing | Writing submit, review screen and submission history (browser-local) | WRT-04 | HIST | B (per git) | W7 | Done | 100% | — | Merged to main | Still labelled 'Sắp ra mắt' in navigation (see V5-04) |
| H-22 | Vocabulary | Folder hierarchy phases 3–8 (navigation, subfolders, Organization Manager, move, recursive delete, hierarchical picker); Manual Selection integrity hardening; VOC-04 clientItemId identity fix | VOC-10 follow-ups, RD-02, VOC-04 (identity) | HIST | A (per git; VOC-04 fix B) | W7 | Done | 100% | — | Merged to main |  |

## 4. P0 — required for working thesis completion

| ID | Pillar | Task | Backlog ID | Priority | Lane/owner | Week | Status | % | Dependency | Completion criterion | Notes |
|---|---|---|---|---|---|---|---|---|---|---|---|
| V5-01 | Governance | Owner decisions: (1) hosting provider + custom domain, (2) VOC-04 server fields + folder-sync scope, (3) RD-01 annotations browser-only, (4) Writing available in navigation | DEP-01, VOC-04, RD-01, WRT-04 | P0 | A + B | W8 | Planned | 0% | — | All four decisions recorded in backlog / decision log by 28/09 | Critical-path step 1 |
| V5-02 | Governance | Obtain and check official graduation-thesis documents (outline, registration form, faculty schedule); revise V5 if they differ | — | P0 | A + B | W8 | Planned | 0% | — | Thesis scope + calendar confirmed, or V5 revised | Search of D:\z0_ThucTap on 25/09 found none |
| V5-03 | Reading | Merge Reading Teacher Readiness role gate (rebase onto current main) | ACC-09 §5.1 follow-up | P0 | A — @duyminhluong02082004 (proposed) | W8 | In progress | 80% | — | Gate merged to main; CI green | 80% = implemented, merge pending |
| V5-04 | Writing | Make Writing available in Home / header / footer navigation | WRT-03/WRT-04 follow-up | P0 | A — @duyminhluong02082004 (proposed) | W8 | Planned | 0% | V5-01 decision (4) | Writing destination 'available' and linked | Loop already complete since WRT-04 |
| V5-05 | Vocabulary | VOC-04 server contract — schema: add `isFavorite Boolean @default(false)` (the only P0 schema addition; no ease-factor column — existing `difficulty` is the scheduler's ease-like state). API/service: preserve savedAt on migration; accept initial review state on first save; agreed provenance.payload for Manual Selection / Quick Translate display data; expectedReviewCount on reviews → 409; isFavorite on update | VOC-04 | P0 | B — @itsmire (proposed) | W8 | Planned | 0% | V5-01 decision (2) | Migration + API changes merged; api:check covers savedAt preservation, initial review state, payload round-trip, isFavorite, a stale review returning 409, and two same-normalising words staying two rows | Corrected 25/09: scheduler state (interval, difficulty, reviewCount, status) already exists on the server. The server stores the authoritative review schedule. The shared web/PWA review scheduler calculates the next state. Stale writes are rejected by expectedReviewCount. Review-log grade + interval before/after = P1 (audit only). |
| V5-06 | Deployment | DEP-01 staging: web + API as subdomains of one custom domain, managed Postgres, migrate-deploy step, env/secrets, health + smoke | DEP-01 | P0 | B — @itsmire (proposed) | W8–W9 | Planned | 0% | V5-01 decision (1) | register → login → API call works on staging over HTTPS | SameSite=Lax session cookie requires same registrable domain |
| V5-07 | Writing | WRT-07 Writing persistence: drafts/submissions via attempts API (clientRef, draftVersion), 409 conflict dialog | WRT-07 | P0 | B — @itsmire (proposed) | W8–W10 | Planned | 0% | BE-03/BE-04 (done); V5-06 for cross-device test | Writing drafts/submissions continue across two devices on staging | Builds the attempt-sync client later reused by RD-01 |
| V5-08 | Vocabulary | VOC-04 web sync: push/pull by clientItemId incl. savedAt, initial review state, isFavorite (favorites sync = P0) and provenance.payload for Manual Selection / Quick Translate; read model builds those items from server data when the local selection is missing; conflict + duplicate handling; unresolved rows skipped (never invented) | VOC-04 | P0 | A — @duyminhluong02082004 (proposed) | W9–W10 | Planned | 0% | V5-05 | Sync works on staging; first two-device check (target 18/10) | Folder/collection sync stays P1 (V5-31). |
| V5-09 | Vocabulary | Migrate existing browser vocabulary into the account on sign-in; harden on a real used profile; MOBILE GATE | VOC-04, ACC-03 (vocab part) | P0 | A — @duyminhluong02082004 (proposed) | W11 | Planned | 0% | V5-08, V5-06 | Word reviewed on device 1 shows identical schedule on device 2 (staging) — by 25/10 | Gate for all Mobile work |
| V5-10 | Reading | RD-01 Reading attempts/drafts persistence; annotations stay browser-only and the UI says so; conflict dialog | RD-01 | P0 | B — @itsmire (proposed) | W10–W12 | Planned | 0% | V5-07 (attempt-sync client); owner authorization to change Exam/Practice/Review | Reading attempt resumes on a second device via staging | Annotations → BE-05 (P2) |
| V5-11 | Mobile / PWA | PWA core: installable manifest, sign-in (same cookie/account), Today (due count), Review Session (shared web/PWA scheduler calculates the next state; server stores the authoritative schedule; stale writes rejected by expectedReviewCount) | MOB (V5 extension) | P0 | A — @duyminhluong02082004 (proposed) | W12 | Planned | 0% | V5-09 gate, V5-06 | Installed on a phone; review stored server-side; a stale review returns 409 and the card refreshes | Team-selected thesis extension — not a university requirement |
| V5-12 | Progress | Learning-summary card: one endpoint counting stored rows (attempts + latest score, Writing submissions, words saved, words due, reviews last 7 days) + one web card | PROG-02 (reduced) | P0 | B — @itsmire (proposed) | W12 | Planned | 0% | V5-07, V5-08, V5-10 | Card shows only counts backed by stored rows | Full Progress page is P1 (V5-34) |
| V5-13 | Mobile / PWA | PWA My Lexicon list (search, favorites filter) + Word Detail (read-only, provenance); real-phone test | MOB (V5 extension) | P0 | A — @duyminhluong02082004 (proposed) | W13 | Planned | 0% | V5-11 | All four PWA screens work on staging on a real phone | Favorites filter relies on P0 favorites server sync (V5-05 / V5-08). |
| V5-14 | Deployment | Production environment (same pattern as staging, separate database) | DEP-02 | P0 | B — @itsmire (proposed) | W13 | Planned | 0% | V5-06 | Production reachable; migrations applied; smoke passes |  |
| V5-15 | Quality / Evaluation | Cross-device QA matrix: web + phone × Reading / Vocabulary / Writing | QA-03 | P0 | A + B | W13–W14 | Planned | 0% | V5-07, V5-09, V5-10, V5-13 | Matrix executed; blocking defects fixed |  |
| V5-16 | Deployment | Production cutover to tagged build + smoke/regression checks | DEP-02 | P0 | B — @itsmire (proposed) | W14 | Planned | 0% | V5-14, V5-15 | Production runs the release candidate |  |
| V5-17 | Quality / Evaluation | HARD FEATURE FREEZE + release tag (15/11/2026) | — | P0 | A + B | W14 | Planned | 0% | All P0 | Release tag created; hotfix-only afterwards | Nothing new enters W15 |
| V5-18 | Report / Evidence | Weekly progress log (incl. backfill of W1–W7 from git) | DOC-05 | P0 | A + B | W8–W15 | Planned | 0% | — | One entry per week W1–W15 |  |
| V5-19 | Report / Evidence | Diagrams: architecture, ERD, use cases, deployment, sync sequence | DOC-04 | P0 | A + B | W8–W10 | Planned | 0% | V5-05 (ERD after schema change) | All five diagrams in report folder |  |
| V5-20 | Report / Evidence | Thesis report chapters 1–4 drafted progressively (Ch1 W9, Ch2 W10, Ch3 W11–12, Ch4 W13–14) | — | P0 | A + B | W9–W14 | Planned | 0% | Official thesis template (V5-02) | Chapters 1–4 drafted | Template 'Mau_Noi dung cuon bao cao.docx' available |
| V5-21 | Quality / Evaluation | Evaluation scenarios + pilot usability session (1–2 learners on staging) | QA-03 | P0 | A + B | W12–W13 | Planned | 0% | V5-06 | Scenarios written; pilot run and notes captured |  |
| V5-22 | Quality / Evaluation | Usability sessions (3–5 learners) + functional test run on the release candidate | QA-03 | P0 | A + B | W14 | Planned | 0% | V5-21, V5-16 | Sessions and test run recorded |  |
| V5-23 | Report / Evidence | Screenshot atlas + production/deployment evidence | DOC-05 | P0 | A + B | W14 | Planned | 0% | V5-16 | Screens for every in-scope flow captured |  |
| V5-24 | Report / Evidence | Evaluation analysis, Chapter 5 and conclusion | — | P0 | A + B | W15 | Planned | 0% | V5-22 | Final chapters complete | W15 = no feature work |
| V5-25 | Report / Evidence | Demo video, rehearsal, submission package; contingency = hotfix to frozen build only | — | P0 | A + B | W15 | Planned | 0% | V5-17 | Submission package ready | W15 = no feature work |

## 5. P1 — important if schedule remains healthy

Cut order if the schedule slips: see §8 Critical Path.

| ID | Pillar | Task | Backlog ID | Priority | Lane/owner | Week | Status | % | Dependency | Completion criterion | Notes |
|---|---|---|---|---|---|---|---|---|---|---|---|
| V5-26 | Vocabulary | VOC-09 quiz completion screen reset fix | VOC-09 | P1 | A — @duyminhluong02082004 (proposed) | W8 | Planned | 0% | — | Results screen stays visible after the last question | Cheap — scheduled early |
| V5-27 | Governance | DOC-03 roadmap mirror (signed plan + v4), README refresh, backlog status sync | DOC-03, DOC-02 | P1 | B — @itsmire (proposed) | W8 | Planned | 0% | — | Mirror merged; stale 'In Review' rows corrected | Mirror the internship plan exactly — never V5 |
| V5-28 | Writing | WRT-05 objective signals: word count, paragraph count, repetition, time spent | WRT-05 | P1 | B — @itsmire (proposed) | W9 | Planned | 0% | — | Signals visible in Writing review; no band scoring |  |
| V5-29 | Deployment | Real transactional email provider bound on staging | MSG-01, ACC-04, ACC-05 | P1 | B — @itsmire (proposed) | W10 | Planned | 0% | V5-06 | Verification + reset emails delivered on staging | If cut: console provider stated as a limitation |
| V5-30 | Vocabulary | Favorite toggle on the phone (favorites server sync itself is P0 — V5-05 / V5-08) | VOC-04 | P1 | A — @duyminhluong02082004 (proposed) | W11 | Planned | 0% | V5-08 | Favorite toggled on the phone appears on the web |  |
| V5-31 | Vocabulary | Folder / collection sync (only if VOC-04 is on track) | VOC-04, VOC-10 | P1 | A — @duyminhluong02082004 (proposed) | W11–W12 | Planned | 0% | V5-09 | Folder tree identical on two devices | First P1 to cut |
| V5-32 | Backend / Account / Data | ACC-03 claim of browser Reading/Writing drafts on sign-in | ACC-03 | P1 | B — @itsmire (proposed) | W12–W13 | Planned | 0% | V5-07, V5-10 | Existing browser drafts attached to the account |  |
| V5-33 | Report / Evidence | Tag staging build for the internship final demo (02–06/11) | — | P1 | A + B | W12 | Planned | 0% | V5-10 | Tag created 01/11 | Internship demo must not use a moving main |
| V5-34 | Progress | Full Progress page (only if P0 is green) | PROG-02 | P1 | B — @itsmire (proposed) | W13 | Planned | 0% | V5-12 | Page shows real-data progress only |  |
| V5-35 | Deployment | Automated backups (fallback: manual database dump) | DEP-04 | P1 | B — @itsmire (proposed) | W13 | Planned | 0% | V5-14 | Backup + restore tested once |  |
| V5-36 | Quality / Evaluation | Responsive completeness pass | MOB-01 | P1 | A — @duyminhluong02082004 (proposed) | W14 | Planned | 0% | — | Key pages pass at phone width |  |

## 6. P2 — unscheduled; only if all P0 is green

| ID | Pillar | Task | Backlog ID | Priority | Lane/owner | Week | Status | % | Dependency | Completion criterion | Notes |
|---|---|---|---|---|---|---|---|---|---|---|---|
| V5-37 | Mobile / PWA | Folder filter on the phone (read-only) | — | P2 | A — @duyminhluong02082004 (proposed) | — | Unscheduled | 0% | V5-31 | — | Only if P0 green |
| V5-38 | Mobile / PWA | Offline review queue with later sync | — | P2 | A — @duyminhluong02082004 (proposed) | — | Unscheduled | 0% | V5-13 | — | Online-only is the committed scope |
| V5-39 | Mobile / PWA | In-app due badge / reminder concept | VOC-05 (concept) | P2 | A — @duyminhluong02082004 (proposed) | — | Unscheduled | 0% | V5-13 stable ≥1 week | — |  |
| V5-40 | Reading | Annotation persistence on the server | BE-05 | P2 | B — @itsmire (proposed) | — | Unscheduled | 0% | V5-10 | — | Annotations stay browser-only in V5 |
| V5-41 | Vocabulary | Adaptive review states | VOC-06 | P2 | A — @duyminhluong02082004 (proposed) | — | Unscheduled | 0% | V5-08 | — |  |
| V5-42 | Reading | Readiness panel for real teacher accounts (teacher role activation) | TCH-01 | P2 | B — @itsmire (proposed) | — | Unscheduled | 0% | V5-03 | — |  |

## 7. DEFER — post-thesis / outside working scope

| ID | Pillar | Task | Backlog ID | Priority | Lane/owner | Week | Status | % | Dependency | Completion criterion | Notes |
|---|---|---|---|---|---|---|---|---|---|---|---|
| V5-43 | Deferred | Listening module | LST-01..07 | DEFER | — | — | Deferred | 0% | — | — | Outside working scope (Basis, Record 4) |
| V5-44 | Deferred | Speaking module | SPK-* | DEFER | — | — | Deferred | 0% | — | — | Outside working scope (Basis, Record 4) |
| V5-45 | Deferred | AI feedback / AI band scoring | AI-01..03 | DEFER | — | — | Deferred | 0% | — | — | Outside working scope (Basis, Record 4) |
| V5-46 | Deferred | Native iOS / Android applications | MOB (native) | DEFER | — | — | Deferred | 0% | — | — | PWA only |
| V5-47 | Deferred | Push / email review reminders | NOTIF-02, VOC-05 | DEFER | — | — | Deferred | 0% | — | — |  |
| V5-48 | Deferred | Vocabulary streaks / calendar | VOC-07 | DEFER | — | — | Deferred | 0% | — | — |  |
| V5-49 | Deferred | Review diagnostics: evidence comparison, mistake-pattern taxonomy | RD-05 | DEFER | — | — | Deferred | 0% | — | — | Planned for thesis W5–W6 (09/08 plan); slipped |
| V5-50 | Deferred | Learning-event instrumentation pipeline | PROG-01 | DEFER | — | — | Deferred | 0% | — | — |  |
| V5-51 | Deferred | Teacher / Admin surfaces | TCH-*, ADM-* | DEFER | — | — | Deferred | 0% | — | — |  |
| V5-52 | Deferred | Settings hub, social login | ACC-10, ACC-11 | DEFER | — | — | Deferred | 0% | — | — |  |
| V5-53 | Deferred | Content-editing UI | CNT-05 | DEFER | — | — | Deferred | 0% | — | — |  |

## 8. Week-by-week variance, W1–W7 (actual vs. the 09/08 personal plan)

| Week | Dates | Planned theme (09/08 plan) | Actual delivered work | Classification | Variance |
|---|---|---|---|---|---|
| W1 | 10/08–16/08 | Checkpoint + scope freeze; Practice Assist Phase 4 (Teacher Lexicon) | Checkpoint audit and supervisor meeting (10/08); ~14 Reading integrity/discovery merges (scoring normalization, timer/resume, review navigation, paragraph gists, post-submit review assist) | CHANGED | Integrity work replaced Phase 4 (vocabulary practice assist later delivered as RD-21 in W6) |
| W2 | 17/08–23/08 | Practice Assist regression; sentence chooser; study toolbar | Signed internship plan + v4 Gantt (18/08); master backlog; Milestone 1 product surface + Homepage; question language help; RD-02/RD-06; unified attempt lifecycle; 3-passage/40-question exam; question-side My Lexicon | DONE BEYOND ORIGINAL PLAN | Different and broader scope than planned |
| W3 | 24/08–30/08 | Session save/exit; manual selection UX | RD-07..RD-15 (contextual Review Study Help, hint polish, A−/A+ scaling, legacy assist retired); DEC-002..005 approved (25/08); VOC-01 started | DONE | Text scaling and manual selection covered (manual selection closed as RD-02 in W2) |
| W4 | 31/08–06/09 | Session save/exit; lesson readiness gate; scope-aware review | RD-16..RD-19; VOC-01 Vocabulary destination + VOC-02 spaced-repetition review (04/09); VOC-03 decision | DONE BEYOND ORIGINAL PLAN | Vocabulary destination + review arrived ~2–3 weeks early |
| W5 | 07/09–13/09 | Scope-aware review; evidence comparison; lexicon filter cleanup | CI, README, API contract (PLAT-02), governance, LI-01A; Writing spec + prompt library | CHANGED | Platform + Writing replaced review diagnostics; evidence comparison SLIPPED → deferred (V5-49) |
| W6 | 14/09–20/09 | Evidence comparison; mistake patterns; My Lexicon storage; choose backend | BE-01 (14/09), BE-02 data model (16/09), RD-21, RD-22 Quick Translate, VOC-06A, VOC-08 identity, WRT-03, VOC-10 Library V1 (20/09) | DONE BEYOND ORIGINAL PLAN | Backend started on plan; mistake patterns SLIPPED → deferred (V5-49) |
| W7 | 21/09–27/09 | My Lexicon storage; vocab quiz; backend; start authentication | BE-03 passes 1–2, BE-04, full account suite (ACC-01/02/04..09), MSG-01, WRT-04, CNT-01/02, QA-02/05, MOB-02, DOC-06, NOTIF-01, VOC-04 identity fix, folder phases 3–8, manual-selection hardening | DONE BEYOND ORIGINAL PLAN | Readiness gate PARTIAL (unmerged, → V5-03). Against the internship v4, Reading persistence (v4 W7–W8) SLIPPED (→ V5-10) |

### Items from earlier plans that did not happen as planned

| Item | Earlier plan | Classification | V5 disposition |
|---|---|---|---|
| Evidence comparison after submit | v3; 09/08 plan W5–W6 | SLIPPED | DEFER (V5-49) |
| Mistake-pattern taxonomy | v3; 09/08 plan W6 | SLIPPED | DEFER (V5-49) |
| Practice Assist Phase 4 — Teacher Lexicon | 09/08 plan W1–W2 | CHANGED | Delivered differently as RD-21 (W6) |
| Mobile / Retention track | v3 | CHANGED | Descoped in v4 (internship); reintroduced in V5 as team-selected thesis extension |
| Reading Teacher Readiness role gate | ACC-09 follow-up | PARTIAL | P0 merge in W8 (V5-03) |

## 9. Critical path

To functional completion by 12–15/11 and freeze 15/11. Status/% are looked up live from the Roadmap sheet by ID.

| Step | Critical-path step | Roadmap ID | Week | Gate / exit criterion | Fallback if missed | Status |
|---|---|---|---|---|---|---|
| 1 | Owner decisions (hosting/domain, VOC-04 fields, RD-01 annotations, Writing nav) | V5-01 | W8 | Decisions recorded 28/09 | Each week of delay moves every later step | Planned |
| 2 | VOC-04 server contract (schema: isFavorite only; API/service changes) | V5-05 | W8 | Migration + API changes merged; stale review → 409 proven | Blocks web sync + Mobile — escalate immediately | Planned |
| 3 | Staging on custom domain (parallel; must be live before step 5) | V5-06 | W8–W9 | Login over HTTPS on staging | Two weeks allotted; no feature depends on it before W10 | Planned |
| 4 | VOC-04 web sync | V5-08 | W9–W10 | First two-device check (target 18/10) | Use W11 slack; cut folder sync (favorites sync is P0) | Planned |
| 5 | Browser-vocabulary migration + MOBILE GATE | V5-09 | W11 | Identical schedule on two devices by 25/10 | PWA starts when gate passes; cut P1, never PWA screens | Planned |
| 6 | PWA core (install, sign-in, Today, Review Session) | V5-11 | W12 | Review from phone stored server-side; stale write rejected (409) | If VOC-04 unverified by 01/11: describe Mobile as installable review client only | Planned |
| 7 | PWA My Lexicon + Word Detail | V5-13 | W13 | Four screens on a real phone | — | Planned |
| 8 | Cross-device QA | V5-15 | W13–W14 | Matrix executed | Fix blockers only | Planned |
| 9 | Production cutover | V5-16 | W14 | Smoke/regression pass | Demo from staging tag | Planned |
| 10 | HARD FEATURE FREEZE 15/11 | V5-17 | W14 | Release tag | No extension into W15 | Planned |
| P-1 | Parallel chain: WRT-07 Writing persistence | V5-07 | W8–W10 | Two-device Writing on staging | Must finish by W10 to unblock RD-01 | Planned |
| P-2 | Parallel chain: RD-01 Reading persistence | V5-10 | W10–W12 | Two-device Reading attempt | Annotations stay browser-only regardless | Planned |
| P-3 | Parallel chain: learning-summary card | V5-12 | W12 | Counts from stored rows only | Keep as a single card | Planned |

### Checkpoints

| Date | Checkpoint | Decision rule |
|---|---|---|
| 18/10/2026 | Two-device vocabulary check (target) | If missed, use W11 slack |
| 25/10/2026 | MOBILE GATE (latest) | If missed: cut P1 (folder sync first); PWA starts when gate passes |
| 01/11/2026 | Tag staging build for internship demo | Internship demo never runs a moving main |
| 08/11/2026 | All P0 working on staging | If missed: W14 becomes P0 completion; P1 cut entirely |
| 15/11/2026 | HARD FEATURE FREEZE | Absolute. W15 = report/evaluation/demo/submission/contingency only |

### Cut order if the schedule slips (first → last)

1. All P2 items
1. Folder / collection sync (V5-31)
1. Full Progress page (V5-34) — learning-summary card stays
1. ACC-03 browser Reading/Writing draft claim (V5-32)
1. WRT-05 objective signals (V5-28)
1. Favorite toggle on the phone (V5-30)
1. Real email provider (V5-29) — state console-only as a limitation
1. Automated backups (V5-35) — manual dump instead

**NEVER CUT: VOC-04, staging + production, WRT-07, RD-01, 4-screen PWA, learning-summary card, evaluation**

## 10. Mobile / PWA scope

Team-selected thesis extension — **not a university requirement**. Same account, same API, same database; no separate backend or storage.

| Class | Capability | Detail | Roadmap ID | Status |
|---|---|---|---|---|
| MUST (P0) | Installable PWA | Manifest, icons, standalone display; HTTPS on staging | V5-11 | Planned |
| MUST (P0) | Sign-in with the same account | Same session cookie and /api/v1 — no bearer token path needed for a browser client (MOB-02) | V5-11 | Planned |
| MUST (P0) | Today | Number of words due | V5-11 | Planned |
| MUST (P0) | Review Session | Grade a word. The server stores the authoritative review schedule. The shared web/PWA review scheduler calculates the next state. Stale writes are rejected by expectedReviewCount. | V5-11 | Planned |
| MUST (P0) | My Lexicon | List with search and favorites filter (favorites server sync is P0) | V5-13 | Planned |
| MUST (P0) | Word Detail | Read-only, including where the word came from | V5-13 | Planned |
| MUST (P0) | Online-only | No offline writes — avoids conflicting schedules from two devices | V5-11 | Planned |
| MUST (P0) | Cross-device review state | Word reviewed on phone shows as reviewed on laptop, and the reverse | V5-09 | Planned |
| SHOULD (P1) | Favorite toggle on phone | Relies on P0 favorites server sync; the phone toggle itself is P1 | V5-30 | Planned |
| OPTIONAL (P2) | Folder filter (read-only) | Depends on folder sync | V5-37 | Unscheduled |
| OPTIONAL (P2) | Offline review queue | Later sync | V5-38 | Unscheduled |
| OPTIONAL (P2) | In-app due badge / reminder concept | Only after review sync stable ≥1 week | V5-39 | Unscheduled |
| EXCLUDED | Reading / Study Mode on mobile | Not in thesis Mobile scope | — | Excluded |
| EXCLUDED | Full 40-question Exam on mobile | Not in thesis Mobile scope | — | Excluded |
| EXCLUDED | Writing editor on mobile | Not in thesis Mobile scope | — | Excluded |
| EXCLUDED | Folder management on mobile | Web only | — | Excluded |
| EXCLUDED | Native iOS / Android apps | DEFER (V5-46) | V5-46 | Deferred |
| EXCLUDED | Separate backend or duplicate vocabulary storage | Never | — | Excluded |

### Dependency chain (Mobile must not start before the gate)

- VOC-04 server contract — isFavorite + API/service (V5-05, W8)
- → VOC-04 web sync (V5-08, W9–W10)
- → staging live (V5-06, W8–W9)
- → browser-vocabulary migration + two-device gate (V5-09, by 25/10)
- → PWA core (V5-11, W12) → PWA My Lexicon + Word Detail (V5-13, W13)
- → cross-device QA (V5-15, W13–W14) → freeze 15/11
- Allowed early: manifest-only spike in W11 (needs no data)

## 11. Evidence / report timeline

| ID | Artifact | Type | Due week | Lane | Status | Source / notes |
|---|---|---|---|---|---|---|
| E-00 | Existing architecture + product decision records (27 docs) | Technical docs | W7 | A + B | Available | docs/architecture, docs/product in repo |
| E-01 | Existing automated test evidence (API e2e, api:check, access:check, web verify scripts, CI) | Test evidence | W7 | A + B | Available | Repo + CI history |
| E-02 | Weekly progress log — W1–W7 backfill from git | Progress log | W8 | A + B | Not started | V5-18 |
| E-03 | Architecture diagram (web ↔ API ↔ Postgres; PWA client) | Diagram | W8 | A + B | Not started | V5-19 |
| E-04 | ERD from schema (after VOC-04 schema change) | Diagram | W8 | B — @itsmire (proposed) | Not started | V5-19 |
| E-05 | Use-case diagram | Diagram | W9 | A + B | Not started | V5-19 |
| E-06 | Deployment diagram (staging / production, custom domain) | Diagram | W9 | B — @itsmire (proposed) | Not started | V5-19 |
| E-07 | Chapter 1 — introduction / overview | Report chapter | W9 | A + B | Not started | V5-20; template Mau_Noi dung cuon bao cao.docx |
| E-08 | Sync sequence diagram (vocabulary + attempts) | Diagram | W10 | A + B | Not started | V5-19 |
| E-09 | Writing persistence screenshots | Screenshots | W10 | B — @itsmire (proposed) | Not started | V5-07 |
| E-10 | Chapter 2 — requirements / analysis | Report chapter | W10 | A + B | Not started | V5-20 |
| E-11 | University progress form (due 15/10) | Academic form | W10 | A + B | Not started | Owner-reported date |
| E-12 | Cross-device vocabulary evidence (two devices, same schedule) | Screenshots / video | W11 | A — @duyminhluong02082004 (proposed) | Not started | V5-09 gate |
| E-13 | Chapter 3 — design | Report chapter | W12 | A + B | Not started | V5-20 |
| E-14 | Evaluation scenarios | Evaluation | W12 | A + B | Not started | V5-21 |
| E-15 | Test-evidence index | Test evidence | W12 | A + B | Not started | V5-21 |
| E-16 | Internship demo build tag | Release | W12 | A + B | Not started | V5-33 |
| E-17 | PWA evidence (install + review on real phone) | Screenshots / video | W13 | A — @duyminhluong02082004 (proposed) | Not started | V5-11, V5-13 |
| E-18 | Pilot usability session notes (1–2 learners) | Evaluation | W13 | A + B | Not started | V5-21 |
| E-19 | Chapter 4 — implementation | Report chapter | W14 | A + B | Not started | V5-20 |
| E-20 | Cross-device QA matrix results | Test evidence | W14 | A + B | Not started | V5-15 |
| E-21 | Usability session results (3–5 learners) | Evaluation | W14 | A + B | Not started | V5-22 |
| E-22 | Production deployment evidence (URL, smoke results) | Deployment | W14 | B — @itsmire (proposed) | Not started | V5-16 |
| E-23 | Screenshot atlas (every in-scope flow) | Screenshots | W14 | A + B | Not started | V5-23 |
| E-24 | Chapter 5 — testing & evaluation + conclusion | Report chapter | W15 | A + B | Not started | V5-24 |
| E-25 | Demo video | Demo | W15 | A + B | Not started | V5-25 |
| E-26 | Demo rehearsal + submission package | Demo / submission | W15 | A + B | Not started | V5-25 |

## 12. Risks

Score = Likelihood × Impact (H=3, M=2, L=1).

| ID | Category | Risk | Likelihood | Impact | Score | Mitigation | Status |
|---|---|---|---|---|---|---|---|
| R-01 | Thesis scope | Official thesis documents not found; they may require AI, Speaking, Listening, or a different calendar | M | H | 6 | Obtain documents in W8 (V5-02); revise V5 if needed | Open |
| R-02 | Schedule | Owner decisions made late (hosting, VOC-04 fields, RD-01 policy, Writing nav) | M | H | 6 | Decide Monday 28/09 (V5-01) | Open |
| R-03 | Schedule | Internship final demo (02–06/11) overlaps W13 | H | M | 6 | Tag staging build end W12 (V5-33) | Open |
| R-04 | Architecture | Server contract gaps: no favorite flag; save request cannot carry savedAt or initial review state; no stale-write guard on reviews; Manual Selection / Quick Translate display data exists only in the browser | H | H | 9 | V5-05 contract first: isFavorite column + API/service changes (no ease-factor column — `difficulty` is the ease-like state) | Open |
| R-05 | Architecture | Two devices write conflicting review schedules | M | H | 6 | The server stores the authoritative review schedule. The shared web/PWA review scheduler calculates the next state. Stale writes are rejected by expectedReviewCount. Phone online-only. | Open |
| R-06 | Deployment | Custom domain + SameSite=Lax cookie misconfigured → users silently signed out | M | H | 6 | Two weeks for staging (V5-06); web and API on one registrable domain | Open |
| R-07 | Deployment | No migration release step; no real email provider | M | M | 4 | Migrate-deploy step in V5-06; email V5-29 (P1) or stated limitation | Open |
| R-08 | Data migration | Browser vocabulary, folders or drafts lost or duplicated during sync/migration | M | H | 6 | Idempotent by clientItemId; unresolved rows skipped, never invented; annotations stay browser-only | Open |
| R-09 | Mobile scope | Pressure to grow the PWA beyond four screens | M | M | 4 | Mobile Scope sheet is fixed; P2 only if all P0 green | Open |
| R-10 | Schedule | RD-01 changes Exam/Practice/Review, which project rules protect | M | M | 4 | Explicit owner authorization before W10 | Open |

## 13. Dashboard snapshot, as of 25/09/2026

- Current week: **W7**. History W1–W7: **22/22 tasks delivered**.
- P0 completion (25 tasks): 3.2%. P1 completion (11 tasks): 0%.
- Open high risks (score ≥ 6): **7**.
- On track for both targets (all-P0-on-staging 08/11, freeze 15/11) as of this snapshot — re-check the live spreadsheet for the current numbers; this file does not recalculate.

