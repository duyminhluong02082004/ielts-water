import type { PracticeAssistUsage } from "../../storage/reading-exam/attemptDraftStorage";
import type { ReadingScopeConfig } from "../../types/reading.types";
import type {
  LexiconEntry,
  LexiconOccurrence,
} from "../../types/readingStudy.types";
import type { QuestionLanguageHelpPool } from "../reading/questionLanguageHelp";

export type { PracticeAssistUsage };

// Sentence Help's pure availability policy (SentenceHelpReadiness /
// getSentenceHelpReadiness) now lives in the neutral
// lib/reading/sentenceHelpReadiness.ts, not here — it has no dependency on
// Practice Assist economy (costs, budgets, credit spending) and is also
// consumed by lib/reading-study/readingLessonReadiness.ts, which must not
// import from reading-exam. See that module for the readiness calculation
// itself; this file keeps only Practice-specific concerns (hint id
// namespacing, credit economy, Teacher Lexicon location resolution).

export const PRACTICE_ASSIST_BUDGET_CONFIG = {
  basePoints: 3,
  perPassagePoints: 2,
  questionsPerPoint: 4,
  minBudget: 3,
  maxBudget: 20,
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

// RD-16 (Show Hint Locations reset): revealedHintIds is one flat array
// shared across every Practice Assist hint family, including Question
// Language Help's own `question-language:` namespace (see
// lib/reading/questionLanguageHelp.ts) — so rebuilding the three paragraph-
// level expanded Sets from revealedHintIds must filter by namespace rather
// than assume every id belongs to Gist/Sentence Help/Teacher Lexicon. Each
// checker mirrors its matching getXHintId builder above so the prefix can
// never drift out of sync between the two.
export function isParagraphGistHintId(hintId: string): boolean {
  return hintId.startsWith("paragraph-gist:");
}

export function isSentenceHelpHintId(hintId: string): boolean {
  return hintId.startsWith("sentence-help:");
}

export function isTeacherLexiconHintId(hintId: string): boolean {
  return hintId.startsWith("teacher-lexicon:");
}

// ---------------------------------------------------------------------------
// Practice Assist Credits: Quick Translate (RD-22B).
//
// Fires only when Teacher Lexicon resolution (above) finds no match for a
// vocabulary-sized selection — see practiceVocabMatch in ReadingExamPage.tsx.
// Unlike Teacher Lexicon (keyed by entryId, a stable authored identity),
// Quick Translate has no authored entry to key by: the SAME spelling can
// mean something different in two different sentences ("bank" -> "ngân
// hàng" vs. "bờ"), so the hint id must identify the exact OCCURRENCE, not
// the text. paragraphId + the selection's own character offsets (already
// computed by RD-21A's SelectionToolbar/getSelectionMeta) is the smallest
// stable location identity available — the same selection resolved twice
// (e.g. after a hard reload) always recomputes the same offsets for the
// same occurrence, while the same spelling selected elsewhere in the
// passage always lands on different offsets and gets a distinct id.
// ---------------------------------------------------------------------------

export const QUICK_TRANSLATE_COST = 1;

export function getQuickTranslateHintId({
  paragraphId,
  startOffset,
  endOffset,
}: {
  paragraphId: string;
  startOffset: number;
  endOffset: number;
}): string {
  return `quick-translate:${paragraphId}:${startOffset}-${endOffset}`;
}

export function isQuickTranslateHintId(hintId: string): boolean {
  return hintId.startsWith("quick-translate:");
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

// Practice Assist Credits (owner product review fix, round 2): Teacher
// Lexicon must win whenever the learner's selection is CONTAINED inside an
// authored span — not only on an exact match (round 1 was too strict: a
// sub-selection like "critically" or "endangered" alone, both inside the
// "critically endangered" entry, must resolve to that entry exactly like
// selecting the whole phrase does), and not on mere overlap (round 0's
// original bug: a selection containing extra words, or one that only
// partially overlaps a span on one edge, must still fall through to Quick
// Translate). The qualifying test is pure containment —
// spanStart <= selectionStart && selectionEnd <= spanEnd — never the `<`/`>`
// overlap comparison a naive "do these ranges intersect" check would use.
//
// Boundary whitespace/punctuation is trimmed from the selection's own edges
// before comparing — the same leading/trailing non-alphanumeric trim
// tokenizeWithCore already applies per-token above, applied once here to the
// whole selection — so an accidental extra space or trailing comma at
// either edge of a drag-selection still qualifies. A multi-span candidate
// (see deriveTeacherLexiconRenderSpans) is compared against the full extent
// from its first span's start to its last span's end.
//
// More than one authored candidate can contain the same selection (e.g. an
// entry for "critically endangered" and a separate entry for "endangered"
// alone) — an exact span match wins outright over a merely-containing one;
// among containing (non-exact) candidates, the narrowest span wins, since
// it is the most specific authored entry for that exact text.
export function findContainingTeacherLexiconCandidate(
  candidates: TeacherLexiconStaticCandidate[],
  {
    startOffset,
    endOffset,
    paragraphText,
  }: { startOffset: number; endOffset: number; paragraphText: string },
): TeacherLexiconStaticCandidate | undefined {
  const rawSelectedText = paragraphText.slice(startOffset, endOffset);
  const leadingTrim = rawSelectedText.match(/^[^a-zA-Z0-9]+/)?.[0].length ?? 0;
  const trailingTrim = rawSelectedText.match(/[^a-zA-Z0-9]+$/)?.[0].length ?? 0;

  const trimmedStart = startOffset + leadingTrim;
  const trimmedEnd = endOffset - trailingTrim;

  if (trimmedEnd <= trimmedStart) return undefined;

  const containing = candidates
    .map((candidate) => {
      if (candidate.spans.length === 0) return null;

      const spanStart = Math.min(...candidate.spans.map((span) => span.start));
      const spanEnd = Math.max(...candidate.spans.map((span) => span.end));

      if (trimmedStart < spanStart || trimmedEnd > spanEnd) return null;

      return {
        candidate,
        width: spanEnd - spanStart,
        isExact: trimmedStart === spanStart && trimmedEnd === spanEnd,
      };
    })
    .filter((item) => item !== null);

  if (containing.length === 0) return undefined;

  const exactMatches = containing.filter((item) => item.isExact);
  const pool = exactMatches.length > 0 ? exactMatches : containing;

  return pool.reduce((narrowest, item) =>
    item.width < narrowest.width ? item : narrowest,
  ).candidate;
}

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
  // RD-09: Review-only — whether entryId already has a SavedLexiconItem.
  // Undefined in every Practice call site (there is no My Lexicon save
  // affordance pre-submit), so PassagePanel's save button renders only
  // where this is actually populated.
  isSavedToMyLexicon?: boolean;
};

// ---------------------------------------------------------------------------
// Practice Assist Credits: Question Language Help.
//
// A different safety posture from Teacher Lexicon above: Language Help must
// "preserve meaning, do not add meaning" — it translates the source wording
// faithfully and must never reveal, imply, or paraphrase toward an answer.
// It shares the SAME wallet and namespaced revealedHintIds mechanism as
// every other hint type, at a flat per-unit price, with one addition none
// of the other three hint types need: bundle-eligible pools (a group's
// shared option list, or one Multiple Choice question's stem+options),
// where individual and bundle spend on the SAME pool must never together
// exceed that pool's bundle ceiling. See getQuestionLanguageHelpUnitCost /
// getQuestionLanguageHelpBundleCost below for the shared accounting this
// requires — both read the same "already spent on this pool" figure so an
// individual unlock and the bundle action can never double-charge a
// learner for the same pool.
// ---------------------------------------------------------------------------

export const QUESTION_LANGUAGE_HELP_COST = 1;

// Locked V1 bundle table (see the Question Language Help & Assist Economy
// V1 audit's section 16) — a pool with fewer than 3 authored members has
// no bundle action at all (null): buying its 1-2 members individually is
// already the cheapest possible outcome, so a "bundle" button would only
// ever cost the same as, or more than, going one by one.
export function getQuestionLanguageHelpBundleCeiling(
  memberCount: number,
): number | null {
  if (memberCount < 3) return null;
  if (memberCount === 3) return 2;
  if (memberCount <= 5) return 3;

  return 4;
}

// How many credits have already been spent unlocking members of this pool
// — derived, not stored: every member is priced at the flat unit cost, so
// "credits spent on this pool" is just "revealed members × unit cost".
// This is the one figure both getQuestionLanguageHelpUnitCost and
// getQuestionLanguageHelpBundleCost read, so an individual purchase and a
// later bundle action (or the reverse order) always agree on how much of
// the pool's ceiling remains.
function getQuestionLanguageHelpPoolSpend(
  pool: QuestionLanguageHelpPool,
  usage: PracticeAssistUsage,
): number {
  const revealedCount = pool.memberHintIds.filter((hintId) =>
    hasRevealedHint(usage, hintId),
  ).length;

  return revealedCount * QUESTION_LANGUAGE_HELP_COST;
}

// The cost to reveal ONE currently-unrevealed unit in `pool`. For a pool
// with fewer than 3 members this is always the flat unit cost — no
// ceiling applies (see getQuestionLanguageHelpBundleCeiling). For a
// bundle-eligible pool, this is capped so individual purchases can never
// push total pool spend past the bundle ceiling on their own (the V1
// audit's section 19 requirement) — once the pool's spend has reached its
// ceiling, every remaining member becomes free to reveal individually,
// not just through the bundle action.
export function getQuestionLanguageHelpUnitCost({
  pool,
  usage,
}: {
  pool: QuestionLanguageHelpPool;
  usage: PracticeAssistUsage;
}): number {
  const ceiling = getQuestionLanguageHelpBundleCeiling(pool.memberHintIds.length);

  if (ceiling === null) return QUESTION_LANGUAGE_HELP_COST;

  const alreadySpent = getQuestionLanguageHelpPoolSpend(pool, usage);
  const remainingAllowance = ceiling - alreadySpent;

  return Math.max(0, Math.min(QUESTION_LANGUAGE_HELP_COST, remainingAllowance));
}

// The cost to reveal every still-unrevealed member of `pool` at once via
// the bundle action — the remaining distance to the pool's ceiling, never
// more, and 0 once that ceiling has already been reached (by bundle,
// individual purchases, or a mix of both). Returns 0 (not the ceiling
// value) for a pool with fewer than 3 members — such a pool has no bundle
// action, so this should not be called for it, but a caller that does
// gets "free" rather than a misleading nonzero number.
export function getQuestionLanguageHelpBundleCost({
  pool,
  usage,
}: {
  pool: QuestionLanguageHelpPool;
  usage: PracticeAssistUsage;
}): number {
  const ceiling = getQuestionLanguageHelpBundleCeiling(pool.memberHintIds.length);

  if (ceiling === null) return 0;

  const alreadySpent = getQuestionLanguageHelpPoolSpend(pool, usage);

  return Math.max(0, ceiling - alreadySpent);
}

// Reveals every currently-unrevealed id in `hintIds` in one atomic state
// update, charging `cost` exactly once — the bundle-action counterpart to
// spendPoints (which only ever handles one hint id). Deliberately not
// implemented as a loop of spendPoints calls: that would charge the
// per-call cost once per id (linear, not the flat bundle price) and could
// leave a bundle partially revealed if some intermediate call's cost
// argument were computed from a now-stale usage snapshot. A no-op
// (returns the same usage, spends nothing) when every id is already
// revealed, matching spendPoints' own idempotency guarantee.
export function spendPointsForPool(
  usage: PracticeAssistUsage,
  hintIds: string[],
  cost: number,
): PracticeAssistUsage {
  const unrevealedIds = hintIds.filter((hintId) => !hasRevealedHint(usage, hintId));

  if (unrevealedIds.length === 0) return usage;

  return {
    ...usage,
    pointsSpent: usage.pointsSpent + cost,
    revealedHintIds: [...usage.revealedHintIds, ...unrevealedIds],
  };
}
