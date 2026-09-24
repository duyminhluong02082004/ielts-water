import type {
  CreateVocabularyCollectionResult,
  DeleteVocabularyCollectionResult,
  DeleteVocabularyCollectionSubtreeResult,
  MoveVocabularyCollectionResult,
  RenameVocabularyCollectionResult,
  VocabularyCollection,
  VocabularyCollectionDeleteSubtreeExpectedImpact,
  VocabularyCollectionMembership,
  VocabularyCollectionMoveError,
  VocabularyCollectionNameError,
  VocabularyCollectionParentError,
} from "../../types/vocabularyCollection.types";
import { VOCABULARY_COLLECTION_NAME_MAX_LENGTH } from "../../types/vocabularyCollection.types";
import { createDefaultLocalIdFactory } from "../../lib/vocabulary/identity/localId";
import {
  getFolderSubtreeIds,
  validateCreateChildFolder,
  validateFolderMove,
  type FolderChildCreationValidationReason,
  type FolderMoveValidationReason,
  type FolderTreeNode,
} from "../../lib/vocabulary/folderTree";

/**
 * VOC-10 Phase 3A — Collections/Albums persistence + integrity APIs.
 *
 * Architecture constraint (owner-locked): this module must NOT import
 * `vocabularyIdentityStorage.ts` (directly or transitively) to resolve
 * whether a `savedVocabularyItemId` currently exists, or for anything
 * else. Collection storage owns exactly two domains: Collection records
 * and Membership records, plus the opaque `savedVocabularyItemId`
 * references memberships carry — it stores and compares those references
 * by equality only, never dereferences them. It MAY validate that a
 * `collectionId` exists, because Collection records are its own domain.
 * Resolving "does this item still exist" / computing learner-facing
 * resolved counts belongs to a higher composition/read-model layer,
 * deliberately deferred to Phase 3B.
 *
 * This keeps the dependency edge one-directional and acyclic:
 * `vocabularyIdentityStorage.ts` imports this module's
 * `removeMembershipsForSavedVocabularyItemId` (to extend its own canonical
 * deletion invariant — see that file), while this module imports nothing
 * back from `vocabularyIdentityStorage.ts`, `vocabPackStorage.ts`,
 * `vocabReviewStorage.ts`, or `manualLexiconStorage.ts`. Confirmed against
 * the actual import graph before writing this file: none of those four
 * modules import this one, and this one imports none of them.
 *
 * Deliberately NOT under the `ielts-water:reading-study:*` prefix, for the
 * same DEC-006 reason Foundation A's identity keys aren't either —
 * Collections are a vocabulary-level concept, independent of provenance/
 * sourceKind/skill. Lives in this folder anyway (not a new `vocabulary/`
 * storage folder) purely to match where `vocabularyIdentityStorage.ts`
 * itself already sits despite the same neutral key prefix — an existing
 * placement precedent, not a new inconsistency.
 *
 * Folder Hierarchy Phase 1B: `VocabularyCollection` now persists `parentId`
 * (see that type's own doc comment). Tree math (depth, ancestry, subtree
 * height, move/create-child validation, corruption safety) is never
 * re-implemented here — this module projects its rows into the minimal
 * `FolderTreeNode` shape `lib/vocabulary/folderTree.ts` expects and calls
 * that module's pure functions. This phase adds no `moveVocabularyCollection`
 * — an existing folder's `parentId` is never mutated by any function below;
 * only migration (legacy rows only) and creation (a brand-new row) ever set
 * it. Recursive subtree deletion is likewise out of scope: `deleteVocabularyCollection`
 * refuses (rather than cascading, orphaning, or promoting) when the target
 * has real child folders — see that function's own doc comment.
 */

const VOCABULARY_COLLECTIONS_KEY = "ielts-water:vocabulary:collections";
const VOCABULARY_COLLECTION_MEMBERSHIPS_KEY =
  "ielts-water:vocabulary:collection-memberships";

const createCollectionId = createDefaultLocalIdFactory("collection");
const createMembershipId = createDefaultLocalIdFactory("membership");

