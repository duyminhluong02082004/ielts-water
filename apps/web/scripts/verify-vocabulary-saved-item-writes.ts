// Verifies that reviewing, quizzing on and writing a note for a saved word
// reach storage — and the account — for every kind of saved word, including
// the ones that carry no local source reference: words brought down from the
// account ("account") and words saved from a wrong answer ("mistake").
//
//   cd apps/web && npm run verify:vocabulary-saved-item-writes
//
// Runs the real storage and sync modules against an in-memory localStorage
// and an in-memory account that follows the API's contract for
// /api/v1/vocabulary (counts, schedule, 409 on a stale expectedReviewCount).
// Arguments are passed the way the Vocabulary page passes them.

import type { UnifiedVocabularyItem } from "../src/lib/vocabulary/vocabularyData";
import type { VocabReviewGrade } from "../src/lib/vocabulary/reviewScheduler";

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

// --- browser shims -------------------------------------------------------------

class MemoryLocalStorage {
  private store = new Map<string, string>();
  /** Set to a key to make the next writes to it fail, as a full storage does. */
  failingKey: string | null = null;
  get length() {
    return this.store.size;
  }
  key(index: number) {
    return [...this.store.keys()][index] ?? null;
  }
  getItem(key: string) {
    return this.store.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    if (key === this.failingKey) throw new Error("QuotaExceededError");
    this.store.set(key, value);
  }
  removeItem(key: string) {
    this.store.delete(key);
  }
  clear() {
    this.store.clear();
  }
}

const storage = new MemoryLocalStorage();
(globalThis as unknown as { window: unknown }).window = Object.assign(new EventTarget(), { localStorage: storage });

// --- in-memory account -----------------------------------------------------------

const PAST = "2026-12-01T00:00:00.000Z";
const LESSON = "kakapo-demo";

type Row = {
  id: string;
  term: string;
  clientItemId: string;
  status: string;
  difficulty: number;
  note: string | null;
  isFavorite: boolean;
  reviewCount: number;
  correctCount: number;
  wrongCount: number;
  lastReviewedAt: string | null;
  nextReviewAt: string | null;
  reviewIntervalDays: number | null;
  savedAt: string;
  provenance: unknown[];
};
type ReviewBody = {
  result: string;
  reviewedAt: string;
  expectedReviewCount?: number;
  schedule: { status: string; difficulty: number; nextReviewAt: string; reviewIntervalDays: number };
};

let rows: Row[] = [];
let requests: string[] = [];
let receivedReviews: { rowId: string; body: ReviewBody }[] = [];

function accountRow(key: string, term: string, sourceKind: string, entryId: string): Row {
  return {
    id: `srv-${key}`,
    term,
    clientItemId: `cli-${key}`,
    status: "LEARNING",
    difficulty: 3,
    note: null,
    isFavorite: false,
    reviewCount: 1,
    correctCount: 1,
    wrongCount: 0,
    lastReviewedAt: PAST,
    nextReviewAt: PAST,
    reviewIntervalDays: 1,
    savedAt: PAST,
    provenance: [
      {
        id: `prov-${key}`,
        skill: "READING",
        sourceKind,
        contentRef: { lessonId: LESSON, entryId },
        payload: { translation: `nghĩa ${key}`, contextSentence: `Câu ${key}.` },
        encounteredAt: PAST,
      },
    ],
  };
}

/** What the API does with one review (apps/api vocabulary.service.ts recordReview). */
function applyReview(row: Row, body: ReviewBody): boolean {
  if (body.expectedReviewCount !== undefined && body.expectedReviewCount !== row.reviewCount) return false;
  Object.assign(row, body.schedule, {
    lastReviewedAt: body.reviewedAt,
    reviewCount: row.reviewCount + 1,
    correctCount: row.correctCount + (body.result === "FORGOT" ? 0 : 1),
    wrongCount: row.wrongCount + (body.result === "FORGOT" ? 1 : 0),
  });
  receivedReviews.push({ rowId: row.id, body });
  return true;
}

