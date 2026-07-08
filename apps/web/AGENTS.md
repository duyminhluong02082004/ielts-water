# IELTS Water Web App — Codex Instructions

This is the Next.js web app for IELTS Water.

## Current focus

Focus on the learner-facing IELTS Reading Study Mode.

Important files:

- src/app/reading/[testId]/study/page.tsx
- src/components/reading-study/ReadingStudyPage.tsx
- src/components/reading-study/StudyModeGuideSteps.tsx
- src/styles/readingStudy.module.css
- src/types/reading.types.ts
- src/types/readingStudy.types.ts
- src/lib/reading-study/readingStudyResolver.ts
- src/lib/reading-exam/readingScopeConfig.ts

## Main rule

Do not hard-code per-lesson UI.

The Reading ecosystem must be data-driven:

lesson data
→ resolver
→ reusable UI

## Learner Study Mode goals

Study Mode should help learners:

- read the passage first
- understand paragraph flow
- use passage map when lost
- use sentence breakdown when blocked by hard grammar
- review important vocabulary
- move to Practice Mode when ready

Use friendly labels:

- Paragraph 1
- Paragraph 2
- Passage Map
- Sentence Breakdown
- Vocabulary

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
- Do not change data types unless asked.
- Preserve scope behavior.
- Prefer CSS modules for reusable UI.
- Run build/typecheck if possible.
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
