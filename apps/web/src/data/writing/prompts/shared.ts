import type { WritingPromptBody, WritingTask } from "../../../types/writing.types";

// WRT-01 §4 — the conditions that must be real. Held here so a prompt cannot
// quietly ship a different limit; validateWritingPrompt checks each prompt
// against these.
export const WRITING_TASK_LIMITS: Record<
  WritingTask,
  { minWords: number; recommendedMinutes: number }
> = {
  1: { minWords: 150, recommendedMinutes: 20 },
  2: { minWords: 250, recommendedMinutes: 40 },
};

// The standard IELTS instruction lines, verbatim. Shown beneath the question.
export const TASK_1_INSTRUCTION =
  "Summarise the information by selecting and reporting the main features, and make comparisons where relevant.";

export const TASK_2_INSTRUCTION =
  "Give reasons for your answer and include any relevant examples from your own knowledge or experience.";

// Every prompt in the MVP library is original, written for IELTS Water.
// CNT-01 asks that provenance be stated per content item; this is the
// statement.
export const ORIGINAL_SOURCE = "Original — written for IELTS Water (WRT-02)";

export function task1Body(text: string): WritingPromptBody {
  return {
    text,
    instruction: TASK_1_INSTRUCTION,
    ...WRITING_TASK_LIMITS[1],
  };
}

export function task2Body(text: string): WritingPromptBody {
  return {
    text,
    instruction: TASK_2_INSTRUCTION,
    ...WRITING_TASK_LIMITS[2],
  };
}
