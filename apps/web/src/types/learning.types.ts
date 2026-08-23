import type { ReadingScopeConfig } from "./reading.types";


export type ExamType = "IELTS";

export type SkillType = "READING" | "LISTENING" | "WRITING" | "SPEAKING";

export type LearningMode = "EXAM" | "PRACTICE" | "REVIEW" | "STUDY";

export type AttemptStatus = "IN_PROGRESS" | "SUBMITTED" | "ABANDONED";

// Practice Assist Credits: how many hint points a Practice attempt started
// with, how many have been spent, and which specific hints were revealed
// (namespaced ids like "paragraph-gist:...", "sentence-help:...",
// "teacher-lexicon:..." — kept raw, not pre-categorized, so later analytics
// can derive hint-type/count without this batch guessing that shape now).
// Canonical home for this type — apps/web/src/storage/reading-exam/
// attemptDraftStorage.ts re-exports it rather than redefining it, since a
// live in-progress draft (ReadingAttemptDraft) and a completed attempt
// (LearningAttempt, below) both need the exact same shape and this file is
// the one both already depend on (attemptDraftStorage.ts already imports
// AttemptAnnotation from here). Deliberately NOT defined in
// lib/reading-exam/practiceAssistEconomy.ts or the storage layer — either
// would make this generic, skill-agnostic attempt-history type reach into a
// reading-exam-specific implementation module.
export type PracticeAssistUsage = {
  budget: number;
  pointsSpent: number;
  revealedHintIds: string[];
};

export type AttemptResponseType =
  | "SELECT"
  | "TEXT"
  | "CHECKBOX"
  | "ESSAY"
  | "AUDIO"
  | "SPEAKING_TRANSCRIPT";

export type LearningAttempt = {
  id: string;
  userId: string;
  examType: ExamType;
  skill: SkillType;
  lessonId: string;
  scopeConfig?: ReadingScopeConfig;
  mode: LearningMode;
  status: AttemptStatus;

  startedAt: string;
  submittedAt?: string;
  timeSpentSeconds?: number;

  score?: number;
  maxScore?: number;
  bandEstimate?: number;

  responses: AttemptResponse[];
  annotations: AttemptAnnotation[];

  // Practice Assist Credits history, captured at submit time — present
  // only for PRACTICE-mode attempts made after this field existed. Absent
  // (not a fake zero-valued record) for EXAM/REVIEW/STUDY attempts, since
  // those never had a Practice Assist system to have used, and absent for
  // any attempt submitted before this field was added. Every reader must
  // treat this as optional; see AttemptHistoryPanel/the Review page, which
  // do not read it at all yet — no analytics UI reads this in this batch.
  assistUsage?: PracticeAssistUsage;
};

export type AttemptResponse = {
  id: string;
  attemptId: string;
  questionId?: number;
  questionNumber?: number;
  questionType?: string;

  responseType: AttemptResponseType;

  userAnswer: string;
  correctAnswerSnapshot?: string;
  isCorrect?: boolean;

  score?: number;
  maxScore?: number;
  feedback?: string;

  answeredAt?: string;
};

export type AttemptAnnotationType =
  | "HIGHLIGHT"
  | "NOTE"
  | "TEACHER_FEEDBACK"
  | "SAVED_VOCAB";