function canUseLocalStorage() {
  return typeof window !== "undefined" && Boolean(window.localStorage);
}

function readStorageArray<T>(key: string): T[] {
  if (!canUseLocalStorage()) return [];

  try {
    const rawValue = window.localStorage.getItem(key);
    if (!rawValue) return [];

    const parsedValue = JSON.parse(rawValue);
    return Array.isArray(parsedValue) ? parsedValue : [];
  } catch {
    return [];
  }
}

function writeStorageArray<T>(key: string, items: T[]) {
  if (!canUseLocalStorage()) return;
  window.localStorage.setItem(key, JSON.stringify(items));
}

// ---------------------------------------------------------------------
// Folder Hierarchy Phase 1B — versioned shape cutover.
//
// A pre-Phase-1B `VocabularyCollection` row has no `parentId` field at
// all. Every function in this module that reads or writes Collection/
// membership data calls `ensureVocabularyCollectionHierarchyMigrated`
// first (the same "every entrypoint migrates itself, no caller needs to
// remember" discipline `vocabularyIdentityStorage.ts`'s
// `ensureVocabularyIdentityMigrated` already established) — so this is a
// SHAPE cutover applied transparently before any normal operation touches
// the data, never something a UI caller opts into.
// ---------------------------------------------------------------------

const COLLECTION_HIERARCHY_MIGRATION_VERSION_KEY =
  "ielts-water:vocabulary:collection-hierarchy-migration-version";
export const COLLECTION_HIERARCHY_MIGRATION_VERSION = "1";

function getCollectionHierarchyMigrationVersion(): string | null {
  if (!canUseLocalStorage()) return null;
  return window.localStorage.getItem(COLLECTION_HIERARCHY_MIGRATION_VERSION_KEY);
}

/** The only shape a stored row can legally be in before migration: every
 * Phase-1A-and-earlier field, plus an OPTIONAL `parentId` that may be
 * entirely absent (true legacy), present and `null` (already-current
 * root), or present and a real id (already-current nested folder — never
 * reachable through any shipped UI yet, but reachable through this
 * phase's own storage API / verifier fixtures, and migration must not
 * disturb it). */
type StoredCollectionRow = {
  id: string;
  name: string;
  createdAt: string;
  parentId?: string | null;
};

/**
 * One-time, idempotent SHAPE cutover — never a tree repair. Every row
 * gains a real `parentId`: `row.parentId ?? null` correctly resolves all
 * three legal input shapes to the right outcome in one expression —
 * missing key (`undefined`) and explicit `null` both become `null`
 * (a root), and an already-present real id is carried forward completely
 * unchanged. This migration never validates, repairs, or flattens
 * ancestry — an existing (valid or invalid) non-null `parentId` is always
 * preserved exactly as stored; that is Phase 1A's `folderTree.ts`
 * functions' job at READ/validation time, not this migration's.
 *
 * `id`/`name`/`createdAt`/array order are never touched. Memberships need
 * no migration at all: `VocabularyCollectionMembership` gained no new
 * field, and it already references `collectionId` by opaque equality,
 * unaffected by whether the row that id resolves to has gained a
 * `parentId`.
 *
 * Retry-safety mirrors `ensureVocabularyIdentityMigrated` exactly: the
 * CURRENT stored array is read fresh on every call before the marker is
 * checked, the fully-migrated array is computed in memory, written as one
 * whole-array replacement, and ONLY THEN is the version marker written —
 * so a crash between the data write and the marker write is safe (a retry
 * simply recomputes and rewrites the identical result), and a crash
 * before the data write never touches storage at all. Once the marker is
 * set, a repeat call is a single `localStorage.getItem` check — no data
 * is re-read or re-written.
 */
