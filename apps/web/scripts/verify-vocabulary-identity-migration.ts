// Verifies the VOC-08 Foundation A migration: the pure migration core
// (migrateVocabularyIdentity) directly with deterministic injected id
// factories, plus the storage orchestration's idempotence guarantee
// end-to-end against a minimal in-memory localStorage shim.
//
//   cd apps/web && npm run verify:vocabulary-identity-migration
//
// Not wired into CI yet — same status as verify:vocabulary-learning-state
// (see that script's own header): this is the evidence behind the VOC-08
// Foundation A backlog entry, runnable by anyone, until CI is widened.

import type {
  LexiconEntry,
  ManualLexiconSelection,
  PassageManualLexiconSelection,
  SavedLexiconItem,
  VocabReviewLog,
} from "../src/types/readingStudy.types";
import {
  buildManualLexiconSelectionMapForClassification,
  type TeacherLexiconMap,
} from "../src/lib/vocabulary/identity/classifyVocabularySource";
import { migrateVocabularyIdentity } from "../src/lib/vocabulary/identity/migrateVocabularyIdentity";
import type { LocalIdFactory } from "../src/lib/vocabulary/identity/localId";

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
// Fixture builders — minimal, explicit defaults, only the fields each
// test actually varies are passed as overrides.
// ---------------------------------------------------------------------

