/**
 * The contract every pronunciation provider implements. Speaking depends on
 * this interface only (injected as PRONUNCIATION_ASSESSMENT_SERVICE), so the
 * provider behind it can change without the Speaking module changing.
 *
 * What gets scored is what the learner actually said: the provider recognises
 * the speech and scores those words. A sample answer is never passed in.
 */

export const PRONUNCIATION_ASSESSMENT_SERVICE = Symbol("PRONUNCIATION_ASSESSMENT_SERVICE");

/** Mono 16 kHz 16-bit PCM — what audio-transcoder.ts produces from any upload. */
export type PcmAudio = { samples: Buffer; sampleRate: 16000; durationSeconds: number };

export type AssessedPhoneme = { phoneme: string; score: number | null };

export type AssessedWord = {
  // As recognised, lower case.
  word: string;
  // The same word as it appears in the transcript (capitalisation, punctuation).
  display: string;
  score: number | null;
  errorType: string | null;
  // Seconds from the start of the recording.
  startTime: number;
  endTime: number;
  phonemes: AssessedPhoneme[];
};

export type PronunciationAssessmentResult = {
  transcript: string;
  overallScore: number | null;
  accuracyScore: number | null;
  fluencyScore: number | null;
  prosodyScore: number | null;
  words: AssessedWord[];
  provider: string;
  language: string;
  modelVersion: string | null;
};

export interface PronunciationAssessmentService {
  readonly provider: string;
  /**
   * `referenceText` is optional and, when given, is what the speech is
   * compared against (a scripted read-aloud exercise). Speaking never passes
   * one: an IELTS answer is the learner's own words.
   */
  assess(audio: PcmAudio, options?: { referenceText?: string }): Promise<PronunciationAssessmentResult>;
}

/** A failure the job can name for the learner, rather than a raw stack. */
export class PronunciationAssessmentError extends Error {
  constructor(
    readonly code: "TRANSCODE_FAILED" | "PROVIDER_ERROR" | "PROVIDER_TIMEOUT" | "AUDIO_TOO_LONG" | "AUDIO_UNREADABLE",
    message: string,
    // Worth trying again automatically (a network blip), versus not (bad audio).
    readonly transient: boolean,
  ) {
    super(message);
  }
}