function ensureVocabularyCollectionHierarchyMigrated(): void {
  if (!canUseLocalStorage()) return;
  if (
    getCollectionHierarchyMigrationVersion() === COLLECTION_HIERARCHY_MIGRATION_VERSION
  ) {
    return;
  }

  const rawCollections = readStorageArray<StoredCollectionRow>(VOCABULARY_COLLECTIONS_KEY);

  const migratedCollections: VocabularyCollection[] = rawCollections.map((row) => ({
    id: row.id,
    name: row.name,
    createdAt: row.createdAt,
    parentId: row.parentId ?? null,
  }));

  writeStorageArray(VOCABULARY_COLLECTIONS_KEY, migratedCollections);

  window.localStorage.setItem(
    COLLECTION_HIERARCHY_MIGRATION_VERSION_KEY,
    COLLECTION_HIERARCHY_MIGRATION_VERSION,
  );
}

function readCollections(): VocabularyCollection[] {
  ensureVocabularyCollectionHierarchyMigrated();
  return readStorageArray<VocabularyCollection>(VOCABULARY_COLLECTIONS_KEY);
}

function writeCollections(collections: VocabularyCollection[]) {
  writeStorageArray(VOCABULARY_COLLECTIONS_KEY, collections);
}

function readMemberships(): VocabularyCollectionMembership[] {
  ensureVocabularyCollectionHierarchyMigrated();
  return readStorageArray<VocabularyCollectionMembership>(
    VOCABULARY_COLLECTION_MEMBERSHIPS_KEY,
  );
}

function writeMemberships(memberships: VocabularyCollectionMembership[]) {
  writeStorageArray(VOCABULARY_COLLECTION_MEMBERSHIPS_KEY, memberships);
}

/** Projects the minimal shape `folderTree.ts`'s pure functions need —
 * exactly the "caller trivially projects from its own real shape"
 * contract that module's own doc comment anticipated. */
function toFolderTreeNodes(collections: VocabularyCollection[]): FolderTreeNode[] {
  return collections.map((c) => ({ id: c.id, parentId: c.parentId }));
}

function mapFolderCreateReason(
  reason: FolderChildCreationValidationReason,
): VocabularyCollectionParentError {
  switch (reason) {
    case "not_found":
      return "parent_not_found";
    case "corrupted":
      return "parent_corrupted";
    case "depth_exceeded":
      return "max_depth_exceeded";
  }
}

/** Trim + lower-case, for a case-insensitive duplicate-name comparison
 * only — never used as a stored value or a lookup key. Applied to BOTH
 * sides of every comparison (not just the incoming name), defensively,
 * in case a stored name ever predates this rule or was written by
 * something other than `createVocabularyCollection`/
 * `renameVocabularyCollection`. */
function normalizeForNameComparison(name: string): string {
  return name.trim().toLowerCase();
}

/**
 * Shared by create/rename. `excludeCollectionId` lets rename compare
 * against every OTHER collection's name without rejecting a no-op rename
 * (e.g. "Environment" -> "environment" on itself) as a false duplicate of
 * itself.
 *
 * Phase 1B: uniqueness is scoped to SIBLINGS only — `siblingParentId` is
 * the parent the name is being checked under (the new folder's intended
 * parent for create, or the existing folder's OWN current `parentId` for
 * rename — rename never changes scope, since it never moves the folder).
 * Root folders are siblings of one another because `parentId === null`
 * compares equal to itself; no special-casing needed. This intentionally
 * replaced the old global-uniqueness check — "IELTS/Task 1" and
 * "Teaching/Task 1" are two different folders with the same name under
 * different parents, and that is valid.
 */
function validateCollectionName(
  rawName: string,
  existingCollections: VocabularyCollection[],
  siblingParentId: string | null,
  excludeCollectionId?: string,
): { ok: true; trimmedName: string } | { ok: false; error: VocabularyCollectionNameError } {
  const trimmedName = rawName.trim();

  if (trimmedName.length === 0) return { ok: false, error: "empty" };
  if (trimmedName.length > VOCABULARY_COLLECTION_NAME_MAX_LENGTH) {
    return { ok: false, error: "too_long" };
  }

  const normalizedIncoming = normalizeForNameComparison(trimmedName);
  const hasDuplicate = existingCollections.some(
    (collection) =>
      collection.id !== excludeCollectionId &&
      collection.parentId === siblingParentId &&
      normalizeForNameComparison(collection.name) === normalizedIncoming,
  );
  if (hasDuplicate) return { ok: false, error: "duplicate" };

  return { ok: true, trimmedName };
}

