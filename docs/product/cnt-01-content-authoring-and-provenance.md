# CNT-01 — Content Authoring Boundaries and Provenance

**Status:** Decided
**Date:** 18 September 2026
**Scope:** For each content type — who authors it and where, what would move it off developer-only authoring, and on what basis each item may be published
**Where:** `apps/web/src/data/contentProvenance.ts`, adopted in `apps/web/src/data/writing/**`, checked by `npm run verify:provenance`
**Backlog task:** `CNT-01` (P1) — gates `CNT-02`, `CNT-03`, `CNT-05`
**Decides, for others:** `CNT-05` may not start until this record says a content type should move off developer-only authoring. It does not say that yet — see §3.

---

## 1. Why this document exists

`CNT-01`'s backlog cell was one sentence with no scope statement, like `BE-03`'s was: *"Per content type … what stays developer-authored vs. eventually Teacher/Admin-editable, and confirm provenance/licensing is clean."*

Two separate questions are bundled there, and they have different kinds of answer:

- **Authoring boundary** — an engineering and product decision, made below in §3.
- **Provenance and licensing** — partly a decision (§4 defines how a claim is made and checked) and partly an **audit finding**, which is §5. The audit does not come out clean, and §5 says exactly how.

One thing this record is careful about: *"confirm provenance is clean"* is not something a document can do by assertion. What §4 builds is the means to state a claim and check its internal consistency; what §5 reports is which items have actually made one.

---

## 2. What counts as content here, and what does not

| | Content? | Why it matters |
|---|---|---|
| Reading lessons, passages, questions, answer keys | **Yes** | Authored, shipped, shared by every learner |
| Writing prompts, chart data, Vietnamese guidance | **Yes** | Same |
| Teacher Lexicon entries inside a lesson | **Yes** | Authored alongside the lesson that introduces them |
| Listening audio, transcripts, questions | **Yes** (none authored yet — `LST-01`) | §3.4 |
| The four IELTS criteria framework (`writingRubricFramework`) | **Yes** | Authored Vietnamese prose, shipped once per task type |
| A learner's saved vocabulary, notes, attempts, submissions | **No — learner data** | Owned by the learner (`VOC-03`, `WRT-04`). Not editable by a teacher, not versioned as content, not in scope for `CNT-05` |

That last row is the distinction most worth stating. `SavedVocabularyItem` and `VocabularyProvenance` look like content because they carry words, but `VOC-03` made them learner-owned, and a CMS that could edit them would be editing somebody's private study record. Content and learner data go in opposite directions across the same boundary.

---

## 3. The authoring boundary

**Decision: every content type stays developer-authored, in Git, for now.** Not by default — because the alternative was examined per type and the trigger for moving is written down.

The current arrangement is not a limitation to work around. Content in Git means every lesson and prompt arrives through a PR, which is the only review step this project has, and `WRT-02` is the worked example of why that matters: **two factual errors in Task 1 key features passed every automated check and were caught by a human reading the data against the prose.** A CMS-lite would have removed exactly that review.

### 3.1 Reading lessons — developer-authored

A lesson is a large structured object: paragraphs with ids, questions across several types, answer keys, evidence spans pointing back into the passage. `validateReadingLesson` exists because those references can be internally inconsistent in ways a human reading a form would not notice.

**Trigger to revisit:** a teacher who is not a developer needs to publish or correct a lesson without waiting for a PR, and that need is recurring rather than one-off. Until then, `TCH-01`'s readiness audit is the teacher-facing surface, not an editor.

### 3.2 Writing prompts — developer-authored

Same structure argument, plus one specific to Writing: `guidance.requirements`, `outline`, `keyIdeas` and `keyFeatures` are Vietnamese prose that a learner reads as authoritative, and `keyFeatures` makes **numeric claims about chart data** that must match the chart. `verify:writing` group 5 pins those claims precisely because they had already gone wrong once.

**Trigger to revisit:** the same as Reading, and it should move at the same time or not at all — one content type behind a CMS and another behind a PR is two review standards for one library.

### 3.3 Teacher Lexicon — developer-authored, with the lesson

A lexicon entry only means anything in the context of the passage that introduces it. Separating its authoring from the lesson's would let the two drift, which is the failure `VOC-03` invariant 7 already guards against on the identity side.

### 3.4 Listening — not yet authored, and the highest licensing risk of the four

