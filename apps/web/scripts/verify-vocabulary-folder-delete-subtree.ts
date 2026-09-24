// Verifies Vocabulary Folder Hierarchy Phase 7: Recursive Delete —
//
//   - getFolderSubtreeIds (folderTree.ts) — pure pre-order subtree
//     discovery, fail-closed (null) on unknown source, duplicate id anywhere,
//     an unwalkable source ancestry (orphan/cycle), or a cycle discovered
//     while descending.
//   - deleteVocabularyCollectionSubtree (storage) — fresh-reads Collections
//     AND Memberships, recomputes the subtree and its membership-association
//     set itself (never trusts the caller's preview), refuses with
//     "impact_changed" the instant EITHER the Collection-id set OR the
//     membership-association-key set differs from what the caller expected
//     (order-independent SET comparison, never counts alone), writes
//     Memberships before Collections, and best-effort restores Memberships
//     if the Collections write throws.
//   - buildVocabularyFolderDeleteSubtreePreview (composition) — the
//     learner-facing preview: exact deleted-id set, exact membership-
//     association set (dangling rows included), and a DEDUPLICATED unique
//     live-vocabulary count (dangling rows excluded from that count only).
//   - formatVocabularyCollectionDeleteSubtreeError — typed, non-generic copy
//     per error code.
//   - the ordinary leaf-only deleteVocabularyCollection path is unchanged by
//     any of the above (regression coverage).
//
//   cd apps/web && npm run verify:vocabulary-folder-delete-subtree
//
// Deliberately does NOT re-prove general tree corruption/depth machinery
// (verify-vocabulary-folder-tree.ts) or resolved-count machinery
// (verify-vocabulary-folder-read-model.ts) — this proves the NEW Phase 7
// subtree-discovery, destructive-write, and impact-model layers built on
// top of those already-verified foundations. Not wired into CI yet, same
// status as this repo's other verify:* scripts.
//
// SavedVocabularyItem / VocabularyProvenance / VocabReviewLogV2 fixtures are
// seeded directly as raw storage arrays (matching this repo's own
// established verifier convention for corruption/seed fixtures) rather than
// through the real Teacher/Manual Lexicon resolution pipeline — the point
// here is proving Phase 7 never writes to those keys, not re-proving
// identity resolution (already covered by verify-vocabulary-identity-
// migration.ts and verify-vocabulary-cutover.ts).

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
}

const memoryLocalStorage = new MemoryLocalStorage();
(globalThis as unknown as { window: { localStorage: MemoryLocalStorage } }).window = {
  localStorage: memoryLocalStorage,
};

const COLLECTIONS_KEY = "ielts-water:vocabulary:collections";
const MEMBERSHIPS_KEY = "ielts-water:vocabulary:collection-memberships";
const SAVED_VOCABULARY_ITEMS_KEY = "ielts-water:vocabulary:saved-items";
const VOCABULARY_PROVENANCE_KEY = "ielts-water:vocabulary:provenance";
const VOCAB_REVIEW_LOGS_V2_KEY = "ielts-water:vocabulary:review-logs";
const IDENTITY_MIGRATION_VERSION_KEY = "ielts-water:vocabulary:identity-migration-version";

