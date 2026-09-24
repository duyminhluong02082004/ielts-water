/**
 * Vocabulary Folder Hierarchy — Phase 1A: pure, bounded single-parent tree
 * domain rules.
 *
 * This module knows nothing about storage, React, or the browser — every
 * function here takes a plain array of `{id, parentId}` pairs and returns a
 * plain value. It exists so Phase 1B's storage layer (once
 * `VocabularyCollection` gains a real, persisted `parentId`) and later UI
 * code can both call the exact same, already-proven tree math, rather than
 * each re-deriving depth/move-validity rules independently.
 *
 * `FolderTreeNode` is deliberately NOT the future persisted
 * `VocabularyCollection` shape — this phase does not touch that type at all
 * (no `parentId` has been added to it yet). Every function below accepts the
 * minimal `{id, parentId}` view a caller can trivially project from whatever
 * its own real shape ends up being, so nothing here needs to change when
 * Phase 1B lands.
 *
 * Depth semantics (owner-locked): a root folder (`parentId === null`) is
 * depth 1. `MAX_VOCABULARY_FOLDER_DEPTH` (4) is the deepest a folder may
 * ever sit — a depth-4 folder may hold vocabulary but must never have a
 * child folder. Depth is always DERIVED by walking `parentId`, never stored
 * — nothing in this module, or anything it is meant to feed, should persist
 * a redundant `depth` field that could drift out of sync with the tree.
 *
 * This is a bounded single-parent TREE, not a general graph — the functions
 * below are intentionally small and specific to that shape rather than a
 * reusable graph-traversal library.
 */

/** Root = depth 1. A depth-`MAX_VOCABULARY_FOLDER_DEPTH` folder must never
 * receive a child folder (it may still hold vocabulary directly). */
export const MAX_VOCABULARY_FOLDER_DEPTH = 4;

/**
 * The minimal shape every function in this module needs. Deliberately not
 * the future persisted `VocabularyCollection` — see the file-level comment.
 */
export type FolderTreeNode = {
  id: string;
  parentId: string | null;
};

/**
 * Reasons `validateFolderMove` can reject a move. Kept intentionally small:
 * every value here is reachable, and no value is speculative.
 *
 * - `not_found` — the folder being moved, or the target parent, does not
 *   exist in the given tree.
 * - `self` — the target parent is the folder itself.
 * - `descendant` — the target parent is one of the folder's own
 *   descendants (moving it there would create a cycle).
 * - `depth_exceeded` — the move is structurally sound (no cycle) but would
 *   push some node in the moved subtree past
 *   `MAX_VOCABULARY_FOLDER_DEPTH`.
 * - `corrupted` — the existing tree data itself could not be safely walked
 *   (e.g. an existing cycle unrelated to this move) — the move is refused
 *   because safety could not be proven, not because a specific rule fired.
 */
export type FolderMoveValidationReason =
  | "not_found"
  | "self"
  | "descendant"
  | "depth_exceeded"
  | "corrupted";

export type FolderMoveValidationResult =
  | { valid: true }
  | { valid: false; reason: FolderMoveValidationReason };

/** Reasons `validateCreateChildFolder` can reject creating a subfolder.
 * Smaller than the move taxonomy on purpose — creating a brand-new folder
 * can never produce a cycle by itself (the new folder doesn't exist yet to
 * be anyone's ancestor) — but the EXISTING tree it would be created into
 * can still be corrupted, and that is kept distinct from `not_found`
 * rather than folded into it:
 * - `not_found` — `parentId` does not resolve to any folder in `folders`
 *   at all.
 * - `corrupted` — `folders` contains a duplicate id anywhere (identity
 *   itself is ambiguous), OR `parentId` DOES resolve to a real folder but
 *   that folder's own ancestor chain cannot be safely walked (a cycle, a
 *   self-parent, or a missing ancestor further up). A caller cannot tell
 *   "this parent doesn't exist" from "this parent exists but the tree
 *   around it is broken" without this distinction. */
export type FolderChildCreationValidationReason =
  | "not_found"
  | "corrupted"
  | "depth_exceeded";

