// Verifies Vocabulary Folder Hierarchy Phase 5: Organization Manager —
//
//   - buildVocabularyOrganizationManagerTree (composition, vocabularyData.ts)
//     — groups the existing all-depth flat set into safeRoots/
//     childrenByParentId/nodesById/unsafeCount, without re-implementing any
//     cycle/duplicate-id detection (delegates to folderTree.ts's own
//     getFolderAncestorChain, the exact function getVocabularyCollectionPath
//     already trusts for the same "never fabricate a path" contract).
//   - the small derivation arithmetic VocabularyOrganizationManager.tsx's
//     own lazy `useState` initializers use (initial selectedCollectionId,
//     initial expandedIds) and VocabularyPage.tsx's own Manager-delete/
//     open-folder handlers use — mirrored locally here (not imported; these
//     stay intentionally small, inline logic in the real components, the
//     same "small enough to stay inline" precedent verify-vocabulary-
//     folder-create.ts's own deriveDeleteTargetScope replica already
//     established), proven correct against the real, already-exported
//     composition functions they actually call.
//   - create root/child, rename, delete (leaf + has_child_folders refusal)
//     through the EXACT reused contract Organization Manager calls — no new
//     validator, the same createVocabularyCollection/
//     renameVocabularyCollection/deleteVocabularyCollection
//     VocabularyCollectionHeader already uses.
//   - the owner-locked background-activeScope-after-Manager-delete
//     conditional: an unrelated Manager delete must never move
//     activeScope; only an EXACT id match (deleted folder === the live
//     active folder) reuses the existing Phase-4 deleted-active-folder
//     navigation (root -> system/all, nested -> immediate parent).
//   - the explicit "Mở thư mục" bridge contract.
//
//   cd apps/web && npm run verify:vocabulary-organization-manager
//
// Deliberately does NOT re-prove general resolved-count machinery
// (dangling-item exclusion) or Phase 1A/2's own pure tree math exhaustively
// — verify-vocabulary-folder-read-model.ts and verify-vocabulary-folder-
// tree.ts already cover those in depth. This script proves the NEW Phase 5
// composition (buildVocabularyOrganizationManagerTree) and the Manager-
// specific selection/deletion contracts layered on top of already-verified
// storage/domain functions. Not wired into CI yet, same status as this
// repo's other verify:* scripts.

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
  restore(snapshot: Record<string, string>): void {
    this.store = new Map(Object.entries(snapshot));
  }
}

const memoryLocalStorage = new MemoryLocalStorage();
(globalThis as unknown as { window: { localStorage: MemoryLocalStorage } }).window = {
  localStorage: memoryLocalStorage,
};

const COLLECTIONS_KEY = "ielts-water:vocabulary:collections";

type LibraryScope =
  | { kind: "system"; view: "all" }
  | { kind: "collection"; collectionId: string };

// Mirrors VocabularyPage.tsx's own handleOrganizationManagerCollectionDeleted
// exactly — the owner-locked conditional: an unrelated Manager delete must
// never move activeScope; only an EXACT id match reuses the existing
// Phase-4 deleted-active-folder navigation.
function deriveActiveScopeAfterManagerDelete(
  activeScope: LibraryScope,
  deletedId: string,
  deletedParentId: string | null,
): LibraryScope {
  if (activeScope.kind !== "collection" || activeScope.collectionId !== deletedId) {
    return activeScope;
  }
  return deletedParentId === null
    ? { kind: "system", view: "all" }
    : { kind: "collection", collectionId: deletedParentId };
}

// Mirrors VocabularyOrganizationManager.tsx's own lazy `useState`
// initializer for `selectedCollectionId`.
function deriveInitialSelectedId(activeScope: LibraryScope): string | null {
  return activeScope.kind === "collection" ? activeScope.collectionId : null;
}