globalThis.fetch = (async (input: unknown, init?: { method?: string; body?: string }) => {
  const path = String(input).split("/api/v1")[1];
  const method = init?.method ?? "GET";
  const reply = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  if (method === "GET") return reply({ items: rows, nextCursor: null });

  requests.push(`${method} ${path}`);
  const body = init?.body ? JSON.parse(init.body) : {};
  if (method === "POST" && path === "/vocabulary") {
    const key = `new-${rows.length + 1}`;
    const row: Row = {
      ...accountRow(key, body.term, body.provenance.sourceKind, body.provenance.contentRef.entryId ?? ""),
      clientItemId: body.clientItemId,
      ...body.initialReviewState,
    };
    rows.push(row);
    return reply(row, 201);
  }
  const row = rows.find((candidate) => path.startsWith(`/vocabulary/${candidate.id}`));
  if (!row) return reply({ code: "NOT_FOUND" }, 404);
  if (path.endsWith("/reviews")) return applyReview(row, body) ? reply(row, 201) : reply({ code: "REVIEW_COUNT_CONFLICT" }, 409);
  if (method === "DELETE") {
    rows = rows.filter((candidate) => candidate !== row);
    return new Response(null, { status: 204 });
  }
  Object.assign(row, body);
  return reply(row);
}) as typeof fetch;

