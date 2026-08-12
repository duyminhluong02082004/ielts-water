# Reading Sentence Breakdown Integrity & Sentence Help Readiness

## Purpose

Establishes one canonical definition of "what real sentences exist in a
Reading passage paragraph, and which authored `SentenceBreakdownV2` records
correctly resolve to which of them." Before this task, that question had two
independent, disagreeing implementations (Study Mode's sentence chooser used
case-sensitive exact match; Practice Sentence Help's readiness gate used
case-insensitive substring search), and Sentence Help's rendered markers could
silently fail to appear even when readiness said the lesson was ready. It also
gives teachers non-blocking visibility into sentence-breakdown coverage and
integrity without turning incomplete enrichment into a publish/runtime
blocker — missing breakdown coverage is enrichment debt, not invalid data.

## Data Flow

```
paragraph.text
  → splitParagraphSentences(text)              [sentenceBreakdownIntegrity.ts]
  → resolveSentenceBreakdownTarget(text, breakdown.original)
  → diagnoseSentenceBreakdownCoverage / diagnoseLessonSentenceBreakdownCoverage
       ├─→ ReadingStudyPage.tsx: createSentenceChoices (Study Mode enrichment)
       ├─→ sentenceHelpReadiness.ts: getSentenceHelpReadiness (Practice gate)
       │      └─→ ReadingExamPage.tsx: activeSentenceHelpHints
       │             └─→ PassagePanel.tsx: computeSentenceRows (marker rendering)
       └─→ readingLessonReadiness.ts: auditReadingLessonReadiness
              └─→ readingLessonReadinessIssues.ts: buildReadingLessonReadinessIssues
                     └─→ ReadingLessonAuditWorkspace.tsx (teacher UI)
```

## Source of Truth / Ownership

**`apps/web/src/lib/reading/sentenceBreakdownIntegrity.ts`**
- `normalizeSentenceAnchor(text)` — trim + collapse whitespace + lowercase.
- `splitParagraphSentences(text)` — naive punctuation-based splitter (`.split(/(?<=[.!?])\s+/)`); this IS the canonical real-sentence inventory.
- `resolveSentenceBreakdownTarget({paragraphText, breakdownOriginal})` — full-sentence-equality resolver; returns `{status: "matched", sentenceIndex, sentenceText}` | `{status: "unmatched"}` | `{status: "ambiguous", sentenceIndexes}`.
- `diagnoseSentenceBreakdownCoverage(...)` / `diagnoseLessonSentenceBreakdownCoverage(...)` — per-paragraph / per-lesson coverage + integrity diagnostics (missing sentences, unmatched/orphan breakdowns, duplicate targets, ambiguous targets, declared-count mismatch).

**`apps/web/src/lib/reading/sentenceHelpReadiness.ts`**
- `SentenceHelpParagraphReadiness`, `SentenceHelpReadiness` (types).
- `getSentenceHelpReadiness({passageMaps, sentenceBreakdowns, paragraphs})` — the all-or-nothing Sentence Help availability policy, built entirely on the diagnostics above. No React, no browser APIs, no Practice economy, no dependency on `reading-exam` or `reading-study`.

**`apps/web/src/lib/reading-exam/practiceAssistEconomy.ts`**
- Practice Assist budget/cost/economy (`computeAssistBudget`, `spendPoints`, `PARAGRAPH_GIST_COST`, `SENTENCE_HELP_COST`, etc.), hint-id namespacing (`getSentenceHelpHintId`, `getParagraphGistHintId`, `getTeacherLexiconHintId`), and Teacher Lexicon's own location-resolution logic.
- Does **not** own Sentence Help readiness — imports nothing from it; a comment at the top of the file points to the neutral module.

