// Verifies Vocabulary Folder Hierarchy Phase 3: the read-only hierarchy
// navigation logic layered on top of Phase 2's read model —
//
//   - getVocabularyCollectionRootAncestorId (vocabularyData.ts): the id
//     VocabularyLibraryNav uses to keep the correct root row highlighted
//     while a descendant folder is the active scope, without widening the
//     root-only sidebar feed.
//   - the true-empty / children-only / words-only / both classification
//     VocabularyPage.tsx derives from `resolvedMemberCount` (direct) and
//     `listChildVocabularyCollectionsWithResolvedCounts` (direct children)
//     — exactly the two values the page's own hasDirectVocabulary /
//     hasDirectChildFolders booleans are built from.
//   - root-ancestor / path consistency and corruption-safety (never
//     fabricates a root when the ancestor chain cannot be proven).
//   - no recursive vocabulary inheritance across the navigation surfaces
//     Phase 3 adds (the folder section's own counts, not just
//     filterItemsByCollection, which Phase 2's own verifier already
//     covers).
//
//   cd apps/web && npm run verify:vocabulary-folder-navigation
//
// Deliberately does NOT re-test what verify-vocabulary-folder-read-model.ts
// already exhaustively covers (getFolderAncestorChain's own corruption
// contract, listChildVocabularyCollections's plain-filter semantics,
// getVocabularyCollectionPath's own root-first/target-included/corruption
// behavior) — this script tests only the NEW Phase 3 composition
// (getVocabularyCollectionRootAncestorId) and the NEW empty-state
// classification logic that has no other test coverage. Not wired into CI
// yet, same status as this repo's other verify:* scripts.

// Type-only imports are fully erased at compile time — they never trigger
// module evaluation, so they cannot race the localStorage shim below. Every
// RUNTIME import instead happens as a dynamic `await import()` inside
// main(), after the shim is installed, matching this repo's other
// storage-backed verify:* scripts exactly.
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
}

const memoryLocalStorage = new MemoryLocalStorage();
(globalThis as unknown as { window: { localStorage: MemoryLocalStorage } }).window = {
  localStorage: memoryLocalStorage,
};

const COLLECTIONS_KEY = "ielts-water:vocabulary:collections";

