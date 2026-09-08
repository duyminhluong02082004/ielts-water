# VOC-03 — Cross-Skill Vocabulary Architecture Decision

Decision ID: `DEC-006`
Status: Approved
Date: 2026-08-25
Backlog task: `VOC-03` (Vocabulary Data Model Audit for Cross-Skill Reuse)

## Problem

Today's vocabulary data (Teacher Lexicon entries, Manual Selections, My Lexicon /
`SavedLexiconItem`) is modeled and stored as a Reading-only concept
(`readingStudy.types.ts`, `manualLexiconStorage`, `vocabPackStorage`). `VOC-04`
(Vocabulary → Backend Persistence) cannot lock a backend schema until it is known
which parts of this shape are genuinely reusable once Writing, Listening, and other
skills also save vocabulary, and which parts are Reading-specific accidents of where
the feature was first built.

## Decision

Both project members reviewed the Working Proposal and approved the following
architecture boundary:

**"Vocabulary identity chung, provenance riêng theo skill."**
(Vocabulary identity is shared; provenance is owned per-skill.)

```text
VocabularyItem
    ↓
SavedVocabularyItem
    ├─ ProvenanceRecord[]
    └─ ReviewLog[]
```

## Approved invariants

1. Vocabulary identity is not owned by the first skill/lesson that introduces it.
2. A saved vocabulary item is learner-owned, not skill-owned.
3. One saved item may have multiple provenance records (e.g. first seen in a Reading
   lesson, later encountered in Writing).
4. Each provenance record has explicit skill ownership.
5. The detailed location payload inside a provenance record (paragraph id, sentence
   offset, evidence id, etc.) remains skill-owned — it is not generalized into a
   universal shape.
6. Review history (spaced-repetition schedule, quiz/recall logs) belongs to the saved
   learner item, not to any one provenance record.
7. Authored content IDs (Teacher Lexicon entries, lesson-authored vocabulary IDs) are
   not assumed to become future database IDs.
8. Reading-specific targets (paragraph/sentence/evidence identifiers as they exist
   today) remain Reading-specific and do not need to be reshaped for this decision to
   hold.

## Deliberately deferred — not decided by VOC-03

- The Prisma schema for any of the above.
- Actual database tables/migrations.
- REST endpoint design.
- The exact provenance payload shape for skills other than Reading (Writing,
  Listening, etc.) — only that each skill owns its own payload.
- Sense-level vocabulary identity (e.g. distinguishing multiple meanings of one word).
- A universal annotation/span model across skills.
- Migration implementation for existing local-storage data.

## Relationship to VOC-04

`VOC-04` (Vocabulary → Backend Persistence) is the task that turns this boundary into
a real Prisma schema, database tables, and API endpoints, and decides the deferred
items above. `VOC-04` remains blocked on `ACC-01` (identity) and `BE-03` (CRUD/API
endpoints) independent of this decision; `VOC-03`'s architecture question is no longer
a blocker for it.
