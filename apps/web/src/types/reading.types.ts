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

// Structured word-limit metadata for completion-style groups (SHORT_ANSWER,
// SENTENCE_COMPLETION, SUMMARY_COMPLETION, etc.) — the IELTS "NO MORE THAN
// N WORD(S)" / "N WORD(S) ONLY" convention. Deliberately just the number:
// the actual instruction sentence stays hand-authored per group (real IELTS
// instruction wording varies — "ONE WORD ONLY" vs "NO MORE THAN ONE WORD",
// different lead-in verbs per completion type), so this exists purely so
// validateReadingLesson can automatically cross-check that every stored
// correctAnswer in the group actually fits the limit its own instruction
// claims, and so future teacher/AI authoring has a real field to fill in
// instead of only free-text prose.
export type ReadingAnswerLimit = {
  maxWords: number;
  // The "...AND/OR A NUMBER" IELTS variant. Informational only — not
  // currently enforced by validateReadingLesson (a number isn't a "word").
  allowNumber?: boolean;
};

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
  titleEn: string;
  titleVi: string;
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