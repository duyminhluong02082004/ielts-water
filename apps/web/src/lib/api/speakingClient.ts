import { getApiBaseUrl } from "./apiConfig";
import { collectAllPages, LIST_PAGE_SIZE } from "./collectAllPages";
import { formatProvenance, type ContentOrigin } from "../../data/contentProvenance";

/**
 * Browser client for /api/v1/speaking. Sessions are the generic Attempt
 * (attemptsClient.ts, skill: "SPEAKING"); this file covers what is
 * Speaking's own: the question bank, recordings, the self-review and
 * progress. Same cookie-session pattern as every other client here.
 */

export type SpeakingQuestionType = "SHORT_ANSWER" | "CUE_CARD" | "DISCUSSION";
export type SelfRating = "POOR" | "FAIR" | "GOOD" | "VERY_GOOD";
export type SelfReviewDimension = "fluency" | "vocabulary" | "grammar" | "pronunciation" | "confidence";
export type SelfReviewRatings = Record<SelfReviewDimension, SelfRating>;

export type SpeakingVocabulary = {
  word: string;
  ipa: string;
  meaning: string;
  example: string;
  partOfSpeech: string;
  difficulty: string;
};

export type SampleAnswerLine = { text: string };

export type SpeakingQuestion = {
  key: string;
  order: number;
  part: 1 | 2 | 3;
  questionType: SpeakingQuestionType;
  questionText: string;
  cueCardPoints: string[];
  cueCardClosing: string | null;
  followUpQuestions: string[];
  discussionFocus: string | null;
  difficulty: string;
  estimatedBand: string;
  recommendedSeconds: number;
  preparationSeconds: number | null;
  sampleAnswer: SampleAnswerLine[];
  vocabulary: SpeakingVocabulary[];
};

export type SpeakingTopicSummary = {
  id: string;
  slug: string;
  part: 1 | 2 | 3;
  title: string;
  category: string;
  difficulty: string;
  estimatedBand: string;
  description: string;
  relatedTopicSlug: string | null;
  questionCount: number;
  preview: string;
};

export type SpeakingTopic = SpeakingTopicSummary & {
  usefulExpressions: string[];
  questions: SpeakingQuestion[];
  source: string;
};

export type SpeakingMockTestSummary = {
  id: string;
  slug: string;
  title: string;
  difficulty: string;
  estimatedBand: string;
  part1TopicSlugs: string[];
  part2TopicSlug: string;
  part3TopicSlug: string;
};

export type SpeakingMockTest = SpeakingMockTestSummary & {
  part1Topics: SpeakingTopic[];
  part2Topic: SpeakingTopic;
  part3Topic: SpeakingTopic;
};

export type SpeakingRecording = {
  id: string;
  attemptId: string;
  questionKey: string;
  mimeType: string;
  fileSize: number;
  durationMs: number;
  startedAt: string;
  completedAt: string;
  createdAt: string;
  playbackUrl: string;
  playbackUrlExpiresAt: string;
};

export type SelfReview = {
  id: string;
  ratings: SelfReviewRatings;
  notes: string | null;
  updatedAt: string;
};

export type SpeakingSession = {
  attempt: {
    id: string;
    lessonId: string;
    mode: string;
    status: "IN_PROGRESS" | "SUBMITTED" | "ABANDONED";
    startedAt: string;
    submittedAt: string | null;
    timeSpentSeconds: number | null;
    draftState: unknown;
  };
  recordings: SpeakingRecording[];
  selfReview: SelfReview | null;
  /** AI-05: follow-ups the AI examiner asked; empty for other sessions. */
  examinerTurns: { key: string; parentKey: string; part: number; questionText: string }[];
};

export type SpeakingProgress = {
  totalSessions: number;
  practiceSessions: number;
  mockTestsCompleted: number;
  part1Sessions: number;
  part2Sessions: number;
  part3Sessions: number;
  totalRecordings: number;
  averageRecordingSeconds: number | null;
  averageSessionSeconds: number | null;
  recentSessions: {
    attemptId: string;
    lessonId: string;
    submittedAt: string | null;
    timeSpentSeconds: number | null;
    recordingCount: number;
  }[];
};

export type SpeakingFailure =
  | { kind: "not_authenticated" }
  | { kind: "not_found" }
  | { kind: "network" }
  | { kind: "storage_unavailable" }
  | { kind: "too_large" }
  | { kind: "unsupported_audio" }
  | { kind: "empty_recording" }
  | { kind: "not_in_progress" }
  | { kind: "conflict" }
  | { kind: "unexpected"; status: number };

export type SpeakingResult<T> = { ok: true; data: T } | { ok: false; failure: SpeakingFailure };

