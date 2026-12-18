// Verifies the pure helpers behind band progress (PLAN-03): wording for every state, the delta format, the
// chart domain, dd/mm/yyyy dates, and the 400 -> "UTC" retry of the learner clients (with a stubbed fetch).
//
//   cd apps/web && npm run verify:band-progress

import { getBandProgress, type BandEta, type BandProgress } from "../src/lib/api/bandProgressClient";
import { getStudyPlan } from "../src/lib/api/planClient";
import { fetchWithTimeZone } from "../src/lib/api/timeZoneRetry";
import { DAILY_EMPTY, dailyHasData, dailyTargetLabel } from "../src/lib/progress/dailyAccuracyLabels";
import { AXIS_YEAR_SPAN_DAYS, formatAxisDate, projectionCopy } from "../src/lib/progress/bandProgressLabels";
import { canStartTest, entryStep, stepAfterGoalSaved } from "../src/lib/placement/placementFlow";
import {
  CHART_NOTE,
  RETAKE_CAVEAT,
  chartSummary,
  comparisonRows,
  etaLine,
  formatDate,
  formatDayMonth,
  formatDelta,
  monthYear,
  paceAdvice,
  retakeLine,
  retakeTooSoonMessage,
  stateCopy,
  targetLabel,
  trendLine,
  xScale,
  yDomain,
} from "../src/lib/progress/bandProgressLabels";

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

const eta = (overrides: Partial<BandEta>): BandEta => ({
  gap: 1,
  hoursNeeded: 200,
  weeksAtCurrentHours: 34,
  beyondHorizon: false,
  estimatedReachDate: "2027-08-06",
  weeksLeft: null,
  examPassed: false,
  onTrack: null,
  suggestedWeeklyHours: null,
  exceedsMaxHours: null,
  ...overrides,
});
const goal = { targetBand: 7, examDate: null as string | null, weeklyHours: 6 };
const view = (e: BandEta | null, g: typeof goal | null = goal) => ({ goal: g, eta: e });

// --- dates -------------------------------------------------------------------------

check("dates read dd/mm/yyyy in the given zone", [formatDate("2026-12-11T10:00:00.000Z", "UTC"), formatDate("2026-12-31T20:00:00.000Z", "Asia/Ho_Chi_Minh")], ["11/12/2026", "01/01/2027"]);
check("axis dates read dd/mm", formatDayMonth("2026-03-05T00:00:00.000Z", "UTC"), "05/03");
check("month and year", monthYear("2027-08-06"), "tháng 8/2027");

// --- delta -------------------------------------------------------------------------

check("delta format", [formatDelta(0.5), formatDelta(-0.5), formatDelta(0), formatDelta(1), formatDelta(0.04)], ["+0.5", "-0.5", "0.0", "+1.0", "0.0"]);
const side = (reading: number, listening: number, overall: number) => ({
  reading: { lessonSlug: "", correct: 0, total: 13, band: reading, questions: [] },
  listening: { lessonSlug: "", correct: 0, total: 10, band: listening, questions: [] },
  overallBand: overall,
});
check("comparison rows go from the previous result to the latest", comparisonRows(side(5.5, 6, 6), side(6, 6, 6)), [
  { label: "Reading", from: "5.5", to: "6.0", delta: "+0.5" },
  { label: "Listening", from: "6.0", to: "6.0", delta: "0.0" },
  { label: "Tổng (ước tính)", from: "6.0", to: "6.0", delta: "0.0" },
]);
check("a fall shows a minus", comparisonRows(side(6, 6, 6), side(5.5, 6, 6))[0].delta, "-0.5");

// --- the three empty states ---------------------------------------------------------

check("NO_GOAL asks for a goal", stateCopy("NO_GOAL"), { text: "Đặt band mục tiêu để xem ước tính bạn cần bao lâu nữa.", cta: "Đặt mục tiêu", href: "/placement?goal=1" });
check("NO_BASELINE links to the entry test", [stateCopy("NO_BASELINE")?.href, stateCopy("NO_BASELINE")?.text.includes("bài kiểm tra đầu vào")], ["/placement", true]);
check("REACHED says so, labelled as an estimate", stateCopy("REACHED")?.text, "Bạn đã đạt mục tiêu (ước tính) — giữ phong độ hoặc nâng mục tiêu.");
check("ESTIMATE has no state copy", stateCopy("ESTIMATE"), null);

// --- ETA and pace ------------------------------------------------------------------

