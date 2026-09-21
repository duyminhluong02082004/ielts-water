// Verifies Vocabulary Folder Hierarchy Phase 1B: the persisted
// VocabularyCollection -> hierarchy-capable shape cutover
// (vocabularyCollectionStorage.ts) — legacy migration, idempotency,
// marker-last crash safety, mixed-shape (legacy/root/nested) tolerance,
// backward-compatible root creation, child creation + max-depth
// validation (delegated to lib/vocabulary/folderTree.ts, never
// re-implemented here), sibling-scoped name uniqueness, rename semantics,
// and interim delete-refusal-on-children safety.
//
//   cd apps/web && npm run verify:vocabulary-folder-storage
//
// Deliberately separate from verify-vocabulary-collections.ts (which keeps
// covering the pre-existing flat-Collections behavioral surface — name
// validation boundaries, membership CRUD/idempotency, deletion cascades,
// dangling-row tolerance) rather than cramming hierarchy-specific coverage
// into that file. Not wired into CI yet, same status as this repo's other
// verify:* scripts.

// Forces this file to be treated as an ES module (isolated top-level
// scope) rather than a global "script" — every import below is a dynamic
// `await import()` inside main() (so the localStorage shim below is
// installed before any storage module first evaluates), and a file with
// no top-level import/export at all is otherwise ambient/global-scoped,
// which silently collides with any OTHER verify:* script declaring the
// same top-level `pass`/`fail` names in the same `tsc`/`next build`
// program. Zero runtime effect.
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

// ---------------------------------------------------------------------
// In-memory localStorage shim — same shape as verify-vocabulary-cutover.ts
// / verify-vocabulary-collections.ts, plus a throwing variant used once
// (Group B, marker-last crash safety) to inject a write failure.
// ---------------------------------------------------------------------

