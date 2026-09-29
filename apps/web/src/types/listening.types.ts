// Listening's content types. Unlike Reading/Writing, Listening's authored
// content lives in Postgres (apps/api's ListeningTest/Section/Question/
// TranscriptSegment/VocabularyEntry — see schema.prisma's "listening
// content: LST-01" section for why), fetched through
// lib/api/listeningContentClient.ts rather than imported from a data/*.ts
// file. These types mirror that API's wire shape (listening.schema.ts on
// the api side) field-for-field.
//
// Question payload shapes are intentionally opaque JSON on the wire (eight
// question types have genuinely different shapes) — the named payload types
// below exist so lib/listening-study/listeningContentAdapter.ts can cast
// `payload` safely per `questionType` rather than reaching into `unknown`
// blindly. Nothing renders these raw shapes directly; the adapter normalizes
// every question into one of two UI shapes first (see that file).

export type ListeningQuestionType =
  | "MULTIPLE_CHOICE"
  | "FORM_COMPLETION"
  | "NOTE_COMPLETION"
  | "TABLE_COMPLETION"
  | "SENTENCE_COMPLETION"
  | "SUMMARY_COMPLETION"
  | "MATCHING"
  | "MAP_LABELLING";

export type ListeningOptionItem = { key: string; label: string };

export type MultipleChoicePayload = { options: string[] };
export type FormCompletionPayload = { label: string };
export type NoteCompletionPayload = { template: string };
export type SentenceCompletionPayload = { template: string };
export type SummaryCompletionPayload = { template: string };
export type TableCompletionPayload = { rowLabel: string; columnLabel: string };
export type MatchingPayload = { prompt: string; options: ListeningOptionItem[] };
export type MapLabellingPayload = { options: ListeningOptionItem[]; imageUrl?: string };

export type ListeningQuestion = {
  id: string;
  questionNumber: number;
  questionType: ListeningQuestionType;
  questionText: string;
  payload: unknown;
  correctAnswer: string;
  acceptedAnswers: string[];
  explanation: string;
  difficulty: string | null;
  skill: string | null;
  keywords: string[];
};

// One line of the audio script. `speaker` is optional — a monologue
// (Section 2/4 style) has none; a conversation (Section 1/3 style) names
// who's talking so the transcript reads clearly once revealed after
// submit. Used as the browser-TTS fallback source (useScriptPlayback) when
// a section has no real `audioUrl`.
export type ListeningScriptLine = {
  speaker?: string;
  text: string;
};

// Timestamped, so a click on a transcript line can seek a real <audio>
// element to `startTime`, or (TTS fallback) call playLine() for the
// corresponding script line.
export type ListeningTranscriptSegment = {
  id: string;
  order: number;
  speaker: string | null;
  text: string;
  startTime: number;
  endTime: number;
};

export type ListeningSection = {
  id: string;
  sectionNumber: number;
  title: string | null;
  description: string | null;
  // Hybrid audio: present -> a real <audio> element (true seek/progress/
  // duration/speed); absent -> falls back to live browser TTS driven by
  // `script`.
  audioUrl: string | null;
  script: ListeningScriptLine[];
  questions: ListeningQuestion[];
  transcript: ListeningTranscriptSegment[];
};

export type ListeningVocabularyEntry = {
  id: string;
  slug: string;
  term: string;
  ipa: string | null;
  meaning: string;
  example: string | null;
  audioUrl: string | null;
  timestampSeconds: number | null;
  sectionId: string | null;
};

export type ListeningTest = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  topic: string;
  difficulty: string;
  estimatedBand: number | null;
  durationMinutes: number;
  sourceType: string;
  source: string;
  sections: ListeningSection[];
  vocabulary: ListeningVocabularyEntry[];
};

export type ListeningTestSummary = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  topic: string;
  difficulty: string;
  estimatedBand: number | null;
  durationMinutes: number;
  sectionCount: number;
  questionCount: number;
};
