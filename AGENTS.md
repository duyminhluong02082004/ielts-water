# IELTS Water Project — Codex Instructions

## Product Vision

IELTS Water is intended to become a full IELTS learning ecosystem, starting with Reading first and later expanding to Listening, Writing, and Speaking.

The long-term goal is not just a test-taking website. The system should help learners:

- take IELTS-style practice tests
- review answers with evidence
- understand reading passages deeply
- learn vocabulary from the passages they have studied
- save vocabulary into personal review queues
- receive data-driven learning advice
- understand their recurring mistakes
- interact with teachers/community in future features

The first major module is IELTS Reading.

## Current State

The Reading module currently has the core exam/practice/review foundation.

The system already supports or is being built toward:

- Reading list page
- Reading lesson start page
- scope selection
- Exam Mode
- Practice Mode
- Review Mode
- Study Mode
- Study Assist
- Vocab Pack
- Teacher Readiness Audit
- Teacher Authoring Preview

The learner-facing Study Mode is currently the main priority.

## Current Priority: Learner Reading Study Mode

Focus on improving:

- Study Mode usability
- passage reading flow
- paragraph navigation
- passage map display
- sentence breakdown display
- vocabulary/lexicon display
- save-to-vocab-pack flow
- friendly empty states when data is missing
- mobile-friendly layout
- clear labels such as "Paragraph 1", not raw IDs like "p1"

Study Mode should help learners read and understand a passage before attempting questions.

## Automation-first Architecture

Do not hard-code individual Reading lessons into components.

The correct architecture is:

lesson data package
→ schema / adapter
→ validator / readiness audit
→ resolver
→ reusable UI components

Only data should change between lessons. Component logic should stay reusable.

A new Reading lesson should be generated or imported as structured data, then the system should automatically render:

- Exam Mode
- Practice Mode
- Review Mode
- Study Mode
- Study Assist
- Vocab Pack
- Teacher Readiness Audit
- future analytics

## Future Data and Analytics Goals

The system should eventually collect learner attempt data and use it to detect patterns.

Examples:

- learner often misses TRUE/FALSE/NOT GIVEN questions
- learner struggles with matching headings
- learner repeatedly misses questions involving contrast markers
- learner often chooses Not Given when the answer is False
- learner struggles with specific vocabulary or paraphrase patterns

After 2–3 lessons, the system should be able to provide data-driven advice.

Future learner analytics may include:

- weak question types
- common trap patterns
- accuracy by passage
- accuracy by question type
- vocabulary retention
- saved words
- review quiz performance
- recommended next practice

## Future Vocabulary System

Vocabulary should not be a static list only.

The system should eventually support:

- lesson lexicon
- answer-critical vocabulary
- academic transfer vocabulary
- saved vocabulary packs
- mobile-friendly review queue
- quick quiz
- spaced review
- weak words
- known words
- vocabulary from previous Reading attempts

Vocabulary from a Reading passage should be reusable after the lesson.

## Future Community / Teacher Features

Later versions may include:

- comments under lessons
- learners reporting possible answer errors
- teacher response / correction
- ratings or usefulness feedback
- community discussion
- effort ranking or learner streaks
- teacher-created Reading lessons
- AI-assisted lesson generation
- teacher review before publishing

These features are future-facing. Do not implement them unless explicitly asked.

## Teacher Authoring Branch

A teacher-facing readiness branch exists or is being built.

It should help teachers see:

- whether a Reading lesson is Exam Ready
- whether Review Mode is ready
- whether Study Mode data is missing
- whether Lexicon/Vocab Pack is ready
- whether metadata is ready for automation
- which passage/question needs repair

The teacher branch is currently paused after a working proof of concept:

Audit → Issue → Jump → Repair Target

Known UX limitation:
After jumping to a repair target, the teacher may need to scroll back up to see the next issue. Later improvement may include sticky issue drawer, split-panel editor, back-to-problems button, or next/previous issue controls.

Current priority should return to learner-facing Study Mode.

## UX Principles

Learner-facing UI should be:

- friendly
- clear
- mobile-aware
- not too technical
- focused on learning flow
- not overloaded with developer terms

Use learner-friendly wording:

- Paragraph 1
- Passage 1
- Passage Map
- Sentence Breakdown
- Vocabulary
- Ready to Practice

Avoid exposing raw internal labels:

- p1
- para-1
- qid-7
- evidenceSentenceIds
- normalizedText

Teacher-facing UI can be more technical, but still attention-first.

## CSS and UI Rule

Prefer CSS Modules for new reusable UI blocks.

Use inline styles only for:

- quick prototypes
- dynamic active states
- tiny one-off conditional styles

Do not refactor unrelated CSS unless explicitly asked.

## Safety Rules for Codex

- Make small, focused changes.
- Do not rewrite the entire app.
- Do not delete existing features unless explicitly instructed.
- Do not change data structures without explaining migration impact.
- Preserve existing route behavior.
- Preserve scope behavior.
- Do not hard-code individual lessons.
- Do not overwrite teacher/learner data automatically.
- Run TypeScript/build checks when possible.
- Report changed files clearly.
- If a task is ambiguous, ask before making broad changes.

## Testing Checklist

After Reading Study Mode changes, test:

- /reading/full-reading-test-demo/study
- /reading/full-reading-test-demo/study?teacher=1
- /reading/full-reading-test-demo/exam?mode=practice
- /reading/full-reading-test-demo/exam?mode=timed

Check that:

- Study Mode renders without crashing.
- Teacher Preview only appears with teacher=1 or debug=readiness.
- Study tools show graceful empty states when study data is missing.
- Paragraph labels are learner-friendly.
- Paragraph jump/focus works.
- Practice and Timed links preserve scope when present.