class MemoryLocalStorage {
  private store = new Map<string, string>();
  constructor(initial?: Record<string, string>) {
    if (initial) {
      for (const [key, value] of Object.entries(initial)) this.store.set(key, value);
    }
  }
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

/** Throws on setItem for one specific key only — everything else behaves
 * like a normal MemoryLocalStorage. Used to simulate a crash exactly
 * between the data write and the marker write. `initial` seeds the store
 * directly through the constructor (bypassing the guarded `setItem`
 * entirely), so a fixture can be pre-populated as "already on disk"
 * without that seeding step itself triggering the simulated failure. */
class ThrowOnSetForKey extends MemoryLocalStorage {
  constructor(
    private readonly failingKey: string,
    initial?: Record<string, string>,
  ) {
    super(initial);
  }
  setItem(key: string, value: string): void {
    if (key === this.failingKey) {
      throw new Error(`simulated write failure for key: ${key}`);
    }
    super.setItem(key, value);
  }
}

/** Throws on ANY setItem call, regardless of key. Used to prove the
 * "marker already current" short-circuit truly returns before attempting
 * any write at all — a stronger proof than comparing before/after JSON
 * (which could theoretically stay identical even if a write happened to
 * reproduce the same bytes). */
class ThrowOnAnySet extends MemoryLocalStorage {
  setItem(key: string): void {
    throw new Error(`unexpected write attempted for key: ${key}`);
  }
}

function resetStorage(shim: MemoryLocalStorage = new MemoryLocalStorage()) {
  (globalThis as unknown as { window: { localStorage: MemoryLocalStorage } }).window = {
    localStorage: shim,
  };
}

resetStorage();

const COLLECTIONS_KEY = "ielts-water:vocabulary:collections";
const MEMBERSHIPS_KEY = "ielts-water:vocabulary:collection-memberships";
const MIGRATION_VERSION_KEY =
  "ielts-water:vocabulary:collection-hierarchy-migration-version";

function seedRawCollections(rows: unknown[]) {
  window.localStorage.setItem(COLLECTIONS_KEY, JSON.stringify(rows));
}
function seedRawMemberships(rows: unknown[]) {
  window.localStorage.setItem(MEMBERSHIPS_KEY, JSON.stringify(rows));
}
function readRawCollections(): unknown[] {
  return JSON.parse(window.localStorage.getItem(COLLECTIONS_KEY) || "[]");
}

async function main() {
  const {
    listVocabularyCollections,
    listVocabularyCollectionMemberships,
    listMembershipsForCollection,
    createVocabularyCollection,
    renameVocabularyCollection,
    deleteVocabularyCollection,
    addItemToCollection,
    COLLECTION_HIERARCHY_MIGRATION_VERSION,
  } = await import("../src/storage/reading-study/vocabularyCollectionStorage");

  // ===================================================================
  // Group A — LEGACY MIGRATION
  // ===================================================================
  console.log("Group A — legacy migration");
  resetStorage();

  seedRawCollections([
    { id: "legacy-1", name: "Legacy One", createdAt: "2026-01-01T00:00:00.000Z" },
    { id: "legacy-2", name: "Legacy Two", createdAt: "2026-01-02T00:00:00.000Z" },
  ]);
  seedRawMemberships([
    {
      id: "legacy-membership-1",
      collectionId: "legacy-1",
      savedVocabularyItemId: "savedvocab-legacy-1",
      addedAt: "2026-01-01T00:00:00.000Z",
    },
  ]);

  const migratedA = listVocabularyCollections();
  const legacy1 = migratedA.find((c) => c.id === "legacy-1");
  const legacy2 = migratedA.find((c) => c.id === "legacy-2");

  check("1: legacy single Collection gains parentId: null", legacy1?.parentId === null);
  check(
    "2: multiple legacy Collections all become roots",
    legacy1?.parentId === null && legacy2?.parentId === null,
  );
  check(
    "3: ids preserved exactly",
    migratedA.map((c) => c.id).sort().join(",") === "legacy-1,legacy-2",
  );
  check(
    "4: names preserved exactly",
    legacy1?.name === "Legacy One" && legacy2?.name === "Legacy Two",
  );
  check(
    "5: createdAt preserved exactly",
    legacy1?.createdAt === "2026-01-01T00:00:00.000Z" &&
      legacy2?.createdAt === "2026-01-02T00:00:00.000Z",
  );

  const migratedMembershipsA = listVocabularyCollectionMemberships();
  check(
    "6: membership rows unchanged (count and fields)",
    migratedMembershipsA.length === 1 &&
      migratedMembershipsA[0].id === "legacy-membership-1" &&
      migratedMembershipsA[0].collectionId === "legacy-1" &&
      migratedMembershipsA[0].addedAt === "2026-01-01T00:00:00.000Z",
  );
  check(
    "7: savedVocabularyItemId unchanged",
    migratedMembershipsA[0].savedVocabularyItemId === "savedvocab-legacy-1",
  );

  // ===================================================================
  // Group B — IDEMPOTENCY (including marker-last crash-safety injection)
  // ===================================================================
  console.log("\nGroup B — idempotency and marker-last write ordering");
  resetStorage();

  seedRawCollections([
    { id: "idem-1", name: "Idempotent One", createdAt: "2026-01-01T00:00:00.000Z" },
  ]);

  listVocabularyCollections(); // triggers migration once
  const rawAfterFirst = window.localStorage.getItem(COLLECTIONS_KEY);
  listVocabularyCollections(); // second call — should be a strict no-op
  const rawAfterSecond = window.localStorage.getItem(COLLECTIONS_KEY);

  check(
    "8: running migration twice produces byte-identical stored data",
    rawAfterFirst === rawAfterSecond,
  );
  check(
    "9: completed version marker is set to the expected version",
    window.localStorage.getItem(MIGRATION_VERSION_KEY) ===
      COLLECTION_HIERARCHY_MIGRATION_VERSION,
  );

  // 9b: the marker-current short-circuit, proven directly rather than
  // inferred from before/after equality (test 8) — swap to a shim that
  // throws on ANY write, seeded with already-migrated data AND the
  // completed marker (the exact state a real "marker current" call would
  // find). If the short-circuit genuinely returns before attempting any
  // write, this call succeeds with zero throws; if it ever rewrote
  // "unnecessarily" (even reproducing identical bytes), this would catch
  // it, which comparing stored JSON alone could not.
  {
    const alreadyMigratedRaw = window.localStorage.getItem(COLLECTIONS_KEY)!;
    resetStorage(
      new ThrowOnAnySet({
        [COLLECTIONS_KEY]: alreadyMigratedRaw,
        [MIGRATION_VERSION_KEY]: COLLECTION_HIERARCHY_MIGRATION_VERSION,
      }),
    );
    let unexpectedWrite = false;
    let resultWhenMarkerCurrent: unknown;
    try {
      resultWhenMarkerCurrent = listVocabularyCollections();
    } catch {
      unexpectedWrite = true;
    }
    check(
      "9b: when the marker is already current, migration attempts NO write at all (not just 'happens to produce identical bytes')",
      !unexpectedWrite,
    );
    check(
      "9b (data still correct): the short-circuited read still returns the already-migrated data untouched",
      Array.isArray(resultWhenMarkerCurrent) &&
        (resultWhenMarkerCurrent as { id: string }[])[0]?.id === "idem-1",
    );
  }

  // 10: marker-last ordering, verified by actual fault injection — the
  // data write is made to throw, and we confirm the marker was NEVER set
  // as a result (proving the marker write does not happen before, or
  // independently of, a successful data write), then confirm a retry on
  // normal storage succeeds cleanly from the same untouched legacy source.
  {
    const preCrashRaw = JSON.stringify([
      { id: "crash-1", name: "Crash Test", createdAt: "2026-01-01T00:00:00.000Z" },
    ]);
    // "Already on disk, migration's own write then fails" — seeded via the
    // constructor, never through the guarded setItem.
    resetStorage(
      new ThrowOnSetForKey(COLLECTIONS_KEY, { [COLLECTIONS_KEY]: preCrashRaw }),
    );

    let threw = false;
    try {
      listVocabularyCollections();
    } catch {
      threw = true;
    }
    check(
      "10a: a data-write failure during migration throws rather than silently succeeding",
      threw,
    );
    check(
      "10b: the version marker was NOT set when the data write failed (marker-last honored)",
      window.localStorage.getItem(MIGRATION_VERSION_KEY) === null,
    );

    // Retry on normal (non-throwing) storage, same underlying data.
    resetStorage(new MemoryLocalStorage({ [COLLECTIONS_KEY]: preCrashRaw }));
    const recovered = listVocabularyCollections();
    check(
      "10c: retrying after the simulated crash succeeds and migrates the same source data correctly",
      recovered.find((c) => c.id === "crash-1")?.parentId === null,
    );
    check(
      "10d: retry sets the version marker",
      window.localStorage.getItem(MIGRATION_VERSION_KEY) ===
        COLLECTION_HIERARCHY_MIGRATION_VERSION,
    );
  }

  // 10e-10l: the DISTINCT half of the marker-last window — the Collection
  // DATA write SUCCEEDS, but the marker write itself then fails. This is
  // not the same failure as 10a-10d (which fails the data write); proving
  // marker-last safety requires both directions: (1) the marker is never
  // written if the data write fails (10a-10d), and (2) if the data write
  // succeeds but the marker write fails, the ALREADY-migrated data is not
  // lost or re-mutated, and a retry from that exact intermediate state is
  // still safe, non-duplicating, and eventually completes.
  {
    const legacyMembershipsRaw = JSON.stringify([
      {
        id: "marker-fail-membership-1",
        collectionId: "marker-fail-1",
        savedVocabularyItemId: "savedvocab-marker-fail-1",
        addedAt: "2026-01-01T00:00:00.000Z",
      },
    ]);
    const legacyCollectionsRaw = JSON.stringify([
      { id: "marker-fail-1", name: "Marker Fail Test", createdAt: "2026-01-01T00:00:00.000Z" },
    ]);

    resetStorage(
      new ThrowOnSetForKey(MIGRATION_VERSION_KEY, {
        [COLLECTIONS_KEY]: legacyCollectionsRaw,
        [MEMBERSHIPS_KEY]: legacyMembershipsRaw,
      }),
    );

    let markerWriteThrew = false;
    try {
      listVocabularyCollections();
    } catch {
      markerWriteThrew = true;
    }
    check(
      "10e (A): a marker-write failure throws, the same controlled-failure contract as a data-write failure",
      markerWriteThrew,
    );

    const collectionsAfterMarkerFailure = JSON.parse(
      window.localStorage.getItem(COLLECTIONS_KEY) || "[]",
    );
    check(
      "10f (B): the Collection data was ALREADY successfully migrated before the marker write failed (parentId: null, id/name/createdAt unchanged)",
      collectionsAfterMarkerFailure.length === 1 &&
        collectionsAfterMarkerFailure[0].id === "marker-fail-1" &&
        collectionsAfterMarkerFailure[0].name === "Marker Fail Test" &&
        collectionsAfterMarkerFailure[0].createdAt === "2026-01-01T00:00:00.000Z" &&
        collectionsAfterMarkerFailure[0].parentId === null,
    );
    check(
      "10g (C): the migration marker is still absent after the marker write failed",
      window.localStorage.getItem(MIGRATION_VERSION_KEY) === null,
    );
    check(
      "10h (D): membership data is completely unchanged (this migration never touches it)",
      window.localStorage.getItem(MEMBERSHIPS_KEY) === legacyMembershipsRaw,
    );

    // (E) Retry with normal storage, carrying forward the intermediate
    // state a real retry would actually find on disk: the ALREADY-migrated
    // collection data (marker still absent) plus the untouched memberships.
    resetStorage(
      new MemoryLocalStorage({
        [COLLECTIONS_KEY]: window.localStorage.getItem(COLLECTIONS_KEY)!,
        [MEMBERSHIPS_KEY]: legacyMembershipsRaw,
      }),
    );
    const retried = listVocabularyCollections();
    check(
      "10i (E): retry does not remint the id — same id as the already-migrated intermediate state",
      retried[0]?.id === collectionsAfterMarkerFailure[0].id,
    );
    check(
      "10j (E): retry does not duplicate the row (still exactly one)",
      retried.length === 1,
    );
    check(
      "10k (E): retry preserves the already-migrated parentId value, and this time writes the marker successfully",
      retried[0]?.parentId === null &&
        window.localStorage.getItem(MIGRATION_VERSION_KEY) ===
          COLLECTION_HIERARCHY_MIGRATION_VERSION,
    );

    // (F) A third run, now that the marker is complete, must be a strict,
    // byte-identical no-op — not just identical-looking output.
    const rawBeforeThirdRun = window.localStorage.getItem(COLLECTIONS_KEY);
    listVocabularyCollections();
    const rawAfterThirdRun = window.localStorage.getItem(COLLECTIONS_KEY);
    check(
      "10l (F): a third run after marker completion is a byte-identical no-op",
      rawBeforeThirdRun === rawAfterThirdRun,
    );
  }

  // ===================================================================
  // Group C — MIXED SHAPE
  // ===================================================================
  console.log("\nGroup C — mixed legacy/current/nested input");
  resetStorage();

  seedRawCollections([
    { id: "mixed-legacy", name: "Mixed Legacy", createdAt: "2026-01-01T00:00:00.000Z" },
    {
      id: "mixed-root",
      name: "Mixed Root",
      parentId: null,
      createdAt: "2026-01-01T00:00:00.000Z",
    },
    {
      id: "mixed-child",
      name: "Mixed Child",
      parentId: "mixed-root",
      createdAt: "2026-01-01T00:00:00.000Z",
    },
  ]);

  const migratedC = listVocabularyCollections();
  const mixedLegacy = migratedC.find((c) => c.id === "mixed-legacy");
  const mixedRoot = migratedC.find((c) => c.id === "mixed-root");
  const mixedChild = migratedC.find((c) => c.id === "mixed-child");

  check("11: missing parentId -> null", mixedLegacy?.parentId === null);
  check("12: existing parentId: null preserved", mixedRoot?.parentId === null);
  check(
    "13: existing non-null parentId preserved exactly",
    mixedChild?.parentId === "mixed-root",
  );
  check(
    "14: migration does not flatten a current hierarchy (child still points at its real parent, not null/root)",
    mixedChild?.parentId !== null && mixedChild?.parentId === "mixed-root",
  );

  // ===================================================================
  // Group D — CREATE ROOT (backward compatibility)
  // ===================================================================
  console.log("\nGroup D — create root (backward-compatible existing call shape)");
  resetStorage();

  const rootResult = createVocabularyCollection("Backward Compatible Root");
  check(
    "15: existing one-argument call shape creates a folder",
    rootResult.ok,
  );
  check(
    "16: root parentId === null",
    rootResult.ok && rootResult.collection.parentId === null,
  );
  const rootNameRejected = createVocabularyCollection("   ");
  check(
    "17: existing name validation still applies (empty rejected)",
    !rootNameRejected.ok && rootNameRejected.error === "empty",
  );

  // ===================================================================
  // Group E — CREATE CHILD (max-depth, delegated to folderTree.ts)
  // ===================================================================
  console.log("\nGroup E — create child + max-depth validation");
  resetStorage();

  const depth1 = createVocabularyCollection("Depth 1");
  if (!depth1.ok) throw new Error("fixture setup failed: Depth 1");
  const depth2 = createVocabularyCollection("Depth 2", depth1.collection.id);
  check("18: create under depth 1 -> allowed", depth2.ok);
  if (!depth2.ok) throw new Error("fixture setup failed: Depth 2");

  const depth3 = createVocabularyCollection("Depth 3", depth2.collection.id);
  check("19: create under depth 2 -> allowed", depth3.ok);
  if (!depth3.ok) throw new Error("fixture setup failed: Depth 3");

  const depth4 = createVocabularyCollection("Depth 4", depth3.collection.id);
  check("20: create under depth 3 -> allowed", depth4.ok);
  if (!depth4.ok) throw new Error("fixture setup failed: Depth 4");

  const depth5Attempt = createVocabularyCollection("Depth 5", depth4.collection.id);
  check(
    "21: create under depth 4 -> rejected: max_depth_exceeded",
    !depth5Attempt.ok && depth5Attempt.error === "max_depth_exceeded",
  );

  const unknownParentAttempt = createVocabularyCollection("Orphan", "does-not-exist");
  check(
    "22: nonexistent parent -> controlled failure: parent_not_found",
    !unknownParentAttempt.ok && unknownParentAttempt.error === "parent_not_found",
  );

  // 23: corrupted ancestry -> controlled failure. Inject a self-parented
  // row directly (bypassing the API — the only way this state is
  // reachable), then attempt to create a child under it.
  seedRawCollections([...readRawCollections(), { id: "self-parented", name: "Self Parented", parentId: "self-parented", createdAt: "2026-01-01T00:00:00.000Z" }]);
  const corruptedParentAttempt = createVocabularyCollection("Under Corruption", "self-parented");
  check(
    "23: corrupted ancestry (self-parent) -> controlled failure: parent_corrupted, not a hang",
    !corruptedParentAttempt.ok && corruptedParentAttempt.error === "parent_corrupted",
  );

  // ===================================================================
  // Group F — SIBLING UNIQUENESS
  // ===================================================================
  console.log("\nGroup F — sibling-scoped name uniqueness");
  resetStorage();

  const ielts = createVocabularyCollection("IELTS");
  const teaching = createVocabularyCollection("Teaching");
  if (!ielts.ok || !teaching.ok) throw new Error("fixture setup failed: IELTS/Teaching");

  const ieltsTask1 = createVocabularyCollection("Task 1", ielts.collection.id);
  if (!ieltsTask1.ok) throw new Error("fixture setup failed: IELTS/Task 1");

  const rootDuplicate = createVocabularyCollection("ielts"); // case-insensitive
  check(
    "24: duplicate root names case-insensitively -> reject",
    !rootDuplicate.ok && rootDuplicate.error === "duplicate",
  );

  const childDuplicate = createVocabularyCollection("task 1", ielts.collection.id);
  check(
    "25: duplicate child names under the same parent (case-insensitive) -> reject",
    !childDuplicate.ok && childDuplicate.error === "duplicate",
  );

  const teachingTask1 = createVocabularyCollection("Task 1", teaching.collection.id);
  check(
    "26: same child name under a DIFFERENT parent -> allowed (Teaching/Task 1 alongside IELTS/Task 1)",
    teachingTask1.ok,
  );

  const rootNamedTask1 = createVocabularyCollection("Task 1"); // root
  check(
    "27: root name same as a nested name elsewhere -> allowed",
    rootNamedTask1.ok,
  );

  const selfRenameNoChange = renameVocabularyCollection(ieltsTask1.collection.id, "task 1");
  check(
    "28: rename self to its own name with different casing -> allowed (not a false self-duplicate)",
    selfRenameNoChange.ok,
  );

  // IELTS/Task 1 renaming itself to "IELTS" — the ROOT folder named
  // "IELTS" is NOT a sibling of IELTS/Task 1 (different parentId), so this
  // is a cross-branch rename, not a sibling collision, and must be
  // allowed. Sets up the fixture for the REAL sibling-conflict check next.
  const crossBranchRename = renameVocabularyCollection(ieltsTask1.collection.id, "IELTS");
  check(
    "cross-branch rename setup: renaming IELTS/Task 1 to the unrelated root name 'IELTS' is allowed (different parent, not a sibling)",
    crossBranchRename.ok,
  );

  // Real sibling conflict: create a second child under IELTS, then try to
  // rename it to collide with the first (now-renamed) child.
  const ieltsSecondChild = createVocabularyCollection("Writing", ielts.collection.id);
  if (!ieltsSecondChild.ok) throw new Error("fixture setup failed: IELTS/Writing");
  const renameCollision = renameVocabularyCollection(
    ieltsSecondChild.collection.id,
    "IELTS", // ieltsTask1 was renamed to "IELTS" above, and IS a sibling (same parent: ielts.collection.id)
  );
  check(
    "29: rename to a genuine sibling conflict -> reject",
    !renameCollision.ok && renameCollision.error === "duplicate",
  );

  const renameToOtherBranchName = renameVocabularyCollection(
    ieltsSecondChild.collection.id,
    "Task 1", // Teaching/Task 1 and the root Task 1 both already exist, but neither is a sibling of IELTS/Writing
  );
  check(
    "30: rename to the same name used in another branch -> allowed",
    renameToOtherBranchName.ok,
  );

  // ===================================================================
  // Group G — DELETE INTERIM SAFETY
  // ===================================================================
  console.log("\nGroup G — interim delete safety (refuse when children exist)");
  resetStorage();

  const { resolveOrCreateSavedVocabularyItemId } = await import(
    "../src/storage/reading-study/vocabularyIdentityStorage"
  );
  const { addManualLexiconSelection } = await import(
    "../src/storage/reading-study/manualLexiconStorage"
  );

  const leaf = createVocabularyCollection("Leaf Folder");
  if (!leaf.ok) throw new Error("fixture setup failed: Leaf Folder");
  const leafDelete = deleteVocabularyCollection(leaf.collection.id);
  check(
    "31: deleting a leaf folder (no children) preserves current behavior (succeeds)",
    leafDelete.ok,
  );

  const parentFolder = createVocabularyCollection("Parent Folder");
  if (!parentFolder.ok) throw new Error("fixture setup failed: Parent Folder");
  const childFolder = createVocabularyCollection("Child Folder", parentFolder.collection.id);
  if (!childFolder.ok) throw new Error("fixture setup failed: Child Folder");

  const selection = addManualLexiconSelection({
    lessonId: "lesson-voc-folder-storage-delete",
    passageNumber: 1,
    paragraphId: "p1",
    selectedText: "a phrase for the delete-safety fixture",
    contextSentence: "A phrase for the delete-safety fixture, in context.",
  });
  const memberItemId = resolveOrCreateSavedVocabularyItemId({
    entryId: selection.id,
    lessonId: "lesson-voc-folder-storage-delete",
    now: new Date("2026-01-01T00:00:00.000Z"),
  });
  addItemToCollection(parentFolder.collection.id, memberItemId);

  const parentDeleteAttempt = deleteVocabularyCollection(parentFolder.collection.id);
  check(
    "32: deleting a folder WITH a child folder -> controlled refusal: has_child_folders",
    !parentDeleteAttempt.ok && parentDeleteAttempt.error === "has_child_folders",
  );

  const collectionsAfterRefusal = listVocabularyCollections();
  check(
    "33: refusal does not alter the parent (still exists, unchanged)",
    collectionsAfterRefusal.some((c) => c.id === parentFolder.collection.id),
  );
  check(
    "34: refusal does not alter the child (still exists, still points at the same parent)",
    collectionsAfterRefusal.find((c) => c.id === childFolder.collection.id)?.parentId ===
      parentFolder.collection.id,
  );
  check(
    "35: refusal does not alter memberships (the parent's membership row survives)",
    listMembershipsForCollection(parentFolder.collection.id).some(
      (m) => m.savedVocabularyItemId === memberItemId,
    ),
  );

  // 36: no SavedVocabularyItem deletion path exists — the refused delete
  // above already proves the item was never touched; this additionally
  // proves it via the real identity-storage read, the same cross-module
  // check verify-vocabulary-collections.ts already uses for its own
  // (successful) delete cascade tests.
  const { listSavedVocabularyItems } = await import(
    "../src/storage/reading-study/vocabularyIdentityStorage"
  );
  check(
    "36: the member vocabulary item still exists after the refused delete (this module has no path to delete SavedVocabularyItem)",
    listSavedVocabularyItems().some((i) => i.id === memberItemId),
  );

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail === 0 ? 0 : 1);
}

main();
