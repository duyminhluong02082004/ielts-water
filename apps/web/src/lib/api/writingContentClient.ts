import { getApiBaseUrl } from "./apiConfig";
import { collectAllPages, LIST_PAGE_SIZE } from "./collectAllPages";
import type { WritingPrompt, WritingTask1Prompt, WritingTask2Prompt } from "../../types/writing.types";
import { formatProvenance, type ContentProvenance } from "../../data/contentProvenance";

/**
 * Browser client for /api/v1/writing — content only (public, not a
 * learner's own data). Same fetch/result-type pattern as
 * listeningContentClient.ts/attemptsClient.ts. Submissions/progress go
 * through the existing attemptsClient.ts (skill: "WRITING") — nothing here
 * duplicates that.
 *
 * Two shapes on purpose, mirroring Listening's summary/full split:
 * `WritingTaskSummary` is what the list page needs for a card (light — no
 * N+1 fetch of every task's full guidance just to render a grid of cards);
 * `WritingPrompt` (the existing, richer type apps/web already had) is
 * fetched per-task, only when a learner opens one, and mapped back onto
 * that exact type so the workspace/review pages need no shape changes.
 */

export type WritingContentFailure =
  | { kind: "not_found" }
  | { kind: "network" }
  | { kind: "unexpected"; status: number };

export type WritingTaskSummary = {
  id: string;
  slug: string;
  title: string;
  task: 1 | 2;
  category: string;
  variant: string | null;
  topic: string;
  difficulty: string;
  estimatedBand: string;
  promptText: string;
  minimumWords: number;
  recommendedMinutes: number;
};

type WritingTaskWire = {
  id: string;
  slug: string;
  title: string;
  task: number;
  category: string;
  variant: string | null;
  topic: string;
  difficulty: string;
  estimatedBand: string;
  promptText: string;
  instruction: string;
  minimumWords: number;
  recommendedMinutes: number;
  chart: unknown;
  requirements: string[];
  outline: string[];
  keyIdeas: string[];
  keyFeatures: string[];
  origin: string;
  author: string;
  sourceTitle: string | null;
  sourceUrl: string | null;
  licence: string | null;
};

/** `cookie` is for server-side calls only (a server component forwarding the visitor's session so an admin can preview hidden content). */
export type ServerCallOptions = { cookie?: string; /** ADM-02: a draft begun before a hide (see LocalDraftGate). */ draftStartedAt?: string };

async function getJson<T>(path: string, options: ServerCallOptions = {}): Promise<{ ok: true; data: T } | { ok: false; failure: WritingContentFailure }> {
  let response: Response;

  try {
    response = await fetch(`${getApiBaseUrl()}/api/v1${path}`, { credentials: "include", cache: "no-store", ...(options.cookie ? { headers: { Cookie: options.cookie } } : {}) });
  } catch {
    return { ok: false, failure: { kind: "network" } };
  }

  // 410 is ADM-02's "hidden": to a caller that cannot open it, it is simply not there (the page gate says why).
  if (response.status === 404 || response.status === 410) return { ok: false, failure: { kind: "not_found" } };
  if (!response.ok) return { ok: false, failure: { kind: "unexpected", status: response.status } };

  return { ok: true, data: (await response.json()) as T };
}

function toProvenance(wire: {
  origin: string;
  author: string;
  sourceTitle: string | null;
  sourceUrl: string | null;
  licence: string | null;
}): ContentProvenance {
  return {
    origin: wire.origin as ContentProvenance["origin"],
    author: wire.author,
    sourceTitle: wire.sourceTitle ?? undefined,
    sourceUrl: wire.sourceUrl ?? undefined,
    licence: wire.licence ?? undefined,
  };
}

