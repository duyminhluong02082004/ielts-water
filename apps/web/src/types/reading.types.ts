export type ExamType = "IELTS";

export type SkillType = "READING" | "LISTENING" | "WRITING" | "SPEAKING";

export type ReadingQuestionType =
  | "TRUE_FALSE_NOT_GIVEN"
  | "YES_NO_NOT_GIVEN"
  | "SENTENCE_COMPLETION"
  | "NOTE_COMPLETION"
  | "SUMMARY_COMPLETION"
  | "TABLE_COMPLETION"
  | "FLOW_CHART_COMPLETION"
  | "DIAGRAM_LABELING"
  | "MATCHING_HEADINGS"
  | "MATCHING_INFORMATION"
  | "MATCHING_FEATURES"
  | "MATCHING_SENTENCE_ENDINGS"
  | "MULTIPLE_CHOICE"
  | "MULTIPLE_SELECTION"
  | "SHORT_ANSWER";

export type RendererType =
  | "SELECT"
  | "TEXT_INPUT"
  | "MATCHING_SELECT"
  | "CHECKBOX_GROUP"
  | "MATCHING_TABLE"
  | "RADIO_GROUP";

  export type ReadingKeywordBridge = {
  questionSide: string;
  passageSide: string;
};

export type ReadingTrapInsight = {
  name: string;
  explanationEn?: string;
  explanationVi?: string;
  tipEn?: string;
  tipVi?: string;
};

export type ReadingOptionCheck = {
  option: string;
  whyTempting?: string;
  whyNotBest: string;
};

export type ReadingLearningReview = {
  questionFocus?: {
    en?: string;
    vi?: string;
  };

  reason?: {
    en?: string;
    vi?: string;
  };

  answerLogic?: {
    en?: string;
    vi?: string;
  };

  readingTakeaway?: {
    en?: string;
    vi?: string;
  };

  keywordBridge?: ReadingKeywordBridge[];

  trapInsight?: ReadingTrapInsight;

  whatFooledYou?: {
    en?: string;
    vi?: string;
  };

  optionCheck?: ReadingOptionCheck[];

  commonMistakeInsight?: {
    basedOnRealAttempts?: boolean;
    mostCommonWrongAnswer?: string;
    explanationEn?: string;
    explanationVi?: string;
  };
};

export type ReadingQuestion = {
  id: number;
  questionNumber: number;
  passageNumber?: number;
  questionType: ReadingQuestionType;
  rendererType: RendererType;
  questionText: string;
  options?: string[];
  correctAnswer: string;
  evidence: string;
  evidenceText?: string;
  displayEvidence?: string;
  explanationVi: string;
  topic?: string;
  subSkill?: string;
  difficulty?: string;
  learningReview?: ReadingLearningReview;
};

export type QuestionNavigatorItem = {
  id: number;
  targetId: string;
  highlightQuestionId?: number;
};

export type AnswerRule = {
  label: string;
  meaning: string;
};

// Structured word/number-limit metadata for completion-style groups
// (SHORT_ANSWER, SENTENCE_COMPLETION, SUMMARY_COMPLETION, etc.) — the IELTS
// "NO MORE THAN N WORD(S)" / "N WORD(S) ONLY" / "...AND/OR A NUMBER" / "A
// NUMBER" conventions. A discriminated union (not `{maxWords, allowNumber}`
// booleans) so an impossible state — e.g. a NUMBER_ONLY constraint that also
// carries a maxWords — is unrepresentable rather than merely undocumented.
// The actual instruction SENTENCE stays hand-authored per group as a
// lead-in only (real IELTS lead-in verbs vary by completion type — "Complete
// the sentences below.", "Answer the questions below."); the fixed IELTS
// constraint clause itself is generated FROM this structured value (see
// lib/reading/answerLimitIntegrity.ts's formatAnswerLimitClause, added in a
// later batch), so the two can never drift apart the way hand-typed prose
// could. This type is also the input to that module's diagnostics engine,
// which both validateReadingLesson and the Study Mode readiness pipeline
// consume — see that module's doc comment for why answer-limit integrity
// logic lives in exactly one place rather than being reimplemented per
// consumer.
export type ReadingAnswerLimit =
  | { mode: "WORDS_ONLY"; maxWords: number }
  | { mode: "WORDS_AND_OR_NUMBER"; maxWords: number; maxNumbers: number }
  | { mode: "NUMBER_ONLY"; maxNumbers: number };

export type ReadingQuestionGroup = {
  id: string;
  title: string;
  questionType: ReadingQuestionType;
  passageNumber?: number;
  rendererType: RendererType;
  instruction: string;
  answerRule?: AnswerRule[];
  answerLimit?: ReadingAnswerLimit;
  questionIds: number[];
  targetId: string;
  shouldHighlightSingleQuestion: boolean;
  options?: QuestionGroupOption[];
  items?: QuestionGroupItem[];
  table?: TableCompletionData;
  summary?: SummaryCompletionData;
};


export type ReadingScopeKind =
  | "full"
  | "passage"
  | "group"
  | "type"
  | "mixed"
  | "range";

export type ReadingScopeConfig = {
  scopeId: string;
  scopeKind: ReadingScopeKind;
  scopeLabel: string;
  questionIds: number[];
  passageNumbers: number[];
  groupIds: string[];
};


