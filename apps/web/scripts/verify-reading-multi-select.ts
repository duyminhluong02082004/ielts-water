// Verifies order-independent scoring of "choose N letters" groups
// (MULTIPLE_SELECTION): lib/reading/multiSelectScoring.ts plus its wiring in
// buildReadingAttemptResponses. Uses the real kakapo-demo group (Q17-19,
// keys A, C, F).
//
//   cd apps/web && npm run verify:reading-multi-select

import { kakapoReadingDemo as kakapoDemo } from "../src/data/reading/kakapo-demo";
import { areReadingAnswersEquivalent } from "../src/lib/reading/answerScoring";
import { canonicalizeReadingMultiSelectAnswers } from "../src/lib/reading/multiSelectScoring";
import { buildReadingAttemptResponses, calculateReadingScore } from "../src/lib/reading-exam/scoring";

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

const lesson = kakapoDemo;
const group = lesson.questionGroups.find((candidate) => candidate.questionType === "MULTIPLE_SELECTION");
if (!group) throw new Error("kakapo-demo has no MULTIPLE_SELECTION group");

const ids = group.questionIds; // [17, 18, 19]
const keys = ids.map((id) => lesson.questions.find((question) => question.id === id)!.correctAnswer);
check("group keys are A, C, F", keys.join(",") === "A,C,F", keys.join(","));

function mark(letters: string[]) {
  const answers: Record<number, string> = {};
  ids.forEach((id, index) => {
    answers[id] = letters[index] ?? "";
  });
  const responses = buildReadingAttemptResponses({
    questions: lesson.questions.filter((question) => ids.includes(question.id)),
    answers,
    groups: [group!],
    attemptId: "t",
    submittedAt: "2026-01-01T00:00:00.000Z",
  });
  return { responses, score: calculateReadingScore(responses) };
}

const orders = [
  ["A", "C", "F"], ["A", "F", "C"], ["C", "A", "F"],
  ["C", "F", "A"], ["F", "A", "C"], ["F", "C", "A"],
];
for (const order of orders) {
  const { responses, score } = mark(order);
  check(`order ${order.join("")} scores 3/3`, score === 3, `got ${score}`);
  check(
    `order ${order.join("")} keeps each letter on its own question`,
    responses.map((response) => response.userAnswer).join("") === "ACF",
  );
}

{
  const { responses, score } = mark(["F", "B", "A"]);
  check("A,F + wrong B scores 2/3", score === 2, `got ${score}`);
  check(
    "right questions marked (Q17 A, Q19 F right; Q18 wrong with B)",
    responses.map((response) => response.isCorrect).join() === "true,false,true" &&
      responses[1].userAnswer === "B",
    JSON.stringify(responses.map((response) => [response.userAnswer, response.isCorrect])),
  );
}
{
  const { score, responses } = mark(["B", "D", "E"]);
  check("three wrong letters score 0 and stay as chosen", score === 0 && responses.map((response) => response.userAnswer).join("") === "BDE");
}
{
  const { score } = mark(["A", "A", "A"]);
  check("duplicates count once (A,A,A = 1/3)", score === 1, `got ${score}`);
}
{
  const { score, responses } = mark(["C"]);
  check("blanks stay blank and wrong", score === 1 && responses[0].userAnswer === "" && responses[0].isCorrect === false && responses[2].userAnswer === "");
}
{
  const { score } = mark([]);
  check("nothing chosen scores 0", score === 0);
}
{
  const { score } = mark(["a", " c ", "F"]);
  check("case and spaces are ignored", score === 3, `got ${score}`);
}

// Old attempts were saved in click order: review canonicalises them.
{
  const stored: Record<number, string> = { 17: "F", 18: "A", 19: "C" };
  const reviewed = canonicalizeReadingMultiSelectAnswers(lesson.questions, lesson.questionGroups, stored);
  const allRight = ids.every((id) =>
    areReadingAnswersEquivalent(reviewed[id], lesson.questions.find((question) => question.id === id)!.correctAnswer),
  );
  check("old click-order answers F,A,C judge 3/3 in review", allRight, JSON.stringify(reviewed));
  check("review does not mutate the stored answers", stored[17] === "F" && stored[18] === "A" && stored[19] === "C");
}

// Other question types are untouched.
{
  const stored: Record<number, string> = { 1: "TRUE", 17: "F" };
  const reviewed = canonicalizeReadingMultiSelectAnswers(lesson.questions, lesson.questionGroups, stored);
  check("answers outside the group are untouched", reviewed[1] === "TRUE");
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