export type FolderChildCreationValidationResult =
  | { valid: true }
  | { valid: false; reason: FolderChildCreationValidationReason };

/**
 * Indexes `folders` by id for O(1) lookup — or reports that the tree
 * cannot be trusted at all.
 *
 * Owner-decided contract: folder ids define the graph itself, so ANY
 * duplicate id anywhere in `folders` makes the whole tree's identity
 * ambiguous, not just the traversals that happen to touch it — depth/
 * ancestry/subtree/move validation cannot safely prove correctness once
 * two nodes claim the same identity. This function therefore returns
 * `null` the moment it finds a repeated id, rather than silently keeping
 * "first wins" or "last wins" — every public function below treats that
 * `null` as an unconditional, whole-tree corruption signal, checked before
 * anything else, regardless of whether the specific ids that function was
 * asked about are the ones duplicated. This is deliberately simpler than
 * trying to prove a duplicate is "relevant" to one query. Real ids are
 * always unique in practice (minted by `createDefaultLocalIdFactory`), so
 * this path only matters for adversarial/corrupted input.
 */
function buildFolderIndex(folders: FolderTreeNode[]): Map<string, FolderTreeNode> | null {
  const byId = new Map<string, FolderTreeNode>();
  for (const folder of folders) {
    if (byId.has(folder.id)) return null; // duplicate id — identity is ambiguous
    byId.set(folder.id, folder);
  }
  return byId;
}

/**
 * A folder's depth, walking UP from `folderId` toward the root.
 *
 * Returns `null` — never throws, never loops — when depth cannot be safely
 * determined: `folders` contains a duplicate id anywhere (identity itself
 * is ambiguous), `folderId` is unknown, an ancestor link points at an id
 * that isn't in `folders` (a missing parent), or the walk revisits an id it
 * has already seen (a cycle, including the degenerate self-parent case
 * `folder.parentId === folder.id`). Cycle protection is a `Set` of ids seen
 * during THIS walk — the walk can therefore never take more steps than
 * `folders.length`, so it always terminates regardless of how corrupted the
 * input is.
 */
export function getFolderDepth(folderId: string, folders: FolderTreeNode[]): number | null {
  const byId = buildFolderIndex(folders);
  if (byId === null) return null; // duplicate id anywhere in the tree

  const visited = new Set<string>();

  let currentId: string | null = folderId;
  let depth = 0;

  while (currentId !== null) {
    if (visited.has(currentId)) return null; // cycle
    visited.add(currentId);

    const node = byId.get(currentId);
    if (!node) return null; // unknown id / missing parent link

    depth += 1;
    currentId = node.parentId;
  }

  return depth;
}

/**
 * Folder Hierarchy Phase 2 — the ordered ancestor chain above `folderId`,
 * ROOT-FIRST, EXCLUDING `folderId` itself (a root folder's chain is `[]`).
 * This is the "breadcrumb ids" a caller needs before it can resolve names —
 * kept here, not duplicated at a higher layer, because it walks `parentId`
 * with the exact same integrity contract `getFolderDepth` already
 * established: the same `buildFolderIndex` duplicate-id gate, the same
 * per-walk `visited` set for cycle protection, the same bounded number of
 * steps (`folders.length` at most), so it always terminates regardless of
 * how corrupted the input is.
 *
 * Returns `null` — never throws, never loops, never a partial chain — when
 * the chain cannot be safely determined: `folders` contains a duplicate id
 * anywhere, `folderId` is unknown, an ancestor link points at an id that
 * isn't in `folders` (a missing parent), or the walk revisits an id it has
 * already seen (a cycle, including the degenerate self-parent case).
 */
