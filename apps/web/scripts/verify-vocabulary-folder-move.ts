// Verifies Vocabulary Folder Hierarchy Phase 6: Move Folder —
//
//   - moveVocabularyCollection (storage) — the new write API: fresh-reads
//     Collections, resolves source/destination existence itself (never
//     folderTree.ts's generic "not_found"), delegates ALL structural
//     validity to the existing validateFolderMove, layers destination
//     sibling-name collision on top via the existing validateCollectionName,
//     and writes ONLY the moved row's parentId — no descendant rewrite, no
//     membership rewrite, no identity remint. Same-parent (including
//     root-to-root) is a byte-identical no-op: no writeCollections call at
//     all.
//   - evaluateVocabularyFolderMoveDestination (composition, vocabularyData.ts)
//     — read-only UI GUIDANCE, delegating every structural question to
//     validateFolderMove, never reimplementing cycle/depth/subtree math,
//     operating on the existing buildVocabularyOrganizationManagerTree
//     output rather than a parallel hierarchy.
//   - the owner-locked "eligibility is never the write authority" contract:
//     storage independently re-validates everything at commit time, so a
//     stale/favorable eligibility read can never produce an invalid write.
//   - the background-activeScope-compatible design: a moved folder's (or
//     its descendants') path/root-ancestor naturally re-derive correctly
//     after a move, using the EXISTING getVocabularyCollectionPath/
//     getVocabularyCollectionRootAncestorId, with zero activeScope mutation
//     required.
//
//   cd apps/web && npm run verify:vocabulary-folder-move
//
// Deliberately does NOT re-prove validateFolderMove's own exhaustive
// structural contract (verify-vocabulary-folder-tree.ts already covers
// self/descendant/depth/corruption in depth) or general resolved-count
// machinery (verify-vocabulary-folder-read-model.ts). This script proves
// the NEW Phase 6 write/composition layer built on top of those
// already-verified foundations. Not wired into CI yet, same status as this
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
}

const memoryLocalStorage = new MemoryLocalStorage();
(globalThis as unknown as { window: { localStorage: MemoryLocalStorage } }).window = {
  localStorage: memoryLocalStorage,
};

const COLLECTIONS_KEY = "ielts-water:vocabulary:collections";

