import type { ReadingQuestionType } from "./reading.types";
// Batch 4: reused directly, not reinvented. QuestionAnnotationTarget already
// carries exactly the shape a question-side Manual Lexicon occurrence needs
// (scope + owning id(s) + optionKey where relevant + startOffset/endOffset)
// — it's the same discriminated union Task 09's SelectionToolbar already
// uses for question-side highlight/note annotations, so a saved vocabulary
// occurrence and a saved highlight/note occurrence share one canonical
// "which question region, which sub-span" representation instead of a
// second, parallel one. Safe to import: learning.types.ts only depends on
// reading.types.ts (checked before adding this import), so
// readingStudy.types.ts -> learning.types.ts -> reading.types.ts stays a
// one-directional chain with no cycle. Both are plain `types/` modules with
// no React/runtime code, so this is type-layer-to-type-layer reuse, not
// feature-layer coupling.
import type { QuestionAnnotationTarget } from "./learning.types";

export type LexiconLevel =
  | "A1"
  | "A2"
  | "B1"
  | "B2"
  | "C1"
  | "C2"
  | "B2-C1"
  | "C1-C2";

export type LexiconEntryType =
  | "word"
  | "noun"
  | "verb"
  | "adjective"
  | "adverb"
  | "phrase"
  | "collocation"
  | "phrasal verb"
  | "idiom"
  | "compound adjective"
  | "compound noun"
  | "noun phrase"
  | "verb phrase"
  | "adjective phrase"
  | "adverb phrase"
  | "linking phrase"
  | "academic phrase"
  | "question phrase"
  | "paraphrase"
  | "trap language";

export type LexiconSource =
  | "PASSAGE_TEXT"
  | "QUESTION_LANGUAGE"
  | "ANSWER_CRITICAL"
  | "ACADEMIC_TRANSFER"
  | "TEACHER_CURATED"
  | "CUSTOM";

export type LearningPriority = "essential" | "core" | "deep" | "optional";

export type TransferValue = "high" | "medium" | "low";

export type SpoilerLevel =
  | "SAFE_BEFORE_ATTEMPT"
  | "POST_ATTEMPT_ONLY";

export type LexiconExample = {
  en: string;
  vi: string;
  focus?: string;
};

export type LexiconOccurrence = {
  passageNumber: number;
  paragraphId: string;
  sentenceId?: string;
  // Optional verbatim passage surface used to locate this occurrence when
  // the canonical lexicon term (LexiconEntry.text) differs from the exact
  // passage wording at this location (e.g. a different word order, or an
  // inserted word). Undefined means the term itself is the surface to
  // search for. Never changes what the learner is taught — only where a
  // consumer should look for it in the paragraph text.
  quote?: string;
};

export type LexiconWordFamily = {
  noun?: string[];
  verb?: string[];
  adjective?: string[];
  adverb?: string[];
};

export type LexiconEntry = {
  id: string;

  text: string;
  normalizedText: string;

  level?: LexiconLevel;
  type: LexiconEntryType;

  ipaUK?: string;
  ipaUS?: string;

  audioUK?: string;
  audioUS?: string;

  meaningVi: string;
  simpleMeaningEn: string;
  academicMeaningEn?: string;

  contextMeaningEn?: string;
  contextMeaningVi?: string;

  collocations: string[];
  synonyms: string[];
  antonyms?: string[];

  wordFamily?: LexiconWordFamily;

  exampleBank: LexiconExample[];

  originalSentence?: string;
  occurrences: LexiconOccurrence[];

  source: LexiconSource;
  learningPriority: LearningPriority;
  transferValue: TransferValue;

  isAnswerCritical?: boolean;
  isTechnicalOnly?: boolean;

  /**
   * Whether this entry should render as an inline passage hotspot.
   * Undefined/omitted defaults to true (existing behavior for every entry
   * that doesn't set it). Set false for lexicon-only entries: words worth
   * knowing that shouldn't clutter the passage with a click target.
   */
  isHighlighted?: boolean;

  relatedQuestionIds?: number[];
  relatedQuestionTypes?: ReadingQuestionType[];
  relatedBreakdownIds?: string[];

  topicTags?: string[];
  skillTags?: string[];
  trapTags?: string[];

  usageNote?: string;
  commonMistakes?: string[];

  spoilerLevel: SpoilerLevel;
};

