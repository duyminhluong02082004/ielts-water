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
    setVocabularyItemFavorite,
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
  const {
    loadAllSavedVocabularyItems,
    calculateVocabularyStats,
    filterAndSortVocabularyItems,
    listVocabularyCollectionsWithResolvedCounts,
    filterItemsByCollection,
    listResolvedCollectionsForItem,
    deleteVocabularyLibraryItem,
  } = await import("../src/lib/vocabulary/vocabularyData");
  const { createVocabularyCollection, addItemToCollection, removeItemFromCollection } =
    await import("../src/storage/reading-study/vocabularyCollectionStorage");
  const {
    isVocabularyItemDue,
    getSchedulingState,
    buildVocabularyReviewQueue,
    summarizeVocabularyReviewQueue,
  } = await import("../src/lib/vocabulary/reviewQueue");
  const { MS_PER_DAY } = await import("../src/lib/vocabulary/reviewScheduler");
  const { buildGlobalVocabQuizPool } = await import(
    "../src/lib/vocabulary/vocabularyData"
  );
  const { getLessonVocabularyBridgeSummary } = await import(
    "../src/components/reading-exam/review.utils"
  );
  const {
    addManualLexiconSelection,
    removeManualLexiconSelection,
    listAllManualLexiconSelections,
  } = await import("../src/storage/reading-study/manualLexiconStorage");
  const { resolveOrCreateSavedVocabularyItemId } = await import(
    "../src/storage/reading-study/vocabularyIdentityStorage"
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

  // ---------------------------------------------------------------------
  // Group H — provenance-first resolution [Foundation B fix, post-browser-QA]
  //
  // Reproduces the exact real-UI call order that a real browser QA pass
  // found broken: VocabularyCard.tsx's handleDelete calls
  // removeManualLexiconSelection(item.id) BEFORE removeSavedLexiconItem
  // ({ entryId, lessonId }) for manual/quick_translate items. The
  // resolver must resolve identity from persisted VocabularyProvenance
  // directly, not by re-classifying entryId against the CURRENT source
  // maps, or this exact sequence silently no-ops and leaks a dead
  // SavedVocabularyItem + VocabularyProvenance pair forever.
  // ---------------------------------------------------------------------
  console.log("\nGroup H — provenance-first resolution (Foundation B fix)");

  // H1 — Manual: real delete order (selection removed first)
  const manualDeleteOrderSelection = addManualLexiconSelection({
    lessonId: "lesson-manual-delete-order",
    passageNumber: 1,
    paragraphId: "p1",
    selectedText: "delete order regression phrase",
    contextSentence: "A delete order regression phrase in context.",
  });
  upsertSavedLexiconItem({
    entryId: manualDeleteOrderSelection.id,
    lessonId: "lesson-manual-delete-order",
  });
  const manualDeleteOrderItemId = resolveSavedVocabularyItemId({
    entryId: manualDeleteOrderSelection.id,
    lessonId: "lesson-manual-delete-order",
  });
  check(
    "H1 setup: Manual item saved (item + provenance exist)",
    manualDeleteOrderItemId !== null &&
      listSavedVocabularyItems().some((i) => i.id === manualDeleteOrderItemId),
  );

  // Real call order: source record removed FIRST, exactly like
  // VocabularyCard.tsx's handleDelete.
  removeManualLexiconSelection(manualDeleteOrderSelection.id);
  removeSavedLexiconItem({
    entryId: manualDeleteOrderSelection.id,
    lessonId: "lesson-manual-delete-order",
  });
  check(
    "H1 Manual: delete-after-selection-removed removes the SavedVocabularyItem",
    !listSavedVocabularyItems().some((i) => i.id === manualDeleteOrderItemId),
  );
  check(
    "H1 Manual: delete-after-selection-removed removes the VocabularyProvenance",
    !listVocabularyProvenanceRecords().some(
      (p) => p.savedVocabularyItemId === manualDeleteOrderItemId,
    ),
  );
  check(
    "H1 Manual: no invisible dead learner item remains in the live read model",
    !loadAllSavedVocabularyItems().some((i) => i.id === manualDeleteOrderItemId),
  );

  // H2 — Quick Translate: same real delete order
  const qtDeleteOrderSelection = addManualLexiconSelection({
    lessonId: "lesson-qt-delete-order",
    passageNumber: 1,
    paragraphId: "p1",
    selectedText: "quick translate delete order phrase",
    contextSentence: "A quick translate delete order phrase in context.",
    source: "QUICK_TRANSLATE",
    translatedText: "cụm từ kiểm tra thứ tự xóa",
  });
  upsertSavedLexiconItem({
    entryId: qtDeleteOrderSelection.id,
    lessonId: "lesson-qt-delete-order",
  });
  const qtDeleteOrderItemId = resolveSavedVocabularyItemId({
    entryId: qtDeleteOrderSelection.id,
    lessonId: "lesson-qt-delete-order",
  });
  check(
    "H2 setup: Quick Translate item saved (item + provenance exist)",
    qtDeleteOrderItemId !== null &&
      listSavedVocabularyItems().some((i) => i.id === qtDeleteOrderItemId),
  );

  removeManualLexiconSelection(qtDeleteOrderSelection.id);
  removeSavedLexiconItem({
    entryId: qtDeleteOrderSelection.id,
    lessonId: "lesson-qt-delete-order",
  });
  check(
    "H2 Quick Translate: delete-after-selection-removed removes the SavedVocabularyItem",
    !listSavedVocabularyItems().some((i) => i.id === qtDeleteOrderItemId),
  );
  check(
    "H2 Quick Translate: delete-after-selection-removed removes the VocabularyProvenance",
    !listVocabularyProvenanceRecords().some(
      (p) => p.savedVocabularyItemId === qtDeleteOrderItemId,
    ),
  );
  check(
    "H2 Quick Translate: no invisible dead learner item remains in the live read model",
    !loadAllSavedVocabularyItems().some((i) => i.id === qtDeleteOrderItemId),
  );

  // H3 — Teacher: existing deletion still works (regression guard on the
  // unaffected source kind — Teacher content is static lesson data, never
  // deleted by this flow, so this simply confirms no unintended change).
  removeSavedLexiconItem({ entryId: TEACHER_ENTRY_ID, lessonId: TEACHER_LESSON_ID });
  check(
    "H3 Teacher: delete still removes the item and its provenance",
    resolveSavedVocabularyItemId({
      entryId: TEACHER_ENTRY_ID,
      lessonId: TEACHER_LESSON_ID,
    }) === null,
  );

  // H4 — existing source resolution: a provenance resolves even when its
  // original content/occurrence record is absent — checked directly
  // (independent of delete), by seeding a provenance whose occurrenceRef
  // was never added as a manual selection at all.
  const neverExistedOccurrenceRef = "manual-selection-never-existed";
  const resolutionOnlyItemId = "savedvocab-resolution-only-test";
  window.localStorage.setItem(
    "ielts-water:vocabulary:saved-items",
    JSON.stringify([
      ...listSavedVocabularyItems(),
      {
        id: resolutionOnlyItemId,
        term: "resolution only term",
        normalizedTerm: "resolution only term",
        status: "new",
        difficulty: 3,
        reviewCount: 0,
        correctCount: 0,
        wrongCount: 0,
        createdAt: "2026-09-12T00:00:00.000Z",
      },
    ]),
  );
  window.localStorage.setItem(
    "ielts-water:vocabulary:provenance",
    JSON.stringify([
      ...listVocabularyProvenanceRecords(),
      {
        id: "prov-resolution-only-test",
        savedVocabularyItemId: resolutionOnlyItemId,
        skill: "reading",
        sourceRef: "lesson-resolution-only",
        sourceKind: "manual",
        occurrenceRef: neverExistedOccurrenceRef,
        encounteredAt: "2026-09-12T00:00:00.000Z",
      },
    ]),
  );
  check(
    "H4: resolveSavedVocabularyItemId finds an existing provenance whose source record is absent/never existed",
    resolveSavedVocabularyItemId({
      entryId: neverExistedOccurrenceRef,
      lessonId: "lesson-resolution-only",
    }) === resolutionOnlyItemId,
  );
  // Clean up — this row is intentionally unresolvable-by-content and
  // would otherwise be excluded from later read-model checks anyway, but
  // remove it explicitly so it can't mask a later assertion.
  window.localStorage.setItem(
    "ielts-water:vocabulary:saved-items",
    JSON.stringify(
      listSavedVocabularyItems().filter((i) => i.id !== resolutionOnlyItemId),
    ),
  );
  window.localStorage.setItem(
    "ielts-water:vocabulary:provenance",
    JSON.stringify(
      listVocabularyProvenanceRecords().filter(
        (p) => p.savedVocabularyItemId !== resolutionOnlyItemId,
      ),
    ),
  );

  // H5 — new save: no provenance present, save still classifies + creates
  // exactly one new item + provenance.
  const freshManualSelection = addManualLexiconSelection({
    lessonId: "lesson-fresh-save",
    passageNumber: 1,
    paragraphId: "p1",
    selectedText: "a genuinely fresh save",
    contextSentence: "This is a genuinely fresh save in context.",
  });
  const provenanceCountBeforeFreshSave = listVocabularyProvenanceRecords().length;
  const freshSaveId = resolveOrCreateSavedVocabularyItemId({
    entryId: freshManualSelection.id,
    lessonId: "lesson-fresh-save",
  });
  check(
    "H5: new save with no existing provenance classifies the source and mints exactly one item + provenance",
    listVocabularyProvenanceRecords().length === provenanceCountBeforeFreshSave + 1 &&
      listSavedVocabularyItems().some((i) => i.id === freshSaveId),
  );

  // H6 — duplicate save: existing provenance prevents a second identity
  // from being minted (provenance-first lookup short-circuits before any
  // classification runs).
  const provenanceCountBeforeDuplicateSave = listVocabularyProvenanceRecords().length;
  const duplicateSaveId = resolveOrCreateSavedVocabularyItemId({
    entryId: freshManualSelection.id,
    lessonId: "lesson-fresh-save",
  });
  check(
    "H6: duplicate save on the same reference reuses the existing identity, mints nothing new",
    duplicateSaveId === freshSaveId &&
      listVocabularyProvenanceRecords().length === provenanceCountBeforeDuplicateSave,
  );

  // H7 — delete -> re-save through the REAL call order (selection removed
  // first), re-checking the same semantics Group G already covers but
  // through the sequence that actually matters: old evidence must not
  // reattach to the identity minted by the re-save.
  upsertSavedLexiconItem({
    entryId: freshManualSelection.id,
    lessonId: "lesson-fresh-save",
  });
  const preH7DeleteId = resolveSavedVocabularyItemId({
    entryId: freshManualSelection.id,
    lessonId: "lesson-fresh-save",
  });
  const preH7GradeItem = listSavedVocabularyItems().find(
    (i) => i.id === preH7DeleteId,
  );
  const gradeStateForH7 = getSchedulingState({
    reviewIntervalDays: preH7GradeItem?.reviewIntervalDays,
    lastReviewedAt: preH7GradeItem?.lastReviewedAt,
    nextReviewAt: preH7GradeItem?.nextReviewAt,
    difficulty: preH7GradeItem?.difficulty,
    reviewCount: preH7GradeItem?.reviewCount,
    status: preH7GradeItem?.status,
  } as UnifiedVocabularyItem);
  recordReviewQueueGrade({
    entryId: freshManualSelection.id,
    lessonId: "lesson-fresh-save",
    grade: "good",
    state: gradeStateForH7,
  });
  const h7LogsBeforeDelete = listVocabReviewLogsBySavedVocabularyItemId(
    preH7DeleteId ?? "",
  );
  check(
    "H7 setup: item reviewed once before delete",
    h7LogsBeforeDelete.length === 1,
  );

  removeManualLexiconSelection(freshManualSelection.id);
  removeSavedLexiconItem({
    entryId: freshManualSelection.id,
    lessonId: "lesson-fresh-save",
  });
  check(
    "H7: real delete order removes the item and provenance (fix confirmed on this reference too)",
    !listSavedVocabularyItems().some((i) => i.id === preH7DeleteId) &&
      !listVocabularyProvenanceRecords().some(
        (p) => p.savedVocabularyItemId === preH7DeleteId,
      ),
  );

  const reSavedFreshSelection = addManualLexiconSelection({
    lessonId: "lesson-fresh-save",
    passageNumber: 1,
    paragraphId: "p1",
    selectedText: "a genuinely fresh save",
    contextSentence: "This is a genuinely fresh save in context.",
  });
  upsertSavedLexiconItem({
    entryId: reSavedFreshSelection.id,
    lessonId: "lesson-fresh-save",
  });
  const h7ResavedId = resolveSavedVocabularyItemId({
    entryId: reSavedFreshSelection.id,
    lessonId: "lesson-fresh-save",
  });
  check(
    "H7: re-save after real-order delete mints a genuinely NEW identity",
    h7ResavedId !== null && h7ResavedId !== preH7DeleteId,
  );
  check(
    "H7: old review evidence does not reattach to the re-saved identity",
    listVocabReviewLogsBySavedVocabularyItemId(h7ResavedId ?? "").length === 0,
  );
  check(
    "H7: old review evidence remains queryable under the old, now-orphaned id",
    listVocabReviewLogsBySavedVocabularyItemId(preH7DeleteId ?? "").length ===
      h7LogsBeforeDelete.length,
  );

  // ---------------------------------------------------------------------
  // Group I — VOC-10 Phase 0: savedVocabularyItemId exposure
  //
  // Self-contained (fresh, never-before-used ids in this script) so it
  // does not depend on where earlier groups left TEACHER_ENTRY_ID/
  // manualSelection/quickTranslateSelection — several of those are
  // deleted or delete->re-saved by Groups E-H. Covers Teacher, Manual and
  // Quick Translate, per VOC-10 Phase 0's explicit scope: no new resolver
  // logic, no normalized-term lookup, no source-id promotion — this group
  // only proves the additive read-model field is correct.
  // ---------------------------------------------------------------------
  console.log("\nGroup I — VOC-10 Phase 0: savedVocabularyItemId");

  const PHASE0_TEACHER_ENTRY_ID = "lex-nocturnal";
  const PHASE0_TEACHER_LESSON_ID = "kakapo-demo";
  upsertSavedLexiconItem({
    entryId: PHASE0_TEACHER_ENTRY_ID,
    lessonId: PHASE0_TEACHER_LESSON_ID,
  });

  const phase0Manual = addManualLexiconSelection({
    lessonId: "lesson-voc10-phase0-manual",
    passageNumber: 1,
    paragraphId: "p1",
    selectedText: "a phase zero manual phrase",
    contextSentence: "A phase zero manual phrase in context.",
  });
  upsertSavedLexiconItem({
    entryId: phase0Manual.id,
    lessonId: "lesson-voc10-phase0-manual",
  });

  const phase0QuickTranslate = addManualLexiconSelection({
    lessonId: "lesson-voc10-phase0-qt",
    passageNumber: 1,
    paragraphId: "p1",
    selectedText: "spread the cost",
    contextSentence: "They spread the cost across the year.",
    source: "QUICK_TRANSLATE",
    translatedText: "dàn trải chi phí",
  });
  upsertSavedLexiconItem({
    entryId: phase0QuickTranslate.id,
    lessonId: "lesson-voc10-phase0-qt",
  });

  // Two independent read-model calls — proves stability across
  // reload/read cycles, not just within a single array.
  const phase0ReadA = loadAllSavedVocabularyItems();
  const phase0ReadB = loadAllSavedVocabularyItems();

  const phase0Cases = [
    {
      label: "Teacher",
      legacyId: PHASE0_TEACHER_ENTRY_ID,
      canonicalId: resolveSavedVocabularyItemId({
        entryId: PHASE0_TEACHER_ENTRY_ID,
        lessonId: PHASE0_TEACHER_LESSON_ID,
      }),
      a: phase0ReadA.find(
        (i) => i.sourceKind === "teacher" && i.id === PHASE0_TEACHER_ENTRY_ID,
      ),
      b: phase0ReadB.find(
        (i) => i.sourceKind === "teacher" && i.id === PHASE0_TEACHER_ENTRY_ID,
      ),
    },
    {
      label: "Manual",
      legacyId: phase0Manual.id,
      canonicalId: resolveSavedVocabularyItemId({
        entryId: phase0Manual.id,
        lessonId: "lesson-voc10-phase0-manual",
      }),
      a: phase0ReadA.find((i) => i.id === phase0Manual.id),
      b: phase0ReadB.find((i) => i.id === phase0Manual.id),
    },
    {
      label: "Quick Translate",
      legacyId: phase0QuickTranslate.id,
      canonicalId: resolveSavedVocabularyItemId({
        entryId: phase0QuickTranslate.id,
        lessonId: "lesson-voc10-phase0-qt",
      }),
      a: phase0ReadA.find((i) => i.id === phase0QuickTranslate.id),
      b: phase0ReadB.find((i) => i.id === phase0QuickTranslate.id),
    },
  ];

  for (const { label, legacyId, canonicalId, a, b } of phase0Cases) {
    check(
      `${label}: read model resolves the item`,
      a !== undefined && b !== undefined,
    );
    check(
      `${label}: savedVocabularyItemId is present and non-empty`,
      typeof a?.savedVocabularyItemId === "string" &&
        a.savedVocabularyItemId.length > 0,
    );
    check(
      `${label}: savedVocabularyItemId equals the canonical SavedVocabularyItem.id`,
      canonicalId !== null && a?.savedVocabularyItemId === canonicalId,
    );
    check(
      `${label}: savedVocabularyItemId is stable across two independent read calls`,
      a?.savedVocabularyItemId === b?.savedVocabularyItemId,
    );
    check(
      `${label}: legacy .id is unchanged (still the source ref, not the new id)`,
      a?.id === legacyId && a?.id !== a?.savedVocabularyItemId,
    );
  }

  // ---------------------------------------------------------------------
  // Group J — VOC-10 Phase 1B: Favorites
  //
  // Self-contained (fresh, never-before-used ids), same isolation
  // reasoning as Group I. Covers Teacher, Manual and Quick Translate.
  // ---------------------------------------------------------------------
  console.log("\nGroup J — VOC-10 Phase 1B: Favorites");

  const FAV_TEACHER_ENTRY_ID = "lex-flightless";
  const FAV_TEACHER_LESSON_ID = "kakapo-demo";
  upsertSavedLexiconItem({
    entryId: FAV_TEACHER_ENTRY_ID,
    lessonId: FAV_TEACHER_LESSON_ID,
  });
  const favTeacherId = resolveSavedVocabularyItemId({
    entryId: FAV_TEACHER_ENTRY_ID,
    lessonId: FAV_TEACHER_LESSON_ID,
  })!;

  const favManual = addManualLexiconSelection({
    lessonId: "lesson-voc10-favorites-manual",
    passageNumber: 1,
    paragraphId: "p1",
    selectedText: "a favorites-test manual phrase",
    contextSentence: "A favorites-test manual phrase in context.",
  });
  upsertSavedLexiconItem({
    entryId: favManual.id,
    lessonId: "lesson-voc10-favorites-manual",
  });
  const favManualId = resolveSavedVocabularyItemId({
    entryId: favManual.id,
    lessonId: "lesson-voc10-favorites-manual",
  })!;

  const favQuickTranslate = addManualLexiconSelection({
    lessonId: "lesson-voc10-favorites-qt",
    passageNumber: 1,
    paragraphId: "p1",
    selectedText: "a favorites-test QT phrase",
    contextSentence: "A favorites-test QT phrase in context.",
    source: "QUICK_TRANSLATE",
    translatedText: "cụm từ kiểm tra yêu thích",
  });
  upsertSavedLexiconItem({
    entryId: favQuickTranslate.id,
    lessonId: "lesson-voc10-favorites-qt",
  });
  const favQtId = resolveSavedVocabularyItemId({
    entryId: favQuickTranslate.id,
    lessonId: "lesson-voc10-favorites-qt",
  })!;

  // J1 — an item nobody has favorited yet reads as false, never undefined.
  const preFavRead = loadAllSavedVocabularyItems();
  const preFavTeacher = preFavRead.find((i) => i.savedVocabularyItemId === favTeacherId);
  const preFavManual = preFavRead.find((i) => i.savedVocabularyItemId === favManualId);
  const preFavQt = preFavRead.find((i) => i.savedVocabularyItemId === favQtId);
  check(
    "J1: never-favorited items read isFavorite === false (Teacher/Manual/Quick Translate)",
    preFavTeacher?.isFavorite === false &&
      preFavManual?.isFavorite === false &&
      preFavQt?.isFavorite === false,
  );

  // J2 — favoriting writes true and the read model reflects it, for all three.
  const preFavTeacherSnapshot = listSavedVocabularyItems().find((i) => i.id === favTeacherId)!;
  setVocabularyItemFavorite(favTeacherId, true);
  setVocabularyItemFavorite(favQtId, true);
  const afterFavTeacher = loadAllSavedVocabularyItems().find(
    (i) => i.savedVocabularyItemId === favTeacherId,
  );
  const afterFavQt = loadAllSavedVocabularyItems().find(
    (i) => i.savedVocabularyItemId === favQtId,
  );
  check(
    "J2: favoriting writes isFavorite = true, read model reflects it (Teacher)",
    afterFavTeacher?.isFavorite === true,
  );
  check(
    "J2: favoriting writes isFavorite = true, read model reflects it (Quick Translate)",
    afterFavQt?.isFavorite === true,
  );
  check(
    "J2: Manual item (never favorited) is unaffected by favoriting the other two",
    loadAllSavedVocabularyItems().find((i) => i.savedVocabularyItemId === favManualId)
      ?.isFavorite === false,
  );

  // J3 — unfavoriting writes false, read model reflects it (round-trip on Teacher).
  setVocabularyItemFavorite(favTeacherId, false);
  const afterUnfav = loadAllSavedVocabularyItems().find(
    (i) => i.savedVocabularyItemId === favTeacherId,
  );
  check("J3: unfavoriting writes isFavorite = false", afterUnfav?.isFavorite === false);
  setVocabularyItemFavorite(favTeacherId, true); // restore for the filter checks below

  // J4 — favorite toggling leaves every scheduler/history field untouched.
  const teacherAfterFavorite = listSavedVocabularyItems().find((i) => i.id === favTeacherId)!;
  const provenanceCountAroundFavorite = listVocabularyProvenanceRecords().length;
  const logCountAroundFavorite = listVocabReviewLogsBySavedVocabularyItemId(favTeacherId).length;
  check(
    "J4: favorite toggling leaves status/difficulty/reviewCount/correctCount/wrongCount/nextReviewAt/reviewIntervalDays unchanged",
    teacherAfterFavorite.status === preFavTeacherSnapshot.status &&
      teacherAfterFavorite.difficulty === preFavTeacherSnapshot.difficulty &&
      teacherAfterFavorite.reviewCount === preFavTeacherSnapshot.reviewCount &&
      teacherAfterFavorite.correctCount === preFavTeacherSnapshot.correctCount &&
      teacherAfterFavorite.wrongCount === preFavTeacherSnapshot.wrongCount &&
      teacherAfterFavorite.nextReviewAt === preFavTeacherSnapshot.nextReviewAt &&
      teacherAfterFavorite.reviewIntervalDays === preFavTeacherSnapshot.reviewIntervalDays,
  );
  check(
    "J4: favorite toggling appends no review log and mints no new provenance record",
    logCountAroundFavorite === 0 &&
      listVocabularyProvenanceRecords().length === provenanceCountAroundFavorite,
  );

  // J5 — favoritesOnly filter returns exactly the favorited subset
  // (Teacher + Quick Translate favorited, Manual not), and composes with
  // an existing filter (sourceKind) and with search.
  const allItemsForFilter = loadAllSavedVocabularyItems();
  const favoritesOnlyResult = filterAndSortVocabularyItems(allItemsForFilter, {
    favoritesOnly: true,
  });
  const favoritesOnlyIds = new Set(favoritesOnlyResult.map((i) => i.savedVocabularyItemId));
  check(
    "J5: favoritesOnly returns exactly the favorited subset (Teacher + Quick Translate, not Manual)",
    favoritesOnlyIds.has(favTeacherId) &&
      favoritesOnlyIds.has(favQtId) &&
      !favoritesOnlyIds.has(favManualId),
  );

  const favoritesPlusSourceKind = filterAndSortVocabularyItems(allItemsForFilter, {
    favoritesOnly: true,
    sourceKind: "teacher",
  });
  check(
    "J5: favoritesOnly composes with sourceKind filter (favorited Teacher only, excludes favorited Quick Translate)",
    favoritesPlusSourceKind.some((i) => i.savedVocabularyItemId === favTeacherId) &&
      !favoritesPlusSourceKind.some((i) => i.savedVocabularyItemId === favQtId),
  );

  const favoritesPlusSearch = filterAndSortVocabularyItems(allItemsForFilter, {
    favoritesOnly: true,
    searchQuery: "flightless",
  });
  check(
    "J5: favoritesOnly composes with search (matches the favorited Teacher term, excludes the favorited Quick Translate item)",
    favoritesPlusSearch.some((i) => i.savedVocabularyItemId === favTeacherId) &&
      !favoritesPlusSearch.some((i) => i.savedVocabularyItemId === favQtId),
  );

  // J6 — no source-id-keyed favorite matching exists: an unrelated id is a
  // safe no-op, never resolves/flips anything by term/entryId/lessonId.
  const favoriteCountBeforeNoopCall = listSavedVocabularyItems().filter(
    (i) => i.isFavorite === true,
  ).length;
  setVocabularyItemFavorite("savedvocab-does-not-exist", true);
  const favoriteCountAfterNoopCall = listSavedVocabularyItems().filter(
    (i) => i.isFavorite === true,
  ).length;
  check(
    "J6: favoriting a nonexistent savedVocabularyItemId is a safe no-op (proves the key is the opaque id, not a fuzzy source match)",
    favoriteCountAfterNoopCall === favoriteCountBeforeNoopCall,
  );

  // J7 — deletion removes the favorite state with the row; delete -> re-save
  // mints a new identity that starts unfavorited (no reattachment by term,
  // normalizedTerm, lessonId, entryId, or source reference).
  removeSavedLexiconItem({
    entryId: FAV_TEACHER_ENTRY_ID,
    lessonId: FAV_TEACHER_LESSON_ID,
  });
  check(
    "J7: deleting a favorited item leaves no saved item and no dangling favorite state",
    !listSavedVocabularyItems().some((i) => i.id === favTeacherId) &&
      !loadAllSavedVocabularyItems().some((i) => i.savedVocabularyItemId === favTeacherId),
  );

  upsertSavedLexiconItem({
    entryId: FAV_TEACHER_ENTRY_ID,
    lessonId: FAV_TEACHER_LESSON_ID,
  });
  const favTeacherResavedId = resolveSavedVocabularyItemId({
    entryId: FAV_TEACHER_ENTRY_ID,
    lessonId: FAV_TEACHER_LESSON_ID,
  });
  const favTeacherResaved = loadAllSavedVocabularyItems().find(
    (i) => i.savedVocabularyItemId === favTeacherResavedId,
  );
  check(
    "J7: delete -> re-save mints a new identity and the new item is NOT favorited",
    favTeacherResavedId !== null &&
      favTeacherResavedId !== favTeacherId &&
      favTeacherResaved?.isFavorite === false,
  );

  // J8 — a read/reload cycle preserves favorite state (two independent
  // reads of the still-favorited Quick Translate item, same as Group I's
  // stability proof).
  const reloadReadA = loadAllSavedVocabularyItems().find(
    (i) => i.savedVocabularyItemId === favQtId,
  );
  const reloadReadB = loadAllSavedVocabularyItems().find(
    (i) => i.savedVocabularyItemId === favQtId,
  );
  check(
    "J8: favorite state is stable/preserved across independent read cycles",
    reloadReadA?.isFavorite === true && reloadReadB?.isFavorite === true,
  );

  // ---------------------------------------------------------------------
  // Group K — VOC-10 New != Due V1
  //
  // Self-contained, fresh fixtures. Uses the injected `now` parameter
  // (real callers never pass it) so every timing assertion is exact and
  // deterministic, never a wall-clock race.
  // ---------------------------------------------------------------------
  console.log("\nGroup K — VOC-10 New != Due V1");

  const K_NOW = new Date("2026-01-01T00:00:00.000Z");
  const K_DUE_AT = new Date(K_NOW.getTime() + MS_PER_DAY);
  const K_JUST_AFTER_DUE = new Date(K_DUE_AT.getTime() + 1000);

  const K_TEACHER_ENTRY_ID = "lex-solitary";
  const K_TEACHER_LESSON_ID = "kakapo-demo";

  const kTeacherId = resolveOrCreateSavedVocabularyItemId({
    entryId: K_TEACHER_ENTRY_ID,
    lessonId: K_TEACHER_LESSON_ID,
    now: K_NOW,
  });

  const kManualSelection = addManualLexiconSelection({
    lessonId: "lesson-voc10-newdue-manual",
    passageNumber: 1,
    paragraphId: "p1",
    selectedText: "a new-due manual phrase",
    contextSentence: "A new-due manual phrase in context.",
  });
  const kManualId = resolveOrCreateSavedVocabularyItemId({
    entryId: kManualSelection.id,
    lessonId: "lesson-voc10-newdue-manual",
    now: K_NOW,
  });

  const kQtSelection = addManualLexiconSelection({
    lessonId: "lesson-voc10-newdue-qt",
    passageNumber: 1,
    paragraphId: "p1",
    selectedText: "a new-due quick translate phrase",
    contextSentence: "A new-due quick translate phrase in context.",
    source: "QUICK_TRANSLATE",
    translatedText: "cum tu moi khong den han ngay",
  });
  const kQtId = resolveOrCreateSavedVocabularyItemId({
    entryId: kQtSelection.id,
    lessonId: "lesson-voc10-newdue-qt",
    now: K_NOW,
  });

  const kGroupIds = [kTeacherId, kManualId, kQtId];
  const kGroupItems = () =>
    loadAllSavedVocabularyItems().filter((i) =>
      kGroupIds.includes(i.savedVocabularyItemId),
    );

  // K1-K3 — not due immediately, right at the save instant.
  for (const [label, id] of [
    ["Teacher", kTeacherId],
    ["Manual", kManualId],
    ["Quick Translate", kQtId],
  ] as const) {
    const item = kGroupItems().find((i) => i.savedVocabularyItemId === id);
    check(
      `K1-3: ${label} — new item is not due immediately`,
      item !== undefined && !isVocabularyItemDue(item, K_NOW),
    );
  }

  // K4 — exact deterministic math: nextReviewAt === createdAt + MS_PER_DAY.
  const kTeacherStored = listSavedVocabularyItems().find((i) => i.id === kTeacherId)!;
  check(
    "K4: createdAt equals the injected save instant exactly",
    kTeacherStored.createdAt === K_NOW.toISOString(),
  );
  check(
    "K4: nextReviewAt equals createdAt + MS_PER_DAY exactly",
    kTeacherStored.nextReviewAt === K_DUE_AT.toISOString(),
  );

  // K5 — still present in the read model (Recently Added source data) —
  // never excluded from the item list itself, only from the due queue.
  check(
    "K5: new items remain in the full read model immediately (Recently Added source data)",
    kGroupItems().length === 3,
  );

  // K6 — excluded from the review queue before due time.
  const queueBeforeDue = buildVocabularyReviewQueue(kGroupItems(), { now: K_NOW });
  check(
    "K6: new items are excluded from the review queue before their due time",
    queueBeforeDue.length === 0,
  );

  // K7 — excluded from due/newDue counts before due time.
  const summaryBeforeDue = summarizeVocabularyReviewQueue(kGroupItems(), K_NOW);
  check(
    "K7: new items are excluded from dueCount/newDueCount before their due time",
    summaryBeforeDue.dueCount === 0 && summaryBeforeDue.newDueCount === 0,
  );

  // K8 — at nextReviewAt + 1s, the item becomes due and enters the queue.
  const summaryAfterDue = summarizeVocabularyReviewQueue(kGroupItems(), K_JUST_AFTER_DUE);
  const queueAfterDue = buildVocabularyReviewQueue(kGroupItems(), {
    now: K_JUST_AFTER_DUE,
  });
  check(
    "K8: at nextReviewAt + 1s, all three items are due and enter the queue",
    summaryAfterDue.dueCount === 3 &&
      queueAfterDue.length === 3 &&
      kGroupIds.every((id) => queueAfterDue.some((i) => i.savedVocabularyItemId === id)),
  );

  // K10 — duplicate save does not move nextReviewAt (early-return branch,
  // never reaches the newItem/nextReviewAt-seeding code at all).
  const teacherIdOnDuplicateSave = resolveOrCreateSavedVocabularyItemId({
    entryId: K_TEACHER_ENTRY_ID,
    lessonId: K_TEACHER_LESSON_ID,
    now: new Date(K_NOW.getTime() + 60 * 60 * 1000), // one hour later
  });
  const kTeacherAfterDuplicateSave = listSavedVocabularyItems().find(
    (i) => i.id === kTeacherId,
  )!;
  check(
    "K10: duplicate save resolves the SAME identity, does not move nextReviewAt",
    teacherIdOnDuplicateSave === kTeacherId &&
      kTeacherAfterDuplicateSave.nextReviewAt === K_DUE_AT.toISOString(),
  );

  // K11 — reload (two independent reads) does not move nextReviewAt.
  const readA = listSavedVocabularyItems().find((i) => i.id === kTeacherId)?.nextReviewAt;
  const readB = listSavedVocabularyItems().find((i) => i.id === kTeacherId)?.nextReviewAt;
  check(
    "K11: reload/independent re-read does not move nextReviewAt",
    readA === K_DUE_AT.toISOString() && readB === K_DUE_AT.toISOString(),
  );

  // K12 — Favorite toggle does not move nextReviewAt (reinforces J4's
  // existing byte-for-byte coverage, applied here to this V1 field
  // specifically, on a fresh fixture rather than relying on J's own).
  setVocabularyItemFavorite(kManualId, true);
  const kManualAfterFavorite = listSavedVocabularyItems().find((i) => i.id === kManualId)!;
  check(
    "K12: Favorite toggle does not move nextReviewAt",
    kManualAfterFavorite.nextReviewAt === K_DUE_AT.toISOString(),
  );

  // K13 — delete -> re-save gets a genuinely new identity and a fresh
  // +24h schedule computed from the RE-SAVE's own instant, not inherited.
  removeSavedLexiconItem({
    entryId: K_TEACHER_ENTRY_ID,
    lessonId: K_TEACHER_LESSON_ID,
  });
  const K_RESAVE_NOW = new Date("2026-03-15T09:30:00.000Z");
  const kTeacherResavedId = resolveOrCreateSavedVocabularyItemId({
    entryId: K_TEACHER_ENTRY_ID,
    lessonId: K_TEACHER_LESSON_ID,
    now: K_RESAVE_NOW,
  });
  const kTeacherResaved = listSavedVocabularyItems().find(
    (i) => i.id === kTeacherResavedId,
  )!;
  check(
    "K13: delete -> re-save mints a new identity with its own fresh +24h schedule",
    kTeacherResavedId !== kTeacherId &&
      kTeacherResaved.nextReviewAt ===
        new Date(K_RESAVE_NOW.getTime() + MS_PER_DAY).toISOString() &&
      !isVocabularyItemDue(
        loadAllSavedVocabularyItems().find(
          (i) => i.savedVocabularyItemId === kTeacherResavedId,
        )!,
        K_RESAVE_NOW,
      ),
  );

  // K9 — first scheduling state still has intervalDays === 0, and the
  // first real grade produces the SAME outcome as today's unchanged
  // first-ever-grade case, on a dedicated fixture never touched above.
  const K_GRADE_ENTRY_ID = "lex-forage";
  const kGradeId = resolveOrCreateSavedVocabularyItemId({
    entryId: K_GRADE_ENTRY_ID,
    lessonId: K_TEACHER_LESSON_ID,
    now: K_NOW,
  });
  const kGradeItemBeforeGrade = listSavedVocabularyItems().find((i) => i.id === kGradeId)!;
  const kGradeSchedulingState = getSchedulingState({
    reviewIntervalDays: kGradeItemBeforeGrade.reviewIntervalDays,
    lastReviewedAt: kGradeItemBeforeGrade.lastReviewedAt,
    nextReviewAt: kGradeItemBeforeGrade.nextReviewAt,
    difficulty: kGradeItemBeforeGrade.difficulty,
    reviewCount: kGradeItemBeforeGrade.reviewCount,
    status: kGradeItemBeforeGrade.status,
  } as UnifiedVocabularyItem);
  check(
    "K9: first scheduling state has intervalDays === 0 (the +24h seed is never mistaken for a completed interval)",
    kGradeSchedulingState.intervalDays === 0,
  );

  const kGradeOutcome = recordReviewQueueGrade({
    entryId: K_GRADE_ENTRY_ID,
    lessonId: K_TEACHER_LESSON_ID,
    grade: "good",
    state: kGradeSchedulingState,
    now: K_JUST_AFTER_DUE,
  });
  check(
    "K9: first 'good' grade produces the unchanged first-review scheduler outcome (intervalDays === 1, same as any other first-ever good grade)",
    kGradeOutcome.intervalDays === 1 && kGradeOutcome.status === "learning",
  );

  // K14 — Quiz does not mutate nextReviewAt.
  const kManualBeforeQuiz = listSavedVocabularyItems().find((i) => i.id === kManualId)!;
  recordQuizAnswer({
    entryId: kManualSelection.id,
    lessonId: "lesson-voc10-newdue-manual",
    mode: "multiple_choice",
    result: "correct",
  });
  const kManualAfterQuiz = listSavedVocabularyItems().find((i) => i.id === kManualId)!;
  check(
    "K14: Quiz does not mutate nextReviewAt",
    kManualAfterQuiz.nextReviewAt === kManualBeforeQuiz.nextReviewAt,
  );

  // ---------------------------------------------------------------------
  // Group L — VOC-10 Phase 3B: the resolved-Collection-membership
  // composition layer (vocabularyData.ts's listVocabularyCollectionsWith
  // ResolvedCounts / filterItemsByCollection / listResolvedCollectionsFor
  // Item). Phase 3A's own verify-vocabulary-collections.ts already proves
  // the storage layer (CRUD, cascades, idempotency) exhaustively — this
  // group does not repeat that; it proves the READ-MODEL composition this
  // file already owns (loadAllSavedVocabularyItems/
  // filterAndSortVocabularyItems live here too). Fresh, previously-unused
  // real kakapo-demo entries, so nothing here depends on any earlier
  // group's mutations.
  // ---------------------------------------------------------------------
  console.log("\nGroup L — VOC-10 Phase 3B: resolved Collection membership composition");

  const L_NOW = new Date("2026-02-01T00:00:00.000Z");

  const lItemAId = resolveOrCreateSavedVocabularyItemId({
    entryId: "lex-vegetarian",
    lessonId: "kakapo-demo",
    now: L_NOW,
  });
  const lItemBId = resolveOrCreateSavedVocabularyItemId({
    entryId: "lex-incubation",
    lessonId: "kakapo-demo",
    now: L_NOW,
  });
  const lManualSelection = addManualLexiconSelection({
    lessonId: "lesson-voc10-collection-view-manual",
    passageNumber: 1,
    paragraphId: "p1",
    selectedText: "a manual phrase for the collection view group",
    contextSentence: "A manual phrase for the collection view group, in context.",
  });
  const lItemCId = resolveOrCreateSavedVocabularyItemId({
    entryId: lManualSelection.id,
    lessonId: "lesson-voc10-collection-view-manual",
    now: L_NOW,
  });

  const lCollection1 = createVocabularyCollection("L Test Collection One");
  const lCollection2 = createVocabularyCollection("L Test Collection Two");
  if (!lCollection1.ok || !lCollection2.ok) {
    throw new Error("Group L fixture setup failed: could not create test collections");
  }

  addItemToCollection(lCollection1.collection.id, lItemAId);
  addItemToCollection(lCollection1.collection.id, lItemBId);
  // itemC deliberately never added to collection1 — the negative case for
  // "shows the exact live member subset".
  addItemToCollection(lCollection2.collection.id, lItemAId);

  const lItemsBeforeDelete = loadAllSavedVocabularyItems();

  check(
    "L1: Collection scope resolves to exactly its live members, no more, no less",
    (() => {
      const scoped = filterItemsByCollection(lItemsBeforeDelete, lCollection1.collection.id);
      const scopedIds = scoped.map((i) => i.savedVocabularyItemId).sort();
      return (
        scopedIds.length === 2 &&
        scopedIds.includes(lItemAId) &&
        scopedIds.includes(lItemBId) &&
        !scopedIds.includes(lItemCId)
      );
    })(),
  );

  const lItemA = lItemsBeforeDelete.find((i) => i.savedVocabularyItemId === lItemAId)!;
  check(
    "L2: search/filter composition — collection scope narrows first, then the existing search filter composes on top",
    (() => {
      const scoped = filterItemsByCollection(lItemsBeforeDelete, lCollection1.collection.id);
      const searched = filterAndSortVocabularyItems(scoped, {
        searchQuery: lItemA.term,
        sort: "newest",
      });
      return (
        searched.length === 1 && searched[0].savedVocabularyItemId === lItemAId
      );
    })(),
  );

  check(
    "L3: one item may belong to multiple Collections — resolved for the item, not just the raw row count",
    (() => {
      const resolved = listResolvedCollectionsForItem(lItemAId);
      const resolvedIds = resolved.map((c) => c.id).sort();
      return (
        resolvedIds.length === 2 &&
        resolvedIds.includes(lCollection1.collection.id) &&
        resolvedIds.includes(lCollection2.collection.id)
      );
    })(),
  );

  // L4 — dangling membership (manually injected, bypassing every real
  // API) must never inflate a resolved count.
  const rawCollectionMembershipsKey = "ielts-water:vocabulary:collection-memberships";
  const rawMembershipsBeforeInjection = JSON.parse(
    window.localStorage.getItem(rawCollectionMembershipsKey) || "[]",
  );
  window.localStorage.setItem(
    rawCollectionMembershipsKey,
    JSON.stringify([
      ...rawMembershipsBeforeInjection,
      {
        id: "membership-group-l-dangling",
        collectionId: lCollection1.collection.id,
        savedVocabularyItemId: "savedvocab-group-l-does-not-exist",
        addedAt: L_NOW.toISOString(),
      },
    ]),
  );
  const lCollectionsWithCounts = listVocabularyCollectionsWithResolvedCounts(
    loadAllSavedVocabularyItems(),
  );
  const lCollection1Resolved = lCollectionsWithCounts.find(
    (c) => c.id === lCollection1.collection.id,
  )!;
  check(
    "L4: a dangling membership row (manually injected, unreachable through any real API) never inflates the resolved Collection count",
    lCollection1Resolved.resolvedMemberCount === 2,
  );

  // L5 — canonical vocabulary delete drops the resolved count and removes
  // the item from the Collection's live-scoped set, without touching the
  // Collection itself or its other members.
  removeSavedLexiconItem({ entryId: "lex-incubation", lessonId: "kakapo-demo" });
  const lItemsAfterDelete = loadAllSavedVocabularyItems();
  const lCollectionsAfterDelete = listVocabularyCollectionsWithResolvedCounts(lItemsAfterDelete);
  const lCollection1AfterDelete = lCollectionsAfterDelete.find(
    (c) => c.id === lCollection1.collection.id,
  )!;
  check(
    "L5: Collection's resolved count drops by exactly one after the canonical vocabulary delete of one of its members",
    lCollection1AfterDelete.resolvedMemberCount === 1,
  );
  check(
    "L5: the deleted item no longer appears in the Collection's live-scoped item set",
    !filterItemsByCollection(lItemsAfterDelete, lCollection1.collection.id).some(
      (i) => i.savedVocabularyItemId === lItemBId,
    ),
  );
  check(
    "L5: the Collection's OTHER member is untouched",
    filterItemsByCollection(lItemsAfterDelete, lCollection1.collection.id).some(
      (i) => i.savedVocabularyItemId === lItemAId,
    ),
  );

  // ---------------------------------------------------------------------
  // Group M — VOC-10 Phase 3C: bulk Collection actions. Phase 3A's own
  // verify-vocabulary-collections.ts already exhaustively proves
  // addItemToCollection/removeItemFromCollection/removeSavedVocabulary
  // ItemById for a SINGLE call each (idempotency, cascades, dangling-row
  // tolerance); Group L above already proves the resolved-composition
  // layer for a single Collection. Neither loops N calls — that's the
  // one genuinely new thing Phase 3C's bulk actions introduce at the
  // data layer, so this group proves the LOOP behavior specifically:
  // bulk-add is idempotent across a whole selection, create+bulk-add-
  // from-a-picker-style flow, bulk-remove from one Collection leaves
  // others and the vocabulary itself untouched, and bulk-delete across
  // mixed source kinds cascades every affected Collection's resolved
  // count correctly. Fresh, previously-unused real kakapo-demo entries.
  // ---------------------------------------------------------------------
  console.log("\nGroup M — VOC-10 Phase 3C: bulk Collection actions");

  const M_NOW = new Date("2026-03-01T00:00:00.000Z");

  const mItemAId = resolveOrCreateSavedVocabularyItemId({
    entryId: "lex-vulnerable-to-predators",
    lessonId: "kakapo-demo",
    now: M_NOW,
  });
  const mItemBId = resolveOrCreateSavedVocabularyItemId({
    entryId: "lex-plentiful",
    lessonId: "kakapo-demo",
    now: M_NOW,
  });
  const mItemCId = resolveOrCreateSavedVocabularyItemId({
    entryId: "lex-mammalian-predators",
    lessonId: "kakapo-demo",
    now: M_NOW,
  });
  const mManualSelection = addManualLexiconSelection({
    lessonId: "lesson-voc10-bulk-manual",
    passageNumber: 1,
    paragraphId: "p1",
    selectedText: "a manual phrase for bulk actions",
    contextSentence: "A manual phrase for bulk actions, in context.",
  });
  const mItemDId = resolveOrCreateSavedVocabularyItemId({
    entryId: mManualSelection.id,
    lessonId: "lesson-voc10-bulk-manual",
    now: M_NOW,
  });

  const mBulkSelection = [mItemAId, mItemBId, mItemCId];

  // M1 — bulk-add: loop addItemToCollection over the whole selection.
  const mCollection1 = createVocabularyCollection("M Bulk Collection One");
  if (!mCollection1.ok) throw new Error("Group M fixture setup failed: M Bulk Collection One");
  for (const id of mBulkSelection) {
    addItemToCollection(mCollection1.collection.id, id);
  }
  const mItemsAfterM1 = loadAllSavedVocabularyItems();
  const mCollection1MembersAfterM1 = filterItemsByCollection(
    mItemsAfterM1,
    mCollection1.collection.id,
  ).map((i) => i.savedVocabularyItemId);
  check(
    "M1: bulk-add adds every selected item to the target Collection, none missing/extra",
    mCollection1MembersAfterM1.length === 3 &&
      mBulkSelection.every((id) => mCollection1MembersAfterM1.includes(id)),
  );

  // M2 — bulk-add again over the SAME selection: idempotent, no duplicates.
  for (const id of mBulkSelection) {
    addItemToCollection(mCollection1.collection.id, id);
  }
  const mCollection1MembersAfterM2 = filterItemsByCollection(
    loadAllSavedVocabularyItems(),
    mCollection1.collection.id,
  );
  check(
    "M2: re-running bulk-add over the same selection is idempotent — still exactly 3 members, no duplicates",
    mCollection1MembersAfterM2.length === 3,
  );

  // M3 — create Collection + bulk-add ALL currently selected items, the
  // exact "+ Tạo bộ mới" from-a-bulk-picker flow (create, then add every
  // selected id, in one user-facing action).
  const mCollection2 = createVocabularyCollection("M Bulk Collection Two");
  if (!mCollection2.ok) throw new Error("Group M fixture setup failed: M Bulk Collection Two");
  for (const id of mBulkSelection) {
    addItemToCollection(mCollection2.collection.id, id);
  }
  const mCollection2MembersAfterM3 = filterItemsByCollection(
    loadAllSavedVocabularyItems(),
    mCollection2.collection.id,
  ).map((i) => i.savedVocabularyItemId);
  check(
    "M3: create Collection + bulk-add adds every currently-selected item to the brand-new Collection",
    mCollection2MembersAfterM3.length === 3 &&
      mBulkSelection.every((id) => mCollection2MembersAfterM3.includes(id)),
  );

  // M4 — bulk-remove two of the three selected items from Collection ONE
  // only: Collection Two and the vocabulary itself must be untouched.
  for (const id of [mItemAId, mItemBId]) {
    removeItemFromCollection(mCollection1.collection.id, id);
  }
  const mItemsAfterM4 = loadAllSavedVocabularyItems();
  const mCollection1MembersAfterM4 = filterItemsByCollection(
    mItemsAfterM4,
    mCollection1.collection.id,
  ).map((i) => i.savedVocabularyItemId);
  const mCollection2MembersAfterM4 = filterItemsByCollection(
    mItemsAfterM4,
    mCollection2.collection.id,
  ).map((i) => i.savedVocabularyItemId);
  check(
    "M4: bulk-remove from Collection One leaves only the un-removed item there",
    mCollection1MembersAfterM4.length === 1 && mCollection1MembersAfterM4.includes(mItemCId),
  );
  check(
    "M4: Collection Two (a DIFFERENT Collection) is completely untouched by the bulk-remove",
    mCollection2MembersAfterM4.length === 3 &&
      mBulkSelection.every((id) => mCollection2MembersAfterM4.includes(id)),
  );
  check(
    "M4: the removed items' vocabulary itself is untouched (still in the full read model)",
    mItemsAfterM4.some((i) => i.savedVocabularyItemId === mItemAId) &&
      mItemsAfterM4.some((i) => i.savedVocabularyItemId === mItemBId),
  );

  // M5 — bulk-delete across MIXED source kinds (Teacher + Manual), one of
  // which (mItemC) belongs to BOTH remaining Collections, proving the
  // cascade fires per-item across every Collection it was a member of,
  // not just the currently-active one.
  addItemToCollection(mCollection2.collection.id, mItemDId); // now 4 members: A,B,C,D
  const mCollection2CountBeforeM5 = filterItemsByCollection(
    loadAllSavedVocabularyItems(),
    mCollection2.collection.id,
  ).length;
  check("M5: sanity — Collection Two has 4 members before the bulk delete", mCollection2CountBeforeM5 === 4);

  // VOC-10 Phase 3D — bulk Delete now invokes the same top-level
  // deleteVocabularyLibraryItem orchestration VocabularyCard's single-item
  // Delete uses (see that function's own doc comment for why the legacy
  // Manual Selection cleanup lives there and not inside
  // removeSavedVocabularyItemById itself). This mixed-source-kind bulk
  // selection exercises that shared function directly, rather than a
  // hand-inlined copy of its logic that could silently drift from it.
  const mBulkDeleteSelection = loadAllSavedVocabularyItems().filter((i) =>
    [mItemCId, mItemDId].includes(i.savedVocabularyItemId),
  );
  for (const item of mBulkDeleteSelection) {
    deleteVocabularyLibraryItem(item);
  }
  const mItemsAfterM5 = loadAllSavedVocabularyItems();
  check(
    "M5: bulk-deleted items are gone from the live read model",
    !mItemsAfterM5.some((i) => i.savedVocabularyItemId === mItemCId) &&
      !mItemsAfterM5.some((i) => i.savedVocabularyItemId === mItemDId),
  );
  const mCollectionsAfterM5 = listVocabularyCollectionsWithResolvedCounts(mItemsAfterM5);
  const mCollection1AfterM5 = mCollectionsAfterM5.find((c) => c.id === mCollection1.collection.id)!;
  const mCollection2AfterM5 = mCollectionsAfterM5.find((c) => c.id === mCollection2.collection.id)!;
  check(
    "M5: Collection One's resolved count drops to 0 (its one remaining member, mItemC, was bulk-deleted)",
    mCollection1AfterM5.resolvedMemberCount === 0,
  );
  check(
    "M5: Collection Two's resolved count drops from 4 to 2 (mItemC and mItemD both bulk-deleted, mItemA/mItemB survive)",
    mCollection2AfterM5.resolvedMemberCount === 2,
  );
  check(
    "M5: deleteVocabularyLibraryItem also removed mItemD's underlying ManualLexiconSelection (the legacy cleanup step, not just the identity cascade)",
    !listAllManualLexiconSelections().some((s) => s.id === mManualSelection.id),
  );

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail === 0 ? 0 : 1);
}

main();