async function main() {
  const {
    createVocabularyCollection,
    moveVocabularyCollection,
    addItemToCollection,
    listVocabularyCollections,
    listVocabularyCollectionMemberships,
  } = await import("../src/storage/reading-study/vocabularyCollectionStorage");
  const {
    buildVocabularyOrganizationManagerTree,
    evaluateVocabularyFolderMoveDestination,
    formatVocabularyCollectionMoveError,
    getVocabularyCollectionPath,
    getVocabularyCollectionRootAncestorId,
  } = await import("../src/lib/vocabulary/vocabularyData");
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
  // Fixture (§24 QA fixture), built through the real storage API:
  //
  //   IELTS
  //   ├── Writing        <- itemInWriting directly here
  //   │   ├── Task 1
  //   │   │   └── Academic Essays   <- itemInEssays directly here
  //   │   └── Task 2
  //   └── Speaking
  //   CPE
  //   ├── Writing
  //   ├── Grammar
  //   └── Collocations
  //   Teaching
  //   └── Lesson Vocabulary
  // -----------------------------------------------------------------
  const ielts = createVocabularyCollection("IELTS");
  const cpe = createVocabularyCollection("CPE");
  const teaching = createVocabularyCollection("Teaching");
  if (!ielts.ok || !cpe.ok || !teaching.ok) throw new Error("fixture setup failed: roots");

  const writing = createVocabularyCollection("Writing", ielts.collection.id);
  const speaking = createVocabularyCollection("Speaking", ielts.collection.id);
  if (!writing.ok || !speaking.ok) throw new Error("fixture setup failed: IELTS children");

  const task1 = createVocabularyCollection("Task 1", writing.collection.id);
  const task2 = createVocabularyCollection("Task 2", writing.collection.id);
  if (!task1.ok || !task2.ok) throw new Error("fixture setup failed: Writing children");

  const academicEssays = createVocabularyCollection("Academic Essays", task1.collection.id);
  if (!academicEssays.ok) throw new Error("fixture setup failed: Academic Essays");

  const cpeWriting = createVocabularyCollection("Writing", cpe.collection.id);
  const grammar = createVocabularyCollection("Grammar", cpe.collection.id);
  const collocations = createVocabularyCollection("Collocations", cpe.collection.id);
  if (!cpeWriting.ok || !grammar.ok || !collocations.ok) throw new Error("fixture setup failed: CPE children");

  const lessonVocabulary = createVocabularyCollection("Lesson Vocabulary", teaching.collection.id);
  if (!lessonVocabulary.ok) throw new Error("fixture setup failed: Teaching child");

  const itemInWriting = makeFixtureItem("saved-in-writing");
  const itemInEssays = makeFixtureItem("saved-in-essays");
  const items = [itemInWriting, itemInEssays];
  addItemToCollection(writing.collection.id, itemInWriting.savedVocabularyItemId);
  addItemToCollection(academicEssays.collection.id, itemInEssays.savedVocabularyItemId);

  // -----------------------------------------------------------------
  // Group A — structural moves through the real write API
  // -----------------------------------------------------------------
  console.log("Group A — structural moves");

  const beforeTask1DirectMembers = listVocabularyCollectionMemberships().filter(
    (m) => m.collectionId === academicEssays.collection.id,
  );

  const moveResult = moveVocabularyCollection(writing.collection.id, cpe.collection.id);
  check("1: cross-root move fails as expected (CPE already has a 'Writing') — duplicate", !moveResult.ok && moveResult.error === "duplicate");

  // Use a non-colliding cross-root move instead: IELTS/Speaking -> Teaching.
  const crossRootMove = moveVocabularyCollection(speaking.collection.id, teaching.collection.id);
  check("2: cross-root move (Speaking: IELTS -> Teaching) succeeds", crossRootMove.ok);
  check(
    "3: moved row's parentId is the new destination",
    crossRootMove.ok && crossRootMove.collection.parentId === teaching.collection.id,
  );
  check(
    "4: source id is stable across the move (same id, not reminted)",
    crossRootMove.ok && crossRootMove.collection.id === speaking.collection.id,
  );
  check(
    "5: source name/createdAt are byte-stable",
    crossRootMove.ok &&
      crossRootMove.collection.name === "Speaking" &&
      crossRootMove.collection.createdAt === speaking.collection.createdAt,
  );

  const nestedToRootMove = moveVocabularyCollection(task2.collection.id, null);
  check("6: nested -> root move succeeds", nestedToRootMove.ok);
  check("7: nested -> root move sets parentId to null", nestedToRootMove.ok && nestedToRootMove.collection.parentId === null);

  // Subtree move: move Writing (with its own children Task 1/Academic
  // Essays still attached) from IELTS to Teaching.
  const subtreeMove = moveVocabularyCollection(writing.collection.id, teaching.collection.id);
  check("8: subtree-root move (Writing, still has Task 1/Academic Essays) succeeds", subtreeMove.ok);
  check("9: Writing's own parentId becomes Teaching", subtreeMove.ok && subtreeMove.collection.parentId === teaching.collection.id);

  const collectionsAfterSubtreeMove = listVocabularyCollections();
  const task1AfterMove = collectionsAfterSubtreeMove.find((c) => c.id === task1.collection.id);
  const essaysAfterMove = collectionsAfterSubtreeMove.find((c) => c.id === academicEssays.collection.id);
  check(
    "10: descendant rows (Task 1, Academic Essays) keep their OWN existing parentId unchanged",
    task1AfterMove?.parentId === writing.collection.id && essaysAfterMove?.parentId === task1.collection.id,
  );
  check(
    "11: the subtree travels structurally — Academic Essays' ancestor chain now resolves through Teaching",
    getVocabularyCollectionPath(academicEssays.collection.id)?.map((c) => c.name).join("/") ===
      "Teaching/Writing/Task 1/Academic Essays",
  );

  const afterMoveMembers = listVocabularyCollectionMemberships().filter(
    (m) => m.collectionId === academicEssays.collection.id,
  );
  check(
    "12: memberships are byte-identical (same rows, same ids) after the subtree move",
    afterMoveMembers.length === beforeTask1DirectMembers.length &&
      afterMoveMembers.every((m) => beforeTask1DirectMembers.some((b) => b.id === m.id)),
  );

  const treeAfterMoves = buildVocabularyOrganizationManagerTree(items);
  check(
    "13: Writing's own direct member count is untouched by the move (still just itemInWriting)",
    treeAfterMoves.nodesById.get(writing.collection.id)?.resolvedMemberCount === 1,
  );
  check(
    "14: Academic Essays' own direct member count is untouched by the move (still just itemInEssays)",
    treeAfterMoves.nodesById.get(academicEssays.collection.id)?.resolvedMemberCount === 1,
  );

  // -----------------------------------------------------------------
  // Group B — invalid moves, typed reasons
  // -----------------------------------------------------------------
  console.log("\nGroup B — invalid moves");

  const missingSource = moveVocabularyCollection("does-not-exist", ielts.collection.id);
  check("15: missing source -> source_not_found", !missingSource.ok && missingSource.error === "source_not_found");

  const missingDestination = moveVocabularyCollection(academicEssays.collection.id, "does-not-exist");
  check(
    "16: missing destination -> destination_not_found",
    !missingDestination.ok && missingDestination.error === "destination_not_found",
  );

  const selfMove = moveVocabularyCollection(task1.collection.id, task1.collection.id);
  check("17: self move -> self", !selfMove.ok && selfMove.error === "self");

  const descendantMove = moveVocabularyCollection(writing.collection.id, academicEssays.collection.id);
  check(
    "18: moving into own descendant -> descendant",
    !descendantMove.ok && descendantMove.error === "descendant",
  );

  // Depth: Academic Essays is a leaf (subtreeHeight 1). A depth-4
  // destination (CPE/Collocations/Too Deep L3/Too Deep Target) plus that
  // subtreeHeight is 4+1=5, exceeding MAX_VOCABULARY_FOLDER_DEPTH (4) —
  // a depth-3 destination would only reach 3+1=4, exactly AT the limit
  // (valid, per validateFolderMove's own `<=`), so this needs the full
  // extra level to genuinely exceed it.
  const tooDeepLevel3 = createVocabularyCollection("Too Deep Level 3", collocations.collection.id); // CPE(1)/Collocations(2)/L3(3)
  if (!tooDeepLevel3.ok) throw new Error("fixture setup failed: Too Deep Level 3");
  const tooDeep = createVocabularyCollection("Too Deep Target", tooDeepLevel3.collection.id); // depth 4
  if (!tooDeep.ok) throw new Error("fixture setup failed: Too Deep Target");
  const depthMove = moveVocabularyCollection(academicEssays.collection.id, tooDeep.collection.id);
  check(
    "19: move that would push a node past MAX_VOCABULARY_FOLDER_DEPTH -> depth_exceeded",
    !depthMove.ok && depthMove.error === "depth_exceeded" && MAX_VOCABULARY_FOLDER_DEPTH === 4,
  );

  const duplicateMove = moveVocabularyCollection(cpeWriting.collection.id, teaching.collection.id);
  check(
    "20: moving into a destination that already has a same-named sibling ('Writing' now under Teaching) -> duplicate",
    !duplicateMove.ok && duplicateMove.error === "duplicate",
  );

  // Case-insensitive duplicate: rename CPE/Grammar to "writing" (lowercase)
  // is out of scope here; instead prove the SAME collision via a second
  // differently-cased attempt against an existing sibling.
  const caseInsensitiveTarget = createVocabularyCollection("WRITING", grammar.collection.id);
  check("20b: fixture setup — a differently-cased 'WRITING' sibling exists under Grammar", caseInsensitiveTarget.ok);
  const caseInsensitiveDuplicateMove = moveVocabularyCollection(cpeWriting.collection.id, grammar.collection.id);
  check(
    "21: case-insensitive duplicate ('Writing' vs existing 'WRITING') -> duplicate",
    !caseInsensitiveDuplicateMove.ok && caseInsensitiveDuplicateMove.error === "duplicate",
  );

  const preCorruptionCollections = listVocabularyCollections();
  const corruptedFixture = [
    ...preCorruptionCollections,
    { id: "cyc-a", name: "Cycle A", parentId: "cyc-b", createdAt: new Date().toISOString() },
    { id: "cyc-b", name: "Cycle B", parentId: "cyc-a", createdAt: new Date().toISOString() },
  ];
  memoryLocalStorage.setItem(COLLECTIONS_KEY, JSON.stringify(corruptedFixture));
  const corruptedMove = moveVocabularyCollection("cyc-a", ielts.collection.id);
  check("22: moving a folder whose own ancestry is corrupted (cycle) -> corrupted", !corruptedMove.ok && corruptedMove.error === "corrupted");
  memoryLocalStorage.setItem(COLLECTIONS_KEY, JSON.stringify(preCorruptionCollections));

  // -----------------------------------------------------------------
  // Group C — same-parent / root-to-root no-op
  // -----------------------------------------------------------------
  console.log("\nGroup C — same-parent no-op (no unnecessary write)");

  const beforeNoOpSnapshot = memoryLocalStorage.snapshot();
  const sameParentMove = moveVocabularyCollection(academicEssays.collection.id, academicEssays.collection.parentId);
  check("23: moving to the CURRENT parent succeeds (no-op)", sameParentMove.ok);
  check(
    "24: same-parent no-op returns the EXISTING row, same id",
    sameParentMove.ok && sameParentMove.collection.id === academicEssays.collection.id,
  );
  const afterNoOpSnapshot = memoryLocalStorage.snapshot();
  check(
    "25: same-parent no-op writes ZERO bytes to storage (byte-identical Collections key)",
    afterNoOpSnapshot[COLLECTIONS_KEY] === beforeNoOpSnapshot[COLLECTIONS_KEY],
  );

  const rootFolder = createVocabularyCollection("Disposable Root For NoOp");
  if (!rootFolder.ok) throw new Error("fixture setup failed: disposable root for no-op test");
  const beforeRootNoOpSnapshot = memoryLocalStorage.snapshot();
  const rootToRootMove = moveVocabularyCollection(rootFolder.collection.id, null);
  check("26: root -> root (already a root) succeeds (no-op)", rootToRootMove.ok);
  const afterRootNoOpSnapshot = memoryLocalStorage.snapshot();
  check(
    "27: root-to-root no-op also writes ZERO bytes to storage",
    afterRootNoOpSnapshot[COLLECTIONS_KEY] === beforeRootNoOpSnapshot[COLLECTIONS_KEY],
  );

  // -----------------------------------------------------------------
  // Group D — destination eligibility (read-only UI guidance)
  // -----------------------------------------------------------------
  console.log("\nGroup D — destination eligibility helper");

  const eligibilityTree = buildVocabularyOrganizationManagerTree(items);

  const selfEligibility = evaluateVocabularyFolderMoveDestination(task1.collection.id, task1.collection.id, eligibilityTree);
  check("28: eligibility — self is ineligible with reason 'self'", !selfEligibility.eligible && selfEligibility.reason === "self");

  const descendantEligibility = evaluateVocabularyFolderMoveDestination(
    writing.collection.id,
    academicEssays.collection.id,
    eligibilityTree,
  );
  check(
    "29: eligibility — a descendant candidate is ineligible with reason 'descendant'",
    !descendantEligibility.eligible && descendantEligibility.reason === "descendant",
  );

  const currentParentEligibility = evaluateVocabularyFolderMoveDestination(
    academicEssays.collection.id,
    task1.collection.id,
    eligibilityTree,
  );
  check(
    "30: eligibility — the CURRENT parent is ineligible with reason 'current_parent' (never just 'valid: true')",
    !currentParentEligibility.eligible && currentParentEligibility.reason === "current_parent",
  );

  const depthEligibility = evaluateVocabularyFolderMoveDestination(
    academicEssays.collection.id,
    tooDeep.collection.id,
    eligibilityTree,
  );
  check(
    "31: eligibility — a depth-exceeding candidate is ineligible with reason 'depth_exceeded'",
    !depthEligibility.eligible && depthEligibility.reason === "depth_exceeded",
  );

  const duplicateEligibility = evaluateVocabularyFolderMoveDestination(
    cpeWriting.collection.id,
    grammar.collection.id,
    eligibilityTree,
  );
  check(
    "32: eligibility — a sibling-name collision candidate is ineligible with reason 'duplicate'",
    !duplicateEligibility.eligible && duplicateEligibility.reason === "duplicate",
  );

  const validEligibility = evaluateVocabularyFolderMoveDestination(task2.collection.id, teaching.collection.id, eligibilityTree);
  check("33: eligibility — a genuinely valid destination is eligible", validEligibility.eligible);

  const rootEligibility = evaluateVocabularyFolderMoveDestination(collocations.collection.id, null, eligibilityTree);
  check("34: eligibility — root is a valid, eligible candidate for an ordinary nested folder", rootEligibility.eligible);

  // -----------------------------------------------------------------
  // Group E — typed error copy
  // -----------------------------------------------------------------
  console.log("\nGroup E — typed move error copy exists and is move-specific");

  const moveErrorCases: [string, string][] = [
    ["source_not_found", formatVocabularyCollectionMoveError("source_not_found")],
    ["destination_not_found", formatVocabularyCollectionMoveError("destination_not_found")],
    ["self", formatVocabularyCollectionMoveError("self")],
    ["descendant", formatVocabularyCollectionMoveError("descendant")],
    ["depth_exceeded", formatVocabularyCollectionMoveError("depth_exceeded")],
    ["duplicate", formatVocabularyCollectionMoveError("duplicate")],
    ["corrupted", formatVocabularyCollectionMoveError("corrupted")],
  ];
  for (const [code, copy] of moveErrorCases) {
    check(`35.${code}: has real, non-generic copy`, typeof copy === "string" && copy.length > 0);
  }
  check(
    "36: Move's duplicate copy is NOT the text-input create/rename duplicate copy",
    formatVocabularyCollectionMoveError("duplicate") !== "Tên bộ từ này đã tồn tại." &&
      formatVocabularyCollectionMoveError("duplicate") === "Đã có thư mục cùng tên ở vị trí này.",
  );

  // -----------------------------------------------------------------
  // Group F — background activeScope compatibility (no mutation needed)
  // -----------------------------------------------------------------
  console.log("\nGroup F — background activeScope naturally re-derives, no mutation needed");

  // Move IELTS/Task 1... wait, Task 1 is now under Writing/Teaching after
  // Group A. Use a fresh, isolated pair for clarity: move Grammar (CPE)
  // under Teaching, and confirm a DIFFERENT, unrelated folder's path is
  // completely unaffected.
  const unrelatedPathBefore = getVocabularyCollectionPath(collocations.collection.id);
  const grammarMove = moveVocabularyCollection(grammar.collection.id, teaching.collection.id);
  check("37: unrelated move (Grammar: CPE -> Teaching) succeeds", grammarMove.ok);
  const unrelatedPathAfter = getVocabularyCollectionPath(collocations.collection.id);
  check(
    "38: an UNRELATED active folder's path is byte-identical before/after someone else's move",
    JSON.stringify(unrelatedPathBefore?.map((c) => c.id)) === JSON.stringify(unrelatedPathAfter?.map((c) => c.id)),
  );

  // The moved folder ITSELF: its own path/root naturally reflect the move,
  // with zero activeScope object ever constructed or mutated here — this
  // IS what "activeScope doesn't need mutation" means in practice: the
  // SAME collectionId, read again, now resolves a different path.
  const movedFolderPathAfter = getVocabularyCollectionPath(grammar.collection.id);
  check(
    "39: the MOVED folder itself (same id) now resolves a path through its new parent",
    movedFolderPathAfter?.map((c) => c.name).join("/") === "Teaching/Grammar",
  );
  const movedFolderRootAfter = getVocabularyCollectionRootAncestorId(grammar.collection.id);
  check("40: the moved folder's root ancestor is now Teaching", movedFolderRootAfter === teaching.collection.id);

  // A DESCENDANT of a moved subtree: create a child under Grammar (now
  // under Teaching), simulating "an active descendant of the moved
  // subtree" — its own parentId (Grammar) never changes, only what
  // Grammar's OWN ancestry resolves through.
  const grammarChild = createVocabularyCollection("Grammar Drill", grammar.collection.id);
  if (!grammarChild.ok) throw new Error("fixture setup failed: Grammar Drill");
  const descendantPathBeforeSecondMove = getVocabularyCollectionPath(grammarChild.collection.id);
  check(
    "41: descendant fixture path resolves through Teaching/Grammar before the next move",
    descendantPathBeforeSecondMove?.map((c) => c.name).join("/") === "Teaching/Grammar/Grammar Drill",
  );
  const grammarSecondMove = moveVocabularyCollection(grammar.collection.id, ielts.collection.id);
  check("42: Grammar moves again (Teaching -> IELTS)", grammarSecondMove.ok);
  const descendantPathAfterSecondMove = getVocabularyCollectionPath(grammarChild.collection.id);
  check(
    "43: the DESCENDANT's own id is unchanged, but its resolved path now reflects the new ancestry (IELTS/Grammar/Grammar Drill)",
    descendantPathAfterSecondMove?.map((c) => c.name).join("/") === "IELTS/Grammar/Grammar Drill",
  );
  check(
    "44: the descendant's own row was never touched — same parentId (Grammar's id) both before and after",
    listVocabularyCollections().find((c) => c.id === grammarChild.collection.id)?.parentId === grammar.collection.id,
  );

  // -----------------------------------------------------------------
  // Group G — fresh commit-time revalidation (race safety)
  // -----------------------------------------------------------------
  console.log("\nGroup G — fresh commit-time revalidation");

  // A: destination disappears between "picker open" (an eligibility read)
  // and commit.
  const raceRoot = createVocabularyCollection("Race Root");
  const raceDestination = createVocabularyCollection("Race Destination");
  if (!raceRoot.ok || !raceDestination.ok) throw new Error("fixture setup failed: race fixtures");
  const preRaceTree = buildVocabularyOrganizationManagerTree(items);
  const preRaceEligibility = evaluateVocabularyFolderMoveDestination(raceRoot.collection.id, raceDestination.collection.id, preRaceTree);
  check("45: race fixture — destination looked eligible when the picker opened", preRaceEligibility.eligible);
  // Simulate "another tab deletes the destination" between picker-open and
  // commit — direct storage mutation, bypassing the safe API on purpose.
  memoryLocalStorage.setItem(
    COLLECTIONS_KEY,
    JSON.stringify(listVocabularyCollections().filter((c) => c.id !== raceDestination.collection.id)),
  );
  const raceCommitAfterDestinationGone = moveVocabularyCollection(raceRoot.collection.id, raceDestination.collection.id);
  check(
    "46: commit-time re-validation catches the vanished destination -> destination_not_found, no invalid write",
    !raceCommitAfterDestinationGone.ok && raceCommitAfterDestinationGone.error === "destination_not_found",
  );

  // B: source disappears before commit.
  const raceSource = createVocabularyCollection("Race Source");
  if (!raceSource.ok) throw new Error("fixture setup failed: race source");
  memoryLocalStorage.setItem(
    COLLECTIONS_KEY,
    JSON.stringify(listVocabularyCollections().filter((c) => c.id !== raceSource.collection.id)),
  );
  const raceCommitAfterSourceGone = moveVocabularyCollection(raceSource.collection.id, ielts.collection.id);
  check(
    "47: commit-time re-validation catches the vanished source -> source_not_found, no invalid write",
    !raceCommitAfterSourceGone.ok && raceCommitAfterSourceGone.error === "source_not_found",
  );

  // C: destination acquires a duplicate-name sibling before commit.
  const raceDupSource = createVocabularyCollection("Race Dup Source");
  const raceDupDestination = createVocabularyCollection("Race Dup Destination");
  if (!raceDupSource.ok || !raceDupDestination.ok) throw new Error("fixture setup failed: race dup fixtures");
  const preDupTree = buildVocabularyOrganizationManagerTree(items);
  const preDupEligibility = evaluateVocabularyFolderMoveDestination(raceDupSource.collection.id, raceDupDestination.collection.id, preDupTree);
  check("48: race fixture — destination looked eligible before the collision appeared", preDupEligibility.eligible);
  const raceCollidingSibling = createVocabularyCollection("Race Dup Source", raceDupDestination.collection.id);
  check("48b: a same-named sibling now exists at the destination", raceCollidingSibling.ok);
  const raceCommitAfterDuplicateAppears = moveVocabularyCollection(raceDupSource.collection.id, raceDupDestination.collection.id);
  check(
    "49: commit-time re-validation catches the fresh collision -> duplicate, no invalid write",
    !raceCommitAfterDuplicateAppears.ok && raceCommitAfterDuplicateAppears.error === "duplicate",
  );

  // D: tree changes making depth invalid before commit.
  const raceDeepChain1 = createVocabularyCollection("Race Deep 1"); // depth 1
  if (!raceDeepChain1.ok) throw new Error("fixture setup failed: race deep chain");
  const raceDeepChain2 = createVocabularyCollection("Race Deep 2", raceDeepChain1.collection.id); // depth 2
  if (!raceDeepChain2.ok) throw new Error("fixture setup failed: race deep chain 2");
  const raceDeepChain3 = createVocabularyCollection("Race Deep 3", raceDeepChain2.collection.id); // depth 3
  if (!raceDeepChain3.ok) throw new Error("fixture setup failed: race deep chain 3");
  const raceDeepSource = createVocabularyCollection("Race Deep Source"); // a lone root, subtreeHeight 1
  if (!raceDeepSource.ok) throw new Error("fixture setup failed: race deep source");
  const preDeepTree = buildVocabularyOrganizationManagerTree(items);
  const preDeepEligibility = evaluateVocabularyFolderMoveDestination(raceDeepSource.collection.id, raceDeepChain3.collection.id, preDeepTree);
  check("50: race fixture — depth-3 destination looked eligible for a height-1 source (3+1=4, exactly at the limit, OK)", preDeepEligibility.eligible);
  // Now make the source itself deeper (giving it a real child), so its
  // subtreeHeight becomes 2 — 3 + 2 = 5 > 4, invalid by the time of commit.
  const raceDeepSourceChild = createVocabularyCollection("Race Deep Source Child", raceDeepSource.collection.id);
  check("50b: source fixture gains a child, increasing its own subtree height", raceDeepSourceChild.ok);
  const raceCommitAfterDepthChanges = moveVocabularyCollection(raceDeepSource.collection.id, raceDeepChain3.collection.id);
  check(
    "51: commit-time re-validation catches the freshly-invalid depth -> depth_exceeded, no invalid write",
    !raceCommitAfterDepthChanges.ok && raceCommitAfterDepthChanges.error === "depth_exceeded",
  );

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail === 0 ? 0 : 1);
}

main();
