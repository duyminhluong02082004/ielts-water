import type {
  SavedLexiconStatus,
  VocabReviewMode,
  VocabReviewResult,
} from "./readingStudy.types";

/**
 * VOC-08 Foundation A — the clean, end-state learner-owned identity
 * boundary (per `DEC-006`/`VOC-03`), introduced underneath today's
 * Reading-only, `entryId`-keyed `SavedLexiconItem`/`VocabReviewLog` shapes
 * without touching them yet. This is deliberately a NEW file, not an
 * extension of `readingStudy.types.ts`: the legacy types stay exactly as
 * they are and remain what the live app reads/writes until Foundation B's
 * cutover — see `vocabularyIdentityStorage.ts` for why nothing here is
 * wired into any live read/write path in this phase.
 *
 * Only "reading" exists as a skill today — no Writing/Listening/Speaking
 * payload shape is designed here, per the identity-foundation plan's
 * explicit "do not overdesign future skills" instruction.
 */
export type VocabularySkill = "reading";

/**
 * Capture-mechanism classification, carried over verbatim in meaning from
 * `UnifiedVocabularyItem.sourceKind` (vocabularyData.ts) — a different axis
 * from `VocabularySkill` (which skill), not a rename of it.
 */
export type VocabularySourceKind = "teacher" | "manual" | "quick_translate";

/**
 * A learner-owned vocabulary identity. Deliberately NOT derived from any
 * authored/content id, occurrence id, lesson id, selected text, or
 * normalizedTerm — `id` is minted once, locally, at migration/first-save
 * time (see `localId.ts`). `normalizedTerm` is recorded for a *future*
 * duplicate-candidate feature to read — nothing in Foundation A acts on it,
 * and it must never be used to merge/collapse two rows.
 *
 * Every scheduler/history field below is carried forward VERBATIM from the
 * legacy `SavedLexiconItem` shape it replaces — Foundation A changes
 * identity only, never scheduling behavior.
 */
export type SavedVocabularyItem = {
  id: string;
  normalizedTerm: string;

  status: SavedLexiconStatus;
  difficulty: 1 | 2 | 3 | 4 | 5;
  reviewCount: number;
  correctCount: number;
  wrongCount: number;
  lastReviewedAt?: string;
  nextReviewAt?: string;
  reviewIntervalDays?: number;
  userNote?: string;

  /** = the legacy row's `savedAt`. Renamed here only because "saved" no
   * longer uniquely means "saved from Reading" once a second skill exists —
   * the moment of first-save is otherwise identical in meaning. */
  createdAt: string;
};

/**
 * One encounter of a `SavedVocabularyItem` through a specific skill. A
 * saved item may accumulate multiple provenance records over time (per
 * `DEC-006` invariant 3) — Foundation A's migration always produces
 * exactly one, since only Reading exists today.
 *
 * `authoredContentRef`/`occurrenceRef` are content/occurrence REFERENCES
 * only (per `DEC-006` invariant 7) — never identity. At most one of the
 * two is ever set for a given record: `authoredContentRef` for a Teacher
 * Lexicon encounter, `occurrenceRef` for a manual-selection or
 * Quick-Translate encounter.
 */
export type VocabularyProvenance = {
  id: string;
  savedVocabularyItemId: string;

  skill: VocabularySkill;
  /** Today: the Reading `lessonId` this encounter came from. */
  sourceRef: string;
  sourceKind: VocabularySourceKind;

  /** A `LexiconEntry.id` — content lookup only, teacher-sourced encounters. */
  authoredContentRef?: string;
  /** A `ManualLexiconSelection.id` — manual/Quick-Translate encounters. */
  occurrenceRef?: string;

  encounteredAt: string;
};

/**
 * The review-log shape repointed at the learner-owned identity. Every
 * field besides the identity key is carried forward verbatim from the
 * legacy `VocabReviewLog` — see `readingStudy.types.ts` for why `grade`/
 * `intervalBeforeDays`/`intervalAfterDays` stay optional (pre-VOC-06A
 * legacy logs never had them, and Foundation A must not invent data for
 * records that never carried it).
 */
export type VocabReviewLogV2 = {
  id: string;
  savedVocabularyItemId: string;

  mode: VocabReviewMode;
  result: VocabReviewResult;
  reviewedAt: string;

  grade?: "again" | "hard" | "good" | "easy";
  intervalBeforeDays?: number;
  intervalAfterDays?: number;
};