function toWritingPrompt(wire: WritingTaskWire): WritingPrompt {
  const provenance = toProvenance(wire);
  const base = {
    id: wire.slug,
    examType: "IELTS" as const,
    skill: "WRITING" as const,
    status: "PUBLISHED" as const,
    title: wire.title,
    topic: wire.topic as WritingPrompt["topic"],
    difficulty: `Band ${wire.estimatedBand}`,
    source: formatProvenance(provenance),
    provenance,
    prompt: {
      text: wire.promptText,
      instruction: wire.instruction,
      minWords: wire.minimumWords,
      recommendedMinutes: wire.recommendedMinutes,
    },
    guidance: {
      requirements: wire.requirements,
      outline: wire.outline,
      keyIdeas: wire.keyIdeas,
      keyFeatures: wire.keyFeatures.length > 0 ? wire.keyFeatures : undefined,
    },
  };

  if (wire.task === 1) {
    return {
      ...base,
      task: 1,
      category: wire.category as WritingTask1Prompt["category"],
      chart: wire.chart as WritingTask1Prompt["chart"],
    };
  }

  return {
    ...base,
    task: 2,
    category: wire.category as WritingTask2Prompt["category"],
    variant: (wire.variant ?? undefined) as WritingTask2Prompt["variant"],
  };
}

export async function listWritingTasks(
  query: { task?: 1 | 2; topic?: string; difficulty?: string; category?: string } = {},
): Promise<{ ok: true; items: WritingTaskSummary[] } | { ok: false; failure: WritingContentFailure }> {
  const params = new URLSearchParams();
  if (query.task) params.set("task", String(query.task));
  if (query.topic) params.set("topic", query.topic);
  if (query.difficulty) params.set("difficulty", query.difficulty);
  if (query.category) params.set("category", query.category);

  params.set("limit", String(LIST_PAGE_SIZE));
  // The API pages by cursor; follow it so the whole catalogue shows, not just page one.
  const result = await collectAllPages((cursor) => {
    const pageParams = new URLSearchParams(params);
    if (cursor) pageParams.set("cursor", cursor);
    return getJson<{
      items: (Omit<WritingTaskSummary, "task"> & { task: number })[];
      nextCursor: string | null;
    }>(`/writing/tasks?${pageParams.toString()}`);
  });

  if (!result.ok) return result;
  return {
    ok: true,
    items: result.data.items.map((item) => ({ ...item, task: item.task === 1 ? 1 : 2 })),
  };
}

export async function getWritingTask(
  slug: string,
  options: ServerCallOptions = {},
): Promise<{ ok: true; prompt: WritingPrompt } | { ok: false; failure: WritingContentFailure }> {
  const result = await getJson<WritingTaskWire>(`/writing/tasks/${encodeURIComponent(slug)}${options.draftStartedAt ? `?draftStartedAt=${encodeURIComponent(options.draftStartedAt)}` : ""}`, options);
  if (!result.ok) return result;
  return { ok: true, prompt: toWritingPrompt(result.data) };
}

export type WritingProgress = {
  totalSubmitted: number;
  task1Completed: number;
  task2Completed: number;
  averageWordCount: number | null;
  averageTimeSpentSeconds: number | null;
  recentSubmissions: {
    attemptId: string;
    lessonId: string;
    submittedAt: string | null;
  }[];
};

/**
 * GET /api/v1/writing/progress — the caller's own data, unlike the rest of
 * this file. Kept here rather than in attemptsClient.ts because the shape is
 * Writing-specific aggregation, not a generic Attempt.
 */
export async function getWritingProgress(): Promise<
  { ok: true; progress: WritingProgress } | { ok: false; failure: WritingContentFailure | { kind: "not_authenticated" } }
> {
  let response: Response;
  try {
    response = await fetch(`${getApiBaseUrl()}/api/v1/writing/progress`, { credentials: "include" });
  } catch {
    return { ok: false, failure: { kind: "network" } };
  }

  if (response.status === 401) return { ok: false, failure: { kind: "not_authenticated" } };
  if (!response.ok) return { ok: false, failure: { kind: "unexpected", status: response.status } };

  const data = (await response.json()) as WritingProgress & {
    recentSubmissions: { attemptId: string; lessonId: string; submittedAt: string | null; score: number | null; maxScore: number | null }[];
  };

  return {
    ok: true,
    progress: {
      totalSubmitted: data.totalSubmitted,
      task1Completed: data.task1Completed,
      task2Completed: data.task2Completed,
      averageWordCount: data.averageWordCount,
      averageTimeSpentSeconds: data.averageTimeSpentSeconds,
      recentSubmissions: data.recentSubmissions.map((row) => ({
        attemptId: row.attemptId,
        lessonId: row.lessonId,
        submittedAt: row.submittedAt,
      })),
    },
  };
}
