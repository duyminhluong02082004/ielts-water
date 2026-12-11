// Verifies the pure helpers behind the entry test pages (PLAN-01).
//
//   cd apps/web && npm run verify:placement

import { countAnswered, daysUntil, formatBand, formatCountdown, formatExamDate, gapMessage, localToday, percent, questionTypeLabel, secondsLeft, TARGET_BAND_OPTIONS } from "../src/lib/placement/placementLabels";
import { isAllowedWhileGated, shouldRedirectToPlacement } from "../src/lib/placement/placementGate";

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

check("target bands run 4.0 to 9.0 in halves", [TARGET_BAND_OPTIONS[0], TARGET_BAND_OPTIONS.at(-1), TARGET_BAND_OPTIONS.length], [4, 9, 11]);
check("band is shown with one decimal", [formatBand(6), formatBand(6.5)], ["6.0", "6.5"]);
check("countdown formats mm:ss", [formatCountdown(1200), formatCountdown(247), formatCountdown(-3)], ["20:00", "04:07", "00:00"]);
check("seconds left never goes negative", [secondsLeft(10_000, 4_000), secondsLeft(10_000, 12_000)], [6, 0]);
check("answered ignores blanks", countAnswered({ "1": "TRUE", "2": "  ", "3": "" }), 1);
check("exam date shown day first", formatExamDate("2027-03-05"), "05/03/2027");
check("days until the exam", [daysUntil("2027-03-05", "2027-03-01"), daysUntil("2027-03-01", "2027-03-01"), daysUntil("2027-02-27", "2027-03-01")], [4, 0, -2]);
check("local today is padded", localToday(new Date(2027, 2, 5)), "2027-03-05");
check("gap message: below, at, above target", [gapMessage(7, 5.5).includes("1.5 band"), gapMessage(6, 6).includes("chạm mục tiêu"), gapMessage(6, 7).includes("vượt mục tiêu")], [true, true, true]);
check("percent", [percent(1, 3), percent(0, 0)], [33, 0]);
check("unknown question types fall back to readable text", [questionTypeLabel("SHORT_ANSWER"), questionTypeLabel("NEW_TYPE")], ["Short Answer", "new type"]);

check("gate: auth, legal and account pages stay open", ["/placement", "/login", "/register", "/verify-email", "/forgot-password", "/reset-password", "/terms", "/privacy", "/ai-policy", "/appeal", "/account", "/settings", "/settings/security"].map((path) => isAllowedWhileGated(path)).every(Boolean), true);
check("gate: learning pages are closed", ["/", "/reading", "/progress", "/placement-fake", "/accounts", "/vocabulary"].map((path) => isAllowedWhileGated(path)), [false, false, false, false, false, false]);
check("gate: only learners without a result are redirected", [
  shouldRedirectToPlacement({ role: "LEARNER", placementRequired: true }, "/"),
  shouldRedirectToPlacement({ role: "LEARNER", placementRequired: true }, "/placement"),
  shouldRedirectToPlacement({ role: "LEARNER", placementRequired: false }, "/"),
  shouldRedirectToPlacement({ role: "LEARNER" }, "/"),
  shouldRedirectToPlacement({ role: "ADMIN", placementRequired: true }, "/"),
  shouldRedirectToPlacement({ role: "TEACHER", placementRequired: false }, "/"),
], [true, false, false, false, false, false]);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
