# WRT-04 — Submit, Review, and Submission History

**Status:** Delivered
**Date:** 18 September 2026
**Scope:** The submit flow, the Review screen built on `WRT-01` §6's rubric-as-framework, learner self-review notes and self-check ticks, and per-prompt submission history — all local-first
**Where:** `apps/web/src/storage/writing/writingSubmissionStorage.ts`, `components/writing/WritingReviewPage.tsx`, `components/writing/WritingSubmissionsPage.tsx`, `app/writing/[promptId]/submissions/**`, submit wired into `WritingWorkspacePage.tsx`
**Backlog task:** `WRT-04` (P1) — unblocks `WRT-05`, `WRT-06`, `WRT-07`, `WRT-08`, `WRT-09`, `QA-03`, `TCH-04`
**Implements:** `WRT-01` §6 (all of it, for the first time), §9 decision 5 (the local shape it deferred here)

---

## 1. What this closes

`WRT-03` shipped the workspace with **no submit button**, deliberately: a button that led nowhere would have been a promise the product could not keep. `WRT-04` is the task that gave it somewhere to lead.

`WRT-01` §6 decided what the Review screen shows — the four IELTS criteria as a lens the learner reads their own essay through, never as a scale. That was a content decision with no screen to live on. This is the screen.

`WRT-01` §9 decision 5 deferred the shape of self-review notes and self-check ticks to this task, "the local shape first". §3 below is that shape.

---

## 2. The rule the whole screen is built on

`WRT-01` §6.4, quoted because everything else here follows from it:

> - Never assigns a number, letter, or band to the learner's essay.
> - Never says *"you failed"*, *"you missed"*, *"weak"*.
> - Never presents an objective signal as an assessment. *"Bạn viết 231 từ"* is a fact. *"Bài quá ngắn"* is a verdict.

Three consequences that were choices, not readings:

### 2.1 Nothing counts the ticks

There is no *"3/5"*, no progress bar, no colour that turns green when enough boxes are filled. **A tally is a score with the numbers filed off.** It would tell a learner they had "done well" on evidence the product does not have — it cannot read the essay, and a tick only records that the learner considered the question.

This is the easiest thing for a later change to add in good faith, so it is asserted rather than left to discipline: `verify:submissions` group 6 fails if either screen counts them.

### 2.2 An unticked question is an absence, not a `false`

Only ticked questions are stored. *"I have not looked at this yet"* and *"I looked, and my essay does not do it"* are different states, the product has no way to tell them apart, and storing `false` would claim it could — which is the §6.4 rule applied to the data model rather than to the copy.

### 2.3 Submit is never blocked for a short essay

Below the minimum, the workspace states two facts side by side — *"Bạn đang có 180 từ. Đề yêu cầu tối thiểu 250 từ."* — and the button stays enabled. Disabling it would need the verdict §6.4 forbids, and the real exam does not stop a candidate handing in a short essay either. The only disabled case is an empty essay, which is not a submission at all.

---

## 3. The local shape (`WRT-01` §9 decision 5)

```ts
WritingSubmission {
  id            // minted, opaque, device-local
  promptId      // a content reference, never a key
  task, promptTitle, mode
  text, wordCount
  startedAt, submittedAt, elapsedSeconds
  selfReview?: { ticks: {criterionId, questionIndex}[], notes, updatedAt }
}
```

### 3.1 A submission is keyed by its own id, a draft by its prompt

`writingDraftStorage` keys drafts on `promptId`, because a learner has at most one draft per prompt. A submission cannot work that way: sitting the same prompt twice is the practice the product exists for, and both attempts are the learner's to keep. So ids come from `createDefaultLocalIdFactory("wsub")` — the same factory `VOC-08` introduced, reused rather than reinvented, and specifically **not** the `${lessonId}-${Date.now()}` pattern that file warns against.

`VOC-08`'s harder lesson applies too: the id is never derived from the prompt id, the title, or the essay text. Identity is minted, not borrowed.

### 3.2 The essay is frozen; the self-review is not

Everything except `selfReview` is written once. There is deliberately no function that edits `text`, `wordCount` or any timestamp: a submission records what the learner did under conditions they chose, and a history that can be rewritten afterwards is not a history.

`selfReview` is mutable by design — re-reading work from a week ago and noticing something new is the entire purpose of the Review screen.

### 3.3 `wordCount` is stored, not recomputed on read

It is the number the learner was shown at submit. If `countWords` is ever refined, a finished submission must keep reporting what it reported then. The same reasoning as `BE-03` §6.4 for the band estimate, and as `AttemptResponse.correctAnswerSnapshot`.

`promptTitle` and `task` are denormalised for a related reason: a submission should still render if the prompt is later renamed or retired, because the learner's essay does not stop being theirs when the content changes under it.

### 3.4 There is an index, because key iteration has no defined order

History order comes from `ielts-water:writing-submissions:index`, not from scanning `localStorage` keys by prefix. Scanning would make "newest first" depend on whatever order the browser hands keys back, which is unspecified.

Two failure modes are handled rather than assumed away: a corrupt index yields an **empty history instead of throwing** (every essay is still readable by its own key, so this is recoverable — a crash on page load is not), and an index entry whose row is missing is **skipped, never rendered as a blank**. That last one is `VOC-08`'s refusal to fabricate an unresolved row, applied to a much simpler case.

---

## 4. Submit writes before it clears, and says so when it cannot

Three steps, in an order that matters:

1. write the submission,
2. check it landed,
3. only then clear the draft.

