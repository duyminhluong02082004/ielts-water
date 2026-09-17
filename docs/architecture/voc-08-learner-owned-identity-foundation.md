# VOC-08 — Learner-Owned Vocabulary Identity Foundation (Local-First Implementation)

Status: Implemented (local-first), in review
Date: 2026-09-17
Backlog task: `VOC-08` (Vocabulary Learner-Owned Identity Foundation)
Implements, locally: the local-storage portion `DEC-006` (`docs/architecture/voc-03-cross-skill-vocabulary-architecture-decision.md`) explicitly deferred — "migration implementation for existing local-storage data."

This is an implementation note, not a new architecture decision. `DEC-006`'s approved boundary — "vocabulary identity is shared, provenance is owned per-skill" — is unchanged; this records how that boundary was actually built for today's Reading-only, local-storage-only app, ahead of any backend.

## Shape implemented

```text
SavedVocabularyItem        <- learner-owned identity (opaque local id, canonical term)
    └─ VocabularyProvenance[]  <- one per skill/source encounter
VocabReviewLogV2[]          <- keyed by SavedVocabularyItem.id, not by any source id
```

- **`SavedVocabularyItem`** is the learner-owned identity. Its `id` is a locally-generated opaque string, never derived from or equal to any authored/source id. It carries the canonical, learner-facing lexical form (`term`/`normalizedTerm`) and all learning state (status, difficulty, review counters, schedule).
- **`VocabularyProvenance`** is the source/skill encounter record — DEC-006 invariant 3 and 4 made concrete for today's single skill (Reading). Matching tuple: `sourceRef` (today, a `lessonId`) plus, depending on `sourceKind`, either `authoredContentRef` (a Teacher Lexicon entry id) or `occurrenceRef` (a Manual Selection / Quick Translate selection id) — never both, never `normalizedTerm`.
- **Source IDs are references, not identity.** A Teacher Lexicon entry id or a `ManualLexiconSelection` id is only ever a lookup key *into* provenance — never the learner-owned id itself, and never used to key review history. This is DEC-006 invariant 7 (`authored content IDs ... are not assumed to become future database IDs`) applied a layer earlier, to local ids.
- **Review history is keyed by `SavedVocabularyItem.id`.** `VocabReviewLogV2` (scheduled review grades and Quiz answers alike) references `savedVocabularyItemId`, never a source id or a `(lessonId, entryId)` compound key. This is what makes delete-then-re-save behave correctly: a re-save mints a new learner-owned id, so old review evidence never silently reattaches to it.

## Runtime resolution

For an already-saved reference, identity resolves by searching persisted `VocabularyProvenance` directly (`sourceRef` + `authoredContentRef`/`occurrenceRef` match) — never by re-deriving it from whether the source content still exists. A save with no existing provenance classifies the source once, to decide `sourceKind`/`term`, then mints exactly one new `SavedVocabularyItem` + `VocabularyProvenance` pair. See `apps/web/src/storage/reading-study/vocabularyIdentityStorage.ts` for the resolver and `docs/backlog/master-backlog.md`'s `VOC-08` row for why this mattered in practice (a real browser-QA-found regression, fixed in `0f1def1`).

## Migration and legacy data

Existing local data (`SavedLexiconItem`, `VocabReviewLog`, both `entryId`/`lessonId`-keyed) is migrated once, on first access, into the shape above. The legacy storage keys are never written to again afterward — they remain an untouched, immutable recovery snapshot. A legacy row whose source can no longer be resolved (content removed/renamed) is quarantined into a separate, inspectable `unresolvedCount` rather than fabricated or silently dropped.

## Explicitly still deferred

- **Duplicate/sense merging remains deferred.** Two saves that normalize to the same text (e.g. "Sustainable" and "sustainable", or the same word encountered twice) remain two separate `SavedVocabularyItem`s. `normalizedTerm` is descriptive only — never a merge key. Whether/how to ever merge senses is unresolved, per `DEC-006`'s own deferral of "sense-level vocabulary identity."
- **Backend UUIDv7 remains `VOC-04`'s responsibility.** The local ids described here are locally-generated opaque strings (see `createDefaultLocalIdFactory`), not UUIDs, and are never assumed to become the eventual backend primary key.
- **Local ids are not promoted to backend ids.** When `VOC-04` implements real sync, a local `SavedVocabularyItem.id` is local-only bookkeeping to be reconciled against a server-assigned identity — not carried forward as-is, per `PLAT-02`'s existing "local IDs are not promoted on sync" convention.

## Relationship to VOC-03 / VOC-04

This does not change `DEC-006`'s approved boundary or decide anything `DEC-006` deferred to `VOC-04` (Prisma schema, database tables, REST endpoints, the non-Reading provenance payload shape, sense-level identity). It is the local-first, single-skill (Reading) realization of the same shape, so that a learner's vocabulary identity is already correct and stable before any backend exists — `VOC-04` reconciles this local shape against a server identity later; it does not need to invent the shape itself.
