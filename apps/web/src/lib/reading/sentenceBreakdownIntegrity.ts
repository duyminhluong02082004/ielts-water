// ---------------------------------------------------------------------------
// Sentence breakdown integrity — the single shared definition of "what real
// sentences exist in a paragraph, and which authored SentenceBreakdown
// records resolve to which of them."
//
// Audit finding this module answers: two independent implementations of
// this question already exist (ReadingStudyPage.tsx's createSentenceChoices,
// case-sensitive exact match; practiceAssistEconomy.ts's
// getSentenceHelpReadiness, case-insensitive substring match). They agree on
// all current lesson data, but nothing enforces that. This module is the one
// canonical version going forward — NOT wired to either consumer yet (that
// is Batch 2), and it does not change Sentence Help's all-or-nothing product
// policy or Study Mode's already-correct graceful-degradation UI (Batch 2/3
// wire behavior in, this batch only builds the shared primitive).
//
// Locked semantics (do not relitigate here — see the audit):
//   - Sentence identity is FULL-SENTENCE TEXT EQUALITY after trim + internal
//     whitespace collapse + case folding. Never substring matching, never
//     fuzzy/Levenshtein matching, never punctuation stripping. A breakdown's
//     `original` represents the authored full sentence, not a fragment.
//   - The sentence splitter is the CURRENT ReadingStudyPage splitter,
//     unchanged: split after `.`/`!`/`?` followed by whitespace. Known-naive
//     around abbreviations ("Dr. Smith", "e.g.") — no current lesson
//     contains such a case, and fixing that is explicitly out of scope here
//     (see the audit's Decision 2).
//   - Coverage means unique REAL sentences resolved to at least one
//     unambiguous breakdown target — never raw breakdown-record count. A
//     sentence hit by two breakdowns is covered once (and separately
//     reported as a duplicate target); a breakdown whose normalized text
//     matches more than one sentence is ambiguous and contributes to
//     coverage NOT AT ALL until a human resolves the ambiguity.
//   - Missing coverage, an unmatched/orphan breakdown, a duplicate target,
//     an ambiguous target, and a declared-count mismatch are five distinct,
//     separately-reported conditions (the audit's Decision 3) — never
//     collapsed into one generic "problem" bucket, and never assumed to mean
//     "the passage was edited" (there is no passage-version history to
//     support that inference; see the audit's Decision 3B).
//
// Deliberately NOT built here (see the audit): a persisted sentence
// inventory, sentence database ids, lesson/passage versioning, or fuzzy
// matching. The real splitter run live against current paragraph text is
// the only "inventory" that exists, by design.
// ---------------------------------------------------------------------------

export function normalizeSentenceAnchor(text: string): string {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}

// Verbatim, unchanged semantics from ReadingStudyPage.tsx's
// splitParagraphSentences — see this module's header for why the naive
// abbreviation limitation is intentionally preserved, not fixed, here.
export function splitParagraphSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

export type SentenceBreakdownTargetResolution =
  | { status: "matched"; sentenceIndex: number; sentenceText: string }
  | { status: "unmatched" }
  | { status: "ambiguous"; sentenceIndexes: number[] };

// Resolves ONE breakdown's `original` against ONE paragraph's real
// sentences. Never silently picks a first/best match when more than one
// sentence shares the same normalized text — that case is reported as
// "ambiguous" so a caller can decide (or ask a human), not guess.
export function resolveSentenceBreakdownTarget(params: {
  paragraphText: string;
  breakdownOriginal: string;
}): SentenceBreakdownTargetResolution {
  const sentences = splitParagraphSentences(params.paragraphText);
  const normalizedTarget = normalizeSentenceAnchor(params.breakdownOriginal);

  const matchingIndexes = sentences.reduce<number[]>((indexes, sentence, index) => {
    if (normalizeSentenceAnchor(sentence) === normalizedTarget) {
      indexes.push(index);
    }

    return indexes;
  }, []);

  if (matchingIndexes.length === 0) {
    return { status: "unmatched" };
  }

  if (matchingIndexes.length > 1) {
    return { status: "ambiguous", sentenceIndexes: matchingIndexes };
  }

  const sentenceIndex = matchingIndexes[0];

  return {
    status: "matched",
    sentenceIndex,
    sentenceText: sentences[sentenceIndex],
  };
}

export type SentenceBreakdownCoverageDiagnostic = {
  paragraphId: string;

  realSentenceCount: number;
  coveredSentenceCount: number;
  coveragePercent: number;

  // A. Missing coverage — real sentences with no resolved breakdown. NOT
  // corruption; see this module's header.
  missingSentences: { sentenceIndex: number; sentenceText: string }[];

  // B. Unmatched / orphan breakdowns — `original` resolves to no current
  // real sentence. Deliberately not labelled "stale": no passage-version
  // history exists to know whether the passage changed or the breakdown was
  // always wrong.
  unmatchedBreakdownIds: string[];

  // C. Duplicate targets — 2+ breakdowns unambiguously resolve to the same
  // real sentence. That sentence still counts once toward coverage.
  duplicateTargets: {
    sentenceIndex: number;
    sentenceText: string;
    breakdownIds: string[];
  }[];

  // D. Ambiguous targets — one breakdown's normalized text matches more
  // than one real sentence in this paragraph. Contributes to coverage NOT
  // AT ALL (see resolveSentenceBreakdownTarget's doc comment).
  ambiguousBreakdowns: { breakdownId: string; sentenceIndexes: number[] }[];

  // E. Declared-count mismatch — only present when the caller supplies
  // authored metadata (e.g. PassageMapItemV2.totalSentenceCount) to check
  // against the real splitter's count. Absent (not false) when no such
  // metadata was supplied, so a caller can distinguish "checked, matches"
  // from "nothing to check against".
  declaredSentenceCount?: number;
  declaredSentenceCountMismatch?: boolean;
};

