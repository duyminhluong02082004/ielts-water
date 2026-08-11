import type {
  PassageMapItemV2,
  SentenceBreakdownV2,
} from "../../types/readingStudy.types";
import {
  diagnoseSentenceBreakdownCoverage,
  resolveSentenceBreakdownTarget,
} from "./sentenceBreakdownIntegrity";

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
// Sentence identity, real-sentence splitting, coverage, and orphan/
// duplicate/ambiguous detection all come from the shared canonical module
// (sentenceBreakdownIntegrity.ts) — the same primitive ReadingStudyPage's
// sentence chooser uses, so the two consumers can never disagree about
// what a "real sentence" or a "valid match" is. "Complete" now means every
// REAL sentence (from the shared splitter) resolves to exactly one
// unambiguous breakdown, not merely "breakdown count equals
// totalSentenceCount" — a paragraph with 3 real sentences, a (wrong)
// declared totalSentenceCount of 2, and 2 otherwise-valid breakdowns is
// correctly rejected now (declared-vs-real mismatch), where an
// old count-only check would have missed it.
//
// No separate character-range/overlap check exists here. Under a naive
// substring-search matching approach, two breakdowns COULD resolve to
// overlapping raw text ranges (e.g. one breakdown's original being a
// fragment spanning a sentence boundary), so an explicit overlap check
// would be needed. Under the shared resolver's full-sentence-equality
// matching, that's structurally impossible: a match can only occur
// against one of the real, disjoint sentences splitParagraphSentences
// produces, so two DIFFERENT sentence indexes can never have overlapping
// character ranges, and two breakdowns landing on the SAME sentence index
// is already caught as a duplicate target below. A fragment-only
// breakdown (e.g. "disturb sleep" for the sentence "Noise can disturb
// sleep.") that a substring check could silently accept as a unique match
// is correctly rejected here as unmatched, since it isn't a whole real
// sentence. Rendering-time character-offset lookup (for where to actually
// draw a hint marker in the passage) is a separate, still-necessary
// presentation concern that lives in PassagePanel.tsx, entirely
// independent of this module.
//
// This module owns ONLY the pure Sentence Help availability policy — no
// React, no browser APIs, no Practice Assist economy (costs, budgets,
// credit spending), no attempt-draft persistence. Those remain in
// lib/reading-exam/practiceAssistEconomy.ts, which imports this module's
// exports rather than reimplementing them.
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

  // Every breakdown id unique lesson-wide, checked once up front — an id
  // uniqueness concern, not a sentence-matching one, so it stays here.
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

      const paragraphText = paragraphTextById.get(paragraphId);

      if (!paragraphText) {
        return {
          paragraphId,
          isReady: false,
          reason: "No paragraph text found for this paragraphId.",
        };
      }

      const breakdownsForParagraph = sentenceBreakdowns.filter(
        (breakdown) => breakdown.paragraphId === paragraphId,
      );

      const coverage = diagnoseSentenceBreakdownCoverage({
        paragraphId,
        paragraphText,
        breakdowns: breakdownsForParagraph,
        declaredSentenceCount: totalSentenceCount,
      });

      if (coverage.declaredSentenceCountMismatch) {
        return {
          paragraphId,
          isReady: false,
          reason: `Declared totalSentenceCount (${totalSentenceCount}) does not match the real sentence count (${coverage.realSentenceCount}) for paragraph "${paragraphId}".`,
        };
      }

      if (coverage.unmatchedBreakdownIds.length > 0) {
        return {
          paragraphId,
          isReady: false,
          reason: `Breakdown(s) ${coverage.unmatchedBreakdownIds.join(", ")} did not match any real sentence in paragraph "${paragraphId}".`,
        };
      }

      if (coverage.ambiguousBreakdowns.length > 0) {
        return {
          paragraphId,
          isReady: false,
          reason: `Breakdown(s) ${coverage.ambiguousBreakdowns
            .map((item) => item.breakdownId)
            .join(", ")} match more than one real sentence in paragraph "${paragraphId}" (ambiguous).`,
        };
      }

      if (coverage.duplicateTargets.length > 0) {
        return {
          paragraphId,
          isReady: false,
          reason: `More than one breakdown resolves to the same sentence in paragraph "${paragraphId}".`,
        };
      }

      if (coverage.coveredSentenceCount !== coverage.realSentenceCount) {
        return {
          paragraphId,
          isReady: false,
          reason: `Expected ${coverage.realSentenceCount} sentence(s) covered, found ${coverage.coveredSentenceCount}.`,
        };
      }

      // This paragraph fully passed — every real sentence resolves to
      // exactly one unambiguous breakdown. Record its 1-indexed sentence
      // order now, from the complete paragraph, before any Practice-scope
      // or spoiler-risk filtering can ever see it. The shared resolver's
      // sentenceIndex is already reading-order position, so no separate
      // offset-sort is needed here (unlike an old substring-based
      // version, which had to sort matched character ranges by start).
      for (const breakdown of breakdownsForParagraph) {
        const resolution = resolveSentenceBreakdownTarget({
          paragraphText,
          breakdownOriginal: breakdown.original,
        });

        if (resolution.status === "matched") {
          sentenceOrdinalsById.set(breakdown.id, resolution.sentenceIndex + 1);
        }
      }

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
