import type {
  ReadingAnswerLimit,
  ReadingQuestion,
  ReadingQuestionGroup,
  ReadingQuestionType,
} from "../../types/reading.types";

// ---------------------------------------------------------------------------
// Answer-limit integrity — the single shared engine for "does this question
// group's structured answerLimit exist, make sense, and match what its
// questions' correctAnswer values actually contain?"
//
// This exists so the codebase's two independent validation/readiness
// systems — data/reading/validateReadingLesson.ts's structural error/warning
// checks, and the Study Mode Teacher Readiness pipeline
// (lib/reading-study/readingLessonReadiness.ts /
// readingLessonReadinessIssues.ts / readingLessonAuthoringWorkflow.ts) —
// never reimplement word/number counting or the required-question-type
// membership separately. Both are expected to call
// diagnoseLessonAnswerLimits() from here rather than compute their own
// version (validateReadingLesson wiring lands in a later batch; this batch
// only introduces the engine itself, unwired).
//
// lib/reading/ is the existing neutral layer shared by reading-exam and
// reading-study code (see lessonSetupUtils.ts, already here) — this module
// only imports from types/reading.types.ts, so nothing downstream needs to
// import "up" into either reading-exam or reading-study, and no cycle is
// possible.
// ---------------------------------------------------------------------------

// Question types whose correctAnswer is a literal word/phrase lifted
// straight from the passage ("answer recall"), as opposed to a judgment
// (TFNG) or a letter/option choice (MCQ, Matching types). This happens to be
// exactly the set of types real IELTS always states a word/number limit
// for, so the same membership now serves both validateReadingLesson's older,
// unrelated Sentence-Help-leak check and this module's required-limit
// check — one Set, not two independently authored lists that could drift.
//
// Strongly typed ReadonlySet<ReadingQuestionType> — this is the shared
// source of truth and must not silently accept an arbitrary string. Callers
// that only have a plain string (not yet narrowed to ReadingQuestionType)
// should use isAnswerRecallQuestionType below rather than casting.
export const ANSWER_RECALL_QUESTION_TYPES: ReadonlySet<ReadingQuestionType> =
  new Set([
    "SENTENCE_COMPLETION",
    "NOTE_COMPLETION",
    "SUMMARY_COMPLETION",
    "TABLE_COMPLETION",
    "FLOW_CHART_COMPLETION",
    "DIAGRAM_LABELING",
    "SHORT_ANSWER",
  ]);

export function isAnswerLimitRequired(
  questionType: ReadingQuestionType,
): boolean {
  return ANSWER_RECALL_QUESTION_TYPES.has(questionType);
}

// For a caller that only has a bare string (not yet known to be a valid
// ReadingQuestionType — e.g. parsed JSON, a locally-widened structural
// type elsewhere in the app) rather than casting at the call site. The one
// necessary assertion is contained here, in the single place that actually
// performs the narrowing, instead of scattered across callers.
export function isAnswerRecallQuestionType(
  type: string,
): type is ReadingQuestionType {
  return ANSWER_RECALL_QUESTION_TYPES.has(type as ReadingQuestionType);
}

