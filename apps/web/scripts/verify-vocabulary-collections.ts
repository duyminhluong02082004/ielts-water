// Verifies VOC-10 Phase 3A: Collection persistence + integrity APIs
// (vocabularyCollectionStorage.ts) — name validation, rename, membership
// CRUD/idempotency, deletion cascades in both directions, delete->re-save
// semantics, and dangling-row tolerance — plus the one cross-module wire:
// the canonical vocabulary delete path (removeSavedVocabularyItemById,
// reached here through the real vocabPackStorage.ts legacy-shaped
// removeSavedLexiconItem call site, the same one VocabularyCard.tsx uses)
// now also cascades Collection memberships.
//
//   cd apps/web && npm run verify:vocabulary-collections
//
// Not wired into CI yet — same status as this repo's other verify:* scripts.
// Teacher Lexicon fixtures use real, currently-existing kakapo-demo.ts
// content, same convention as verify-vocabulary-cutover.ts.

// Folder Hierarchy Phase 1B: forces this file to be treated as an ES
// module (isolated top-level scope) rather than a global "script" — every
// import below is a dynamic `await import()` inside main() (so the
// localStorage shim is installed before any storage module first
// evaluates), and a file with no top-level import/export at all is
// otherwise ambient/global-scoped, which silently collides with any OTHER
// verify:* script declaring the same top-level `pass`/`fail` names in the
// same `tsc`/`next build` program — found the hard way when
// verify-vocabulary-folder-storage.ts (the same dynamic-import-only shape)
// was added alongside this file. Zero runtime effect.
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
// In-memory localStorage shim — same shape as verify-vocabulary-cutover.ts.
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

const COLLECTIONS_KEY = "ielts-water:vocabulary:collections";
const MEMBERSHIPS_KEY = "ielts-water:vocabulary:collection-memberships";

