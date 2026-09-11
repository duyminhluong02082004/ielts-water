# CLAUDE.md — IELTS Water Project Instructions

## Project Identity

This project is IELTS Water, a Next.js learning platform for IELTS preparation.

It is not just a test-taking app. The long-term goal is to become a full IELTS learning ecosystem covering Reading, Listening, Writing, and Speaking.

The current development priority is Reading.

Multiple collaborators may work on this project concurrently, coordinated through `docs/backlog/master-backlog.md` — the single source of truth for task, status, dependencies and who currently holds a task. A task is claimed by setting its `Status` to `In Progress — @handle` there, as the first commit on the task branch, pushed immediately. Notion is **archive only** as of 26 August 2026 and must not be used to decide what is being worked on. Work merges via feature branches/PRs into `main`. Never infer task ownership from commit author alone — commit identity has been wrong in this repo's history. Before branching, fetch and branch from current `main`. Merged feature branches are preserved (not deleted) as internship/project evidence.

## Project Root

Project root:

D:\IeltsWater\IeltsWaterProject

Next.js web app:

D:\IeltsWater\IeltsWaterProject\apps\web

Important folders:

- apps/web/src/app
- apps/web/src/components
- apps/web/src/data
- apps/web/src/lib
- apps/web/src/services
- apps/web/src/storage
- apps/web/src/styles
- apps/web/src/types

## Current Reading Status

Reading currently has core functionality for:

- listing Reading lessons
- selecting lesson scope
- choosing full test / passage / question group / question type
- taking Exam / Practice attempts
- submitting answers
- reviewing answers
- showing answer evidence / analysis
- saving attempt drafts/history

This part is on the right track.

However, Study Mode is not complete.

Do not assume current Study Mode is product-ready.

## Current Priority

The next major product goal is to build the first real Reading Study Mode vertical slice: Kakapo Study Lab.

Target route:

/reading/kakapo-demo/study

The goal is to make this route feel like an interactive reading lab, not just a page with a passage and a vocabulary list.

## Product Vision for Study Mode

Study Mode should help learners understand difficult IELTS Reading passages before or during practice.

The learner should feel:

"I click the word, sentence, or paragraph I do not understand, and the system explains exactly that thing in context."

Study Mode should include:

1. Vocabulary Preview
2. Guided Reading Lab
3. Passage Map
4. Sentence Breakdown
5. Rich Lexicon
6. Save-to-Lexicon / Vocab Pack
7. Later: quizzes and spaced review

## Desired Learner Flow

A typical Reading learner journey:

1. Search for a Cambridge-style Reading lesson, e.g. Cam 10–20.
2. Choose what to practise:
   - full test
   - one passage
   - selected question type
   - selected question group
   - custom time limit
3. Choose mode:
   - Exam Simulation: no assist, like the real IELTS exam.
   - Guided Practice: answer questions with limited support.
   - Study First: understand a difficult passage before answering.
4. In Study First:
   - preview important vocabulary
   - read passage with inline keyword support
   - open sentence breakdowns
   - use passage map
   - save important vocabulary
5. During attempt:
   - learner may highlight their guessed evidence for a question.
6. After submit:
   - score / accuracy
   - answer review
   - official evidence
   - learner guessed evidence
   - evidence mismatch
   - error pattern analysis
   - vocabulary from mistakes
   - recommended next practice

## Study Mode Requirements

### 1. Vocabulary Preview

Before reading, learners may view a vocabulary table.

Default columns:

- Word/Phrase
- IPA
- Meaning in English
- Synonymous Words and Antonyms
- Nghĩa tiếng Việt
- Example Sentence

Future filters:

- B1 / B2 / C1 / C2
- Important keywords only
- Question-critical words only
- Order by paragraph
- Group by topic/domain
- Hide words the user already knows
- Save selected words

Default order should be paragraph / reading order, because it helps learners read smoothly from top to bottom.

### 2. Guided Reading Lab

The learner reads the passage directly.

Important words/phrases should be visually marked inside the passage.

