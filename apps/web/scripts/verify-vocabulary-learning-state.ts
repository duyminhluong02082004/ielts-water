// Verifies deriveVocabularyLearningState (VOC-06B) against the full
// deterministic matrix from the VOC-06B checkpoint spec.
//
//   cd apps/web && npm run verify:vocabulary-learning-state
//
// Not wired into CI yet — same status as verify:writing (see that script's
// own header): this is the evidence behind the VOC-06B backlog entry,
// runnable by anyone, until CI is widened.
//
// deriveVocabularyLearningState is pure (no storage, no React, no Date.now()
// — every timestamp here is an explicit fixture string), so every case below
// is a plain function call: build a `reviewIntervalDays` + `logs` fixture,
// assert the returned state AND reason. Six groups: the first four exercise
// each precedence branch (A–D) in isolation, the fifth is legacy/backward-
// compatibility data no VOC-06A-era write would ever produce, the sixth
// proves Quiz activity and due-ness are both structurally inert to this
// function.

import { deriveVocabularyLearningState } from "../src/lib/vocabulary/learningState";
import type { VocabReviewLog } from "../src/types/readingStudy.types";

let pass = 0;
let fail = 0;

function check(name: string, ok: boolean, detail = "") {
  if (ok) {
    pass += 1;
    console.log(`  ok    ${name}`);
  } else {
    fail += 1;
    console.log(`  FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

let nextId = 0;
function fixtureLog(overrides: Partial<VocabReviewLog>): VocabReviewLog {
  nextId += 1;
  return {
    id: `fixture-${nextId}`,
    entryId: "entry-under-test",
    lessonId: "lesson-under-test",
    mode: "quick_recall",
    result: "correct",
    reviewedAt: `2026-01-01T00:00:0${nextId}.000Z`, // strictly increasing
    ...overrides,
  };
}

// --- 1. Still Learning: the conservative default ----------------------------

console.log("1. Still Learning — the conservative default");
{
  const never = deriveVocabularyLearningState({ reviewIntervalDays: 0, logs: [] });
  check(
    "never reviewed -> still_learning / insufficient_learning_evidence",
    never.state === "still_learning" && never.reason === "insufficient_learning_evidence",
  );
}
{
  const oneGood = deriveVocabularyLearningState({
    reviewIntervalDays: 1,
    logs: [fixtureLog({ grade: "good", intervalBeforeDays: 0, intervalAfterDays: 1 })],
  });
  check(
    "one Good review -> still_learning (only 1 log, Getting Stronger needs 2)",
    oneGood.state === "still_learning" && oneGood.reason === "insufficient_learning_evidence",
  );
}
{
  const goodThenHard = deriveVocabularyLearningState({
    reviewIntervalDays: 1,
    logs: [
      fixtureLog({ grade: "good", intervalBeforeDays: 0, intervalAfterDays: 1, reviewedAt: "2026-01-01T00:00:01.000Z" }),
      fixtureLog({ grade: "hard", intervalBeforeDays: 1, intervalAfterDays: 1, reviewedAt: "2026-01-02T00:00:00.000Z" }),
    ],
  });
  check(
    "Good then Hard -> still_learning (latest grade is Hard, never Needs Attention, never positive)",
    goodThenHard.state === "still_learning",
  );
}

// --- 2. Needs Attention: last scheduled review was Again ---------------------

console.log("\n2. Needs Attention — last scheduled review was Again");
{
  const justAgain = deriveVocabularyLearningState({
    reviewIntervalDays: 0,
    logs: [fixtureLog({ grade: "again" })],
  });
  check(
    "single Again -> needs_attention / last_review_again",
    justAgain.state === "needs_attention" && justAgain.reason === "last_review_again",
  );
}
{
  const historyThenAgain = deriveVocabularyLearningState({
    reviewIntervalDays: 0,
    logs: [
      fixtureLog({ grade: "good", reviewedAt: "2026-01-01T00:00:01.000Z" }),
      fixtureLog({ grade: "easy", reviewedAt: "2026-01-02T00:00:00.000Z" }),
      fixtureLog({ grade: "again", reviewedAt: "2026-01-03T00:00:00.000Z" }),
    ],
  });
  check(
    "prior Good+Easy history, then Again -> needs_attention (prior positive history does not protect it)",
    historyThenAgain.state === "needs_attention",
  );
}
{
  // Precedence proof: A must win even when the interval ALSO satisfies
  // Mastered — this combination cannot arise from the real scheduler (an
  // Again grade always resets the interval to 0), but the precedence order
  // itself must not depend on that being true.
  const masteredIntervalButLatestAgain = deriveVocabularyLearningState({
    reviewIntervalDays: 25,
    logs: [fixtureLog({ grade: "again" })],
  });
  check(
    "reviewIntervalDays >= 21 AND latest grade is Again -> needs_attention wins over Mastered",
    masteredIntervalButLatestAgain.state === "needs_attention",
  );
}

// --- 3. Mastered: reviewIntervalDays >= 21, and not a fresh Again -----------

console.log("\n3. Mastered — reviewIntervalDays >= 21, latest review not Again");
{
  const mastered = deriveVocabularyLearningState({
    reviewIntervalDays: 21,
    logs: [fixtureLog({ grade: "good" })],
  });
  check(
    "reviewIntervalDays === 21, latest Good -> mastered / mastery_interval_reached",
    mastered.state === "mastered" && mastered.reason === "mastery_interval_reached",
  );
}
{
  const masteredNoLogs = deriveVocabularyLearningState({ reviewIntervalDays: 40, logs: [] });
  check(
    "reviewIntervalDays well past 21, no logs at all -> still mastered",
    masteredNoLogs.state === "mastered",
  );
}
{
  const legacyKnown = deriveVocabularyLearningState({ reviewIntervalDays: 5, logs: [] });
  check(
    "legacy manually-forced status=known shape (reviewIntervalDays 5, <21) -> NOT mastered (still_learning)",
    legacyKnown.state === "still_learning",
    `got ${legacyKnown.state} — this function takes no \`status\` parameter at all, by design`,
  );
}

// --- 4. Getting Stronger: 2 consecutive positive reviews + real growth ------

console.log("\n4. Getting Stronger — 2 consecutive positive reviews with interval growth");
{
  const twoGoods = deriveVocabularyLearningState({
    reviewIntervalDays: 3,
    logs: [
      fixtureLog({ grade: "good", intervalBeforeDays: 0, intervalAfterDays: 1, reviewedAt: "2026-01-01T00:00:01.000Z" }),
      fixtureLog({ grade: "good", intervalBeforeDays: 1, intervalAfterDays: 3, reviewedAt: "2026-01-02T00:00:00.000Z" }),
    ],
  });
  check(
    "Good, Good (interval 0->1->3) -> getting_stronger / consecutive_successful_reviews",
    twoGoods.state === "getting_stronger" && twoGoods.reason === "consecutive_successful_reviews",
  );
}
{
  const goodThenEasy = deriveVocabularyLearningState({
    reviewIntervalDays: 5,
    logs: [
      fixtureLog({ grade: "good", intervalBeforeDays: 0, intervalAfterDays: 1, reviewedAt: "2026-01-01T00:00:01.000Z" }),
      fixtureLog({ grade: "easy", intervalBeforeDays: 1, intervalAfterDays: 5, reviewedAt: "2026-01-02T00:00:00.000Z" }),
    ],
  });
  check(
    "Good, Easy (interval 1->5) -> getting_stronger",
    goodThenEasy.state === "getting_stronger",
  );
}
{
  const positiveButNoGrowth = deriveVocabularyLearningState({
    reviewIntervalDays: 1,
    logs: [
      fixtureLog({ grade: "good", intervalBeforeDays: 1, intervalAfterDays: 1, reviewedAt: "2026-01-01T00:00:01.000Z" }),
      fixtureLog({ grade: "good", intervalBeforeDays: 1, intervalAfterDays: 1, reviewedAt: "2026-01-02T00:00:00.000Z" }),
    ],
  });
  check(
    "two Goods but interval did NOT grow (1->1) -> still_learning, not getting_stronger",
    positiveButNoGrowth.state === "still_learning",
  );
}
{
  const positiveButMissingIntervalEvidence = deriveVocabularyLearningState({
    reviewIntervalDays: 3,
    logs: [
      fixtureLog({ grade: "good", reviewedAt: "2026-01-01T00:00:01.000Z" }), // no interval fields — legacy shape
      fixtureLog({ grade: "good", reviewedAt: "2026-01-02T00:00:00.000Z" }), // no interval fields — legacy shape
    ],
  });
  check(
    "two Goods, both legacy (no interval snapshots) -> still_learning (never fabricated)",
    positiveButMissingIntervalEvidence.state === "still_learning",
  );
}

// --- 5. Legacy / backward-compatibility data --------------------------------

console.log("\n5. Legacy data — no crash, never a fabricated state");
{
  const legacyAmbiguousSingle = deriveVocabularyLearningState({
    reviewIntervalDays: 1,
    logs: [fixtureLog({ result: "correct" })], // pre-VOC-06A shape: no grade field at all
  });
  check(
    "single legacy log, result 'correct', no grade -> still_learning, no crash",
    legacyAmbiguousSingle.state === "still_learning",
  );
}
{
  const legacyAmbiguousPair = deriveVocabularyLearningState({
    reviewIntervalDays: 3,
    logs: [
      fixtureLog({ result: "correct", reviewedAt: "2026-01-01T00:00:01.000Z" }),
      fixtureLog({ result: "correct", reviewedAt: "2026-01-02T00:00:00.000Z" }),
    ],
  });
  check(
    "two legacy 'correct' logs (Hard vs Good unrecoverable) -> still_learning, never guessed as getting_stronger",
    legacyAmbiguousPair.state === "still_learning",
  );
}
{
  // "forgot" and "easy" ARE unambiguous even without `grade` (see
  // getEffectiveGrade's own doc comment) — legacy Again must still be
  // caught.
  const legacyForgotMeansAgain = deriveVocabularyLearningState({
    reviewIntervalDays: 0,
    logs: [fixtureLog({ result: "forgot" })], // pre-VOC-06A shape, no grade field
  });
  check(
    "legacy log with result 'forgot' (no grade field) -> still recognized as needs_attention",
    legacyForgotMeansAgain.state === "needs_attention" &&
      legacyForgotMeansAgain.reason === "last_review_again",
  );
}

// --- 6. Quiz activity and due-ness are both structurally inert --------------

console.log("\n6. Quiz-only history and due-ness never move this function");
{
  const quizOnly = deriveVocabularyLearningState({
    reviewIntervalDays: 0,
    logs: [
      fixtureLog({ mode: "multiple_choice", result: "correct", reviewedAt: "2026-01-01T00:00:01.000Z" }),
      fixtureLog({ mode: "multiple_choice", result: "correct", reviewedAt: "2026-01-02T00:00:00.000Z" }),
      fixtureLog({ mode: "multiple_choice", result: "wrong", reviewedAt: "2026-01-03T00:00:00.000Z" }),
    ],
  });
  check(
    "many quiz (multiple_choice) logs, zero scheduled reviews -> still_learning",
    quizOnly.state === "still_learning" && quizOnly.reason === "insufficient_learning_evidence",
  );
}
{
  const quizAndOneRealAgain = deriveVocabularyLearningState({
    reviewIntervalDays: 0,
    logs: [
      fixtureLog({ mode: "multiple_choice", result: "wrong", reviewedAt: "2026-01-01T00:00:01.000Z" }),
      fixtureLog({ mode: "multiple_choice", result: "correct", reviewedAt: "2026-01-02T00:00:00.000Z" }),
      fixtureLog({ mode: "quick_recall", grade: "again", reviewedAt: "2026-01-03T00:00:00.000Z" }),
    ],
  });
  check(
    "quiz logs present, but the one scheduled review is Again -> needs_attention (quiz noise ignored either way)",
    quizAndOneRealAgain.state === "needs_attention",
  );
}
{
  // deriveVocabularyLearningState's own parameter type has no nextReviewAt/
  // due-ness field at all — this call proves the function is still
  // deterministic (same input -> same output) and, structurally, has
  // nothing a due-ness value could even be threaded through.
  const input = {
    reviewIntervalDays: 1,
    logs: [fixtureLog({ grade: "good" })],
  };
  const first = deriveVocabularyLearningState(input);
  const second = deriveVocabularyLearningState(input);
  check(
    "same input twice -> identical output (pure/deterministic; no due-ness parameter exists to influence it)",
    JSON.stringify(first) === JSON.stringify(second),
  );
}

console.log(`\n${pass} pass, ${fail} fail`);
if (fail > 0) process.exit(1);
