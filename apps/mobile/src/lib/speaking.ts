import { File } from "expo-file-system";
import { Platform } from "react-native";
import { API_BASE_URL, api, type ApiResult } from "./api";

/**
 * MOB-07 — Speaking on the app: Part 1, 2 and 3 topic practice from the
 * existing /speaking API. Each answer is recorded on the phone (AAC in an
 * .m4a, which the API accepts as audio/mp4), uploaded to the same attempt the
 * website would create, and the session is submitted and reviewed with the
 * website's pronunciation feedback and AI assessment.
 */

export const MIN_RECORDING_MS = 1_000;
/** The API refuses longer (speaking.schema.ts MAX_RECORDING_MS is 150 s); the app stops a little earlier per part. */
export const MAX_SECONDS: Record<number, number> = { 1: 60, 2: 120, 3: 120 };

export type SpeakingTopicSummary = {
  id: string;
  slug: string;
  part: number;
  title: string;
  category: string;
  difficulty: string;
  estimatedBand: string;
  description: string;
  questionCount: number;
  preview: string;
};

export type SpeakingQuestion = {
  key: string;
  order: number;
  part: number;
  questionType: "SHORT_ANSWER" | "CUE_CARD" | "DISCUSSION";
  questionText: string;
  cueCardPoints: string[];
  cueCardClosing: string | null;
  recommendedSeconds: number;
  preparationSeconds: number | null;
  sampleAnswer: unknown;
  vocabulary: { word: string; ipa: string | null; meaning: string; example: string | null }[];
};

export type SpeakingTopic = SpeakingTopicSummary & { usefulExpressions: string[]; questions: SpeakingQuestion[] };

export type SpeakingRecording = {
  id: string;
  attemptId: string;
  questionKey: string;
  durationMs: number;
  playbackUrl: string;
};

export type SpeakingSession = {
  attempt: { id: string; lessonId: string; status: string; submittedAt: string | null };
  recordings: SpeakingRecording[];
};

export type Pronunciation = {
  recordingId: string;
  status: "not_available" | "pending" | "processing" | "completed" | "failed";
  transcript: string | null;
  overallScore: number | null;
  accuracyScore: number | null;
  fluencyScore: number | null;
  prosodyScore: number | null;
  words: {
    word: string;
    display: string;
    status: "correct" | "needs_improvement" | "incorrect";
    pronunciationScore: number | null;
    feedback: string;
    /** Seconds into the recording. */
    startTime: number;
    endTime: number;
  }[];
};

export type SpeakingCriterion = { band: number; strengths: string[]; weaknesses: string[]; improvements: string[] };

export type SpeakingAiAssessment = {
  aiAvailable: boolean;
  readiness: "ready" | "waiting" | "no_speech";
  status: "not_requested" | "pending" | "processing" | "completed" | "failed";
  result: {
    criteria: { fluencyCoherence: SpeakingCriterion; lexicalResource: SpeakingCriterion; grammaticalRange: SpeakingCriterion };
    pronunciationAdvice: string[];
    answers: {
      questionKey: string;
      relevance: "ON_TOPIC" | "PARTLY" | "OFF_TOPIC";
      comment: string;
      corrections: { original: string; correction: string; explanation: string }[];
      betterVersion: string;
    }[];
    priorityImprovements: string[];
    summary: string;
  } | null;
};

/**
 * A recording's playback link: the API returns it relative to itself
 * ("/api/v1/speaking/recordings/:id/audio?…") so that it works on any host;
 * the phone needs the API's address in front.
 */
export function playbackUri(url: string): string {
  return url.startsWith("/") ? `${API_BASE_URL}${url}` : url;
}

export const listTopics = (part: number) => api<{ items: SpeakingTopicSummary[]; nextCursor: string | null }>(`/speaking/topics?part=${part}&limit=50`);

export const getTopic = (slug: string) => api<SpeakingTopic>(`/speaking/topics/${encodeURIComponent(slug)}`);

export const getSession = (attemptId: string) => api<SpeakingSession>(`/speaking/sessions/${encodeURIComponent(attemptId)}`);

export const getPronunciation = (recordingId: string) => api<Pronunciation>(`/speaking/recordings/${encodeURIComponent(recordingId)}/pronunciation`);

export const getAiAssessment = (attemptId: string) => api<SpeakingAiAssessment>(`/speaking/sessions/${encodeURIComponent(attemptId)}/ai-assessment`);

export const requestAiAssessment = (attemptId: string) =>
  api<SpeakingAiAssessment>(`/speaking/sessions/${encodeURIComponent(attemptId)}/ai-assessment`, { method: "POST" });

/** The practice attempt for a topic, created on the first saved answer (as the website does). */
export const startSpeakingAttempt = (slug: string, clientRef: string) =>
  api<{ id: string; status: string }>("/attempts", {
    body: { skill: "SPEAKING", mode: "PRACTICE", contentRef: { lessonId: slug }, startedAt: new Date().toISOString(), clientRef },
  });