check("headline: weeks, hours, target, weekly hours, month", etaLine(view(eta({}))), "Ước tính còn khoảng 34 tuần (≈200 giờ học) để đạt 7.0 nếu học 6 giờ/tuần (khoảng tháng 8/2027).");
check("headline beyond two years says so and offers options", etaLine(view(eta({ beyondHorizon: true, estimatedReachDate: null, weeksAtCurrentHours: 200 }), { ...goal, weeklyHours: 2 })), "Với 2 giờ/tuần, ước tính cần hơn 2 năm (≈200 giờ học) để đạt 7.0. Hãy cân nhắc học thêm giờ hoặc đặt mục tiêu gần hơn.");
check("no headline without an ETA or a goal", [etaLine(view(null)), etaLine(view(eta({}), null))], [null, null]);

check("no exam date asks for one", paceAdvice(view(eta({}))), { tone: "info", text: "Thêm ngày thi để biết có kịp không.", href: "/placement?goal=1" });
check("a passed exam asks for a new date", paceAdvice(view(eta({ examPassed: true }), { ...goal, examDate: "2026-12-01" })), { tone: "info", text: "Ngày thi đã qua — cập nhật ngày thi mới để biết bạn có kịp không.", href: "/placement?goal=1" });
check("on track is calm and labelled", paceAdvice(view(eta({ weeksLeft: 40, onTrack: true }), { ...goal, examDate: "2027-09-01" })), { tone: "ok", text: "Kỳ thi còn 40 tuần — bạn đang đi đúng nhịp (ước tính)." });
check("behind: raise the hours (pinned example)", paceAdvice(view(eta({ weeksLeft: 16, onTrack: false, suggestedWeeklyHours: 13, exceedsMaxHours: false }), { ...goal, examDate: "2027-04-02" })), { tone: "warn", text: "Kỳ thi còn 16 tuần — nên tăng lên khoảng 13 giờ/tuần (ước tính)." });
check("behind beyond what a week holds: move the exam or the goal", paceAdvice(view(eta({ weeksLeft: 8, onTrack: false, suggestedWeeklyHours: 40, exceedsMaxHours: true }), { ...goal, examDate: "2027-02-05" }))?.text.includes("cân nhắc dời ngày thi hoặc điều chỉnh mục tiêu"), true);

// --- trend and retake ---------------------------------------------------------------

check("trend: none", trendLine(null), null);
check("trend up with weeks to target", trendLine({ sittings: 3, spanWeeks: 12, direction: "UP", bandsPerMonth: 0.2, weeksToTarget: 24 }), "Xu hướng đi lên: khoảng +0.2 band/tháng (ước tính từ 3 lần kiểm tra trong 12 tuần). Nếu giữ đà này, ước tính khoảng 24 tuần nữa chạm mục tiêu.");
check("trend flat and down are labelled and calm", [trendLine({ sittings: 2, spanWeeks: 4, direction: "FLAT", bandsPerMonth: 0, weeksToTarget: null })?.includes("đứng yên"), trendLine({ sittings: 2, spanWeeks: 4, direction: "DOWN", bandsPerMonth: -0.4, weeksToTarget: null })?.includes("dao động")], [true, true]);
check("retake available", retakeLine({ availableNow: true, nextAvailableAt: null }), { available: true, label: "Làm lại bài kiểm tra" });
check("retake locked shows the date", retakeLine({ availableNow: false, nextAvailableAt: "2026-12-25T10:00:00.000Z" }, "UTC"), { available: false, label: "Có thể làm lại từ ngày 25/12/2026" });
check("too-soon message names the date and the rule", retakeTooSoonMessage("2026-12-25T10:00:00.000Z", "UTC"), "Bạn có thể làm lại bài kiểm tra sau ngày 25/12/2026 (14 ngày một lần).");
check("copy never exposes raw ids or enum names", [stateCopy("NO_BASELINE")?.text, CHART_NOTE, RETAKE_CAVEAT].every((text) => !/[A-Z]{3,}_[A-Z]{3,}|p\d\b|qid/.test(text ?? "")), true);
check("chart note says estimate, IELTS table, and no partial-practice band", [CHART_NOTE.includes("ước tính"), CHART_NOTE.includes("bảng điểm IELTS"), CHART_NOTE.includes("Bài luyện từng phần không được quy đổi thành band.")], [true, true, true]);

// --- chart maths ---------------------------------------------------------------------

check("y domain pads half a band and clamps to 0..9", [yDomain([5.5, 6], null), yDomain([0.5], null), yDomain([8.5], null)], [[5, 6.5], [0, 1], [8, 9]]);
check("y domain always includes the target", [yDomain([5.5, 6], 7), yDomain([7.5], 6), yDomain([8], 9)], [[5, 7.5], [5.5, 8], [7.5, 9]]);
check("y domain with nothing to plot", yDomain([], null), [0, 9]);
const x = xScale([0, 10, 40], 10, 110);
check("x is scaled by time, not by index", [x(0), x(10), x(40)], [10, 35, 110]);
check("one moment sits in the middle", xScale([5], 10, 110)(5), 60);
check("target label", targetLabel(7), "Mục tiêu 7.0");