export function getFolderAncestorChain(
  folderId: string,
  folders: FolderTreeNode[],
): string[] | null {
  const byId = buildFolderIndex(folders);
  if (byId === null) return null; // duplicate id anywhere in the tree

  const startNode = byId.get(folderId);
  if (!startNode) return null; // unknown id

  const visited = new Set<string>([folderId]);
  const ancestorsLeafFirst: string[] = [];

  let currentId: string | null = startNode.parentId;
  while (currentId !== null) {
    if (visited.has(currentId)) return null; // cycle (including self-parent)
    visited.add(currentId);

    const node = byId.get(currentId);
    if (!node) return null; // missing parent link

    ancestorsLeafFirst.push(currentId);
    currentId = node.parentId;
  }

  return ancestorsLeafFirst.reverse(); // root-first
}

/**
 * True if `candidateDescendantId` is a strict descendant of `ancestorId`
 * (a folder is never its own descendant). Walks UP from
 * `candidateDescendantId` — with a bounded tree
 * (`MAX_VOCABULARY_FOLDER_DEPTH` = 4) this is at most a handful of steps,
 * cheaper than walking down `ancestorId`'s entire subtree, and is exactly
 * the direction move-validation needs: given a proposed new parent, "is it
 * inside the folder being moved?"
 *
 * Returns `null` (not `false`) if the walk cannot be completed safely (a
 * duplicate id anywhere in `folders`, a cycle, or a missing link) — a
 * caller using this as a safety gate (see `validateFolderMove`) must treat
 * `null` as "cannot prove this is safe", never as "confirmed not a
 * descendant".
 */
export function isDescendantOf(
  candidateDescendantId: string,
  ancestorId: string,
  folders: FolderTreeNode[],
): boolean | null {
  const byId = buildFolderIndex(folders);
  if (byId === null) return null; // duplicate id anywhere in the tree

  const startNode = byId.get(candidateDescendantId);
  if (!startNode) return null;

  const visited = new Set<string>();
  let currentId: string | null = startNode.parentId;

  while (currentId !== null) {
    if (visited.has(currentId)) return null; // cycle
    visited.add(currentId);

    if (currentId === ancestorId) return true;

    const node = byId.get(currentId);
    if (!node) return null; // missing link
    currentId = node.parentId;
  }

  return false;
}

/**
 * The height of `folderId`'s own subtree: a leaf is height 1; otherwise
 * `1 + max(subtreeHeight(child))` over its direct children.
 *
 * Returns `null` under the same "cannot be safely determined" contract as
 * `getFolderDepth`/`isDescendantOf`: a duplicate id anywhere in `folders`,
 * an unknown `folderId`, or a cycle discovered while descending. Cycle
 * protection here is a per-PATH visited set (a fresh copy extended at each
 * recursive step) — the correct check for "would this node be its own
 * ancestor on the way down", as opposed to a single global set, though for
 * this single-parent shape the two turn out to coincide in practice; the
 * per-path form is kept because it is the standard, unambiguously-correct
 * one for a tree/DAG descent.
 */
export function getSubtreeHeight(folderId: string, folders: FolderTreeNode[]): number | null {
  const byId = buildFolderIndex(folders);
  if (byId === null) return null; // duplicate id anywhere in the tree
  if (!byId.has(folderId)) return null;

  const childrenByParentId = new Map<string, string[]>();
  for (const folder of folders) {
    if (folder.parentId === null) continue;
    const siblings = childrenByParentId.get(folder.parentId);
    if (siblings) siblings.push(folder.id);
    else childrenByParentId.set(folder.parentId, [folder.id]);
  }

  function walk(currentId: string, pathVisited: Set<string>): number | null {
    if (pathVisited.has(currentId)) return null; // cycle

    const children = childrenByParentId.get(currentId);
    if (!children || children.length === 0) return 1;

    const nextPathVisited = new Set(pathVisited);
    nextPathVisited.add(currentId);

    let maxChildHeight = 0;
    for (const childId of children) {
      const childHeight = walk(childId, nextPathVisited);
      if (childHeight === null) return null; // corruption in a descendant
      if (childHeight > maxChildHeight) maxChildHeight = childHeight;
    }
    return 1 + maxChildHeight;
  }

  return walk(folderId, new Set());
}

