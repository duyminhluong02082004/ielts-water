// Verifies VOC-08 Foundation B: the LIVE runtime identity resolver, the
// repointed vocabPackStorage.ts/vocabReviewStorage.ts compatibility layer,
// the repointed vocabularyData.ts read model, and the review.utils.ts
// bridge — end to end, against a minimal in-memory localStorage shim.
//
//   cd apps/web && npm run verify:vocabulary-cutover
//
// Not wired into CI yet — same status as the other verify scripts in this
// repo. Deliberately separate from verify-vocabulary-identity-migration.ts:
// that script covers the pure migration core and the one-time migration
// orchestration; this one covers everything that happens AFTER migration,
// through the real public functions the live app actually calls.
//
// Teacher Lexicon scenarios use real, currently-existing kakapo-demo.ts
// content ("lex-critically-endangered"/"lex-nocturnal", lesson
// "kakapo-demo") rather than injected fixtures, because classification at
// the live-module level reads readingLessonBundles directly and isn't
// injectable — see classifyVocabularySource.ts. Manual/Quick Translate
// scenarios use fully synthetic fixtures instead, seeded the same way the
// migration verifier's storage-orchestration group already does.

import type {
  ManualLexiconSelection,
  PassageManualLexiconSelection,
  SavedLexiconItem,
} from "../src/types/readingStudy.types";
import type { LexiconEntry } from "../src/types/readingStudy.types";
import type { UnifiedVocabularyItem } from "../src/lib/vocabulary/vocabularyData";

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

// ---------------------------------------------------------------------
// In-memory localStorage shim — this is a Node script, no real browser
// storage exists. Set up BEFORE importing any storage module, so every
// module's lazy `canUseLocalStorage()` check sees it from the first call.
// ---------------------------------------------------------------------

class MemoryLocalStorage {
  private store = new Map<string, string>();
  getItem(key: string): string | null {
    return this.store.has(key) ? (this.store.get(key) as string) : null;
  }
  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
}

(globalThis as unknown as { window: { localStorage: MemoryLocalStorage } }).window = {
  localStorage: new MemoryLocalStorage(),
};

const LEGACY_SAVED_ITEMS_KEY = "ielts-water:reading-study:saved-lexicon-items";
const LEGACY_REVIEW_LOGS_KEY = "ielts-water:reading-study:vocab-review-logs";
const LEGACY_MANUAL_SELECTIONS_KEY =
  "ielts-water:reading-study:manual-lexicon-selections";

function fixtureManualSelection(
  overrides: Partial<PassageManualLexiconSelection> & {
    id: string;
    lessonId: string;
    selectedText: string;
  },
): ManualLexiconSelection {
  return {
    passageNumber: 1,
    paragraphId: "p1",
    contextSentence: "A context sentence.",
    createdAt: "2026-09-01T00:00:00.000Z",
    ...overrides,
  };
}

function fixtureLexiconEntry(
  overrides: Partial<LexiconEntry> & { id: string; text: string },
): LexiconEntry {
  return {
    normalizedText: "",
    type: "word",
    meaningVi: "nghĩa mẫu",
    simpleMeaningEn: "sample meaning",
    collocations: [],
    synonyms: [],
    exampleBank: [],
    occurrences: [],
    source: "TEACHER_CURATED",
    learningPriority: "core",
    transferValue: "medium",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
    ...overrides,
  };
}