export type PassageMapItemV2 = {
  id: string;
  passageNumber: number;
  paragraphId: string;

  titleEn: string;
  titleVi: string;

  mainIdeaEn: string;
  mainIdeaVi: string;

  // Practice Assist Credits (Paragraph Gist hint, Practice pre-submit only):
  // a deliberately spoiler-safe, structural description of the paragraph's
  // rhetorical role. Unlike titleEn/mainIdeaEn above, this must never
  // paraphrase content closely enough to identify a Matching Headings
  // answer — see validateReadingLesson.ts's lexical-overlap check. Optional:
  // a paragraph with no practiceGist authored simply offers no Gist hint.
  practiceGistEn?: string;
  practiceGistVi?: string;

  writerMove?: string;
  writerMoveVi?: string;

  transitionFromPrevious?: string;
  transitionFromPreviousVi?: string;

  transitionToNext?: string;
  transitionToNextVi?: string;

  beginnerTip?: string;
  beginnerTipVi?: string;

  likelyQuestionTypes?: ReadingQuestionType[];
  relatedQuestionIds?: number[];

  // Practice Assist Credits (Sentence Help readiness gate). Ground-truth
  // count of sentences this paragraph is expected to have breakdowns for —
  // see getSentenceHelpReadiness in lib/reading/sentenceHelpReadiness.ts.
  // Optional: a paragraph that never declares this is simply never
  // readiness-checked (treated as not ready), which is correct for
  // Kakapo/full-test demo.
  totalSentenceCount?: number;

  spoilerLevel: SpoilerLevel;
};

export type SentenceBreakdownChunk = {
  text: string;
  meaningVi: string;
  note?: string;
};

export type SentenceBreakdownV2 = {
  id: string;

  passageNumber: number;
  paragraphId: string;
  sentenceId?: string;

  original: string;
  simpleEnglish: string;
  vietnamese: string;

  // Practice Assist Credits (Sentence Help hint, Practice pre-submit only).
  // Used instead of simpleEnglish/vietnamese whenever an in-scope
  // word-recall question (SENTENCE_COMPLETION, SHORT_ANSWER, etc.) is
  // mapped to this sentence, since a faithful translation of the sentence
  // would otherwise reproduce the blanked answer. See
  // validateReadingLesson.ts for the leak check and reading-exam
  // ReadingExamPage.tsx for the runtime selection rule. Optional: a
  // sentence with no practiceHelp authored simply falls back to
  // simpleEnglish/vietnamese when no risky question is in scope, or is
  // suppressed entirely when one is.
  practiceHelpEn?: string;
  practiceHelpVi?: string;

  chunks: SentenceBreakdownChunk[];

  grammarSkeleton?: string;
  readingFunction?: string;
  readingFunctionVi?: string;

  relatedQuestionIds?: number[];
  relatedLexiconIds?: string[];

  isEvidenceSentence?: boolean;

  /**
   * Optional teacher/AI-authored label describing this sentence's role
   * (e.g. "Topic sentence", "Counter-argument"). When present, the UI
   * shows this instead of an inferred label (first-sentence/evidence/
   * transition/dense heuristics) or the neutral "Sentence N" fallback.
   */
  sentenceRole?: string;

  spoilerLevel: SpoilerLevel;
};

export type ReadingStudyData = {
  passageMaps: PassageMapItemV2[];
  sentenceBreakdowns: SentenceBreakdownV2[];
  lexicon: LexiconEntry[];
};

export type StudyPackLevel = "essential" | "core" | "deep" | "custom";

export type UserVocabPackSource =
  | "study_mode"
  | "post_attempt"
  | "attempt_history"
  | "manual_selection"
  | "exit_popup";

export type UserVocabPackStats = {
  totalItems: number;
  answerCriticalCount: number;
  transferCount: number;
  mistakeLinkedCount: number;
  technicalOnlyCount: number;
};

