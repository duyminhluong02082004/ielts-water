import { getApiBaseUrl } from "./apiConfig";
import { fetchWithTimeZone } from "./timeZoneRetry";

/**
 * Browser client for the weekly study plan (PLAN-02): GET /api/v1/learner/plan.
 * The server builds the plan from the learner's goal, entry test and recent
 * answers; nothing here changes it.
 */

export type PlanSkill = "READING" | "LISTENING" | "WRITING" | "SPEAKING";
export type PlanPhase = "NO_BASELINE" | "BUILD" | "SPRINT" | "MAINTAIN";
export type PlanItemKind = "PLACEMENT" | "QUESTION_TYPE" | "SKILL" | "FULL_TEST";

export type PlanItem = {
  key: string;
  kind: PlanItemKind;
  skill: PlanSkill | null;
  questionType: string | null;
  source: "INSIGHTS" | "PLACEMENT" | "BALANCE";
  evidence: { correct: number; answered: number; accuracy: number } | null;
  target: number;
  done: number;
  completed: boolean;
  minutes: number;
  href: string;
  lessonTitle: string | null;
  sectionNumber?: number;
};

export type StudyPlan = {
  status: "READY" | "NO_GOAL";
  timeZone: string;
  weekStart: string;
  weekEnd: string;
  goal: { targetBand: number; examDate: string | null; weeklyHours: number } | null;
  baseline: { source: "PLACEMENT"; overallBand: number; readingBand: number; listeningBand: number; takenAt: string } | null;
  gapToGoal: number | null;
  pace: { phase: PlanPhase; weeksLeft: number | null; suggestedWeeklyHours: number | null; enoughTime: boolean | null } | null;
  minutesPlanned: number;
  items: PlanItem[];
  completedItems: number;
  totalItems: number;
};

export type PlanResult = { ok: true; data: StudyPlan } | { ok: false; status: number | null };

export async function getStudyPlan(timeZone: string): Promise<PlanResult> {
  let response: Response;
  try {
    response = await fetchWithTimeZone((tz) => `${getApiBaseUrl()}/api/v1/learner/plan?tz=${encodeURIComponent(tz)}`, timeZone);
  } catch {
    return { ok: false, status: null };
  }
  if (!response.ok) return { ok: false, status: response.status };
  return { ok: true, data: (await response.json()) as StudyPlan };
}