export function listVocabularyCollections(): VocabularyCollection[] {
  return readCollections();
}

/**
 * Folder Hierarchy Phase 2 — DIRECT children of `parentId` only (never
 * grandchildren, never the parent itself). A plain `parentId === parentId`
 * filter over `readCollections()` — the same migration boundary every other
 * read in this module already guarantees, and the same "unknown id simply
 * matches nothing" plain-filter contract `listMembershipsForCollection`
 * above already uses, so an unresolvable `parentId` returns `[]` rather than
 * a distinct error shape. Preserves the underlying array's existing order.
 */
export function listChildVocabularyCollections(
  parentId: string,
): VocabularyCollection[] {
  return readCollections().filter((c) => c.parentId === parentId);
}

/**
 * Rejects on invalid/duplicate input rather than silently renaming or
 * suffixing it (owner-locked) — the caller decides what to show the
 * learner. `id`/`createdAt` are always freshly minted here; nothing else
 * in this module can produce a `VocabularyCollection`.
 *
 * `parentId` defaults to `null` — every existing call site (every shipped
 * UI) calls this with only `name` and continues to create a root folder
 * exactly as before, with zero code change required at those call sites.
 * A non-null `parentId` is validated FIRST, before the name, by delegating
 * to Phase 1A's `validateCreateChildFolder` (never re-implemented here):
 * the parent must exist, its own ancestry must be walkable, and it must
 * not already be at the maximum depth. Only once the parent is confirmed
 * safe does sibling name-uniqueness get checked under it — checking name
 * uniqueness against a parent that might not safely resolve wouldn't be a
 * meaningful check at all.
 */
export function createVocabularyCollection(
  name: string,
  parentId: string | null = null,
): CreateVocabularyCollectionResult {
  const existingCollections = readCollections();

  if (parentId !== null) {
    const parentValidation = validateCreateChildFolder(
      parentId,
      toFolderTreeNodes(existingCollections),
    );
    if (!parentValidation.valid) {
      return { ok: false, error: mapFolderCreateReason(parentValidation.reason) };
    }
  }

  const validation = validateCollectionName(name, existingCollections, parentId);
  if (!validation.ok) return validation;

  const collection: VocabularyCollection = {
    id: createCollectionId(),
    name: validation.trimmedName,
    parentId,
    createdAt: new Date().toISOString(),
  };

  writeCollections([...existingCollections, collection]);
  return { ok: true, collection };
}

/**
 * Preserves `id`/`parentId`/`createdAt` unconditionally — only `name` can
 * change. `not_found` when `collectionId` doesn't resolve to a stored
 * Collection; validating that is within this module's own domain
 * (Collection records), unlike resolving a `savedVocabularyItemId`.
 *
 * Rename never moves a folder: sibling uniqueness is checked against
 * `target.parentId` — the folder's own CURRENT parent — never a
 * caller-supplied value. There is deliberately no "rename + move"
 * combined operation; changing `parentId` is a later, separate phase.
 */
export function renameVocabularyCollection(
  collectionId: string,
  name: string,
): RenameVocabularyCollectionResult {
  const existingCollections = readCollections();
  const target = existingCollections.find((c) => c.id === collectionId);
  if (!target) return { ok: false, error: "not_found" };

  const validation = validateCollectionName(
    name,
    existingCollections,
    target.parentId,
    collectionId,
  );
  if (!validation.ok) return validation;

  const renamed: VocabularyCollection = { ...target, name: validation.trimmedName };
  writeCollections(
    existingCollections.map((c) => (c.id === collectionId ? renamed : c)),
  );
  return { ok: true, collection: renamed };
}