/**
 * Whether moving `folderId` to become a child of `targetParentId` (or to
 * root, if `null`) is valid.
 *
 * Checked in this order, matching the owner-approved invariants:
 * 1. `folders` contains no duplicate id anywhere — checked first and
 *    unconditionally, regardless of whether `folderId`/`targetParentId`
 *    are themselves duplicated, per `buildFolderIndex`'s contract;
 * 2. both ids exist in `folders`;
 * 3. self-guard — `targetParentId === folderId`;
 * 4. descendant-guard — `targetParentId` is not inside `folderId`'s own
 *    subtree. Checked independently of the depth arithmetic below, never
 *    inferred from it — a cycle must always be caught by this explicit
 *    walk, not assumed to be prevented as a side effect of the depth
 *    formula;
 * 5. depth arithmetic:
 *    - moving to root: `newDepth(folder) = 1`, so the move is valid iff
 *      `subtreeHeight(folder) <= MAX_VOCABULARY_FOLDER_DEPTH`;
 *    - moving under a real target: `newDepth(folder) = depth(target) + 1`,
 *      so the deepest node in the moved subtree lands at
 *      `depth(target) + 1 + subtreeHeight(folder) - 1`, and the move is
 *      valid iff `depth(target) + subtreeHeight(folder) <=
 *      MAX_VOCABULARY_FOLDER_DEPTH`. This single inequality also covers
 *      "the target is already at max depth" — a max-depth target with even
 *      a one-node subtree (`subtreeHeight === 1`) already fails it, so no
 *      separate check is needed.
 */
export function validateFolderMove(
  folderId: string,
  targetParentId: string | null,
  folders: FolderTreeNode[],
): FolderMoveValidationResult {
  const byId = buildFolderIndex(folders);
  if (byId === null) {
    return { valid: false, reason: "corrupted" }; // duplicate id anywhere in the tree
  }

  if (!byId.has(folderId)) {
    return { valid: false, reason: "not_found" };
  }
  if (targetParentId !== null && !byId.has(targetParentId)) {
    return { valid: false, reason: "not_found" };
  }

  if (targetParentId === folderId) {
    return { valid: false, reason: "self" };
  }

  if (targetParentId !== null) {
    const targetIsDescendant = isDescendantOf(targetParentId, folderId, folders);
    if (targetIsDescendant === null) {
      return { valid: false, reason: "corrupted" };
    }
    if (targetIsDescendant) {
      return { valid: false, reason: "descendant" };
    }
  }

  const subtreeHeight = getSubtreeHeight(folderId, folders);
  if (subtreeHeight === null) {
    return { valid: false, reason: "corrupted" };
  }

  if (targetParentId === null) {
    if (subtreeHeight > MAX_VOCABULARY_FOLDER_DEPTH) {
      return { valid: false, reason: "depth_exceeded" };
    }
    return { valid: true };
  }

  const targetDepth = getFolderDepth(targetParentId, folders);
  if (targetDepth === null) {
    return { valid: false, reason: "corrupted" };
  }

  if (targetDepth + subtreeHeight > MAX_VOCABULARY_FOLDER_DEPTH) {
    return { valid: false, reason: "depth_exceeded" };
  }

  return { valid: true };
}

/**
 * Whether a brand-new child folder could be created under `parentId` (or
 * as a new root, if `null`) without exceeding `MAX_VOCABULARY_FOLDER_DEPTH`.
 *
 * A new folder is always a fresh leaf (`subtreeHeight === 1`), so the
 * general move-validity inequality collapses to
 * `depth(parent) + 1 <= MAX_VOCABULARY_FOLDER_DEPTH` — equivalently, the
 * parent's OWN depth must be strictly less than the max.
 *
 * The duplicate-id check runs first and unconditionally — even a root
 * creation (`parentId === null`) is refused as `corrupted` if `folders`
 * itself contains a duplicate id anywhere, per the owner's decision that a
 * tree with ambiguous identity must fail safely rather than accept a new
 * node on top of it.
 */
