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

## 4. How a provenance claim is made, and what is actually enforced

`apps/web/src/data/contentProvenance.ts`:

```ts
ContentProvenance {
  origin: "ORIGINAL" | "ADAPTED" | "PUBLIC_DOMAIN" | "LICENSED" | "UNVERIFIED"
  author            // a person or the project — see §4.4
  sourceTitle?, sourceUrl?, licence?
  unverifiedReason? // what is unknown, and who can answer it
  note?
}
```

### 4.0 Which rules are checked, and where — because the distinction matters

Two layers, and conflating them would overstate what this shape guarantees:

| Rule | Checked by | Applies to |
|---|---|---|
| `author` is non-empty | `validateContentProvenance` | any content type that calls it |
| `ADAPTED` / `PUBLIC_DOMAIN` / `LICENSED` name a source | `validateContentProvenance` | same |
| `ADAPTED` / `LICENSED` state a licence | `validateContentProvenance` | same |
| `UNVERIFIED` gives a reason | `validateContentProvenance` | same |
| `ORIGINAL` does not also cite a source (§4.3) | `validateContentProvenance` | same |
| `PUBLISHED` + `UNVERIFIED` is an error (§4.1) | `validateWritingPrompt` | **Writing only, so far** |
| the credit line matches the claim (§4.2) | `validateWritingPrompt` | **Writing only, so far** |
| `author` is not a bare role (§4.4) | **nobody — convention only** | everyone |

Two consequences worth stating rather than leaving to be discovered:

**The two rules that matter most are the two that are Writing-only.** They live in `validateWritingPrompt` because they need fields — `status`, `source` — that belong to the content item, not to the provenance claim. When Reading adopts the shape, `validateReadingLesson` has to add the same two checks or it gets the weaker half. That is a real gap, named here so adoption is not assumed to be free.

**§4.4 is a convention, not a check** — see §4.4 for why no heuristic was added.

### 4.1 `UNVERIFIED` is a first-class value

Content whose origin nobody has established is a **known-unknown**, not a bug to hide behind a confident-sounding string. Making it expressible is the point: the alternative is what this repo already had, where *"Teacher-created Demo"* reads like an answer and is not one.

It carries one rule, enforced for Writing by `validateWritingPrompt`:

> **`status: "PUBLISHED"` with `origin: "UNVERIFIED"` is an error.** `UNVERIFIED` is allowed to exist. It is not allowed to ship.

`unverifiedReason` is required by the shared validator, so the state is actionable rather than a shrug.

### 4.2 The credit line is derived, never typed twice

`source` (the displayed string) is produced by `formatProvenance(provenance)`. `validateWritingPrompt` rejects a `source` that disagrees with the claim behind it — otherwise the credit a learner reads is not the claim anyone reviewed.

### 4.3 `ORIGINAL` may not also cite a source

An `ORIGINAL` claim with a `sourceUrl` or `sourceTitle` is rejected. This specific check exists because it describes the realistic path by which an adapted passage acquires an "original" label: someone keeps the reference they worked from and changes only the origin field.

### 4.4 `author` should not be a bare role — a convention, deliberately unchecked

*"Teacher-created"* names no one. A role cannot be asked a follow-up question in six months, and answering that question is the entire value of recording provenance.

**This is an authoring convention. Nothing enforces it**, and the validator only requires `author` to be non-empty. An earlier draft of this record described it alongside the checked rules, which overstated what the code does — caught in review by `@duyminhluong02082004`.

No heuristic was added, and that is the right outcome rather than a gap to close later. Detecting a "bare role" means matching words like *teacher*, *admin*, *author* — which would reject a legitimate name containing one of them, accept `"the team"`, and vary by language in a project whose content is authored in Vietnamese and English. A check that is wrong in both directions is worse than a stated convention, because it would be trusted. Whether a name can actually be asked a question is a reviewer's judgement, and the PR is where that judgement already happens (§3).

---

## 5. The audit — taken 18 September 2026, answered by the Reading lane 21 September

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

**Answered on 21 September 2026 by `@duyminhluong02082004`**, reviewing #56. Their determinations, recorded here as given:

