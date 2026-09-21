import type {
  CreateVocabularyCollectionResult,
  RenameVocabularyCollectionResult,
  VocabularyCollection,
  VocabularyCollectionMembership,
  VocabularyCollectionNameError,
} from "../../types/vocabularyCollection.types";
import { VOCABULARY_COLLECTION_NAME_MAX_LENGTH } from "../../types/vocabularyCollection.types";
import { createDefaultLocalIdFactory } from "../../lib/vocabulary/identity/localId";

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

function readCollections(): VocabularyCollection[] {
  return readStorageArray<VocabularyCollection>(VOCABULARY_COLLECTIONS_KEY);
}

function writeCollections(collections: VocabularyCollection[]) {
  writeStorageArray(VOCABULARY_COLLECTIONS_KEY, collections);
}

function readMemberships(): VocabularyCollectionMembership[] {
  return readStorageArray<VocabularyCollectionMembership>(
    VOCABULARY_COLLECTION_MEMBERSHIPS_KEY,
  );
}

function writeMemberships(memberships: VocabularyCollectionMembership[]) {
  writeStorageArray(VOCABULARY_COLLECTION_MEMBERSHIPS_KEY, memberships);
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
 */
function validateCollectionName(
  rawName: string,
  existingCollections: VocabularyCollection[],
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
      normalizeForNameComparison(collection.name) === normalizedIncoming,
  );
  if (hasDuplicate) return { ok: false, error: "duplicate" };

  return { ok: true, trimmedName };
}

export function listVocabularyCollections(): VocabularyCollection[] {
  return readCollections();
}

/**
 * Rejects on invalid/duplicate input rather than silently renaming or
 * suffixing it (owner-locked) — the caller decides what to show the
 * learner. `id`/`createdAt` are always freshly minted here; nothing else
 * in this module can produce a `VocabularyCollection`.
 */
export function createVocabularyCollection(
  name: string,
): CreateVocabularyCollectionResult {
  const existingCollections = readCollections();
  const validation = validateCollectionName(name, existingCollections);
  if (!validation.ok) return validation;

  const collection: VocabularyCollection = {
    id: createCollectionId(),
    name: validation.trimmedName,
    createdAt: new Date().toISOString(),
  };

  writeCollections([...existingCollections, collection]);
  return { ok: true, collection };
}

/**
 * Preserves `id`/`createdAt` unconditionally — only `name` can change.
 * `not_found` when `collectionId` doesn't resolve to a stored Collection;
 * validating that is within this module's own domain (Collection
 * records), unlike resolving a `savedVocabularyItemId`.
 */
export function renameVocabularyCollection(
  collectionId: string,
  name: string,
): RenameVocabularyCollectionResult {
  const existingCollections = readCollections();
  const target = existingCollections.find((c) => c.id === collectionId);
  if (!target) return { ok: false, error: "not_found" };

  const validation = validateCollectionName(name, existingCollections, collectionId);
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
 * A no-op (not an error) when `collectionId` doesn't exist, matching this
 * codebase's existing "remove" convention (e.g.
 * `removeSavedVocabularyItemById`) of filtering unconditionally rather
 * than requiring the caller to check existence first.
 */
export function deleteVocabularyCollection(collectionId: string): void {
  writeCollections(readCollections().filter((c) => c.id !== collectionId));
  writeMemberships(
    readMemberships().filter((m) => m.collectionId !== collectionId),
  );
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
 */
export function addItemToCollection(
  collectionId: string,
  savedVocabularyItemId: string,
): void {
  const collectionExists = readCollections().some((c) => c.id === collectionId);
  if (!collectionExists) return;

  const existingMemberships = readMemberships();
  const alreadyMember = existingMemberships.some(
    (m) =>
      m.collectionId === collectionId &&
      m.savedVocabularyItemId === savedVocabularyItemId,
  );
  if (alreadyMember) return;

  const membership: VocabularyCollectionMembership = {
    id: createMembershipId(),
    collectionId,
    savedVocabularyItemId,
    addedAt: new Date().toISOString(),
  };
  writeMemberships([...existingMemberships, membership]);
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