/**
 * Deletes the Collection and cascades: every membership row referencing
 * `collectionId` is removed too. Member vocabulary items are never
 * touched — this module has no reference to `SavedVocabularyItem` at all.
 * A no-op success (not an error) when `collectionId` doesn't exist,
 * matching this codebase's existing "remove" convention (e.g.
 * `removeSavedVocabularyItemById`) of filtering unconditionally rather
 * than requiring the caller to check existence first.
 *
 * Phase 1B interim safety: if any OTHER folder has this one as its
 * `parentId`, the delete is REFUSED (`has_child_folders`) rather than
 * recursively deleting the subtree, orphaning the children (leaving them
 * pointing at a `parentId` that no longer resolves), or silently
 * promoting them to this folder's own parent — all three are real,
 * different product decisions that belong to the later, dedicated
 * recursive-deletion phase, not this one. This check is a plain O(n) scan
 * (does any row have `parentId === collectionId`), not a tree traversal,
 * so it needs none of `folderTree.ts`'s corruption-safety machinery — it
 * cannot infinite-loop regardless of how corrupted the rest of the tree
 * is. `SavedVocabularyItem` is never deleted by this function under any
 * circumstance, refused or not.
 */
export function deleteVocabularyCollection(
  collectionId: string,
): DeleteVocabularyCollectionResult {
  const existingCollections = readCollections();
  const hasChildFolders = existingCollections.some((c) => c.parentId === collectionId);
  if (hasChildFolders) {
    return { ok: false, error: "has_child_folders" };
  }

  writeCollections(existingCollections.filter((c) => c.id !== collectionId));
  writeMemberships(
    readMemberships().filter((m) => m.collectionId !== collectionId),
  );
  return { ok: true };
}

/** The stable, comparable identity of one membership row — never the
 * row's own opaque `id` (see `VocabularyCollectionMembershipAssociationKey`'s
 * own doc comment for why). */
function toMembershipAssociationKey(membership: VocabularyCollectionMembership): string {
  return `${membership.collectionId}:${membership.savedVocabularyItemId}`;
}

/** Order-independent equality between two association-key arrays —
 * treated as sets, never compared as ordered lists and never reduced to
 * a length check (owner-locked: two impact sets of equal size are still
 * different if their members differ). */
function associationKeySetsEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const bSet = new Set(b);
  return a.every((key) => bSet.has(key));
}

/** Same order-independent set-equality contract as
 * `associationKeySetsEqual`, for Collection id sets. */
function idSetsEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const bSet = new Set(b);
  return a.every((id) => bSet.has(id));
}

/**
 * Folder Hierarchy Phase 7 — recursively deletes `collectionId` and every
 * descendant Collection, plus every membership row belonging to any of
 * them. This module has no reference to `SavedVocabularyItem`/
 * provenance/review state at all (see this file's own architecture
 * comment), so none of those are ever touched, and no Collection or
 * membership OUTSIDE the deleted subtree is ever touched either — a
 * plain per-row filter against the subtree id set naturally guarantees
 * both.
 *
 * `expectedImpact` is the exact destructive impact the caller confirmed
 * (typically moments earlier, from a Manager confirmation dialog) —
 * `deletedCollectionIds` AND `membershipAssociationKeys`, compared as
 * SETS against what is FRESH-computed right now, both re-read from
 * storage at the top of this function's own body (never a caller
 * snapshot trusted as authoritative — the exact same "read fresh,
 * validate, write" shape `createVocabularyCollection`/
 * `renameVocabularyCollection`/`deleteVocabularyCollection`/
 * `moveVocabularyCollection` above all already use). Any difference in
 * either set — grown OR shrunk, or the same size with different members —
 * returns `impact_changed` and writes nothing: unlike Move, whose fresh
 * revalidation can only ever narrow an outcome (a failed move writes
 * nothing), an unprotected recursive delete could otherwise silently
 * enlarge or shrink exactly what gets destroyed relative to what the
 * learner actually saw and agreed to.
 *
 * Write order is Memberships THEN Collections, with best-effort rollback
 * of the Memberships write if the Collections write subsequently throws
 * — see the function body's own comment for the exact reasoning. This is
 * operation-local protection only, not a general transaction framework:
 * `localStorage.setItem` gives no cross-key atomicity, and nothing else
 * in this file attempts rollback either; the one addition here is
 * choosing the write order so the reachable partial-failure state is the
 * safer of the two (folders intact and visible, vs. folders gone with
 * now-invisible orphaned membership rows).
 */
