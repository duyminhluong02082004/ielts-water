// Verifies the pure helpers behind the weekly plan (PLAN-02): wording and the start-page scope link.
//
//   cd apps/web && npm run verify:plan

import { bestLine, ctaLabel, gapLine, itemReason, itemTitle, milestoneLine, minutesLabel, paceNote, practiseTypeHref, progressPercent, progressText, skillTargetLine, targetLine, weekLabel } from "../src/lib/plan/planLabels";
import { getInitialScopeIds, sameScopeSet, type StartScopeSections } from "../src/lib/reading/startScope";
import { gapToTarget } from "../src/lib/placement/placementLabels";
import { isAllowedWhileGated, isHeldAtPlacement } from "../src/lib/placement/placementGate";
import type { PlanItem, StudyPlan } from "../src/lib/api/planClient";
import { getAllReadingLessons } from "../src/data/reading/reading-lessons";

let pass = 0;
let fail = 0;

function check(name: string, actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) {
    pass += 1;
    console.log(`  ok    ${name}`);
  } else {
    fail += 1;
    console.log(`  FAIL  ${name} — got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
  }
}

const item = (overrides: Partial<PlanItem>): PlanItem => ({
  key: "k",
  kind: "QUESTION_TYPE",
  skill: "READING",
  questionType: "TRUE_FALSE_NOT_GIVEN",
  source: "INSIGHTS",
  evidence: { correct: 3, answered: 10, accuracy: 0.3 },
  target: 3,
  done: 1,
  completed: false,
  minutes: 60,
  href: "/reading",
  lessonTitle: null,
  ...overrides,
});

// --- wording -----------------------------------------------------------------------

check("week label is day/month to day/month", weekLabel("2026-12-07", "2026-12-13"), "Tuần 07/12 – 13/12");
check("minutes read as an estimate in minutes or hours", [minutesLabel(45), minutesLabel(90), minutesLabel(360), minutesLabel(0)], ["~45 phút", "~1 giờ 30 phút", "~6 giờ", "~0 phút"]);
check("a type title names the type and the skill, not the enum", itemTitle(item({})), "Luyện dạng True / False / Not Given (Reading)");
check("other titles", [itemTitle(item({ kind: "SKILL", skill: "WRITING", questionType: null })), itemTitle(item({ kind: "PLACEMENT", skill: null, questionType: null })), itemTitle(item({ kind: "FULL_TEST", questionType: null }))], [
  "Luyện Writing",
  "Làm bài kiểm tra đầu vào",
  "Làm trọn một bài Reading (3 passage, 60 phút)",
]);
check("reason cites the learner's own numbers", itemReason(item({})), "Gần đây bạn đúng 3/10 câu dạng này (30%).");
check("reason from the entry test says so", itemReason(item({ source: "PLACEMENT", evidence: { correct: 1, answered: 5, accuracy: 0.2 } })), "Trong bài kiểm tra đầu vào, bạn đúng 1/5 câu dạng này (20%).");
check("progress reads 1/3 lượt, caps at the target, and ends in Hoàn thành", [progressText(item({})), progressText(item({ done: 9, completed: true })), progressText(item({ kind: "FULL_TEST", done: 0 }))], ["1/3 lượt", "Hoàn thành", "0/3 lần"]);
check("progress percent is capped", [progressPercent(item({ done: 1, target: 3 })), progressPercent(item({ done: 9, target: 3 })), progressPercent(item({ target: 0 }))], [33, 100, 0]);
check("button wording", [ctaLabel(item({})), ctaLabel(item({ kind: "SKILL" })), ctaLabel(item({ completed: true }))], ["Luyện dạng này", "Bắt đầu", "Luyện thêm"]);

const plan = (overrides: Partial<StudyPlan>): StudyPlan => ({
  status: "READY",
  timeZone: "UTC",
  weekStart: "2026-12-07",
  weekEnd: "2026-12-13",
  goal: { targetBand: 6.5, examDate: "2027-02-19", weeklyHours: 6 },
  baseline: { source: "PLACEMENT", overallBand: 6, readingBand: 5.5, listeningBand: 6, takenAt: "2026-11-01T00:00:00.000Z" },
  gapToGoal: 0.5,
  pace: { phase: "BUILD", weeksLeft: 10, suggestedWeeklyHours: 10, enoughTime: false },
  minutesPlanned: 360,
  items: [],
  completedItems: 0,
  totalItems: 0,
  ...overrides,
});

check("gap line is labelled as an estimate", gapLine(plan({}))?.includes("ước tính"), true);
check("gap line when the goal is reached", gapLine(plan({ gapToGoal: -0.5 }))?.includes("đã chạm mục tiêu"), true);
check("no gap line without a baseline", gapLine(plan({ baseline: null, gapToGoal: null })), null);
const notEnough = paceNote(plan({}));
check("pace note warns when the hours fall short, with estimated hours", [notEnough?.includes("khoảng 10 giờ/tuần"), notEnough?.includes("ước tính"), notEnough?.includes("6 giờ/tuần")], [true, true, true]);
check("pace note is calm when there is enough time", paceNote(plan({ pace: { phase: "BUILD", weeksLeft: 10, suggestedWeeklyHours: 5, enoughTime: true } }))?.includes("đúng nhịp"), true);
check("pace note without an exam date", paceNote(plan({ pace: { phase: "BUILD", weeksLeft: null, suggestedWeeklyHours: null, enoughTime: null } }))?.includes("Chưa có ngày thi"), true);
check("sprint pace note names the weeks left", paceNote(plan({ pace: { phase: "SPRINT", weeksLeft: 3, suggestedWeeklyHours: 20, enoughTime: true } }))?.startsWith("Giai đoạn nước rút, còn khoảng 3 tuần."), true);
check("maintain and no-baseline notes", [paceNote(plan({ pace: { phase: "MAINTAIN", weeksLeft: null, suggestedWeeklyHours: null, enoughTime: null } }))?.includes("giữ phong độ"), paceNote(plan({ pace: { phase: "NO_BASELINE", weeksLeft: null, suggestedWeeklyHours: null, enoughTime: null } }))?.includes("kiểm tra đầu vào")], [true, true]);
check("practise-this-type links go to the filtered list", [practiseTypeHref("READING", "MATCHING_HEADINGS"), practiseTypeHref("LISTENING", "FORM_COMPLETION")], ["/reading?type=MATCHING_HEADINGS", "/listening?type=FORM_COMPLETION"]);
check("local gap matches the server's half-band rule", [gapToTarget(7, 5.5), gapToTarget(6, 6), gapToTarget(6, 7)], [1.5, 0, -1]);

// --- the Reading start page's scope -------------------------------------------------

const passages: StartScopeSections = [
  { passageNumber: 1, sections: [{ id: "g1", questionType: "TRUE_FALSE_NOT_GIVEN" }, { id: "g2", questionType: "SENTENCE_COMPLETION" }] },
  { passageNumber: 2, sections: [{ id: "g3", questionType: "TRUE_FALSE_NOT_GIVEN" }, { id: "g4", questionType: "MATCHING_HEADINGS" }] },
];
const all = ["scope-group-g1", "scope-group-g2", "scope-group-g3", "scope-group-g4"];

check("no parameter keeps the whole lesson", getInitialScopeIds(passages, {}), { scopeIds: all, kind: "full" });
check("scope=full and junk keep the whole lesson", [getInitialScopeIds(passages, { scope: "full" }).kind, getInitialScopeIds(passages, { scope: "nonsense" }).kind, getInitialScopeIds(passages, { scope: "passage:9" }).kind], ["full", "full", "full"]);
check("type: picks every group of the type", getInitialScopeIds(passages, { scope: "type:TRUE_FALSE_NOT_GIVEN" }), { scopeIds: ["scope-group-g1", "scope-group-g3"], kind: "type", questionType: "TRUE_FALSE_NOT_GIVEN" });
check("?type= is an alias", getInitialScopeIds(passages, { type: "MATCHING_HEADINGS" }).scopeIds, ["scope-group-g4"]);
check("a type the lesson lacks falls back to the whole lesson and says so", getInitialScopeIds(passages, { scope: "type:SHORT_ANSWER" }), { scopeIds: all, kind: "full", missingType: "SHORT_ANSWER" });
check("passage, group and mixed scopes", [
  getInitialScopeIds(passages, { scope: "passage:2" }).scopeIds,
  getInitialScopeIds(passages, { scope: "group:g2" }).scopeIds,
  getInitialScopeIds(passages, { scope: "mixed:g4,g1" }).scopeIds,
  getInitialScopeIds(passages, { scope: "mixed:type:SENTENCE_COMPLETION,g4" }).scopeIds,
], [["scope-group-g3", "scope-group-g4"], ["scope-group-g2"], ["scope-group-g1", "scope-group-g4"], ["scope-group-g2", "scope-group-g4"]]);
check("scope set comparison ignores order", [sameScopeSet(["a", "b"], ["b", "a"]), sameScopeSet(["a"], ["a", "b"])], [true, false]);

// A "type:X" scope picks whole groups, so every group of the authored Reading data must hold a single question type
// (see the note on StartScopeSections). A mixed-type group would make "practise this type" over-select.
const mixedGroups: string[] = [];
for (const { lesson } of getAllReadingLessons()) {
  const typeOf = new Map(lesson.questions.map((question) => [question.id, question.questionType]));
  for (const group of lesson.questionGroups ?? []) {
    const types = new Set(group.questionIds.map((id) => typeOf.get(id)).filter(Boolean));
    if (types.size > 1 || (types.size === 1 && !types.has(group.questionType))) mixedGroups.push(`${lesson.testId}/${group.id}`);
  }
}
check("every authored Reading question group is single-type", mixedGroups, []);

// --- PLAN-01b minors -----------------------------------------------------------------

check("gate: /logout is no longer special-cased", isAllowedWhileGated("/logout"), false);
check("held at placement: learners owing the test, on any page", [isHeldAtPlacement({ role: "LEARNER", placementRequired: true }), isHeldAtPlacement({ role: "LEARNER", placementRequired: false }), isHeldAtPlacement({ role: "ADMIN", placementRequired: true })], [true, false, false]);

// --- PLAN-04 ---------------------------------------------------------------------------

check("target line rounds the percentage up", targetLine({ targetAccuracy: 0.675, targetBand: 6 }), "Cần đạt ≥ 68% mỗi bài (mốc band 6.0, ước tính)");
check("target line is empty without a target", targetLine({ targetAccuracy: null, targetBand: null }), null);
check("best line: met", bestLine({ bestAccuracy: 0.72, metTarget: true }), { text: "Tốt nhất tuần này: 72% ✓ Đạt", met: true });
check("best line: not met", bestLine({ bestAccuracy: 0.55, metTarget: false }), { text: "Tốt nhất tuần này: 55% · Chưa đạt", met: false });
for (const [accuracy, shown] of [[0.575, "58%"], [0.475, "48%"], [0.675, "68%"]] as const) {
  check(`best line at the exact threshold ${accuracy} matches the target`, [targetLine({ targetAccuracy: accuracy, targetBand: 6 }), bestLine({ bestAccuracy: accuracy, metTarget: true })?.text], [`Cần đạt ≥ ${shown} mỗi bài (mốc band 6.0, ước tính)`, `Tốt nhất tuần này: ${shown} ✓ Đạt`]);
}
check("best line rounds down so it never equals a higher target", [targetLine({ targetAccuracy: 0.65, targetBand: 6 }), bestLine({ bestAccuracy: 0.645, metTarget: false })?.text], ["Cần đạt ≥ 65% mỗi bài (mốc band 6.0, ước tính)", "Tốt nhất tuần này: 64% · Chưa đạt"]);
check("best line for a question type says whole test", bestLine({ kind: "QUESTION_TYPE", bestAccuracy: 0.72, metTarget: true })?.text, "Tốt nhất tuần này (cả bài): 72% ✓ Đạt");
check("milestone line shows the half band rounded up", milestoneLine({ milestone: { weekIndex: 2, totalWeeks: 9, band: 5.8 } }), "Tuần 2/9 · mốc band ước tính 6.0");
check("Writing line shows the half band rounded up", skillTargetLine({ goal: null, milestone: { weekIndex: 2, totalWeeks: 9, band: 5.8 } }, { kind: "SKILL", skill: "WRITING" }), "Mục tiêu tuần: band 6.0 (ước tính)");
check("best line is empty without an attempt", bestLine({ bestAccuracy: null, metTarget: null }), null);
check("Writing target line uses the milestone band", skillTargetLine({ goal: { targetBand: 7, examDate: null, weeklyHours: 6 }, milestone: { weekIndex: 3, totalWeeks: 10, band: 6 } }, { kind: "SKILL", skill: "WRITING" }), "Mục tiêu tuần: band 6.0 (ước tính)");
check("Writing target line falls back to the goal", skillTargetLine({ goal: { targetBand: 7, examDate: null, weeklyHours: 6 }, milestone: null }, { kind: "SKILL", skill: "SPEAKING" }), "Mục tiêu tuần: band 7.0 (ước tính)");
check("Reading items get no skill target line", skillTargetLine({ goal: null, milestone: null }, { kind: "SKILL", skill: "READING" }), null);
check("milestone line", milestoneLine({ milestone: { weekIndex: 3, totalWeeks: 10, band: 6 } }), "Tuần 3/10 · mốc band ước tính 6.0");
check("milestone line is empty without a path", milestoneLine({ milestone: null }), null);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
