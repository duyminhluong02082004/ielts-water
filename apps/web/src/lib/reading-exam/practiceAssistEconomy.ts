import type { PracticeAssistUsage } from "../../storage/reading-exam/attemptDraftStorage";
import type { ReadingScopeConfig } from "../../types/reading.types";
import type {
  LexiconEntry,
  LexiconOccurrence,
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

// ---------------------------------------------------------------------------
// Practice Assist Credits: Teacher Lexicon hints.
//
// Teacher Lexicon in Practice is deliberate, learner-requested assistance,
// not an exam-integrity boundary: a hint may reveal, contain, or strongly
// paraphrase an answer, because the learner explicitly chose to unlock it
// and spent a credit doing so. Eligibility is therefore purely a DATA /
// LOCATION integrity question, never an answer-protection one —
//
//   raw entry -> required minimal payload exists -> declared paragraph
//     exists -> occurrence.quote ?? entry.text resolves to exactly one
//     case-insensitive match in that paragraph -> static candidate.
//
// No question, correctAnswer, evidenceText, or option data is read
// anywhere in this file, deliberately — an earlier answer-overlap /
// Matching-Headings/Multiple-Choice-option veto system was built and then
// removed once the product decided Practice hints are allowed to reveal
// answers (that is what spending a credit on "Show hint locations ->
// Unlock" means). Paragraph Gist and Sentence Help are unaffected by any
// of this — their own, separate safety logic is untouched.
// ---------------------------------------------------------------------------

export const TEACHER_LEXICON_HINT_COST = 1;

// Namespaced so this can't collide with paragraph-gist or sentence-help
// hint ids. Deliberately "teacher-lexicon:", not a bare "lexicon:" — Study
// Mode's Sources-vs-Destination architecture names Teacher Lexicon as one
// of several sources, and a future Practice hint sourced from Manual
// Selections or Looked-up Words would need its own, different namespace.
export function getTeacherLexiconHintId(entryId: string): string {
  return `teacher-lexicon:${entryId}`;
}

// Required Practice payload: text + simpleMeaningEn + meaningVi. All three
// are already required, non-optional LexiconEntry fields — this only
// guards the empty-string edge case, not a new authoring gate. Every
// Study-only field (collocations, synonyms, exampleBank, usageNote,
// source, priority/tier, etc.) is irrelevant here: Practice never renders
// them.
function hasRequiredTeacherLexiconPayload(
  entry: Pick<LexiconEntry, "text" | "simpleMeaningEn" | "meaningVi">,
): boolean {
  return Boolean(
    entry.text?.trim() &&
      entry.simpleMeaningEn?.trim() &&
      entry.meaningVi?.trim(),
  );
}

export type TeacherLexiconLocationResult =
  | { isLocated: true; anchorText: string; start: number; end: number }
  | { isLocated: false; reason: string };

// Exact-location validation for one occurrence. `occurrence.quote ??
// entryText` is the surface actually searched for in the paragraph —
// entry.text (the canonical, learner-facing term) is never itself modified
// for matching purposes; see LexiconOccurrence.quote's doc comment. Returns
// the matched [start, end) character range so callers (the future
// PassagePanel point-marker wiring) don't have to repeat the same search.
function resolveTeacherLexiconOccurrenceLocation({
  entryText,
  occurrence,
  paragraphText,
}: {
  entryText: string;
  occurrence: Pick<LexiconOccurrence, "paragraphId" | "quote">;
  paragraphText: string;
}): TeacherLexiconLocationResult {
  const anchor = (occurrence.quote ?? entryText).trim();

  if (!anchor) {
    return { isLocated: false, reason: "Anchor text is empty." };
  }

  const lowerParagraph = paragraphText.toLowerCase();
  const lowerAnchor = anchor.toLowerCase();
  const firstIndex = lowerParagraph.indexOf(lowerAnchor);

  if (firstIndex === -1) {
    return {
      isLocated: false,
      reason: `Anchor "${anchor}" was not found in paragraph "${occurrence.paragraphId}".`,
    };
  }

  const secondIndex = lowerParagraph.indexOf(lowerAnchor, firstIndex + 1);

  if (secondIndex !== -1) {
    return {
      isLocated: false,
      reason: `Anchor "${anchor}" matches paragraph "${occurrence.paragraphId}" more than once (ambiguous).`,
    };
  }

  return {
    isLocated: true,
    anchorText: anchor,
    start: firstIndex,
    end: firstIndex + anchor.length,
  };
}

export type TeacherLexiconSpan = { start: number; end: number };

// A single whitespace-delimited token from an anchor/entry-text string, with
// its "core" (leading/trailing punctuation stripped, lowercased) used for
// matching, and that core's [start, end) offset — so a trailing character
// like the disambiguating comma in occurrence.quote "habituation," never
// ends up inside a rendered span.
type CoreToken = { start: number; end: number; core: string };

function tokenizeWithCore(text: string): CoreToken[] {
  const tokens: CoreToken[] = [];

  for (const match of text.matchAll(/\S+/g)) {
    const raw = match[0];
    const rawStart = match.index ?? 0;
    const leading = raw.match(/^[^a-zA-Z0-9]+/)?.[0].length ?? 0;
    const trailing = raw.match(/[^a-zA-Z0-9]+$/)?.[0].length ?? 0;
    const coreStart = rawStart + leading;
    const coreEnd = rawStart + raw.length - trailing;

    if (coreEnd <= coreStart) continue;

    tokens.push({
      start: coreStart,
      end: coreEnd,
      core: text.slice(coreStart, coreEnd).toLowerCase(),
    });
  }

  return tokens;
}

// Practice Assist Credits: occurrence.quote is a LOCATION/disambiguation
// surface, not automatically the exact lexical span that should be
// visually presented as the canonical Teacher Lexicon term — e.g.
// urban-lex-reconnect-with-nature's quote "reconnect residents with nature"
// exists purely to pick the right occurrence; the word "residents" in the
// middle belongs to a wholly different lexicon entry and must never be
// painted as though it were part of "reconnect with nature".
//
// This derives the render span(s) generically: tokenize the located anchor
// and entry.text into words, keep only the anchor's tokens that are also a
// token of entry.text (case-insensitive, punctuation-trimmed), and merge
// consecutive kept tokens into contiguous spans. A canonical term whose
// words are non-contiguous within the anchor (or even out of order, e.g.
// "adaptation is only partial" for "partial adaptation") naturally comes
// out as multiple disjoint spans belonging to the same one hint — not a
// token-alignment/NLP framework, just set membership over whitespace
// tokens. When entry.text and the anchor are identical (the common,
// quote-less case), every anchor token is trivially a member and this
// collapses to the original single full-anchor span, unchanged.
function deriveTeacherLexiconRenderSpans({
  entryText,
  anchorText,
  anchorStart,
}: {
  entryText: string;
  anchorText: string;
  anchorStart: number;
}): TeacherLexiconSpan[] {
  const entryTokenCores = new Set(
    tokenizeWithCore(entryText).map((token) => token.core),
  );
  const anchorTokens = tokenizeWithCore(anchorText);

  const spans: TeacherLexiconSpan[] = [];
  let lastMemberIndex = -2;

  anchorTokens.forEach((token, index) => {
    if (!entryTokenCores.has(token.core)) return;

    const absoluteStart = anchorStart + token.start;
    const absoluteEnd = anchorStart + token.end;

    if (index === lastMemberIndex + 1 && spans.length > 0) {
      spans[spans.length - 1] = {
        start: spans[spans.length - 1].start,
        end: absoluteEnd,
      };
    } else {
      spans.push({ start: absoluteStart, end: absoluteEnd });
    }

    lastMemberIndex = index;
  });

  // Defensive fallback only — should not happen for authored data, since
  // occurrence.quote is meant to relate to entry.text. Never silently drop
  // the entry; highlight the full located anchor exactly as before.
  if (spans.length === 0) {
    return [{ start: anchorStart, end: anchorStart + anchorText.length }];
  }

  return spans;
}

export type TeacherLexiconStaticCandidate = {
  entryId: string;
  paragraphId: string;
  passageNumber: number;
  // The resolved passage-location surface (occurrence.quote ?? entry.text)
  // — a LOCATION anchor only. The visual highlight uses `spans` (derived
  // from this anchor's own canonical-term tokens), never this full range
  // directly; never the payload shown to the learner, which is always
  // entry.text, looked up by entryId at render time.
  anchorText: string;
  spans: TeacherLexiconSpan[];
};

export type TeacherLexiconStaticRejection = {
  entryId: string;
  paragraphId?: string;
  reason: string;
};

export type TeacherLexiconStaticEligibilityResult = {
  candidates: TeacherLexiconStaticCandidate[];
  rejections: TeacherLexiconStaticRejection[];
};

// Practice Assist Credits: Teacher Lexicon static candidate pool. Unlike
// Sentence Help, there is no lesson-wide or paragraph-wide all-or-nothing
// coverage gate here: Teacher Lexicon is intentionally a partial, curated
// vocabulary subset, not a claim that every sentence is covered — so one
// entry's absence never implies anything about another's importance the
// way a missing Sentence Help marker would.
export function getTeacherLexiconStaticCandidates({
  lexiconEntries,
  paragraphs,
}: {
  lexiconEntries: LexiconEntry[];
  paragraphs: { id: string; text: string }[];
}): TeacherLexiconStaticEligibilityResult {
  const paragraphTextById = new Map(
    paragraphs.map((paragraph) => [paragraph.id, paragraph.text]),
  );

  const candidates: TeacherLexiconStaticCandidate[] = [];
  const rejections: TeacherLexiconStaticRejection[] = [];

  for (const entry of lexiconEntries) {
    if (!hasRequiredTeacherLexiconPayload(entry)) {
      rejections.push({
        entryId: entry.id,
        reason:
          "Missing required Practice payload (text / simpleMeaningEn / meaningVi).",
      });
      continue;
    }

    for (const occurrence of entry.occurrences) {
      const paragraphText = paragraphTextById.get(occurrence.paragraphId);

      if (!paragraphText) {
        rejections.push({
          entryId: entry.id,
          paragraphId: occurrence.paragraphId,
          reason: `No paragraph text found for "${occurrence.paragraphId}".`,
        });
        continue;
      }

      const location = resolveTeacherLexiconOccurrenceLocation({
        entryText: entry.text,
        occurrence,
        paragraphText,
      });

      if (!location.isLocated) {
        rejections.push({
          entryId: entry.id,
          paragraphId: occurrence.paragraphId,
          reason: location.reason,
        });
        continue;
      }

      candidates.push({
        entryId: entry.id,
        paragraphId: occurrence.paragraphId,
        passageNumber: occurrence.passageNumber,
        anchorText: location.anchorText,
        spans: deriveTeacherLexiconRenderSpans({
          entryText: entry.text,
          anchorText: location.anchorText,
          anchorStart: location.start,
        }),
      });
    }
  }

  return { candidates, rejections };
}

// Render-ready Teacher Lexicon hint model: a TeacherLexiconStaticCandidate
// plus the same reveal/cost economy state ParagraphGistHint/SentenceHelpHint
// already carry, plus the resolved minimal Practice payload (text /
// simpleMeaningEn / meaningVi — nothing else). The payload is resolved
// once, upstream (ReadingExamPage, by looking up entryId against the full
// lexicon entries), rather than PassagePanel receiving raw LexiconEntry
// objects and having to know which fields are Practice-safe to render.
export type TeacherLexiconHint = {
  id: string;
  entryId: string;
  paragraphId: string;
  anchorText: string;
  spans: TeacherLexiconSpan[];
  text: string;
  simpleMeaningEn: string;
  meaningVi: string;
  cost: number;
  isRevealed: boolean;
  isExpanded: boolean;
  canAfford: boolean;
};