export function deleteVocabularyCollectionSubtree(
  collectionId: string,
  expectedImpact: VocabularyCollectionDeleteSubtreeExpectedImpact,
): DeleteVocabularyCollectionSubtreeResult {
  const existingCollections = readCollections();

  const source = existingCollections.find((c) => c.id === collectionId);
  if (!source) return { ok: false, error: "not_found" };

  const freshSubtreeIds = getFolderSubtreeIds(collectionId, toFolderTreeNodes(existingCollections));
  if (freshSubtreeIds === null) return { ok: false, error: "corrupted" };

  const subtreeIdSet = new Set(freshSubtreeIds);
  const existingMemberships = readMemberships();
  const freshAssociationKeys = existingMemberships
    .filter((m) => subtreeIdSet.has(m.collectionId))
    .map(toMembershipAssociationKey);

  const collectionIdsMatch = idSetsEqual(freshSubtreeIds, expectedImpact.deletedCollectionIds);
  const associationsMatch = associationKeySetsEqual(
    freshAssociationKeys,
    expectedImpact.membershipAssociationKeys,
  );
  if (!collectionIdsMatch || !associationsMatch) {
    return { ok: false, error: "impact_changed" };
  }

  // Captured BEFORE mutation — the row no longer exists to query
  // afterward, the same discipline delete/move already use.
  const deletedParentId = source.parentId;

  const nextMemberships = existingMemberships.filter((m) => !subtreeIdSet.has(m.collectionId));
  const nextCollections = existingCollections.filter((c) => !subtreeIdSet.has(c.id));

  // Memberships first, Collections second: if the SECOND write throws,
  // the Collections key is untouched and we can best-effort restore the
  // Memberships key to what it was — a folder tree that's fully intact
  // and visible is a far safer failure state to hand back to the learner
  // than one where the folders are already gone but their membership
  // rows silently survive as now-invisible orphans. If the FIRST write
  // itself throws, `localStorage.setItem` is a single atomic browser
  // call (no partial writes), so Memberships is already guaranteed
  // untouched and Collections was never reached — nothing to roll back.
  let membershipsWritten = false;
  try {
    writeMemberships(nextMemberships);
    membershipsWritten = true;
    writeCollections(nextCollections);
  } catch (error) {
    if (membershipsWritten) {
      try {
        writeMemberships(existingMemberships);
      } catch {
        // Best-effort only — never replace or swallow the original
        // destructive-write failure below.
      }
    }
    throw error;
  }

  return {
    ok: true,
    deletedCollectionIds: freshSubtreeIds,
    deletedParentId,
    deletedMembershipCount: freshAssociationKeys.length,
  };
}

function mapFolderMoveReason(reason: FolderMoveValidationReason): VocabularyCollectionMoveError {
  switch (reason) {
    case "not_found":
      // Unreachable: moveVocabularyCollection always resolves both the
      // source and the destination's existence itself, BEFORE ever
      // calling validateFolderMove (see that function's own call site
      // below) — this codebase's existing "guard an impossible case with
      // a throw, never a fabricated typed result" convention (matching
      // e.g. resolveOrCreateSavedVocabularyItemId's own throw).
      throw new Error(
        "moveVocabularyCollection: validateFolderMove returned not_found after both ids were already confirmed to exist",
      );
    case "self":
      return "self";
    case "descendant":
      return "descendant";
    case "depth_exceeded":
      return "depth_exceeded";
    case "corrupted":
      return "corrupted";
  }
}