**`apps/web/src/components/reading-study/ReadingStudyPage.tsx`**
- `createSentenceChoices({paragraphId, paragraphText, breakdowns})` — builds one `SentenceChoice` per real sentence via `splitParagraphSentences`; a matching breakdown enriches it, an unmatched/ambiguous/duplicate-targeted sentence gets `breakdown: undefined` and the "Breakdown not ready yet" fallback UI.
- `getParagraphSentenceSpans(paragraphText)` — Manual Selection's span lookup; consumes the same shared `splitParagraphSentences`.
- Imports `resolveSentenceBreakdownTarget`/`splitParagraphSentences` from `lib/reading/sentenceBreakdownIntegrity`; no local reimplementation remains.

**`apps/web/src/components/reading-exam/ReadingExamPage.tsx`**
- `activeSentenceHelpHints` (useMemo) — gated on `sentenceHelpReadiness.isReady`; for each breakdown, resolves it via `resolveSentenceBreakdownTarget` and sets `SentenceHelpHint.text = resolution.sentenceText` (the actual passage substring), never raw `breakdown.original` — this is what makes marker positioning agree with canonical matching.
- Imports `getSentenceHelpReadiness` from `lib/reading/sentenceHelpReadiness`.

**`apps/web/src/lib/reading-study/readingLessonReadiness.ts`**
- `auditReadingLessonReadiness(lesson)` — the main export. `ReadingLessonReadiness` carries two new raw fields: `sentenceBreakdownCoverage: SentenceBreakdownLessonCoverageDiagnostic` and `sentenceHelpReadiness: SentenceHelpReadiness`, both computed via the shared engines and stored unmodified (no re-derived ID arrays).
- Does not implement sentence matching itself. `examReady`/`reviewReady`/`studyReady`/`lexiconReady`/`automationReady` formulas are byte-identical to `origin/main` — verified via diff.

**`apps/web/src/lib/reading-study/readingLessonReadinessIssues.ts`**
- `buildReadingLessonReadinessIssues(readiness)` — maps the two raw diagnostic fields above into teacher-facing issues: one aggregate `suggestion` for partial coverage (optionally merged with a Sentence-Help-unavailable note), up to four aggregate `warning` issues for orphan/duplicate/ambiguous/declared-mismatch conditions, and a standalone Sentence-Help `suggestion` when coverage is full/zero but Sentence Help is still blocked for another reason. All use `area: "study"`, `locationType: "lesson"`. Never one issue per sentence.

**`apps/web/src/components/reading-study/ReadingLessonAuditWorkspace.tsx`**
- Renders `ReadingLessonReadinessIssue[]` generically (severity icon, area label, title, description, fix anchor) — no crash or blank rendering for `locationType: "lesson"`.
- `getIssuesForPassage` was extended (Batch 4) to also include `locationType === "lesson"` issues for every passage tab — previously such issues were correctly shown in the default "All issues" view and the top-level stats banner, but silently disappeared the moment a teacher filtered to a specific passage. Zero regression risk: no pre-existing issue category used `locationType: "lesson"` before this task.

## Locked Invariants

1. Passage text is the canonical sentence inventory (`splitParagraphSentences`, not authored metadata).
2. A sentence breakdown is enrichment; missing breakdown ≠ invalid lesson.
3. Study Mode shows every real sentence regardless of coverage completeness.
4. Canonical breakdown targeting = trim + collapse whitespace + lowercase + full-sentence equality. No substring identity, no fuzzy matching, no punctuation stripping.
5. An ambiguous target (matches 2+ real sentences) attaches to none of them.
6. A duplicate target (2+ breakdowns resolve to one sentence) attaches to no breakdown in Study Mode — never a first-record-wins pick.
7. Practice Sentence Help remains all-or-nothing per lesson.
8. Sentence Help is ready only when declared `totalSentenceCount` agrees with the real inventory AND every real sentence resolves to exactly one unambiguous breakdown, lesson-wide.
9. Sentence Help markers use the canonically resolved actual passage sentence text (`resolution.sentenceText`), never raw `breakdown.original`.
10. Teacher visibility (coverage/integrity issues) never alters `examReady`/`studyReady`/any readiness boolean or publish-gate logic.
11. No per-sentence warning spam — coverage and integrity issues are always aggregated lesson-wide.

## Current Lesson Status

