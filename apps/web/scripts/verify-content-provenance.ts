// Verifies CNT-01's provenance model.
//
//   cd apps/web && npm run verify:provenance
//
// Three groups.
//
//   Group 1 feeds validateContentProvenance deliberately broken claims and
//   asserts each break is caught. A validator only ever run on correct data
//   has never been shown to catch anything — the same discipline group 4 of
//   verify:writing uses, and for the same reason.
//
//   Group 2 checks every real Writing prompt: the claim is valid, it may
//   publish, and the credit line shown to a learner is *derived* from the
//   claim rather than typed beside it.
//
//   Group 3 is the audit in cnt-01 §5.2, pinned. It asserts the number of
//   Reading lessons that carry no structured provenance is still what the
//   record says. When the Reading author adds it, this check FAILS — on
//   purpose: that failure means the record has gone stale and needs updating,
//   which is better than a document that quietly stops being true.

import {
  formatProvenance,
  mayPublish,
  validateContentProvenance,
  type ContentProvenance,
} from "../src/data/contentProvenance";
import { writingPrompts } from "../src/data/writing/writing-prompts";
import { validateWritingPrompt } from "../src/data/writing/validateWritingPrompt";
import { getAllReadingLessons } from "../src/data/reading/reading-lessons";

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

function group(title: string) {
  console.log(`\n${title}`);
}

const problemsFor = (p: ContentProvenance | undefined) => validateContentProvenance(p, "x");
const fieldsFor = (p: ContentProvenance | undefined) => problemsFor(p).map((x) => x.field).join(",");

// ---------------------------------------------------------------------
group("1. The validator catches the claims that are wrong without being empty");
// ---------------------------------------------------------------------

check("a complete ORIGINAL claim passes", problemsFor({ origin: "ORIGINAL", author: "IELTS Water" }).length === 0);
check(
  "a complete ADAPTED claim passes",
  problemsFor({
    origin: "ADAPTED",
    author: "Someone",
    sourceTitle: "An article",
    sourceUrl: "https://example.invalid/a",
    licence: "CC BY 4.0",
  }).length === 0,
);
check(
  "a complete PUBLIC_DOMAIN claim passes",
  problemsFor({ origin: "PUBLIC_DOMAIN", author: "Someone", sourceTitle: "An old book" }).length === 0,
);
check(
  "a complete LICENSED claim passes",
  problemsFor({ origin: "LICENSED", author: "Someone", sourceTitle: "A corpus", licence: "Publisher agreement 2026" }).length === 0,
);
check(
  "a complete UNVERIFIED claim passes — it is a real state, not an error",
  problemsFor({ origin: "UNVERIFIED", author: "Someone", unverifiedReason: "Passage origin unknown; ask the author." }).length === 0,
);

check("no provenance at all is caught", problemsFor(undefined).length === 1);
check("a blank author is caught", fieldsFor({ origin: "ORIGINAL", author: "   " }) === "x.author");
check(
  "ADAPTED without a named source is caught",
  fieldsFor({ origin: "ADAPTED", author: "A", licence: "CC BY 4.0" }) === "x.sourceTitle",
);
check(
  "ADAPTED without a licence is caught",
  fieldsFor({ origin: "ADAPTED", author: "A", sourceTitle: "T" }) === "x.licence",
);
check(
  "LICENSED without a licence is caught",
  fieldsFor({ origin: "LICENSED", author: "A", sourceTitle: "T" }) === "x.licence",
);
check(
  "PUBLIC_DOMAIN without a named source is caught",
  fieldsFor({ origin: "PUBLIC_DOMAIN", author: "A" }) === "x.sourceTitle",
);
check(
  "UNVERIFIED with no reason is caught, so it cannot be a shrug",
  fieldsFor({ origin: "UNVERIFIED", author: "A" }) === "x.unverifiedReason",
);

// This is the one that matters most: it is exactly how an adapted passage
// acquires an "original" label — someone keeps the reference they worked
// from and changes only the origin.
check(
  "ORIGINAL that also cites a source URL is caught",
  fieldsFor({ origin: "ORIGINAL", author: "A", sourceUrl: "https://example.invalid/a" }) === "x.origin",
);
check(
  "ORIGINAL that also names a source title is caught",
  fieldsFor({ origin: "ORIGINAL", author: "A", sourceTitle: "An article" }) === "x.origin",
);
check(
  "two problems at once are both reported",
  problemsFor({ origin: "ADAPTED", author: "" }).length === 3,
  fieldsFor({ origin: "ADAPTED", author: "" }),
);