Clicking a marked word or phrase should open a rich lexicon panel.

The UI must be data-driven. Do not hard-code individual Kakapo words inside the React component.

### 3. Rich Lexicon Panel

When available, the panel should show:

- word/phrase
- level
- type
- source
- UK IPA
- US IPA
- Vietnamese meaning
- Simple English
- Context meaning
- Collocations
- Synonyms / alternatives
- Antonyms if available
- Example Bank with English and Vietnamese examples
- Save to My Lexicon
- Mark as known / difficult

Example target phrase:

critically endangered

Target content quality:

Vietnamese meaning:
cực kỳ nguy cấp

Simple English:
at an extremely high risk of extinction

Context:
The kākāpō population is so small that the species needs intensive protection.

Collocations:

- critically endangered species
- be listed as critically endangered
- protect critically endangered wildlife
- become critically endangered

Synonyms:

- gravely threatened
- at severe risk
- on the brink of extinction

### 4. Sentence Breakdown

Each paragraph should have a Breakdown action.

Clicking Breakdown should show a sentence chooser.

Clicking a sentence should show:

- Original
- Simple English
- Vietnamese
- Chunk-by-chunk
- Grammar skeleton
- Reading function

Example sentence:

The kākāpō is a nocturnal, flightless parrot that is critically endangered and one of New Zealand's unique treasures.

Target breakdown:

Original:
The kākāpō is a nocturnal, flightless parrot that is critically endangered and one of New Zealand's unique treasures.

Simple English:
The kākāpō is a parrot from New Zealand. It is active at night, cannot fly, and is in serious danger of extinction.

Vietnamese:
Kākāpō là một loài vẹt của New Zealand. Nó hoạt động về đêm, không biết bay và đang có nguy cơ tuyệt chủng nghiêm trọng.

Chunk-by-chunk:

The kākāpō is a nocturnal, flightless parrot
→ Kākāpō là một loài vẹt hoạt động về đêm và không biết bay

that is critically endangered
→ đang bị đe dọa tuyệt chủng nghiêm trọng

and one of New Zealand's unique treasures
→ và là một trong những báu vật độc đáo của New Zealand

Grammar skeleton:
Subject + is + noun phrase + relative clause.

Reading function:
This opening sentence introduces the species and its conservation importance.
Câu mở đầu giới thiệu loài vật và tầm quan trọng bảo tồn của nó.

## Important Files

Reading routes:

- apps/web/src/app/reading/page.tsx
- apps/web/src/app/reading/[testId]/start/page.tsx
- apps/web/src/app/reading/[testId]/exam/page.tsx
- apps/web/src/app/reading/[testId]/study/page.tsx
- apps/web/src/app/reading/[testId]/attempts/[attemptId]/page.tsx

Reading Study files:

- apps/web/src/components/reading-study/ReadingStudyPage.tsx
- apps/web/src/components/reading-study/StudyModeGuideSteps.tsx
- apps/web/src/components/reading-study/ReadingLessonReadinessPanel.tsx
- apps/web/src/lib/reading-study/readingStudyResolver.ts
- apps/web/src/lib/reading-study/v26ReadingDataAdapter.ts
- apps/web/src/lib/reading-study/vocabPackBuilder.ts
- apps/web/src/storage/reading-study/vocabPackStorage.ts
- apps/web/src/styles/readingStudy.module.css
- apps/web/src/types/readingStudy.types.ts

Reading data files:

- apps/web/src/data/reading/full-reading-test-demo.ts
- apps/web/src/data/reading/kakapo-demo.ts
- apps/web/src/data/reading/urban-farming-demo.ts
- apps/web/src/data/reading/reading-lessons.ts
- apps/web/src/data/reading/validateReadingLesson.ts

Reading Exam files:

- apps/web/src/components/reading-exam/ReadingExamPage.tsx
- apps/web/src/components/reading-exam/PassagePanel.tsx
- apps/web/src/components/reading-exam/QuestionPanel.tsx
- apps/web/src/components/reading-exam/StudyAssistDrawer.tsx
- apps/web/src/lib/reading-exam/readingScopeConfig.ts
- apps/web/src/lib/reading-exam/readingExamUrl.ts
- apps/web/src/lib/reading-exam/scoring.ts
- apps/web/src/services/reading-exam/attemptService.ts
- apps/web/src/storage/reading-exam/attemptDraftStorage.ts

## Architecture Principles

The system must be:

- automation-first
- data-driven
- scalable
- learner-friendly
- easy to extend

Long-term pipeline:

raw lesson package
→ adapter / validator
→ canonical ReadingLesson + ReadingStudyData
→ Exam / Practice / Review / Study / Lexicon / Vocab Pack render automatically
→ analytics events are recorded
→ personalized advice is generated

Do not create one-off UI that only works for Kakapo.

Kakapo is only a demo lesson package to prove the pipeline.


## Current Lexicon Checkpoint

Study Mode Lexicon now uses a Sources vs Destination architecture.

Sources:

- Teacher Lexicon
- Looked-up Words
- Manual Selections

Destination:

- My Lexicon

Current completed state:

- Lexicon modal has 4 tabs:
  - Teacher Lexicon
  - Looked-up Words
  - Manual Selections
  - My Lexicon
- My Lexicon is visually styled as the saved destination.
- Lexicon modal uses a compact source bar.
- Exit-to-Practice save prompt has 3 vertical cards:
  - Teacher Pack
  - Looked-up Words
  - Manual Selections
  - (A 4th "Everything" card existed earlier but was removed: once Teacher Pack saves the full lexicon and Manual Selections auto-save on creation, "Everything" produced the same result as Teacher Pack in the common case.)

Save-state rules:

- Teacher Pack creates a real UserVocabPack and upserts entries into My Lexicon.
- Looked-up Words only upserts SavedLexiconItems into My Lexicon.
- Manual Selections only upserts SavedLexiconItems into My Lexicon — this happens immediately when the selection is created (see below), not as a separate later step.
- Looked-up Words and Manual Selections must not create UserVocabPack records.
- Looked-up Words and Manual Selections must not suppress future Teacher Pack prompts.

Implemented (Phase 2 — Done, verified 2026-08-20):

Manual Selection in Study Mode. Also reused, via the same canonical popover and storage, in post-submit Reading Review (in-place post-submit on the exam route, and the historical per-attempt Review route) — this extends beyond Study Mode alone.

Manual Selection rules (as actually implemented):

- User can select a word, phrase, or short span in the passage.
- The system cleans broken partial-word selections (snaps to word boundaries).
- Does not aggressively expand phrase boundaries — never grows onto a whole neighboring word that wasn't part of the original drag.
- Does not auto-translate selected fragments.
- Captures selected text (editable), full context sentence, location, and a user note/meaning — the note is **required**, not optional; Save stays disabled until one is typed.
- Saving adds the item to Manual Selections and upserts it into My Lexicon in the same action — a valid manual selection auto-saves to My Lexicon at creation, it is not a two-step "capture, then save later" flow.
- User can still save (or re-save, e.g. after using My Lexicon Remove, which clears only the saved state) a manual selection into My Lexicon individually or via bulk "Save N manual selections" — this matters for the un-saved-then-still-present edge case, not the primary flow.
- Manual selections do not become teacher-style passage hotspots (no `LexiconEntry`, never persisted as shared lesson content) — they render their own distinct "NOTE" marker instead.

Next planned phase:

`RD-06` — Post-Submit Vocabulary Capture Toggle & Persistent Annotations (see `docs/backlog/master-backlog.md`). Planning/documentation only as of this checkpoint; do not begin implementation until that task is explicitly picked up.

## Future Features to Anticipate

The system should eventually support:

- personalized vocabulary lists
- vocab quiz generation
- spaced review
- mobile vocab companion
- push notifications / reminders
- comments under questions
- community discussion
- report wrong answer/evidence to teacher
- teacher/admin verification
- aggregate stats on commonly missed questions
- progress and consistency ranking
- learner analytics
- targeted practice recommendation