`LST-01` has not authored anything, so there is nothing to audit. But the decision is worth recording before there is:

Audio is **not** like text. A recording carries a performer's rights as well as the script's, so three routes exist and they are not equivalent — commission or record it (originating both), licence it (needing an agreement the project actually holds), or synthesise it (needing a TTS licence that permits redistribution, which not all do). Text can be rewritten in an afternoon if its provenance turns out to be unusable; a lesson built around an audio file cannot.

**Decision: `LST-01` must state provenance per audio asset before any lesson is built on it**, using the same claim shape as §4. This is the cheapest possible moment to require that.

---

## 4. How a provenance claim is made, and the one rule

`apps/web/src/data/contentProvenance.ts`:

```ts
ContentProvenance {
  origin: "ORIGINAL" | "ADAPTED" | "PUBLIC_DOMAIN" | "LICENSED" | "UNVERIFIED"
  author            // a person or the project — never a bare role
  sourceTitle?, sourceUrl?, licence?
  unverifiedReason? // what is unknown, and who can answer it
  note?
}
```

### 4.1 `UNVERIFIED` is a first-class value

Content whose origin nobody has established is a **known-unknown**, not a bug to hide behind a confident-sounding string. Making it expressible is the point: the alternative is what this repo already had, where *"Teacher-created Demo"* reads like an answer and is not one.

It carries one rule, enforced by the validator rather than by discipline:

> **`status: "PUBLISHED"` with `origin: "UNVERIFIED"` is an error.** `UNVERIFIED` is allowed to exist. It is not allowed to ship.

`unverifiedReason` is required, so the state is actionable rather than a shrug.

### 4.2 The credit line is derived, never typed twice

`source` (the displayed string) is produced by `formatProvenance(provenance)`. The validator rejects a `source` that disagrees with the claim behind it — otherwise the credit a learner reads is not the claim anyone reviewed.

### 4.3 `ORIGINAL` may not also cite a source

An `ORIGINAL` claim with a `sourceUrl` or `sourceTitle` is rejected. This specific check exists because it describes the realistic path by which an adapted passage acquires an "original" label: someone keeps the reference they worked from and changes only the origin field.

### 4.4 `author` may not be a bare role

*"Teacher-created"* names no one. A role cannot be asked a follow-up question in six months, and answering that question is the entire value of recording provenance.

---

## 5. The audit, as of 18 September 2026

### 5.1 Writing — declared, and checkable

All nine prompts carry `ORIGINAL_PROVENANCE`: origin `ORIGINAL`, author *"IELTS Water project (WRT-02)"*, covering prompt text, chart data and Vietnamese guidance. Each one validates, each may publish, and each credit line is derived. `verify:provenance` group 2 checks all of that per prompt.

The chart data deserves a note: the figures in the three Task 1 prompts are **invented for this repository**, not taken from a real dataset. That is what makes `ORIGINAL` true of them. It also means they must never be presented as real statistics, which is a content rule for any future prompt author.

### 5.2 Reading — not declared

Six lessons, six free-text `source` strings, and **no structured claim anywhere**:

| Lesson | Current `source` |
|---|---|
| `kakapo-demo` | `"Demo lesson for IELTS Water"` |
| `urban-farming-demo` | `"Teacher-created Demo"` |
| `urban-noise-demo` | `"Teacher-created Demo"` |
| `expertise-practice-demo` | `"Teacher-created Demo"` |
| `full-reading-test-demo` | `"Teacher-created Full Test Demo"` |
| `complete-ielts-reading-exam` | `"Composed from Urban Farming, The Psychology of Urban Noise, and Practice, Talent and the Making of an Expert"` |

**What is true, stated precisely:** none of these says whether the passage text was written for this project or derived from somewhere else, and none names a licence or an author who could be asked. *"Teacher-created Demo"* describes a role, and the last one describes how the composite test was assembled from the other three — an internal composition note, which is a different fact from provenance and is currently sitting in the field meant for it.

**What is not true, and must not be claimed:** that a licensing problem has been found. It has not. This audit establishes that a claim has **not been made**, which is a weaker and more useful finding. The passages may well be entirely original — the point is that the repository does not say so, and the person who wrote them is the only one who can.

**Open item, with an owner.** The Reading lessons are `@duyminhluong02082004`'s to declare, so this record does not touch those files. For each of the six: origin, and for anything not `ORIGINAL`, the source and the licence. The composite's field should hold a provenance claim, with the composition note moving to `note`.