// Question Annotation (Task 09): identifies exactly which question-side
// region an annotation targets. Deliberately a separate, nested,
// discriminated field rather than reusing the flat (unused) `questionId`
// above — a group instruction is shared by many questions, and an answer
// option is one of several spans owned by one question, so a single flat
// questionId cannot distinguish "the instruction near Q14" from "Q14's
// stem" from "Q14's option B" without guessing. Offsets are scoped INSIDE
// this union (not the top-level startOffset/endOffset, which remain
// paragraph-relative and passage-only, unchanged) so there is never
// ambiguity about which text this offset pair is relative to. Additive
// and optional: existing passage annotations never set this field, and
// old persisted drafts/attempts with no questionTarget continue to load
// exactly as before.
export type QuestionAnnotationTarget =
  | {
      scope: "GROUP_INSTRUCTION";
      groupId: string;
      startOffset: number;
      endOffset: number;
    }
  // A group-owned option pool with real learner-readable prose — Multiple
  // Selection's shared checkbox options, Matching Headings' heading list.
  // These options belong to the GROUP, not to any single question (one
  // Multiple Selection option can satisfy any of several questionIds; one
  // heading can be the answer for any row) — assigning them to whichever
  // questionId happens to be nearby would misattribute them exactly the
  // way section 11 of the Task 09 audit warned against for instructions.
  // Deliberately a separate scope from ANSWER_OPTION below, not a
  // `questionId?: number` made optional on it, so "this option belongs to
  // one question" vs. "this option belongs to the whole group" stays a
  // type-level distinction, not a runtime null-check.
  | {
      scope: "GROUP_OPTION";
      groupId: string;
      optionKey: string;
      startOffset: number;
      endOffset: number;
    }
  | {
      scope: "QUESTION_STEM";
      questionId: number;
      startOffset: number;
      endOffset: number;
    }
  | {
      scope: "ANSWER_OPTION";
      questionId: number;
      optionKey: string;
      startOffset: number;
      endOffset: number;
    }
  // Batch 7: the question's own Evidence quote (post-submit Review only —
  // see renderReviewBox's evidenceForDisplay). Owned by exactly one
  // question, keyed by the same `questionId` QUESTION_STEM already uses, so
  // it remaps identically under full-test composition. Deliberately its own
  // scope, never QUESTION_STEM — Evidence text can diverge from the stem
  // (it's `question.displayEvidence ?? question.evidence`, an authored
  // display string, not the question prose) and lives in its own DOM
  // region, so conflating the two would corrupt both regions' decoration
  // pools and Language Help lookups. No Question Language Help target
  // exists for this scope on purpose — see
  // QuestionAnnotationText.getLanguageHelpTargetForRegion.
  | {
      scope: "QUESTION_EVIDENCE";
      questionId: number;
      startOffset: number;
      endOffset: number;
    }
  // Batch 7: one rendered Question-Type Guidance ("How to answer this")
  // instance. The authored CONTENT is sourced globally by questionType
  // (lib/reading/questionTypeGuidance.ts — one constant reused by every
  // lesson), but the rendered, selectable INSTANCE belongs to one group's
  // disclosure widget, so identity is `groupId`, not `questionType` — two
  // different groups of the same question type must never collide on one
  // occurrence. `lang` is required because bodyEn/bodyVi render as two
  // separate paragraphs with independent offsets; a selection is always
  // relative to exactly one of them, never their concatenation. No Question
  // Language Help target exists for this scope on purpose (same reason as
  // QUESTION_EVIDENCE above) — Guidance already has its own, unrelated free
  // disclosure mechanism.
  | {
      scope: "QUESTION_GUIDANCE";
      groupId: string;
      lang: "en" | "vi";
      startOffset: number;
      endOffset: number;
    };

export type AttemptAnnotation = {
  id: string;
  attemptId: string;
  lessonId: string;
  skill: SkillType;
  type: AttemptAnnotationType;

  selectedText?: string;
  color?: "yellow" | "green" | "blue" | "pink";
  noteText?: string;

  // Passage-only. A question-side annotation instead carries
  // `questionTarget` below and leaves this and the flat startOffset/
  // endOffset undefined.
  paragraphId?: string;
  sentenceId?: string;
  questionId?: number;

  // Passage-only, paragraph-relative. See questionTarget for question-side
  // annotations, whose offsets live inside that union instead.
  startOffset?: number;
  endOffset?: number;

  // Question Annotation (Task 09). Present only for annotations created on
  // a group instruction, question stem, or answer option.
  questionTarget?: QuestionAnnotationTarget;

  createdAt: string;
};

export type AttemptShareLink = {
  id: string;
  attemptId: string;
  shareToken: string;
  isActive: boolean;
  createdAt: string;
  expiresAt?: string;
};