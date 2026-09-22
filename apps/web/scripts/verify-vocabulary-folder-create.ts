// Verifies Vocabulary Folder Hierarchy Phase 4: nested folder creation —
//
//   - createVocabularyCollection(name, parentId) — root (parentId null)
//     and child (parentId set) creation share the one existing contract,
//     never a second create API.
//   - the full typed error surface (empty, too_long, duplicate,
//     parent_not_found, parent_corrupted, max_depth_exceeded) already
//     built in Phase 1B, exercised end-to-end for the first time through
//     a real nested tree.
//   - getVocabularyCollectionDepth (vocabularyData.ts) — the new
//     display-affordance-only depth helper VocabularyCollectionHeader
//     uses to enable/disable "+ Tạo thư mục con", proven correct at every
//     depth and fail-closed on corruption — never the authority for the
//     actual write, which remains validateCreateChildFolder via
//     createVocabularyCollection itself.
//   - the locked post-delete navigation target derivation (root ->
//     system/all, nested -> immediate parent), driven entirely by the
//     deleted Collection's own pre-delete parentId.
//
//   cd apps/web && npm run verify:vocabulary-folder-create
//
// Deliberately does NOT re-test what earlier verify:vocabulary-folder-*
// scripts already exhaustively cover (validateCreateChildFolder's own
// corruption contract, getFolderDepth's own corruption contract,
// has_child_folders's storage-level refusal semantics) — this script
// proves the NEW Phase 4 composition (getVocabularyCollectionDepth) and
// exercises the existing create contract through a real nested tree for
// the first time, the way VocabularyCollectionHeader's new child-create
// flow actually will. Not wired into CI yet, same status as this repo's
// other verify:* scripts.

// Forces this file to be treated as an ES module (isolated top-level
// scope) rather than a global "script" — every runtime import below is a
// dynamic `await import()` inside main(), after the shim is installed,
// matching this repo's other storage-backed verify:* scripts exactly.
export {};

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

const memoryLocalStorage = new MemoryLocalStorage();
(globalThis as unknown as { window: { localStorage: MemoryLocalStorage } }).window = {
  localStorage: memoryLocalStorage,
};

const COLLECTIONS_KEY = "ielts-water:vocabulary:collections";

// Mirrors VocabularyPage.tsx's own inline onDeleted ternary exactly — kept
// as a local test-only replica (not imported from production code, since
// the real logic is intentionally small enough to stay inline in the page
// rather than be extracted into a shared function) purely to prove that
// exact wiring is correct: a root's parentId is null -> system/all; a
// nested folder's parentId is a real id -> that Collection.
type DeleteTargetScope =
  | { kind: "system"; view: "all" }
  | { kind: "collection"; collectionId: string };
function deriveDeleteTargetScope(parentId: string | null): DeleteTargetScope {
  return parentId === null
    ? { kind: "system", view: "all" }
    : { kind: "collection", collectionId: parentId };
}

