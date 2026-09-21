// Verifies formatDueLabel (lib/vocabulary/reviewScheduler.ts) — a pure
// function, no localStorage shim needed. VOC-10 Phase 2C: this closes
// the deferred "New != Due" copy issue, where a never-reviewed item with
// a future nextReviewAt (New != Due V1's own +24h seed) used to hit the
// same branch as an already-reviewed item with a short next interval,
// producing "Ôn lại trong hôm nay" (review AGAIN today) for a word that
// has never been reviewed at all.
//
//   cd apps/web && npm run verify:vocabulary-copy
//
// Not wired into CI yet — same status as this repo's other verify:*
// scripts.

import { formatDueLabel } from "../src/lib/vocabulary/reviewScheduler";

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

const NOW = new Date("2026-01-01T00:00:00.000Z");
const MS_PER_DAY = 24 * 60 * 60 * 1000;

function isoAt(offsetMs: number): string {
  return new Date(NOW.getTime() + offsetMs).toISOString();
}

console.log("formatDueLabel — VOC-10 Phase 2C copy fix");

check(
  "no nextReviewAt at all -> 'Chưa ôn lần nào', regardless of reviewCount",
  formatDueLabel(undefined, 0, NOW) === "Chưa ôn lần nào" &&
    formatDueLabel(undefined, 5, NOW) === "Chưa ôn lần nào",
);

check(
  "fresh New != Due item (reviewCount 0, nextReviewAt exactly +24h) -> 'Ôn lần đầu sau 1 ngày', never 'hôm nay'",
  formatDueLabel(isoAt(MS_PER_DAY), 0, NOW) === "Ôn lần đầu sau 1 ngày",
);

check(
  "never-reviewed item further out (reviewCount 0, +3 days) -> 'Ôn lần đầu sau 3 ngày'",
  formatDueLabel(isoAt(3 * MS_PER_DAY), 0, NOW) === "Ôn lần đầu sau 3 ngày",
);

check(
  "due first-review item (reviewCount 0, nextReviewAt in the past) -> 'Đến hạn ôn', not the first-review wording",
  formatDueLabel(isoAt(-MS_PER_DAY), 0, NOW) === "Đến hạn ôn",
);

check(
  "due first-review item, nextReviewAt exactly now (reviewCount 0) -> 'Đến hạn ôn'",
  formatDueLabel(NOW.toISOString(), 0, NOW) === "Đến hạn ôn",
);

check(
  "already-reviewed, due (reviewCount > 0, nextReviewAt in the past) -> 'Đến hạn ôn'",
  formatDueLabel(isoAt(-MS_PER_DAY), 4, NOW) === "Đến hạn ôn",
);

check(
  "already-reviewed, short future interval (reviewCount > 0, +18h) -> the existing repeat-review wording, 'Ôn lại trong hôm nay' — this is the ONE case that legitimately keeps this wording, since the word really has been reviewed before",
  formatDueLabel(isoAt(18 * 60 * 60 * 1000), 2, NOW) === "Ôn lại trong hôm nay",
);

check(
  "already-reviewed, longer future interval (reviewCount > 0, +5 days) -> 'Ôn lại sau 5 ngày'",
  formatDueLabel(isoAt(5 * MS_PER_DAY), 3, NOW) === "Ôn lại sau 5 ngày",
);

check(
  // Both conditions already imply the two strings differ (they're
  // different literals); this is the fresh-vs-repeat distinction itself,
  // not a redundant equality check.
  "the fresh-vs-repeat distinction is real: identical nextReviewAt, only reviewCount differs, produces genuinely different wording",
  formatDueLabel(isoAt(2 * MS_PER_DAY), 0, NOW) === "Ôn lần đầu sau 2 ngày" &&
    formatDueLabel(isoAt(2 * MS_PER_DAY), 1, NOW) === "Ôn lại sau 2 ngày",
);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