async function toFailure(response: Response): Promise<SpeakingFailure> {
  let code: string | undefined;
  try {
    code = ((await response.json()) as { error?: { code?: string } }).error?.code;
  } catch {
    code = undefined;
  }

  if (response.status === 401) return { kind: "not_authenticated" };
  // 410 is ADM-02's "hidden": to a caller that cannot open it, it is simply not there (the page gate says why).
  if (response.status === 404 || response.status === 410) return { kind: "not_found" };
  if (response.status === 503 || code === "STORAGE_NOT_CONFIGURED") return { kind: "storage_unavailable" };
  if (response.status === 413) return { kind: "too_large" };
  if (response.status === 415) return { kind: "unsupported_audio" };
  if (code === "EMPTY_RECORDING") return { kind: "empty_recording" };
  if (code === "ATTEMPT_NOT_IN_PROGRESS") return { kind: "not_in_progress" };
  if (response.status === 409) return { kind: "conflict" };
  return { kind: "unexpected", status: response.status };
}

async function request<T>(path: string, init?: RequestInit): Promise<SpeakingResult<T>> {
  let response: Response;
  try {
    response = await fetch(`${getApiBaseUrl()}/api/v1${path}`, { ...init, credentials: "include" });
  } catch {
    return { ok: false, failure: { kind: "network" } };
  }

  if (!response.ok) return { ok: false, failure: await toFailure(response) };
  if (response.status === 204) return { ok: true, data: undefined as T };
  return { ok: true, data: (await response.json()) as T };
}

type TopicWire = Omit<SpeakingTopic, "source"> & {
  origin: string;
  author: string;
  sourceTitle: string | null;
  sourceUrl: string | null;
  licence: string | null;
};

function toTopic(wire: TopicWire): SpeakingTopic {
  const { origin, author, sourceTitle, sourceUrl, licence, ...rest } = wire;
  return {
    ...rest,
    source: formatProvenance({
      origin: origin as ContentOrigin,
      author,
      sourceTitle: sourceTitle ?? undefined,
      sourceUrl: sourceUrl ?? undefined,
      licence: licence ?? undefined,
    }),
  };
}

// --- content (public) -------------------------------------------------------

export async function listSpeakingTopics(query: {
  part?: 1 | 2 | 3;
  category?: string;
  difficulty?: string;
  band?: string;
} = {}): Promise<SpeakingResult<SpeakingTopicSummary[]>> {
  const params = new URLSearchParams({ limit: String(LIST_PAGE_SIZE) });
  if (query.part) params.set("part", String(query.part));
  if (query.category) params.set("category", query.category);
  if (query.difficulty) params.set("difficulty", query.difficulty);
  if (query.band) params.set("band", query.band);

  const result = await collectAllPages((cursor) => {
    const pageParams = new URLSearchParams(params);
    if (cursor) pageParams.set("cursor", cursor);
    return request<{ items: SpeakingTopicSummary[]; nextCursor: string | null }>(`/speaking/topics?${pageParams.toString()}`);
  });
  return result.ok ? { ok: true, data: result.data.items } : result;
}

/** `cookie` is for server-side calls only (a server component forwarding the visitor's session so an admin can preview hidden content). */
export type ServerCallOptions = { cookie?: string };

const withCookie = (options: ServerCallOptions): RequestInit => ({ cache: "no-store", ...(options.cookie ? { headers: { Cookie: options.cookie } } : {}) });

export async function getSpeakingTopic(slug: string, options: ServerCallOptions = {}): Promise<SpeakingResult<SpeakingTopic>> {
  const result = await request<TopicWire>(`/speaking/topics/${encodeURIComponent(slug)}`, withCookie(options));
  return result.ok ? { ok: true, data: toTopic(result.data) } : result;
}

export async function listSpeakingMockTests(): Promise<SpeakingResult<SpeakingMockTestSummary[]>> {
  const result = await collectAllPages((cursor) =>
    request<{ items: SpeakingMockTestSummary[]; nextCursor: string | null }>(`/speaking/mock-tests?limit=${LIST_PAGE_SIZE}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`),
  );
  return result.ok ? { ok: true, data: result.data.items } : result;
}

export async function getSpeakingMockTest(slug: string, options: ServerCallOptions = {}): Promise<SpeakingResult<SpeakingMockTest>> {
  const result = await request<
    SpeakingMockTestSummary & { part1Topics: TopicWire[]; part2Topic: TopicWire; part3Topic: TopicWire }
  >(`/speaking/mock-tests/${encodeURIComponent(slug)}`, withCookie(options));
  if (!result.ok) return result;
  return {
    ok: true,
    data: {
      ...result.data,
      part1Topics: result.data.part1Topics.map(toTopic),
      part2Topic: toTopic(result.data.part2Topic),
      part3Topic: toTopic(result.data.part3Topic),
    },
  };
}

// --- the learner's own data -------------------------------------------------