// Only these specific marks are trimmed from a token's edges before
// classifying it — a deliberate, explicit set (typical prose-attached
// punctuation: a trailing comma before a clause, a closing parenthesis,
// wrapping quotes), NOT an open "anything non-alphanumeric" class. This
// matters concretely: a currency symbol like "$" changes what a token
// represents (a monetary value, not a bare number) and must NOT be
// silently discarded, so "$100" stays a word, not a number — an earlier
// version of this function used a broad `[^\w%]` edge class that
// (unintentionally) stripped "$" too, silently reclassifying "$100" as a
// number despite currency never being an intended supported form.
const EDGE_PUNCTUATION = /^[.,;:!?()'"]+|[.,;:!?()'"]+$/g;

// A token is a "number" if, after trimming only EDGE_PUNCTUATION, what
// remains is digits only, optionally with internal decimal/thousands
// separators and a trailing percent sign. Deliberately not a locale-aware
// number parser: repo-wide audit of every current correctAnswer found
// exactly two numeric values across all four registered lessons — a bare
// integer ("100") and a mixed number+word answer ("100 years") — nothing
// with currency symbols, dates, times, or ordinals. This regex covers both
// real cases plus the obvious next-most-common IELTS forms (decimals,
// percentages, thousands separators) without guessing at forms no current
// lesson needs. Exact behavior for the forms worth naming explicitly:
//   "100"        → number       "50%"         → number
//   "12.5"       → number       "12,000"      → number
//   "100,"       → number (trailing comma trimmed, prose-attached)
//   "(100)"      → number (wrapping parens trimmed)
//   "$100"       → NOT a number (currency symbol is not edge punctuation)
//   "3:30pm"     → NOT a number (colon/letters mid-token, unsupported)
//   "12/05/2020" → NOT a number (slash-delimited date, unsupported)
//   "100th"      → NOT a number (ordinal suffix, treated as a word)
// Extend only when real lesson content needs a form not covered here.
export function isNumberToken(token: string): boolean {
  const core = token.replace(EDGE_PUNCTUATION, "");

  return core.length > 0 && /^\d+([.,]\d+)*%?$/.test(core);
}

export type ClassifiedAnswerTokens = {
  words: string[];
  numbers: string[];
};

// Splits a correctAnswer string into whitespace tokens and classifies each
// as a word or a number. A hyphenated compound like "self-reported" is one
// token (one word), matching IELTS convention — isNumberToken requires the
// WHOLE trimmed token to be numeric, so it never partially matches inside a
// word.
export function classifyAnswerTokens(answer: string): ClassifiedAnswerTokens {
  const tokens = answer.trim().split(/\s+/).filter(Boolean);
  const words: string[] = [];
  const numbers: string[] = [];

  for (const token of tokens) {
    if (isNumberToken(token)) {
      numbers.push(token);
    } else {
      words.push(token);
    }
  }

  return { words, numbers };
}

export type AnswerLimitDiagnosticCode =
  | "REQUIRED_LIMIT_MISSING"
  | "INVALID_LIMIT_CONFIG"
  | "ANSWER_EXCEEDS_WORD_ALLOWANCE"
  | "ANSWER_EXCEEDS_NUMBER_ALLOWANCE"
  | "NUMBER_ONLY_CONTAINS_WORD";

// Every current diagnostic is blocker-level: a group whose type needs a
// limit and doesn't have one (or has an invalid one, or whose answers don't
// fit it) cannot honestly be called IELTS-format-correct. Each consumer
// maps `severity` into its own vocabulary — validateReadingLesson's
// `errors` array, readiness's `blocker`-severity issues — rather than this
// module inventing a third severity scale.
export type AnswerLimitDiagnostic = {
  code: AnswerLimitDiagnosticCode;
  severity: "error";
  groupId: string;
  questionId?: number;
  questionNumber?: number;
  message: string;
};

function isPositiveInteger(value: number): boolean {
  return Number.isInteger(value) && value >= 1;
}

// Validates the SHAPE of an already-present answerLimit — never called for
// a group that's missing one entirely (that's REQUIRED_LIMIT_MISSING,
// handled separately in diagnoseAnswerLimit so the two failure modes never
// produce overlapping/confusing diagnostics for the same group).
function diagnoseLimitConfig(
  groupId: string,
  limit: ReadingAnswerLimit,
): AnswerLimitDiagnostic[] {
  const diagnostics: AnswerLimitDiagnostic[] = [];

  function invalid(reason: string) {
    diagnostics.push({
      code: "INVALID_LIMIT_CONFIG",
      severity: "error",
      groupId,
      message: `Group ${groupId}'s answerLimit is invalid: ${reason}.`,
    });
  }

  if (limit.mode === "WORDS_ONLY") {
    if (!isPositiveInteger(limit.maxWords)) {
      invalid(`maxWords must be a positive integer, got ${limit.maxWords}`);
    }
  } else if (limit.mode === "WORDS_AND_OR_NUMBER") {
    if (!isPositiveInteger(limit.maxWords)) {
      invalid(`maxWords must be a positive integer, got ${limit.maxWords}`);
    }

    if (!isPositiveInteger(limit.maxNumbers)) {
      invalid(
        `maxNumbers must be a positive integer, got ${limit.maxNumbers}`,
      );
    } else if (limit.maxNumbers !== 1) {
      invalid(
        `maxNumbers must currently be exactly 1 — no canonical IELTS instruction wording exists yet for allowing more than one number per answer, got ${limit.maxNumbers}`,
      );
    }
  } else if (limit.mode === "NUMBER_ONLY") {
    if (!isPositiveInteger(limit.maxNumbers)) {
      invalid(
        `maxNumbers must be a positive integer, got ${limit.maxNumbers}`,
      );
    } else if (limit.maxNumbers !== 1) {
      invalid(
        `maxNumbers must currently be exactly 1 — no canonical IELTS instruction wording exists yet for allowing more than one number per answer, got ${limit.maxNumbers}`,
      );
    }
  }

  return diagnostics;
}

// Checks one already-valid answerLimit against one question's stored
// correctAnswer. Only reached once diagnoseLimitConfig found no problems —
// an invalid config is reported once per group, not repeated per question.
function diagnoseAnswerAgainstLimit(
  groupId: string,
  limit: ReadingAnswerLimit,
  question: Pick<ReadingQuestion, "id" | "questionNumber" | "correctAnswer">,
): AnswerLimitDiagnostic[] {
  const answer = question.correctAnswer?.trim();

  if (!answer) return [];

  const { words, numbers } = classifyAnswerTokens(answer);
  const diagnostics: AnswerLimitDiagnostic[] = [];

  function report(code: AnswerLimitDiagnosticCode, message: string) {
    diagnostics.push({
      code,
      severity: "error",
      groupId,
      questionId: question.id,
      questionNumber: question.questionNumber,
      message,
    });
  }

  if (limit.mode === "WORDS_ONLY") {
    // No separate number allowance in this mode — a number-shaped token
    // still consumes one unit of the word budget, exactly like the naive
    // whitespace-token counter this replaces.
    const tokenCount = words.length + numbers.length;

    if (tokenCount > limit.maxWords) {
      report(
        "ANSWER_EXCEEDS_WORD_ALLOWANCE",
        `Group ${groupId}'s answerLimit allows at most ${limit.maxWords} word(s), but question ${question.questionNumber}'s correctAnswer "${answer}" has ${tokenCount}.`,
      );
    }
  } else if (limit.mode === "WORDS_AND_OR_NUMBER") {
    if (words.length > limit.maxWords) {
      report(
        "ANSWER_EXCEEDS_WORD_ALLOWANCE",
        `Group ${groupId}'s answerLimit allows at most ${limit.maxWords} word(s), but question ${question.questionNumber}'s correctAnswer "${answer}" has ${words.length}.`,
      );
    }

    if (numbers.length > limit.maxNumbers) {
      report(
        "ANSWER_EXCEEDS_NUMBER_ALLOWANCE",
        `Group ${groupId}'s answerLimit allows at most ${limit.maxNumbers} number(s), but question ${question.questionNumber}'s correctAnswer "${answer}" has ${numbers.length}.`,
      );
    }
  } else if (limit.mode === "NUMBER_ONLY") {
    if (words.length > 0) {
      report(
        "NUMBER_ONLY_CONTAINS_WORD",
        `Group ${groupId}'s answerLimit requires number(s) only, but question ${question.questionNumber}'s correctAnswer "${answer}" contains a non-number token.`,
      );
    }

    if (numbers.length > limit.maxNumbers) {
      report(
        "ANSWER_EXCEEDS_NUMBER_ALLOWANCE",
        `Group ${groupId}'s answerLimit allows at most ${limit.maxNumbers} number(s), but question ${question.questionNumber}'s correctAnswer "${answer}" has ${numbers.length}.`,
      );
    }
  }

  return diagnostics;
}

// Diagnoses one question group against its own (possibly absent)
// answerLimit. `questionsInGroup` must already be resolved/filtered to
// exactly this group's questionIds by the caller (see
// diagnoseLessonAnswerLimits below for the standard way to do that).
export function diagnoseAnswerLimit(
  group: Pick<ReadingQuestionGroup, "id" | "questionType" | "answerLimit">,
  questionsInGroup: Pick<
    ReadingQuestion,
    "id" | "questionNumber" | "correctAnswer"
  >[],
): AnswerLimitDiagnostic[] {
  if (!isAnswerLimitRequired(group.questionType)) return [];

  if (!group.answerLimit) {
    return [
      {
        code: "REQUIRED_LIMIT_MISSING",
        severity: "error",
        groupId: group.id,
        message: `Group ${group.id} is a ${group.questionType} group but has no answerLimit configured. IELTS always states a word/number limit for this question type.`,
      },
    ];
  }

  const configDiagnostics = diagnoseLimitConfig(group.id, group.answerLimit);

  if (configDiagnostics.length > 0) return configDiagnostics;

  return questionsInGroup.flatMap((question) =>
    diagnoseAnswerAgainstLimit(
      group.id,
      group.answerLimit as ReadingAnswerLimit,
      question,
    ),
  );
}

// Diagnoses every question group in a lesson. Accepts a minimal structural
// shape (not the full ReadingLesson type) so both validateReadingLesson's
// ReadingLessonLike and Study Mode's ReadingLessonWithStudyData can call it
// directly, with no adapter layer in between.
export function diagnoseLessonAnswerLimits(lesson: {
  questionGroups: Pick<
    ReadingQuestionGroup,
    "id" | "questionType" | "answerLimit" | "questionIds"
  >[];
  questions: Pick<ReadingQuestion, "id" | "questionNumber" | "correctAnswer">[];
}): AnswerLimitDiagnostic[] {
  return lesson.questionGroups.flatMap((group) => {
    const questionsInGroup = group.questionIds
      .map((questionId) =>
        lesson.questions.find((question) => question.id === questionId),
      )
      .filter(
        (
          question,
        ): question is Pick<
          ReadingQuestion,
          "id" | "questionNumber" | "correctAnswer"
        > => Boolean(question),
      );

    return diagnoseAnswerLimit(group, questionsInGroup);
  });
}

// ---------------------------------------------------------------------------
// Instruction generation — turns a validated ReadingAnswerLimit into the
// fixed IELTS answer-constraint clause. group.instruction is now the
// hand-authored lead-in only ("Complete the sentences below."); the renderer
// appends this generated clause when group.answerLimit is present. This
// function is presentation-only — it never re-derives or overrides the
// structured limit, it only renders it as prose.
// ---------------------------------------------------------------------------

// IELTS instruction wording always spells small counts out ("ONE WORD ONLY",
// "NO MORE THAN THREE WORDS"), never digits. Every maxWords value seen in
// the current lesson corpus is 1 or 2 (with 3 in Urban Farming Q11-13) — this
// table covers a generous 1-10 range so authoring isn't blocked by an
// unseen-but-plausible value; anything beyond that is authoring input this
// formatter has never been asked to support, so it falls back to the digit
// rather than guessing at spelled-out wording for large numbers.
const SPELLED_OUT_NUMBERS: Record<number, string> = {
  1: "ONE",
  2: "TWO",
  3: "THREE",
  4: "FOUR",
  5: "FIVE",
  6: "SIX",
  7: "SEVEN",
  8: "EIGHT",
  9: "NINE",
  10: "TEN",
};

function toSpelledOutNumber(value: number): string {
  return SPELLED_OUT_NUMBERS[value] ?? String(value);
}

// Only the 5 canonical states below have real, approved IELTS wording. This
// deliberately does not handle WORDS_AND_OR_NUMBER/NUMBER_ONLY with
// maxNumbers !== 1 as a distinct case — diagnoseLimitConfig above now
// reports that shape as INVALID_LIMIT_CONFIG, so an audited/certified group
// can never reach this function with maxNumbers !== 1. This function assumes
// a config that has already passed diagnoseLimitConfig.
export function formatAnswerLimitClause(limit: ReadingAnswerLimit): string {
  if (limit.mode === "WORDS_ONLY") {
    if (limit.maxWords === 1) {
      return "Choose ONE WORD ONLY from the passage for each answer.";
    }
    return `Choose NO MORE THAN ${toSpelledOutNumber(limit.maxWords)} WORDS from the passage for each answer.`;
  }

  if (limit.mode === "WORDS_AND_OR_NUMBER") {
    if (limit.maxWords === 1) {
      return "Choose ONE WORD AND/OR A NUMBER from the passage for each answer.";
    }
    return `Choose NO MORE THAN ${toSpelledOutNumber(limit.maxWords)} WORDS AND/OR A NUMBER from the passage for each answer.`;
  }

  // NUMBER_ONLY
  return "Choose A NUMBER from the passage for each answer.";
}
