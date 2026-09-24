/**
 * VOC-10 Phase 3A — Collections/Albums, the learner-created organizational
 * layer on top of the learner-owned vocabulary identity (`VOC-08`
 * Foundation A/`vocabularyIdentity.types.ts`).
 *
 * Product model: a `SavedVocabularyItem` may belong to zero, one, or many
 * Collections; adding/removing it from a Collection never duplicates or
 * moves the underlying item; deleting a Collection never deletes the
 * vocabulary it contained. Collections are independent of provenance,
 * sourceKind, scheduler state and Favorite state — none of that is read or
 * written here.
 *
 * Two separate records (never an embedded `savedVocabularyItemIds[]` array
 * on `VocabularyCollection`) — a real many-to-many join, the same shape
 * `VocabularyProvenance` already uses to link a `SavedVocabularyItem` to its
 * source. This is what makes removing one item from one collection, or
 * cascading a delete in either direction, a "filter rows by one id"
 * operation instead of a "find and rewrite every array that might contain
 * this id" one.
 *
 * Folder Hierarchy Phase 1B: `VocabularyCollection` evolved in place into
 * the hierarchy-capable entity — no parallel `VocabularyFolder` type exists
 * or is planned. `parentId` is the ONLY new field; there is deliberately no
 * stored `depth`, no ancestor-path array, no `childIds` array — the tree
 * stays normalized by parent reference alone, and depth/ancestry/subtree
 * height are always DERIVED by walking `parentId` via the pure functions in
 * `lib/vocabulary/folderTree.ts` (never re-implemented here). Root folders
 * have `parentId === null` and sit at depth 1; the maximum depth (4) and
 * every tree invariant live in that module, not this one.
 */

/**
 * A learner-created folder (root or nested — the same shape either way).
 * `id` is opaque and locally minted (see `localId.ts`) — never derived from
 * `name`. Renaming only ever changes `name`; `id`/`parentId`/`createdAt`
 * are otherwise immutable for the folder's lifetime (moving a folder,
 * i.e. changing its `parentId` through a dedicated move operation, is a
 * later, separately-reviewable phase — Phase 1B never mutates an existing
 * folder's `parentId`).
 */
export type VocabularyCollection = {
  id: string;
  name: string;
  /** `null` = root (depth 1). A real folder id = that folder's parent.
   * Never derive tree structure from anything else stored here. */
  parentId: string | null;
  createdAt: string;
};

/**
 * One (collectionId, savedVocabularyItemId) link. Carries its own opaque
 * `id` rather than using the pair as the row's identity — the same
 * convention `VocabularyProvenance` already uses for a structurally
 * identical join record, chosen there (and reused here) so every row has
 * exactly one primary key column, which is also what a future backend sync
 * (`PLAT-02`'s per-row UUIDv7 direction) expects.
 *
 * `savedVocabularyItemId` is an opaque reference this domain stores and
 * compares by equality only — it is never resolved, dereferenced, or
 * validated against the live vocabulary set here. That resolution belongs
 * to a higher composition/read-model layer (Phase 3B), specifically so
 * `vocabularyCollectionStorage.ts` never needs to import
 * `vocabularyIdentityStorage.ts` to answer "does this item still exist" —
 * see that file's own architecture comment for why the dependency only
 * runs the other way.
 */
export type VocabularyCollectionMembership = {
  id: string;
  collectionId: string;
  savedVocabularyItemId: string;
  addedAt: string;
};

/**
 * V1 name-validation failure reasons, returned as a value rather than
 * thrown — a learner typing an empty or duplicate Collection name is
 * expected, valid input to reject with a message, not a caller bug (unlike
 * e.g. `resolveOrCreateSavedVocabularyItemId`'s throw, which guards a case
 * every real call site should already have made impossible).
 *
 * Phase 1B: `"duplicate"` is decided case-insensitively on the trimmed
 * name, scoped to SIBLINGS only (same `parentId` — root folders are
 * siblings of one another) — never globally across the whole tree. This is
 * a UX validation rule only; Collection identity always remains the opaque
 * `id`, never the name, so this check never doubles as a lookup key.
 */
export type VocabularyCollectionNameError = "empty" | "too_long" | "duplicate";

/**
 * Phase 1B: failure reasons specific to the PARENT a new folder is being
 * created under — reachable only when a non-null `parentId` is passed to
 * `createVocabularyCollection`, which no shipped UI does yet (every current
 * call site omits `parentId`, defaulting to a root creation, so these are
 * unreachable through the learner-facing app today). Kept as a separate
 * union from `VocabularyCollectionNameError` rather than folded into it,
 * since `RenameVocabularyCollectionResult` can never produce these (rename
 * never touches a folder's parent) and shouldn't advertise that it could.
 *
 * - `parent_not_found` — the given `parentId` does not resolve to any
 *   folder.
 * - `parent_corrupted` — `parentId` resolves to a real folder, but that
 *   folder's own ancestor chain cannot be safely walked (a cycle, a
 *   self-parent, a missing ancestor further up, or a duplicate id anywhere
 *   in the tree) — see `validateCreateChildFolder` in
 *   `lib/vocabulary/folderTree.ts`, reused here rather than re-implemented.
 * - `max_depth_exceeded` — the parent is real and its own ancestry is
 *   sound, but it already sits at the maximum depth.
 */
export type VocabularyCollectionParentError =
  | "parent_not_found"
  | "parent_corrupted"
  | "max_depth_exceeded";

export type VocabularyCollectionCreateError =
  | VocabularyCollectionNameError
  | VocabularyCollectionParentError;