export function uploadRecording(input: {
  attemptId: string;
  questionKey: string;
  audio: Blob;
  durationMs: number;
  startedAt: string;
  completedAt: string;
}): Promise<SpeakingResult<SpeakingRecording>> {
  const form = new FormData();
  form.set("attemptId", input.attemptId);
  form.set("questionKey", input.questionKey);
  form.set("durationMs", String(input.durationMs));
  form.set("startedAt", input.startedAt);
  form.set("completedAt", input.completedAt);
  form.set("file", input.audio, "answer");
  return request<SpeakingRecording>("/speaking/recordings", { method: "POST", body: form });
}

export function listRecordings(attemptId: string): Promise<SpeakingResult<SpeakingRecording[]>> {
  return request<SpeakingRecording[]>(`/speaking/recordings?attemptId=${encodeURIComponent(attemptId)}`);
}

export function deleteRecording(id: string): Promise<SpeakingResult<void>> {
  return request<void>(`/speaking/recordings/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function getSpeakingSession(attemptId: string): Promise<SpeakingResult<SpeakingSession>> {
  return request<SpeakingSession>(`/speaking/sessions/${encodeURIComponent(attemptId)}`);
}

export function saveSelfReview(input: {
  attemptId: string;
  ratings: SelfReviewRatings;
  notes: string | null;
}): Promise<SpeakingResult<SelfReview>> {
  return request<SelfReview>("/speaking/self-review", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function getSpeakingProgress(): Promise<SpeakingResult<SpeakingProgress>> {
  return request<SpeakingProgress>("/speaking/progress");
}

// --- pronunciation (SPK-02) -------------------------------------------------

export type PronunciationWordStatus = "correct" | "needs_improvement" | "incorrect";

export type PronunciationWord = {
  word: string;
  display: string;
  pronunciationScore: number | null;
  status: PronunciationWordStatus;
  errorType: string | null;
  feedback: string;
  // Seconds from the start of the recording.
  startTime: number;
  endTime: number;
  phonemes: { phoneme: string; score: number | null }[];
};

export type PronunciationAssessment = {
  recordingId: string;
  status: "not_available" | "pending" | "processing" | "completed" | "failed";
  transcript: string | null;
  overallScore: number | null;
  accuracyScore: number | null;
  fluencyScore: number | null;
  prosodyScore: number | null;
  provider: string | null;
  language: string | null;
  errorCode: string | null;
  words: PronunciationWord[];
  updatedAt: string | null;
};

export function getPronunciation(recordingId: string): Promise<SpeakingResult<PronunciationAssessment>> {
  return request<PronunciationAssessment>(`/speaking/recordings/${encodeURIComponent(recordingId)}/pronunciation`);
}

export function retryPronunciation(recordingId: string): Promise<SpeakingResult<PronunciationAssessment>> {
  return request<PronunciationAssessment>(`/speaking/recordings/${encodeURIComponent(recordingId)}/pronunciation/retry`, {
    method: "POST",
  });
}

// --- AI-05: the AI examiner -------------------------------------------------

export type ExaminerLine =
  | { id: string; part: 0 | 1 | 2 | 3; kind: "say"; text: string }
  | {
      id: string;
      part: 1 | 2 | 3;
      kind: "ask";
      text: string;
      questionKey: string;
      preparationSeconds: number | null;
      maxAnswerSeconds: number;
      followUp: "ai" | "scripted" | null;
    };

export type ExaminerScript = {
  test: { slug: string; title: string; difficulty: string; estimatedBand: string };
  lessonId: string;
  lines: ExaminerLine[];
  /** Short acknowledgements said while a follow-up is being prepared. */
  fillers: ExaminerLine[];
  cueCard: { questionKey: string; questionText: string; points: string[]; closing: string | null } | null;
  voiceAvailable: boolean;
};

export type ExaminerTurn = {
  key: string;
  parentKey: string;
  part: number;
  questionText: string;
  source: "AI" | "SCRIPTED";
  maxAnswerSeconds: number;
};

export function getExaminerScript(slug: string): Promise<SpeakingResult<ExaminerScript>> {
  return request<ExaminerScript>(`/speaking/examiner/${encodeURIComponent(slug)}/script`);
}

export function askExaminerFollowUp(attemptId: string, body: { questionKey: string; transcript?: string }): Promise<SpeakingResult<ExaminerTurn>> {
  return request<ExaminerTurn>(`/speaking/examiner/attempts/${encodeURIComponent(attemptId)}/follow-ups`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

/** The examiner's voice for a scripted line (mp3; 503 when the voice is unavailable). */
export function examinerLineSpeechUrl(slug: string, lineId: string): string {
  return `${getApiBaseUrl()}/api/v1/speaking/examiner/${encodeURIComponent(slug)}/lines/${encodeURIComponent(lineId)}/speech`;
}

/** The examiner's voice for one of this session's follow-ups. */
export function examinerTurnSpeechUrl(attemptId: string, key: string): string {
  return `${getApiBaseUrl()}/api/v1/speaking/examiner/attempts/${encodeURIComponent(attemptId)}/turns/${encodeURIComponent(key)}/speech`;
}
