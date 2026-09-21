// Verifies Vocabulary Folder Hierarchy Phase 1A: the pure, storage-free
// bounded single-parent tree domain (lib/vocabulary/folderTree.ts) — depth,
// subtree height, ancestor/descendant walks, move validation (self/
// descendant/depth-exceeded/corrupted), create-child validation, and
// termination safety against missing parents, self-parent corruption,
// cycles, unknown ids, and duplicate ids.
//
//   cd apps/web && npm run verify:vocabulary-folder-tree
//
// Pure-function module — no localStorage shim needed, unlike this repo's
// other vocabulary verifiers. Not wired into CI yet, same status as this
// repo's other verify:* scripts.
//
// Phase 1A does not touch persisted VocabularyCollection at all — this
// script exercises only the standalone folderTree module against plain
// {id, parentId} fixtures, never real storage.

import {
  MAX_VOCABULARY_FOLDER_DEPTH,
  getFolderDepth,
  getSubtreeHeight,
  isDescendantOf,
  validateFolderMove,
  validateCreateChildFolder,
  type FolderTreeNode,
} from "../src/lib/vocabulary/folderTree";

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
// Shared fixture, matching the task's own worked example:
//   A(1) -> B(2) -> C(3) -> D(4)
//   E(1) -> F(2)
// ---------------------------------------------------------------------
const mainTree: FolderTreeNode[] = [
  { id: "A", parentId: null },
  { id: "B", parentId: "A" },
  { id: "C", parentId: "B" },
  { id: "D", parentId: "C" },
  { id: "E", parentId: null },
  { id: "F", parentId: "E" },
];