export type UserVocabPack = {
  id: string;

  lessonId: string;
  sourceAttemptId?: string;

  title: string;
  source: UserVocabPackSource;
  packLevel: StudyPackLevel;

  entryIds: string[];

  createdAt: string;
  updatedAt: string;

  stats: UserVocabPackStats;
};

export type SavedLexiconStatus = "new" | "learning" | "known" | "hidden";

export type SavedLexiconItem = {
  entryId: string;
  lessonId: string;

  savedAt: string;
  savedFromPackIds: string[];

  status: SavedLexiconStatus;
  difficulty: 1 | 2 | 3 | 4 | 5;

  reviewCount: number;
  correctCount: number;
  wrongCount: number;

  lastReviewedAt?: string;
  nextReviewAt?: string;

  /**
   * Days between lastReviewedAt and nextReviewAt, kept by the review queue so
   * the scheduler does not have to re-derive its own previous interval.
   */
  reviewIntervalDays?: number;

  userNote?: string;
};

export type VocabReviewMode =
  | "quick_recall"
  | "multiple_choice"
  | "matching"
  | "typing"
  | "cloze"
  // VOC-11: the word was used in the learner's own essay or spoken answer.
  | "production";

export type VocabReviewResult = "correct" | "wrong" | "forgot" | "easy";

export type VocabReviewLog = {
  id: string;

  entryId: string;
  lessonId: string;

  mode: VocabReviewMode;
  result: VocabReviewResult;

  reviewedAt: string;
  responseTimeMs?: number;

  /**
   * VOC-06A: the raw grade the learner picked on a scheduled flashcard
   * review — `result` alone is lossy (both "hard" and "good" map to
   * "correct" via mapGradeToReviewResult in reviewScheduler.ts), so a
   * real Hard-vs-Good history is unrecoverable from `result` alone. Only
   * ever set for `mode: "quick_recall"` entries written by
   * recordReviewQueueGrade; a Quiz answer has no scheduling grade.
   * Optional so every log written before this field existed keeps loading
   * unchanged — no backfill, no migration.
   *
   * Deliberately a literal union here, not an import of
   * lib/vocabulary/reviewScheduler's VocabReviewGrade: that module already
   * imports from this file, and this file must not import back from a
   * lib module. Keep the two literal unions in sync by hand if either
   * changes.
   */
  grade?: "again" | "hard" | "good" | "easy";

  /**
   * VOC-06A: minimal before/after schedule evidence for a scheduled
   * review, so a word's interval trend is reconstructable without
   * snapshotting the full SavedLexiconItem into every log entry.
   * `intervalBeforeDays` is the word's `reviewIntervalDays` going into
   * this review (0 for never-reviewed); `intervalAfterDays` is the
   * scheduler's newly computed interval. Only set alongside `grade`.
   */
  intervalBeforeDays?: number;
  intervalAfterDays?: number;
};

/**
 * Batch 4 / Batch 7: every scope in QuestionAnnotationTarget is a valid
 * Manual Lexicon occurrence target — a plain alias, not a restriction.
 * Batch 4 originally excluded GROUP_INSTRUCTION (locked region scope at the
 * time); Batch 7 unlocks it (see the Batch 7 audit's Part C.4 — the region
 * already rendered through QuestionAnnotationText and already had a proven
 * groupId identity via Task 09's SelectionToolbar, so no new plumbing was
 * needed, only removing this exclusion) and adds QUESTION_EVIDENCE /
 * QUESTION_GUIDANCE directly to the base union rather than forking a
 * second, parallel target type — one canonical discriminated union stays
 * shared between AttemptAnnotation.questionTarget and
 * QuestionManualLexiconSelection.questionTarget below, exactly as Batch 4's
 * original design intended (see the import comment above). startOffset/
 * endOffset live inside each variant already (inherited from
 * QuestionAnnotationTarget) — never duplicated at the top level of
 * QuestionManualLexiconSelection, so there is exactly one representation of
 * "which exact sub-span" per occurrence.
 */
export type QuestionLexiconTarget = QuestionAnnotationTarget;