const snap = (overallBand: number, date: string) => ({ date, overallBand, readingBand: overallBand, listeningBand: overallBand });
check("chart summary is text for screen readers", chartSummary({ points: [], baseline: snap(5.5, "2026-10-01T00:00:00.000Z"), current: snap(6, "2026-12-01T00:00:00.000Z"), goal }, "UTC"), "Biểu đồ band ước tính: từ 5.5 ngày 01/10/2026 đến 6.0 ngày 01/12/2026, mục tiêu 7.0.");
check("chart summary with no points", chartSummary({ points: [], baseline: null, current: null, goal: null }), "Chưa có điểm band nào.");

check("chart summary describes full tests when there is no entry test", chartSummary({ points: [{ date: "2026-12-01T00:00:00.000Z", source: "FULL_TEST", skill: "READING", band: 6.5, correct: 27, total: 40, title: "T" }], baseline: null, current: null, goal: null }).includes("1 bài cả đề"), true);
check("the pace warning uses the API cap when given", paceAdvice(view(eta({ weeksLeft: 8, onTrack: false, suggestedWeeklyHours: 40, exceedsMaxHours: true, maxWeeklyHours: 30 }), { ...goal, examDate: "2027-02-05" }))?.text.includes("hơn 30 giờ/tuần"), true);
check("too-soon message uses the cooldown it is given", retakeTooSoonMessage("2026-12-25T10:00:00.000Z", "UTC", 21).includes("(21 ngày một lần)"), true);
check("goal links open the editor, not the test", [stateCopy("NO_GOAL")?.href, stateCopy("REACHED")?.href], ["/placement?goal=1", "/placement?goal=1"]);

// --- entry-test page decisions (cooldown) ----------------------------------------------

check("saving a goal inside the cooldown returns to the result", stepAfterGoalSaved({ hasResult: true, retakeAvailable: false }), "result");
check("an edit-only goal editor always returns to the result, open sitting or not", [stepAfterGoalSaved({ hasResult: true, retakeAvailable: true, editOnly: true }), stepAfterGoalSaved({ hasResult: true, retakeAvailable: false, editOnly: true })], ["result", "result"]);
check("edit-only with no result yet still goes on to the intro", stepAfterGoalSaved({ hasResult: false, retakeAvailable: true, editOnly: true }), "intro");
check("the retake path (not edit-only) still goes to the intro when a sitting is open", stepAfterGoalSaved({ hasResult: true, retakeAvailable: true, editOnly: false }), "intro");
check("saving a goal otherwise goes on to the intro", [stepAfterGoalSaved({ hasResult: true, retakeAvailable: true }), stepAfterGoalSaved({ hasResult: false, retakeAvailable: true })], ["intro", "intro"]);
check("a test may not be started inside the cooldown, but a first test may", [canStartTest({ hasResult: true, retakeAvailable: false }), canStartTest({ hasResult: false, retakeAvailable: false }), canStartTest({ hasResult: true, retakeAvailable: true })], [false, true, true]);
const st = { hasResult: true, hasGoal: true, retakeAvailable: false };
check("?goal=1 opens the editor even in the cooldown; ?retake=1 only when open", [
  entryStep(st, { goal: true, retake: false }),
  entryStep(st, { goal: false, retake: true }),
  entryStep({ ...st, retakeAvailable: true }, { goal: false, retake: true }),
  entryStep({ ...st, hasResult: false }, { goal: false, retake: false }),
  entryStep(st, { goal: false, retake: false }),
], ["goal", "result", "intro", "goal", "result"]);

// --- 400 -> "UTC" retry (stubbed fetch) ------------------------------------------------

const realFetch = globalThis.fetch;
type Call = string;

