import type {
  SavedLexiconItem,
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
export type VocabularySkill = "reading" | "listening" | "writing" | "speaking";

/**
 * Capture-mechanism classification, carried over verbatim in meaning from
 * `UnifiedVocabularyItem.sourceKind` (vocabularyData.ts) — a different axis
 * from `VocabularySkill` (which skill), not a rename of it.
 */
export type VocabularySourceKind =
  | "teacher"
  | "manual"
  | "quick_translate"
  // VOC-11: saved from the explanation of one of the learner's wrong answers.
  | "mistake"
  // VOC-04 (V5-08): saved on another device and brought down from the
  // account — its local content (a selection, a lexicon entry) is not on
  // this device, so it displays from its snapshot.
  | "account";

/**
 * VOC-04 (V5-08) / VOC-11 — what an encounter needs to be shown when there
 * is no local content to resolve it against: the meaning and the sentence
 * it was met in, copied at save time. The same shape travels in the
 * server provenance `payload` (`translation`, `contextSentence`,
 * `lessonTitle`), so a word saved on one device displays on another.
 */
export type VocabularyProvenanceSnapshot = {
  meaningVi?: string;
  contextSentence?: string;
  lessonTitle?: string;
};

/**
 * A learner-owned vocabulary identity. Deliberately NOT derived from any
 * authored/content id, occurrence id, lesson id, selected text, or
 * normalizedTerm — `id` is minted once, locally, at migration/first-save
 * time (see `localId.ts`).
 *
 * Locked field semantics (Foundation A2):
 * - `id` — the learner-owned identity itself.
 * - `term` — the canonical learner-facing lexical form. Reuses this
 *   codebase's existing name for the concept (`UnifiedVocabularyItem
 *   .term`, vocabularyData.ts) rather than inventing `displayText`.
 *   Resolved once, at migration/first-save time, from real lexical
 *   content (`LexiconEntry.text` or `ManualLexiconSelection.selectedText`
 *   — see `classifyVocabularySource.ts`), trimmed but casing-preserved.
 *   Never an authored/occurrence/lesson id, never fabricated when no real
 *   lexical content resolves — see `UnresolvedLegacyVocabularyRow` below
 *   for that case.
 * - `normalizedTerm` — a separate, lower-cased/trimmed comparison
 *   candidate for a *future* duplicate-candidate feature to read. Nothing
 *   in Foundation A acts on it, and it must never be used to merge/
 *   collapse two rows — `term` and `normalizedTerm` are two different
 *   fields on purpose, not one renamed.
 * - provenance (`VocabularyProvenance`, below) — where/how the learner
 *   encountered this item. Meaning/sense/context stay source-specific for
 *   now, resolved through provenance, not duplicated here.
 *
 * Every scheduler/history field below is carried forward VERBATIM from the
 * legacy `SavedLexiconItem` shape it replaces — Foundation A changes
 * identity only, never scheduling behavior.
 */
export type SavedVocabularyItem = {
  id: string;
  term: string;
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

  /**
   * VOC-10 Phase 1B — independent of review/scheduler state, never written
   * by any scheduling path. Absent on every row that predates this field
   * (and on any row nothing has favorited yet) — absence and `false` are
   * the same "not favorited" state; nothing should ever branch on
   * `undefined` vs `false` for this field. Keyed by this row's own `id`
   * (the learner-owned identity), never by `term`/`normalizedTerm`/a
   * source reference — deleting the row deletes the favorite with it, and
   * delete→re-save mints a fresh row that starts unfavorited, by
   * construction, not by extra code.
   */
  isFavorite?: boolean;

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

  /** Display data for an encounter with no local content — see above. */
  snapshot?: VocabularyProvenanceSnapshot;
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

/**
 * VOC-08 Foundation A2 — a legacy `SavedLexiconItem` whose `entryId`
 * resolved to neither a Teacher Lexicon entry nor a Manual/Quick
 * Translate selection at migration time.
 *
 * This is a genuine identity-migration integrity problem, not an edge
 * case to paper over: it is reachable for real historical data (content
 * removed/renamed after being saved, or a `SavedLexiconItem` left behind
 * by a non-cascading `removeManualLexiconSelection` call — see that
 * function's own doc comment in manualLexiconStorage.ts). Because no real
 * lexical text exists to resolve, the row is never turned into a
 * `SavedVocabularyItem` — there is nothing safe to put in `term` (never
 * the entryId, the lessonId, or any placeholder). It is preserved here
 * instead, verbatim, for inspection/recovery: never silently dropped,
 * never fabricated.
 */
export type UnresolvedLegacyVocabularyRow = {
  legacyItem: SavedLexiconItem;
  reason: string;
};
