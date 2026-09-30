/**
 * The contract an automated Speaking assessor will implement. Nothing
 * implements it today — Speaking has no AI assessment yet, and the product
 * shows no band for a Speaking answer. It is written down now so the
 * database (SpeakingAssessment's criterion columns) and the service boundary
 * (SpeakingAssessmentService) are already the shape that assessor will need.
 */

export type SpeakingAssessmentInput = {
  // SpeakingQuestion.key — the stable authored reference, not the row id.
  questionId: string;
  question: string;
  // A short-lived signed URL to the learner's recording.
  audioUrl: string;
  durationSeconds: number;
  // Speech-to-text output. Null until a transcription step exists.
  transcript: string | null;
};

// The four IELTS Speaking criteria, each a whole or half band.
export type SpeakingAssessmentResult = {
  fluencyCoherence: number;
  lexicalResource: number;
  grammar: number;
  pronunciation: number;
  overall: number;
  feedback: string[];
  pronunciationIssues: string[];
  vocabularySuggestions: string[];
  grammarCorrections: string[];
};

export interface AutomatedSpeakingAssessor {
  readonly modelVersion: string;
  assess(input: SpeakingAssessmentInput): Promise<SpeakingAssessmentResult>;
}
