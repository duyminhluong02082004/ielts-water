// Verifies Vocabulary Folder Hierarchy Phase 2: the hierarchy-aware read
// model added on top of Phase 1A's pure tree domain (folderTree.ts) and
// Phase 1B's persisted parentId (vocabularyCollectionStorage.ts /
// vocabularyData.ts) —
//
//   - getFolderAncestorChain (pure): root-first ancestor ids, excluding the
//     target, corruption-safe (duplicate id / cycle / missing ancestor).
//   - listChildVocabularyCollections (storage): DIRECT children only.
//   - listChildVocabularyCollectionsWithResolvedCounts (composition): DIRECT
//     children with DIRECT (never rolled-up) member counts.
//   - getVocabularyCollectionPath (composition): the full root-to-target
//     breadcrumb, including the target, derived fresh from parentId.
//   - listRootVocabularyCollectionsWithResolvedCounts /
//     listVocabularyCollectionsWithResolvedCounts: root-only vs. all-depth
//     composition stay distinct.
//   - filterItemsByCollection: membership stays strictly direct — a child's
//     membership is never inherited by an ancestor.
//
//   cd apps/web && npm run verify:vocabulary-folder-read-model
//
// Deliberately does NOT re-prove the general resolved-count machinery
// (dangling-item exclusion, live-item matching) — verify-vocabulary-
// cutover.ts's Group L/M already exhaustively cover that through the real
// Teacher Lexicon/identity pipeline. This script uses minimal literal
// UnifiedVocabularyItem fixtures instead, since every function under test
// here only ever reads `item.savedVocabularyItemId` from them — the point
// of this script is DIRECT-vs-recursive tree semantics, not re-testing
// counting itself. Not wired into CI yet, same status as this repo's other
// verify:* scripts.

// Type-only imports are fully erased at compile time — they never trigger
// module evaluation, so they cannot race the localStorage shim below. Every
// RUNTIME import instead happens as a dynamic `await import()` inside
// main(), after the shim is installed, matching this repo's other
// storage-backed verify:* scripts exactly.
import type { UnifiedVocabularyItem } from "../src/lib/vocabulary/vocabularyData";
import type { FolderTreeNode } from "../src/lib/vocabulary/folderTree";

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
// In-memory localStorage shim — same shape as this repo's other vocabulary
// verifiers, plus a snapshot() escape hatch (test 18: no path data
// persisted as a side effect).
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
  snapshot(): Record<string, string> {
    return Object.fromEntries(this.store);
  }
}

const memoryLocalStorage = new MemoryLocalStorage();
(globalThis as unknown as { window: { localStorage: MemoryLocalStorage } }).window = {
  localStorage: memoryLocalStorage,
};

const COLLECTIONS_KEY = "ielts-water:vocabulary:collections";

