import type { PracticeAssistUsage } from "../../storage/reading-exam/attemptDraftStorage";
import type { ReadingScopeConfig } from "../../types/reading.types";
import type {
  PassageMapItemV2,
  SentenceBreakdownV2,
} from "../../types/readingStudy.types";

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
export const SENTENCE_HELP_COST = 2;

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

// Namespaced so this can't collide with paragraph-gist or future vocab
// hint IDs. Sentence breakdown `id`s are already stable and globally
// unique (hand-authored, lesson-prefixed) — no compound identifier needed.
export function getSentenceHelpHintId(breakdownId: string): string {
  return `sentence-help:${breakdownId}`;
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

export type SentenceHelpParagraphReadiness = {
  paragraphId: string;
  isReady: boolean;
  reason?: string;
};

export type SentenceHelpReadiness = {
  isReady: boolean;
  reason?: string;
  paragraphs: SentenceHelpParagraphReadiness[];
  // Sentence Help: the visible "Sentence N" label's single source of
  // truth, keyed by raw breakdown id (not the namespaced hint id). Built
  // once here, from the complete per-paragraph breakdown set, before any
  // Practice-scope or spoiler-risk filtering exists — so a hint that's
  // later suppressed (fails-closed risky-with-no-practiceHelp) can never
  // renumber its still-visible neighbors. Only populated for paragraphs
  // that fully pass Checks 1-6; a paragraph that fails contributes no
  // entries, which is harmless since Sentence Help never renders unless
  // every paragraph is ready.
  sentenceOrdinalsById: Map<string, number>;
};

// Practice Assist Credits: Sentence Help is a coverage-complete-or-nothing
// feature per lesson (a partially-covered lesson would leak which
// sentences matter via the mere presence/absence of a hint). This checks
// every paragraph in the lesson's passageMaps against its declared
// totalSentenceCount ground truth, run unconditionally for every lesson —
// no lesson-ID branching. A lesson with zero paragraphs, or where no
// paragraph declares totalSentenceCount (Kakapo, the full-test demo),
// naturally comes out not-ready with no special case needed.
//
// This is a coverage-completeness gate, separate from and complementary
// to the per-sentence match-safety check already in PassagePanel's
// getRangesForParagraph (ambiguous/no-match sentences are still
// individually suppressed regardless of this result).
export function getSentenceHelpReadiness({
  passageMaps,
  sentenceBreakdowns,
  paragraphs,
}: {
  passageMaps: Pick<PassageMapItemV2, "paragraphId" | "totalSentenceCount">[];
  sentenceBreakdowns: Pick<SentenceBreakdownV2, "id" | "paragraphId" | "original">[];
  paragraphs: { id: string; text: string }[];
}): SentenceHelpReadiness {
  const paragraphTextById = new Map(
    paragraphs.map((paragraph) => [paragraph.id, paragraph.text]),
  );

  // Check 3: every breakdown id unique lesson-wide, checked once up front.
  const idCounts = new Map<string, number>();

  for (const breakdown of sentenceBreakdowns) {
    idCounts.set(breakdown.id, (idCounts.get(breakdown.id) ?? 0) + 1);
  }

  const hasDuplicateIds = [...idCounts.values()].some((count) => count > 1);

  // Populated per-paragraph, below, once that paragraph's breakdowns are
  // confirmed uniquely matched — see the type's doc comment for why this
  // must be computed here (from the complete set) rather than downstream
  // from whatever subset of hints ends up renderable in Practice.
  const sentenceOrdinalsById = new Map<string, number>();

  const paragraphResults: SentenceHelpParagraphReadiness[] = passageMaps.map(
    (passageMap): SentenceHelpParagraphReadiness => {
      const { paragraphId, totalSentenceCount } = passageMap;

      if (hasDuplicateIds) {
        return {
          paragraphId,
          isReady: false,
          reason: "Sentence breakdown ids are not unique lesson-wide.",
        };
      }

      // Check 1
      if (
        typeof totalSentenceCount !== "number" ||
        !Number.isInteger(totalSentenceCount) ||
        totalSentenceCount <= 0
      ) {
        return {
          paragraphId,
          isReady: false,
          reason: "totalSentenceCount is not declared for this paragraph.",
        };
      }

      const breakdownsForParagraph = sentenceBreakdowns.filter(
        (breakdown) => breakdown.paragraphId === paragraphId,
      );

      // Check 2
      if (breakdownsForParagraph.length !== totalSentenceCount) {
        return {
          paragraphId,
          isReady: false,
          reason: `Expected ${totalSentenceCount} breakdowns, found ${breakdownsForParagraph.length}.`,
        };
      }

      const paragraphText = paragraphTextById.get(paragraphId);

      if (!paragraphText) {
        return {
          paragraphId,
          isReady: false,
          reason: "No paragraph text found for this paragraphId.",
        };
      }

      const lowerParagraphText = paragraphText.toLowerCase();
      const matchedRanges: { breakdownId: string; start: number; end: number }[] = [];

      // Check 4: every breakdown's original matches exactly once.
      for (const breakdown of breakdownsForParagraph) {
        const target = breakdown.original.trim().toLowerCase();

        if (!target) {
          return {
            paragraphId,
            isReady: false,
            reason: `Breakdown "${breakdown.id}" has empty original text.`,
          };
        }

        const firstIndex = lowerParagraphText.indexOf(target);

        if (firstIndex === -1) {
          return {
            paragraphId,
            isReady: false,
            reason: `Breakdown "${breakdown.id}"'s original text was not found in paragraph "${paragraphId}".`,
          };
        }

        const secondIndex = lowerParagraphText.indexOf(target, firstIndex + 1);

        if (secondIndex !== -1) {
          return {
            paragraphId,
            isReady: false,
            reason: `Breakdown "${breakdown.id}"'s original text matches paragraph "${paragraphId}" more than once (ambiguous).`,
          };
        }

        matchedRanges.push({
          breakdownId: breakdown.id,
          start: firstIndex,
          end: firstIndex + target.length,
        });
      }

      // Check 5: no two breakdowns share a start offset or overlapping range.
      const sortedRanges = [...matchedRanges].sort((a, b) => a.start - b.start);

      for (let index = 1; index < sortedRanges.length; index += 1) {
        const previous = sortedRanges[index - 1];
        const current = sortedRanges[index];

        if (
          current.start === previous.start ||
          (current.start < previous.end && current.end > previous.start)
        ) {
          return {
            paragraphId,
            isReady: false,
            reason: `Two breakdowns in paragraph "${paragraphId}" resolve to overlapping ranges.`,
          };
        }
      }

      // Check 6
      if (matchedRanges.length !== totalSentenceCount) {
        return {
          paragraphId,
          isReady: false,
          reason: `Expected ${totalSentenceCount} safely matched ranges, found ${matchedRanges.length}.`,
        };
      }

      // This paragraph fully passed — every breakdown in it has a
      // confirmed, unique, non-overlapping match. Record its 1-indexed
      // sentence order now, from the complete paragraph, before any
      // Practice-scope or spoiler-risk filtering can ever see it.
      sortedRanges.forEach((range, index) => {
        sentenceOrdinalsById.set(range.breakdownId, index + 1);
      });

      return { paragraphId, isReady: true };
    },
  );

  const isReady =
    paragraphResults.length > 0 &&
    paragraphResults.every((result) => result.isReady);

  const firstFailure = paragraphResults.find((result) => !result.isReady);

  return {
    isReady,
    reason: isReady
      ? undefined
      : (firstFailure?.reason ?? "No paragraphs declare totalSentenceCount."),
    paragraphs: paragraphResults,
    sentenceOrdinalsById,
  };
}