`saveWritingSubmission` returns `null` rather than throwing when the write fails — private mode, storage full, blocked site data — so the caller has to decide what to say, and what it says is not "đã nộp". The draft is untouched and the learner is told plainly that the essay is still there.

The reverse order is the bug worth naming: clearing the draft first would **destroy an essay in order to report a submission that does not exist**. `verify:submissions` group 5 runs the store against a `localStorage` that throws, because a store only ever tested against working storage has never been shown to fail safely.

### 4.1 One real bug this found, in code written the same hour

Submit navigates with `window.location.href`. That fires `beforeunload` and unmounts the workspace — and `WRT-03` already had draft-saving wired to both. So the first version cleared the draft, navigated, and the unload handler **wrote the draft straight back**: every submit resurrected the draft it had just consumed.

Fixed with a ref set synchronously before the clear (`window.location.href` does not wait for a re-render), checked by every draft-writing path. Recorded because the shape of the bug is general: a cleanup handler that persists state will happily undo a deliberate deletion, and the fix has to be synchronous.

---

## 5. What the Review screen shows

| Region | Source | Note |
|---|---|---|
| Facts about the sitting | the submission | words, paragraphs, time spent, timed or not — each next to the prompt's own figure, no verdict |
| The essay | the submission | read-only, paragraphs preserved |
| The prompt and its chart | authored data | so the learner can check the answer against the question |
| Đề này yêu cầu gì | `prompt.guidance.requirements` | `WRT-01` §6.3, authored per prompt |
| Task 1 key features | `prompt.guidance.keyFeatures` | Task 1 only |
| Four criteria, each with examiner lens, self-check questions, band distinctions | `writingRubricFramework` | `WRT-01` §6.2, authored per task type |
| Một cách triển khai + vài hướng ý tưởng | `prompt.guidance.outline`, `keyIdeas` | function, not content — this replaces the model essay (§3.3) |
| Ghi chú của bạn | the learner | free text, debounced autosave |

All of the authored content already shipped with `WRT-02`/`WRT-03`. This task rendered it.

History is **per prompt**, not one global list: the question a learner asks here is *"how did I do this one before"*. A cross-prompt progress view is `PROG-01`'s subject, and it is not stubbed here.

---

## 6. What was verified

`npm run verify:submissions` — **74 assertions, 6 groups**, against an in-memory `localStorage` shim:

1. round trip; the id is opaque and not derived from the prompt; a second sitting of the same prompt is a separate submission and does not overwrite the first
2. index ordering; per-prompt filtering; counts; a corrupt index, a corrupt row, a row with a missing field and an index entry pointing at nothing — each skipped, none fabricated
3. ticks toggle, only ticked ones stored, a malformed tick filtered; the self-review saves and reloads; saving it leaves essay, count and timestamps untouched; saving to an unknown id returns `null` and creates nothing
4. delete removes row and index entry together, including when the row is already gone
5. **a `localStorage` that throws** — submit returns `null`, writes nothing, and emits no change event claiming success
6. **`WRT-01` §6.4 against the source** — neither screen counts ticks, ten forbidden verdict phrasings absent, the no-scoring promise present, and the submit button disabled only for an empty essay

Group 6 scans **comments stripped**, because its first run failed on a comment explaining why *"bài quá ngắn"* must never be printed — the opposite of a violation.

Also: `tsc` clean, lint ratchet holding at `apps/web`'s baseline of 8, `next build` clean with all three routes present, and the built app serving `200` for the library, the workspace, the history and a review URL, with `404` for an unknown prompt.

**What is not verified:** a real browser render. The Review screen and the workspace read `localStorage` after mount, so an HTTP check sees only their loading shell — the rendered criteria, the tick interaction and the notes autosave are covered by the 74 assertions and by the source checks, but not by a browser pass. `WRT-03`'s review found real bugs that way, and this needs the same.

---

## 7. What this deliberately leaves out

| Not here | Task | Why |
|---|---|---|
| Objective signals (repeated words, sentence length) | `WRT-05` | `WRT-01` §6.2 names it as the backing for one self-check question; a signal is not an assessment |
| Advisories (*"bạn có thể xem lại…"*) | `WRT-06` | Needs `WRT-05`'s signals first |
| Cross-device submissions | `WRT-07` | Blocked on `ACC-01`/`BE-03`. The shape above maps onto `Attempt` + one `ESSAY` response per `WRT-01` §7 |
| Cross-prompt progress, trends between sittings | `PROG-01` | Progress is its own subject; comparing essays the product cannot read is not progress |
| Teacher feedback on a submission | `TCH-04` | Out of the MVP line entirely (`WRT-01` §3.3) |

---

## 8. Traceability

| Source | Contribution |
|---|---|
| `docs/product/wrt-01-writing-mvp-specification.md` §6, §6.4, §7, §9 | The framework, the rule, the prompt shape, the deferral this task answers |
| `apps/web/src/data/writing/writingRubricFramework.ts` (`WRT-03`) | The generic per-criterion layer, rendered unchanged |
| `apps/web/src/data/writing/prompts/**` (`WRT-02`) | `guidance.requirements`/`outline`/`keyIdeas`/`keyFeatures` |
| `apps/web/src/storage/writing/writingDraftStorage.ts` (`WRT-03`) | The bootstrap pattern, and the draft this consumes |
| `apps/web/src/lib/vocabulary/identity/localId.ts` (`VOC-08`) | The id factory, reused; and the rule that identity is minted, never borrowed |
| `docs/architecture/be-02-core-data-model.md` §2.2 | Submit clears the draft — the same move, made client-side |
| `docs/architecture/be-03-api-endpoints.md` §6.4 | Storing the number the learner was shown rather than re-deriving it |