// Coverage, precisely: the count of unique real sentence indexes that
// resolved to at least one breakdown, unambiguously. Raw breakdown-record
// count is never used as coverage — see this module's header.
export function diagnoseSentenceBreakdownCoverage(params: {
  paragraphId: string;
  paragraphText: string;
  breakdowns: { id: string; original: string }[];
  declaredSentenceCount?: number;
}): SentenceBreakdownCoverageDiagnostic {
  const sentences = splitParagraphSentences(params.paragraphText);

  const breakdownIdsBySentenceIndex = new Map<number, string[]>();
  const unmatchedBreakdownIds: string[] = [];
  const ambiguousBreakdowns: { breakdownId: string; sentenceIndexes: number[] }[] = [];

  for (const breakdown of params.breakdowns) {
    const resolution = resolveSentenceBreakdownTarget({
      paragraphText: params.paragraphText,
      breakdownOriginal: breakdown.original,
    });

    if (resolution.status === "unmatched") {
      unmatchedBreakdownIds.push(breakdown.id);
      continue;
    }

    if (resolution.status === "ambiguous") {
      ambiguousBreakdowns.push({
        breakdownId: breakdown.id,
        sentenceIndexes: resolution.sentenceIndexes,
      });
      continue;
    }

    const existingIds = breakdownIdsBySentenceIndex.get(resolution.sentenceIndex) ?? [];
    existingIds.push(breakdown.id);
    breakdownIdsBySentenceIndex.set(resolution.sentenceIndex, existingIds);
  }

  const duplicateTargets = [...breakdownIdsBySentenceIndex.entries()]
    .filter(([, breakdownIds]) => breakdownIds.length > 1)
    .map(([sentenceIndex, breakdownIds]) => ({
      sentenceIndex,
      sentenceText: sentences[sentenceIndex],
      breakdownIds,
    }));

  const coveredSentenceIndexes = new Set(breakdownIdsBySentenceIndex.keys());

  const missingSentences = sentences
    .map((sentenceText, sentenceIndex) => ({ sentenceIndex, sentenceText }))
    .filter(({ sentenceIndex }) => !coveredSentenceIndexes.has(sentenceIndex));

  const realSentenceCount = sentences.length;
  const coveredSentenceCount = coveredSentenceIndexes.size;
  const coveragePercent =
    realSentenceCount === 0
      ? 0
      : Math.round((coveredSentenceCount / realSentenceCount) * 100);

  const hasDeclaredSentenceCount = typeof params.declaredSentenceCount === "number";

  return {
    paragraphId: params.paragraphId,
    realSentenceCount,
    coveredSentenceCount,
    coveragePercent,
    missingSentences,
    unmatchedBreakdownIds,
    duplicateTargets,
    ambiguousBreakdowns,
    ...(hasDeclaredSentenceCount
      ? {
          declaredSentenceCount: params.declaredSentenceCount,
          declaredSentenceCountMismatch:
            params.declaredSentenceCount !== realSentenceCount,
        }
      : {}),
  };
}

export type SentenceBreakdownLessonCoverageDiagnostic = {
  lessonId: string;
  paragraphs: SentenceBreakdownCoverageDiagnostic[];

  realSentenceCount: number;
  coveredSentenceCount: number;
  coveragePercent: number;
};

// Lesson-level rollup — sums the per-paragraph diagnostics above rather
// than recomputing anything. Deliberately returns one aggregate number pair
// (covered/total) plus the full per-paragraph detail array, not one entry
// per missing sentence — so a future Teacher Readiness consumer can present
// "11/27 ready · 16 remaining" as ONE item instead of 16 separate warnings
// (see the audit's Decision 4). Not wired to Teacher Readiness in this
// batch.
export function diagnoseLessonSentenceBreakdownCoverage(params: {
  lessonId: string;
  paragraphs: {
    id: string;
    text: string;
    declaredSentenceCount?: number;
  }[];
  breakdowns: { id: string; paragraphId: string; original: string }[];
}): SentenceBreakdownLessonCoverageDiagnostic {
  const paragraphDiagnostics = params.paragraphs.map((paragraph) =>
    diagnoseSentenceBreakdownCoverage({
      paragraphId: paragraph.id,
      paragraphText: paragraph.text,
      breakdowns: params.breakdowns.filter(
        (breakdown) => breakdown.paragraphId === paragraph.id,
      ),
      declaredSentenceCount: paragraph.declaredSentenceCount,
    }),
  );

  const realSentenceCount = paragraphDiagnostics.reduce(
    (sum, diagnostic) => sum + diagnostic.realSentenceCount,
    0,
  );

  const coveredSentenceCount = paragraphDiagnostics.reduce(
    (sum, diagnostic) => sum + diagnostic.coveredSentenceCount,
    0,
  );

  const coveragePercent =
    realSentenceCount === 0
      ? 0
      : Math.round((coveredSentenceCount / realSentenceCount) * 100);

  return {
    lessonId: params.lessonId,
    paragraphs: paragraphDiagnostics,
    realSentenceCount,
    coveredSentenceCount,
    coveragePercent,
  };
}