// Mirrors VocabularyOrganizationManager.tsx's own lazy `useState`
// initializer for `expandedIds`.
function deriveInitialExpandedIds(
  activeScope: LibraryScope,
  getPath: (id: string) => { id: string }[] | null,
): Set<string> {
  if (activeScope.kind !== "collection") return new Set();
  const path = getPath(activeScope.collectionId);
  if (!path) return new Set();
  return new Set(path.slice(0, -1).map((ancestor) => ancestor.id));
}

// Mirrors VocabularyOrganizationManager.tsx's handleOpenFolder +
// VocabularyPage.tsx's handleOpenFolderInLibrary — the ONLY normal bridge
// from Manager selection to real Library navigation.
function deriveOpenFolderScope(selectedCollectionId: string): LibraryScope {
  return { kind: "collection", collectionId: selectedCollectionId };
}

async function main() {
  const {
    createVocabularyCollection,
    renameVocabularyCollection,
    deleteVocabularyCollection,
    addItemToCollection,
    listVocabularyCollections,
  } = await import("../src/storage/reading-study/vocabularyCollectionStorage");
  const { buildVocabularyOrganizationManagerTree, getVocabularyCollectionPath } = await import(
    "../src/lib/vocabulary/vocabularyData"
  );
  const { MAX_VOCABULARY_FOLDER_DEPTH } = await import("../src/lib/vocabulary/folderTree");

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
  // Group A — grouped tree representation, built through the real storage
  // API:
  //
  //   IELTS (root)
  //   ├── Writing      <- itemInWriting directly here
  //   │   └── Task 1
  //   │       └── Depth 4 (leaf, depth 4)
  //   └── Speaking      <- zero direct members, zero children
  //   CPE (root, no children)
  // -----------------------------------------------------------------
  console.log("Group A — grouped tree representation");

  const ielts = createVocabularyCollection("IELTS");
  const cpe = createVocabularyCollection("CPE");
  if (!ielts.ok || !cpe.ok) throw new Error("fixture setup failed: roots");
  const writing = createVocabularyCollection("Writing", ielts.collection.id);
  const speaking = createVocabularyCollection("Speaking", ielts.collection.id);
  if (!writing.ok || !speaking.ok) throw new Error("fixture setup failed: IELTS children");
  const task1 = createVocabularyCollection("Task 1", writing.collection.id);
  if (!task1.ok) throw new Error("fixture setup failed: Task 1");
  const depth4 = createVocabularyCollection("Depth 4", task1.collection.id);
  if (!depth4.ok) throw new Error("fixture setup failed: Depth 4");

  const itemInWriting = makeFixtureItem("saved-in-writing");
  const items = [itemInWriting];
  addItemToCollection(writing.collection.id, itemInWriting.savedVocabularyItemId);

  const tree1 = buildVocabularyOrganizationManagerTree(items);

  check(
    "1: safeRoots contains exactly IELTS and CPE, in storage order",
    tree1.safeRoots.map((n) => n.id).join(",") === [ielts.collection.id, cpe.collection.id].join(","),
  );
  check(
    "2: a childless root (CPE) has no children rendered",
    (tree1.childrenByParentId.get(cpe.collection.id) ?? []).length === 0,
  );
  check(
    "3: IELTS's direct children are Writing then Speaking, in storage order",
    (tree1.childrenByParentId.get(ielts.collection.id) ?? []).map((n) => n.id).join(",") ===
      [writing.collection.id, speaking.collection.id].join(","),
  );
  check(
    "4: grandchildren (Task 1) are NOT direct children of IELTS",
    !(tree1.childrenByParentId.get(ielts.collection.id) ?? []).some((n) => n.id === task1.collection.id),
  );
  check(
    "5: every safe collection is represented exactly once across nodesById",
    [ielts, cpe, writing, speaking, task1, depth4].every((c) => c.ok && tree1.nodesById.has(c.collection.id)) &&
      tree1.nodesById.size === 6,
  );
  check(
    "6: direct resolvedMemberCount retained (Writing has 1, IELTS itself has 0)",
    tree1.nodesById.get(writing.collection.id)?.resolvedMemberCount === 1 &&
      tree1.nodesById.get(ielts.collection.id)?.resolvedMemberCount === 0,
  );
  check(
    "7: directChildCount — IELTS has 2 direct children (never 3; Task 1 is a grandchild)",
    tree1.nodesById.get(ielts.collection.id)?.directChildCount === 2,
  );
  check(
    "8: directChildCount — Speaking (childless) reports 0",
    tree1.nodesById.get(speaking.collection.id)?.directChildCount === 0,
  );
  check(
    "9: directChildCount — Task 1 has exactly 1 (Depth 4)",
    tree1.nodesById.get(task1.collection.id)?.directChildCount === 1,
  );
  check("10: unsafeCount is 0 on a fully healthy tree", tree1.unsafeCount === 0);

  // -----------------------------------------------------------------
  // Group B — corruption classification. Snapshot first so mutation groups
  // below resume from a known-clean state.
  // -----------------------------------------------------------------
  console.log("\nGroup B — corruption classification");

  const cleanSnapshot = memoryLocalStorage.snapshot();
  const preCorruption = listVocabularyCollections();

  const orphanAndCycle = [
    ...preCorruption,
    { id: "orphan-1", name: "Orphan", parentId: "ghost-parent", createdAt: new Date().toISOString() },
    { id: "cyc-a", name: "Cycle A", parentId: "cyc-b", createdAt: new Date().toISOString() },
    { id: "cyc-b", name: "Cycle B", parentId: "cyc-a", createdAt: new Date().toISOString() },
  ];
  memoryLocalStorage.setItem(COLLECTIONS_KEY, JSON.stringify(orphanAndCycle));
  const tree2 = buildVocabularyOrganizationManagerTree(items);

  check(
    "11: healthy branches remain fully intact alongside unrelated corruption",
    tree2.safeRoots.map((n) => n.id).join(",") === [ielts.collection.id, cpe.collection.id].join(",") &&
      tree2.nodesById.size === 6,
  );
  check(
    "12: an orphan (missing parent link) is excluded from nodesById",
    !tree2.nodesById.has("orphan-1"),
  );
  check(
    "13: an orphan is never silently promoted to root",
    !tree2.safeRoots.some((n) => n.id === "orphan-1"),
  );
  check(
    "14: cycle members are excluded from nodesById",
    !tree2.nodesById.has("cyc-a") && !tree2.nodesById.has("cyc-b"),
  );
  check("15: unsafeCount counts exactly the 3 corrupted rows", tree2.unsafeCount === 3);

  // Duplicate id anywhere poisons the WHOLE tree, per folderTree.ts's own
  // documented buildFolderIndex contract — this proves Phase 5's grouping
  // correctly surfaces that existing contract (never fabricates partial
  // safety once identity itself is ambiguous), not that duplicate
  // detection itself works (already exhaustively proven by verify-
  // vocabulary-folder-tree.ts).
  const withDuplicateId = [
    ...preCorruption,
    { id: ielts.collection.id, name: "IELTS (duplicate)", parentId: null, createdAt: new Date().toISOString() },
  ];
  memoryLocalStorage.setItem(COLLECTIONS_KEY, JSON.stringify(withDuplicateId));
  const tree3 = buildVocabularyOrganizationManagerTree(items);
  check(
    "16: a duplicate id anywhere poisons the whole tree — safeRoots empty",
    tree3.safeRoots.length === 0,
  );
  check(
    "17: a duplicate id anywhere poisons the whole tree — every collection counted unsafe",
    tree3.unsafeCount === preCorruption.length + 1,
  );

  // No infinite recursion even on a longer, fully disconnected cycle — the
  // script reaching the next line at all, with a normal result, IS the
  // proof of termination (same convention verify-vocabulary-folder-
  // read-model.ts's own longer-cycle test already relies on).
  const longCycle = Array.from({ length: 5 }, (_, i) => ({
    id: `loop-${i}`,
    name: `Loop ${i}`,
    parentId: `loop-${(i + 1) % 5}`,
    createdAt: new Date().toISOString(),
  }));
  memoryLocalStorage.setItem(COLLECTIONS_KEY, JSON.stringify([...preCorruption, ...longCycle]));
  const tree4 = buildVocabularyOrganizationManagerTree(items);
  check(
    "18: a longer disconnected cycle terminates and is fully excluded, healthy branches unaffected",
    tree4.unsafeCount === 5 &&
      tree4.safeRoots.map((n) => n.id).join(",") === [ielts.collection.id, cpe.collection.id].join(","),
  );

  memoryLocalStorage.restore(cleanSnapshot);

  // -----------------------------------------------------------------
  // Group C — initial selection / expansion derivation
  // -----------------------------------------------------------------
  console.log("\nGroup C — initial Manager selection/expansion derivation");

  check(
    "19: folder activeScope (nested) -> initial selection is that folder's own id",
    deriveInitialSelectedId({ kind: "collection", collectionId: depth4.collection.id }) === depth4.collection.id,
  );
  check(
    "20: folder activeScope (nested) -> ancestors auto-expand, target itself does not",
    (() => {
      const expanded = deriveInitialExpandedIds(
        { kind: "collection", collectionId: depth4.collection.id },
        (id) => getVocabularyCollectionPath(id),
      );
      return (
        expanded.has(ielts.collection.id) &&
        expanded.has(writing.collection.id) &&
        expanded.has(task1.collection.id) &&
        !expanded.has(depth4.collection.id) &&
        expanded.size === 3
      );
    })(),
  );
  check(
    "21: folder activeScope (root) -> initial selection is the root, no expansion needed",
    deriveInitialSelectedId({ kind: "collection", collectionId: ielts.collection.id }) === ielts.collection.id &&
      deriveInitialExpandedIds({ kind: "collection", collectionId: ielts.collection.id }, (id) =>
        getVocabularyCollectionPath(id),
      ).size === 0,
  );
  check(
    "22: system activeScope -> no initial selection, nothing auto-expanded (never guesses a first root)",
    deriveInitialSelectedId({ kind: "system", view: "all" }) === null &&
      deriveInitialExpandedIds({ kind: "system", view: "all" }, (id) => getVocabularyCollectionPath(id)).size === 0,
  );

  // -----------------------------------------------------------------
  // Group D — create root
  // -----------------------------------------------------------------
  console.log("\nGroup D — create root through Manager's reused contract");

  const teaching = createVocabularyCollection("Teaching");
  check("23: Manager root create succeeds via the existing contract", teaching.ok);
  const treeAfterRootCreate = buildVocabularyOrganizationManagerTree(items);
  check(
    "24: the new root appears in safeRoots, in storage order (after IELTS, CPE)",
    treeAfterRootCreate.safeRoots.map((n) => n.id).join(",") ===
      [ielts.collection.id, cpe.collection.id, teaching.ok ? teaching.collection.id : ""].join(","),
  );
  check(
    "25: the new root starts with zero direct members and zero children",
    teaching.ok &&
      treeAfterRootCreate.nodesById.get(teaching.collection.id)?.resolvedMemberCount === 0 &&
      treeAfterRootCreate.nodesById.get(teaching.collection.id)?.directChildCount === 0,
  );

  // -----------------------------------------------------------------
  // Group E — create child (depth < 4) + depth-4 refusal still authoritative
  // -----------------------------------------------------------------
  console.log("\nGroup E — create child + depth-4 refusal");

  const part2 = createVocabularyCollection("Part 2", speaking.collection.id);
  check("26: Manager child create succeeds under a depth < 4 parent", part2.ok);
  const treeAfterChildCreate = buildVocabularyOrganizationManagerTree(items);
  check(
    "27: the new child appears under its real parent, and the parent's directChildCount updates",
    part2.ok &&
      (treeAfterChildCreate.childrenByParentId.get(speaking.collection.id) ?? []).some(
        (n) => n.id === part2.collection.id,
      ) &&
      treeAfterChildCreate.nodesById.get(speaking.collection.id)?.directChildCount === 1,
  );

  check("28: MAX_VOCABULARY_FOLDER_DEPTH is 4 (single source of truth, unchanged)", MAX_VOCABULARY_FOLDER_DEPTH === 4);
  const depth5Attempt = createVocabularyCollection("Too Deep", depth4.collection.id);
  check(
    "29: creating under a depth-4 parent is still refused as max_depth_exceeded — no bypass through Manager's reused contract",
    !depth5Attempt.ok && depth5Attempt.error === "max_depth_exceeded",
  );

  // -----------------------------------------------------------------
  // Group F — rename identity stability
  // -----------------------------------------------------------------
  console.log("\nGroup F — rename identity stability");

  const renameResult = renameVocabularyCollection(speaking.collection.id, "Speaking Renamed");
  check("30: rename succeeds via the existing typed contract", renameResult.ok);
  const treeAfterRename = buildVocabularyOrganizationManagerTree(items);
  check(
    "31: same id, new name — no identity remint",
    renameResult.ok &&
      renameResult.collection.id === speaking.collection.id &&
      treeAfterRename.nodesById.get(speaking.collection.id)?.name === "Speaking Renamed",
  );
  check(
    "32: the renamed folder stays at the exact same position in the tree (still IELTS's direct child)",
    (treeAfterRename.childrenByParentId.get(ielts.collection.id) ?? []).some((n) => n.id === speaking.collection.id),
  );

  // -----------------------------------------------------------------
  // Group G — delete: leaf succeeds, has_child_folders refuses
  // -----------------------------------------------------------------
  console.log("\nGroup G — delete leaf + has_child_folders refusal");

  const refusedDelete = deleteVocabularyCollection(writing.collection.id);
  check(
    "33: deleting a folder with real children is refused (has_child_folders) — no recursive delete",
    !refusedDelete.ok && refusedDelete.error === "has_child_folders",
  );

  const leafDeleteResult = deleteVocabularyCollection(depth4.collection.id);
  check("34: deleting a genuine leaf (Depth 4) succeeds", leafDeleteResult.ok);
  const treeAfterLeafDelete = buildVocabularyOrganizationManagerTree(items);
  check(
    "35: the deleted leaf is gone, and its former parent's directChildCount drops to 0",
    !treeAfterLeafDelete.nodesById.has(depth4.collection.id) &&
      treeAfterLeafDelete.nodesById.get(task1.collection.id)?.directChildCount === 0,
  );

  // -----------------------------------------------------------------
  // Group H — Manager post-delete selection: nested -> parent, root -> none
  // -----------------------------------------------------------------
  console.log("\nGroup H — Manager post-delete selection");

  // Task 1 is now a true leaf (Depth 4 was just deleted above).
  const task1ParentIdCapturedBeforeDelete = task1.collection.parentId;
  const nestedDeleteResult = deleteVocabularyCollection(task1.collection.id);
  check(
    "36: nested leaf delete succeeds, and Manager selection becomes the pre-captured parentId",
    nestedDeleteResult.ok && task1ParentIdCapturedBeforeDelete === writing.collection.id,
  );

  const disposableRoot = createVocabularyCollection("Disposable Root");
  if (!disposableRoot.ok) throw new Error("fixture setup failed: disposable root");
  const disposableRootParentIdCapturedBeforeDelete = disposableRoot.collection.parentId;
  const rootDeleteResult = deleteVocabularyCollection(disposableRoot.collection.id);
  check(
    "37: root delete succeeds, and Manager selection becomes null (no selection / root screen)",
    rootDeleteResult.ok && disposableRootParentIdCapturedBeforeDelete === null,
  );

  // -----------------------------------------------------------------
  // Group I — background activeScope AFTER a Manager delete (the critical
  // owner-locked conditional). Dedicated, disposable fixtures — isolated
  // from every group above.
  // -----------------------------------------------------------------
  console.log("\nGroup I — background activeScope conditional after Manager delete");

  const rootUnrelated = createVocabularyCollection("Root Unrelated");
  const rootActive = createVocabularyCollection("Root Active");
  const rootParent = createVocabularyCollection("Root Parent");
  if (!rootUnrelated.ok || !rootActive.ok || !rootParent.ok) {
    throw new Error("fixture setup failed: Group I roots");
  }
  const childActive = createVocabularyCollection("Child Active", rootParent.collection.id);
  if (!childActive.ok) throw new Error("fixture setup failed: Group I child");

  // Case 1: activeScope points at rootActive; Manager deletes a completely
  // UNRELATED folder (rootUnrelated). activeScope must not move at all.
  const scopeBeforeUnrelatedDelete: LibraryScope = {
    kind: "collection",
    collectionId: rootActive.collection.id,
  };
  const unrelatedParentId = rootUnrelated.collection.parentId;
  const unrelatedDeleteResult = deleteVocabularyCollection(rootUnrelated.collection.id);
  const scopeAfterUnrelatedDelete = deriveActiveScopeAfterManagerDelete(
    scopeBeforeUnrelatedDelete,
    rootUnrelated.collection.id,
    unrelatedParentId,
  );
  check(
    "38: Manager deleting an UNRELATED folder leaves background activeScope completely unchanged",
    unrelatedDeleteResult.ok &&
      scopeAfterUnrelatedDelete.kind === "collection" &&
      scopeAfterUnrelatedDelete.collectionId === rootActive.collection.id,
  );

  // Case 2: activeScope points at the EXACT nested folder Manager deletes
  // -> falls back to that folder's immediate parent.
  const scopeBeforeNestedActiveDelete: LibraryScope = {
    kind: "collection",
    collectionId: childActive.collection.id,
  };
  const childActiveParentId = childActive.collection.parentId;
  const nestedActiveDeleteResult = deleteVocabularyCollection(childActive.collection.id);
  const scopeAfterNestedActiveDelete = deriveActiveScopeAfterManagerDelete(
    scopeBeforeNestedActiveDelete,
    childActive.collection.id,
    childActiveParentId,
  );
  check(
    "39: Manager deleting the EXACT active NESTED folder falls back to its immediate parent",
    nestedActiveDeleteResult.ok &&
      scopeAfterNestedActiveDelete.kind === "collection" &&
      scopeAfterNestedActiveDelete.collectionId === rootParent.collection.id,
  );

  // Case 3: activeScope points at the EXACT root folder Manager deletes ->
  // falls back to system/all (Tất cả).
  const scopeBeforeRootActiveDelete: LibraryScope = {
    kind: "collection",
    collectionId: rootActive.collection.id,
  };
  const rootActiveParentId = rootActive.collection.parentId;
  const rootActiveDeleteResult = deleteVocabularyCollection(rootActive.collection.id);
  const scopeAfterRootActiveDelete = deriveActiveScopeAfterManagerDelete(
    scopeBeforeRootActiveDelete,
    rootActive.collection.id,
    rootActiveParentId,
  );
  check(
    "40: Manager deleting the EXACT active ROOT folder falls back to system/all",
    rootActiveDeleteResult.ok &&
      scopeAfterRootActiveDelete.kind === "system" &&
      scopeAfterRootActiveDelete.view === "all",
  );

  // -----------------------------------------------------------------
  // Group J — explicit "Mở thư mục" open-folder bridge
  // -----------------------------------------------------------------
  console.log("\nGroup J — explicit open-folder bridge");

  const openedScope = deriveOpenFolderScope(rootParent.collection.id);
  check(
    "41: Mở thư mục constructs exactly a Collection-scope navigation for the selected folder",
    openedScope.kind === "collection" && openedScope.collectionId === rootParent.collection.id,
  );

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail === 0 ? 0 : 1);
}

main();
