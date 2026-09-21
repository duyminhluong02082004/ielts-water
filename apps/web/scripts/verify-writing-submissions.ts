// Verifies WRT-04's submission store and the rules the Review screen rests on.
//
//   cd apps/web && npm run verify:submissions
//
// Six groups. Two of them are the reason this file exists rather than a few
// spot checks:
//
//   Group 5 feeds the store a localStorage that throws, because that is the
//   path that loses a learner's essay. Submit writes the submission, checks it
//   landed, and only then clears the draft — if the write silently "succeeded"
//   the draft would be destroyed to report a submission that does not exist.
//   A store that is only ever tested against working storage has never been
//   shown to fail safely.
//
//   Group 6 asserts WRT-01 §6.4 against the component source: no tally of the
//   self-check ticks, and none of the verdict vocabulary the spec forbids. A
//   tick count is a score with the numbers filed off, and it is the single
//   easiest thing for a later change to add in good faith.
//
// What this cannot do: judge the Vietnamese copy, or confirm the screen looks
// right. Group 6 only knows about the phrasings someone thought to forbid.

import { readFileSync } from "node:fs";
import { join } from "node:path";

let pass = 0;
let fail = 0;

function check(name: string, ok: boolean, detail = "") {
  if (ok) {
    pass += 1;
    console.log(`  ok   ${name}`);
  } else {
    fail += 1;
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function group(title: string) {
  console.log(`\n${title}`);
}

// ---------------------------------------------------------------------
// In-memory localStorage shim, installed BEFORE the storage module is
// imported so its `typeof window` checks see it from the first call. This
// one also needs dispatchEvent: the store emits a change event so a history
// list can refresh without polling, and a shim without it would throw.
// ---------------------------------------------------------------------

class MemoryLocalStorage {
  store = new Map<string, string>();
  throwOnSet = false;

  getItem(key: string): string | null {
    return this.store.has(key) ? (this.store.get(key) as string) : null;
  }

  setItem(key: string, value: string): void {
    if (this.throwOnSet) throw new Error("QuotaExceededError (simulated)");
    this.store.set(key, value);
  }

  removeItem(key: string): void {
    this.store.delete(key);
  }
}

const storage = new MemoryLocalStorage();
let eventsDispatched = 0;

(
  globalThis as unknown as {
    window: {
      localStorage: MemoryLocalStorage;
      dispatchEvent: (event: Event) => boolean;
      addEventListener: () => void;
      removeEventListener: () => void;
    };
  }
).window = {
  localStorage: storage,
  dispatchEvent: () => {
    eventsDispatched += 1;
    return true;
  },
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
};

// A static import is safe despite the shim above being assigned at runtime:
// every `window` read in the store happens inside a function body, never at
// module scope, so the first read comes after this file has installed the
// shim. (A dynamic import would need top-level await, which tsx's CJS output
// does not support.)
import {
  WRITING_SUBMISSION_SCHEMA_VERSION,
  countWritingSubmissionsByPrompt,
  deleteWritingSubmission,
  getWritingSubmissionKey,
  isSelfCheckTicked,
  listWritingSubmissions,
  listWritingSubmissionsForPrompt,
  loadWritingSubmission,
  saveWritingSelfReview,
  saveWritingSubmission,
  toggleSelfCheckTick,
} from "../src/storage/writing/writingSubmissionStorage";

type Submission = NonNullable<ReturnType<typeof saveWritingSubmission>>;

const BASE = {
  promptId: "wrt-t2-opinion-choose-where-to-work",
  task: 2 as const,
  promptTitle: "Employees should decide where they work",
  mode: "TIMED" as const,
  text: "First paragraph.\n\nSecond paragraph.",
  wordCount: 4,
  startedAt: "2026-09-18T08:00:00.000Z",
  elapsedSeconds: 1800,
};

function reset() {
  storage.store.clear();
  storage.throwOnSet = false;
  eventsDispatched = 0;
}

// ---------------------------------------------------------------------
group("1. A submission round-trips, and what it froze stays frozen");
// ---------------------------------------------------------------------
reset();

const first = saveWritingSubmission(BASE) as Submission;
check("saving a submission returns the stored row", first !== null);
check("…with a minted id", typeof first.id === "string" && first.id.length > 0);
check(
  "…that is opaque, not derived from the prompt id",
  !first.id.includes(BASE.promptId) && first.id.startsWith("wsub-"),
  first.id,
);
check("…stamped with the schema version", first.schemaVersion === WRITING_SUBMISSION_SCHEMA_VERSION);
check("…and stamped with a submittedAt", typeof first.submittedAt === "string" && first.submittedAt.length > 0);
check("a change event is emitted so a history list can refresh", eventsDispatched === 1);

const reloaded = loadWritingSubmission(first.id);
check("loading by id returns the same essay", reloaded?.text === BASE.text);
check("…the same word count as was shown at submit", reloaded?.wordCount === BASE.wordCount);
check("…the same conditions", reloaded?.mode === "TIMED" && reloaded?.elapsedSeconds === 1800);
check("…and the denormalised prompt title, so it renders if the prompt is retired", reloaded?.promptTitle === BASE.promptTitle);
check("loading an unknown id returns null, not a fabricated row", loadWritingSubmission("wsub-nope") === null);

const explicitTime = saveWritingSubmission({ ...BASE, submittedAt: "2026-09-18T09:00:00.000Z" }) as Submission;
check("a caller-supplied submittedAt is honoured", explicitTime.submittedAt === "2026-09-18T09:00:00.000Z");

// Two sittings of the same prompt are two submissions — the whole reason a
// submission is keyed by its own id and not by the prompt.
const second = saveWritingSubmission({ ...BASE, text: "A different essay.", wordCount: 3 }) as Submission;
check("submitting the same prompt again creates a separate submission", second.id !== first.id);
check("…and does not overwrite the earlier one", loadWritingSubmission(first.id)?.text === BASE.text);

// ---------------------------------------------------------------------
group("2. History is ordered by the index, not by key iteration");
// ---------------------------------------------------------------------
reset();

const a = saveWritingSubmission({ ...BASE, text: "one", wordCount: 1 }) as Submission;
const b = saveWritingSubmission({ ...BASE, text: "two", wordCount: 1 }) as Submission;
const c = saveWritingSubmission({
  ...BASE,
  promptId: "wrt-t1-line-graph-internet-access-by-age",
  task: 1,
  text: "three",
  wordCount: 1,
}) as Submission;

const all = listWritingSubmissions();
check("every submission is listed", all.length === 3);
check("…newest first", all[0].id === c.id && all[1].id === b.id && all[2].id === a.id);

const forPrompt = listWritingSubmissionsForPrompt(BASE.promptId);
check("the per-prompt list filters by prompt id", forPrompt.length === 2);
check("…newest first within the prompt", forPrompt[0].id === b.id && forPrompt[1].id === a.id);
check("a prompt with no submissions lists none", listWritingSubmissionsForPrompt("nope").length === 0);

const counts = countWritingSubmissionsByPrompt();
check("counts are grouped by prompt", counts[BASE.promptId] === 2 && counts["wrt-t1-line-graph-internet-access-by-age"] === 1);
check("…and a prompt with none is absent rather than zero", !("nope" in counts));

// An index entry whose row is gone must be skipped, never rendered as a
// blank — the same refusal to invent a row that VOC-08 made for its
// unresolved bucket.
storage.removeItem(getWritingSubmissionKey(b.id));
const afterLoss = listWritingSubmissions();
check("an index entry with no readable row is skipped, not fabricated", afterLoss.length === 2);
check("…and the surviving rows are intact", afterLoss.map((row) => row.id).join(",") === `${c.id},${a.id}`);

// A corrupt index must not take the essays with it.
storage.setItem("ielts-water:writing-submissions:index", "{not json");
check("a corrupt index yields an empty history rather than throwing", listWritingSubmissions().length === 0);
check("…while the essays themselves are still readable by id", loadWritingSubmission(a.id)?.text === "one");

// A corrupt row is skipped, and does not break its neighbours.
reset();
const good = saveWritingSubmission(BASE) as Submission;
storage.setItem(getWritingSubmissionKey("wsub-broken"), "{not json");
storage.setItem("ielts-water:writing-submissions:index", JSON.stringify(["wsub-broken", good.id]));
check("a corrupt row is skipped and its neighbours survive", listWritingSubmissions().map((r) => r.id).join(",") === good.id);

// A row that no longer matches the shape is not trusted just because it parsed.
reset();
storage.setItem(getWritingSubmissionKey("wsub-shape"), JSON.stringify({ id: "wsub-shape", promptId: "x" }));
storage.setItem("ielts-water:writing-submissions:index", JSON.stringify(["wsub-shape"]));
check("a row missing required fields is rejected, not half-rendered", loadWritingSubmission("wsub-shape") === null);
check("…and does not appear in the history", listWritingSubmissions().length === 0);

// ---------------------------------------------------------------------
group("3. The self-review is the learner's, and it is the only mutable part");
// ---------------------------------------------------------------------
reset();

const target = saveWritingSubmission(BASE) as Submission;
check("a fresh submission has no self-review", target.selfReview === undefined);
check("…so nothing reads as ticked", isSelfCheckTicked(target.selfReview, "TASK_RESPONSE", 0) === false);

let ticks = toggleSelfCheckTick([], "TASK_RESPONSE", 0);
check("toggling an unticked question ticks it", ticks.length === 1);
ticks = toggleSelfCheckTick(ticks, "COHERENCE_COHESION", 2);
check("…ticking a second question keeps the first", ticks.length === 2);
ticks = toggleSelfCheckTick(ticks, "TASK_RESPONSE", 0);
check("toggling a ticked question unticks it", ticks.length === 1 && ticks[0].criterionId === "COHERENCE_COHESION");
check(
  "…and an unticked question is an absent record, never a stored false",
  !ticks.some((tick) => tick.criterionId === "TASK_RESPONSE"),
);

const reviewed = saveWritingSelfReview(target.id, { ticks, notes: "Lần sau mở bài ngắn hơn." });
check("saving a self-review returns the updated submission", reviewed !== null);
check("…with the ticks", reviewed?.selfReview?.ticks.length === 1);
check("…with the notes", reviewed?.selfReview?.notes === "Lần sau mở bài ngắn hơn.");
check("…and an updatedAt", typeof reviewed?.selfReview?.updatedAt === "string");
check(
  "isSelfCheckTicked answers from the stored review",
  isSelfCheckTicked(reviewed?.selfReview, "COHERENCE_COHESION", 2) === true &&
    isSelfCheckTicked(reviewed?.selfReview, "COHERENCE_COHESION", 1) === false,
);
check("the self-review survives a reload", loadWritingSubmission(target.id)?.selfReview?.ticks.length === 1);

// The essay and the conditions are a record of something that happened.
check("saving a self-review does not touch the essay", reloadText(target.id) === BASE.text);
check("…nor the word count", loadWritingSubmission(target.id)?.wordCount === BASE.wordCount);
check("…nor the timestamps", loadWritingSubmission(target.id)?.submittedAt === target.submittedAt);

// A tick for a criterion that is not in this task's rubric is still stored
// as given — the store does not know the rubric, and inventing validation
// here would put the same rule in two places.
const malformed = saveWritingSelfReview(target.id, {
  ticks: [
    { criterionId: "LEXICAL_RESOURCE", questionIndex: 1 },
    // Not a tick. Filtered rather than stored as a half-record.
    { criterionId: "LEXICAL_RESOURCE" } as never,
  ],
  notes: "",
});
check("a malformed tick is filtered out rather than stored", malformed?.selfReview?.ticks.length === 1);
check("saving a self-review for an unknown submission returns null", saveWritingSelfReview("wsub-nope", { ticks: [], notes: "x" }) === null);
check("…and creates nothing", loadWritingSubmission("wsub-nope") === null);

// ---------------------------------------------------------------------
group("4. Deleting removes the row and the index entry together");
// ---------------------------------------------------------------------
reset();

const keep = saveWritingSubmission({ ...BASE, text: "keep" }) as Submission;
const drop = saveWritingSubmission({ ...BASE, text: "drop" }) as Submission;

deleteWritingSubmission(drop.id);
check("the deleted submission is gone", loadWritingSubmission(drop.id) === null);
check("…and out of the history", listWritingSubmissions().map((r) => r.id).join(",") === keep.id);
check("…while the other submission is untouched", loadWritingSubmission(keep.id)?.text === "keep");

// A half-deleted pair must not linger: the index entry is removed even when
// the row has already gone.
storage.removeItem(getWritingSubmissionKey(keep.id));
deleteWritingSubmission(keep.id);
check("deleting an already-missing row still clears its index entry", listWritingSubmissions().length === 0);
check("deleting an unknown id is harmless", (() => {
  deleteWritingSubmission("wsub-nope");
  return true;
})());

// ---------------------------------------------------------------------
group("5. Storage that fails must fail loudly, so submit keeps the draft");
// ---------------------------------------------------------------------
reset();

storage.throwOnSet = true;
const refused = saveWritingSubmission(BASE);
check("a submission that cannot be written returns null, not a fake row", refused === null);
check("…and nothing is left in storage", storage.store.size === 0);
check("…and no change event claims a submission happened", eventsDispatched === 0);

// This is the contract the workspace depends on: it only clears the draft
// after a non-null return, so a failed write leaves the essay recoverable.
storage.throwOnSet = false;
const recovered = saveWritingSubmission(BASE) as Submission;
check("the same submission succeeds once storage works again", recovered !== null);

// A self-review write that fails must not report success either.
storage.throwOnSet = true;
check("a self-review that cannot be written returns null", saveWritingSelfReview(recovered.id, { ticks: [], notes: "x" }) === null);
storage.throwOnSet = false;
check("…and the stored submission is unchanged", loadWritingSubmission(recovered.id)?.selfReview === undefined);

// ---------------------------------------------------------------------
group("6. WRT-01 §6.4 — the screens never score the learner");
// ---------------------------------------------------------------------

const reviewSource = readSource("src/components/writing/WritingReviewPage.tsx");
const historySource = readSource("src/components/writing/WritingSubmissionsPage.tsx");
const workspaceSource = readSource("src/components/writing/WritingWorkspacePage.tsx");

// A tally of the ticks is a score with the numbers filed off. `.length` on
// the ticks is how it would arrive, so it is forbidden in the two screens
// that render them.
for (const [name, source] of [
  ["the Review screen", reviewSource],
  ["the history screen", historySource],
] as const) {
  check(`${name} never counts the self-check ticks`, !/ticks\s*\.\s*length/.test(source));
  check(`${name} never renders a fraction of ticks`, !/\{\s*\w*[Tt]icked\w*\.length\s*\}/.test(source));
}

// The vocabulary §6.4 rules out. Searched in the rendered copy only —
// comments are stripped first, because a comment explaining *why* "bài quá
// ngắn" must never be printed is the opposite of a violation, and the first
// run of this group failed on exactly that. The list only covers the
// phrasings someone thought to forbid.
const FORBIDDEN = [
  "quá ngắn",
  "quá dài",
  "bài yếu",
  "bạn yếu",
  "chưa đạt",
  "không đạt",
  "bạn đã sai",
  "điểm của bạn",
  "band của bạn",
  "ước tính band",
];

const renderedCopy = [reviewSource, historySource, workspaceSource].map(stripComments);

for (const phrase of FORBIDDEN) {
  check(
    `no verdict copy: "${phrase}"`,
    renderedCopy.every((source) => !source.includes(phrase)),
  );
}

// And the positive form of the same rule: the Review screen says plainly
// that the product does not read or score the essay.
check(
  "the Review screen states that the product does not score the essay",
  reviewSource.includes("không đọc bài của bạn và không cho điểm"),
);
check(
  "…and that the ticks are the learner's notes, not a result",
  reviewSource.includes("không phải kết quả đánh giá"),
);

// Submit is never blocked for being under the minimum: the real exam does
// not stop a learner handing in a short essay, and §6.4 forbids the verdict
// that would justify it.
check(
  "the submit button is disabled only for an empty essay, never for a short one",
  /disabled=\{submitting \|\| text\.trim\(\)\.length === 0\}/.test(workspaceSource),
);

// ---------------------------------------------------------------------

function reloadText(id: string): string | undefined {
  return loadWritingSubmission(id)?.text;
}

// `npm run` sets the cwd to apps/web, which is where these paths are
// relative to. Resolved from cwd rather than from this file so the script
// reads the same way as the other verify scripts are run.
/**
 * Source with comments removed, so the forbidden-copy scan reads what the
 * learner sees rather than what the code says about itself.
 *
 * Deliberately simple: block comments, then line comments whose `//` is not
 * preceded by `:` so a `https://` inside a string is left alone. It does not
 * parse TypeScript, and it does not need to — its only job is to stop a
 * comment being mistaken for rendered copy.
 */
function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/.*$/gm, "$1");
}

function readSource(relativePath: string): string {
  return readFileSync(join(process.cwd(), relativePath), "utf8");
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exitCode = 1;
