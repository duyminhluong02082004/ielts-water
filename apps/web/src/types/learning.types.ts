import type { ReadingScopeConfig } from "./reading.types";


export type ExamType = "IELTS";

export type SkillType = "READING" | "LISTENING" | "WRITING" | "SPEAKING";

export type LearningMode = "EXAM" | "PRACTICE" | "REVIEW" | "STUDY";

export type AttemptStatus = "IN_PROGRESS" | "SUBMITTED" | "ABANDONED";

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

export type AttemptAnnotation = {
  id: string;
  attemptId: string;
  lessonId: string;
  skill: SkillType;
  type: AttemptAnnotationType;

  selectedText?: string;
  color?: "yellow" | "green" | "blue" | "pink";
  noteText?: string;

  paragraphId?: string;
  sentenceId?: string;
  questionId?: number;

  startOffset?: number;
  endOffset?: number;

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