| Lesson | Determination | Claim to record |
|---|---|---|
| `urban-farming-demo` | Project-original; repo history confirms | `ORIGINAL` |
| `urban-noise-demo` | Project-original; repo history confirms | `ORIGINAL` |
| `expertise-practice-demo` | Project-original; repo history confirms | `ORIGINAL` |
| `full-reading-test-demo` | A technical fixture, not learner content | `ORIGINAL`, with `note` saying it is a fixture |
| `complete-ielts-reading-exam` | A composition of the three above — should reference its components rather than claim independent authorship | see §5.5 |
| `kakapo-demo` | **Not `ORIGINAL`.** See §5.6 | `UNVERIFIED` |

Applying these to the lesson files is still theirs — this record does not touch them, and `verify:provenance` group 3 stays pinned until they do.

### 5.3 The rubric framework — declared implicitly, not structurally

`writingRubricFramework.ts` is authored Vietnamese prose with no `source` field at all, because it is not a per-item content object. Its own header says it renders the four public IELTS criteria as a lens rather than a scale; the load-bearing claim — that `examinerLooksFor` is a plain-Vietnamese rendering of what a criterion means and **not the official descriptor text** — is one file away, on the field's declaration in `writing.types.ts`.

That is the right claim to be making, since the official band descriptors are Cambridge/IDP/British Council copyright and paraphrasing their meaning is the safe route. It is worth moving into the rubric module's own header, where an author writing a new criterion would actually read it: a constraint on authored prose stated only in the type definition is a constraint the next author may never see. Small enough to fold into `WRT-05`, which touches this area next.

Recorded here rather than given a field: a single module does not need the per-item shape, but the claim needed to be written down somewhere, and this is somewhere.

### 5.4 No repository licence

There is no `LICENSE` file. That is a separate question from content provenance — it governs the code — and it belongs to whoever decides how this repository is published after grading. Noted because an audit that mentions licensing and not this would be incomplete.

### 5.5 A composite's provenance is no stronger than its weakest component

`complete-ielts-reading-exam` has no passage text of its own: it remaps the paragraphs and questions of `urban-farming-demo`, `urban-noise-demo` and `expertise-practice-demo`. Claiming `ORIGINAL` for it would assert authorship of text it does not contain, and would leave the claim unchanged if a component's provenance later weakened.

**Decision: a composite inherits, and inherits the weakest.** Its claim references its components, and its effective origin is the weakest of theirs — so if any component became `UNVERIFIED`, the composite is `UNVERIFIED` too, automatically rather than by someone remembering to update it. All three components are project-original today, so the composite is clean; the rule matters for the day one of them is not.

The existing string — *"Composed from Urban Farming, …"* — is the right information in the wrong field. It belongs in `note`; the composition itself belongs in the claim.

This needs a shape that `ContentProvenance` does not yet have (a component reference list). It is deliberately **not** invented here: `CNT-02` owns content identity and revision, a composite is exactly a content item whose identity depends on others', and designing the reference shape twice would be worse than designing it there.

### 5.6 `kakapo-demo` — declared `UNVERIFIED`, and what that now means

`@duyminhluong02082004`'s account, recorded as given: the passage began from **Cambridge IELTS 20, Test 1, Passage 1 — "The Kākāpō"** as a starting point, and was then rewritten into a different version with AI assistance. That work predates the current repository history, so Git cannot verify how much of the original survived. They chose `UNVERIFIED` over claiming either `ORIGINAL` or `ADAPTED`, and stated explicitly that this is not an admission that the repository contains an infringement.

**That is the right call**, and it is §4.1 working as intended: `UNVERIFIED` exists precisely so that "I do not know" can be recorded instead of rounded to the nearest confident answer. A guessed `ORIGINAL` here would have been the §4.3 failure mode in its purest form.

**But it has a consequence this record must not soften.** §4.1 says `PUBLISHED` + `UNVERIFIED` is an error, and `kakapo-demo` is `PUBLISHED` — it is the project's main demo lesson. Nothing breaks mechanically today, because that rule currently lives in `validateWritingPrompt` and Reading has not adopted the shape (§4.0). But the rule is a decision about content, not about Writing, and the honest reading is that **this lesson is currently outside it.**

What is and is not at issue, as precisely as I can put it:

