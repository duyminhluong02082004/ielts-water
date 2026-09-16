# Reading Vocabulary Loop V1 — Product Spec

Status: Approved (owner-approved product direction)
Date: 2026-09-14
Backlog tasks: `RD-21` (Core), `RD-22` (Contextual Quick Translate), `VOC-06` (Adaptive Vocabulary Review & Smart Collections), `VOC-07` (Vocabulary Rhythm / Calendar & Streak) — see `docs/backlog/master-backlog.md`
Preceding audit: read-only Reading Vocabulary Loop V1 audit, 2026-09-14 (conversation record; no standalone doc)

This document is the canonical record of the approved product direction for the Reading Vocabulary Loop. It is a specification of intended learner-facing behavior, not an implementation plan — implementation is tracked separately per backlog task above. Where this document's own informal priority language ("P0 Core", "P1", "P2") differs from the backlog's formal `Priority` column, see **Backlog mapping** at the end — the backlog's `P0` set is fixed at exactly five foundational tasks and is not expanded here.

## Product goal

Turn vocabulary encountered during Reading into a coherent learning loop:

**Encounter → Get contextual help → Save → Finish Reading → Revisit → Review → Retain**

`/vocabulary` must not primarily feel like a database viewer. It should help the learner answer:

- What should I review now?
- Where did these words come from?
- Which words am I struggling with?
- How consistently have I been learning?

## Surface A — Active Practice

Locked behavior:

- With Show Hint OFF, passage selection keeps the current annotation behavior only.
- With Show Hint ON, selection of a word or short phrase may expose vocabulary assistance.
- Teacher Lexicon is always preferred when the selected vocabulary has a matching authored entry.
- If Teacher Lexicon has no match, the intended fallback is Quick Translate.
- Quick Translate is a utility, not an AI feature.
- Translation must retain containing-sentence context for meaning disambiguation, while returning only the selected word/phrase meaning rather than translating the entire sentence.
- Whole-sentence difficulty should continue to route conceptually to Sentence Help; paragraph-level difficulty to Paragraph Gist.
- Save to My Lexicon appears only after vocabulary help/meaning has been revealed.
- Practice saving is one-click:
  - no folder picker
  - no large modal
  - no required metadata entry
- Save feedback should immediately become a clear saved state.
- Assist usage is counted only when help is actually revealed.
- Reopening the same revealed help in the same attempt should not create repeated usage events.
- Quick Translate credit cost is **not decided yet**.

Full arbitrary Manual Selection remains primarily a post-submit Review capability.

## Surface B — Post-submit Review

Locked behavior:

- Review remains centered on score, mistakes, evidence and learning from the attempt.
- Full Manual Selection / My Lexicon remains available post-submit.
- Add a clear **Vocabulary from this lesson** bridge.
- Current data supports lesson-level semantics, not attempt-level save semantics. Therefore use truthful copy such as:

  > You have 6 saved words from this lesson.

  Do **not** claim:

  > You saved 6 words during this attempt.

  — unless attempt-level provenance is added later.

- Vocabulary count should update immediately when the learner saves another word during Review.
- If lesson vocabulary is due: **"Review N due words →"**. Otherwise: **"View vocabulary →"**.
- Preserve lesson context when navigating to `/vocabulary`.
- Zero-state should guide the learner toward My Lexicon rather than displaying a meaningless zero metric.
- Never auto-redirect after Reading submission.

## Surface C — My Vocabulary

Replace the current filter-first information hierarchy with:

- **Today's Review**
- **From Your Reading**
- **Recently Saved**
- **Browse All**

Existing review/filter/search/sort engines should be reused.

### Today's Review

Show due vocabulary prominently and make the existing review engine the primary action.

### From Your Reading

Reading lessons with saved vocabulary should appear as learner-facing collections/cards. Example:

> **Urban Farming**
> 12 saved words
> 3 ready for review
> Last vocabulary activity: Sep 14

These are derived UI collections, not persisted folders.

**Lesson contextual view**: `/vocabulary?lessonId=...` should feel like continuing that Reading lesson's vocabulary journey, not merely applying an invisible database filter.

### Recently Saved

Show recently encountered vocabulary with useful lesson/context provenance where available.