export type QuestionGroupOption = {
  value: string;
  label: string;
};

export type QuestionGroupItem = {
  questionId: number;
  label: string;
};

export type TableCompletionData = {
  columns: string[];
  rows: {
    cells: string[];
  }[];
};

export type SummaryCompletionData = {
  textBefore: string;
  blanks: {
    questionId: number;
    textAfter: string;
  }[];
};

export type ReadingLessonStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";

export type ReadingLessonMediaLinks = {
  introVideoUrl?: string;
  explanationVideoUrl?: string;
  sourcePdfUrl?: string;
  diagramImageUrl?: string;
};

export type ReadingParagraph = {
  id: string;
  passageNumber?: number;
  // The paragraph's authored display label within its passage — "1", "2",
  // or "A", "B", etc. This is the ONLY thing exam-facing UI (PassagePanel,
  // Study Mode's main view/pickers) should render as the paragraph's
  // visible identity; pass it through formatParagraphLabel (see
  // lib/reading/paragraphLabel.ts) rather than deriving a label from array
  // position, id parsing, or title parsing.
  label: string;
  // Optional legacy/supplementary title fields. No current exam-facing or
  // Study-main-view renderer reads these anymore (see the audit behind the
  // paragraph-label architecture) — they exist only so older data/callers
  // that still reference them (e.g. the passageNumber inference fallback
  // in ReadingExamPage.tsx) keep compiling without every lesson having to
  // author a value. Never store the neutral label itself in here (e.g.
  // titleEn: "Paragraph 1") — that recreates the duplicate-identity bug
  // this architecture removed. Rich, Study-only descriptive titles belong
  // in PassageMapItemV2.titleEn/titleVi instead.
  titleEn?: string;
  titleVi?: string;
  text: string;
  quickMapVi?: string;
};

export type ReadingLesson = {
  testId: string;
  title: string;
  subtitle: string;
  examType: ExamType;
  skill: "READING";
  status: ReadingLessonStatus;
  passageNumber?: 1 | 2 | 3;
  estimatedTimeMinutes: number;
  difficulty?: string;
  topic?: string;
  source?: string;
  mediaLinks?: ReadingLessonMediaLinks;
  paragraphs: ReadingParagraph[];
  questions: ReadingQuestion[];
  questionGroups: ReadingQuestionGroup[];
  passageMap?: PassageMapItem[];
  sentenceBreakdowns?: SentenceBreakdown[];
  teacherKeywords?: TeacherKeyword[];
  // Question Language Help (Reading — Question Language Help & Assist
  // Economy V1): authored, deterministic Vietnamese meanings for
  // whole-unit question-side prose (a stem, one answer option, one
  // shared group option). Sibling to teacherKeywords/sentenceBreakdowns/
  // passageMap — never embedded inside `questions`/`questionGroups`
  // themselves, so authoring/reading this content never touches the
  // canonical question data those drive answering/scoring from. Optional
  // and additive: a lesson with none simply shows no Language Help
  // affordances anywhere (see lib/reading/questionLanguageHelp.ts).
  questionLanguageHelp?: QuestionLanguageHelpEntry[];
};

// The three whole-unit targets Question Language Help may attach to —
// deliberately the same three scopes Task 09's QuestionAnnotationTarget
// already uses for GROUP_OPTION/QUESTION_STEM/ANSWER_OPTION, but WITHOUT
// startOffset/endOffset: Language Help always targets the entire
// structural unit, never a learner-selected sub-span, so there is no
// offset to carry. GROUP_INSTRUCTION is deliberately excluded — printed
// task instructions stay free/generic ("How to answer this"), never a
// paid Language Help unit (see the V1 audit's locked scope).
export type QuestionLanguageHelpTarget =
  | { scope: "QUESTION_STEM"; questionId: number }
  | { scope: "ANSWER_OPTION"; questionId: number; optionKey: string }
  | { scope: "GROUP_OPTION"; groupId: string; optionKey: string };

// V1 content contract: Vietnamese meaning only (see the audit's locked
// "preserve meaning, do not add meaning" principle). The English source
// is never duplicated here — it is always resolved live from the same
// canonical questionText/option string the target already identifies,
// exactly once, at render time.
export type QuestionLanguageHelpEntry = {
  id: string;
  target: QuestionLanguageHelpTarget;
  meaningVi: string;
};

export type PassageMapItem = {
  paragraphId: string;
  title: string;
  summaryVi: string;
  summaryEn?: string;
  readingFunction?: string;
};

export type SentenceBreakdown = {
  id: string;
  paragraphId: string;
  original: string;
  simpleEnglish: string;
  vietnamese: string;
  chunks: {
    text: string;
    meaningVi: string;
  }[];
  grammarSkeleton?: string;
  readingFunction?: string;
};

export type TeacherKeyword = {
  id: string;
  phrase: string;
  paragraphId: string;
  sentenceId?: string;
  level?: "A2" | "B1" | "B2" | "C1" | "C2";
  type?: "word" | "phrase" | "collocation" | "paraphrase" | "trap";
  meaningVi: string;
  simpleEnglish?: string;
  ipaUk?: string;
  ipaUs?: string;
  collocations?: string[];
  synonyms?: string[];
  examples?: {
    en: string;
    vi: string;
  }[];
};