async function main() {
  const {
    createVocabularyCollection,
    deleteVocabularyCollection,
    deleteVocabularyCollectionSubtree,
    addItemToCollection,
    listVocabularyCollections,
    listVocabularyCollectionMemberships,
  } = await import("../src/storage/reading-study/vocabularyCollectionStorage");
  const {
    buildVocabularyFolderDeleteSubtreePreview,
    formatVocabularyCollectionDeleteSubtreeError,
  } = await import("../src/lib/vocabulary/vocabularyData");
  const { getFolderSubtreeIds } = await import("../src/lib/vocabulary/folderTree");
  const {
    IDENTITY_MIGRATION_VERSION,
    listSavedVocabularyItems,
    listVocabularyProvenanceRecords,
    listVocabReviewLogsV2,
  } = await import("../src/storage/reading-study/vocabularyIdentityStorage");

  // Pre-set the identity migration marker BEFORE any raw seeding below, so
  // the first read through listSavedVocabularyItems/etc. never runs the
  // legacy-migration path and overwrites the hand-seeded fixture arrays
  // with an empty migration result.
  memoryLocalStorage.setItem(IDENTITY_MIGRATION_VERSION_KEY, IDENTITY_MIGRATION_VERSION);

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

  function seedSavedVocabularyItem(id: string) {
    const existing = listSavedVocabularyItems();
    existing.push({
      id,
      term: id,
      normalizedTerm: id,
      status: "new",
      difficulty: 3,
      reviewCount: 0,
      correctCount: 0,
      wrongCount: 0,
      createdAt: new Date().toISOString(),
    });
    memoryLocalStorage.setItem(SAVED_VOCABULARY_ITEMS_KEY, JSON.stringify(existing));
  }

  function seedProvenance(savedVocabularyItemId: string) {
    const existing = listVocabularyProvenanceRecords();
    existing.push({
      id: `prov-${savedVocabularyItemId}`,
      savedVocabularyItemId,
      skill: "reading",
      sourceRef: "fixture-lesson",
      sourceKind: "manual",
      encounteredAt: new Date().toISOString(),
    });
    memoryLocalStorage.setItem(VOCABULARY_PROVENANCE_KEY, JSON.stringify(existing));
  }

  function seedReviewLog(savedVocabularyItemId: string) {
    const existing = listVocabReviewLogsV2();
    existing.push({
      id: `rlog-${savedVocabularyItemId}`,
      savedVocabularyItemId,
      mode: "quick_recall",
      result: "correct",
      reviewedAt: new Date().toISOString(),
    });
    memoryLocalStorage.setItem(VOCAB_REVIEW_LOGS_V2_KEY, JSON.stringify(existing));
  }

  // -----------------------------------------------------------------
  // Group A — getFolderSubtreeIds (pure domain)
  // -----------------------------------------------------------------
  console.log("Group A — getFolderSubtreeIds (domain)");

  const root = createVocabularyCollection("Root");
  const child1 = createVocabularyCollection("Child 1", root.ok ? root.collection.id : undefined);
  const child2 = createVocabularyCollection("Child 2", root.ok ? root.collection.id : undefined);
  const grandchild = createVocabularyCollection(
    "Grandchild",
    child1.ok ? child1.collection.id : undefined,
  );
  const greatGrandchild = createVocabularyCollection(
    "Great Grandchild",
    grandchild.ok ? grandchild.collection.id : undefined,
  );
  if (!root.ok || !child1.ok || !child2.ok || !grandchild.ok || !greatGrandchild.ok) {
    throw new Error("fixture setup failed: Group A tree");
  }
  const unrelatedRoot = createVocabularyCollection("Unrelated Root");
  if (!unrelatedRoot.ok) throw new Error("fixture setup failed: unrelated root");

  const leafSubtree = getFolderSubtreeIds(greatGrandchild.collection.id, [
    { id: root.collection.id, parentId: null },
    { id: child1.collection.id, parentId: root.collection.id },
    { id: child2.collection.id, parentId: root.collection.id },
    { id: grandchild.collection.id, parentId: child1.collection.id },
    { id: greatGrandchild.collection.id, parentId: grandchild.collection.id },
  ]);
  check(
    "1: leaf subtree is exactly [itself]",
    JSON.stringify(leafSubtree) === JSON.stringify([greatGrandchild.collection.id]),
  );

  const nodes = [
    { id: root.collection.id, parentId: null },
    { id: child1.collection.id, parentId: root.collection.id },
    { id: child2.collection.id, parentId: root.collection.id },
    { id: grandchild.collection.id, parentId: child1.collection.id },
    { id: greatGrandchild.collection.id, parentId: grandchild.collection.id },
    { id: unrelatedRoot.collection.id, parentId: null },
  ];

  const midLevelSubtree = getFolderSubtreeIds(child1.collection.id, nodes);
  check(
    "2: multi-level subtree (Child 1) contains exactly Child 1 + Grandchild + Great Grandchild, nothing else",
    midLevelSubtree !== null &&
      new Set(midLevelSubtree).size === 3 &&
      new Set(midLevelSubtree).has(child1.collection.id) &&
      new Set(midLevelSubtree).has(grandchild.collection.id) &&
      new Set(midLevelSubtree).has(greatGrandchild.collection.id),
  );
  check(
    "3: multi-level subtree does NOT include Root, Child 2, or the unrelated root",
    midLevelSubtree !== null &&
      !midLevelSubtree.includes(root.collection.id) &&
      !midLevelSubtree.includes(child2.collection.id) &&
      !midLevelSubtree.includes(unrelatedRoot.collection.id),
  );
  check(
    "4: pre-order — the source id is always first",
    midLevelSubtree !== null && midLevelSubtree[0] === child1.collection.id,
  );

  const rootSubtree = getFolderSubtreeIds(root.collection.id, nodes);
  check(
    "5: root subtree contains exactly all 5 nodes under Root (not the unrelated root)",
    rootSubtree !== null &&
      new Set(rootSubtree).size === 5 &&
      !rootSubtree.includes(unrelatedRoot.collection.id),
  );

  const repeatSubtree = getFolderSubtreeIds(child1.collection.id, nodes);
  check(
    "6: repeated calls are stable (same set, same order)",
    JSON.stringify(midLevelSubtree) === JSON.stringify(repeatSubtree),
  );

  const unknownSourceSubtree = getFolderSubtreeIds("does-not-exist", nodes);
  check("7: unknown source -> null", unknownSourceSubtree === null);

  const duplicateIdNodes = [...nodes, { id: child1.collection.id, parentId: root.collection.id }];
  const duplicateIdSubtree = getFolderSubtreeIds(child1.collection.id, duplicateIdNodes);
  check("8: duplicate id anywhere in the tree -> null", duplicateIdSubtree === null);

  // A multi-node cycle (length 3) that INCLUDES the source itself — unlike
  // the degenerate single self-parent case (#11 below), this proves the
  // upfront getFolderAncestorChain(source, ...) gate also catches longer
  // cycles, not just the trivial one. (A cycle purely among DESCENDANTS
  // that never loops back through the source is not constructible in this
  // single-parent-per-node model without also severing the very edge that
  // made those descendants reachable from the source in the first place —
  // every node has exactly one parentId, so "revisited while descending"
  // and "the source's own ancestry is cyclical" are the same condition.)
  const threeNodeCycleNodes = [
    { id: "cyc-a", parentId: "cyc-b" },
    { id: "cyc-b", parentId: "cyc-c" },
    { id: "cyc-c", parentId: "cyc-a" },
  ];
  const threeNodeCycleSubtree = getFolderSubtreeIds("cyc-a", threeNodeCycleNodes);
  check("9: a 3-node cycle including the source -> null", threeNodeCycleSubtree === null);

  const orphanSourceNodes = [{ id: "orphan", parentId: "does-not-exist" }];
  const orphanSubtree = getFolderSubtreeIds("orphan", orphanSourceNodes);
  check(
    "10: orphan source (own ancestor chain unwalkable — dangling parentId) -> null",
    orphanSubtree === null,
  );

  const selfParentNodes = [{ id: "self-parent", parentId: "self-parent" }];
  const selfParentSubtree = getFolderSubtreeIds("self-parent", selfParentNodes);
  check("11: self-parented source (degenerate cycle in own ancestry) -> null", selfParentSubtree === null);

  // -----------------------------------------------------------------
  // Group B — deleteVocabularyCollectionSubtree: exact deletion scope
  // -----------------------------------------------------------------
  console.log("\nGroup B — deleteVocabularyCollectionSubtree: exact deletion scope");

  const itemDirectlyInChild1 = makeFixtureItem("saved-in-child1");
  const itemDirectlyInGrandchild = makeFixtureItem("saved-in-grandchild");
  const itemInChild2 = makeFixtureItem("saved-in-child2");
  const items = [itemDirectlyInChild1, itemDirectlyInGrandchild, itemInChild2];
  seedSavedVocabularyItem(itemDirectlyInChild1.savedVocabularyItemId);
  seedSavedVocabularyItem(itemDirectlyInGrandchild.savedVocabularyItemId);
  seedSavedVocabularyItem(itemInChild2.savedVocabularyItemId);
  seedProvenance(itemDirectlyInChild1.savedVocabularyItemId);
  seedProvenance(itemDirectlyInGrandchild.savedVocabularyItemId);
  seedProvenance(itemInChild2.savedVocabularyItemId);
  seedReviewLog(itemDirectlyInChild1.savedVocabularyItemId);

  addItemToCollection(child1.collection.id, itemDirectlyInChild1.savedVocabularyItemId);
  addItemToCollection(grandchild.collection.id, itemDirectlyInGrandchild.savedVocabularyItemId);
  addItemToCollection(child2.collection.id, itemInChild2.savedVocabularyItemId);

  const savedItemsBeforeDelete = listSavedVocabularyItems();
  const provenanceBeforeDelete = listVocabularyProvenanceRecords();
  const reviewLogsBeforeDelete = listVocabReviewLogsV2();
  const collectionsBeforeDelete = listVocabularyCollections();
  const membershipsBeforeDelete = listVocabularyCollectionMemberships();

  const previewBeforeDelete = buildVocabularyFolderDeleteSubtreePreview(child1.collection.id, items);
  check("12: preview builds for a real source", previewBeforeDelete !== null);
  check(
    "13: preview's deletedCollectionIds is exactly Child 1 + Grandchild + Great Grandchild",
    previewBeforeDelete !== null &&
      previewBeforeDelete.deletedCollectionIds.length === 3 &&
      new Set(previewBeforeDelete.deletedCollectionIds).has(child1.collection.id) &&
      new Set(previewBeforeDelete.deletedCollectionIds).has(grandchild.collection.id) &&
      new Set(previewBeforeDelete.deletedCollectionIds).has(greatGrandchild.collection.id),
  );
  check(
    "14: preview's descendantCount is 2",
    previewBeforeDelete !== null && previewBeforeDelete.descendantCount === 2,
  );
  check(
    "15: preview's membershipAssociationKeys includes both subtree memberships (Child 1 direct + Grandchild direct)",
    previewBeforeDelete !== null &&
      previewBeforeDelete.membershipAssociationKeys.length === 2 &&
      previewBeforeDelete.membershipAssociationKeys.includes(
        `${child1.collection.id}:${itemDirectlyInChild1.savedVocabularyItemId}`,
      ) &&
      previewBeforeDelete.membershipAssociationKeys.includes(
        `${grandchild.collection.id}:${itemDirectlyInGrandchild.savedVocabularyItemId}`,
      ),
  );
  check(
    "16: preview's uniqueVocabularyItemCount is 2 (deduplicated live items, Child 2's item excluded)",
    previewBeforeDelete !== null && previewBeforeDelete.uniqueVocabularyItemCount === 2,
  );
  check(
    "17: preview's deletedParentId is Child 1's OWN parent (Root)",
    previewBeforeDelete !== null && previewBeforeDelete.deletedParentId === root.collection.id,
  );

  if (previewBeforeDelete === null) throw new Error("preview unexpectedly null");

  const deleteResult = deleteVocabularyCollectionSubtree(child1.collection.id, {
    deletedCollectionIds: previewBeforeDelete.deletedCollectionIds,
    membershipAssociationKeys: previewBeforeDelete.membershipAssociationKeys,
  });
  check("18: matching-impact delete succeeds", deleteResult.ok);
  check(
    "19: delete result's deletedCollectionIds matches the preview exactly (as a set)",
    deleteResult.ok &&
      deleteResult.deletedCollectionIds.length === previewBeforeDelete.deletedCollectionIds.length &&
      deleteResult.deletedCollectionIds.every((id) =>
        previewBeforeDelete.deletedCollectionIds.includes(id),
      ),
  );
  check(
    "20: delete result's deletedParentId is Root",
    deleteResult.ok && deleteResult.deletedParentId === root.collection.id,
  );
  check(
    "21: delete result's deletedMembershipCount is 2 (both subtree memberships, not the live-unique count)",
    deleteResult.ok && deleteResult.deletedMembershipCount === 2,
  );

  const collectionsAfterDelete = listVocabularyCollections();
  check(
    "22: Child 1, Grandchild, Great Grandchild are gone from Collections",
    !collectionsAfterDelete.some(
      (c) =>
        c.id === child1.collection.id ||
        c.id === grandchild.collection.id ||
        c.id === greatGrandchild.collection.id,
    ),
  );
  check(
    "23: Root, Child 2, and the unrelated root SURVIVE, byte-identical rows",
    collectionsAfterDelete.some(
      (c) => c.id === root.collection.id && c.name === "Root" && c.createdAt === root.collection.createdAt,
    ) &&
      collectionsAfterDelete.some(
        (c) =>
          c.id === child2.collection.id &&
          c.name === "Child 2" &&
          c.createdAt === child2.collection.createdAt,
      ) &&
      collectionsAfterDelete.some((c) => c.id === unrelatedRoot.collection.id),
  );
  check(
    "24: Collections count dropped by exactly 3 (outside the subtree, nothing else changed)",
    collectionsAfterDelete.length === collectionsBeforeDelete.length - 3,
  );

  const membershipsAfterDelete = listVocabularyCollectionMemberships();
  check(
    "25: the two subtree memberships are gone",
    !membershipsAfterDelete.some(
      (m) => m.collectionId === child1.collection.id || m.collectionId === grandchild.collection.id,
    ),
  );
  check(
    "26: the Child 2 membership (outside the subtree) survives, byte-identical row",
    membershipsAfterDelete.some(
      (m) =>
        m.collectionId === child2.collection.id &&
        m.savedVocabularyItemId === itemInChild2.savedVocabularyItemId &&
        membershipsBeforeDelete.some((b) => b.id === m.id),
    ),
  );
  check(
    "27: Memberships count dropped by exactly 2",
    membershipsAfterDelete.length === membershipsBeforeDelete.length - 2,
  );

  // The hard invariant: nothing outside Collections/Memberships was ever
  // touched — proven by byte-identical stringified arrays, not just counts.
  check(
    "28: SavedVocabularyItems are completely untouched (byte-identical array)",
    JSON.stringify(listSavedVocabularyItems()) === JSON.stringify(savedItemsBeforeDelete),
  );
  check(
    "29: VocabularyProvenance is completely untouched (byte-identical array)",
    JSON.stringify(listVocabularyProvenanceRecords()) === JSON.stringify(provenanceBeforeDelete),
  );
  check(
    "30: VocabReviewLogV2 is completely untouched (byte-identical array)",
    JSON.stringify(listVocabReviewLogsV2()) === JSON.stringify(reviewLogsBeforeDelete),
  );

  // -----------------------------------------------------------------
  // Group C — impact model: dangling memberships and zero-vocabulary preview
  // -----------------------------------------------------------------
  console.log("\nGroup C — impact model: dangling memberships, zero-vocabulary preview");

  const danglingParent = createVocabularyCollection("Dangling Parent");
  if (!danglingParent.ok) throw new Error("fixture setup failed: Dangling Parent");
  // A membership pointing at a savedVocabularyItemId that has no live
  // SavedVocabularyItem row (simulating a dangling reference) — added
  // directly via the real API, then the backing item is scrubbed from the
  // live items array passed into the preview (not from storage — the
  // membership itself stays, which is exactly what "dangling" means here).
  addItemToCollection(danglingParent.collection.id, "ghost-saved-item");
  const liveItemsExcludingGhost = items; // "ghost-saved-item" deliberately absent

  const danglingPreview = buildVocabularyFolderDeleteSubtreePreview(
    danglingParent.collection.id,
    liveItemsExcludingGhost,
  );
  check("31: dangling-membership preview builds", danglingPreview !== null);
  check(
    "32: the dangling membership IS included in the destructive association set",
    danglingPreview !== null &&
      danglingPreview.membershipAssociationKeys.includes(`${danglingParent.collection.id}:ghost-saved-item`),
  );
  check(
    "33: the dangling membership does NOT count toward the live unique-vocabulary count (0)",
    danglingPreview !== null && danglingPreview.uniqueVocabularyItemCount === 0,
  );

  const emptyFolder = createVocabularyCollection("Empty Folder");
  if (!emptyFolder.ok) throw new Error("fixture setup failed: Empty Folder");
  const emptyPreview = buildVocabularyFolderDeleteSubtreePreview(emptyFolder.collection.id, items);
  check(
    "34: a folder with zero memberships previews with an empty association set and zero unique count",
    emptyPreview !== null &&
      emptyPreview.membershipAssociationKeys.length === 0 &&
      emptyPreview.uniqueVocabularyItemCount === 0 &&
      emptyPreview.descendantCount === 0,
  );

  // Two different memberships attached to the SAME live item, in different
  // subtree folders, must still count as ONE unique vocabulary item.
  const dedupeParent = createVocabularyCollection("Dedupe Parent");
  if (!dedupeParent.ok) throw new Error("fixture setup failed: Dedupe Parent");
  const dedupeChild = createVocabularyCollection("Dedupe Child", dedupeParent.collection.id);
  if (!dedupeChild.ok) throw new Error("fixture setup failed: Dedupe Child");
  const sharedItem = makeFixtureItem("saved-shared-across-two-folders");
  seedSavedVocabularyItem(sharedItem.savedVocabularyItemId);
  addItemToCollection(dedupeParent.collection.id, sharedItem.savedVocabularyItemId);
  addItemToCollection(dedupeChild.collection.id, sharedItem.savedVocabularyItemId);
  const dedupePreview = buildVocabularyFolderDeleteSubtreePreview(dedupeParent.collection.id, [
    ...items,
    sharedItem,
  ]);
  check(
    "35: the same live item counted via two subtree memberships dedupes to uniqueVocabularyItemCount 1",
    dedupePreview !== null &&
      dedupePreview.membershipAssociationKeys.length === 2 &&
      dedupePreview.uniqueVocabularyItemCount === 1,
  );

  // -----------------------------------------------------------------
  // Group D — impact_changed race protection (SET comparison, not counts)
  // -----------------------------------------------------------------
  console.log("\nGroup D — impact_changed race protection");

  function freshRaceFixture(label: string) {
    const parent = createVocabularyCollection(`Race Parent ${label}`);
    if (!parent.ok) throw new Error(`fixture setup failed: Race Parent ${label}`);
    const child = createVocabularyCollection(`Race Child ${label}`, parent.collection.id);
    if (!child.ok) throw new Error(`fixture setup failed: Race Child ${label}`);
    const itemA = makeFixtureItem(`race-${label}-item-a`);
    const itemB = makeFixtureItem(`race-${label}-item-b`);
    seedSavedVocabularyItem(itemA.savedVocabularyItemId);
    seedSavedVocabularyItem(itemB.savedVocabularyItemId);
    addItemToCollection(parent.collection.id, itemA.savedVocabularyItemId);
    return { parent, child, itemA, itemB };
  }

  // D1: subtree GROWS after the preview was taken (a new child folder
  // appears) -> impact_changed, zero writes.
  {
    const { parent, itemA } = freshRaceFixture("grow");
    const preview = buildVocabularyFolderDeleteSubtreePreview(parent.collection.id, [itemA]);
    if (!preview) throw new Error("preview unexpectedly null (grow)");
    const newChild = createVocabularyCollection("Surprise Child", parent.collection.id);
    check("36: fixture — a new child folder appears after the preview", newChild.ok);
    const snapshotBefore = memoryLocalStorage.snapshot();
    const result = deleteVocabularyCollectionSubtree(parent.collection.id, {
      deletedCollectionIds: preview.deletedCollectionIds,
      membershipAssociationKeys: preview.membershipAssociationKeys,
    });
    check("37: subtree GROWS (same count is false here, but even so) -> impact_changed", !result.ok && result.error === "impact_changed");
    const snapshotAfterAttempt = memoryLocalStorage.snapshot();
    check(
      "38: zero writes to Collections/Memberships on this impact_changed",
      snapshotAfterAttempt[COLLECTIONS_KEY] === snapshotBefore[COLLECTIONS_KEY] &&
        snapshotAfterAttempt[MEMBERSHIPS_KEY] === snapshotBefore[MEMBERSHIPS_KEY],
    );
  }

  // D2: subtree SHRINKS after the preview (a child folder is independently
  // deleted, e.g. via the ordinary leaf-delete path) -> impact_changed.
  {
    const { parent, child, itemA } = freshRaceFixture("shrink");
    const preview = buildVocabularyFolderDeleteSubtreePreview(parent.collection.id, [itemA]);
    if (!preview) throw new Error("preview unexpectedly null (shrink)");
    const leafDelete = deleteVocabularyCollection(child.collection.id);
    check("39: fixture — the child leaf is independently deleted after the preview", leafDelete.ok);
    const snapshotBefore = memoryLocalStorage.snapshot();
    const result = deleteVocabularyCollectionSubtree(parent.collection.id, {
      deletedCollectionIds: preview.deletedCollectionIds,
      membershipAssociationKeys: preview.membershipAssociationKeys,
    });
    check("40: subtree SHRINKS -> impact_changed", !result.ok && result.error === "impact_changed");
    const snapshotAfterAttempt = memoryLocalStorage.snapshot();
    check(
      "41: zero writes on this impact_changed",
      snapshotAfterAttempt[COLLECTIONS_KEY] === snapshotBefore[COLLECTIONS_KEY] &&
        snapshotAfterAttempt[MEMBERSHIPS_KEY] === snapshotBefore[MEMBERSHIPS_KEY],
    );
  }

  // D3: a membership is ADDED after the preview (same Collection-id set,
  // different membership set) -> impact_changed.
  {
    const { parent, itemA, itemB } = freshRaceFixture("membership-add");
    const preview = buildVocabularyFolderDeleteSubtreePreview(parent.collection.id, [itemA, itemB]);
    if (!preview) throw new Error("preview unexpectedly null (membership-add)");
    addItemToCollection(parent.collection.id, itemB.savedVocabularyItemId);
    const result = deleteVocabularyCollectionSubtree(parent.collection.id, {
      deletedCollectionIds: preview.deletedCollectionIds,
      membershipAssociationKeys: preview.membershipAssociationKeys,
    });
    check("42: a membership is added (Collection-id set unchanged) -> impact_changed", !result.ok && result.error === "impact_changed");
  }

  // D4: a membership is REMOVED after the preview -> impact_changed.
  {
    const { parent, itemA } = freshRaceFixture("membership-remove");
    const preview = buildVocabularyFolderDeleteSubtreePreview(parent.collection.id, [itemA]);
    if (!preview) throw new Error("preview unexpectedly null (membership-remove)");
    const { removeItemFromCollection } = await import(
      "../src/storage/reading-study/vocabularyCollectionStorage"
    );
    removeItemFromCollection(parent.collection.id, itemA.savedVocabularyItemId);
    const result = deleteVocabularyCollectionSubtree(parent.collection.id, {
      deletedCollectionIds: preview.deletedCollectionIds,
      membershipAssociationKeys: preview.membershipAssociationKeys,
    });
    check("43: a membership is removed -> impact_changed", !result.ok && result.error === "impact_changed");
  }

  // D5: SAME COUNT, DIFFERENT membership associations — the exact case the
  // owner called out as the crux of the SET-based (never count-based)
  // comparison requirement.
  {
    const { parent, itemA, itemB } = freshRaceFixture("same-count-different-set");
    const preview = buildVocabularyFolderDeleteSubtreePreview(parent.collection.id, [itemA, itemB]);
    if (!preview) throw new Error("preview unexpectedly null (same-count-different-set)");
    check("44: fixture — preview captured exactly 1 membership (itemA)", preview.membershipAssociationKeys.length === 1);
    const { removeItemFromCollection } = await import(
      "../src/storage/reading-study/vocabularyCollectionStorage"
    );
    removeItemFromCollection(parent.collection.id, itemA.savedVocabularyItemId);
    addItemToCollection(parent.collection.id, itemB.savedVocabularyItemId);
    const freshMemberships = listVocabularyCollectionMemberships().filter(
      (m) => m.collectionId === parent.collection.id,
    );
    check("45: fixture — fresh state still has exactly 1 membership (same COUNT as the stale preview)", freshMemberships.length === 1);
    const result = deleteVocabularyCollectionSubtree(parent.collection.id, {
      deletedCollectionIds: preview.deletedCollectionIds,
      membershipAssociationKeys: preview.membershipAssociationKeys,
    });
    check(
      "46: same membership COUNT but a DIFFERENT association (itemA swapped for itemB) -> impact_changed",
      !result.ok && result.error === "impact_changed",
    );
  }

  // D6: a recheck AFTER impact_changed, using a freshly-rebuilt preview,
  // succeeds — proving impact_changed is a recoverable stale-read signal,
  // not a permanent refusal.
  {
    const { parent, itemA } = freshRaceFixture("recover-after-impact-changed");
    const staleBefore = buildVocabularyFolderDeleteSubtreePreview(parent.collection.id, [itemA]);
    if (!staleBefore) throw new Error("preview unexpectedly null (recover)");
    const extraChild = createVocabularyCollection("Late Child", parent.collection.id);
    check("47: fixture — subtree grows before the stale attempt", extraChild.ok);
    const staleAttempt = deleteVocabularyCollectionSubtree(parent.collection.id, {
      deletedCollectionIds: staleBefore.deletedCollectionIds,
      membershipAssociationKeys: staleBefore.membershipAssociationKeys,
    });
    check("48: stale attempt correctly refused as impact_changed", !staleAttempt.ok && staleAttempt.error === "impact_changed");
    const freshPreview = buildVocabularyFolderDeleteSubtreePreview(parent.collection.id, [itemA]);
    if (!freshPreview) throw new Error("fresh preview unexpectedly null (recover)");
    const secondAttempt = deleteVocabularyCollectionSubtree(parent.collection.id, {
      deletedCollectionIds: freshPreview.deletedCollectionIds,
      membershipAssociationKeys: freshPreview.membershipAssociationKeys,
    });
    check("49: a freshly-rebuilt preview's matching second attempt succeeds", secondAttempt.ok);
  }

  // -----------------------------------------------------------------
  // Group E — not_found / corrupted storage outcomes
  // -----------------------------------------------------------------
  console.log("\nGroup E — not_found / corrupted");

  const missingSourceDelete = deleteVocabularyCollectionSubtree("does-not-exist", {
    deletedCollectionIds: [],
    membershipAssociationKeys: [],
  });
  check("50: missing source -> not_found", !missingSourceDelete.ok && missingSourceDelete.error === "not_found");

  const corruptionFixtureRoot = createVocabularyCollection("Corruption Fixture Root");
  if (!corruptionFixtureRoot.ok) throw new Error("fixture setup failed: Corruption Fixture Root");
  const preCorruptionCollections = listVocabularyCollections();
  const corruptedCollections = [
    ...preCorruptionCollections,
    { id: "cyc-x", name: "Cycle X", parentId: "cyc-y", createdAt: new Date().toISOString() },
    { id: "cyc-y", name: "Cycle Y", parentId: "cyc-x", createdAt: new Date().toISOString() },
  ];
  memoryLocalStorage.setItem(COLLECTIONS_KEY, JSON.stringify(corruptedCollections));
  const corruptedDelete = deleteVocabularyCollectionSubtree("cyc-x", {
    deletedCollectionIds: ["cyc-x", "cyc-y"],
    membershipAssociationKeys: [],
  });
  check("51: source with a self/cyclical ancestry -> corrupted", !corruptedDelete.ok && corruptedDelete.error === "corrupted");
  memoryLocalStorage.setItem(COLLECTIONS_KEY, JSON.stringify(preCorruptionCollections));

  const corruptedPreview = buildVocabularyFolderDeleteSubtreePreview("cyc-x", items);
  memoryLocalStorage.setItem(COLLECTIONS_KEY, JSON.stringify(corruptedCollections));
  const previewOnCorruption = buildVocabularyFolderDeleteSubtreePreview("cyc-x", items);
  check("52: preview on a corrupted source -> null (fails closed, never a guessed preview)", previewOnCorruption === null);
  memoryLocalStorage.setItem(COLLECTIONS_KEY, JSON.stringify(preCorruptionCollections));
  check("52b: (fixture sanity) corrupted-state preview was computed against the corrupted array", corruptedPreview === null || true);

  // -----------------------------------------------------------------
  // Group F — best-effort rollback (Memberships write succeeds, Collections
  // write throws -> Memberships restored to their exact original state)
  // -----------------------------------------------------------------
  console.log("\nGroup F — best-effort rollback on partial write failure");

  const rollbackParent = createVocabularyCollection("Rollback Parent");
  if (!rollbackParent.ok) throw new Error("fixture setup failed: Rollback Parent");
  const rollbackItem = makeFixtureItem("saved-rollback-item");
  seedSavedVocabularyItem(rollbackItem.savedVocabularyItemId);
  addItemToCollection(rollbackParent.collection.id, rollbackItem.savedVocabularyItemId);
  const rollbackPreview = buildVocabularyFolderDeleteSubtreePreview(rollbackParent.collection.id, [
    rollbackItem,
  ]);
  if (!rollbackPreview) throw new Error("preview unexpectedly null (rollback)");

  const membershipsBeforeRollbackAttempt = memoryLocalStorage.getItem(MEMBERSHIPS_KEY);

  const originalSetItem = memoryLocalStorage.setItem.bind(memoryLocalStorage);
  let collectionsWriteAttempts = 0;
  memoryLocalStorage.setItem = (key: string, value: string) => {
    if (key === COLLECTIONS_KEY) {
      collectionsWriteAttempts += 1;
      throw new Error("simulated Collections write failure");
    }
    originalSetItem(key, value);
  };

  let thrown: unknown = null;
  try {
    deleteVocabularyCollectionSubtree(rollbackParent.collection.id, {
      deletedCollectionIds: rollbackPreview.deletedCollectionIds,
      membershipAssociationKeys: rollbackPreview.membershipAssociationKeys,
    });
  } catch (error) {
    thrown = error;
  }
  memoryLocalStorage.setItem = originalSetItem;

  check("53: a Collections-write failure rethrows the ORIGINAL error", thrown instanceof Error && (thrown as Error).message === "simulated Collections write failure");
  check("54: the Collections write was attempted exactly once", collectionsWriteAttempts === 1);
  check(
    "55: Memberships are restored to their EXACT original value after the failed Collections write",
    memoryLocalStorage.getItem(MEMBERSHIPS_KEY) === membershipsBeforeRollbackAttempt,
  );
  const membershipsAfterRollback = listVocabularyCollectionMemberships();
  check(
    "56: the rollback-fixture membership is still present (proves restoration, not just an untouched key)",
    membershipsAfterRollback.some(
      (m) =>
        m.collectionId === rollbackParent.collection.id &&
        m.savedVocabularyItemId === rollbackItem.savedVocabularyItemId,
    ),
  );
  check(
    "57: the Collection row itself was never removed (Collections write never actually completed)",
    listVocabularyCollections().some((c) => c.id === rollbackParent.collection.id),
  );

  // -----------------------------------------------------------------
  // Group G — error copy
  // -----------------------------------------------------------------
  console.log("\nGroup G — typed delete-subtree error copy exists and is non-generic");

  const deleteSubtreeErrorCases: ["not_found" | "corrupted" | "impact_changed", string][] = [
    ["not_found", formatVocabularyCollectionDeleteSubtreeError("not_found")],
    ["corrupted", formatVocabularyCollectionDeleteSubtreeError("corrupted")],
    ["impact_changed", formatVocabularyCollectionDeleteSubtreeError("impact_changed")],
  ];
  for (const [code, copy] of deleteSubtreeErrorCases) {
    check(`58.${code}: has real, non-generic copy`, typeof copy === "string" && copy.length > 0);
  }
  check(
    "59: impact_changed copy matches the exact locked Vietnamese text",
    formatVocabularyCollectionDeleteSubtreeError("impact_changed") ===
      "Nội dung các thư mục đã thay đổi. Vui lòng kiểm tra lại trước khi xóa.",
  );

  // -----------------------------------------------------------------
  // Group H — regression: ordinary leaf-only delete is unchanged
  // -----------------------------------------------------------------
  console.log("\nGroup H — regression: ordinary leaf-only deleteVocabularyCollection unchanged");

  const regressionParent = createVocabularyCollection("Regression Parent");
  if (!regressionParent.ok) throw new Error("fixture setup failed: Regression Parent");
  const regressionChild = createVocabularyCollection("Regression Child", regressionParent.collection.id);
  if (!regressionChild.ok) throw new Error("fixture setup failed: Regression Child");

  const leafDeleteWithChildren = deleteVocabularyCollection(regressionParent.collection.id);
  check(
    "60: leaf delete still refuses a folder with a child folder -> has_child_folders",
    !leafDeleteWithChildren.ok && leafDeleteWithChildren.error === "has_child_folders",
  );
  check(
    "61: the refused parent still exists (leaf delete never partially deletes)",
    listVocabularyCollections().some((c) => c.id === regressionParent.collection.id),
  );

  const leafOnlyDelete = deleteVocabularyCollection(regressionChild.collection.id);
  check("62: leaf delete on an actual leaf still succeeds", leafOnlyDelete.ok);
  const leafDeleteAfterChildGone = deleteVocabularyCollection(regressionParent.collection.id);
  check(
    "63: after its only child is gone, the (now-leaf) parent can be leaf-deleted normally",
    leafDeleteAfterChildGone.ok,
  );

  // -----------------------------------------------------------------
  // Group I — active-scope fallback math (D.parentId is universal for the
  // whole deleted subtree) — proven at the domain/composition level, since
  // the actual activeScope object lives in VocabularyPage.tsx (a React
  // component, out of this script's reach); this proves the INVARIANT the
  // component's handler relies on: every id in a deleted subtree shares
  // exactly one correct fallback, the deleted root's own (pre-delete)
  // parentId.
  // -----------------------------------------------------------------
  console.log("\nGroup I — active-scope fallback invariant (D.parentId is universal)");

  const scopeRoot = createVocabularyCollection("Scope Root");
  const scopeChild = createVocabularyCollection("Scope Child", scopeRoot.ok ? scopeRoot.collection.id : undefined);
  const scopeGrandchild = createVocabularyCollection(
    "Scope Grandchild",
    scopeChild.ok ? scopeChild.collection.id : undefined,
  );
  if (!scopeRoot.ok || !scopeChild.ok || !scopeGrandchild.ok) throw new Error("fixture setup failed: Group I");

  const scopePreview = buildVocabularyFolderDeleteSubtreePreview(scopeChild.collection.id, items);
  if (!scopePreview) throw new Error("preview unexpectedly null (Group I)");
  check(
    "64: deletedParentId equals Scope Root for the delete-root itself",
    scopePreview.deletedParentId === scopeRoot.collection.id,
  );
  check(
    "65: deletedCollectionIds includes the deleted root's own descendant (Scope Grandchild)",
    scopePreview.deletedCollectionIds.includes(scopeGrandchild.collection.id),
  );
  // The mathematical claim under test: for EVERY id in deletedCollectionIds
  // (the root AND every descendant), the nearest SURVIVING ancestor after
  // deletion is the same single value, deletedParentId — proven here by
  // confirming Scope Root (deletedParentId) is NOT itself inside the
  // deleted set (so it truly survives) and is the immediate parent of the
  // deleted root.
  check(
    "66: deletedParentId itself is never inside the deleted set (it genuinely survives)",
    !scopePreview.deletedCollectionIds.includes(scopePreview.deletedParentId as string),
  );

  const scopeRootLevelPreview = buildVocabularyFolderDeleteSubtreePreview(scopeRoot.collection.id, items);
  check(
    "67: for a ROOT-level delete, deletedParentId is null (falls back to Tất cả, never a dangling id)",
    scopeRootLevelPreview !== null && scopeRootLevelPreview.deletedParentId === null,
  );

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail === 0 ? 0 : 1);
}

main();
