// Verifies the entry-test gate and flow, the goal form rules, the plan-link mapping and the Premium / AI-cap rules
// behind MOB-19 (src/lib/learnerRules.ts and src/lib/premiumRules.ts). Self-contained: no React Native or Expo
// imports. Run with Node's type stripping:
//   cd apps/mobile && npm run verify:learner

import {
  GATE_ALLOWED_SEGMENTS,
  canStartTest,
  daysUntil,
  entryStep,
  examDateInputOf,
  gapMessage,
  isHeldAtPlacement,
  maskDateInput,
  parseExamDateInput,
  planItemRoute,
  placementSubmitFailure,
  retakeLine,
  retakeTooSoonMessage,
  shouldRedirectToPlacement,
  stateCopy,
  stepAfterGoalSaved,
  validateGoalInput,
} from "../src/lib/learnerRules.ts";
import {
  aiLimitOf,
  aiLimitText,
  checkoutFailureOf,
  coachFailureOf,
  formatPrice,
  isRateLimited,
  isSafeRedirect,
  otherLimitText,
  planStatusLine,
  premiumActivated,
  shouldResumeWaiting,
  activationAfterLoad,
  AWAITING_GRACE_MS,
} from "../src/lib/premiumRules.ts";

let fail = 0;
function check(name: string, ok: boolean, detail = "") {
  if (!ok) fail += 1;
  console.log(`  ${ok ? "ok  " : "FAIL"}  ${name}${!ok && detail ? ` — ${detail}` : ""}`);
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// ---- the gate ---------------------------------------------------------------------------------------------------
const owing = { role: "LEARNER", placementRequired: true };
check("a LEARNER who owes the test is held", isHeldAtPlacement(owing));
check("a LEARNER who did the test is not held", !isHeldAtPlacement({ role: "LEARNER", placementRequired: false }));
check("an account without the flag is not held", !isHeldAtPlacement({ role: "LEARNER" }));
for (const role of ["TEACHER", "MODERATOR", "ADMIN"]) check(`${role} is never held`, !isHeldAtPlacement({ role, placementRequired: true }));
check("held learner is sent away from the tabs", shouldRedirectToPlacement(owing, ["(tabs)"]));
check("held learner is sent away from a deep link", shouldRedirectToPlacement(owing, ["reading", "[slug]"]));
check("held learner is sent away from Premium", shouldRedirectToPlacement(owing, ["premium"]));
check("held learner is sent away before the first route is known", shouldRedirectToPlacement(owing, []));
for (const segment of GATE_ALLOWED_SEGMENTS) check(`held learner may stay on "${segment}"`, !shouldRedirectToPlacement(owing, [segment]));
check("the allowed screens are the test, settings and sign-in", same([...GATE_ALLOWED_SEGMENTS].sort(), ["(auth)", "placement", "settings"]));
check("staff are never redirected", !shouldRedirectToPlacement({ role: "ADMIN", placementRequired: true }, ["(tabs)"]));
check("a learner who did the test is never redirected", !shouldRedirectToPlacement({ role: "LEARNER", placementRequired: false }, ["(tabs)"]));

// ---- the flow ---------------------------------------------------------------------------------------------------
check("first sitting: saving the goal leads to the intro", stepAfterGoalSaved({ hasResult: false, retakeAvailable: true }) === "intro");
check("edit-only goal returns to the result", stepAfterGoalSaved({ hasResult: true, retakeAvailable: true, editOnly: true }) === "result");
check("a result inside the cooldown returns to the result", stepAfterGoalSaved({ hasResult: true, retakeAvailable: false }) === "result");
check("a result with a sitting open goes on to the intro", stepAfterGoalSaved({ hasResult: true, retakeAvailable: true }) === "intro");
check("no result: a test can start", canStartTest({ hasResult: false, retakeAvailable: false }));
check("result and cooldown: no test", !canStartTest({ hasResult: true, retakeAvailable: false }));
check("result and sitting open: a test can start", canStartTest({ hasResult: true, retakeAvailable: true }));
check("no result: the entry is the goal", entryStep({ hasResult: false, retakeAvailable: true, hasGoal: false }, { goal: false, retake: true }) === "goal");
check("?goal=1 opens the goal editor", entryStep({ hasResult: true, retakeAvailable: false, hasGoal: true }, { goal: true, retake: false }) === "goal");
check("?retake=1 opens the intro when a sitting is open", entryStep({ hasResult: true, retakeAvailable: true, hasGoal: true }, { goal: false, retake: true }) === "intro");
check("?retake=1 inside the cooldown stays on the result", entryStep({ hasResult: true, retakeAvailable: false, hasGoal: true }, { goal: false, retake: true }) === "result");
check("?retake=1 without a goal stays on the result", entryStep({ hasResult: true, retakeAvailable: true, hasGoal: false }, { goal: false, retake: true }) === "result");
check("plain entry with a result shows the result", entryStep({ hasResult: true, retakeAvailable: true, hasGoal: true }, { goal: false, retake: false }) === "result");

// ---- the exam date field ------------------------------------------------------------------------------------------
check("15/03/2027 parses", parseExamDateInput("15/03/2027") === "2027-03-15");
check("29/02/2028 (leap year) parses", parseExamDateInput("29/02/2028") === "2028-02-29");
check("31/02/2027 is rejected", parseExamDateInput("31/02/2027") === null);
check("29/02/2027 is rejected", parseExamDateInput("29/02/2027") === null);
check("31/04/2027 is rejected", parseExamDateInput("31/04/2027") === null);
check("a wrong shape is rejected", parseExamDateInput("2027-03-15") === null && parseExamDateInput("1/3/2027") === null && parseExamDateInput("") === null);
check("saved date shows day first", examDateInputOf("2027-03-15") === "15/03/2027" && examDateInputOf(null) === "");
check("typing digits inserts the slashes", maskDateInput("15032027") === "15/03/2027" && maskDateInput("1503") === "15/03" && maskDateInput("15/03/20xx27") === "15/03/2027");
check("days until an exam date", daysUntil("2027-03-15", "2027-03-05") === 10);

const TODAY = "2026-12-12";
const ok = (input: { targetBand: number | null; examDateText: string; weeklyHoursText: string }) => validateGoalInput(input, TODAY);
const good = ok({ targetBand: 7, examDateText: "15/03/2027", weeklyHoursText: "6" });
check("a good goal is accepted and converted", good.ok && same(good.value, { targetBand: 7, examDate: "2027-03-15", weeklyHours: 6 }));
const noDate = ok({ targetBand: 6.5, examDateText: "", weeklyHoursText: "10" });
check("the exam date is optional", noDate.ok && noDate.value.examDate === null);
const noBand = ok({ targetBand: null, examDateText: "", weeklyHoursText: "10" });
check("the band is required", !noBand.ok && Boolean(noBand.errors.targetBand));
const offBand = ok({ targetBand: 7.25, examDateText: "", weeklyHoursText: "10" });
check("a band off the half-point grid is rejected", !offBand.ok && Boolean(offBand.errors.targetBand));
for (const hours of ["", "0", "41", "2.5", "abc"]) {
  const result = ok({ targetBand: 7, examDateText: "", weeklyHoursText: hours });
  check(`weekly hours "${hours}" is rejected`, !result.ok && Boolean(result.errors.weeklyHours));
}
check("weekly hours 1 and 40 are accepted", ok({ targetBand: 7, examDateText: "", weeklyHoursText: "1" }).ok && ok({ targetBand: 7, examDateText: "", weeklyHoursText: "40" }).ok);
const past = ok({ targetBand: 7, examDateText: "11/12/2026", weeklyHoursText: "6" });
check("a past exam date is rejected", !past.ok && past.errors.examDate === "Ngày thi không thể ở quá khứ.");
check("today is accepted", ok({ targetBand: 7, examDateText: "12/12/2026", weeklyHoursText: "6" }).ok);
const impossible = ok({ targetBand: 7, examDateText: "31/02/2027", weeklyHoursText: "6" });
check("an impossible date is rejected with the format message", !impossible.ok && impossible.errors.examDate === "Ngày thi chưa đúng dạng dd/mm/yyyy.");
const far = ok({ targetBand: 7, examDateText: "13/12/2031", weeklyHoursText: "6" });
check("a date beyond five years is rejected", !far.ok && far.errors.examDate === "Ngày thi chỉ được trong vòng 5 năm tới.");
check("a date exactly five years ahead is accepted", ok({ targetBand: 7, examDateText: "12/12/2031", weeklyHoursText: "6" }).ok);

// ---- plan links -> app screens ----------------------------------------------------------------------------------
check("/placement", same(planItemRoute("/placement"), { pathname: "/placement" }));
check("reading start", same(planItemRoute("/reading/full-test-1/start"), { pathname: "/reading/[slug]", params: { slug: "full-test-1" } }));
check("reading start with scope", same(planItemRoute("/reading/passage-3/start?scope=type:TRUE_FALSE_NOT_GIVEN"), { pathname: "/reading/[slug]", params: { slug: "passage-3" } }));
check("reading slug is decoded", same(planItemRoute("/reading/a%20b/start"), { pathname: "/reading/[slug]", params: { slug: "a b" } }));
check("reading with a type -> the Reading list", same(planItemRoute("/reading?type=MATCHING_HEADINGS"), { pathname: "/reading" }));
check("/reading", same(planItemRoute("/reading"), { pathname: "/reading" }));
check("listening section", same(planItemRoute("/listening/cam-18-test-1/exam?section=3"), { pathname: "/listening/[slug]", params: { slug: "cam-18-test-1", section: "3" } }));
check("listening without a section", same(planItemRoute("/listening/cam-18-test-1/exam"), { pathname: "/listening/[slug]", params: { slug: "cam-18-test-1" } }));
check("listening with a non-numeric section", same(planItemRoute("/listening/x/exam?section=abc"), { pathname: "/listening/[slug]", params: { slug: "x" } }));
check("listening with a type -> the Listening list", same(planItemRoute("/listening?type=MULTIPLE_CHOICE"), { pathname: "/listening" }));
check("/listening", same(planItemRoute("/listening"), { pathname: "/listening" }));
check("/writing and /speaking", same(planItemRoute("/writing"), { pathname: "/writing" }) && same(planItemRoute("/speaking"), { pathname: "/speaking" }));
check("an unknown link opens Practice", same(planItemRoute("/vocabulary/foo"), { pathname: "/practice" }) && same(planItemRoute(""), { pathname: "/practice" }));

// ---- band progress and retake wording -----------------------------------------------------------------------------
check("NO_GOAL leads to the goal editor", same(stateCopy("NO_GOAL")?.route, { pathname: "/placement", params: { goal: "1" } }));
check("NO_BASELINE leads to the test", same(stateCopy("NO_BASELINE")?.route, { pathname: "/placement" }));
check("ESTIMATE has no state copy", stateCopy("ESTIMATE") === null);
check("retake available", retakeLine({ availableNow: true, nextAvailableAt: null }).available);
check("retake locked shows the date", !retakeLine({ availableNow: false, nextAvailableAt: "2026-12-26T05:00:00.000Z" }, "UTC").available && retakeLine({ availableNow: false, nextAvailableAt: "2026-12-26T05:00:00.000Z" }, "UTC").label.endsWith("26/12/2026"));
check("retake-too-soon message with a date", retakeTooSoonMessage("2026-12-26T05:00:00.000Z", "UTC", 14) === "Bạn có thể làm lại bài kiểm tra sau ngày 26/12/2026 (14 ngày một lần).");
check("retake-too-soon message without a date", retakeTooSoonMessage(undefined, undefined, 14).includes("14 ngày"));
check("gap message", gapMessage(7, 6).includes("1.0 band"));
check("submit failure: too soon carries the date", same(placementSubmitFailure({ kind: "http", status: 429, code: "PLACEMENT_RETAKE_TOO_SOON", details: { nextAvailableAt: "2026-12-26T05:00:00.000Z", cooldownDays: 14 } }), { kind: "too_soon", nextAvailableAt: "2026-12-26T05:00:00.000Z", cooldownDays: 14 }));
check("submit failure: daily limit", placementSubmitFailure({ kind: "http", status: 429, code: "PLACEMENT_LIMIT_REACHED" }).kind === "limit");
check("submit failure: anything else", placementSubmitFailure({ kind: "network" }).kind === "other" && placementSubmitFailure({ kind: "http", status: 500, code: null }).kind === "other");

// ---- the AI daily cap ---------------------------------------------------------------------------------------------
const cap = (details: Record<string, unknown> | undefined, status = 429, code: string | null = "AI_DAILY_LIMIT") => aiLimitOf({ kind: "http", status, code, details });
const freeCap = cap({ feature: "WRITING_ASSESSMENT", limit: 3, tier: "FREE", upgradable: true, upgradeUrl: "/premium" });
check("AI_DAILY_LIMIT is the cap", freeCap !== null && freeCap.feature === "WRITING_ASSESSMENT" && freeCap.limit === 3 && freeCap.upgradable);
check("RATE_LIMITED 429 is NOT the cap", cap({ retryAfterSeconds: 5 }, 429, "RATE_LIMITED") === null);
check("an unknown 429 is NOT the cap", cap(undefined, 429, null) === null);
check("a 5xx with the cap code is NOT the cap", cap({}, 503, "AI_DAILY_LIMIT") === null);
check("a network failure is NOT the cap", aiLimitOf({ kind: "network" }) === null);
check("a cap without details reads defensively", same(cap(undefined), { feature: null, limit: null, tier: null, upgradable: false }));
check("garbage details read defensively", same(cap({ feature: 5, limit: "x", tier: {}, upgradable: "yes" }), { feature: null, limit: null, tier: null, upgradable: false }));
check("Free text offers Premium and its cap", aiLimitText(freeCap!, 20) === "Bạn đã dùng hết 3 bài miễn phí hôm nay cho chấm bài Writing bằng AI. Nâng cấp Premium để có 20 bài mỗi ngày.");
check("Free text without the Premium cap still offers Premium", aiLimitText(freeCap!, null).includes("Nâng cấp Premium"));
const paidCap = cap({ feature: "TUTOR_MESSAGE", limit: 100, tier: "PREMIUM", upgradable: false, upgradeUrl: null });
check("Premium text has no upsell", aiLimitText(paidCap!) === "Bạn đã dùng hết 100 tin nhắn hôm nay. Hãy quay lại vào ngày mai nhé.");
check("a cap without details has a plain text", aiLimitText(cap(undefined)!) === "Hôm nay bạn đã dùng hết lượt AI. Hãy quay lại vào ngày mai nhé.");
check("RATE_LIMITED is recognised and has its own text", isRateLimited({ kind: "http", status: 429, code: "RATE_LIMITED" }) && otherLimitText({ kind: "http", status: 429, code: "RATE_LIMITED" }) === "Bạn thao tác hơi nhanh. Đợi vài giây rồi thử lại nhé.");
check("an unknown 429 gets the generic text", otherLimitText({ kind: "http", status: 429, code: null }) === "Hệ thống đang bận. Hãy thử lại sau ít phút.");
check("the cap and other statuses get no other-limit text", otherLimitText({ kind: "http", status: 429, code: "AI_DAILY_LIMIT" }) === null && otherLimitText({ kind: "http", status: 500, code: null }) === null && otherLimitText({ kind: "network" }) === null);

// ---- Premium ----------------------------------------------------------------------------------------------------
check("price format", formatPrice(10000) === "10.000đ" && formatPrice(1250000) === "1.250.000đ" && formatPrice(0) === "0đ");
check("only https is followed", isSafeRedirect("https://pay.payos.vn/web/abc") && !isSafeRedirect("http://pay.payos.vn/x") && !isSafeRedirect("javascript:alert(1)") && !isSafeRedirect("intent://x") && !isSafeRedirect(undefined) && !isSafeRedirect("https://"));
check("Free -> Premium is activated by the tier", premiumActivated({ tier: "FREE", until: null }, { tier: "PREMIUM", premiumUntil: "2027-01-12T00:00:00.000Z" }));
check("still Free is not activated", !premiumActivated({ tier: "FREE", until: null }, { tier: "FREE", premiumUntil: null }));
check("a renewal needs the expiry to move on", !premiumActivated({ tier: "PREMIUM", until: "2027-01-12T00:00:00.000Z" }, { tier: "PREMIUM", premiumUntil: "2027-01-12T00:00:00.000Z" }) && premiumActivated({ tier: "PREMIUM", until: "2027-01-12T00:00:00.000Z" }, { tier: "PREMIUM", premiumUntil: "2027-02-11T00:00:00.000Z" }));
check("without a baseline nothing counts as activated (a renewing Premium learner)", !premiumActivated(null, { tier: "PREMIUM", premiumUntil: "2027-01-12T00:00:00.000Z" }) && !premiumActivated(null, { tier: "FREE", premiumUntil: null }));
check("STAFF is not an activation", !premiumActivated({ tier: "FREE", until: null }, { tier: "STAFF", premiumUntil: null }));
check("plan status line", planStatusLine({ tier: "FREE", premiumUntil: null }) === "Gói Miễn phí" && planStatusLine({ tier: "STAFF", premiumUntil: null }) === "Nhân viên – đã gồm Premium" && planStatusLine({ tier: "PREMIUM", premiumUntil: "2027-01-12T00:00:00.000Z" }) === "Premium · hết hạn 12/01/2027");
check("checkout failures", checkoutFailureOf({ kind: "http", status: 409, code: "PREMIUM_INCLUDED" }) === "included" && checkoutFailureOf({ kind: "http", status: 409, code: "PREMIUM_MAX_AHEAD" }) === "max_ahead" && checkoutFailureOf({ kind: "http", status: 429, code: "CHECKOUT_LIMIT" }) === "too_many" && checkoutFailureOf({ kind: "http", status: 503, code: "PAYMENTS_UNAVAILABLE" }) === "unavailable" && checkoutFailureOf({ kind: "network" }) === "network" && checkoutFailureOf({ kind: "http", status: 500, code: null }) === "unexpected");
check("coach failures", coachFailureOf({ kind: "http", status: 403, code: "PREMIUM_REQUIRED" }) === "premium_required" && coachFailureOf({ kind: "http", status: 429, code: "AI_DAILY_LIMIT" }) === "daily_limit" && coachFailureOf({ kind: "http", status: 503, code: "AI_NOT_CONFIGURED" }) === "ai_unavailable" && coachFailureOf({ kind: "http", status: 503, code: "AI_BUSY" }) === "busy" && coachFailureOf({ kind: "http", status: 409, code: "COACH_IN_PROGRESS" }) === "in_progress" && coachFailureOf({ kind: "http", status: 409, code: "NO_GOAL" }) === "no_goal" && coachFailureOf({ kind: "http", status: 502, code: "AI_FAILED" }) === "failed" && coachFailureOf({ kind: "network" }) === "network");

// ---- waiting for a payment ----------------------------------------------------------------------------------------
const NOW = 1_800_000_000_000;
const before = { tier: "FREE" as const, until: null };
check("no payment started: no wait", !shouldResumeWaiting(null, NOW));
check("a fresh payment resumes the wait", shouldResumeWaiting({ before, accountId: null, expiresAt: NOW + 600_000, settled: false }, NOW));
check("a payment whose link is not known yet resumes the wait", shouldResumeWaiting({ before, accountId: null, expiresAt: null, settled: false }, NOW));
check("a link just expired still resumes (the webhook may be late)", shouldResumeWaiting({ before, accountId: null, expiresAt: NOW - 60_000, settled: false }, NOW));
check("a link expired long ago does not start a wait", !shouldResumeWaiting({ before, accountId: null, expiresAt: NOW - AWAITING_GRACE_MS - 1, settled: false }, NOW));
check("a wait that already ran its window does not restart on its own", !shouldResumeWaiting({ before, accountId: null, expiresAt: NOW + 600_000, settled: true }, NOW));

// ---- a payment confirmed after the wait ran out ---------------------------------------------------------------------
const mk = (beforePlan: { tier: "FREE" | "PREMIUM"; until: string | null } | null, accountId: string | null = "u1") => (beforePlan ? { before: beforePlan, accountId, expiresAt: null, settled: true } : null);
const nowPremium = { tier: "PREMIUM" as const, premiumUntil: "2027-01-12T00:00:00.000Z" };
check("settled + server PREMIUM (from FREE) -> activated", activationAfterLoad(mk({ tier: "FREE", until: null }), nowPremium, "u1"));
check("settled + renewal with a later expiry -> activated", activationAfterLoad(mk({ tier: "PREMIUM", until: "2026-12-20T00:00:00.000Z" }), nowPremium, "u1"));
check("settled + renewal, expiry unchanged -> stays late", !activationAfterLoad(mk({ tier: "PREMIUM", until: "2027-01-12T00:00:00.000Z" }), nowPremium, "u1"));
check("settled + still Free -> stays late", !activationAfterLoad(mk({ tier: "FREE", until: null }), { tier: "FREE", premiumUntil: null }, "u1"));
check("nothing remembered -> never activated", !activationAfterLoad(null, nowPremium, "u1"));
check("another account's payment is ignored", !activationAfterLoad(mk({ tier: "FREE", until: null }, "u1"), nowPremium, "u2"));
check("a payment with no account id still counts", activationAfterLoad(mk({ tier: "FREE", until: null }, null), nowPremium, "u2"));

process.exitCode = fail === 0 ? 0 : 1;
