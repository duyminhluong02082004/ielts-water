// Verifies the catalogue list clients follow the API's `nextCursor` instead of
// stopping at the first page (FIX-01 D2: Writing showed 25 of 40 prompts).
// fetch is mocked with a 40-item (or 130-item) paged API.
//
//   cd apps/web && npm run verify:paged-lists

import { collectAllPages, MAX_LIST_PAGES } from "../src/lib/api/collectAllPages";
import { listListeningTests } from "../src/lib/api/listeningContentClient";
import { listSpeakingMockTests, listSpeakingTopics } from "../src/lib/api/speakingClient";
import { listTutors } from "../src/lib/api/tutorsClient";
import { listWritingTasks } from "../src/lib/api/writingContentClient";
// The mobile helper is plain TypeScript (type-only import of ApiResult), so it is checked here too.
import { collectAllPages as collectAllMobilePages, MAX_LIST_PAGES as MOBILE_MAX_PAGES, pageQuery } from "../../mobile/src/lib/pagedList";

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

const calls: string[] = [];

/** A cursor-paged API over `total` items; cursor = "c<offset>", default page size 25. */
function installPagedApi(total: number, make: (index: number) => Record<string, unknown>) {
  calls.length = 0;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    calls.push(url.pathname + url.search);
    const limit = Number(url.searchParams.get("limit") ?? 25);
    const offset = url.searchParams.get("cursor") ? Number(url.searchParams.get("cursor")!.slice(1)) : 0;
    const items = Array.from({ length: Math.min(limit, total - offset) }, (_, i) => make(offset + i));
    const next = offset + limit < total ? `c${offset + limit}` : null;
    return new Response(JSON.stringify({ items, nextCursor: next }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
}

async function main() {
  // Writing: 40 prompts, API default page of 25 (the reported bug).
  installPagedApi(40, (i) => ({ slug: `w-${i}`, task: i % 2 === 0 ? 1 : 2, title: `Prompt ${i}` }));
  const writing = await listWritingTasks();
  check("writing: all 40 prompts returned", writing.ok && writing.items.length === 40, writing.ok ? String(writing.items.length) : "failed");
  check("writing: asks for limit=100", calls.every((call) => call.includes("limit=100")), calls.join(" | "));

  // 130 prompts: more than one page even at limit=100, so a cursor must be followed.
  installPagedApi(130, (i) => ({ slug: `w-${i}`, task: 1, title: `Prompt ${i}` }));
  const writingMany = await listWritingTasks();
  check("writing: 130 prompts need 2 pages, cursor followed", writingMany.ok && writingMany.items.length === 130 && calls.length === 2 && !calls[0].includes("cursor=") && calls[1].includes("cursor=c100"), calls.join(" | "));
  check("writing: no duplicates", writingMany.ok && new Set(writingMany.items.map((item) => item.slug)).size === 130);

  installPagedApi(40, (i) => ({ slug: `w-${i}`, task: 1, title: `Prompt ${i}` }));
  const writingFiltered = await listWritingTasks({ task: 1, topic: "x" });
  check("writing: filters are kept on every page", writingFiltered.ok && calls.every((call) => call.includes("task=1") && call.includes("topic=x")), calls.join(" | "));

  // Listening: 130 tests = more than one page of 100.
  installPagedApi(130, (i) => ({ slug: `l-${i}`, title: `Test ${i}` }));
  const listening = await listListeningTests();
  check("listening: 130 tests across 2 pages", listening.ok && listening.items.length === 130 && calls.length === 2, `${listening.ok ? listening.items.length : "failed"} / ${calls.length} calls`);

  // Speaking topics (52 seeded) and mock tests.
  installPagedApi(52, (i) => ({ slug: `s-${i}`, title: `Topic ${i}` }));
  const topics = await listSpeakingTopics({ part: 1 });
  check("speaking topics: all 52", topics.ok && topics.data.length === 52, topics.ok ? String(topics.data.length) : "failed");
  installPagedApi(130, (i) => ({ slug: `m-${i}`, title: `Mock ${i}` }));
  const mocks = await listSpeakingMockTests();
  check("speaking mock tests: all 130", mocks.ok && mocks.data.length === 130, mocks.ok ? String(mocks.data.length) : "failed");

  // Failure on a later page is reported, not hidden as a short list.
  let n = 0;
  globalThis.fetch = (async () => {
    n += 1;
    if (n === 2) return new Response("{}", { status: 500 });
    return new Response(JSON.stringify({ items: [{ slug: "a", task: 1 }], nextCursor: "c1" }), { status: 200 });
  }) as typeof fetch;
  const broken = await listWritingTasks();
  check("a failing later page is a failure", !broken.ok);

  // Page bound: a server that never ends cannot loop forever.
  let served = 0;
  const endless = await collectAllPages(async () => {
    served += 1;
    return { ok: true as const, data: { items: [served], nextCursor: "again" } };
  });
  check("page bound stops an endless cursor", served === MAX_LIST_PAGES && endless.ok && endless.data.items.length === MAX_LIST_PAGES && endless.data.nextCursor === "again", `served ${served}`);

  // Mobile pagedList.ts
  {
    const seen: string[] = [];
    const result = await collectAllMobilePages<number>(async (cursor) => {
      seen.push(pageQuery(cursor));
      const offset = cursor ? Number(cursor.slice(1)) : 0;
      return { ok: true, status: 200, data: { items: Array.from({ length: Math.min(100, 230 - offset) }, (_, i) => offset + i), nextCursor: offset + 100 < 230 ? `c${offset + 100}` : null } };
    });
    check("mobile: 230 items over 3 pages, limit=100 and cursor followed", result.ok && result.data.items.length === 230 && seen.length === 3 && seen[0] === "limit=100" && seen[1] === "limit=100&cursor=c100", seen.join(" | "));
    const failing = await collectAllMobilePages<number>(async (cursor) =>
      cursor ? { ok: false, failure: { kind: "network" } as never } : { ok: true, status: 200, data: { items: [1], nextCursor: "c1" } },
    );
    check("mobile: a failing later page is a failure", !failing.ok);
    let served = 0;
    const endless = await collectAllMobilePages<number>(async () => {
      served += 1;
      return { ok: true, status: 200, data: { items: [served], nextCursor: "again" } };
    });
    check("mobile: page bound stops an endless cursor", served === MOBILE_MAX_PAGES && endless.ok && endless.data.nextCursor === "again");
  }

  // Tutors: offset-paged (24 a page), all pages read.
  calls.length = 0;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    calls.push(url.search);
    const page = Number(url.searchParams.get("page") ?? 1);
    const items = Array.from({ length: Math.min(24, 50 - (page - 1) * 24) }, (_, i) => ({ id: `t-${(page - 1) * 24 + i}` }));
    return new Response(JSON.stringify({ page, pageSize: 24, total: 50, items }), { status: 200 });
  }) as typeof fetch;
  const tutors = await listTutors({});
  check("tutors: all 50 across 3 pages", tutors.ok && tutors.data.items.length === 50 && calls.length === 3, `${tutors.ok ? tutors.data.items.length : "failed"} / ${calls.length}`);

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail === 0 ? 0 : 1);
}

void main();
