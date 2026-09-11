import type {
  WritingPrompt,
  WritingTask,
} from "../../types/writing.types";

import { t2OpinionChooseWhereToWork } from "./prompts/t2-opinion-choose-where-to-work";
import { t2DiscussionPurposeOfUniversity } from "./prompts/t2-discussion-purpose-of-university";
import { t2ProblemSolutionUrbanTraffic } from "./prompts/t2-problem-solution-urban-traffic";
import { t2AdvantageDisadvantageLanguageApps } from "./prompts/t2-advantage-disadvantage-language-apps";
import { t2AdvantageDisadvantageGapYear } from "./prompts/t2-advantage-disadvantage-gap-year";
import { t2TwoPartLivingAlone } from "./prompts/t2-two-part-living-alone";

import { t1LineGraphInternetAccessByAge } from "./prompts/t1-line-graph-internet-access-by-age";
import { t1BarChartLeisureHoursByAge } from "./prompts/t1-bar-chart-leisure-hours-by-age";
import { t1TableInternationalStudents } from "./prompts/t1-table-international-students";

// The registry, mirroring data/reading/reading-lessons.ts: one array, one
// place to add a prompt. WRT-03 and WRT-04 read from here and nowhere else.
//
// Ordering is deliberate — Task 2 first (two-thirds of the Writing band, and
// the centre of the module per WRT-01 §3.1), then Task 1. Within Task 2, one
// prompt per category in the order WRT-01 §5.1 lists them, with both
// ADVANTAGE_DISADVANTAGE wordings adjacent so the difference is visible.
export const writingPrompts: readonly WritingPrompt[] = [
  t2OpinionChooseWhereToWork,
  t2DiscussionPurposeOfUniversity,
  t2ProblemSolutionUrbanTraffic,
  t2AdvantageDisadvantageLanguageApps,
  t2AdvantageDisadvantageGapYear,
  t2TwoPartLivingAlone,

  t1LineGraphInternetAccessByAge,
  t1BarChartLeisureHoursByAge,
  t1TableInternationalStudents,
] as const;

export function getAllWritingPrompts(): readonly WritingPrompt[] {
  return writingPrompts;
}

export function getPublishedWritingPrompts(): readonly WritingPrompt[] {
  return writingPrompts.filter((prompt) => prompt.status === "PUBLISHED");
}

export function getWritingPromptsByTask(task: WritingTask): readonly WritingPrompt[] {
  return writingPrompts.filter((prompt) => prompt.task === task);
}

// `id` is a content reference (PLAT-02 §3.2). Lookups by it are fine inside
// the app; it must never become a database key.
export function getWritingPromptById(id: string): WritingPrompt | null {
  return writingPrompts.find((prompt) => prompt.id === id) ?? null;
}
