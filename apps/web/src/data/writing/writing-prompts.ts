import type { WritingPrompt, WritingTask } from "../../types/writing.types";
import {
  getWritingTask,
  listWritingTasks,
  type WritingTaskSummary,
} from "../../lib/api/writingContentClient";

// WRT-07 — Writing's question bank now lives in Postgres (mirrors
// Listening's LST-01 move), fetched through writingContentClient.ts.
// `getAllWritingPrompts`/`getWritingPromptsByTask` return the lighter
// summary shape (a list page rendering N cards should not fetch N full
// prompts' worth of guidance/chart data); `getWritingPromptById` returns the
// full `WritingPrompt` apps/web already had, for the workspace/review pages.

export async function getAllWritingPrompts(): Promise<WritingTaskSummary[]> {
  const result = await listWritingTasks();
  return result.ok ? result.items : [];
}

// The API's /tasks list endpoint only returns PUBLISHED tasks already (see
// writing.service.ts) — kept as its own name because call sites already say
// what they mean.
export const getPublishedWritingPrompts = getAllWritingPrompts;

export async function getWritingPromptsByTask(task: WritingTask): Promise<WritingTaskSummary[]> {
  const result = await listWritingTasks({ task });
  return result.ok ? result.items : [];
}

// `id` is a content reference (PLAT-02 §3.2) — the task's slug.
export async function getWritingPromptById(id: string, options: { cookie?: string; draftStartedAt?: string } = {}): Promise<WritingPrompt | null> {
  const result = await getWritingTask(id, options);
  return result.ok ? result.prompt : null;
}
