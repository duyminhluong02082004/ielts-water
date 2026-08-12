import type { ReadingQuestionType } from "./reading.types";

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

export type LexiconStatFlags = {
  isAnswerCritical: boolean;
  isTransfer: boolean;
  isMistakeLinked: boolean;
  isTechnicalOnly: boolean;
};

export type UserVocabPack = {
  id: string;

  lessonId: string;
  sourceAttemptId?: string;

  title: string;
  source: UserVocabPackSource;
  packLevel: StudyPackLevel;

  entryIds: string[];
  entryMeta: Record<string, LexiconStatFlags>;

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

  userNote?: string;
};

export type VocabReviewMode =
  | "quick_recall"
  | "multiple_choice"
  | "matching"
  | "typing"
  | "cloze";

export type VocabReviewResult = "correct" | "wrong" | "forgot" | "easy";

export type VocabReviewLog = {
  id: string;

  entryId: string;
  lessonId: string;

  mode: VocabReviewMode;
  result: VocabReviewResult;

  reviewedAt: string;
  responseTimeMs?: number;
};

/**
 * A learner-selected span from the passage — text, phrase, or short
 * fragment picked directly in Study Mode. Deliberately NOT a LexiconEntry:
 * it has no authored meaning/collocations/IPA/etc., only what the learner
 * captured plus location context. Kept as its own pool (Manual Selections),
 * separate from My Lexicon, until the learner explicitly saves it.
 */
export type ManualLexiconSelection = {
  id: string;
  lessonId: string;

  passageNumber: number;
  paragraphId: string;
  sentenceId?: string;

  selectedText: string;
  contextSentence: string;
  note?: string;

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