export type CreateVocabularyCollectionResult =
  | { ok: true; collection: VocabularyCollection }
  | { ok: false; error: VocabularyCollectionCreateError };

export type RenameVocabularyCollectionResult =
  | { ok: true; collection: VocabularyCollection }
  | { ok: false; error: VocabularyCollectionNameError | "not_found" };

/**
 * Phase 1B interim delete safety: a Collection that has real child folders
 * refuses to delete rather than recursively deleting them, orphaning them,
 * or silently promoting them to its own parent — recursive subtree
 * deletion is a later, separately-reviewable phase. No shipped UI can
 * reach this today (nothing creates a non-root folder yet), but the
 * storage API itself must not allow a programmatic caller (e.g. a future
 * phase, or this phase's own verifier fixtures) to silently orphan real
 * child folders.
 */
export type VocabularyCollectionDeleteError = "has_child_folders";

export type DeleteVocabularyCollectionResult =
  | { ok: true }
  | { ok: false; error: VocabularyCollectionDeleteError };

/**
 * Folder Hierarchy Phase 6 — reasons `moveVocabularyCollection` can reject
 * a move.
 *
 * `source_not_found`/`destination_not_found` are a storage-level SPLIT of
 * `folderTree.ts`'s single generic `"not_found"` (`FolderMoveValidationReason`)
 * — the two failures need different Manager reactions (a missing source
 * ends the whole move interaction; a missing destination just means
 * picking again), so `moveVocabularyCollection` resolves existence for
 * BOTH sides itself, before `validateFolderMove` is ever called; that
 * function's own `"not_found"` is therefore structurally unreachable from
 * this union's perspective. `self`/`descendant`/`depth_exceeded`/
 * `corrupted` are reused verbatim from `FolderMoveValidationReason` —
 * never re-derived, never redefined here.
 *
 * `duplicate` is new: a sibling-name collision at the DESTINATION,
 * checked the same way `VocabularyCollectionNameError`'s own `"duplicate"`
 * already is for create/rename, just scoped to the destination's existing
 * children rather than a name being typed — kept as its own value in
 * THIS union (not literally reused from `VocabularyCollectionNameError`)
 * since move's reason set is otherwise structural, not name-validation
 * shaped, and the two "duplicate" cases warrant different learner-facing
 * copy (see `formatVocabularyCollectionMoveError`).
 *
 * Deliberately no `same_parent`/`no_op` value (owner-locked): moving a
 * folder to its own current parent (or root to root) is a harmless,
 * ordinary SUCCESS at the storage layer — see
 * `moveVocabularyCollection`'s own no-op short-circuit — never an error.
 */
export type VocabularyCollectionMoveError =
  | "source_not_found"
  | "destination_not_found"
  | "self"
  | "descendant"
  | "depth_exceeded"
  | "duplicate"
  | "corrupted";

export type MoveVocabularyCollectionResult =
  | { ok: true; collection: VocabularyCollection }
  | { ok: false; error: VocabularyCollectionMoveError };

/**
 * Folder Hierarchy Phase 7 — reasons `deleteVocabularyCollectionSubtree`
 * can reject a recursive delete.
 *
 * - `not_found` — the source Collection no longer exists.
 * - `corrupted` — `getFolderSubtreeIds` could not prove the source's own
 *   subtree safe (duplicate id anywhere, unwalkable source ancestry, or a
 *   cycle within the subtree itself) — see that function's own contract.
 * - `impact_changed` — owner-locked: the FRESH destructive impact at
 *   commit time (both the Collection-id set AND the membership-
 *   association set — never counts alone) differs from the
 *   `expectedImpact` the caller confirmed. Deletion is irreversible, so
 *   this is a strictly WIDER commit-time guard than Move's own
 *   revalidation ever needed — a stale Move candidate can only ever fail
 *   safely (writing nothing), but an unprotected stale delete could
 *   silently enlarge or shrink exactly what gets destroyed relative to
 *   what the learner actually saw and agreed to.
 */
export type VocabularyCollectionDeleteSubtreeError = "not_found" | "corrupted" | "impact_changed";

/**
 * The STABLE, COMPARABLE identity of one destructive membership removal —
 * never a raw membership row's own opaque `id` (two logically identical
 * association sets, computed at two different moments, would otherwise
 * compare as different merely because the underlying rows happen to carry
 * different mint-time ids). Built from the exact fields that already
 * define membership identity: `${collectionId}:${savedVocabularyItemId}`.
 * `:` is a safe separator — `createDefaultLocalIdFactory` never produces
 * an id containing one.
 */
export type VocabularyCollectionMembershipAssociationKey = string;

/**
 * The exact destructive impact a learner confirmed, in the shape
 * `deleteVocabularyCollectionSubtree` re-derives fresh and compares
 * against at commit time. Owner-locked: comparison is SET-based on BOTH
 * fields, never a count — two impact sets of equal size are still
 * different if their members differ (e.g. a same-count membership swap
 * inside the subtree must still be treated as changed).
 */
export type VocabularyCollectionDeleteSubtreeExpectedImpact = {
  deletedCollectionIds: string[];
  membershipAssociationKeys: VocabularyCollectionMembershipAssociationKey[];
};

export type DeleteVocabularyCollectionSubtreeResult =
  | {
      ok: true;
      deletedCollectionIds: string[];
      deletedParentId: string | null;
      deletedMembershipCount: number;
    }
  | { ok: false; error: VocabularyCollectionDeleteSubtreeError };

/** Trimmed-name length ceiling — a UI budget, not a storage limit. */
export const VOCABULARY_COLLECTION_NAME_MAX_LENGTH = 60;