async function main() {
  const {
    createVocabularyCollection,
    deleteVocabularyCollection,
  } = await import("../src/storage/reading-study/vocabularyCollectionStorage");
  const { getVocabularyCollectionDepth, formatVocabularyCollectionNameError } = await import(
    "../src/lib/vocabulary/vocabularyData"
  );
  const { MAX_VOCABULARY_FOLDER_DEPTH } = await import("../src/lib/vocabulary/folderTree");

  // -----------------------------------------------------------------
  // Group A — root create uses null parent semantics
  // -----------------------------------------------------------------
  console.log("Group A — root create (parentId null)");

  const ielts = createVocabularyCollection("IELTS");
  check("1: root create succeeds", ielts.ok);
  check(
    "2: root create defaults parentId to null with no parentId argument",
    ielts.ok && ielts.collection.parentId === null,
  );

  // -----------------------------------------------------------------
  // Group B — child create (L2/L3/L4 valid, L5 rejected)
  // -----------------------------------------------------------------
  console.log("\nGroup B — child create through a real nested tree");

  if (!ielts.ok) throw new Error("fixture setup failed: root");
  const writing = createVocabularyCollection("Writing", ielts.collection.id);
  check(
    "3: L2 child create succeeds under a real parent",
    writing.ok && writing.collection.parentId === ielts.collection.id,
  );

  if (!writing.ok) throw new Error("fixture setup failed: L2");
  const task1 = createVocabularyCollection("Task 1", writing.collection.id);
  check("4: L3 child create succeeds", task1.ok && task1.collection.parentId === writing.collection.id);

  if (!task1.ok) throw new Error("fixture setup failed: L3");
  const academicEssays = createVocabularyCollection("Academic Essays", task1.collection.id);
  check(
    "5: L4 child create succeeds (max depth itself is a valid create target)",
    academicEssays.ok && academicEssays.collection.parentId === task1.collection.id,
  );

  if (!academicEssays.ok) throw new Error("fixture setup failed: L4");
  const l5Attempt = createVocabularyCollection("Grammar Drills", academicEssays.collection.id);
  check(
    "6: L5 create under a depth-4 parent is rejected as max_depth_exceeded",
    !l5Attempt.ok && l5Attempt.error === "max_depth_exceeded",
  );

  // -----------------------------------------------------------------
  // Group C — duplicate sibling semantics
  // -----------------------------------------------------------------
  console.log("\nGroup C — duplicate sibling name (case-insensitive, sibling-scoped)");

  const speaking = createVocabularyCollection("Speaking", ielts.collection.id);
  check("7: sibling fixture setup (Speaking under IELTS)", speaking.ok);

  const duplicateUnderWriting = createVocabularyCollection("task 1", writing.collection.id);
  check(
    "8: duplicate sibling name (case-insensitive) under the SAME parent is rejected",
    !duplicateUnderWriting.ok && duplicateUnderWriting.error === "duplicate",
  );

  const sameNameUnderSpeaking = createVocabularyCollection("Task 1", speaking.ok ? speaking.collection.id : "");
  check(
    "9: same name under a DIFFERENT parent (Speaking, not Writing) is allowed",
    sameNameUnderSpeaking.ok,
  );

  // -----------------------------------------------------------------
  // Group D — blank / too-long name
  // -----------------------------------------------------------------
  console.log("\nGroup D — blank / too-long child name");

  const blankChild = createVocabularyCollection("   ", writing.collection.id);
  check(
    "10: whitespace-only child name is rejected as empty",
    !blankChild.ok && blankChild.error === "empty",
  );

  const tooLongChild = createVocabularyCollection("a".repeat(61), writing.collection.id);
  check(
    "11: over-length child name is rejected as too_long",
    !tooLongChild.ok && tooLongChild.error === "too_long",
  );

  // -----------------------------------------------------------------
  // Group E — missing parent / corrupted parent typed results
  // -----------------------------------------------------------------
  console.log("\nGroup E — missing / corrupted parent typed results");

  const missingParent = createVocabularyCollection("Orphan", "does-not-exist");
  check(
    "12: unknown parentId -> typed parent_not_found",
    !missingParent.ok && missingParent.error === "parent_not_found",
  );

  const preCorruption = JSON.parse(memoryLocalStorage.getItem(COLLECTIONS_KEY) as string) as unknown[];
  const selfParented = [
    ...(preCorruption as { id: string; name: string; parentId: string | null; createdAt: string }[]),
    { id: "self-parented", name: "Self Parented", parentId: "self-parented", createdAt: new Date().toISOString() },
  ];
  memoryLocalStorage.setItem(COLLECTIONS_KEY, JSON.stringify(selfParented));
  const underCorruptedParent = createVocabularyCollection("Under Corruption", "self-parented");
  check(
    "13: parent with unwalkable ancestry (self-parent) -> typed parent_corrupted",
    !underCorruptedParent.ok && underCorruptedParent.error === "parent_corrupted",
  );
  memoryLocalStorage.setItem(COLLECTIONS_KEY, JSON.stringify(preCorruption));

  // -----------------------------------------------------------------
  // Group F — error copy: every typed error already has real Vietnamese
  // copy, never a generic fallback string.
  // -----------------------------------------------------------------
  console.log("\nGroup F — error copy exists for every typed error (no generic fallback)");

  const errorCopyCases: [string, string][] = [
    ["empty", formatVocabularyCollectionNameError("empty")],
    ["too_long", formatVocabularyCollectionNameError("too_long")],
    ["duplicate", formatVocabularyCollectionNameError("duplicate")],
    ["parent_not_found", formatVocabularyCollectionNameError("parent_not_found")],
    ["parent_corrupted", formatVocabularyCollectionNameError("parent_corrupted")],
    ["max_depth_exceeded", formatVocabularyCollectionNameError("max_depth_exceeded")],
  ];
  for (const [code, copy] of errorCopyCases) {
    check(
      `14.${code}: has real, non-generic copy`,
      typeof copy === "string" && copy.length > 0 && !copy.toLowerCase().includes("có lỗi xảy ra"),
    );
  }

  // -----------------------------------------------------------------
  // Group G — newly created child starts with direct count 0 (proven at
  // the storage layer: no membership rows exist for a freshly minted id)
  // -----------------------------------------------------------------
  console.log("\nGroup G — freshly created child has zero direct members");

  const { listVocabularyCollectionMemberships } = await import(
    "../src/storage/reading-study/vocabularyCollectionStorage"
  );
  check(
    "15: a freshly created child has no membership rows at all",
    listVocabularyCollectionMemberships().filter(
      (m) => academicEssays.ok && m.collectionId === academicEssays.collection.id,
    ).length === 0,
  );

  // -----------------------------------------------------------------
  // Group H — getVocabularyCollectionDepth (the new UI affordance helper)
  // -----------------------------------------------------------------
  console.log("\nGroup H — getVocabularyCollectionDepth");

  check("16: MAX_VOCABULARY_FOLDER_DEPTH is 4 (single source of truth)", MAX_VOCABULARY_FOLDER_DEPTH === 4);
  check("17: root depth is 1", getVocabularyCollectionDepth(ielts.collection.id) === 1);
  check("18: L2 depth is 2", getVocabularyCollectionDepth(writing.collection.id) === 2);
  check("19: L3 depth is 3", getVocabularyCollectionDepth(task1.collection.id) === 3);
  check(
    "20: L4 depth is 4 (== MAX_VOCABULARY_FOLDER_DEPTH, so Create Subfolder must disable here)",
    getVocabularyCollectionDepth(academicEssays.collection.id) === MAX_VOCABULARY_FOLDER_DEPTH,
  );
  check("21: unknown id -> null", getVocabularyCollectionDepth("does-not-exist") === null);

  const cycleCollections = [
    { id: "cyc-a", name: "Cycle A", parentId: "cyc-b", createdAt: new Date().toISOString() },
    { id: "cyc-b", name: "Cycle B", parentId: "cyc-a", createdAt: new Date().toISOString() },
  ];
  memoryLocalStorage.setItem(COLLECTIONS_KEY, JSON.stringify(cycleCollections));
  check(
    "22: corrupted ancestry (cycle) -> depth is null (fails closed, never assumed creatable)",
    getVocabularyCollectionDepth("cyc-a") === null,
  );
  memoryLocalStorage.setItem(COLLECTIONS_KEY, JSON.stringify(preCorruption));

  // -----------------------------------------------------------------
  // Group I — post-delete navigation target derivation (locked model)
  // -----------------------------------------------------------------
  console.log("\nGroup I — post-delete navigation target derivation");

  check(
    "23: a root's own parentId is null -> derives system/all",
    ielts.collection.parentId === null &&
      JSON.stringify(deriveDeleteTargetScope(ielts.collection.parentId)) ===
        JSON.stringify({ kind: "system", view: "all" }),
  );
  check(
    "24: a nested folder's parentId is its real parent -> derives that Collection scope",
    task1.ok &&
      task1.collection.parentId === writing.collection.id &&
      JSON.stringify(deriveDeleteTargetScope(task1.collection.parentId)) ===
        JSON.stringify({ kind: "collection", collectionId: writing.collection.id }),
  );

  // -----------------------------------------------------------------
  // Group J — has_child_folders refusal remains unchanged (re-confirmed
  // here through a real nested tree created via createVocabularyCollection
  // itself, not just Phase 1B's own fixtures)
  // -----------------------------------------------------------------
  console.log("\nGroup J — has_child_folders refusal (re-confirmed on a real created tree)");

  const deleteWritingAttempt = deleteVocabularyCollection(writing.collection.id);
  check(
    "25: deleting a folder with real children created through this same script is refused",
    !deleteWritingAttempt.ok && deleteWritingAttempt.error === "has_child_folders",
  );

  const deleteAcademicEssaysAttempt = deleteVocabularyCollection(academicEssays.collection.id);
  check(
    "26: deleting a genuinely childless (L4) folder succeeds normally",
    deleteAcademicEssaysAttempt.ok,
  );

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail === 0 ? 0 : 1);
}

main();
