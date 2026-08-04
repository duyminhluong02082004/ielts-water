import type { PracticeAssistUsage } from "../../storage/reading-exam/attemptDraftStorage";
import type { ReadingScopeConfig } from "../../types/reading.types";

export type { PracticeAssistUsage };

export const PRACTICE_ASSIST_BUDGET_CONFIG = {
  basePoints: 3,
  perPassagePoints: 2,
  questionsPerPoint: 4,
  minBudget: 3,
  maxBudget: 12,
} as const;

// Below this many points remaining, the Pause & Study link gets a
// slightly stronger visual treatment (never hidden before or after).
export const PRACTICE_ASSIST_LOW_POINTS_THRESHOLD = 1;

export const PARAGRAPH_GIST_COST = 1;

export function computeAssistBudget({
  scopeConfig,
  questionCount,
}: {
  scopeConfig: Pick<ReadingScopeConfig, "passageNumbers">;
  questionCount: number;
}): number {
  const passageCount = Math.max(1, scopeConfig.passageNumbers.length || 1);
  const perQuestionPoints = Math.round(
    questionCount / PRACTICE_ASSIST_BUDGET_CONFIG.questionsPerPoint,
  );

  const rawBudget =
    PRACTICE_ASSIST_BUDGET_CONFIG.basePoints +
    PRACTICE_ASSIST_BUDGET_CONFIG.perPassagePoints * passageCount +
    perQuestionPoints;

  return Math.min(
    PRACTICE_ASSIST_BUDGET_CONFIG.maxBudget,
    Math.max(PRACTICE_ASSIST_BUDGET_CONFIG.minBudget, rawBudget),
  );
}

export function createInitialAssistUsage(budget: number): PracticeAssistUsage {
  return { budget, pointsSpent: 0, revealedHintIds: [] };
}

// Namespaced so future hint types (sentence/vocab) can't collide with it.
export function getParagraphGistHintId(paragraphId: string): string {
  return `paragraph-gist:${paragraphId}`;
}

export function getPointsRemaining(usage: PracticeAssistUsage): number {
  return Math.max(0, usage.budget - usage.pointsSpent);
}

export function hasRevealedHint(
  usage: PracticeAssistUsage,
  hintId: string,
): boolean {
  return usage.revealedHintIds.includes(hintId);
}

export function canAffordHint(
  usage: PracticeAssistUsage,
  cost: number,
): boolean {
  return getPointsRemaining(usage) >= cost;
}

// Charges `cost` points and marks `hintId` revealed. Reopening an
// already-revealed hint must never charge twice, so this is a no-op
// (returns the same usage) when the hint was already revealed.
export function spendPoints(
  usage: PracticeAssistUsage,
  hintId: string,
  cost: number,
): PracticeAssistUsage {
  if (hasRevealedHint(usage, hintId)) return usage;

  return {
    ...usage,
    pointsSpent: usage.pointsSpent + cost,
    revealedHintIds: [...usage.revealedHintIds, hintId],
  };
}