| Lesson | Real sentences | Covered | Orphan/Duplicate/Ambiguous | Sentence Help |
|---|---|---|---|---|
| Urban Farming | 6 | 6 (100%) | 0/0/0 | Ready |
| Urban Noise | 21 | 21 (100%) | 0/0/0 | Ready |
| Kakapo | 27 | 11 (41%) | 0/0/0 | Not ready (`totalSentenceCount` undeclared) |
| full-reading-test-demo | 6 | 0 (0%) | 0/0/0 | Not ready (no breakdowns authored) |

## Known Limitations

- The sentence splitter is naive/punctuation-based; abbreviations like "Dr." or "e.g." are not specially handled (no current lesson content triggers this).
- Sentence identity is text-based (full-sentence equality), not a persistent ID — `SentenceBreakdownV2.sentenceId` exists in the type but is unused for matching.
- A passage-text edit after breakdowns exist can orphan the old `breakdown.original` with no automatic re-attachment; the orphan/mismatch integrity warnings are the only signal, and they cannot distinguish "passage was edited" from "breakdown was always wrong."
- No lesson versioning or historical structural reconstruction exists or is implemented here.
- `StudyAssistDrawer.tsx` (the in-exam Study Assist side drawer, separate from the dedicated `ReadingStudyPage.tsx`) still lists only breakdowns that exist, with no "sentence pending" concept — deliberately deferred, out of scope for this task.

## Dependency Boundary

`reading-study` and `reading-exam` consumers both depend only on the neutral
`lib/reading/*` modules (`sentenceBreakdownIntegrity.ts`,
`sentenceHelpReadiness.ts`) for sentence-breakdown and Sentence-Help-readiness
concerns. `lib/reading-study/readingLessonReadiness.ts` importing
`lib/reading/sentenceHelpReadiness.ts` is the only edge added for this
concern, and it points into the neutral layer, not into `reading-exam`.
Verified: no file under `lib/reading-study/` imports anything from
`lib/reading-exam/` for this or any other concern found during this task's
audits. Do not reintroduce a direct `reading-study → reading-exam` (or
reverse) dependency for future sentence/text-matching work — extend the
neutral `lib/reading/` modules instead.

## QA Status

- Deterministic synthetic matrix (exact match, case-only, whitespace-only,
  fragment, punctuation difference, ambiguous, duplicate target, partial
  coverage, zero coverage, declared-count mismatch, orphan breakdown): all
  pass, executed directly against the real modules via Node's native
  TypeScript stripping (no test framework installed in this repo).
- All four registered lessons executed through the real
  `auditReadingLessonReadiness` → `buildReadingLessonReadinessIssues`
  pipeline; results match the table above exactly, with readiness booleans
  confirmed byte-identical to `origin/main`.
- Manual Selection span regression re-verified exhaustively across every
  paragraph in all four lessons (51 checks) — span count, boundaries, and
  text all correct, zero overlaps.
- `npm run build` passes (TypeScript + Next.js production build) at every
  batch of this task.
- Automated verification (real-module execution, source-level diff review)
  found no Playwright/Puppeteer available in this environment, so no
  automated rendered-browser check was run during development.
- Manual browser QA has since passed, covering: Study Mode sentence
  behavior (partial-coverage graceful degradation); Kakapo's partial
  coverage specifically; Practice Sentence Help gating; Teacher Readiness
  aggregate coverage visibility; and confirming Urban Farming and Urban
  Noise show no new sentence-coverage warnings.

## Git State

- Feature branch: `feature/reading-study-sentence-breakdown-integrity`
- Base: `bc2859081b41ba950b58fc361f59e68626e3a365` (main / origin/main at task start)
- Final feature/merge commit: pending closure — this task has not been committed as of this note.

## Follow-ups / Backlog

- `StudyAssistDrawer.tsx` sentence-pending visibility consistency with `ReadingStudyPage.tsx` (low priority, deferred).
- More robust sentence segmentation (abbreviation handling) if real lesson content ever needs it — do not build speculatively.
- Future lesson revision/versioning system, to be designed separately; not started here and this task does not assume its existence.