Important future analytics events:

- user_answered_question
- user_changed_answer
- user_highlighted_evidence
- user_clicked_vocab
- user_saved_word
- user_opened_sentence_breakdown
- user_reviewed_wrong_answer
- user_completed_vocab_quiz

## Evidence Guess Highlight Feature

In the future, during an attempt, the learner should be able to highlight the passage text they believe supports a question.

Fast UX idea:

Active question = default evidence target.
When the learner highlights text, attach it to the active question.

After submit, Review should compare:

Learner's guessed evidence
vs
Official evidence

This helps diagnose wrong answers.

## Working Rules

Do not make tiny technical changes that are invisible to the learner.

Prioritize complete learner flows / vertical slices.

A task is only satisfying if it creates something visible and testable in the browser.

Before implementation, explain:

1. What learner flow this task improves
2. What route to test
3. What should visibly change

After implementation, summarize:

1. Changed files
2. What changed
3. How to test in browser
4. Build result
5. Any risks

## Coding Rules

Prefer CSS Modules for reusable UI styling.

Keep dynamic inline styles minimal.

Do not modify Exam / Practice / Review behavior unless the task explicitly asks for it.

Do not install packages unless explicitly approved.

Do not run destructive commands.

Do not commit changes unless explicitly told to.

Do not paste the full V26 HTML file into the app.

Do not import HTML files as source data.

Do not hard-code individual Kakapo words in component logic.

Data can contain Kakapo words. UI logic must stay generic.

## Validation

When changing frontend code, run:

npm run build

Do not run lint if there is a known unrelated lint issue.

Browser acceptance tests matter more than build success alone.

A build passing is not enough if the learner cannot see the intended flow.

## Git / Timeline Rules

Do not push or commit automatically.

The user only wants to commit/checkpoint after a meaningful learner flow is completed and tested.

When a product-level task is completed satisfactorily, remind the user to update the Gantt roadmap / progress spreadsheet.

Do not repeatedly remind about Git or Gantt while exploration is still ongoing.

## Phase 2: Manual Selection in Study Mode — Done (historical record)

Status: **Complete**, verified against real implementation on 2026-08-20 (tracked as `RD-02` in `docs/backlog/master-backlog.md`, now Done). Kept here as the historical Definition of Done record — see the two confirmed-intentional deviations noted below before treating any single line as current spec.

Target route:

/reading/kakapo-demo/study

Definition of done:

1. The learner can select text inside the Study Mode passage.
2. A small popover appears near the selection.
3. The selected text is cleaned only for broken word boundaries.
4. The popover shows editable selected text.
5. The popover shows the full context sentence.
6. The learner can add an optional note / meaning. *(Deviation: implemented as required, not optional — Save is disabled until a note is typed.)*
7. Clicking Add stores the item in Manual Selections. *(Deviation: the button is "Save to My Lexicon," and the same click also immediately upserts into My Lexicon — see item 9.)*
8. Manual Selections tab shows the new entry.
9. Manual Selection entries can be saved individually into My Lexicon.
10. Bulk "Save N manual selections" works.
11. Exit prompt's Manual Selections card activates when unsaved manual selections exist.
12. Saving Manual Selections does not create UserVocabPack.
13. Saving Manual Selections does not suppress Teacher Pack / Everything prompts. *(The "Everything" option itself was later removed — see Current Lexicon Checkpoint above.)*
14. My Lexicon shows saved manual entries with a Manual Selection badge.
15. My Lexicon Remove only removes the saved state, not the original Manual Selection source.
16. No Exam / Practice / Review behavior is broken. *(Confirmed — and the flow was additionally reused, not broken, inside post-submit Reading Review.)*

## Immediate Next Goal

`RD-06` — Post-Submit Vocabulary Capture Toggle & Persistent Annotations (see `docs/backlog/master-backlog.md`). Planning/documentation stage only as of this checkpoint — do not begin implementation until the task is explicitly picked up.