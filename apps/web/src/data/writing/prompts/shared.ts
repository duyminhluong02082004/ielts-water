import type { WritingPromptBody, WritingTask } from "../../../types/writing.types";
import { formatProvenance, type ContentProvenance } from "../../contentProvenance";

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
//
// CNT-01 asks that provenance be stated per content item. WRT-02 stated it as
// a sentence; CNT-01 makes it a checkable claim, and the sentence is now
// derived from the claim so the two cannot drift apart. ORIGINAL is the
// strongest thing this project can assert about its own content, and the
// validator refuses it alongside any external source reference — which is
// exactly how an adapted text quietly acquires an "original" label.
export const ORIGINAL_PROVENANCE: ContentProvenance = {
  origin: "ORIGINAL",
  author: "IELTS Water project (WRT-02)",
  note: "Prompt text, chart data and Vietnamese guidance all written for this repository.",
};

export const ORIGINAL_SOURCE = formatProvenance(ORIGINAL_PROVENANCE);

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