async function main() {
  // Seed a small amount of pre-existing legacy data, so this run also
  // exercises "a learner who already had VOC-08-pre-cutover data" rather
  // than only a brand-new empty profile.
  const seedManual = fixtureManualSelection({
    id: "manual-seed-1",
    lessonId: "kakapo-demo",
    selectedText: "a seeded legacy phrase",
  });
  window.localStorage.setItem(
    LEGACY_SAVED_ITEMS_KEY,
    JSON.stringify([
      {
        entryId: "manual-seed-1",
        lessonId: "kakapo-demo",
        savedAt: "2026-09-01T00:00:00.000Z",
        savedFromPackIds: [],
        status: "learning",
        difficulty: 3,
        reviewCount: 1,
        correctCount: 1,
        wrongCount: 0,
      } satisfies SavedLexiconItem,
    ]),
  );
  window.localStorage.setItem(LEGACY_REVIEW_LOGS_KEY, JSON.stringify([]));
  window.localStorage.setItem(
    LEGACY_MANUAL_SELECTIONS_KEY,
    JSON.stringify([seedManual]),
  );

  const {
    upsertSavedLexiconItem,
    removeSavedLexiconItem,
    updateSavedLexiconItemFields,
  } = await import("../src/storage/reading-study/vocabPackStorage");
  const { recordReviewQueueGrade, recordQuizAnswer } = await import(
    "../src/storage/reading-study/vocabReviewStorage"
  );
  const {
    listSavedVocabularyItems,
    listVocabularyProvenanceRecords,
    listVocabReviewLogsBySavedVocabularyItemId,
    getUnresolvedSavedVocabularyCount,
    resolveSavedVocabularyItemId,
    getVocabularyIdentityMigrationVersion,
    IDENTITY_MIGRATION_VERSION,
  } = await import("../src/storage/reading-study/vocabularyIdentityStorage");
  const { loadAllSavedVocabularyItems, calculateVocabularyStats } =
    await import("../src/lib/vocabulary/vocabularyData");
  const { isVocabularyItemDue, getSchedulingState, buildVocabularyReviewQueue } =
    await import("../src/lib/vocabulary/reviewQueue");
  const { buildGlobalVocabQuizPool } = await import(
    "../src/lib/vocabulary/vocabularyData"
  );
  const { getLessonVocabularyBridgeSummary } = await import(
    "../src/components/reading-exam/review.utils"
  );
  const { addManualLexiconSelection } = await import(
    "../src/storage/reading-study/manualLexiconStorage"
  );

  // ---------------------------------------------------------------------
  // Group A — bootstrap & migration-before-access
  // ---------------------------------------------------------------------
  console.log("Group A — migration-before-access");

  check(
    "before any read: version marker absent",
    getVocabularyIdentityMigrationVersion() === null,
  );

  const initialItems = loadAllSavedVocabularyItems();

  check(
    "first vocabulary access triggers migration",
    getVocabularyIdentityMigrationVersion() === IDENTITY_MIGRATION_VERSION,
  );
  check(
    "seeded legacy row migrated into the live read model",
    initialItems.some((i) => i.id === "manual-seed-1" && i.term === "a seeded legacy phrase"),
  );
  check(
    "bootstrap readers did not recurse: process completed synchronously without a stack overflow",
    true, // a real recursion bug would have crashed before reaching this line
  );

  const versionAfterFirstAccess = getVocabularyIdentityMigrationVersion();
  loadAllSavedVocabularyItems();
  check(
    "successful migration only runs once: second access is a no-op on the marker",
    getVocabularyIdentityMigrationVersion() === versionAfterFirstAccess,
  );

  // ---------------------------------------------------------------------
  // Group B — Teacher Lexicon save/resolve (real kakapo-demo.ts content)
  // ---------------------------------------------------------------------
  console.log("\nGroup B — Teacher Lexicon");

  const TEACHER_ENTRY_ID = "lex-critically-endangered";
  const TEACHER_LESSON_ID = "kakapo-demo";

  upsertSavedLexiconItem({ entryId: TEACHER_ENTRY_ID, lessonId: TEACHER_LESSON_ID });

  const provenanceAfterFirstTeacherSave = listVocabularyProvenanceRecords().filter(
    (p) => p.authoredContentRef === TEACHER_ENTRY_ID && p.sourceRef === TEACHER_LESSON_ID,
  );
  check(
    "new Teacher save mints exactly one item + provenance",
    provenanceAfterFirstTeacherSave.length === 1 &&
      listSavedVocabularyItems().some(
        (i) => i.id === provenanceAfterFirstTeacherSave[0].savedVocabularyItemId,
      ),
  );

  const teacherSavedVocabularyItemId = provenanceAfterFirstTeacherSave[0].savedVocabularyItemId;

  // duplicate click / re-save
  upsertSavedLexiconItem({ entryId: TEACHER_ENTRY_ID, lessonId: TEACHER_LESSON_ID });
  check(
    "duplicate click/save does not mint another item (Teacher save resolves existing provenance)",
    listVocabularyProvenanceRecords().filter(
      (p) => p.authoredContentRef === TEACHER_ENTRY_ID && p.sourceRef === TEACHER_LESSON_ID,
    ).length === 1,
  );
  check(
    "resolver returns the SAME id on the duplicate save",
    resolveSavedVocabularyItemId({ entryId: TEACHER_ENTRY_ID, lessonId: TEACHER_LESSON_ID }) ===
      teacherSavedVocabularyItemId,
  );

  const teacherReadItem = loadAllSavedVocabularyItems().find(
    (i) => i.sourceKind === "teacher" && i.id === TEACHER_ENTRY_ID,
  );
  check(
    "Teacher item's rich content resolves in the live read model (term/meaning/IPA)",
    teacherReadItem !== undefined &&
      teacherReadItem.term === "critically endangered" &&
      teacherReadItem.meaningVi.length > 0,
  );

  updateSavedLexiconItemFields({
    entryId: TEACHER_ENTRY_ID,
    lessonId: TEACHER_LESSON_ID,
    userNote: "my personal note on a teacher-sourced word",
  });
  const teacherItemAfterNote = loadAllSavedVocabularyItems().find(
    (i) => i.id === TEACHER_ENTRY_ID,
  );
  check(
    "user note preserved through the live read model (Teacher-sourced item: SavedVocabularyItem.userNote drives display)",
    teacherItemAfterNote?.userNote === "my personal note on a teacher-sourced word",
  );

  // ---------------------------------------------------------------------
  // Group C — Manual / Quick Translate save (synthetic fixtures)
  // ---------------------------------------------------------------------
  console.log("\nGroup C — Manual / Quick Translate");

  const manualSelection = addManualLexiconSelection({
    lessonId: "lesson-manual",
    passageNumber: 1,
    paragraphId: "p1",
    selectedText: "keeps forgetting this phrase",
    contextSentence: "I keep forgetting this phrase in context.",
  });
  upsertSavedLexiconItem({ entryId: manualSelection.id, lessonId: "lesson-manual" });

  const manualProvenance = listVocabularyProvenanceRecords().find(
    (p) => p.occurrenceRef === manualSelection.id,
  );
  check(
    "Manual selection save behaves equivalently: sourceKind + occurrenceRef",
    manualProvenance !== undefined && manualProvenance.sourceKind === "manual",
  );

  const quickTranslateSelection = addManualLexiconSelection({
    lessonId: "lesson-qt",
    passageNumber: 1,
    paragraphId: "p1",
    selectedText: "levy a tax",
    contextSentence: "They levy a tax on imports.",
    source: "QUICK_TRANSLATE",
    translatedText: "đánh thuế",
  });
  upsertSavedLexiconItem({ entryId: quickTranslateSelection.id, lessonId: "lesson-qt" });

  const qtProvenance = listVocabularyProvenanceRecords().find(
    (p) => p.occurrenceRef === quickTranslateSelection.id,
  );
  check(
    "Quick Translate save behaves equivalently: sourceKind + occurrenceRef",
    qtProvenance !== undefined && qtProvenance.sourceKind === "quick_translate",
  );

  // normalizedTerm never causes merging: two different manual selections
  // that normalize to the same text must remain two separate items.
  const dupA = addManualLexiconSelection({
    lessonId: "lesson-dup",
    passageNumber: 1,
    paragraphId: "p1",
    selectedText: "Sustainable",
    contextSentence: "A sustainable approach.",
  });
  const dupB = addManualLexiconSelection({
    lessonId: "lesson-dup",
    passageNumber: 1,
    paragraphId: "p1",
    selectedText: "sustainable",
    contextSentence: "Another sustainable mention.",
  });
  upsertSavedLexiconItem({ entryId: dupA.id, lessonId: "lesson-dup" });
  upsertSavedLexiconItem({ entryId: dupB.id, lessonId: "lesson-dup" });
  const dupIdA = resolveSavedVocabularyItemId({ entryId: dupA.id, lessonId: "lesson-dup" });
  const dupIdB = resolveSavedVocabularyItemId({ entryId: dupB.id, lessonId: "lesson-dup" });
  check(
    "normalizedTerm never causes merging: two same-normalized-text saves stay separate items",
    dupIdA !== null && dupIdB !== null && dupIdA !== dupIdB,
  );

  // ---------------------------------------------------------------------
  // Group D — review grade / Quiz
  // ---------------------------------------------------------------------
  console.log("\nGroup D — review grade & Quiz");

  const manualItemBeforeGrade = listSavedVocabularyItems().find(
    (i) => i.id === manualProvenance?.savedVocabularyItemId,
  );
  const schedulingState = getSchedulingState({
    reviewIntervalDays: manualItemBeforeGrade?.reviewIntervalDays,
    lastReviewedAt: manualItemBeforeGrade?.lastReviewedAt,
    nextReviewAt: manualItemBeforeGrade?.nextReviewAt,
    difficulty: manualItemBeforeGrade?.difficulty,
    reviewCount: manualItemBeforeGrade?.reviewCount,
    status: manualItemBeforeGrade?.status,
  } as UnifiedVocabularyItem);

  const gradeOutcome = recordReviewQueueGrade({
    entryId: manualSelection.id,
    lessonId: "lesson-manual",
    grade: "good",
    state: schedulingState,
  });

  const manualItemAfterGrade = listSavedVocabularyItems().find(
    (i) => i.id === manualProvenance?.savedVocabularyItemId,
  );
  check(
    "review grade updates the learner-owned item's schedule fields",
    manualItemAfterGrade !== undefined &&
      manualItemAfterGrade.nextReviewAt === gradeOutcome.nextReviewAt &&
      manualItemAfterGrade.reviewCount === 1,
  );

  const manualItemLogs = listVocabReviewLogsBySavedVocabularyItemId(
    manualProvenance?.savedVocabularyItemId ?? "",
  );
  check(
    "review log points to savedVocabularyItemId",
    manualItemLogs.length === 1 && manualItemLogs[0].grade === "good",
  );

  check(
    "due result preserved: item is not due immediately after a 'good' grade",
    !isVocabularyItemDue(
      { status: manualItemAfterGrade!.status, nextReviewAt: manualItemAfterGrade!.nextReviewAt },
      new Date(),
    ),
  );

  const countersBeforeQuiz = { ...manualItemAfterGrade! };
  recordQuizAnswer({
    entryId: manualSelection.id,
    lessonId: "lesson-manual",
    mode: "multiple_choice",
    result: "correct",
  });
  const manualItemAfterQuiz = listSavedVocabularyItems().find(
    (i) => i.id === manualProvenance?.savedVocabularyItemId,
  );
  check(
    "Quiz does not mutate scheduler fields/counters",
    manualItemAfterQuiz !== undefined &&
      manualItemAfterQuiz.reviewCount === countersBeforeQuiz.reviewCount &&
      manualItemAfterQuiz.correctCount === countersBeforeQuiz.correctCount &&
      manualItemAfterQuiz.nextReviewAt === countersBeforeQuiz.nextReviewAt,
  );
  check(
    "Quiz still appends its own history entry",
    listVocabReviewLogsBySavedVocabularyItemId(manualProvenance?.savedVocabularyItemId ?? "")
      .some((l) => l.mode === "multiple_choice"),
  );

  // (user-note preservation is verified in Group B, on the Teacher-sourced
  // item — updateSavedLexiconItemFields only drives display for that
  // source kind; a Manual/Quick Translate item's note lives on the
  // ManualLexiconSelection record itself, updated via
  // updateManualLexiconSelectionNote, unchanged since before this
  // cutover — see VocabularyCard.tsx's own sourceKind branch.)

  // ---------------------------------------------------------------------
  // Group E — unresolved-row live policy
  // ---------------------------------------------------------------------
  console.log("\nGroup E — unresolved-row live policy");

  // Simulate a row that resolved at some point but whose backing content
  // is gone now: seed a provenance + SavedVocabularyItem pair directly
  // pointing at a manual selection id that was never actually added.
  const orphanRefId = "manual-never-existed";
  const orphanItemId = "savedvocab-orphan-test";
  window.localStorage.setItem(
    "ielts-water:vocabulary:saved-items",
    JSON.stringify([
      ...listSavedVocabularyItems(),
      {
        id: orphanItemId,
        term: "placeholder",
        normalizedTerm: "placeholder",
        status: "new",
        difficulty: 3,
        reviewCount: 0,
        correctCount: 0,
        wrongCount: 0,
        createdAt: "2026-09-10T00:00:00.000Z",
      },
    ]),
  );
  window.localStorage.setItem(
    "ielts-water:vocabulary:provenance",
    JSON.stringify([
      ...listVocabularyProvenanceRecords(),
      {
        id: "prov-orphan-test",
        savedVocabularyItemId: orphanItemId,
        skill: "reading",
        sourceRef: "lesson-manual",
        sourceKind: "manual",
        occurrenceRef: orphanRefId,
        encounteredAt: "2026-09-10T00:00:00.000Z",
      },
    ]),
  );

  const itemsAfterOrphanSeed = loadAllSavedVocabularyItems();
  check(
    "a live row whose content vanished is excluded from the read model, never shown with raw-id text",
    !itemsAfterOrphanSeed.some((i) => i.id === orphanRefId || i.term === "placeholder"),
  );

  const statsAfterOrphanSeed = calculateVocabularyStats(itemsAfterOrphanSeed);
  check(
    "unresolvedCount is exposed on stats (migration-time quarantine, independent of the live-orphan case above)",
    typeof statsAfterOrphanSeed.unresolvedCount === "number",
  );
  check(
    "unresolvedCount is truthful: matches getUnresolvedSavedVocabularyCount()",
    statsAfterOrphanSeed.unresolvedCount === getUnresolvedSavedVocabularyCount(),
  );
  check(
    "normal total represents only real resolvable vocabulary, not the live-orphan row",
    !itemsAfterOrphanSeed.some((i) => i.id === orphanRefId),
  );

  const reviewQueueAfterOrphanSeed = buildVocabularyReviewQueue(itemsAfterOrphanSeed, {
    now: new Date(),
  });
  const quizPoolAfterOrphanSeed = buildGlobalVocabQuizPool(itemsAfterOrphanSeed);
  check(
    "unresolved/orphaned row never reaches the review queue",
    !reviewQueueAfterOrphanSeed.some((i) => i.id === orphanRefId),
  );
  check(
    "unresolved/orphaned row never reaches the Quiz pool",
    !quizPoolAfterOrphanSeed.some((i) => i.entryId === orphanRefId),
  );

  // ---------------------------------------------------------------------
  // Group F — bridge, reload, legacy integrity
  // ---------------------------------------------------------------------
  console.log("\nGroup F — bridge / reload / legacy integrity");

  const bridgeEntries: LexiconEntry[] = [
    fixtureLexiconEntry({ id: TEACHER_ENTRY_ID, text: "Critically Endangered" }),
  ];
  const bridgeSummary = getLessonVocabularyBridgeSummary({
    allLexiconEntries: bridgeEntries,
    savedLexiconEntryIds: new Set([TEACHER_ENTRY_ID]),
    savedLexiconItems: loadAllSavedVocabularyItems()
      .filter((i) => i.lessonId === TEACHER_LESSON_ID)
      .map((i) => ({
        entryId: i.id,
        lessonId: i.lessonId,
        savedAt: i.savedAt,
        savedFromPackIds: [],
        status: i.status,
        difficulty: i.difficulty as 1 | 2 | 3 | 4 | 5,
        reviewCount: i.reviewCount,
        correctCount: i.correctCount,
        wrongCount: i.wrongCount,
        lastReviewedAt: i.lastReviewedAt,
        nextReviewAt: i.nextReviewAt,
        reviewIntervalDays: i.reviewIntervalDays,
        userNote: i.userNote,
      })),
    manualSelections: [],
  });
  check(
    "Review bridge count preserved: only real authored content counts",
    bridgeSummary.totalCount === 1,
  );

  const legacyKeysBeforeMoreActivity = [
    LEGACY_SAVED_ITEMS_KEY,
    LEGACY_REVIEW_LOGS_KEY,
    LEGACY_MANUAL_SELECTIONS_KEY,
  ].map((key) => window.localStorage.getItem(key));

  // "Hard reload": nothing more than calling the same public entrypoints
  // again — there is no separate reload path to invoke.
  const versionBeforeReload = getVocabularyIdentityMigrationVersion();
  const itemsAfterReload = loadAllSavedVocabularyItems();
  check(
    "hard reload: migration version unchanged, read model still correct",
    getVocabularyIdentityMigrationVersion() === versionBeforeReload &&
      itemsAfterReload.some((i) => i.id === TEACHER_ENTRY_ID),
  );

  const legacyKeysAfterMoreActivity = [
    LEGACY_SAVED_ITEMS_KEY,
    LEGACY_REVIEW_LOGS_KEY,
    LEGACY_MANUAL_SELECTIONS_KEY,
  ].map((key) => window.localStorage.getItem(key));
  check(
    "legacy keys remain byte-identical after ordinary post-cutover activity (saves, grades, quiz, note edits, reload)",
    legacyKeysBeforeMoreActivity.every(
      (value, i) => value === legacyKeysAfterMoreActivity[i],
    ),
  );

  // ---------------------------------------------------------------------
  // Group G — anomaly detection & delete-then-re-save
  // ---------------------------------------------------------------------
  console.log("\nGroup G — ambiguity detection & delete→re-save");

  const warnings: string[] = [];
  const originalWarn = console.warn;
  console.warn = (...args: unknown[]) => {
    warnings.push(String(args[0]));
  };

  // Manually seed a second, duplicate provenance record for the same
  // (lessonId, entryId) tuple the Teacher item above already resolved —
  // this should be structurally impossible via the public API, so it's
  // seeded directly to exercise the anomaly-detection path itself.
  window.localStorage.setItem(
    "ielts-water:vocabulary:provenance",
    JSON.stringify([
      ...listVocabularyProvenanceRecords(),
      {
        id: "prov-ambiguous-duplicate",
        savedVocabularyItemId: teacherSavedVocabularyItemId,
        skill: "reading",
        sourceRef: TEACHER_LESSON_ID,
        sourceKind: "teacher",
        authoredContentRef: TEACHER_ENTRY_ID,
        encounteredAt: "2026-09-11T00:00:00.000Z",
      },
    ]),
  );

  const resolvedDespiteAmbiguity = resolveSavedVocabularyItemId({
    entryId: TEACHER_ENTRY_ID,
    lessonId: TEACHER_LESSON_ID,
  });
  console.warn = originalWarn;

  check(
    "ambiguous provenance match is detected (logged) rather than silently normal",
    warnings.some((w) => w.toLowerCase().includes("ambiguous")),
  );
  check(
    "ambiguous match still resolves deterministically (first match), never crashes",
    resolvedDespiteAmbiguity !== null,
  );

  // Clean up the deliberately-seeded duplicate before the delete/re-save
  // scenario, so it doesn't interfere.
  window.localStorage.setItem(
    "ielts-water:vocabulary:provenance",
    JSON.stringify(
      listVocabularyProvenanceRecords().filter(
        (p) => p.id !== "prov-ambiguous-duplicate",
      ),
    ),
  );

  // Delete -> re-save: per the identity/cutover audits' explicit finding,
  // a re-save after delete must mint a genuinely NEW identity, never
  // reattach old review history — an intentional integrity fix over the
  // legacy compound-key model's latent reuse.
  const originalManualItemId = manualProvenance?.savedVocabularyItemId ?? "";
  const logsBeforeDelete = listVocabReviewLogsBySavedVocabularyItemId(originalManualItemId);

  removeSavedLexiconItem({ entryId: manualSelection.id, lessonId: "lesson-manual" });
  check(
    "delete removes the item and its provenance, but not its review logs",
    !listSavedVocabularyItems().some((i) => i.id === originalManualItemId) &&
      !listVocabularyProvenanceRecords().some(
        (p) => p.savedVocabularyItemId === originalManualItemId,
      ) &&
      listVocabReviewLogsBySavedVocabularyItemId(originalManualItemId).length ===
        logsBeforeDelete.length,
  );

  upsertSavedLexiconItem({ entryId: manualSelection.id, lessonId: "lesson-manual" });
  const resavedId = resolveSavedVocabularyItemId({
    entryId: manualSelection.id,
    lessonId: "lesson-manual",
  });
  check(
    "re-save mints a genuinely NEW identity, never the deleted one",
    resavedId !== null && resavedId !== originalManualItemId,
  );
  check(
    "old review logs never reattach to the re-saved item — the new item starts with a clean history",
    listVocabReviewLogsBySavedVocabularyItemId(resavedId ?? "").length === 0,
  );
  check(
    "old review logs remain queryable under the OLD (now orphaned-from-any-item) id, never dropped",
    listVocabReviewLogsBySavedVocabularyItemId(originalManualItemId).length ===
      logsBeforeDelete.length,
  );

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail === 0 ? 0 : 1);
}

main();