async function main() {
  const { getFolderAncestorChain } = await import("../src/lib/vocabulary/folderTree");
  const {
    createVocabularyCollection,
    listVocabularyCollections,
    listChildVocabularyCollections,
    addItemToCollection,
  } = await import("../src/storage/reading-study/vocabularyCollectionStorage");
  const {
    listChildVocabularyCollectionsWithResolvedCounts,
    listRootVocabularyCollectionsWithResolvedCounts,
    listVocabularyCollectionsWithResolvedCounts,
    getVocabularyCollectionPath,
    filterItemsByCollection,
  } = await import("../src/lib/vocabulary/vocabularyData");

  function makeFixtureItem(savedVocabularyItemId: string): UnifiedVocabularyItem {
    return {
      id: savedVocabularyItemId,
      savedVocabularyItemId,
      term: savedVocabularyItemId,
      normalizedTerm: savedVocabularyItemId,
      meaningVi: "",
      collocations: [],
      synonyms: [],
      antonyms: [],
      sourceKind: "manual",
      lessonId: "fixture-lesson",
      lessonTitle: "Fixture Lesson",
      savedAt: new Date().toISOString(),
      status: "new",
      difficulty: 3,
      reviewCount: 0,
      correctCount: 0,
      wrongCount: 0,
      isFavorite: false,
    };
  }

  // -----------------------------------------------------------------
  // Group A — pure getFolderAncestorChain (plain FolderTreeNode[] fixtures,
  // no storage involved — mirrors verify-vocabulary-folder-tree.ts's style).
  // -----------------------------------------------------------------
  console.log("Group A — pure ancestor chain (folderTree.ts)");

  const pureChain: FolderTreeNode[] = [
    { id: "R", parentId: null },
    { id: "W", parentId: "R" },
    { id: "T1", parentId: "W" },
    { id: "D4", parentId: "T1" },
  ];

  check("1: root -> []", JSON.stringify(getFolderAncestorChain("R", pureChain)) === "[]");
  check(
    "2: depth-2 folder -> [root]",
    JSON.stringify(getFolderAncestorChain("W", pureChain)) === JSON.stringify(["R"]),
  );
  check(
    "3: depth-3 -> [root, parent]",
    JSON.stringify(getFolderAncestorChain("T1", pureChain)) === JSON.stringify(["R", "W"]),
  );
  check(
    "4: depth-4 -> full ancestor ids",
    JSON.stringify(getFolderAncestorChain("D4", pureChain)) ===
      JSON.stringify(["R", "W", "T1"]),
  );
  check(
    "5: root-first ordering (not leaf-first)",
    getFolderAncestorChain("D4", pureChain)?.[0] === "R" &&
      getFolderAncestorChain("D4", pureChain)?.[2] === "T1",
  );
  check(
    "6: target excluded from its own chain",
    !(getFolderAncestorChain("D4", pureChain) ?? []).includes("D4"),
  );
  check("7: unknown target -> null", getFolderAncestorChain("ghost", pureChain) === null);

  const missingAncestor: FolderTreeNode[] = [{ id: "X", parentId: "ghost-parent" }];
  check("8: missing ancestor -> null", getFolderAncestorChain("X", missingAncestor) === null);

  const twoNodeCycle: FolderTreeNode[] = [
    { id: "P", parentId: "Q" },
    { id: "Q", parentId: "P" },
  ];
  check("9: cycle -> null", getFolderAncestorChain("P", twoNodeCycle) === null);

  const selfParent: FolderTreeNode[] = [{ id: "S", parentId: "S" }];
  check(
    "9b: self-parent (degenerate cycle) -> null",
    getFolderAncestorChain("S", selfParent) === null,
  );

  const duplicateIds: FolderTreeNode[] = [
    { id: "A", parentId: null },
    { id: "dup", parentId: null },
    { id: "dup", parentId: "A" },
  ];
  check("10: duplicate ids -> null", getFolderAncestorChain("dup", duplicateIds) === null);
  check(
    "10b: duplicate ids -> null even for an unrelated, non-duplicated id",
    getFolderAncestorChain("A", duplicateIds) === null,
  );

  // -----------------------------------------------------------------
  // Fixture tree, built through the real storage API (not raw injection),
  // used by every group below:
  //
  //   IELTS (root)
  //   ├── Writing            <- itemInB directly here
  //   │   └── Task 1         <- itemInC directly here
  //   │       └── Depth 4    <- (leaf, depth 4, no direct member)
  //   └── Speaking           <- zero direct members
  //       └── Part 2         <- itemInH directly here
  //   CPE (root, no children)
  //
  //   itemInA is a direct member of IELTS itself.
  // -----------------------------------------------------------------
  const ielts = createVocabularyCollection("IELTS");
  const cpe = createVocabularyCollection("CPE");
  if (!ielts.ok || !cpe.ok) {
    throw new Error("fixture setup failed: could not create root folders");
  }
  const writing = createVocabularyCollection("Writing", ielts.collection.id);
  const speaking = createVocabularyCollection("Speaking", ielts.collection.id);
  if (!writing.ok || !speaking.ok) {
    throw new Error("fixture setup failed: could not create IELTS children");
  }
  const task1 = createVocabularyCollection("Task 1", writing.collection.id);
  const part2 = createVocabularyCollection("Part 2", speaking.collection.id);
  if (!task1.ok || !part2.ok) {
    throw new Error("fixture setup failed: could not create grandchildren");
  }
  const depth4 = createVocabularyCollection("Depth 4", task1.collection.id);
  if (!depth4.ok) {
    throw new Error("fixture setup failed: could not create depth-4 leaf");
  }

  const itemInA = makeFixtureItem("saved-in-ielts");
  const itemInB = makeFixtureItem("saved-in-writing");
  const itemInC = makeFixtureItem("saved-in-task1");
  const itemInH = makeFixtureItem("saved-in-part2");
  const items = [itemInA, itemInB, itemInC, itemInH];

  addItemToCollection(ielts.collection.id, itemInA.savedVocabularyItemId);
  addItemToCollection(writing.collection.id, itemInB.savedVocabularyItemId);
  addItemToCollection(task1.collection.id, itemInC.savedVocabularyItemId);
  addItemToCollection(part2.collection.id, itemInH.savedVocabularyItemId);

  // -----------------------------------------------------------------
  // Group B — full Collection path (composition, includes target)
  // -----------------------------------------------------------------
  console.log("\nGroup B — full Collection path (getVocabularyCollectionPath)");

  const pathRoot = getVocabularyCollectionPath(ielts.collection.id);
  check(
    "11: root -> [root]",
    pathRoot !== null && pathRoot.length === 1 && pathRoot[0].id === ielts.collection.id,
  );

  const pathDepth2 = getVocabularyCollectionPath(writing.collection.id);
  check(
    "12: depth-2 -> [root, child]",
    pathDepth2 !== null &&
      pathDepth2.map((c) => c.id).join(">") ===
        [ielts.collection.id, writing.collection.id].join(">"),
  );

  const pathDepth4 = getVocabularyCollectionPath(depth4.collection.id);
  check(
    "13: depth-4 -> complete path including target",
    pathDepth4 !== null &&
      pathDepth4.map((c) => c.id).join(">") ===
        [ielts.collection.id, writing.collection.id, task1.collection.id, depth4.collection.id].join(
          ">",
        ),
  );
  check(
    "14: target included exactly once",
    pathDepth4 !== null &&
      pathDepth4.filter((c) => c.id === depth4.collection.id).length === 1,
  );
  check(
    "15: names/ids resolve correctly (not just ids)",
    pathDepth4 !== null &&
      pathDepth4.map((c) => c.name).join("/") === "IELTS/Writing/Task 1/Depth 4",
  );

  check(
    "16: unknown folder -> null",
    getVocabularyCollectionPath("does-not-exist") === null,
  );

  const storageSnapshotBeforePath = memoryLocalStorage.snapshot();
  getVocabularyCollectionPath(depth4.collection.id);
  const storageSnapshotAfterPath = memoryLocalStorage.snapshot();
  check(
    "18: no path data persisted as a side effect",
    JSON.stringify(storageSnapshotBeforePath) === JSON.stringify(storageSnapshotAfterPath),
  );

  // -----------------------------------------------------------------
  // Group C — direct child listing (storage)
  // -----------------------------------------------------------------
  console.log("\nGroup C — direct child listing (listChildVocabularyCollections)");

  const ieltsChildren = listChildVocabularyCollections(ielts.collection.id);
  check(
    "19: root's direct children returned",
    ieltsChildren.some((c) => c.id === writing.collection.id) &&
      ieltsChildren.some((c) => c.id === speaking.collection.id),
  );
  check(
    "20: grandchildren excluded",
    !ieltsChildren.some((c) => c.id === task1.collection.id) &&
      !ieltsChildren.some((c) => c.id === depth4.collection.id),
  );
  check(
    "21: siblings handled correctly (both, and each other's subtree stays separate)",
    ieltsChildren.length === 2 &&
      listChildVocabularyCollections(writing.collection.id).length === 1 &&
      listChildVocabularyCollections(writing.collection.id)[0].id === task1.collection.id,
  );
  check(
    "22: leaf -> []",
    listChildVocabularyCollections(depth4.collection.id).length === 0 &&
      listChildVocabularyCollections(cpe.collection.id).length === 0,
  );
  check(
    "23: unknown parent -> [] (plain-filter contract, documented)",
    listChildVocabularyCollections("does-not-exist").length === 0,
  );
  check(
    "24: ordering preserves existing storage order (Writing created before Speaking)",
    ieltsChildren[0].id === writing.collection.id &&
      ieltsChildren[1].id === speaking.collection.id,
  );

  // -----------------------------------------------------------------
  // Group D — direct child counts (composition)
  // -----------------------------------------------------------------
  console.log("\nGroup D — direct child counts (listChildVocabularyCollectionsWithResolvedCounts)");

  const ieltsChildrenWithCounts = listChildVocabularyCollectionsWithResolvedCounts(
    ielts.collection.id,
    items,
  );
  const writingResolved = ieltsChildrenWithCounts.find((c) => c.id === writing.collection.id);
  const speakingResolved = ieltsChildrenWithCounts.find((c) => c.id === speaking.collection.id);
  check(
    "25: child direct memberships counted",
    writingResolved?.resolvedMemberCount === 1,
  );
  check(
    "26: grandchild memberships NOT counted into the child (Writing's count excludes Task 1's itemInC)",
    writingResolved?.resolvedMemberCount === 1,
  );
  const writingChildrenWithCounts = listChildVocabularyCollectionsWithResolvedCounts(
    writing.collection.id,
    items,
  );
  check(
    "26b: Task 1 (Writing's own child) reports only its own direct member",
    writingChildrenWithCounts.find((c) => c.id === task1.collection.id)?.resolvedMemberCount === 1,
  );

  addItemToCollection(writing.collection.id, "dangling-item-not-in-live-items");
  const ieltsChildrenAfterDangling = listChildVocabularyCollectionsWithResolvedCounts(
    ielts.collection.id,
    items,
  );
  check(
    "27: dangling membership handling remains current behavior (excluded, not counted)",
    ieltsChildrenAfterDangling.find((c) => c.id === writing.collection.id)?.resolvedMemberCount === 1,
  );

  check(
    "28: zero-direct-member child (Speaking) reports 0 even though its own child (Part 2) holds a word",
    speakingResolved?.resolvedMemberCount === 0,
  );

  // -----------------------------------------------------------------
  // Group E — root-only vs. all-depth composition
  // -----------------------------------------------------------------
  console.log("\nGroup E — root-only composition");

  const rootsWithCounts = listRootVocabularyCollectionsWithResolvedCounts(items);
  check(
    "29: roots returned",
    rootsWithCounts.some((c) => c.id === ielts.collection.id) &&
      rootsWithCounts.some((c) => c.id === cpe.collection.id),
  );
  check(
    "30: nested children excluded from the root-only list",
    !rootsWithCounts.some((c) => c.id === writing.collection.id) &&
      !rootsWithCounts.some((c) => c.id === task1.collection.id) &&
      !rootsWithCounts.some((c) => c.id === depth4.collection.id) &&
      !rootsWithCounts.some((c) => c.id === speaking.collection.id) &&
      !rootsWithCounts.some((c) => c.id === part2.collection.id),
  );
  check(
    "31: root direct counts remain correct (IELTS's own direct member only)",
    rootsWithCounts.find((c) => c.id === ielts.collection.id)?.resolvedMemberCount === 1,
  );
  const allWithCounts = listVocabularyCollectionsWithResolvedCounts(items);
  check(
    "32: the generic all-depth composition still returns both roots and children",
    [ielts, cpe, writing, speaking, task1, part2, depth4].every((c) =>
      c.ok ? allWithCounts.some((x) => x.id === c.collection.id) : false,
    ),
  );

  // -----------------------------------------------------------------
  // Group F — direct membership stays direct (filterItemsByCollection)
  // -----------------------------------------------------------------
  console.log("\nGroup F — direct membership");

  check(
    "33: membership in child returns the item for that child",
    filterItemsByCollection(items, task1.collection.id).some(
      (i) => i.savedVocabularyItemId === itemInC.savedVocabularyItemId,
    ),
  );
  check(
    "34: the same item is NOT inherited by the parent (Writing) or grandparent (IELTS)",
    !filterItemsByCollection(items, writing.collection.id).some(
      (i) => i.savedVocabularyItemId === itemInC.savedVocabularyItemId,
    ) &&
      !filterItemsByCollection(items, ielts.collection.id).some(
        (i) => i.savedVocabularyItemId === itemInC.savedVocabularyItemId,
      ),
  );

  addItemToCollection(ielts.collection.id, itemInC.savedVocabularyItemId);
  check(
    "35: a SEPARATE explicit membership in the parent makes it appear there too (many-to-many), without removing the original",
    filterItemsByCollection(items, ielts.collection.id).some(
      (i) => i.savedVocabularyItemId === itemInC.savedVocabularyItemId,
    ) &&
      filterItemsByCollection(items, task1.collection.id).some(
        (i) => i.savedVocabularyItemId === itemInC.savedVocabularyItemId,
      ),
  );

  // -----------------------------------------------------------------
  // Group G — corruption safety (raw storage injection, run last: this
  // overwrites the Collections key directly, bypassing the safe API, the
  // same technique this repo's other verifiers already use for corruption
  // fixtures).
  // -----------------------------------------------------------------
  console.log("\nGroup G — corruption safety (getVocabularyCollectionPath)");

  const preCorruptionCollections = listVocabularyCollections();

  const duplicateIdCollections = [
    ...preCorruptionCollections,
    { id: ielts.collection.id, name: "IELTS (duplicate)", parentId: null, createdAt: new Date().toISOString() },
  ];
  memoryLocalStorage.setItem(COLLECTIONS_KEY, JSON.stringify(duplicateIdCollections));
  check(
    "36: duplicate ids fail path resolution safely (null, not a fabricated path)",
    getVocabularyCollectionPath(writing.collection.id) === null,
  );

  const cycleCollections = [
    { id: "cyc-a", name: "Cycle A", parentId: "cyc-b", createdAt: new Date().toISOString() },
    { id: "cyc-b", name: "Cycle B", parentId: "cyc-a", createdAt: new Date().toISOString() },
  ];
  memoryLocalStorage.setItem(COLLECTIONS_KEY, JSON.stringify(cycleCollections));
  check(
    "37: cycle fails path resolution safely (null)",
    getVocabularyCollectionPath("cyc-a") === null,
  );

  const missingAncestorCollections = [
    { id: "orphan", name: "Orphan", parentId: "ghost-parent", createdAt: new Date().toISOString() },
  ];
  memoryLocalStorage.setItem(COLLECTIONS_KEY, JSON.stringify(missingAncestorCollections));
  check(
    "38: missing ancestor fails path resolution safely (null)",
    getVocabularyCollectionPath("orphan") === null,
  );

  // 39: no infinite traversal — a longer (5-node) cycle still returns
  // (rather than hanging) within this same synchronous script run; the
  // script reaching this line at all, with a normal pass/fail result, IS
  // the proof of termination, the same convention verify-vocabulary-
  // folder-tree.ts's own cycle tests already rely on.
  const longCycleCollections = Array.from({ length: 5 }, (_, i) => ({
    id: `loop-${i}`,
    name: `Loop ${i}`,
    parentId: `loop-${(i + 1) % 5}`,
    createdAt: new Date().toISOString(),
  }));
  memoryLocalStorage.setItem(COLLECTIONS_KEY, JSON.stringify(longCycleCollections));
  check(
    "39: a longer cycle terminates (returns null, never hangs)",
    getVocabularyCollectionPath("loop-0") === null,
  );

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail === 0 ? 0 : 1);
}

main();