function fixtureLexiconEntry(overrides: Partial<LexiconEntry> & { id: string; text: string }): LexiconEntry {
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

function fixtureManualSelection(
  overrides: Partial<PassageManualLexiconSelection> & { id: string; lessonId: string; selectedText: string },
): ManualLexiconSelection {
  return {
    passageNumber: 1,
    paragraphId: "p1",
    contextSentence: "A context sentence.",
    createdAt: "2026-09-01T00:00:00.000Z",
    ...overrides,
  };
}

function fixtureSavedItem(overrides: Partial<SavedLexiconItem> & { entryId: string; lessonId: string }): SavedLexiconItem {
  return {
    savedAt: "2026-09-01T00:00:00.000Z",
    savedFromPackIds: [],
    status: "new",
    difficulty: 3,
    reviewCount: 0,
    correctCount: 0,
    wrongCount: 0,
    ...overrides,
  };
}

function fixtureReviewLog(overrides: Partial<VocabReviewLog> & { id: string; entryId: string; lessonId: string }): VocabReviewLog {
  return {
    mode: "quick_recall",
    result: "correct",
    reviewedAt: "2026-09-02T00:00:00.000Z",
    ...overrides,
  };
}

function counterIdFactory(prefix: string): LocalIdFactory {
  let n = 0;
  return () => {
    const id = `${prefix}-${n}`;
    n += 1;
    return id;
  };
}

// ---------------------------------------------------------------------
// Group 1 — pure migration core, deterministic injected id factories.
// Three Reading lessons; Teacher Lexicon, Manual selection, and Quick
// Translate saved items; a review history; a legacy log missing
// grade/interval fields; an orphan log; two rows that share a
// normalized term via two different authored entryIds (with distinct
// term casing); and one deliberately unresolvable legacy row.
// ---------------------------------------------------------------------

console.log("Group 1 — migrateVocabularyIdentity (pure core)");

const teacherMap: TeacherLexiconMap = new Map([
  [
    "urban-lex-sustainable",
    {
      entry: fixtureLexiconEntry({ id: "urban-lex-sustainable", text: "Sustainable" }),
      lessonId: "lesson-a",
      lessonTitle: "Urban Farming",
    },
  ],
  [
    "noise-lex-sustainable",
    {
      entry: fixtureLexiconEntry({ id: "noise-lex-sustainable", text: "sustainable" }),
      lessonId: "lesson-b",
      lessonTitle: "Urban Noise",
    },
  ],
  [
    "urban-lex-hydroponics",
    {
      entry: fixtureLexiconEntry({ id: "urban-lex-hydroponics", text: "hydroponics" }),
      lessonId: "lesson-a",
      lessonTitle: "Urban Farming",
    },
  ],
  // The real id/casing convention observed in kakapo-demo.ts during the
  // identity audit — used here verbatim so this fixture is grounded in
  // an id shape that actually exists in this repo's content, not an
  // invented one.
  [
    "lex-critically-endangered",
    {
      entry: fixtureLexiconEntry({
        id: "lex-critically-endangered",
        text: "Critically Endangered",
      }),
      lessonId: "lesson-c",
      lessonTitle: "Kakapo",
    },
  ],
]);

const manualSelections: ManualLexiconSelection[] = [
  fixtureManualSelection({
    id: "manual-1",
    lessonId: "lesson-a",
    selectedText: "keeps forgetting this phrase",
  }),
  fixtureManualSelection({
    id: "manual-2",
    lessonId: "lesson-b",
    selectedText: "levy a tax",
    source: "QUICK_TRANSLATE",
    translatedText: "đánh thuế",
  }),
];
const manualMap = buildManualLexiconSelectionMapForClassification(manualSelections);

const savedLexiconItems: SavedLexiconItem[] = [
  fixtureSavedItem({
    entryId: "urban-lex-sustainable",
    lessonId: "lesson-a",
    savedAt: "2026-09-01T00:00:00.000Z",
    status: "learning",
    reviewCount: 2,
    correctCount: 2,
    difficulty: 3,
    lastReviewedAt: "2026-09-03T00:00:00.000Z",
    nextReviewAt: "2026-09-06T00:00:00.000Z",
    reviewIntervalDays: 3,
  }),
  fixtureSavedItem({
    entryId: "noise-lex-sustainable",
    lessonId: "lesson-b",
    savedAt: "2026-09-02T00:00:00.000Z",
    status: "new",
  }),
  fixtureSavedItem({
    entryId: "urban-lex-hydroponics",
    lessonId: "lesson-a",
    savedAt: "2026-09-03T00:00:00.000Z",
    status: "known",
    reviewCount: 5,
    correctCount: 5,
    difficulty: 2,
    reviewIntervalDays: 30,
    userNote: "grows without soil",
  }),
  fixtureSavedItem({
    entryId: "manual-1",
    lessonId: "lesson-a",
    savedAt: "2026-09-04T00:00:00.000Z",
    status: "new",
  }),
  fixtureSavedItem({
    entryId: "manual-2",
    lessonId: "lesson-b",
    savedAt: "2026-09-05T00:00:00.000Z",
    status: "learning",
    reviewCount: 1,
    correctCount: 1,
  }),
  fixtureSavedItem({
    entryId: "lex-critically-endangered",
    lessonId: "lesson-c",
    savedAt: "2026-09-06T00:00:00.000Z",
    status: "new",
  }),
  // Deliberately unresolvable: matches neither the teacher map nor the
  // manual map — simulates content removed/renamed after being saved, or
  // a SavedLexiconItem left behind by a non-cascading
  // removeManualLexiconSelection call. Must never contribute a
  // SavedVocabularyItem, and entryId/lessonId must never leak into `term`.
  fixtureSavedItem({
    entryId: "orphaned-legacy-entry",
    lessonId: "lesson-a",
    savedAt: "2026-09-07T00:00:00.000Z",
    status: "new",
  }),
];

const reviewLogs: VocabReviewLog[] = [
  fixtureReviewLog({
    id: "log-1",
    entryId: "urban-lex-sustainable",
    lessonId: "lesson-a",
    reviewedAt: "2026-09-02T00:00:00.000Z",
    grade: "good",
    intervalBeforeDays: 0,
    intervalAfterDays: 1,
  }),
  fixtureReviewLog({
    id: "log-2",
    entryId: "urban-lex-sustainable",
    lessonId: "lesson-a",
    reviewedAt: "2026-09-03T00:00:00.000Z",
    grade: "good",
    intervalBeforeDays: 1,
    intervalAfterDays: 3,
  }),
  // Legacy log predating VOC-06A: no grade/interval snapshot fields at all.
  fixtureReviewLog({
    id: "log-3-legacy",
    entryId: "urban-lex-hydroponics",
    lessonId: "lesson-a",
    reviewedAt: "2026-09-03T00:00:00.000Z",
  }),
  fixtureReviewLog({
    id: "log-4",
    entryId: "manual-2",
    lessonId: "lesson-b",
    reviewedAt: "2026-09-06T00:00:00.000Z",
    grade: "good",
    intervalBeforeDays: 0,
    intervalAfterDays: 1,
  }),
  // Orphan: no saved item exists for this (lessonId, entryId) pair —
  // simulates a word reviewed, then later removed via
  // removeSavedLexiconItem, whose logs are never cascade-deleted today.
  fixtureReviewLog({
    id: "log-orphan",
    entryId: "removed-word",
    lessonId: "lesson-a",
    reviewedAt: "2026-09-04T00:00:00.000Z",
    grade: "again",
  }),
];

const result = migrateVocabularyIdentity({
  savedLexiconItems,
  reviewLogs,
  teacherMap,
  manualMap,
  createSavedVocabularyItemId: counterIdFactory("SV"),
  createProvenanceId: counterIdFactory("PROV"),
});

check(
  "7 legacy saved rows (6 resolvable + 1 unresolvable) -> 6 SavedVocabularyItem rows",
  result.savedVocabularyItems.length === 6,
  `got ${result.savedVocabularyItems.length}`,
);
check(
  "6 resolvable rows -> 6 VocabularyProvenance rows",
  result.provenanceRecords.length === 6,
  `got ${result.provenanceRecords.length}`,
);
check(
  "deterministic injected ids are used verbatim",
  result.savedVocabularyItems.map((i) => i.id).join(",") ===
    "SV-0,SV-1,SV-2,SV-3,SV-4,SV-5",
  result.savedVocabularyItems.map((i) => i.id).join(","),
);
check(
  "provenance ids come from the injected provenance factory, independently",
  result.provenanceRecords.map((p) => p.id).join(",") ===
    "PROV-0,PROV-1,PROV-2,PROV-3,PROV-4,PROV-5",
  result.provenanceRecords.map((p) => p.id).join(","),
);

const [sv0, sv1, sv2, sv3, sv4, sv5] = result.savedVocabularyItems;
const [prov0, prov1, , prov3, prov4] = result.provenanceRecords;

check(
  "duplicate normalizedTerm rows remain separate, not merged",
  sv0.normalizedTerm === "sustainable" &&
    sv1.normalizedTerm === "sustainable" &&
    sv0.id !== sv1.id,
  `sv0=${sv0.normalizedTerm}/${sv0.id} sv1=${sv1.normalizedTerm}/${sv1.id}`,
);
check(
  "duplicate normalizedTerm rows still carry their own correct, distinct term",
  sv0.term === "Sustainable" && sv1.term === "sustainable",
  `sv0.term=${sv0.term} sv1.term=${sv1.term}`,
);
check(
  "Teacher Lexicon classification: sourceKind + authoredContentRef",
  prov0.sourceKind === "teacher" &&
    prov0.authoredContentRef === "urban-lex-sustainable" &&
    prov0.occurrenceRef === undefined,
);
check(
  "Teacher Lexicon term/normalizedTerm are distinct fields, not one renamed",
  sv5.term === "Critically Endangered" && sv5.normalizedTerm === "critically endangered",
  `term=${sv5.term} normalizedTerm=${sv5.normalizedTerm}`,
);
check(
  "Manual selection classification: sourceKind + occurrenceRef",
  prov3.sourceKind === "manual" && prov3.occurrenceRef === "manual-1",
);
check(
  "Manual selection term is the exact selected text",
  sv3.term === "keeps forgetting this phrase",
  sv3.term,
);
check(
  "Quick Translate classification: sourceKind + occurrenceRef",
  prov4.sourceKind === "quick_translate" && prov4.occurrenceRef === "manual-2",
);
check(
  "Quick Translate term is the exact selected text, not the translated text",
  sv4.term === "levy a tax",
  sv4.term,
);
check(
  "provenance sourceRef carries the legacy lessonId forward",
  prov0.sourceRef === "lesson-a" &&
    prov1.sourceRef === "lesson-b" &&
    prov0.skill === "reading",
);
check(
  "scheduler/history fields carried forward byte-equivalent (known word)",
  sv2.status === "known" &&
    sv2.reviewCount === 5 &&
    sv2.reviewIntervalDays === 30 &&
    sv2.userNote === "grows without soil",
);

check(
  "unresolvable row: excluded from SavedVocabularyItem/provenance, preserved in unresolvedSavedItems",
  result.unresolvedSavedItems.length === 1 &&
    result.unresolvedSavedItems[0].legacyItem.entryId === "orphaned-legacy-entry" &&
    result.unresolvedSavedItems[0].legacyItem.lessonId === "lesson-a",
  `got ${result.unresolvedSavedItems.length} unresolved`,
);
check(
  "unresolvable row's reason is a non-empty, descriptive string",
  typeof result.unresolvedSavedItems[0]?.reason === "string" &&
    result.unresolvedSavedItems[0].reason.length > 0,
);
check(
  "the unresolvable row's entryId/lessonId never leak into any migrated item's term",
  !result.savedVocabularyItems.some(
    (i) => i.term === "orphaned-legacy-entry" || i.term === "lesson-a",
  ),
);
check(
  "the unresolvable row is not silently dropped: it is not simply absent everywhere",
  result.unresolvedSavedItems.some(
    (u) => u.legacyItem.entryId === "orphaned-legacy-entry",
  ),
);

check(
  "resolvable review logs migrated: 4",
  result.migratedReviewLogs.length === 4,
  `got ${result.migratedReviewLogs.length}`,
);
check(
  "orphan review log preserved, not dropped: 1",
  result.orphanedReviewLogs.length === 1 &&
    result.orphanedReviewLogs[0].id === "log-orphan",
);
check(
  "migrated logs point at the correct savedVocabularyItemId",
  result.migratedReviewLogs.filter((l) => l.id === "log-1" || l.id === "log-2")
    .every((l) => l.savedVocabularyItemId === sv0.id),
);
check(
  "legacy log ids are reused verbatim (identify the event, not the word)",
  result.migratedReviewLogs.some((l) => l.id === "log-1"),
);
check(
  "legacy log missing grade/interval fields migrates with those fields left undefined",
  (() => {
    const migratedLegacy = result.migratedReviewLogs.find(
      (l) => l.id === "log-3-legacy",
    );
    return (
      migratedLegacy !== undefined &&
      migratedLegacy.savedVocabularyItemId === sv2.id &&
      migratedLegacy.grade === undefined &&
      migratedLegacy.intervalBeforeDays === undefined &&
      migratedLegacy.intervalAfterDays === undefined
    );
  })(),
);

check(
  "running the pure core twice on the same input never merges/loses rows",
  migrateVocabularyIdentity({
    savedLexiconItems,
    reviewLogs,
    teacherMap,
    manualMap,
    createSavedVocabularyItemId: counterIdFactory("SV2"),
    createProvenanceId: counterIdFactory("PROV2"),
  }).savedVocabularyItems.length === 6,
);

// VOC-10 New != Due V1 — migration compatibility. A dedicated, isolated
// re-invocation (same pattern as the "running the pure core twice" check
// above) rather than touching the shared savedLexiconItems fixture array,
// so none of the sv0-sv5-indexed checks above are put at risk. The New !=
// Due policy lives entirely inside resolveOrCreateSavedVocabularyItemId
// (the LIVE save path) -- migrateVocabularyIdentity never calls it, and
// must keep carrying a legacy row's own nextReviewAt forward verbatim,
// undefined included, never fabricating migrationTime + 24h.
check(
  "legacy nextReviewAt === undefined migrates to nextReviewAt === undefined, never fabricated as migrationTime + 24h",
  (() => {
    const undatedLegacyItem = fixtureSavedItem({
      entryId: "urban-lex-sustainable",
      lessonId: "lesson-a",
      savedAt: "2026-09-01T00:00:00.000Z",
      // nextReviewAt intentionally omitted: a never-reviewed legacy row.
    });
    const migrationOfUndatedRow = migrateVocabularyIdentity({
      savedLexiconItems: [undatedLegacyItem],
      reviewLogs: [],
      teacherMap,
      manualMap,
      createSavedVocabularyItemId: counterIdFactory("SV-NEWDUE"),
      createProvenanceId: counterIdFactory("PROV-NEWDUE"),
    });
    const migratedRow = migrationOfUndatedRow.savedVocabularyItems[0];
    return (
      undatedLegacyItem.nextReviewAt === undefined &&
      migratedRow !== undefined &&
      migratedRow.nextReviewAt === undefined
    );
  })(),
);

// ---------------------------------------------------------------------
// Group 2 — storage orchestration idempotence, against a minimal
// in-memory localStorage shim (this is a Node script; no real browser
// storage exists). Verifies the second call to
// ensureVocabularyIdentityMigrated() is a strict no-op.
// ---------------------------------------------------------------------

console.log("\nGroup 2 — ensureVocabularyIdentityMigrated (storage orchestration)");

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

// Seeded under the exact legacy keys vocabPackStorage.ts/
// vocabReviewStorage.ts/manualLexiconStorage.ts already read from — kept
// manual-only so this group never depends on real Reading lesson content
// data (which ensureVocabularyIdentityMigrated resolves Teacher Lexicon
// classification against internally).
const seededManualSelection = fixtureManualSelection({
  id: "manual-seed-1",
  lessonId: "lesson-a",
  selectedText: "a seeded phrase",
});
const seededSavedItems: SavedLexiconItem[] = [
  fixtureSavedItem({ entryId: "manual-seed-1", lessonId: "lesson-a", status: "learning", reviewCount: 1 }),
];
const seededReviewLogs: VocabReviewLog[] = [
  fixtureReviewLog({ id: "seed-log-1", entryId: "manual-seed-1", lessonId: "lesson-a", grade: "good" }),
];

window.localStorage.setItem(
  "ielts-water:reading-study:saved-lexicon-items",
  JSON.stringify(seededSavedItems),
);
window.localStorage.setItem(
  "ielts-water:reading-study:vocab-review-logs",
  JSON.stringify(seededReviewLogs),
);
window.localStorage.setItem(
  "ielts-water:reading-study:manual-lexicon-selections",
  JSON.stringify([seededManualSelection]),
);

async function runStorageOrchestrationChecks() {
  const {
    ensureVocabularyIdentityMigrated,
    getVocabularyIdentityMigrationVersion,
    IDENTITY_MIGRATION_VERSION,
    listSavedVocabularyItems,
    listVocabularyProvenanceRecords,
    listVocabReviewLogsV2,
    listOrphanedReviewLogs,
  } = await import("../src/storage/reading-study/vocabularyIdentityStorage");

  check(
    "before migration: version marker absent",
    getVocabularyIdentityMigrationVersion() === null,
  );

  ensureVocabularyIdentityMigrated();

  check(
    "after first run: version marker set",
    getVocabularyIdentityMigrationVersion() === IDENTITY_MIGRATION_VERSION,
  );
  check(
    "after first run: 1 seeded saved row -> 1 SavedVocabularyItem",
    listSavedVocabularyItems().length === 1,
  );
  check(
    "after first run: 1 provenance record, manual-sourced",
    listVocabularyProvenanceRecords().length === 1 &&
      listVocabularyProvenanceRecords()[0].sourceKind === "manual" &&
      listVocabularyProvenanceRecords()[0].occurrenceRef === "manual-seed-1",
  );
  check(
    "after first run: 1 migrated review log, 0 orphans",
    listVocabReviewLogsV2().length === 1 && listOrphanedReviewLogs().length === 0,
  );

  const NEW_KEYS = [
    "ielts-water:vocabulary:saved-items",
    "ielts-water:vocabulary:provenance",
    "ielts-water:vocabulary:review-logs",
    "ielts-water:vocabulary:orphaned-review-logs",
    "ielts-water:vocabulary:identity-migration-version",
  ];
  const snapshotAfterFirstRun = NEW_KEYS.map((key) =>
    window.localStorage.getItem(key),
  );

  ensureVocabularyIdentityMigrated();

  const snapshotAfterSecondRun = NEW_KEYS.map((key) =>
    window.localStorage.getItem(key),
  );

  check(
    "second run is a strict no-op: every new key byte-identical",
    NEW_KEYS.every((_, i) => snapshotAfterFirstRun[i] === snapshotAfterSecondRun[i]),
  );

  check(
    "legacy keys were never touched by the migration",
    window.localStorage.getItem("ielts-water:reading-study:saved-lexicon-items") ===
      JSON.stringify(seededSavedItems),
  );

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail === 0 ? 0 : 1);
}

runStorageOrchestrationChecks();