/**
 * Folder Hierarchy Phase 7 — every id in `folderId`'s own subtree,
 * INCLUDING `folderId` itself, exactly once, in stable pre-order
 * (`folderId` first, then each direct child's whole subtree in turn, in
 * the same order `folders` already lists siblings — never re-sorted).
 * This is the exact set a recursive delete must remove.
 *
 * Returns `null` — never a partial/guessed list — under a DELIBERATELY
 * wider corruption contract than `getSubtreeHeight`'s, because deletion is
 * irreversible:
 * - `folders` contains a duplicate id anywhere (identity itself is
 *   ambiguous);
 * - `folderId` is unknown;
 * - `folderId`'s OWN ancestor chain cannot be safely walked (a cycle, a
 *   self-parent, or a missing ancestor further up) — checked via the
 *   existing `getFolderAncestorChain`, never a second ancestry-walk
 *   implementation. An orphaned/corrupted-ancestry source must never be
 *   recursively deleted merely because ITS OWN descendants happen to
 *   enumerate cleanly — computing descendants only requires walking DOWN
 *   via children and has no technical need to know whether the source's
 *   ancestors are sound, but a destructive, irreversible operation is
 *   refused on this signal anyway, matching every other corruption gate
 *   in this module's own "fail closed on ambiguous identity, even beyond
 *   what the immediate computation strictly requires" philosophy;
 * - a cycle is discovered while descending INTO the subtree itself (the
 *   same per-path `visited` set technique `getSubtreeHeight` already
 *   uses, extended to collect ids instead of just a height number).
 *
 * Unrelated branches elsewhere in `folders` are never traversed —
 * only `folderId` and its own descendants are visited, so this stays
 * O(size of folderId's own subtree), not O(folders.length) in the
 * unaffected case... in practice still O(folders.length) worst case since
 * `childrenByParentId` is built once over the full array, but no
 * traversal work happens outside the subtree itself.
 */
export function getFolderSubtreeIds(folderId: string, folders: FolderTreeNode[]): string[] | null {
  const byId = buildFolderIndex(folders);
  if (byId === null) return null; // duplicate id anywhere in the tree
  if (!byId.has(folderId)) return null; // unknown source

  if (getFolderAncestorChain(folderId, folders) === null) {
    // The source's own ancestry is unwalkable — refuse the whole
    // operation rather than deleting a subtree hanging off an identity
    // that can't be proven safe.
    return null;
  }

  const childrenByParentId = new Map<string, string[]>();
  for (const folder of folders) {
    if (folder.parentId === null) continue;
    const siblings = childrenByParentId.get(folder.parentId);
    if (siblings) siblings.push(folder.id);
    else childrenByParentId.set(folder.parentId, [folder.id]);
  }

  const subtreeIds: string[] = [];

  function walk(currentId: string, pathVisited: Set<string>): boolean {
    if (pathVisited.has(currentId)) return false; // cycle
    subtreeIds.push(currentId);

    const children = childrenByParentId.get(currentId);
    if (!children || children.length === 0) return true;

    const nextPathVisited = new Set(pathVisited);
    nextPathVisited.add(currentId);

    for (const childId of children) {
      if (!walk(childId, nextPathVisited)) return false;
    }
    return true;
  }

  const safe = walk(folderId, new Set());
  return safe ? subtreeIds : null;
}

export function validateCreateChildFolder(
  parentId: string | null,
  folders: FolderTreeNode[],
): FolderChildCreationValidationResult {
  const byId = buildFolderIndex(folders);
  if (byId === null) {
    return { valid: false, reason: "corrupted" }; // duplicate id anywhere in the tree
  }

  if (parentId === null) {
    return { valid: true };
  }

  if (!byId.has(parentId)) {
    return { valid: false, reason: "not_found" };
  }

  const parentDepth = getFolderDepth(parentId, folders);
  if (parentDepth === null) {
    // parentId is real, but its own ancestor chain cannot be safely
    // walked (cycle / self-parent / missing ancestor) — distinct from
    // "not_found", per the owner's decision.
    return { valid: false, reason: "corrupted" };
  }

  if (parentDepth + 1 > MAX_VOCABULARY_FOLDER_DEPTH) {
    return { valid: false, reason: "depth_exceeded" };
  }

  return { valid: true };
}
