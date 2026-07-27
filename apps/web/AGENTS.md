# IELTS Water Web App — Agent Instructions

This is the Next.js web app for IELTS Water.

## Current focus

Focus on the learner-facing IELTS Reading Study Mode, especially:

- Study Mode UX
- Lexicon workflow
- Manual Selection to Lexicon
- Vocabulary save flow

Important files:

- src/app/reading/[testId]/study/page.tsx
- src/components/reading-study/ReadingStudyPage.tsx
- src/components/reading-study/LexiconOverviewModal.tsx
- src/components/reading-study/StudyModeGuideSteps.tsx
- src/styles/readingStudy.module.css
- src/types/reading.types.ts
- src/types/readingStudy.types.ts
- src/lib/reading-study/readingStudyResolver.ts
- src/lib/reading-exam/readingScopeConfig.ts
- src/storage/reading-study/vocabPackStorage.ts
- src/storage/reading-study/sessionLexiconStorage.ts

## Main architecture rule

Do not hard-code per-lesson UI.

The Reading ecosystem must be data-driven:

lesson data
→ resolver
→ reusable UI

## Current Lexicon architecture

Study Mode Lexicon uses a Sources vs Destination model.

Sources:

- Teacher Lexicon
- Looked-up Words
- Manual Selections

Destination:

- My Lexicon

Rules:

- Teacher Pack and Everything create real UserVocabPack records.
- Looked-up Words and Manual Selections only save entries into My Lexicon.
- Looked-up Words and Manual Selections must not create UserVocabPack records.
- Looked-up Words and Manual Selections must not suppress future Teacher Pack / Everything prompts.
- Manual Selection is the next planned phase.
- Manual Selection should not auto-translate fragments.
- Manual Selection should only clean broken partial-word selections, not aggressively expand phrases.
- Manual selections should capture selected text, context sentence, location, and optional user note.

## Learner Study Mode goals

Study Mode should help learners:

- read the passage first
- understand paragraph flow
- use Passage Map when lost
- use Sentence Breakdown when blocked by hard grammar
- review important vocabulary
- save useful vocabulary into My Lexicon
- move to Practice Mode when ready

Use friendly labels:

- Paragraph 1
- Paragraph 2
- Passage Map
- Sentence Breakdown
- Vocabulary
- Teacher Lexicon
- Looked-up Words
- Manual Selections
- My Lexicon

Avoid raw IDs like p1, para-1, qid-7 in learner-facing UI.

## Teacher Preview

Teacher Preview is enabled only with:

- ?teacher=1
- ?debug=readiness

Do not show teacher/audit UI to normal learners.

## Safety

- Make small changes only.
- Do not rewrite the whole component unless asked.
- Do not delete existing features.
- Do not change route behavior.
- Do not change Exam / Practice / Review unless explicitly asked.
- Do not change scoring, attemptService, attemptDraftStorage, or routing unless explicitly asked.
- Do not change data types unless asked.
- Preserve scope behavior.
- Prefer CSS modules for reusable UI.
- Run build/typecheck when relevant.
- Summarize changed files.

## Command Approval Policy

Prefer batching read-only inspection commands to reduce repeated user approvals.

Safe read-only commands:

- Get-Content
- Select-String
- rg
- dir
- ls
- cat
- git status
- git diff
- git log

For these commands, it is acceptable to ask for "do not ask again" approval if the user allows it.

Validation commands are allowed when relevant, but should be requested clearly:

- npm run build
- npm run lint
- npm run typecheck

Do not run broad package or destructive commands unless explicitly instructed:

- npm install
- npm audit fix
- npm audit fix --force
- git reset
- git reset --hard
- git clean
- rm / rm -rf
- del
- rmdir
- Remove-Item
- Set-Content over broad paths
- moving or deleting folders

When editing code:

- Modify only the files requested by the task.
- Summarize every changed file.
- Do not commit changes unless explicitly asked.