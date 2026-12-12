import { api, timeZone, type ApiResult } from "./api";
import type { BandProgress, Goal, GoalInput, LearnerSummary, PlacementResult, PlacementSubmission, PlacementTest, StudyPlan } from "./learnerRules";

/**
 * MOB-19 — the learner's goal, the entry test, the weekly plan and band progress on the app: the same
 * /api/v1/learner/* and /api/v1/placement/* endpoints as the website. The server decides every score and
 * every plan item; nothing here changes them.
 */

/**
 * GET with the device's time zone as `?tz=`. A zone the server's runtime does not know answers 400; asking once
 * more in UTC gives the learner their data (day boundaries are off by a few hours at worst) instead of an error.
 */
export async function getWithTimeZone<T>(path: string): Promise<ApiResult<T>> {
  const zone = timeZone();
  const first = await api<T>(`${path}?tz=${encodeURIComponent(zone)}`);
  if (first.ok || zone === "UTC" || first.failure.kind !== "http" || first.failure.status !== 400) return first;
  return api<T>(`${path}?tz=UTC`);
}

export const getLearnerSummary = (): Promise<ApiResult<LearnerSummary>> => api<LearnerSummary>("/learner/summary");

export const saveGoal = (input: GoalInput): Promise<ApiResult<Goal>> => api<Goal>("/learner/goal", { method: "PUT", body: input });

export const getPlacementTest = (): Promise<ApiResult<PlacementTest>> => api<PlacementTest>("/placement/test");

export const submitPlacement = (input: PlacementSubmission): Promise<ApiResult<PlacementResult>> => api<PlacementResult>("/placement/submit", { body: input, timeoutMs: 60_000 });

/** The learner's own results, newest first (the latest two are compared). */
export const listPlacementResults = (limit = 2): Promise<ApiResult<{ items: PlacementResult[]; nextCursor: string | null }>> =>
  api<{ items: PlacementResult[]; nextCursor: string | null }>(`/placement/results?limit=${limit}`);

export const getStudyPlan = (): Promise<ApiResult<StudyPlan>> => getWithTimeZone<StudyPlan>("/learner/plan");

export const getBandProgress = (): Promise<ApiResult<BandProgress>> => getWithTimeZone<BandProgress>("/learner/band-progress");