This is not a hypothetical concern for a graded project. A passage adapted from an encyclopaedia or lifted from a published practice test is an academic-integrity question as much as a legal one, and the difference between *"original"* and *"adapted, with attribution"* is one line of data recorded now versus an unanswerable question later.

### 5.3 The rubric framework — declared implicitly, not structurally

`writingRubricFramework.ts` is authored Vietnamese prose with no `source` field at all, because it is not a per-item content object. Its own header says it renders the four public IELTS criteria as a lens rather than a scale; the load-bearing claim — that `examinerLooksFor` is a plain-Vietnamese rendering of what a criterion means and **not the official descriptor text** — is one file away, on the field's declaration in `writing.types.ts`.

That is the right claim to be making, since the official band descriptors are Cambridge/IDP/British Council copyright and paraphrasing their meaning is the safe route. It is worth moving into the rubric module's own header, where an author writing a new criterion would actually read it: a constraint on authored prose stated only in the type definition is a constraint the next author may never see. Small enough to fold into `WRT-05`, which touches this area next.

Recorded here rather than given a field: a single module does not need the per-item shape, but the claim needed to be written down somewhere, and this is somewhere.

### 5.4 No repository licence

There is no `LICENSE` file. That is a separate question from content provenance — it governs the code — and it belongs to whoever decides how this repository is published after grading. Noted because an audit that mentions licensing and not this would be incomplete.

---

## 6. What was verified

`npm run verify:provenance` — **52 assertions, 3 groups**:

1. The validator fed deliberately broken claims: a blank author, `ADAPTED` with no source, `ADAPTED`/`LICENSED` with no licence, `PUBLIC_DOMAIN` with no source, `UNVERIFIED` with no reason, and `ORIGINAL` that also cites a source — each caught, on the right field. Plus `mayPublish` refusing `UNVERIFIED` and allowing the four established origins.
2. Every Writing prompt: claim consistent, publishable, credit line derived. Then through the real `validateWritingPrompt`, including a `PUBLISHED` + `UNVERIFIED` prompt being rejected and a hand-typed credit line being rejected.
3. §5.2's audit **pinned as a number**: if any Reading lesson gains a structured claim, this check fails with a message saying §5.2 is now out of date. A document that quietly stops being true is worse than one that breaks a build.

Also: `tsc` clean, `verify:writing`'s existing 55 assertions still pass unchanged against the new validator rules, and lint holds at `apps/web`'s baseline.

---

## 7. Handoff

| Task | What this settles for it |
|---|---|
| `CNT-02` | Content stays in Git, so a content id is a Git-authored slug and a revision identifier is a property of the repository, not of a database row. `BE-02` reserved `contentVersion` on `Attempt` and `VocabularyProvenance`; `CNT-02` decides what goes in it and what happens when content changes under an existing attempt |
| `CNT-03` | Readiness scoring extends to Writing and Listening. A provenance claim that is missing or `UNVERIFIED` should count against readiness — `mayPublish` is the predicate |
| `CNT-05` | **Not unblocked.** §3 says no content type moves off developer-only authoring yet, and names the trigger for each |
| `LST-01` | §3.4 — provenance per audio asset, stated before any lesson is built on it |
| Reading lane | §5.2 — six lessons to declare |

---

## 8. Traceability

| Source | Contribution |
|---|---|
| `docs/backlog/master-backlog.md` — `CNT-01`, `CNT-02`, `CNT-03`, `CNT-05`, `LST-01` | The one-line scope this record expands, and the gate `CNT-05` waits on |
| `docs/product/wrt-01-writing-mvp-specification.md` §6, §7 | The prompt shape and the guidance layer that made per-item provenance necessary |
| `docs/product/wrt-02-*` / `apps/web/scripts/verify-writing-library.ts` | The two factual errors that a human review caught and automation did not — §3's argument for keeping content behind a PR |
| `docs/architecture/voc-03-cross-skill-vocabulary-architecture-decision.md` | Learner-owned vocabulary as learner data, not content (§2) |
| `docs/architecture/be-02-core-data-model.md` §2.3, §4 | `lessonId` as a content reference and `contentVersion` reserved for `CNT-02` |
| `apps/web/src/data/reading/**`, `apps/web/src/data/writing/**` | The audited items in §5 |
