# CNT-02 — Content Identity and Version Reference Strategy

**Status:** Decided. The column `BE-02` reserved now has a defined meaning; filling it belongs to the tasks that write it
**Date:** 21 September 2026
**Scope:** Stable content ids, what a revision identifier is, how an attempt links to the content it was sat under, and what happens when that content changes afterwards
**Backlog task:** `CNT-02` (P1) — unblocks `CNT-03`
**Builds on:** `CNT-01` (content stays in Git), `PLAT-02` §3.2 (references, never keys), `BE-02` §2.3 (the reserved column)

---

## 1. Content identity: already decided, and it stays

`PLAT-02` §3.2 settled it and nothing here changes it. A content id is the **authored slug** — `kakapo-demo`, `wrt-t2-opinion-choose-where-to-work`, `lex-critically-endangered` — carried as a reference with **no foreign key**, because the content it points at lives in Git and not in the database.

`CNT-01` §3 kept content developer-authored in Git, which is what makes a slug a stable id in the first place: it changes only when someone edits a file in a pull request, which is a reviewable event.

**One rule this record adds:** a slug is permanent once a lesson or prompt has been published. Renaming one does not rename history — it orphans every attempt, saved word and submission that referenced it. If a name is wrong, the content gets a new slug and the old one is retired, which is a content decision with a visible cost rather than a silent one.

---

## 2. What `contentVersion` holds

> **A hash of the answer-affecting content of that item, at the revision it was served.**

Not a manually bumped number, and not the Git commit. Both were considered:

| Candidate | Why not |
|---|---|
| A manual `version: 3` in the content file | It is correct exactly as often as someone remembers to increment it, and the case it exists for — a quiet edit — is the case where they will not |
| The Git commit SHA | Changes on **every** commit to the repository. An attempt sat on Monday would look stale on Tuesday because someone edited a README |
| A hash of the whole content object | Changes on a typo fix in a title, marking every historical attempt as "content changed" for something that could not affect a single answer |

### 2.1 "Answer-affecting" is the load-bearing word

The hash covers only what could change whether an answer was right:

- **Reading** — passage paragraph text, question text, options, and `correctAnswer`. **Not** the title, subtitle, topic, difficulty band, estimated time, or any study-mode helper content.
- **Writing** — the prompt text, the instruction line, `minWords`, and for Task 1 the chart data. **Not** the guidance layer: `requirements`, `outline`, `keyIdeas` and `keyFeatures` are how a learner reads their own essay afterwards, and improving them must not invalidate anything.
- **Vocabulary provenance** — the lexicon entry's text. A revised definition does not change which word was saved.

The distinction is the entire value of the field. A version that moves on every edit is a version nobody trusts, and a version nobody trusts gets ignored at exactly the moment it matters.

### 2.2 Computed, not authored

The hash is derived from the content at build or validation time, the same place `validateReadingLesson` and `validateWritingPrompt` already run. Nothing to remember, nothing to get wrong by hand, and it is verifiable: two people with the same content get the same value.

Format: a short hex digest with an algorithm prefix — `sha256:9f2a…` — so the algorithm can change later without the stored values becoming ambiguous. Truncation to 16 hex characters is enough; this is a change detector, not a security boundary.

---

## 3. Linkage: stamped at the moment it was served

| Row | Stamped when | With |
|---|---|---|
| `Attempt.contentVersion` | the attempt is started | the version of the lesson or prompt as served then |
| `VocabularyProvenance.contentVersion` | the word is saved | the version of the lesson the encounter came from |

**Stamped by the client, stored by the server**, exactly as `lessonId` already is. The server does not hold the content (`CNT-01`), so it cannot compute the hash and must not pretend to — the same reasoning that made `BE-04` take a client-computed `clientRef` rather than inventing a draft key it could not know.

`null` remains valid and means *"recorded before this existed"*. Every row written before `CNT-02` lands is honestly in that state, and a reader must treat `null` as "unknown", never as "unchanged".

---

## 4. What happens when content changes under an attempt: **disclose, never silently re-render**

This is the behaviour `BE-02` §2.3 deferred here, and it is the reason the field exists.

A learner opens a Reading attempt from three weeks ago. The lesson has since been corrected — a question reworded, an answer key fixed. Today the review screen would render **their old answers against the current questions**, with no indication that the two do not match. Answers would appear wrong that were right, or right that were wrong, and nothing on the screen would explain it.

**The rule:**

1. **Compare, do not assume.** On rendering a past attempt, compare the stored `contentVersion` with the current one.
2. **Equal, or either is `null`** → render normally. A `null` is unknown, not a mismatch, and treating it as one would put a warning on every attempt that predates this task.
3. **Different** → render the attempt, and **say so**. The learner keeps their score, their answers and their history; the screen states plainly that the lesson has changed since they sat it, so a discrepancy has an explanation instead of looking like a bug.

**Never**: hide the attempt, recompute the score against new content, or silently substitute the new questions. The attempt is a record of something that happened, which is the same principle `WRT-04` applied to a submitted essay and `BE-03` §6.4 to a band the learner was shown.

### 4.1 Why not store a snapshot of the content instead

It was considered, and it is the more thorough answer: copy the questions into the attempt so a review always renders exactly what was sat.

Rejected for now on cost. It multiplies stored data per attempt, it duplicates content that is already in Git and reviewable there, and `AttemptResponse.correctAnswerSnapshot` already captures the single most important piece — what the answer key said at the time. The version field gives the *detection* for a fraction of the cost. If a full snapshot is ever wanted, this field is what would tell you which attempts need one.

---

## 5. Who does what next

| Task | What it owes |
|---|---|
| Reading lane | Compute and expose the answer-affecting hash for lessons (§2.1); show §4's disclosure on the attempt review screen |
| Writing lane | The same for prompts; `WRT-04`'s submission view is where §4 applies |
| `RD-01` / `WRT-07` | Send `contentVersion` when starting an attempt and when submitting. The server already accepts and stores it |
| `CNT-03` | Readiness scoring can treat a missing version as an unmet criterion once §2.2 exists |
| `VOC-04` | Send it on save. Low stakes — §2.1 explains why a vocabulary provenance version rarely moves |

**Not done here, deliberately.** The hash has to be computed where the content is, and the content lives in the other lane (`CNT-01` §3, and Reading/Writing are the teammate's). Implementing it from this side would mean editing their validators and their content files to enforce a rule they have not agreed to yet. The strategy is the deliverable; the computation follows it.

---

## 6. Traceability

| Source | Contribution |
|---|---|
| `docs/architecture/plat-02-cross-client-api-contract.md` §3.2 | Content references, never keys — §1 |
| `docs/product/cnt-01-content-authoring-and-provenance.md` §3 | Content in Git, which makes a slug stable |
| `docs/architecture/be-02-core-data-model.md` §2.3, §2.4 | The reserved column and the no-FK rule |
| `docs/architecture/be-03-api-endpoints.md` §6.4 | Storing what the learner was shown rather than re-deriving it — §4 |
| `docs/architecture/be-04-draft-reconciliation.md` §2 | Client computes what the server cannot know — §3 |
| `docs/product/wrt-04-submit-review-history.md` §3.2 | A submission is a record of something that happened — §4 |