check("mayPublish refuses UNVERIFIED", mayPublish({ origin: "UNVERIFIED", author: "A", unverifiedReason: "r" }) === false);
check(
  "mayPublish allows every established origin",
  (["ORIGINAL", "ADAPTED", "PUBLIC_DOMAIN", "LICENSED"] as const).every((origin) =>
    mayPublish({ origin, author: "A" }),
  ),
);

check(
  "an UNVERIFIED claim formats bluntly rather than vaguely",
  formatProvenance({ origin: "UNVERIFIED", author: "A", unverifiedReason: "r" }) === "Provenance not established",
);
check(
  "an ADAPTED claim formats with its source and licence",
  formatProvenance({ origin: "ADAPTED", author: "A", sourceTitle: "T", licence: "CC BY 4.0" }) ===
    "Adapted from T (CC BY 4.0) — A",
);

// ---------------------------------------------------------------------
group("2. Every Writing prompt carries a claim it is allowed to ship");
// ---------------------------------------------------------------------

check("the library is not empty", writingPrompts.length > 0, String(writingPrompts.length));

for (const prompt of writingPrompts) {
  const problems = problemsFor(prompt.provenance);
  check(`${prompt.id}: provenance is internally consistent`, problems.length === 0, problems.map((p) => `${p.field}: ${p.problem}`).join("; "));
  check(`${prompt.id}: may be published`, mayPublish(prompt.provenance));
  check(
    `${prompt.id}: the credit line is derived from the claim`,
    prompt.source === formatProvenance(prompt.provenance),
    `shown "${prompt.source}"`,
  );
}

// And through the real validator, so the two new rules are reachable from
// the check that already gates the library.
const allValid = writingPrompts.every((prompt) => validateWritingPrompt(prompt).errors.length === 0);
check("every prompt still passes validateWritingPrompt with the new rules", allValid);

// A PUBLISHED prompt with an unestablished origin must be refused by the
// validator, not merely frowned at.
const unverified = {
  ...writingPrompts[0],
  provenance: { origin: "UNVERIFIED" as const, author: "A", unverifiedReason: "unknown" },
  source: "Provenance not established",
};
const unverifiedErrors = validateWritingPrompt(unverified).errors;
check(
  "a PUBLISHED prompt with UNVERIFIED provenance is rejected",
  unverifiedErrors.some((error) => error.includes("UNVERIFIED")),
  unverifiedErrors.join("; "),
);

// A credit line typed by hand rather than derived must be rejected too.
const mismatched = { ...writingPrompts[0], source: "Original — someone else entirely" };
check(
  "a credit line that disagrees with the claim is rejected",
  validateWritingPrompt(mismatched).errors.some((error) => error.includes("does not match provenance")),
);

// ---------------------------------------------------------------------
group("3. The cnt-01 §5.2 audit, pinned so the record cannot go stale");
// ---------------------------------------------------------------------

const lessons = getAllReadingLessons();
const readingWithoutProvenance = lessons.filter(
  (bundle) => !("provenance" in bundle.lesson) || bundle.lesson.provenance === undefined,
);

console.log(`  ·     Reading lessons found: ${lessons.length}`);
for (const bundle of lessons) {
  const lesson = bundle.lesson as { testId: string; source?: string };
  console.log(`  ·       ${lesson.testId} — source: ${JSON.stringify(lesson.source ?? null)}`);
}

// As recorded in cnt-01 §5.2 on 18 September 2026: every Reading lesson has a
// free-text `source` and none has a structured claim. Pinned as a number so
// that adding one anywhere fails this check and forces §5.2 to be rewritten.
const AUDITED_READING_WITHOUT_PROVENANCE = lessons.length;

check(
  "no Reading lesson has structured provenance yet — matches the record in cnt-01 §5.2",
  readingWithoutProvenance.length === AUDITED_READING_WITHOUT_PROVENANCE,
  `${readingWithoutProvenance.length} of ${lessons.length} — if this dropped, the Reading author has started adopting it and cnt-01 §5.2 must be updated`,
);

check(
  "every Reading lesson does at least carry a non-empty free-text source",
  lessons.every((bundle) => Boolean((bundle.lesson as { source?: string }).source?.trim())),
);

console.log(`\n${pass} pass, ${fail} fail`);
if (fail > 0) process.exitCode = 1;