### Browse All

Keep current Search / Filters / Sort as an advanced browsing surface rather than the page's primary entry point.

## Adaptive Vocabulary Review & Smart Collections

Preserve this approved direction as a follow-up within the October product plan.

A vocabulary review rating changes learner state and future scheduling. Conceptual learner-facing states may include:

- Needs Attention
- Still Learning
- Getting Stronger
- Mastered

Do **not** persist these as manual folders. Smart Collections must be dynamically derived from review state/history. Example: "Needs Attention" should represent vocabulary the learner has recently struggled with, and should automatically change as learning state changes.

Review completion may summarize:

> 12 words reviewed · 3 need attention · 4 are still learning · 5 are getting stronger

In-product reminders may later surface:

> 7 words are due today · 3 were difficult in your last review

External push/email/browser notifications are **not required** for the October MVP.

## Vocabulary Rhythm — desirable October enhancement

Preserve, but do not place on the P0 critical path:

- monthly learning-activity calendar
- active vocabulary days
- current streak
- best streak, if justified
- activity inspection for past dates
- future review projection from `nextReviewAt`

Past, present and future calendar states must remain semantically distinct:

- **past** = actual recorded learning activity
- **today** = current learning/review actions
- **future** = projected review schedule, subject to change

A streak should only count meaningful learning actions such as saving vocabulary or completing vocabulary review, never merely opening the page. Prefer supportive gamification, not guilt-based streak mechanics.

## Architecture constraints

Preserve these explicitly:

- reuse canonical vocabulary storage
- no Practice-specific second vocabulary store
- no manual folder model introduced for lesson collections or learning states
- lesson collections are derived from provenance/lesson information
- smart collections are derived from review state/history
- do not solve cross-lesson vocabulary identity/dedup inside this work — cross-lesson identity remains the responsibility of the existing `VOC-03`/`VOC-04` architecture path
- do not revive historical `dictionaryTranslator.ts`
- Quick Translate provider remains undecided
- AI Reading is not part of this slice

## October scope

### P0 Core

- Surface A vocabulary interaction foundation
- Teacher Lexicon preferred resolution
- one-click Practice save after revealed help
- Review → Vocabulary bridge
- `/vocabulary` information-architecture redesign
- Today / lesson collections / recent / browse-all flow

### P1 / immediate follow-up

- actual contextual Quick Translate provider integration
- Assist usage integration for Quick Translate
- Quick Translate credit-cost decision
- Adaptive Review / Smart Collections
- useful in-product due/difficulty reminders

### P2 / desirable October polish

- Vocabulary Rhythm calendar
- active-days visualization
- streak
- date-level history exploration

### Later / explicitly out of scope

- external notifications
- advanced analytics
- AI-generated Reading assistance
- user-managed folders
- cross-lesson identity migration

## Backlog mapping

This document's "P0 Core" section is the product-priority framing approved by the owner — the single vertical slice that must ship first. It is recorded in the backlog as `RD-21` at Priority **P1**, not `P0`: the backlog's `Priority Definitions` (`docs/backlog/master-backlog.md`, Section 4) fix `P0` at exactly five foundational tasks (`PLAT-01`, `PLAT-02`, `BE-01`, `BE-02`, `ACC-01`) and state P0 is "not to be expanded merely because something feels important." `P1` ("Must Have — required for the product to be credible at its current stage") is the correct formal priority and matches how the equivalent prior work (`RD-02`, `RD-06`, `RD-07`, `VOC-01`, `VOC-02`) was classified. The product intent — ship this first, before the P1/P2 follow-ups below it — is unchanged; only the formal label differs from this document's own section heading.

| This document | Backlog task | Backlog Priority |
|---|---|---|
| P0 Core | `RD-21` — Reading Vocabulary Loop V1 — Core | P1 |
| P1 — Contextual Quick Translate | `RD-22` — Contextual Quick Translate | P1 |
| P1 — Adaptive Review / Smart Collections | `VOC-06` — Adaptive Vocabulary Review & Smart Collections | P1 |
| P2 — Vocabulary Rhythm | `VOC-07` — Vocabulary Rhythm / Calendar & Streak | P2 |