/**
 * A learner-selected span from the passage — text, phrase, or short
 * fragment picked directly in Study Mode or canonical Review. Deliberately
 * NOT a LexiconEntry: it has no authored meaning/collocations/IPA/etc.,
 * only what the learner captured plus location context. Kept as its own
 * pool (Manual Selections), separate from My Lexicon, until the learner
 * explicitly saves it.
 *
 * `source` is optional here (and absent on every record written before
 * Batch 4) so pre-Batch-4 passage selections keep loading, rendering,
 * editing, and deleting completely unchanged — the storage key and shape
 * they already have satisfies this type with no rewrite. New passage saves
 * write `source: "PASSAGE"` explicitly going forward, purely for
 * self-documentation; nothing reads that value as meaningfully different
 * from "absent".
 *
 * RD-22B: `source: "QUICK_TRANSLATE"` is a third value here, not a
 * separate type — a Quick Translate save always originates from a
 * PASSAGE-scope selection (RD-21A's practiceVocabSelection is
 * PASSAGE-only; Quick Translate never fires on a question-side
 * selection), so it fits this same shape exactly, with one addition
 * (`translatedText`, below) rather than a parallel selection type.
 */
export type PassageManualLexiconSelection = {
  id: string;
  lessonId: string;
  source?: "PASSAGE" | "QUICK_TRANSLATE";

  passageNumber: number;
  paragraphId: string;
  sentenceId?: string;

  selectedText: string;
  contextSentence: string;
  note?: string;

  /**
   * RD-22B: the Quick Translate provider's Vietnamese result for
   * `selectedText`, in this exact `contextSentence`. Only ever set when
   * `source === "QUICK_TRANSLATE"`. Deliberately separate from `note`
   * (free-form learner text, optional, editable) — this is the
   * machine-provided meaning itself, not a note about it.
   */
  translatedText?: string;

  /**
   * Character offsets of selectedText within the paragraph's raw text, at
   * the moment it was captured. Optional — only present for selections
   * made after this field was added; older records fall back to a
   * best-effort text match when rendering a passage highlight. Used to
   * disambiguate which occurrence was actually selected when the same
   * phrase appears more than once in a paragraph.
   */
  startOffset?: number;
  endOffset?: number;

  createdAt: string;
};

/**
 * Batch 4: a learner-selected span from a question-side region (stem,
 * answer option, or shared group option) in canonical Review — see
 * QuestionLexiconTarget above for the exact three supported regions.
 * `source: "QUESTION"` is required (never omitted), which is what makes
 * this variant structurally distinguishable from a legacy source-less
 * passage record — a discriminated union, not an inferred/duck-typed
 * split. `contextSentence` deliberately keeps its passage-era field name
 * (see ManualLexiconSelection consumers that read it generically, e.g.
 * SavedManualNotePopover) but holds the full canonical region text (the
 * question stem / option / group-option string), not a sentence — there is
 * no "sentence" concept on question-side text.
 */
export type QuestionManualLexiconSelection = {
  id: string;
  lessonId: string;
  source: "QUESTION";

  questionTarget: QuestionLexiconTarget;

  selectedText: string;
  contextSentence: string;
  note?: string;

  createdAt: string;
};

export type ManualLexiconSelection =
  | PassageManualLexiconSelection
  | QuestionManualLexiconSelection;

export function isQuestionManualLexiconSelection(
  selection: ManualLexiconSelection,
): selection is QuestionManualLexiconSelection {
  return selection.source === "QUESTION";
}

export function isPassageManualLexiconSelection(
  selection: ManualLexiconSelection,
): selection is PassageManualLexiconSelection {
  return selection.source !== "QUESTION";
}

export type ResolvedReadingStudyScope = {
  lessonId: string;
  scopeId: string;
  scopeLabel: string;

  passageNumbers: number[];
  questionIds: number[];

  visibleLexiconEntries: LexiconEntry[];
  visiblePassageMaps: PassageMapItemV2[];
  visibleSentenceBreakdowns: SentenceBreakdownV2[];

  mistakeLinkedLexiconEntries: LexiconEntry[];
  answerCriticalLexiconEntries: LexiconEntry[];
  recommendedLexiconEntries: LexiconEntry[];
};