async function main() {
  const {
    listVocabularyCollections,
    createVocabularyCollection,
    renameVocabularyCollection,
    deleteVocabularyCollection,
    listVocabularyCollectionMemberships,
    listMembershipsForCollection,
    listMembershipsForItem,
    addItemToCollection,
    removeItemFromCollection,
  } = await import("../src/storage/reading-study/vocabularyCollectionStorage");

  const { listSavedVocabularyItems, resolveOrCreateSavedVocabularyItemId } =
    await import("../src/storage/reading-study/vocabularyIdentityStorage");
  const { removeSavedLexiconItem } = await import(
    "../src/storage/reading-study/vocabPackStorage"
  );
  const { addManualLexiconSelection } = await import(
    "../src/storage/reading-study/manualLexiconStorage"
  );

  // -----------------------------------------------------------------
  // Group A — name validation (create)
  // -----------------------------------------------------------------
  console.log("Group A — Collection name validation (create)");

  const createEnv = createVocabularyCollection("Environment");
  check(
    "create Collection succeeds and returns id/name/createdAt",
    createEnv.ok &&
      typeof createEnv.collection.id === "string" &&
      createEnv.collection.id.length > 0 &&
      createEnv.collection.name === "Environment" &&
      typeof createEnv.collection.createdAt === "string",
  );
  // Folder Hierarchy Phase 1B: VocabularyCollection now persists parentId.
  // The existing one-argument call shape (every call in this file) is the
  // exact backward-compatible root-creation path — parentId must default
  // to null with zero change to any call site below. Hierarchy-specific
  // behavior (child creation, max-depth, corrupted-ancestry, sibling-scoped
  // naming, interim delete-on-children refusal) has its own dedicated
  // coverage in verify-vocabulary-folder-storage.ts, not duplicated here.
  check(
    "Phase 1B: a Collection created with only a name defaults to a root folder (parentId null)",
    createEnv.ok && createEnv.collection.parentId === null,
  );

  const createTrimmed = createVocabularyCollection("  Academic Writing  ");
  check(
    "trimmed name is persisted, not the raw padded input",
    createTrimmed.ok && createTrimmed.collection.name === "Academic Writing",
  );

  const createEmpty = createVocabularyCollection("   ");
  check(
    "empty/whitespace-only name rejected with error 'empty'",
    !createEmpty.ok && createEmpty.error === "empty",
  );

  const exactly60 = "a".repeat(60);
  const createExactly60 = createVocabularyCollection(exactly60);
  check(
    "a name of exactly 60 chars is accepted (boundary, not off-by-one)",
    createExactly60.ok && createExactly60.collection.name.length === 60,
  );

  const createTooLong = createVocabularyCollection("a".repeat(61));
  check(
    "a name of 61 chars is rejected with error 'too_long'",
    !createTooLong.ok && createTooLong.error === "too_long",
  );

  const createDuplicateLower = createVocabularyCollection("environment");
  check(
    "case-insensitive duplicate ('environment' vs 'Environment') rejected",
    !createDuplicateLower.ok && createDuplicateLower.error === "duplicate",
  );

  const createDuplicatePadded = createVocabularyCollection("  Environment  ");
  check(
    "case-insensitive duplicate with padding also rejected",
    !createDuplicatePadded.ok && createDuplicatePadded.error === "duplicate",
  );

  check(
    "rejected creates never mutated the stored Collections array",
    listVocabularyCollections().filter((c) => c.name === "Environment").length === 1,
  );

  // -----------------------------------------------------------------
  // Group B — rename
  // -----------------------------------------------------------------
  console.log("\nGroup B — rename");

  const alpha = createVocabularyCollection("Alpha");
  const beta = createVocabularyCollection("Beta");
  if (!alpha.ok || !beta.ok) throw new Error("fixture setup failed: Alpha/Beta");

  const originalId = alpha.collection.id;
  const originalCreatedAt = alpha.collection.createdAt;

  const renamed = renameVocabularyCollection(originalId, "Alpha Renamed");
  check(
    "rename preserves id and createdAt, only changes name",
    renamed.ok &&
      renamed.collection.id === originalId &&
      renamed.collection.createdAt === originalCreatedAt &&
      renamed.collection.name === "Alpha Renamed",
  );
  check(
    "Phase 1B: rename also preserves parentId (root stays root; rename never moves a folder)",
    renamed.ok && renamed.collection.parentId === null,
  );

  const renameCollision = renameVocabularyCollection(beta.collection.id, "alpha renamed");
  check(
    "renaming to another Collection's name (case-insensitive) is rejected as 'duplicate'",
    !renameCollision.ok && renameCollision.error === "duplicate",
  );
  check(
    "the rejected rename did not change Beta's stored name",
    listVocabularyCollections().find((c) => c.id === beta.collection.id)?.name === "Beta",
  );

  const selfRenameCaseOnly = renameVocabularyCollection(originalId, "ALPHA RENAMED");
  check(
    "renaming a Collection to its own name with different casing succeeds (not a false self-duplicate)",
    selfRenameCaseOnly.ok && selfRenameCaseOnly.collection.name === "ALPHA RENAMED",
  );

  const renameNotFound = renameVocabularyCollection("collection-does-not-exist", "Whatever");
  check(
    "renaming a non-existent collectionId returns 'not_found'",
    !renameNotFound.ok && renameNotFound.error === "not_found",
  );

  // -----------------------------------------------------------------
  // Group C — membership CRUD, idempotency, multi-source
  // -----------------------------------------------------------------
  console.log("\nGroup C — membership CRUD, idempotency, multi-collection/multi-item");

  const teacherId = resolveOrCreateSavedVocabularyItemId({
    entryId: "lex-critically-endangered",
    lessonId: "kakapo-demo",
    now: new Date("2026-01-01T00:00:00.000Z"),
  });

  const manualSelection = addManualLexiconSelection({
    lessonId: "lesson-voc10-collections-manual",
    passageNumber: 1,
    paragraphId: "p1",
    selectedText: "a manually saved phrase for collections",
    contextSentence: "A manually saved phrase for collections, in context.",
  });
  const manualId = resolveOrCreateSavedVocabularyItemId({
    entryId: manualSelection.id,
    lessonId: "lesson-voc10-collections-manual",
    now: new Date("2026-01-01T00:00:00.000Z"),
  });

  const qtSelection = addManualLexiconSelection({
    lessonId: "lesson-voc10-collections-qt",
    passageNumber: 1,
    paragraphId: "p1",
    selectedText: "a quick translate phrase for collections",
    contextSentence: "A quick translate phrase for collections, in context.",
    source: "QUICK_TRANSLATE",
    translatedText: "cum tu dich nhanh cho bo suu tap",
  });
  const qtId = resolveOrCreateSavedVocabularyItemId({
    entryId: qtSelection.id,
    lessonId: "lesson-voc10-collections-qt",
    now: new Date("2026-01-01T00:00:00.000Z"),
  });

  const collectionC = createVocabularyCollection("Mixed Sources");
  if (!collectionC.ok) throw new Error("fixture setup failed: Mixed Sources");
  const collectionCId = collectionC.collection.id;

  addItemToCollection(collectionCId, teacherId);
  check(
    "add membership: Teacher-sourced item is now a member",
    listMembershipsForCollection(collectionCId).some(
      (m) => m.savedVocabularyItemId === teacherId,
    ),
  );

  addItemToCollection(collectionCId, teacherId);
  check(
    "duplicate add (same collectionId + savedVocabularyItemId) is idempotent — exactly one row",
    listMembershipsForCollection(collectionCId).filter(
      (m) => m.savedVocabularyItemId === teacherId,
    ).length === 1,
  );

  addItemToCollection(collectionCId, manualId);
  addItemToCollection(collectionCId, qtId);
  check(
    "membership only cares about savedVocabularyItemId, not sourceKind — Teacher/Manual/Quick-Translate items all coexist in one Collection",
    listMembershipsForCollection(collectionCId).length === 3 &&
      [teacherId, manualId, qtId].every((id) =>
        listMembershipsForCollection(collectionCId).some(
          (m) => m.savedVocabularyItemId === id,
        ),
      ),
  );

  removeItemFromCollection(collectionCId, manualId);
  check(
    "remove membership: item no longer a member, others untouched",
    !listMembershipsForCollection(collectionCId).some(
      (m) => m.savedVocabularyItemId === manualId,
    ) && listMembershipsForCollection(collectionCId).length === 2,
  );

  const collectionD = createVocabularyCollection("Second Collection For Teacher Item");
  if (!collectionD.ok) throw new Error("fixture setup failed: Second Collection");
  addItemToCollection(collectionD.collection.id, teacherId);
  check(
    "one item may belong to multiple Collections",
    listMembershipsForItem(teacherId).length === 2 &&
      listMembershipsForItem(teacherId).some((m) => m.collectionId === collectionCId) &&
      listMembershipsForItem(teacherId).some((m) => m.collectionId === collectionD.collection.id),
  );

  const addToUnknownCollection = () =>
    addItemToCollection("collection-does-not-exist", teacherId);
  addToUnknownCollection();
  check(
    "addItemToCollection against a non-existent collectionId is a safe no-op (never produces a dangling-collection membership through the API itself)",
    !listVocabularyCollectionMemberships().some(
      (m) => m.collectionId === "collection-does-not-exist",
    ),
  );

  // -----------------------------------------------------------------
  // Group D — deletion cascades, delete->re-save, recreate-with-same-name
  // -----------------------------------------------------------------
  console.log("\nGroup D — deletion cascades");

  const teacherStillExistsBeforeCollectionDelete = listSavedVocabularyItems().some(
    (i) => i.id === teacherId,
  );
  const collectionCDeleteResult = deleteVocabularyCollection(collectionCId);
  check(
    "Phase 1B: deleting a childless Collection still succeeds ({ok: true}) — the interim children-refusal never fires for a leaf folder",
    collectionCDeleteResult.ok,
  );
  check(
    "delete Collection cascades: its memberships are gone",
    listMembershipsForCollection(collectionCId).length === 0,
  );
  check(
    "delete Collection does not touch member vocabulary items",
    teacherStillExistsBeforeCollectionDelete &&
      listSavedVocabularyItems().some((i) => i.id === teacherId) &&
      listSavedVocabularyItems().some((i) => i.id === qtId),
  );
  check(
    "delete Collection leaves the item's OTHER Collection membership untouched",
    listMembershipsForItem(teacherId).some((m) => m.collectionId === collectionD.collection.id),
  );

  const recreated = createVocabularyCollection("Mixed Sources");
  check(
    "recreating a Collection with the deleted one's exact name succeeds (identity is id, never name)",
    recreated.ok && recreated.collection.id !== collectionCId,
  );
  check(
    "the recreated Collection starts with zero memberships (does not inherit the deleted one's)",
    recreated.ok && listMembershipsForCollection(recreated.collection.id).length === 0,
  );

  // Canonical vocabulary delete, through the REAL user-facing call site
  // (vocabPackStorage.ts's removeSavedLexiconItem, the same one
  // VocabularyCard.tsx's handleDelete calls) — proves the cascade wired
  // into removeSavedVocabularyItemById reaches the actual product delete
  // flow, not just the low-level function in isolation.
  const teacherMembershipsBeforeDelete = listMembershipsForItem(teacherId).length;
  check(
    "sanity: the Teacher item has memberships before its canonical delete",
    teacherMembershipsBeforeDelete > 0,
  );
  removeSavedLexiconItem({ entryId: "lex-critically-endangered", lessonId: "kakapo-demo" });
  check(
    "canonical vocabulary delete (real removeSavedLexiconItem call site) cascades this item's Collection memberships",
    listMembershipsForItem(teacherId).length === 0,
  );
  check(
    "canonical vocabulary delete removed the item itself too (sanity on the pre-existing behavior this extends)",
    !listSavedVocabularyItems().some((i) => i.id === teacherId),
  );
  check(
    "the deleted item's OTHER Collection's membership rows for OTHER items are untouched",
    listMembershipsForCollection(collectionD.collection.id).length === 0, // teacherId was its only member
  );

  // Delete -> re-save the SAME source reference: new identity, zero
  // memberships. Never reattaches by term/source — this item's re-saved
  // term is identical ("critically endangered"), only the id differs.
  const teacherIdReSaved = resolveOrCreateSavedVocabularyItemId({
    entryId: "lex-critically-endangered",
    lessonId: "kakapo-demo",
    now: new Date("2026-01-02T00:00:00.000Z"),
  });
  check(
    "delete -> re-save mints a genuinely new savedVocabularyItemId",
    teacherIdReSaved !== teacherId,
  );
  check(
    "the re-saved item has zero memberships — no term/source-based recovery of the old ones",
    listMembershipsForItem(teacherIdReSaved).length === 0,
  );
  check(
    "the OLD (deleted) identity still resolves to zero memberships, not reattached either",
    listMembershipsForItem(teacherId).length === 0,
  );

  // -----------------------------------------------------------------
  // Group E — reload persistence, dangling rows
  // -----------------------------------------------------------------
  console.log("\nGroup E — reload persistence, dangling/corrupted rows");

  addItemToCollection(collectionD.collection.id, teacherIdReSaved);
  const collectionsReadA = listVocabularyCollections();
  const membershipsReadA = listVocabularyCollectionMemberships();
  const collectionsReadB = listVocabularyCollections();
  const membershipsReadB = listVocabularyCollectionMemberships();
  check(
    "an independent re-read cycle (simulating reload) returns the same persisted Collections/memberships",
    JSON.stringify(collectionsReadA) === JSON.stringify(collectionsReadB) &&
      JSON.stringify(membershipsReadA) === JSON.stringify(membershipsReadB) &&
      membershipsReadB.some(
        (m) =>
          m.collectionId === collectionD.collection.id &&
          m.savedVocabularyItemId === teacherIdReSaved,
      ),
  );

  // Manually inject malformed rows, bypassing the API entirely — the only
  // way these states are reachable, per the locked V1 policy (read-time
  // defensive tolerance only, no write-back GC).
  const rawCollections = JSON.parse(
    window.localStorage.getItem(COLLECTIONS_KEY) || "[]",
  );
  const rawMemberships = JSON.parse(
    window.localStorage.getItem(MEMBERSHIPS_KEY) || "[]",
  );

  window.localStorage.setItem(
    MEMBERSHIPS_KEY,
    JSON.stringify([
      ...rawMemberships,
      {
        id: "membership-dangling-item",
        collectionId: collectionD.collection.id,
        savedVocabularyItemId: "savedvocab-does-not-exist-anywhere",
        addedAt: "2026-01-01T00:00:00.000Z",
      },
      {
        id: "membership-dangling-collection",
        collectionId: "collection-does-not-exist-anywhere",
        savedVocabularyItemId: teacherIdReSaved,
        addedAt: "2026-01-01T00:00:00.000Z",
      },
    ]),
  );

  let dangledWithoutCrash = true;
  let danglingItemRow: unknown;
  let danglingCollectionRow: unknown;
  try {
    danglingItemRow = listMembershipsForCollection(collectionD.collection.id).find(
      (m) => m.savedVocabularyItemId === "savedvocab-does-not-exist-anywhere",
    );
    danglingCollectionRow = listMembershipsForItem(teacherIdReSaved).find(
      (m) => m.collectionId === "collection-does-not-exist-anywhere",
    );
    listVocabularyCollectionMemberships();
    listVocabularyCollections();
  } catch {
    dangledWithoutCrash = false;
  }

  check(
    "a membership row with a dangling savedVocabularyItemId does not crash any storage read",
    dangledWithoutCrash && danglingItemRow !== undefined,
  );
  check(
    "a membership row with a dangling collectionId does not crash any storage read",
    dangledWithoutCrash && danglingCollectionRow !== undefined,
  );

  let deleteUnknownCrashed = false;
  try {
    deleteVocabularyCollection("collection-does-not-exist-anywhere");
    addItemToCollection("collection-does-not-exist-anywhere", "some-item-id");
    removeItemFromCollection("collection-does-not-exist-anywhere", "some-item-id");
  } catch {
    deleteUnknownCrashed = true;
  }
  check(
    "delete/add/remove against entirely unknown ids never throw (safe no-ops)",
    !deleteUnknownCrashed,
  );

  check(
    "sanity: rawCollections captured before dangling-row injection is unaffected by it",
    Array.isArray(rawCollections) && rawCollections.length === listVocabularyCollections().length,
  );

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail === 0 ? 0 : 1);
}

main();
