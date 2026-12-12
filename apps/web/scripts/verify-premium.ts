// Verifies the pure helpers and the browser client behind Premium (PREM-01).
//
//   cd apps/web && npm run verify:premium

import { getMyPlan, getPlans, isSafeRedirect, requestCoach, startCheckout, type CapsTable } from "../src/lib/api/premiumClient";
import { COACH_FAILURE_TEXT, comparisonRows, formatDate, formatPrice, limitMessage, planStatusLine, returnState, upgradeLabel } from "../src/lib/premium/premiumLabels";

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

const FREE: CapsTable = { READING_EXPLANATION: 5, LISTENING_EXPLANATION: 5, TUTOR_MESSAGE: 10, WRITING_ASSESSMENT: 1, SPEAKING_ASSESSMENT: 1, PARAPHRASE_MAP: 3, SENTENCE_UPGRADE: 5, EXAMINER_FOLLOW_UP: 6, AI_COACH: 0 };
const PREMIUM: CapsTable = { READING_EXPLANATION: 30, LISTENING_EXPLANATION: 30, TUTOR_MESSAGE: 40, WRITING_ASSESSMENT: 10, SPEAKING_ASSESSMENT: 10, PARAPHRASE_MAP: 40, SENTENCE_UPGRADE: 30, EXAMINER_FOLLOW_UP: 40, AI_COACH: 3 };
const CAPS = { free: FREE, premium: PREMIUM };

// --- wording -------------------------------------------------------------------------

check("price", [formatPrice(10_000), formatPrice(999), formatPrice(1_250_000)], ["10.000đ", "999đ", "1.250.000đ"]);
check("date in Vietnam time", [formatDate("2027-01-10T00:00:00.000Z"), formatDate("2026-12-31T20:00:00.000Z"), formatDate("nonsense")], ["10/01/2027", "01/01/2027", ""]);
check("status line, three tiers", [planStatusLine({ tier: "FREE", premiumUntil: null }), planStatusLine({ tier: "PREMIUM", premiumUntil: "2027-01-10T00:00:00.000Z" }), planStatusLine({ tier: "STAFF", premiumUntil: null })], ["Gói Miễn phí", "Premium · hết hạn 10/01/2027", "Nhân viên – đã gồm Premium"]);
check("status line, no plan yet", planStatusLine(null), "");
check("upgrade label", upgradeLabel(10_000, 30), "Nâng cấp Premium – 10.000đ/30 ngày");

const rows = comparisonRows(CAPS);
check("comparison has a row per feature", rows.length, 9);
check("comparison cells come from the API numbers", [rows[0].free, rows[0].premium, rows[3].free, rows[3].premium], ["5 lượt/ngày", "30 lượt/ngày", "1 bài/ngày", "10 bài/ngày"]);
check("the coach row says Free has none", rows.find((row) => row.feature === "AI_COACH")?.free, "Không có");
check("a different table gives different cells", comparisonRows({ free: { ...FREE, TUTOR_MESSAGE: 7 }, premium: PREMIUM }).find((row) => row.feature === "TUTOR_MESSAGE")?.free, "7 tin nhắn/ngày");

const price = { priceVnd: 10_000, days: 30 };
check("limit message offers the upgrade to FREE only", [limitMessage("TUTOR_MESSAGE", "FREE", CAPS, price).cta, limitMessage("TUTOR_MESSAGE", "PREMIUM", CAPS, price).cta, limitMessage("TUTOR_MESSAGE", "STAFF", CAPS, price).cta], ["Nâng cấp Premium – 10.000đ/30 ngày", null, null]);
check("limit message numbers", limitMessage("TUTOR_MESSAGE", "FREE", CAPS, price).text, "Gói Miễn phí có 10 tin nhắn/ngày cho tính năng này. Premium có 40 tin nhắn/ngày.");
check("limit message for Premium has no sales talk", limitMessage("WRITING_ASSESSMENT", "PREMIUM", CAPS, price).text, "Bạn đã dùng hết 10 bài hôm nay. Hãy quay lại vào ngày mai nhé.");

// --- the return address: never "active" ----------------------------------------------

check("cancelled return", [returnState(new URLSearchParams("cancel=true&status=CANCELLED&orderCode=1")), returnState({ status: "cancelled" })], ["cancelled", "cancelled"]);
check("paid return only means waiting", [returnState(new URLSearchParams("code=00&id=abc&cancel=false&status=PAID&orderCode=1234")), returnState({ orderCode: "1" })], ["confirming", "confirming"]);
check("a clean address says nothing", [returnState(new URLSearchParams("")), returnState({})], ["none", "none"]);
const everyState = new Set([returnState(new URLSearchParams("status=PAID")), returnState(new URLSearchParams("cancel=true")), returnState(new URLSearchParams(""))]);
check("no address ever produces an active state", [...everyState].includes("active" as never), false);

