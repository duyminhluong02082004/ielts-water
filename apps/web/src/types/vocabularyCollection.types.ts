/**
 * VOC-10 Phase 3A — Collections/Albums, the learner-created organizational
 * layer on top of the learner-owned vocabulary identity (`VOC-08`
 * Foundation A/`vocabularyIdentity.types.ts`).
 *
 * Product model, locked: Photos albums, not folders. A `SavedVocabularyItem`
 * may belong to zero, one, or many Collections; adding/removing it from a
 * Collection never duplicates or moves the underlying item; deleting a
 * Collection never deletes the vocabulary it contained. Collections are
 * independent of provenance, sourceKind, scheduler state and Favorite state
 * — none of that is read or written here.
 *
 * Two separate records (never an embedded `savedVocabularyItemIds[]` array
 * on `VocabularyCollection`) — a real many-to-many join, the same shape
 * `VocabularyProvenance` already uses to link a `SavedVocabularyItem` to its
 * source. This is what makes removing one item from one collection, or
 * cascading a delete in either direction, a "filter rows by one id"
 * operation instead of a "find and rewrite every array that might contain
 * this id" one.
 */

/**
 * A learner-created album. `id` is opaque and locally minted (see
 * `localId.ts`) — never derived from `name`. Renaming only ever changes
 * `name`; `id`/`createdAt` are immutable for the Collection's lifetime.
 * Flat in V1 — no parent/child relationship between Collections.
 */
export type VocabularyCollection = {
  id: string;
  name: string;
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
 * every real call site should already have made impossible). `"duplicate"`
 * is decided case-insensitively on the trimmed name — this is a UX
 * validation rule only; Collection identity always remains the opaque
 * `id`, never the name, so this check never doubles as a lookup key.
 */
export type VocabularyCollectionNameError = "empty" | "too_long" | "duplicate";

export type CreateVocabularyCollectionResult =
  | { ok: true; collection: VocabularyCollection }
  | { ok: false; error: VocabularyCollectionNameError };

export type RenameVocabularyCollectionResult =
  | { ok: true; collection: VocabularyCollection }
  | { ok: false; error: VocabularyCollectionNameError | "not_found" };

/** Trimmed-name length ceiling — a UI budget, not a storage limit. */
export const VOCABULARY_COLLECTION_NAME_MAX_LENGTH = 60;