function main() {
  // -----------------------------------------------------------------
  // Group A — DEPTH
  // -----------------------------------------------------------------
  console.log("Group A — depth");

  check("1: root (A) -> depth 1", getFolderDepth("A", mainTree) === 1);
  check("2: child (B) -> depth 2", getFolderDepth("B", mainTree) === 2);
  check("3: grandchild (C) -> depth 3", getFolderDepth("C", mainTree) === 3);
  check(
    "4: great-grandchild (D) -> depth 4",
    getFolderDepth("D", mainTree) === 4,
  );

  // -----------------------------------------------------------------
  // Group B — SUBTREE HEIGHT
  // -----------------------------------------------------------------
  console.log("\nGroup B — subtree height");

  check("5: leaf (D) -> height 1", getSubtreeHeight("D", mainTree) === 1);
  check(
    "6: parent + child (C, holding only D) -> height 2",
    getSubtreeHeight("C", mainTree) === 2,
  );
  check(
    "7: 4-level chain root (A) -> height 4",
    getSubtreeHeight("A", mainTree) === 4,
  );

  const branchedTree: FolderTreeNode[] = [
    { id: "R", parentId: null },
    { id: "X", parentId: "R" }, // leaf, height 1
    { id: "Y", parentId: "R" },
    { id: "Z", parentId: "Y" }, // leaf, height 1 -> Y height 2
  ];
  check(
    "8: branched tree returns the deepest branch's height (R -> max(X=1, Y=2)+1 = 3)",
    getSubtreeHeight("R", branchedTree) === 3,
  );

  // -----------------------------------------------------------------
  // Group C — VALID MOVES
  // -----------------------------------------------------------------
  console.log("\nGroup C — valid moves");

  // 9: Move E under A -> valid; E becomes depth 2, F becomes depth 3.
  {
    const result = validateFolderMove("E", "A", mainTree);
    check("9: move E under A is valid", result.valid === true);
    const asIfMoved = mainTree.map((f) =>
      f.id === "E" ? { ...f, parentId: "A" } : f,
    );
    check("9: E becomes depth 2 after the move", getFolderDepth("E", asIfMoved) === 2);
    check("9: F becomes depth 3 after the move", getFolderDepth("F", asIfMoved) === 3);
  }

  // 10: Move C (including D) under A -> valid; C depth 2, D depth 3.
  {
    const result = validateFolderMove("C", "A", mainTree);
    check("10: move C (with D) under A is valid", result.valid === true);
    const asIfMoved = mainTree.map((f) =>
      f.id === "C" ? { ...f, parentId: "A" } : f,
    );
    check("10: C becomes depth 2 after the move", getFolderDepth("C", asIfMoved) === 2);
    check("10: D becomes depth 3 after the move", getFolderDepth("D", asIfMoved) === 3);
  }

  // 11: Move C (including D) under F -> target depth 2, subtreeHeight 2, 2+2=4 -> valid.
  {
    const result = validateFolderMove("C", "F", mainTree);
    check(
      "11: move C (with D) under F is valid (depth(F)=2 + subtreeHeight(C)=2 = 4)",
      result.valid === true,
    );
  }

  // 12: Move D under E -> valid.
  check("12: move D under E is valid", validateFolderMove("D", "E", mainTree).valid === true);

  // 13: Move a subtree to root when its height <= 4 -> valid (C, height 2).
  check(
    "13: move C to root is valid (subtreeHeight(C)=2 <= 4)",
    validateFolderMove("C", null, mainTree).valid === true,
  );

  // -----------------------------------------------------------------
  // Group D — INVALID MOVES
  // -----------------------------------------------------------------
  console.log("\nGroup D — invalid moves");

  // 14: Move B under B -> invalid: self.
  {
    const result = validateFolderMove("B", "B", mainTree);
    check(
      "14: move B under B is invalid: self",
      result.valid === false && result.reason === "self",
    );
  }

  // 15: Move A under C -> invalid: descendant (A is an ancestor of C).
  {
    const result = validateFolderMove("A", "C", mainTree);
    check(
      "15: move A under C is invalid: descendant",
      result.valid === false && result.reason === "descendant",
    );
  }
  check(
    "15b: isDescendantOf(C, A) is true directly",
    isDescendantOf("C", "A", mainTree) === true,
  );
  check(
    "15c: isDescendantOf(A, C) is false (not the same relationship reversed)",
    isDescendantOf("A", "C", mainTree) === false,
  );

  // 16: Move B (including C, D) under F -> target depth 2 + subtreeHeight(B)=3 = 5 -> invalid.
  {
    const result = validateFolderMove("B", "F", mainTree);
    check(
      "16: move B (with C,D) under F is invalid: depth_exceeded (2 + 3 = 5)",
      result.valid === false && result.reason === "depth_exceeded",
    );
  }

  // 17: Move any folder under D (depth 4) -> invalid: resulting depth 5.
  {
    const result = validateFolderMove("F", "D", mainTree);
    check(
      "17: move F under D (depth 4) is invalid: depth_exceeded (would be depth 5)",
      result.valid === false && result.reason === "depth_exceeded",
    );
  }

  // 18: Move a depth-2 subtree of height 3 under a depth-2 target -> invalid.
  //     Fresh, independent fixture (not a relabeling of #16) so this exercises
  //     the general formula again, not one hardcoded fixture:
  //     P(1) -> Q(2) -> R(3) -> S(4)   [subtreeHeight(Q) = 3]
  //     T(1) -> U(2)                    [depth(U) = 2]
  {
    const secondTree: FolderTreeNode[] = [
      { id: "P", parentId: null },
      { id: "Q", parentId: "P" },
      { id: "R", parentId: "Q" },
      { id: "S", parentId: "R" },
      { id: "T", parentId: null },
      { id: "U", parentId: "T" },
    ];
    check(
      "18: fixture sanity — depth(Q)=2, subtreeHeight(Q)=3, depth(U)=2",
      getFolderDepth("Q", secondTree) === 2 &&
        getSubtreeHeight("Q", secondTree) === 3 &&
        getFolderDepth("U", secondTree) === 2,
    );
    const result = validateFolderMove("Q", "U", secondTree);
    check(
      "18: move Q (depth 2, height 3) under U (depth 2) is invalid: depth_exceeded",
      result.valid === false && result.reason === "depth_exceeded",
    );
  }

  // -----------------------------------------------------------------
  // Group E — CREATE CHILD
  // -----------------------------------------------------------------
  console.log("\nGroup E — create-child validation");

  check(
    "19: create child under depth 1 (A) -> allowed",
    validateCreateChildFolder("A", mainTree).valid === true,
  );
  check(
    "20: create child under depth 2 (B) -> allowed",
    validateCreateChildFolder("B", mainTree).valid === true,
  );
  check(
    "21: create child under depth 3 (C) -> allowed",
    validateCreateChildFolder("C", mainTree).valid === true,
  );
  {
    const result = validateCreateChildFolder("D", mainTree);
    check(
      "22: create child under depth 4 (D) -> rejected: depth_exceeded",
      result.valid === false && result.reason === "depth_exceeded",
    );
  }
  check(
    "23: create root (parentId null) -> allowed",
    validateCreateChildFolder(null, mainTree).valid === true,
  );
  check(
    "MAX_VOCABULARY_FOLDER_DEPTH constant is 4 (single source of truth)",
    MAX_VOCABULARY_FOLDER_DEPTH === 4,
  );

  // -----------------------------------------------------------------
  // Group F — CORRUPTED INPUT SAFETY
  // -----------------------------------------------------------------
  console.log("\nGroup F — corrupted input safety (must terminate, never throw/hang)");

  // 24: missing parent — a folder whose parentId references a nonexistent id.
  {
    const missingParentTree: FolderTreeNode[] = [
      { id: "M1", parentId: "ghost-does-not-exist" },
    ];
    check(
      "24: missing parent -> depth is null, not a crash",
      getFolderDepth("M1", missingParentTree) === null,
    );
    check(
      "24b: missing parent -> subtree height is still computable (M1 is a leaf)",
      getSubtreeHeight("M1", missingParentTree) === 1,
    );
    const createResult = validateCreateChildFolder("M1", missingParentTree);
    check(
      "24c: create-child under a folder that exists but has a missing ancestor -> corrupted, not not_found",
      createResult.valid === false && createResult.reason === "corrupted",
    );
  }

  // 25: self-parent corruption.
  {
    const selfParentTree: FolderTreeNode[] = [{ id: "S1", parentId: "S1" }];
    check(
      "25: self-parent -> depth is null, not a hang",
      getFolderDepth("S1", selfParentTree) === null,
    );
    check(
      "25b: self-parent -> subtree height is null, not a hang",
      getSubtreeHeight("S1", selfParentTree) === null,
    );
    const createResult = validateCreateChildFolder("S1", selfParentTree);
    check(
      "25c: create-child under a self-parented folder -> corrupted, not not_found",
      createResult.valid === false && createResult.reason === "corrupted",
    );
  }

  // 26: A -> B -> C -> A cycle. Every pair WITHIN a pure 3-node cycle is
  // mutually reachable in at most 2 hops, so isDescendantOf among CA/CB/CC
  // themselves always resolves true/false before ever needing to detect a
  // repeat (e.g. CB's parent IS CA directly — a legitimate, correct `true`,
  // not a corruption case). To actually force the "walk the whole cycle
  // without ever finding the target" path, the query must involve an id
  // OUTSIDE the cycle (OUT) as the one being searched for.
  {
    const cycleTree: FolderTreeNode[] = [
      { id: "CA", parentId: "CC" },
      { id: "CB", parentId: "CA" },
      { id: "CC", parentId: "CB" },
      { id: "OUT", parentId: null },
    ];
    check(
      "26: 3-node cycle -> depth is null for every member, not a hang",
      getFolderDepth("CA", cycleTree) === null &&
        getFolderDepth("CB", cycleTree) === null &&
        getFolderDepth("CC", cycleTree) === null,
    );
    check(
      "26b: 3-node cycle -> subtree height is null, not a hang",
      getSubtreeHeight("CA", cycleTree) === null,
    );
    check(
      "26c: within the cycle, one direct hop still resolves normally (CB's parent IS CA)",
      isDescendantOf("CB", "CA", cycleTree) === true,
    );
    check(
      "26d: searching the cycle for an id that isn't in it (OUT) exhausts the walk and reports null, not a hang",
      isDescendantOf("CA", "OUT", cycleTree) === null,
    );
    const moveResult = validateFolderMove("OUT", "CA", cycleTree);
    check(
      "26e: moving an outside folder under a member of an already-corrupted cycle is refused as 'corrupted', not a hang",
      moveResult.valid === false && moveResult.reason === "corrupted",
    );
    const createResult = validateCreateChildFolder("CA", cycleTree);
    check(
      "26f: create-child under a folder that exists but sits inside a cycle -> corrupted, not not_found",
      createResult.valid === false && createResult.reason === "corrupted",
    );
  }

  // 27: unknown folder id.
  {
    check(
      "27: getFolderDepth of an unknown id is null",
      getFolderDepth("does-not-exist", mainTree) === null,
    );
    const result = validateFolderMove("does-not-exist", "A", mainTree);
    check(
      "27b: validateFolderMove with an unknown folderId -> not_found",
      result.valid === false && result.reason === "not_found",
    );
    const createResult = validateCreateChildFolder("does-not-exist", mainTree);
    check(
      "27c: validateCreateChildFolder with an unknown parentId -> not_found",
      createResult.valid === false && createResult.reason === "not_found",
    );
  }

  // 28: unknown target id.
  {
    const result = validateFolderMove("A", "does-not-exist", mainTree);
    check(
      "28: validateFolderMove with an unknown targetParentId -> not_found",
      result.valid === false && result.reason === "not_found",
    );
  }

  // 29: duplicate ids — owner-decided contract: ANY duplicate id anywhere
  //     in the tree makes the whole tree's identity ambiguous, so every
  //     function fails safely (null / corrupted) rather than picking a
  //     "first wins" or "last wins" reading — checked here across all five
  //     public functions, including that even a root creation is refused
  //     on a globally-corrupted tree.
  {
    const duplicateIdTree: FolderTreeNode[] = [
      { id: "A", parentId: null },
      { id: "dup", parentId: null },
      { id: "dup", parentId: "A" },
    ];
    check(
      "29: duplicate id -> getFolderDepth is null (no last-wins)",
      getFolderDepth("dup", duplicateIdTree) === null,
    );
    check(
      "29b: duplicate id -> getFolderDepth of an UNRELATED id (A) is also null (whole tree is untrustworthy)",
      getFolderDepth("A", duplicateIdTree) === null,
    );
    check(
      "29c: duplicate id -> getSubtreeHeight is null",
      getSubtreeHeight("A", duplicateIdTree) === null,
    );
    check(
      "29d: duplicate id -> isDescendantOf cannot rely on last-wins, reports null",
      isDescendantOf("dup", "A", duplicateIdTree) === null,
    );
    const moveResult = validateFolderMove("A", null, duplicateIdTree);
    check(
      "29e: duplicate id -> validateFolderMove is corrupted",
      moveResult.valid === false && moveResult.reason === "corrupted",
    );
    const createChildResult = validateCreateChildFolder("A", duplicateIdTree);
    check(
      "29f: duplicate id -> validateCreateChildFolder(parent) is corrupted",
      createChildResult.valid === false && createChildResult.reason === "corrupted",
    );
    const createRootResult = validateCreateChildFolder(null, duplicateIdTree);
    check(
      "29g: duplicate id -> even root creation (parentId null) is refused as corrupted, never created on top of ambiguous state",
      createRootResult.valid === false && createRootResult.reason === "corrupted",
    );
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail === 0 ? 0 : 1);
}

main();