- Copyright protects **expression**, not facts or topic. A passage that kept only the subject — a nocturnal flightless parrot, its conservation status — and was genuinely rewritten is not a derivative work. One that tracks the original's sentences, structure and phrasing closely is, however much was paraphrased.
- Which of those happened is **an answerable question**, not a permanent unknown: the source is a published book, and comparing it against the shipped passage settles it. "Git cannot verify it" is true and is not the same as "it cannot be established".
- Cambridge IELTS material is not licensed for redistribution or for derivative works, so if expression did survive, neither `ADAPTED` nor `LICENSED` would be available — those claims need a licence the project does not hold.
- For a graded thesis this sits alongside the legal question rather than under it. Shipping a close derivative of a published practice test is an academic-integrity exposure that does not depend on anyone bringing a copyright claim.

**I am not in a position to settle it**: I have not seen the Cambridge passage, and the legal judgement is not mine to make. What I can say is that the question is narrow, it is answerable by one comparison, and it is confined to this one lesson — the composite in §5.5 draws on the other three, so no other content is affected.

Three routes, in the order I would take them:

1. **Compare and resolve.** Read the shipped passage against Cambridge IELTS 20 Test 1 Passage 1. If no substantial expression survives, the claim becomes `ORIGINAL` with a `note` recording that the topic came from there and the comparison was done — verified rather than assumed, and the lesson stays published.
2. **Rewrite from the facts.** If expression did survive, rewrite the passage from source material about kākāpō conservation without the original to hand. The topic is not the problem and does not need to change.
3. **Unpublish while it is open.** `status: "DRAFT"` keeps the lesson in the repository and out of anything released. Worth knowing the cost before choosing it: `kakapo-demo` is referenced by `BE-02`'s worked examples, `api:check` fixtures and several records, so this is a visible change rather than a quiet one.

Doing nothing is the one option this record argues against, because the cost of resolving it only rises — after submission, "we did not check" is not a position anyone can improve on.

---

## 6. What was verified

`npm run verify:provenance` — **52 assertions, 3 groups**:

1. The validator fed deliberately broken claims: a blank author, `ADAPTED` with no source, `ADAPTED`/`LICENSED` with no licence, `PUBLIC_DOMAIN` with no source, `UNVERIFIED` with no reason, and `ORIGINAL` that also cites a source — each caught, on the right field. Plus `mayPublish` refusing `UNVERIFIED` and allowing the four established origins.
2. Every Writing prompt: claim consistent, publishable, credit line derived. Then through the real `validateWritingPrompt`, including a `PUBLISHED` + `UNVERIFIED` prompt being rejected and a hand-typed credit line being rejected.
3. §5.2's audit **pinned as a number**: if any Reading lesson gains a structured claim, this check fails with a message saying §5.2 is now out of date. A document that quietly stops being true is worse than one that breaks a build. Still pinned at six — §5.2's determinations were made in review but the lesson files have not been changed.

What these assertions do **not** cover: §4.4's convention (nothing enforces it — §4.0), and the two Writing-only rules as applied to Reading, which do not exist yet.

Also: `tsc` clean, `verify:writing`'s existing 55 assertions still pass unchanged against the new validator rules, and lint holds at `apps/web`'s baseline.

---

## 7. Handoff

| Task | What this settles for it |
|---|---|
| `CNT-02` | Content stays in Git, so a content id is a Git-authored slug and a revision identifier is a property of the repository, not of a database row. `BE-02` reserved `contentVersion` on `Attempt` and `VocabularyProvenance`; `CNT-02` decides what goes in it and what happens when content changes under an existing attempt |
| `CNT-03` | Readiness scoring extends to Writing and Listening. A provenance claim that is missing or `UNVERIFIED` should count against readiness — `mayPublish` is the predicate |
| `CNT-05` | **Not unblocked.** §3 says no content type moves off developer-only authoring yet, and names the trigger for each |
| `LST-01` | §3.4 — provenance per audio asset, stated before any lesson is built on it |
| Reading lane | §5.2 — determinations made; applying them to the lesson files, and adding the two Writing-only checks to `validateReadingLesson` (§4.0), remain |
| `kakapo-demo` | §5.6 — one comparison settles it; open until it is made |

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