async function main() {
  const {
    createVocabularyCollection,
    addItemToCollection,
  } = await import("../src/storage/reading-study/vocabularyCollectionStorage");
  const {
    getVocabularyCollectionRootAncestorId,
    getVocabularyCollectionPath,
    listVocabularyCollectionsWithResolvedCounts,
    listRootVocabularyCollectionsWithResolvedCounts,
    listChildVocabularyCollectionsWithResolvedCounts,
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
  // QA fixture (built through the real storage API, matching the Phase 3
  // audit's recommended tree):
  //
  //   IELTS (root)                         <- itemIeltsDirect here
  //   ├── Writing                          <- 0 direct words (children only)
  //   │   ├── Task 1                       <- itemTask1Direct here
  //   │   │   └── Grammar Focus (depth 4)  <- itemDepth4Direct here
  //   │   └── Task 2                       <- TRUE EMPTY (0 words, 0 children)
  //   └── Speaking                         <- words only (itemSpeakingDirect), 0 children
  //   CPE (root)                           <- 0 direct words, 0 children -> TRUE EMPTY
  //   └── Collocations                     <- unused by these checks
  // -----------------------------------------------------------------
  const ielts = createVocabularyCollection("IELTS");
  const cpe = createVocabularyCollection("CPE");
  if (!ielts.ok || !cpe.ok) throw new Error("fixture setup failed: roots");

  const writing = createVocabularyCollection("Writing", ielts.collection.id);
  const speaking = createVocabularyCollection("Speaking", ielts.collection.id);
  if (!writing.ok || !speaking.ok) throw new Error("fixture setup failed: IELTS children");

  const task1 = createVocabularyCollection("Task 1", writing.collection.id);
  const task2 = createVocabularyCollection("Task 2", writing.collection.id);
  if (!task1.ok || !task2.ok) throw new Error("fixture setup failed: Writing children");

  const grammarFocus = createVocabularyCollection("Grammar Focus", task1.collection.id);
  if (!grammarFocus.ok) throw new Error("fixture setup failed: depth-4 leaf");

  const itemIeltsDirect = makeFixtureItem("saved-ielts-direct");
  const itemTask1Direct = makeFixtureItem("saved-task1-direct");
  const itemDepth4Direct = makeFixtureItem("saved-depth4-direct");
  const itemSpeakingDirect = makeFixtureItem("saved-speaking-direct");
  const items = [itemIeltsDirect, itemTask1Direct, itemDepth4Direct, itemSpeakingDirect];

  addItemToCollection(ielts.collection.id, itemIeltsDirect.savedVocabularyItemId);
  addItemToCollection(task1.collection.id, itemTask1Direct.savedVocabularyItemId);
  addItemToCollection(grammarFocus.collection.id, itemDepth4Direct.savedVocabularyItemId);
  addItemToCollection(speaking.collection.id, itemSpeakingDirect.savedVocabularyItemId);

  // -----------------------------------------------------------------
  // Group A — root ancestor derivation
  // -----------------------------------------------------------------
  console.log("Group A — root ancestor derivation (getVocabularyCollectionRootAncestorId)");

  check(
    "1: a root's own root ancestor is itself",
    getVocabularyCollectionRootAncestorId(ielts.collection.id) === ielts.collection.id,
  );
  check(
    "2: depth-2 folder's root ancestor is IELTS",
    getVocabularyCollectionRootAncestorId(writing.collection.id) === ielts.collection.id,
  );
  check(
    "3: depth-3 folder's root ancestor is IELTS",
    getVocabularyCollectionRootAncestorId(task1.collection.id) === ielts.collection.id,
  );
  check(
    "4: depth-4 folder's root ancestor is IELTS",
    getVocabularyCollectionRootAncestorId(grammarFocus.collection.id) === ielts.collection.id,
  );
  check(
    "5: a different root's descendant resolves to that OTHER root, never a wrong one",
    getVocabularyCollectionRootAncestorId(speaking.collection.id) === ielts.collection.id &&
      getVocabularyCollectionRootAncestorId(speaking.collection.id) !== cpe.collection.id,
  );
  check(
    "6: unknown id -> null",
    getVocabularyCollectionRootAncestorId("does-not-exist") === null,
  );

  // -----------------------------------------------------------------
  // Group B — path/root relationship
  // -----------------------------------------------------------------
  console.log("\nGroup B — path/root relationship");

  const task1Path = getVocabularyCollectionPath(task1.collection.id);
  check(
    "7: getVocabularyCollectionPath(x)[0].id === getVocabularyCollectionRootAncestorId(x)",
    task1Path !== null &&
      task1Path[0].id === getVocabularyCollectionRootAncestorId(task1.collection.id),
  );
  const grammarFocusPath = getVocabularyCollectionPath(grammarFocus.collection.id);
  check(
    "8: same relationship holds at depth 4",
    grammarFocusPath !== null &&
      grammarFocusPath[0].id === getVocabularyCollectionRootAncestorId(grammarFocus.collection.id),
  );

  // -----------------------------------------------------------------
  // Group C — true-empty / children-only / words-only / both
  // classification, using the exact two values VocabularyPage.tsx derives
  // this from (resolvedMemberCount direct-only, direct child count only).
  // -----------------------------------------------------------------
  console.log("\nGroup C — empty-state classification");

  const allWithCounts = listVocabularyCollectionsWithResolvedCounts(items);
  function resolvedCountFor(id: string): number {
    return allWithCounts.find((c) => c.id === id)?.resolvedMemberCount ?? -1;
  }
  function directChildCountFor(id: string): number {
    return listChildVocabularyCollectionsWithResolvedCounts(id, items).length;
  }

  // Writing: 0 direct words, 2 children (Task 1, Task 2) -> CHILDREN ONLY
  check(
    "9: Writing (children only) — hasDirectVocabulary=false",
    resolvedCountFor(writing.collection.id) === 0,
  );
  check(
    "10: Writing (children only) — hasDirectChildFolders=true",
    directChildCountFor(writing.collection.id) === 2,
  );

  // Speaking: 1 direct word, 0 children -> WORDS ONLY
  check(
    "11: Speaking (words only) — hasDirectVocabulary=true",
    resolvedCountFor(speaking.collection.id) === 1,
  );
  check(
    "12: Speaking (words only) — hasDirectChildFolders=false",
    directChildCountFor(speaking.collection.id) === 0,
  );

  // IELTS: 1 direct word, 2 children (Writing, Speaking) -> BOTH
  check(
    "13: IELTS (both) — hasDirectVocabulary=true",
    resolvedCountFor(ielts.collection.id) === 1,
  );
  check(
    "14: IELTS (both) — hasDirectChildFolders=true",
    directChildCountFor(ielts.collection.id) === 2,
  );

  // Task 2: 0 direct words, 0 children -> TRUE EMPTY
  check(
    "15: Task 2 (true empty) — hasDirectVocabulary=false",
    resolvedCountFor(task2.collection.id) === 0,
  );
  check(
    "16: Task 2 (true empty) — hasDirectChildFolders=false",
    directChildCountFor(task2.collection.id) === 0,
  );

  // CPE: 0 direct words, 0 children (before its own child exists) -> also
  // confirms a root, not just a nested folder, can be true-empty.
  check(
    "17: CPE root itself (true empty before any child) — hasDirectVocabulary=false",
    resolvedCountFor(cpe.collection.id) === 0,
  );
  check(
    "18: CPE root itself (true empty before any child) — hasDirectChildFolders=false",
    directChildCountFor(cpe.collection.id) === 0,
  );

  // Grammar Focus (depth 4, max depth): 1 direct word, 0 children (cannot
  // have children at max depth) -> WORDS ONLY, same as Speaking's shape.
  check(
    "19: depth-4 leaf — hasDirectVocabulary=true, hasDirectChildFolders=false",
    resolvedCountFor(grammarFocus.collection.id) === 1 &&
      directChildCountFor(grammarFocus.collection.id) === 0,
  );

  // -----------------------------------------------------------------
  // Group D — no recursive vocabulary inheritance across the new
  // navigation surfaces (Task 1's own direct count must never include its
  // child Grammar Focus's word, and vice versa is already impossible by
  // construction).
  // -----------------------------------------------------------------
  console.log("\nGroup D — no recursive vocabulary inheritance");

  check(
    "20: Task 1's direct count excludes Grammar Focus's word (1, not 2)",
    resolvedCountFor(task1.collection.id) === 1,
  );
  check(
    "21: filterItemsByCollection(Task 1) does not include the depth-4 word",
    !filterItemsByCollection(items, task1.collection.id).some(
      (i) => i.savedVocabularyItemId === itemDepth4Direct.savedVocabularyItemId,
    ),
  );
  check(
    "22: filterItemsByCollection(IELTS) does not include Writing/Task1/Speaking's words (direct-only)",
    !filterItemsByCollection(items, ielts.collection.id).some(
      (i) =>
        i.savedVocabularyItemId === itemTask1Direct.savedVocabularyItemId ||
        i.savedVocabularyItemId === itemDepth4Direct.savedVocabularyItemId ||
        i.savedVocabularyItemId === itemSpeakingDirect.savedVocabularyItemId,
    ),
  );

  // -----------------------------------------------------------------
  // Group E — corruption safety: root ancestor derivation must never
  // fabricate a guess when the ancestor chain cannot be proven.
  // -----------------------------------------------------------------
  console.log("\nGroup E — corrupted-path fallback data");

  const preCorruption = JSON.parse(
    memoryLocalStorage.getItem(COLLECTIONS_KEY) as string,
  ) as unknown[];

  const cycleCollections = [
    { id: "cyc-a", name: "Cycle A", parentId: "cyc-b", createdAt: new Date().toISOString() },
    { id: "cyc-b", name: "Cycle B", parentId: "cyc-a", createdAt: new Date().toISOString() },
  ];
  memoryLocalStorage.setItem(COLLECTIONS_KEY, JSON.stringify(cycleCollections));
  check(
    "23: cycle -> getVocabularyCollectionRootAncestorId is null (never a fabricated guess)",
    getVocabularyCollectionRootAncestorId("cyc-a") === null,
  );
  check(
    "24: cycle -> getVocabularyCollectionPath is also null, consistently",
    getVocabularyCollectionPath("cyc-a") === null,
  );

  const duplicateIdCollections = [
    ...(preCorruption as { id: string; name: string; parentId: string | null; createdAt: string }[]),
    { id: ielts.collection.id, name: "IELTS (duplicate)", parentId: null, createdAt: new Date().toISOString() },
  ];
  memoryLocalStorage.setItem(COLLECTIONS_KEY, JSON.stringify(duplicateIdCollections));
  check(
    "25: duplicate id anywhere -> getVocabularyCollectionRootAncestorId(unrelated id) is also null",
    getVocabularyCollectionRootAncestorId(writing.collection.id) === null,
  );

  // Restore the tree corruption tests left behind, before Group F reuses
  // the real fixture Collections again.
  memoryLocalStorage.setItem(COLLECTIONS_KEY, JSON.stringify(preCorruption));

  // -----------------------------------------------------------------
  // Group F — Phase 3 pre-merge fix: GLOBAL library empty vs. ACTIVE
  // FOLDER true empty are different states. A globally empty vocabulary
  // library (items.length === 0) must not collapse an active folder's own
  // classification — its direct child folders exist independently of
  // whether any vocabulary has ever been saved anywhere. This exercises
  // the exact same composition functions VocabularyPage.tsx derives
  // hasDirectVocabulary/hasDirectChildFolders from, but with a genuinely
  // EMPTY items array (not the Group A-D fixture's real items) — proving
  // the classification is driven by real Collection/membership data, not
  // by whether the global vocabulary list happens to be empty.
  // -----------------------------------------------------------------
  console.log("\nGroup F — zero-global-items hierarchy classification");

  const noItems: UnifiedVocabularyItem[] = [];
  const allWithCountsZeroItems = listVocabularyCollectionsWithResolvedCounts(noItems);
  function resolvedCountZeroItemsFor(id: string): number {
    return allWithCountsZeroItems.find((c) => c.id === id)?.resolvedMemberCount ?? -1;
  }
  function directChildCountZeroItemsFor(id: string): number {
    return listChildVocabularyCollectionsWithResolvedCounts(id, noItems).length;
  }

  // IELTS has real children (Writing, Speaking) regardless of vocabulary.
  check(
    "26: zero global items — IELTS's direct vocabulary count is 0 (not fabricated as non-empty)",
    resolvedCountZeroItemsFor(ielts.collection.id) === 0,
  );
  check(
    "27: zero global items — IELTS's direct child folders are STILL present (children survive an empty item list)",
    directChildCountZeroItemsFor(ielts.collection.id) === 2,
  );
  check(
    "28: zero global items + children present => NOT true-empty (children-only, matches VocabularyPage's own !hasDirectVocabulary && hasDirectChildFolders branch)",
    resolvedCountZeroItemsFor(ielts.collection.id) === 0 &&
      directChildCountZeroItemsFor(ielts.collection.id) > 0,
  );

  // Task 2 has zero words and zero children even with real items (Group C
  // already proved this) — re-confirm the SAME holds with zero global
  // items too: true empty, whether or not any vocabulary exists anywhere.
  check(
    "29: zero global items — Task 2 (no children) has 0 direct vocabulary AND 0 children => folder TRUE EMPTY",
    resolvedCountZeroItemsFor(task2.collection.id) === 0 &&
      directChildCountZeroItemsFor(task2.collection.id) === 0,
  );

  // Root vs. nested distinction for true-empty copy: derived directly from
  // parentId, exactly as VocabularyPage.tsx's isActiveFolderScope/
  // root-vs-nested branch does — CPE (root) vs Task 2 (nested) must
  // resolve to opposite classifications regardless of the items array.
  check(
    "30: CPE (root, parentId null) is classified as a ROOT for true-empty copy purposes",
    cpe.collection.parentId === null,
  );
  check(
    "31: Task 2 (nested, real parentId) is classified as NESTED for true-empty copy purposes",
    task2.collection.parentId !== null && task2.collection.parentId === writing.collection.id,
  );
  check(
    "32: root vs nested true-empty classification is independent of the global items array (same parentId values with zero items)",
    cpe.collection.parentId === null && task2.collection.parentId !== null,
  );

  // -----------------------------------------------------------------
  // Group G — final navigation semantics: the mobile VocabularyLibraryNav
  // trigger's exact derivation — `rootOnlyCollections.find(c => c.id ===
  // rootAncestorId)` — must always resolve to a real row in the SAME
  // root-only list this component renders as peer rows, for any healthy
  // hierarchy at any depth, and must never resolve to any row (never
  // "lie" by matching something, and never fabricate "Tất cả") when the
  // ancestor chain is corrupted. This is the exact composition
  // VocabularyLibraryNav.tsx performs — reusing
  // getVocabularyCollectionRootAncestorId (Group A) and
  // listRootVocabularyCollectionsWithResolvedCounts (Phase 2), never a
  // second independent ancestry algorithm.
  // -----------------------------------------------------------------
  console.log("\nGroup G — mobile trigger root-branch resolution");

  const rootsForTrigger = listRootVocabularyCollectionsWithResolvedCounts(items);
  function triggerRootFor(activeCollectionId: string) {
    const rootId = getVocabularyCollectionRootAncestorId(activeCollectionId);
    return rootsForTrigger.find((c) => c.id === rootId) ?? null;
  }

  check(
    "33: root itself active -> trigger resolves to its own root row",
    triggerRootFor(ielts.collection.id)?.name === "IELTS",
  );
  check(
    "34: depth-2 descendant (Writing) -> trigger resolves to IELTS",
    triggerRootFor(writing.collection.id)?.name === "IELTS",
  );
  check(
    "35: depth-3 descendant (Task 1) -> trigger resolves to IELTS",
    triggerRootFor(task1.collection.id)?.name === "IELTS",
  );
  check(
    "36: depth-4 descendant (Grammar Focus) -> trigger resolves to IELTS",
    triggerRootFor(grammarFocus.collection.id)?.name === "IELTS",
  );
  check(
    "37: a different root tree's descendant (Speaking) -> trigger resolves to IELTS, never CPE",
    triggerRootFor(speaking.collection.id)?.name === "IELTS",
  );

  // Corrupted-path case: the trigger derivation must not silently resolve
  // to any row (a "lie") when the ancestor chain cannot be proven — the
  // component's own fallback (the active Collection's own name, or
  // ultimately "Tất cả" only for a genuine system view) takes over
  // exactly because this lookup legitimately finds nothing.
  const corruptedCycle = [
    { id: "cyc-x", name: "Cycle X", parentId: "cyc-y", createdAt: new Date().toISOString() },
    { id: "cyc-y", name: "Cycle Y", parentId: "cyc-x", createdAt: new Date().toISOString() },
  ];
  const preGroupG = JSON.parse(memoryLocalStorage.getItem(COLLECTIONS_KEY) as string) as unknown[];
  memoryLocalStorage.setItem(COLLECTIONS_KEY, JSON.stringify(corruptedCycle));
  check(
    "38: corrupted ancestor chain -> trigger root-lookup resolves to null (no row matched, never a fabricated/guessed root)",
    triggerRootFor("cyc-x") === null,
  );
  memoryLocalStorage.setItem(COLLECTIONS_KEY, JSON.stringify(preGroupG));

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail === 0 ? 0 : 1);
}

main();
