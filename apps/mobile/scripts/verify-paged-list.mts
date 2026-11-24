// Verifies src/lib/pagedList.ts follows the API's nextCursor. Self-contained:
// no React Native or Expo imports. Run with Node's type stripping:
//   cd apps/mobile && npm run verify:paged-list

import { collectAllPages, MAX_LIST_PAGES, pageQuery } from "../src/lib/pagedList.ts";

let fail = 0;
function check(name: string, ok: boolean, detail = "") {
  if (!ok) fail += 1;
  console.log(`  ${ok ? "ok  " : "FAIL"}  ${name}${!ok && detail ? ` — ${detail}` : ""}`);
}

const seen: string[] = [];
const result = await collectAllPages<number, string>(async (cursor) => {
  seen.push(pageQuery(cursor));
  const offset = cursor ? Number(cursor.slice(1)) : 0;
  return {
    ok: true,
    status: 200,
    data: { items: Array.from({ length: Math.min(100, 230 - offset) }, (_, i) => offset + i), nextCursor: offset + 100 < 230 ? `c${offset + 100}` : null },
  };
});
check("230 items over 3 pages, limit=100 and cursor followed", result.ok && result.data.items.length === 230 && result.data.nextCursor === null && seen.length === 3 && seen[0] === "limit=100" && seen[1] === "limit=100&cursor=c100", seen.join(" | "));

const failing = await collectAllPages<number, string>(async (cursor) => (cursor ? { ok: false, failure: "network" } : { ok: true, status: 200, data: { items: [1], nextCursor: "c1" } }));
check("a failing later page is a failure", !failing.ok && failing.failure === "network");

let served = 0;
const endless = await collectAllPages<number, string>(async () => {
  served += 1;
  return { ok: true, status: 200, data: { items: [served], nextCursor: "again" } };
});
check("page bound stops an endless cursor", served === MAX_LIST_PAGES && endless.ok && endless.data.nextCursor === "again", `served ${served}`);

process.exitCode = fail === 0 ? 0 : 1;