/** Submits the session: one AUDIO response per answered question, in question order. */
export function submitSpeakingAttempt(attemptId: string, questionOrder: string[], recordings: Record<string, SpeakingRecording>, timeSpentSeconds: number) {
  return api<{ id: string }>(`/attempts/${attemptId}/submit`, {
    body: {
      submittedAt: new Date().toISOString(),
      timeSpentSeconds: Math.min(Math.max(timeSpentSeconds, 0), 4 * 60 * 60),
      responses: questionOrder
        .map((key, index) => ({ key, number: index + 1 }))
        .filter(({ key }) => recordings[key])
        .map(({ key, number }) => ({ responseType: "AUDIO", questionNumber: number, userAnswer: recordings[key].id })),
    },
  });
}

/**
 * Uploads one answer (multipart, field "file"). On a phone the file is the
 * recorder's local .m4a; in the web build it is a blob: URL to read first.
 */
export async function uploadRecording(input: {
  attemptId: string;
  questionKey: string;
  uri: string;
  durationMs: number;
  startedAt: string;
  completedAt: string;
}): Promise<ApiResult<SpeakingRecording>> {
  const fields: Record<string, string> = {
    attemptId: input.attemptId,
    questionKey: input.questionKey,
    durationMs: String(Math.round(input.durationMs)),
    startedAt: input.startedAt,
    completedAt: input.completedAt,
  };
  try {
    let request: { body: BodyInit; headers?: Record<string, string> };
    if (Platform.OS === "web") {
      const blob = await (await fetch(input.uri)).blob();
      const form = new FormData();
      for (const [name, value] of Object.entries(fields)) form.append(name, value);
      form.append("file", blob, `answer.${blob.type.includes("webm") ? "webm" : blob.type.includes("ogg") ? "ogg" : "m4a"}`);
      request = { body: form };
    } else {
      // On a phone the multipart body is built here, byte for byte: the app's fetch is
      // expo/fetch, whose FormData handling does not read React Native's { uri } file parts.
      // The recorder writes AAC in an .m4a, which the API accepts as audio/mp4.
      const audio = await new File(input.uri).bytes();
      const boundary = `----ieltswater${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`;
      request = {
        body: multipartBody(boundary, fields, { name: "file", filename: "answer.m4a", type: "audio/mp4", bytes: audio }) as unknown as BodyInit,
        headers: { "Content-Type": `multipart/form-data; boundary=${boundary}` },
      };
    }
    const response = await fetch(`${API_BASE_URL}/api/v1/speaking/recordings`, { method: "POST", credentials: "include", ...request });
    if (response.ok) return { ok: true, data: (await response.json()) as SpeakingRecording, status: response.status };
    const body = (await response.json().catch(() => null)) as { error?: { code?: string } } | null;
    console.warn(`[speaking] upload refused: HTTP ${response.status} ${body?.error?.code ?? ""}`);
    return { ok: false, failure: { kind: "http", status: response.status, code: body?.error?.code ?? null } };
  } catch (error) {
    const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    // Shows in the Expo dev server's log, so a failure on a real device can be read.
    console.warn(`[speaking] upload failed: ${detail}`);
    return { ok: false, failure: { kind: "network", detail } };
  }
}

/** A multipart/form-data body: text fields, then one file part. */
function multipartBody(
  boundary: string,
  fields: Record<string, string>,
  file: { name: string; filename: string; type: string; bytes: Uint8Array },
): Uint8Array {
  const encoder = new TextEncoder();
  const head =
    Object.entries(fields)
      .map(([name, value]) => `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`)
      .join("") +
    `--${boundary}\r\nContent-Disposition: form-data; name="${file.name}"; filename="${file.filename}"\r\nContent-Type: ${file.type}\r\n\r\n`;
  const parts = [encoder.encode(head), file.bytes, encoder.encode(`\r\n--${boundary}--\r\n`)];
  const body = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    body.set(part, offset);
    offset += part.length;
  }
  return body;
}

export function recordingErrorMessage(result: Extract<ApiResult<unknown>, { ok: false }>): string {
  const failure = result.failure;
  if (failure.kind === "network") return `Không gửi được bản ghi. Kiểm tra mạng rồi thử lưu lại.${failure.detail ? `\n(${failure.detail})` : ""}`;
  if (failure.code === "STORAGE_NOT_CONFIGURED" || failure.status === 503) return "Hệ thống lưu ghi âm chưa sẵn sàng.";
  if (failure.status === 413) return "Bản ghi quá dài.";
  return "Chưa lưu được bản ghi. Hãy thử lại.";
}

export function sampleLines(question: SpeakingQuestion): string[] {
  return Array.isArray(question.sampleAnswer)
    ? (question.sampleAnswer as { text?: unknown }[]).map((line) => (typeof line?.text === "string" ? line.text : "")).filter(Boolean)
    : [];
}