check("only https redirects are followed", [isSafeRedirect("https://pay.payos.vn/web/1"), isSafeRedirect("http://pay.payos.vn/web/1"), isSafeRedirect("javascript:alert(1)"), isSafeRedirect(null), isSafeRedirect("not a url")], [true, false, false, false, false]);
check("coach messages exist for every failure", Object.keys(COACH_FAILURE_TEXT).sort(), ["ai_unavailable", "busy", "daily_limit", "failed", "in_progress", "network", "no_goal", "not_authenticated", "premium_required"]);

// --- the client, against a stubbed fetch ---------------------------------------------

type Stub = { status: number; body: unknown };

async function withFetch<T>(stub: Stub | "throw", run: (calls: { url: string; init?: RequestInit }[]) => Promise<T>): Promise<T> {
  const calls: { url: string; init?: RequestInit }[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    if (stub === "throw") throw new Error("offline");
    return { ok: stub.status >= 200 && stub.status < 300, status: stub.status, json: async () => stub.body } as Response;
  }) as typeof fetch;
  try {
    return await run(calls);
  } finally {
    globalThis.fetch = original;
  }
}

const error = (status: number, code: string): Stub => ({ status, body: { error: { code, message: "x" } } });

async function main() {
  check("plans are read as given", await withFetch({ status: 200, body: { plan: { code: "PREMIUM_30D", priceVnd: 10_000, days: 30 }, purchasable: true, caps: CAPS } }, () => getPlans()), { ok: true, data: { plan: { code: "PREMIUM_30D", priceVnd: 10_000, days: 30 }, purchasable: true, caps: CAPS } });
  check("401 on my plan", await withFetch({ status: 401, body: {} }, () => getMyPlan()), { ok: false, failure: "not_authenticated" });
  check("network failure", await withFetch("throw", () => getMyPlan()), { ok: false, failure: "network" });

  for (const [stub, failure] of [
    [error(409, "PREMIUM_INCLUDED"), "included"],
    [error(409, "PREMIUM_MAX_AHEAD"), "max_ahead"],
    [error(429, "CHECKOUT_LIMIT"), "too_many"],
    [error(503, "PAYMENTS_UNAVAILABLE"), "unavailable"],
    [error(500, "WHATEVER"), "unexpected"],
    [{ status: 401, body: {} }, "not_authenticated"],
  ] as [Stub, string][]) {
    check(`checkout ${stub.status} ${JSON.stringify((stub.body as { error?: { code?: string } }).error?.code ?? null)} -> ${failure}`, await withFetch(stub, () => startCheckout(() => undefined)), { ok: false, failure });
  }

  const visited: string[] = [];
  const opened = await withFetch({ status: 201, body: { redirectUrl: "https://pay.payos.vn/web/1", amountVnd: 10_000, days: 30, expiresAt: "2026-12-11T10:15:00.000Z" } }, async (calls) => {
    const result = await startCheckout((url) => visited.push(url));
    return { result, call: calls[0] };
  });
  check("checkout goes to the payment page", visited, ["https://pay.payos.vn/web/1"]);
  check("checkout sends no user and no amount", [opened.call.init?.method, opened.call.init?.body], ["POST", "{}"]);
  const refused: string[] = [];
  check("a non-https address is not followed", [await withFetch({ status: 201, body: { redirectUrl: "http://evil.test/", amountVnd: 10_000, days: 30, expiresAt: "x" } }, () => startCheckout((url) => refused.push(url))), refused], [{ ok: false, failure: "unexpected" }, []]);

  check("coach: premium required", await withFetch(error(403, "PREMIUM_REQUIRED"), () => requestCoach("UTC")), { ok: false, failure: "premium_required" });
  check("coach: daily limit", await withFetch(error(429, "AI_DAILY_LIMIT"), () => requestCoach("UTC")), { ok: false, failure: "daily_limit" });
  check("coach: already being written", await withFetch(error(409, "COACH_IN_PROGRESS"), () => requestCoach("UTC")), { ok: false, failure: "in_progress" });
  check("coach: busy and off", [await withFetch(error(503, "AI_BUSY"), () => requestCoach("UTC")), await withFetch(error(503, "AI_NOT_CONFIGURED"), () => requestCoach("UTC"))], [{ ok: false, failure: "busy" }, { ok: false, failure: "ai_unavailable" }]);

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}

void main();
