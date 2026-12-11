import { getApiBaseUrl } from "./apiConfig";
import { fetchWithTimeZone } from "./timeZoneRetry";

/**
 * Browser client for band progress (PLAN-03): GET /api/v1/learner/band-progress.
 * The server recomputes every band from the entry-test sittings and full-length tests;
 * nothing here changes it. All bands are estimates.
 */

export type BandSnapshot = { date: string; overallBand: number; readingBand: number; listeningBand: number };

export type BandPoint =
  | { date: string; source: "PLACEMENT"; overallBand: number; readingBand: number; listeningBand: number }
  | { date: string; source: "FULL_TEST"; skill: "READING" | "LISTENING"; band: number; correct: number; total: number; title: string };

export type BandEta = {
  gap: number;
  hoursNeeded: number;
  weeksAtCurrentHours: number;
  beyondHorizon: boolean;
  /** YYYY-MM-DD; null when beyondHorizon. */
  estimatedReachDate: string | null;
  weeksLeft: number | null;
  examPassed: boolean;
  onTrack: boolean | null;
  suggestedWeeklyHours: number | null;
  exceedsMaxHours: boolean | null;
  /** The weekly-hours cap the API uses; absent in older responses. */
  maxWeeklyHours?: number;
};

export type BandTrend = { sittings: number; spanWeeks: number; direction: "UP" | "FLAT" | "DOWN"; bandsPerMonth: number; weeksToTarget: number | null };

export type BandProgress = {
  status: "NO_GOAL" | "NO_BASELINE" | "REACHED" | "ESTIMATE";
  timeZone: string;
  goal: { targetBand: number; examDate: string | null; weeklyHours: number } | null;
  baseline: BandSnapshot | null;
  current: BandSnapshot | null;
  points: BandPoint[];
  eta: BandEta | null;
  trend: BandTrend | null;
  retake: { availableNow: boolean; nextAvailableAt: string | null; cooldownDays: number };
};

export type BandProgressResult = { ok: true; data: BandProgress } | { ok: false; status: number | null };

export async function getBandProgress(timeZone: string): Promise<BandProgressResult> {
  let response: Response;
  try {
    response = await fetchWithTimeZone((tz) => `${getApiBaseUrl()}/api/v1/learner/band-progress?tz=${encodeURIComponent(tz)}`, timeZone);
  } catch {
    return { ok: false, status: null };
  }
  if (!response.ok) return { ok: false, status: response.status };
  return { ok: true, data: (await response.json()) as BandProgress };
}
