// Authoring shape for a seeded Listening test — one TS file per test under
// this directory, each exporting a single `SeedListeningTest`. Kept
// deliberately close to the Prisma model shape (schema.prisma's
// ListeningTest/Section/Question/TranscriptSegment/VocabularyEntry) so
// seed-listening.ts is a near-direct mapping, not a translation layer.
//
// Question payload shapes (opaque in the database, documented here for
// whoever authors a test — the web adapter, apps/web/src/lib/listening-study/
// listeningContentAdapter.ts, gives these the same shapes a typed union):
//
//   MULTIPLE_CHOICE     { options: string[] }
//   FORM_COMPLETION     { label: string }                 -- "Surname:", one blank
//   NOTE_COMPLETION     { template: string }               -- one blank marked "___"
//   SENTENCE_COMPLETION { template: string }               -- one blank marked "___"
//   SUMMARY_COMPLETION  { template: string }               -- one blank marked "___"
//   TABLE_COMPLETION    { rowLabel: string; columnLabel: string }
//   MATCHING            { prompt: string; options: { key: string; label: string }[] }
//   MAP_LABELLING       { options: { key: string; label: string }[]; imageUrl?: string }
//
// `correctAnswer` is always the canonical display/scoring value (for
// MATCHING/MAP_LABELLING, the correct option's `key`).

export type SeedScriptLine = {
  speaker?: string;
  text: string;
};

export type SeedTranscriptSegment = {
  order: number;
  speaker?: string;
  text: string;
  startTime: number;
  endTime: number;
};

export type SeedQuestionType =
  | "MULTIPLE_CHOICE"
  | "FORM_COMPLETION"
  | "NOTE_COMPLETION"
  | "TABLE_COMPLETION"
  | "SENTENCE_COMPLETION"
  | "SUMMARY_COMPLETION"
  | "MATCHING"
  | "MAP_LABELLING";

export type SeedQuestion = {
  questionNumber: number;
  questionType: SeedQuestionType;
  questionText: string;
  payload: Record<string, unknown>;
  correctAnswer: string;
  acceptedAnswers?: string[];
  explanation: string;
  difficulty?: string;
  skill?: string;
  keywords?: string[];
};

export type SeedSection = {
  sectionNumber: number;
  title?: string;
  description?: string;
  audioUrl?: string;
  script: SeedScriptLine[];
  transcript: SeedTranscriptSegment[];
  questions: SeedQuestion[];
};

export type SeedVocabularyEntry = {
  slug: string;
  term: string;
  ipa?: string;
  meaning: string;
  example?: string;
  audioUrl?: string;
  timestampSeconds?: number;
  sectionNumber?: number;
};

export type SeedListeningTest = {
  slug: string;
  title: string;
  description?: string;
  topic: string;
  difficulty: string;
  estimatedBand?: number;
  durationMinutes: number;
  source: string;
  sections: SeedSection[];
  vocabulary: SeedVocabularyEntry[];
};