/**
 * Folder Hierarchy Phase 6 — moves `collectionId` to become a child of
 * `newParentId` (or a new root, if `null`). Preserves the folder's own
 * `id`/`name`/`createdAt` and every descendant's own `parentId`
 * unchanged — only the ONE moved row's `parentId` field ever changes.
 * The entire moved subtree "travels" purely because its own root's
 * ancestry changed; no descendant row is touched, and no membership row
 * is touched (memberships reference `collectionId` by opaque equality
 * only, per this module's own architecture comment, entirely independent
 * of `parentId`).
 *
 * Fresh-reads `readCollections()` at the top of its own body — never a
 * caller-supplied snapshot — the same "read fresh, validate, write" shape
 * `createVocabularyCollection`/`renameVocabularyCollection`/
 * `deleteVocabularyCollection` above already use. This is the COMMIT-TIME
 * authority: a Manager destination picker's own eligibility display,
 * computed when the picker opened, must never be trusted here — every
 * check below re-runs against whatever is ACTUALLY in storage right now,
 * so a stale picker (source deleted, destination renamed/deleted, a
 * fresh sibling-name collision, a depth change from concurrent edits)
 * can never produce an invalid write.
 *
 * `source_not_found`/`destination_not_found` are a storage-level SPLIT of
 * `folderTree.ts`'s single generic `"not_found"` — resolved here BEFORE
 * `validateFolderMove` is ever called, specifically because a caller
 * needs to react differently to the two (a missing source ends the move
 * interaction entirely; a missing destination just means picking again).
 *
 * Owner-locked no-op short-circuit: if `newParentId` already equals the
 * folder's current `parentId` (including root-to-root, `null === null`),
 * this returns success immediately with the EXISTING row, without ever
 * calling `writeCollections` — moving a folder to where it already is
 * must never rewrite storage, and is never a distinct error either.
 *
 * Destination sibling-name collision reuses `validateCollectionName`
 * unchanged — the exact same sibling-scoped, case-insensitive comparison
 * `createVocabularyCollection`/`renameVocabularyCollection` already use,
 * never a second name-comparison implementation — called with the
 * folder's own (unchanged) name against the DESTINATION's existing
 * children.
 */
export function moveVocabularyCollection(
  collectionId: string,
  newParentId: string | null,
): MoveVocabularyCollectionResult {
  const existingCollections = readCollections();

  const source = existingCollections.find((c) => c.id === collectionId);
  if (!source) return { ok: false, error: "source_not_found" };

  if (newParentId !== null && !existingCollections.some((c) => c.id === newParentId)) {
    return { ok: false, error: "destination_not_found" };
  }

  if (source.parentId === newParentId) {
    return { ok: true, collection: source };
  }

  const folderNodes = toFolderTreeNodes(existingCollections);
  const structuralValidation = validateFolderMove(collectionId, newParentId, folderNodes);
  if (!structuralValidation.valid) {
    return { ok: false, error: mapFolderMoveReason(structuralValidation.reason) };
  }

  const nameValidation = validateCollectionName(
    source.name,
    existingCollections,
    newParentId,
    collectionId,
  );
  if (!nameValidation.ok) {
    // source.name is always an already-validated, non-empty, in-length
    // name (accepted by this same validator at create/rename time), so
    // "empty"/"too_long" are structurally unreachable from this call
    // site — only "duplicate" (a sibling-name collision at the
    // destination) can genuinely occur here.
    if (nameValidation.error !== "duplicate") {
      throw new Error(
        `moveVocabularyCollection: unexpected name validation error "${nameValidation.error}" for an already-valid existing folder name`,
      );
    }
    return { ok: false, error: "duplicate" };
  }

  const movedCollection: VocabularyCollection = { ...source, parentId: newParentId };
  writeCollections(existingCollections.map((c) => (c.id === collectionId ? movedCollection : c)));
  return { ok: true, collection: movedCollection };
}

export function listVocabularyCollectionMemberships(): VocabularyCollectionMembership[] {
  return readMemberships();
}

/** Raw rows for one Collection — may include memberships whose
 * `savedVocabularyItemId` no longer resolves to a real item (this module
 * cannot know that; see the architecture comment above). Phase 3B's
 * read-model layer is where that gets filtered for learner-facing
 * display. */
export function listMembershipsForCollection(
  collectionId: string,
): VocabularyCollectionMembership[] {
  return readMemberships().filter((m) => m.collectionId === collectionId);
}