async function main() {
  const { syncVocabulary, saveMistakeWord } = await import("../src/lib/vocabulary/sync/vocabularySync");
  const { loadAllSavedVocabularyItems, buildGlobalVocabQuizPool, deleteVocabularyLibraryItem } = await import(
    "../src/lib/vocabulary/vocabularyData"
  );
  const { getSchedulingState, isVocabularyItemDue } = await import("../src/lib/vocabulary/reviewQueue");
  const { computeNextSchedule } = await import("../src/lib/vocabulary/reviewScheduler");
  const { recordReviewQueueGrade, recordQuizAnswer } = await import("../src/storage/reading-study/vocabReviewStorage");
  const { upsertSavedLexiconItem, updateSavedLexiconItemFields, setVocabularyItemFavorite } = await import(
    "../src/storage/reading-study/vocabPackStorage"
  );
  const { addManualLexiconSelection } = await import("../src/storage/reading-study/manualLexiconStorage");
  const { listSavedVocabularyItems, listVocabReviewLogsBySavedVocabularyItemId, listVocabReviewLogsV2 } = await import(
    "../src/storage/reading-study/vocabularyIdentityStorage"
  );

  const USER = "user-1";
  const byTerm = (term: string) => {
    const item = loadAllSavedVocabularyItems().find((candidate) => candidate.term === term);
    if (!item) throw new Error(`fixture word missing: ${term}`);
    return item;
  };
  const stored = (item: UnifiedVocabularyItem) =>
    listSavedVocabularyItems().find((candidate) => candidate.id === item.savedVocabularyItemId);
  const logs = (item: UnifiedVocabularyItem) => listVocabReviewLogsBySavedVocabularyItemId(item.savedVocabularyItemId);
  const reference = (item: UnifiedVocabularyItem) => ({
    savedVocabularyItemId: item.savedVocabularyItemId,
    lessonId: item.lessonId,
    entryId: item.id,
  });
  const grade = (item: UnifiedVocabularyItem, value: VocabReviewGrade, now = new Date(), state = getSchedulingState(item)) => {
    const input = { ...reference(item), grade: value, state, now };
    return recordReviewQueueGrade(input) as ReturnType<typeof computeNextSchedule> & { saved?: boolean };
  };
  const quiz = (item: UnifiedVocabularyItem) => {
    const [poolItem] = buildGlobalVocabQuizPool([item]);
    const input = { ...poolItem, mode: "multiple_choice" as const, result: "correct" as const };
    return recordQuizAnswer(input) as unknown;
  };
  const note = (item: UnifiedVocabularyItem, userNote: string) => {
    const input = { ...reference(item), userNote };
    return updateSavedLexiconItemFields(input) as unknown;
  };
  const reviewRequests = (rowId: string) => requests.filter((entry) => entry === `POST /vocabulary/${rowId}/reviews`).length;
  const reset = async (seed: Row[]) => {
    storage.clear();
    rows = seed;
    requests = [];
    receivedReviews = [];
    await syncVocabulary(USER);
    requests = [];
  };

  const ACCOUNT_WORDS = [
    ["teacher", "nocturnal", "TEACHER_LEXICON", "lex-nocturnal"],
    ["manual", "a selected phrase", "MANUAL_SELECTION", "manual-x"],
    ["quick", "a translated phrase", "QUICK_TRANSLATE", "manual-y"],
    ["mistake", "a missed word", "MISTAKE_EXPLANATION", "q5"],
  ] as const;
  const accountSeed = () => ACCOUNT_WORDS.map(([key, term, kind, entryId]) => accountRow(key, term, kind, entryId));

  // ---------------------------------------------------------------------
  console.log("R1 — review each kind of word brought down from the account");
  await reset(accountSeed());
  for (const [key, term] of ACCOUNT_WORDS) {
    const item = byTerm(term);
    const outcome = grade(item, "good");
    const after = stored(item);
    check(`R1 ${key}: schedule moves and leaves the due list`,
      after?.nextReviewAt === outcome.nextReviewAt && after?.reviewCount === 2 && !isVocabularyItemDue(byTerm(term), new Date()),
      `reviewCount=${after?.reviewCount}, nextReviewAt=${after?.nextReviewAt}`);
    check(`R1 ${key}: exactly one log entry`, logs(item).length === 1, `logs=${logs(item).length}`);
    check(`R1 ${key}: reported as saved`, outcome.saved === true, `saved=${outcome.saved}`);
  }

  console.log("\nR4 — each review reaches the account once");
  await syncVocabulary(USER);
  for (const [key] of ACCOUNT_WORDS) check(`R4 ${key}: one request on the next sync`, reviewRequests(`srv-${key}`) === 1, `requests=${reviewRequests(`srv-${key}`)}`);
  check("R4: account schedule equals the one shown here",
    ACCOUNT_WORDS.every(([key, term]) => rows.find((row) => row.id === `srv-${key}`)?.nextReviewAt === stored(byTerm(term))?.nextReviewAt && rows.find((row) => row.id === `srv-${key}`)?.reviewCount === 2));
  requests = [];
  await syncVocabulary(USER);
  check("R4: a second sync sends nothing", requests.length === 0, JSON.stringify(requests));

  // ---------------------------------------------------------------------
  console.log("\nR2 — review a word saved from a wrong answer in this same browser");
  await reset([]);
  await saveMistakeWord(USER, { term: "locally missed", meaning: "nghĩa", context: "câu", skill: "READING", lessonId: LESSON, lessonTitle: null, questionNumber: 7, savedItemId: null });
  const localMistake = byTerm("locally missed");
  const mistakeOutcome = grade(localMistake, "good");
  check("R2: schedule moves", stored(localMistake)?.reviewCount === 1 && stored(localMistake)?.nextReviewAt === mistakeOutcome.nextReviewAt, `reviewCount=${stored(localMistake)?.reviewCount}`);
  check("R2: exactly one log entry", logs(localMistake).length === 1, `logs=${logs(localMistake).length}`);

  // ---------------------------------------------------------------------
  console.log("\nR3 — teacher, selected and quick-translated words saved in this browser");
  await reset([]);
  upsertSavedLexiconItem({ entryId: "lex-critically-endangered", lessonId: LESSON });
  const selection = { passageNumber: 1, paragraphId: "p1", contextSentence: "A sentence.", note: "ghi chú" };
  const manual = addManualLexiconSelection({ lessonId: LESSON, ...selection, selectedText: "local phrase" });
  const translated = addManualLexiconSelection({ lessonId: LESSON, ...selection, source: "QUICK_TRANSLATE", selectedText: "local translated", translatedText: "dịch" });
  for (const saved of [manual, translated]) upsertSavedLexiconItem({ entryId: saved.id, lessonId: LESSON });
  const localItems = loadAllSavedVocabularyItems();
  check("R3: fixture holds the three kinds", ["teacher", "manual", "quick_translate"].every((kind) => localItems.some((item) => item.sourceKind === kind)));
  for (const item of localItems) {
    const outcome = grade(item, "good");
    check(`R3 ${item.sourceKind}: schedule moves, one log entry`, stored(item)?.nextReviewAt === outcome.nextReviewAt && stored(item)?.reviewCount === 1 && logs(item).length === 1);
    quiz(item);
    check(`R3 ${item.sourceKind}: quiz answer logged without touching the schedule`, logs(item).length === 2 && stored(item)?.reviewCount === 1);
    setVocabularyItemFavorite(item.savedVocabularyItemId, true);
    check(`R3 ${item.sourceKind}: favourite still works`, stored(item)?.isFavorite === true);
  }
  // The quiz inside a lesson only knows the source reference, never the saved id.
  const teacher = localItems.find((item) => item.sourceKind === "teacher")!;
  const inLesson: unknown = recordQuizAnswer({ lessonId: LESSON, entryId: teacher.id, mode: "multiple_choice", result: "wrong" });
  check("R3: quiz inside a lesson still resolves by source reference", logs(teacher).length === 3 && inLesson !== false);
  note(teacher, "ghi chú giáo viên");
  check("R3 teacher: note saved", stored(teacher)?.userNote === "ghi chú giáo viên");

  // ---------------------------------------------------------------------
  console.log("\nR5 — 'again', then 'good' in the same session");
  await reset(accountSeed());
  const relearn = byTerm("a selected phrase");
  const firstAt = new Date();
  const secondAt = new Date(firstAt.getTime() + 60_000);
  const initialState = getSchedulingState(relearn);
  const first = grade(relearn, "again", firstAt, initialState);
  const second = grade(relearn, "good", secondAt, { ...initialState, difficulty: first.difficulty, reviewCount: initialState.reviewCount + 1, intervalDays: first.intervalDays, status: first.status });
  check("R5: two log entries", logs(relearn).length === 2, `logs=${logs(relearn).length}`);
  check("R5: the last grade owns the schedule", stored(relearn)?.nextReviewAt === second.nextReviewAt && stored(relearn)?.reviewCount === 3);
  await syncVocabulary(USER);
  check("R5: both reach the account, in order", receivedReviews.map(({ body }) => body.result).join() === "FORGOT,CORRECT", receivedReviews.map(({ body }) => body.result).join());
  check("R5: account ends on the last schedule", rows.find((row) => row.id === "srv-manual")?.nextReviewAt === second.nextReviewAt);

  // ---------------------------------------------------------------------
  console.log("\nR6 — the word was removed while its card was open");
  await reset(accountSeed());
  const removed = byTerm("a missed word");
  deleteVocabularyLibraryItem(removed);
  const logsBefore = listVocabReviewLogsV2().length;
  const goneOutcome = grade(removed, "good");
  check("R6: nothing written, item not recreated", listVocabReviewLogsV2().length === logsBefore && !stored(removed));
  check("R6: reported as not saved", goneOutcome.saved === false, `saved=${goneOutcome.saved}`);
  check("R6: quiz and note also report it", quiz(removed) === false && note(removed, "x") === false);

  console.log("\nFailed writes are reported, never half-kept");
  const ITEMS_KEY = "ielts-water:vocabulary:saved-items";
  const LOGS_KEY = "ielts-water:vocabulary:review-logs";
  const full = byTerm("nocturnal");
  for (const failingKey of [LOGS_KEY, ITEMS_KEY]) {
    const before = [storage.getItem(ITEMS_KEY), listVocabReviewLogsV2().length].join("|");
    storage.failingKey = failingKey;
    let saved: unknown = "threw";
    try {
      saved = grade(full, "good").saved;
    } catch {}
    storage.failingKey = null;
    check(`storage full on ${failingKey.split(":").pop()}: review reported as not saved`, saved === false, `saved=${saved}`);
    check(`storage full on ${failingKey.split(":").pop()}: no half-written review`, before === [storage.getItem(ITEMS_KEY), listVocabReviewLogsV2().length].join("|"));
  }
  storage.failingKey = LOGS_KEY;
  let quizSaved: unknown = "threw";
  try {
    quizSaved = quiz(full);
  } catch {}
  storage.failingKey = ITEMS_KEY;
  let noteSaved: unknown = "threw";
  try {
    noteSaved = note(full, "x");
  } catch {}
  storage.failingKey = null;
  check("storage full: quiz answer and note reported as not saved", quizSaved === false && noteSaved === false, `quiz=${quizSaved}, note=${noteSaved}`);

  // ---------------------------------------------------------------------
  console.log("\nR7 — the same word reviewed here and on the phone before a sync (in-memory account)");
  const phoneReview = (row: Row, reviewedAt: Date) => {
    const schedule = computeNextSchedule({ grade: "good", state: { intervalDays: row.reviewIntervalDays ?? 0, difficulty: 3, reviewCount: row.reviewCount, status: "learning" }, now: reviewedAt });
    return applyReview(row, {
      result: "CORRECT",
      reviewedAt: reviewedAt.toISOString(),
      expectedReviewCount: row.reviewCount,
      schedule: { status: schedule.status.toUpperCase(), difficulty: schedule.difficulty, nextReviewAt: schedule.nextReviewAt, reviewIntervalDays: schedule.intervalDays },
    });
  };
  await reset(accountSeed());
  const shared = byTerm("a selected phrase");
  const sharedRow = rows.find((row) => row.id === "srv-manual")!;
  grade(shared, "good", new Date("2026-12-20T01:00:00.000Z"));
  phoneReview(sharedRow, new Date("2026-12-20T02:00:00.000Z"));
  requests = [];
  await syncVocabulary(USER);
  check("R7: the account keeps both reviews", sharedRow.reviewCount === 3 && receivedReviews.length === 2, `reviewCount=${sharedRow.reviewCount}, received=${receivedReviews.length}`);
  check("R7: the review done here was sent once", reviewRequests("srv-manual") === 1, `requests=${reviewRequests("srv-manual")}`);
  check("R7: both sides end on the same schedule and count", stored(shared)?.nextReviewAt === sharedRow.nextReviewAt && stored(shared)?.reviewCount === sharedRow.reviewCount);
  requests = [];
  await syncVocabulary(USER);
  check("R7: a second sync sends nothing", requests.length === 0, JSON.stringify(requests));

  // ---------------------------------------------------------------------
  console.log("\nR8 — quiz answers and notes for account and mistake words");
  await reset(accountSeed());
  for (const term of ["a selected phrase", "a translated phrase", "a missed word"]) {
    const item = byTerm(term);
    const scheduleBefore = JSON.stringify(getSchedulingState(item));
    quiz(item);
    check(`R8 ${term}: quiz answer logged, schedule untouched`, logs(item).length === 1 && JSON.stringify(getSchedulingState(byTerm(term))) === scheduleBefore, `logs=${logs(item).length}`);
    note(item, "ghi chú của tôi");
    check(`R8 ${term}: note saved and shown again`, byTerm(term).userNote === "ghi chú của tôi", `userNote=${byTerm(term).userNote}`);
    note(item, "");
    check(`R8 ${term}: note can be cleared`, byTerm(term).userNote === "", `userNote=${byTerm(term).userNote}`);
  }
  requests = [];
  await syncVocabulary(USER);
  check("R8: a quiz answer is never sent as a scheduled review", !requests.some((entry) => entry.endsWith("/reviews")), JSON.stringify(requests));

  console.log("\nFavourite and delete keep working");
  const kept = byTerm("a missed word");
  setVocabularyItemFavorite(kept.savedVocabularyItemId, true);
  deleteVocabularyLibraryItem(byTerm("a translated phrase"));
  await syncVocabulary(USER);
  check("favourite reaches the account", rows.find((row) => row.id === "srv-mistake")?.isFavorite === true);
  check("delete reaches the account", !rows.some((row) => row.id === "srv-quick"));

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail === 0 ? 0 : 1);
}

main();