function stubFetch(statuses: number[], body: unknown): Call[] {
  const calls: Call[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    calls.push(String(input));
    const status = statuses[Math.min(calls.length - 1, statuses.length - 1)];
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  return calls;
}

async function main() {
  const readyBand = { status: "NO_GOAL" } as BandProgress;

  let calls = stubFetch([400, 200], readyBand);
  const retried = await getBandProgress("Mars/Olympus");
  check("band-progress: an unknown zone (400) is retried once with UTC", [calls.length, calls[0].endsWith("tz=Mars%2FOlympus"), calls[1].endsWith("tz=UTC"), retried.ok], [2, true, true, true]);

  calls = stubFetch([200], readyBand);
  await getBandProgress("Asia/Ho_Chi_Minh");
  check("band-progress: a good zone is asked for once", calls.length, 1);

  calls = stubFetch([400], readyBand);
  const stillBad = await getBandProgress("UTC");
  check("band-progress: UTC itself is not retried; a 400 is reported", [calls.length, stillBad.ok === false && stillBad.status], [1, 400]);

  calls = stubFetch([400, 200], { status: "NO_GOAL" });
  const plan = await getStudyPlan("Mars/Olympus");
  check("plan: the same retry with UTC", [calls.length, calls[1].endsWith("tz=UTC"), plan.ok], [2, true, true]);

  calls = stubFetch([500], {});
  const failed = await getBandProgress("Asia/Ho_Chi_Minh");
  check("a server error is not retried", [calls.length, failed.ok === false && failed.status], [1, 500]);

  calls = stubFetch([400, 400], {});
  const response = await fetchWithTimeZone((tz) => `/x?tz=${tz}`, "Mars/Olympus");
  check("two 400s end after one retry", [calls.length, response.status], [2, 400]);

  // --- PLAN-04 ---
  const goal = { targetBand: 6.5, examDate: "2027-03-20", weeklyHours: 6 };
  const short = projectionCopy({ goal, projection: { atExamDate: "2027-03-20", byPlanBand: 6, reachesTarget: false, hoursShortfallPerWeek: 14, byTrendBand: 6.5 } });
  check("projection falls short", short?.lines, [
    "Nếu học đúng kế hoạch 6 giờ/tuần, đến ngày thi 20/03/2027 bạn ước tính đạt band 6.0 — chưa tới mục tiêu 6.5. Cần thêm khoảng 14 giờ/tuần.",
    "Theo tốc độ tiến bộ thực tế của bạn: ước tính band 6.5 vào ngày thi.",
  ]);
  check("projection note", short?.note, "Ước tính theo quy ước khoảng 100 giờ học cho mỗi 0,5 band; không phải cam kết.");
  const reaches = projectionCopy({ goal, projection: { atExamDate: "2027-03-20", byPlanBand: 6.5, reachesTarget: true, hoursShortfallPerWeek: null, byTrendBand: null } });
  check("projection reaches", [reaches?.tone, reaches?.lines], ["ok", ["Nếu học đúng kế hoạch 6 giờ/tuần, đến ngày thi 20/03/2027 bạn ước tính đạt mục tiêu 6.5 ✓."]]);
  check("projection is empty without data", [projectionCopy({ goal, projection: null }), projectionCopy({ goal, projection: undefined })], [null, null]);
  const capped = projectionCopy({ goal, eta: { exceedsMaxHours: true, maxWeeklyHours: 40 }, projection: { atExamDate: "2027-03-20", byPlanBand: 5.5, reachesTarget: false, hoursShortfallPerWeek: 0, byTrendBand: null } });
  check("projection at the hours cap with no shortfall", capped?.lines[1], "Kể cả học tối đa 40 giờ/tuần vẫn chưa kịp đến ngày thi — cân nhắc dời ngày thi hoặc điều chỉnh mục tiêu (ước tính).");
  const nearCap = projectionCopy({ goal, eta: { exceedsMaxHours: true, maxWeeklyHours: 40 }, projection: { atExamDate: "2027-03-20", byPlanBand: 5.5, reachesTarget: false, hoursShortfallPerWeek: 20, byTrendBand: null } });
  check("projection over the cap mentions it", nearCap?.lines[1]?.includes("40 giờ/tuần"), true);
  check("projection over the cap does not say 'need more hours'", nearCap?.lines.some((line) => line.includes("Cần thêm khoảng")), false);
  check("projection over the cap flags a cap warning", [nearCap?.hasCapWarning, short?.hasCapWarning], [true, false]);
  check("axis date without year", formatAxisDate("2027-03-20T00:00:00Z", "UTC", false), "20/03");
  check("axis date with year", formatAxisDate("2027-03-20T00:00:00Z", "UTC", true), "20/03/27");
  check("axis year threshold", AXIS_YEAR_SPAN_DAYS, 370);
  check("projection without cap has no extra line", short?.lines.length, 2);
  check("daily: no attempts", dailyHasData([{ day: "2026-12-18", reading: null, listening: null, readingAttempts: 0, listeningAttempts: 0 }]), false);
  check("daily: with attempts", dailyHasData([{ day: "2026-12-18", reading: 0.5, listening: null, readingAttempts: 1, listeningAttempts: 0 }]), true);
  check("daily empty copy", DAILY_EMPTY, "Làm bài Reading hoặc Listening để thấy tiến bộ theo ngày.");
  check("daily target label", dailyTargetLabel("Reading", 0.675), "Mức cần đạt Reading ≥ 68%");

  globalThis.fetch = realFetch;
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}

void main();