/** Raw rows for one item — may include memberships whose `collectionId`
 * no longer resolves to a real Collection (e.g. a Collection deleted by
 * a path other than `deleteVocabularyCollection`, or manually-edited
 * storage). Same read-model deferral as above. */
export function listMembershipsForItem(
  savedVocabularyItemId: string,
): VocabularyCollectionMembership[] {
  return readMemberships().filter(
    (m) => m.savedVocabularyItemId === savedVocabularyItemId,
  );
}

/**
 * Idempotent for a given (collectionId, savedVocabularyItemId) pair —
 * calling this twice yields exactly one membership row, checked by
 * scanning existing memberships before writing, the same "resolve
 * existing before minting" shape `resolveOrCreateSavedVocabularyItemId`
 * already uses one layer up. Membership identity is the pair alone —
 * never term, normalizedTerm, source id, or lessonId, none of which this
 * module even has access to.
 *
 * A no-op when `collectionId` doesn't resolve to a stored Collection —
 * checked because Collection existence is this module's own domain, and
 * checking it here means the API itself can never produce a dangling-
 * collection-reference membership; that state is only reachable by
 * bypassing this function (e.g. direct storage edits), exactly the
 * scenario the dangling-row verifier fixtures exercise. Never checks
 * `savedVocabularyItemId` existence — that would require importing
 * `vocabularyIdentityStorage.ts`, which this module must not do.
 *
 * Folder Hierarchy Phase 8 — returns `boolean` (was `void`) so a caller
 * can tell "the membership is now guaranteed to exist" (`true`, whether
 * freshly written or already present) apart from "the target Collection
 * didn't exist at commit time" (`false`, the existing no-op above, now
 * surfaced rather than silently swallowed). This exists for the
 * hierarchical Add-to-Collection picker: a nested folder is more likely
 * to be deleted out from under an open picker (via Organization Manager,
 * possibly in another tab) than a root ever was, and the picker must
 * never claim a row is checked when the write silently no-op'd. The
 * existence check itself is unchanged — still a fresh read, still the
 * only thing standing between this API and a dangling-collection
 * membership; callers that don't need the result may keep discarding it
 * exactly as before, since ignoring a return value is always valid.
 */
export function addItemToCollection(
  collectionId: string,
  savedVocabularyItemId: string,
): boolean {
  const collectionExists = readCollections().some((c) => c.id === collectionId);
  if (!collectionExists) return false;

  const existingMemberships = readMemberships();
  const alreadyMember = existingMemberships.some(
    (m) =>
      m.collectionId === collectionId &&
      m.savedVocabularyItemId === savedVocabularyItemId,
  );
  if (alreadyMember) return true;

  const membership: VocabularyCollectionMembership = {
    id: createMembershipId(),
    collectionId,
    savedVocabularyItemId,
    addedAt: new Date().toISOString(),
  };
  writeMemberships([...existingMemberships, membership]);
  return true;
}

/** A no-op, not an error, when no matching membership exists — same
 * "remove is always safe to call" convention as every other remove
 * function in this codebase. */
export function removeItemFromCollection(
  collectionId: string,
  savedVocabularyItemId: string,
): void {
  writeMemberships(
    readMemberships().filter(
      (m) =>
        !(
          m.collectionId === collectionId &&
          m.savedVocabularyItemId === savedVocabularyItemId
        ),
    ),
  );
}

/**
 * The cascade hook `vocabularyIdentityStorage.ts`'s
 * `removeSavedVocabularyItemById` calls so that deleting a learner-owned
 * vocabulary item removes every Collection's membership for it too, as
 * part of the canonical deletion invariant rather than a UI-only cleanup
 * step. Removes across every Collection unconditionally — this module
 * cannot know (and does not need to know) which Collections were
 * affected; the caller doesn't need that either.
 */
export function removeMembershipsForSavedVocabularyItemId(
  savedVocabularyItemId: string,
): void {
  writeMemberships(
    readMemberships().filter(
      (m) => m.savedVocabularyItemId !== savedVocabularyItemId,
    ),
  );
}
