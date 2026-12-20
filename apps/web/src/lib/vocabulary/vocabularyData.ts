import { readingLessonBundles } from "../../data/reading/reading-lessons";
import {
  listAllManualLexiconSelections,
  removeManualLexiconSelection,
} from "../../storage/reading-study/manualLexiconStorage";
import {
  getUnresolvedSavedVocabularyCount,
  listSavedVocabularyItems,
  listVocabularyProvenanceRecords,
  removeSavedVocabularyItemById,
} from "../../storage/reading-study/vocabularyIdentityStorage";
import {
  buildManualLexiconSelectionMapForClassification,
  buildTeacherLexiconMapForClassification,
} from "./identity/classifyVocabularySource";
import type {
  LexiconEntry,
  ManualLexiconSelection,
  SavedLexiconStatus,
} from "../../types/readingStudy.types";
import type {
  VocabularyProvenance,
  VocabularySourceKind,
} from "../../types/vocabularyIdentity.types";
import type { VocabQuizPoolItem } from "../reading-study/vocabQuizBuilder";
import { isVocabularyItemDue } from "./reviewQueue";
import {
  listMembershipsForItem,
  listVocabularyCollectionMemberships,
  listVocabularyCollections,
} from "../../storage/reading-study/vocabularyCollectionStorage";
import type {
  VocabularyCollection,
  VocabularyCollectionCreateError,
  VocabularyCollectionDeleteSubtreeError,
  VocabularyCollectionMoveError,
} from "../../types/vocabularyCollection.types";
import {
  getFolderAncestorChain,
  getFolderDepth,
  getFolderSubtreeIds,
  validateFolderMove,
  type FolderTreeNode,
} from "./folderTree";

export type UnifiedVocabularyItem = {
  id: string; // entryId or manual selection id — legacy compatibility field, unchanged
  /**
   * VOC-10 Phase 0 — the real learner-owned identity (`SavedVocabularyItem.id`),
   * additive alongside `id` above. `id` keeps its existing (source-ref)
   * meaning for every current consumer; this field exists so future
   * Favorites/Collections work has a stable id to key on without repointing
   * anything that reads `id` today.
   */
  savedVocabularyItemId: string;
  term: string;
  normalizedTerm: string;
  type?: string;
  level?: string;
  ipaUK?: string;
  ipaUS?: string;
  audioUK?: string;
  audioUS?: string;
  meaningVi: string;
  simpleMeaningEn?: string;
  academicMeaningEn?: string;
  contextSentence?: string;
  contextMeaningVi?: string;
  collocations: string[];
  synonyms: string[];
  antonyms: string[];
  wordFamily?: {
    noun?: string[];
    verb?: string[];
    adjective?: string[];
    adverb?: string[];
  };
  sourceKind: VocabularySourceKind;
  /** Which skill the saved word came from; absent means Reading (teacher lexicon, manual selections). */
  skill?: VocabularyProvenance["skill"];
  lessonId: string;
  lessonTitle: string;
  savedAt: string;
  status: SavedLexiconStatus;
  difficulty: number;
  reviewCount: number;
  correctCount: number;
  wrongCount: number;
  lastReviewedAt?: string;
  nextReviewAt?: string;
  reviewIntervalDays?: number;
  userNote?: string;
  /**
   * VOC-10 Phase 1B — normalized from `SavedVocabularyItem.isFavorite`
   * (`saved.isFavorite === true`), never left as `undefined`. The read
   * model never needs to distinguish "never favorited" from "explicitly
   * unfavorited" — both are `false` here, matching the persisted field's
   * own "absence means not favorited" contract.
   */
  isFavorite: boolean;
  rawEntry?: LexiconEntry;
  rawManualSelection?: ManualLexiconSelection;
};

export type VocabularyFilterQuery = {
  searchQuery?: string;
  status?: "all" | SavedLexiconStatus;
  lessonId?: "all" | string;
  level?: "all" | string;
  sourceKind?: "all" | VocabularySourceKind;
  /** Keeps only words the review scheduler considers due right now. */
  dueOnly?: boolean;
  /** Keeps only favorited words — independent of every other filter here. */
  favoritesOnly?: boolean;
  sort?: "newest" | "oldest" | "az" | "za" | "review_needed" | "due_soonest";
};

export type VocabularyOverviewStats = {
  total: number;
  learning: number;
  known: number;
  newItems: number;
  lessonsCoveredCount: number;
  /**
   * VOC-08 Foundation B — the unresolved-row cutover audit's acceptance
   * requirement: legacy rows quarantined because their lexical source no
   * longer resolves (see `UnresolvedLegacyVocabularyRow`) must never be
   * silently invisible. `total` above represents only real, resolvable
   * vocabulary (never quarantined rows) — this is the separate,
   * inspectable count, not folded into `total` and not a new dashboard
   * card by itself.
   */
  unresolvedCount: number;
};

const SKILL_LESSON_FALLBACK: Record<VocabularyProvenance["skill"], string> = {
  reading: "Bài Reading",
  listening: "Bài Listening",
  writing: "Bài Writing",
  speaking: "Bài Speaking",
};

const CONTEXT_LABELS: Record<VocabularyProvenance["skill"], string> = {
  reading: "Ngữ cảnh bài đọc",
  listening: "Ngữ cảnh bài nghe",
  writing: "Ngữ cảnh bài viết",
  speaking: "Ngữ cảnh bài nói",
};

/** How to introduce `contextSentence`: an AI/mistake note is a note; real context is named after its skill. */
export function getContextLabel(item: Pick<UnifiedVocabularyItem, "sourceKind" | "skill">): { label: string; isNote: boolean } {
  if (item.sourceKind === "mistake") return { label: "Ghi chú", isNote: true };
  return { label: CONTEXT_LABELS[item.skill ?? "reading"], isNote: false };
}

function normalizeString(str: string): string {
  return str.trim().toLowerCase();
}

/**
 * Builds a fast lookup map of lesson titles by testId.
 */
export function getLessonTitleMap(): Map<string, string> {
  const map = new Map<string, string>();
  for (const bundle of readingLessonBundles) {
    map.set(bundle.lesson.testId, bundle.lesson.title);
  }
  return map;
}

/**
 * VOC-08 Foundation B2 — reads all saved vocabulary items and transforms
 * them into the existing `UnifiedVocabularyItem` shape, now composed from
 * `SavedVocabularyItem` + `VocabularyProvenance` (the learner-owned
 * identity model) instead of the legacy entryId-keyed `SavedLexiconItem`.
 *
 * `UnifiedVocabularyItem.id` deliberately keeps its ORIGINAL meaning — the
 * source reference (a Teacher Lexicon entryId or a ManualLexiconSelection
 * id) — never the new opaque `SavedVocabularyItem.id`. This is a
 * structural cutover only: `VocabularyCard.tsx` and others already call
 * `removeManualLexiconSelection(item.id)`/`updateManualLexiconSelectionNote
 * (item.id, ...)` directly against that source id for manual/quick-
 * translate items, alongside the (separately repointed)
 * `removeSavedLexiconItem`/`updateSavedLexiconItemFields`. Changing what
 * `.id` means here would silently break that existing behavior — exactly
 * the kind of redesign Foundation B must not introduce. VOC-10 Phase 0
 * adds `savedVocabularyItemId` (= `saved.id`) alongside `.id` rather than
 * repointing it — additive, not a redefinition, the same non-breaking
 * pattern Foundation B established. `term`/`normalizedTerm` DO come from
 * the identity model directly
 * (`SavedVocabularyItem.term`/`.normalizedTerm`, Foundation A2's canonical
 * fields) rather than being re-derived from content on every read.
 *
 * `buildTeacherLexiconMapForClassification`/
 * `buildManualLexiconSelectionMapForClassification` are imported from the
 * identity module's own classification helper rather than duplicated here
 * — this is the exact "duplication resolves in one step" moment
 * Foundation A's own comments anticipated when that helper was first
 * extracted.
 */
export function loadAllSavedVocabularyItems(): UnifiedVocabularyItem[] {
  const savedVocabularyItems = listSavedVocabularyItems();
  const provenanceRecords = listVocabularyProvenanceRecords();
  const manualSelections = listAllManualLexiconSelections();
  const teacherMap = buildTeacherLexiconMapForClassification();
  const manualMap = buildManualLexiconSelectionMapForClassification(manualSelections);
  const lessonTitleMap = getLessonTitleMap();

  const provenanceBySavedId = new Map<string, VocabularyProvenance>();
  for (const provenance of provenanceRecords) {
    if (!provenanceBySavedId.has(provenance.savedVocabularyItemId)) {
      provenanceBySavedId.set(provenance.savedVocabularyItemId, provenance);
    }
  }

  const results: UnifiedVocabularyItem[] = [];

  for (const saved of savedVocabularyItems) {
    const provenance = provenanceBySavedId.get(saved.id);
    if (!provenance) continue; // should not happen; skip rather than fabricate a source.

    // 1. Teacher Lexicon
    if (provenance.sourceKind === "teacher" && provenance.authoredContentRef) {
      const entry = teacherMap.get(provenance.authoredContentRef)?.entry;
      // Content removed/renamed since this item was saved or migrated —
      // the same "no real lexical source" case Foundation A2's migration
      // quarantines, now caught live. Never fall back to raw-id display;
      // exclude, per the locked unresolved-row policy.
      if (!entry) continue;

      const lessonTitle =
        lessonTitleMap.get(provenance.sourceRef) || provenance.sourceRef;

      results.push({
        id: provenance.authoredContentRef,
        savedVocabularyItemId: saved.id,
        term: saved.term,
        normalizedTerm: saved.normalizedTerm,
        type: entry.type,
        level: entry.level,
        ipaUK: entry.ipaUK,
        ipaUS: entry.ipaUS,
        audioUK: entry.audioUK,
        audioUS: entry.audioUS,
        meaningVi: entry.meaningVi,
        simpleMeaningEn: entry.simpleMeaningEn,
        academicMeaningEn: entry.academicMeaningEn,
        contextSentence: entry.originalSentence || entry.exampleBank?.[0]?.en,
        contextMeaningVi: entry.contextMeaningVi || entry.exampleBank?.[0]?.vi,
        collocations: entry.collocations || [],
        synonyms: entry.synonyms || [],
        antonyms: entry.antonyms || [],
        wordFamily: entry.wordFamily,
        sourceKind: "teacher",
        lessonId: provenance.sourceRef,
        lessonTitle,
        savedAt: saved.createdAt,
        status: saved.status || "new",
        difficulty: saved.difficulty || 3,
        reviewCount: saved.reviewCount || 0,
        correctCount: saved.correctCount || 0,
        wrongCount: saved.wrongCount || 0,
        lastReviewedAt: saved.lastReviewedAt,
        nextReviewAt: saved.nextReviewAt,
        reviewIntervalDays: saved.reviewIntervalDays,
        userNote: saved.userNote,
        isFavorite: saved.isFavorite === true,
        rawEntry: entry,
      });
      continue;
    }

    // 2. Manual selection / Quick Translate
    if (
      (provenance.sourceKind === "manual" ||
        provenance.sourceKind === "quick_translate") &&
      provenance.occurrenceRef
    ) {
      const manual = manualMap.get(provenance.occurrenceRef);
      // The underlying selection was deleted without a cascade — see the
      // identity audit's deletion-cascade findings (every known UI path
      // does cascade; this is the defensive edge, not the normal case).
      if (!manual) continue;

      const lessonTitle =
        lessonTitleMap.get(provenance.sourceRef) || manual.lessonId;
      // RD-22B: a Quick Translate save is a PassageManualLexiconSelection
      // with source "QUICK_TRANSLATE" — same storage/shape as a Manual
      // Selection, distinguished only by this field.
      const isQuickTranslate =
        "source" in manual && manual.source === "QUICK_TRANSLATE";
      const quickTranslateText =
        "translatedText" in manual ? manual.translatedText : undefined;

      results.push({
        id: provenance.occurrenceRef,
        savedVocabularyItemId: saved.id,
        term: saved.term,
        normalizedTerm: saved.normalizedTerm,
        type: "từ chọn",
        meaningVi:
          (isQuickTranslate ? quickTranslateText : undefined) ||
          manual.note ||
          "Đoạn văn lưu từ bài đọc",
        contextSentence: manual.contextSentence,
        collocations: [],
        synonyms: [],
        antonyms: [],
        sourceKind: isQuickTranslate ? "quick_translate" : "manual",
        lessonId: provenance.sourceRef,
        lessonTitle,
        savedAt: saved.createdAt,
        status: saved.status || "new",
        difficulty: saved.difficulty || 3,
        reviewCount: saved.reviewCount || 0,
        correctCount: saved.correctCount || 0,
        wrongCount: saved.wrongCount || 0,
        lastReviewedAt: saved.lastReviewedAt,
        nextReviewAt: saved.nextReviewAt,
        reviewIntervalDays: saved.reviewIntervalDays,
        userNote: manual.note,
        isFavorite: saved.isFavorite === true,
        rawManualSelection: manual,
      });
      continue;
    }

    // 3. VOC-04 (V5-08) / VOC-11 — saved from a wrong answer, or brought
    // down from the account: no local content to resolve, so it shows the
    // meaning and sentence copied when it was saved.
    if (
      (provenance.sourceKind === "mistake" ||
        provenance.sourceKind === "account") &&
      provenance.snapshot
    ) {
      const snapshot = provenance.snapshot;
      results.push({
        id: saved.id,
        savedVocabularyItemId: saved.id,
        term: saved.term,
        normalizedTerm: saved.normalizedTerm,
        meaningVi: snapshot.meaningVi || "Từ đã lưu",
        contextSentence: snapshot.contextSentence,
        collocations: [],
        synonyms: [],
        antonyms: [],
        sourceKind: provenance.sourceKind,
        skill: provenance.skill,
        lessonId: provenance.sourceRef,
        // Never the raw lesson id: a learner-facing fallback instead.
        lessonTitle:
          snapshot.lessonTitle ||
          lessonTitleMap.get(provenance.sourceRef) ||
          SKILL_LESSON_FALLBACK[provenance.skill],
        savedAt: saved.createdAt,
        status: saved.status || "new",
        difficulty: saved.difficulty || 3,
        reviewCount: saved.reviewCount || 0,
        correctCount: saved.correctCount || 0,
        wrongCount: saved.wrongCount || 0,
        lastReviewedAt: saved.lastReviewedAt,
        nextReviewAt: saved.nextReviewAt,
        reviewIntervalDays: saved.reviewIntervalDays,
        userNote: saved.userNote,
        isFavorite: saved.isFavorite === true,
      });
      continue;
    }

    // No branch matched (an inconsistent provenance record) — skip
    // rather than fabricate a source, same locked rule as above.
  }

  return results;
}

/**
 * Filters and sorts unified vocabulary items.
 */
export function filterAndSortVocabularyItems(
  items: UnifiedVocabularyItem[],
  query: VocabularyFilterQuery,
): UnifiedVocabularyItem[] {
  let filtered = [...items];

  // 1. Text search
  if (query.searchQuery && query.searchQuery.trim()) {
    const q = normalizeString(query.searchQuery);
    filtered = filtered.filter(
      (item) =>
        item.normalizedTerm.includes(q) ||
        normalizeString(item.meaningVi).includes(q) ||
        (item.simpleMeaningEn && normalizeString(item.simpleMeaningEn).includes(q)) ||
        (item.userNote && normalizeString(item.userNote).includes(q)),
    );
  }

  // 2. Status filter
  if (query.status && query.status !== "all") {
    filtered = filtered.filter((item) => item.status === query.status);
  }

  // 3. Lesson filter
  if (query.lessonId && query.lessonId !== "all") {
    filtered = filtered.filter((item) => item.lessonId === query.lessonId);
  }

  // 4. Level filter
  if (query.level && query.level !== "all") {
    filtered = filtered.filter((item) => item.level === query.level);
  }

  // 5. Source kind filter
  if (query.sourceKind && query.sourceKind !== "all") {
    filtered = filtered.filter((item) => item.sourceKind === query.sourceKind);
  }

  // 6. Due-for-review filter
  if (query.dueOnly) {
    const now = new Date();
    filtered = filtered.filter((item) => isVocabularyItemDue(item, now));
  }

  // 7. Favorites filter — independent of every filter above, composes with
  // all of them (search, status, lesson, level, source, due).
  if (query.favoritesOnly) {
    filtered = filtered.filter((item) => item.isFavorite);
  }

  // 8. Sort
  const sort = query.sort || "newest";
  filtered.sort((a, b) => {
    switch (sort) {
      case "newest":
        return new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime();
      case "oldest":
        return new Date(a.savedAt).getTime() - new Date(b.savedAt).getTime();
      case "az":
        return a.term.localeCompare(b.term);
      case "za":
        return b.term.localeCompare(a.term);
      case "due_soonest": {
        // Never-reviewed words are due now, so they lead; the rest follow by
        // how overdue they are.
        const aDue = a.nextReviewAt ? Date.parse(a.nextReviewAt) : 0;
        const bDue = b.nextReviewAt ? Date.parse(b.nextReviewAt) : 0;
        return aDue - bDue;
      }
      case "review_needed":
        // Prioritize items with more wrong answers or never reviewed
        if (a.wrongCount !== b.wrongCount) {
          return b.wrongCount - a.wrongCount;
        }
        return a.reviewCount - b.reviewCount;
      default:
        return 0;
    }
  });

  return filtered;
}

/**
 * Calculates statistics for all saved vocabulary items.
 */
export function calculateVocabularyStats(items: UnifiedVocabularyItem[]): VocabularyOverviewStats {
  const lessonsSet = new Set<string>();
  let learning = 0;
  let known = 0;
  let newItems = 0;

  for (const item of items) {
    if (item.lessonId) lessonsSet.add(item.lessonId);
    if (item.status === "learning") learning++;
    else if (item.status === "known") known++;
    else newItems++;
  }

  return {
    total: items.length,
    learning,
    known,
    newItems,
    lessonsCoveredCount: lessonsSet.size,
    unresolvedCount: getUnresolvedSavedVocabularyCount(),
  };
}

/**
 * Converts unified vocabulary items into pool items for the quiz engine.
 */
export function buildGlobalVocabQuizPool(items: UnifiedVocabularyItem[]): VocabQuizPoolItem[] {
  return items.map((item) => ({
    itemKey: `${item.lessonId}:${item.id}`,
    savedVocabularyItemId: item.savedVocabularyItemId,
    entryId: item.id,
    lessonId: item.lessonId,
    lessonTitle: item.lessonTitle,
    prompt: item.term,
    answerText: item.meaningVi,
    // RD-22B: the quiz engine's VocabQuizSourceType union ("teacher" |
    // "looked_up" | "manual") predates "quick_translate" and is out of
    // this task's scope to extend — a Quick Translate save is a learner-
    // captured item with no authored entry behind it, same as a Manual
    // Selection, so it maps there explicitly rather than falling through
    // to "teacher" by default.
    sourceType: item.sourceKind === "teacher" ? "teacher" : "manual",
    level: item.level,
    createdAt: item.savedAt,
  }));
}

/**
 * VOC-10 Phase 3B — the composition/read-model layer Phase 3A's storage
 * boundary deliberately deferred to. `vocabularyCollectionStorage.ts`
 * cannot know whether a `savedVocabularyItemId` still resolves to a real
 * item (it must not import `vocabularyIdentityStorage.ts` at all — see
 * that module's own architecture comment); this file already imports both
 * sides (identity storage above, collection storage here), so this is
 * where "dangling membership rows never count, never render" is actually
 * enforced. No write-back GC happens here or anywhere in V1 — a dangling
 * row is silently excluded from every function below, on every read,
 * without ever being deleted from storage.
 */
export type VocabularyCollectionWithResolvedCount = VocabularyCollection & {
  resolvedMemberCount: number;
};

/**
 * Every Collection, with its member count computed from LIVE items only
 * — never the raw membership-row count, which could be inflated by rows
 * whose `savedVocabularyItemId` no longer resolves to anything (a deleted
 * item, or a manually-edited storage row). `items` is the caller's
 * already-loaded list (same pattern as `filterAndSortVocabularyItems`
 * taking `items` as a parameter rather than re-loading it), so this never
 * triggers a second, redundant `loadAllSavedVocabularyItems()` read.
 */
export function listVocabularyCollectionsWithResolvedCounts(
  items: UnifiedVocabularyItem[],
): VocabularyCollectionWithResolvedCount[] {
  const collections = listVocabularyCollections();
  const memberships = listVocabularyCollectionMemberships();
  const liveSavedVocabularyItemIds = new Set(
    items.map((item) => item.savedVocabularyItemId),
  );

  const resolvedCountByCollectionId = new Map<string, number>();
  for (const membership of memberships) {
    if (!liveSavedVocabularyItemIds.has(membership.savedVocabularyItemId)) {
      continue; // dangling item reference — excluded, never counted
    }
    resolvedCountByCollectionId.set(
      membership.collectionId,
      (resolvedCountByCollectionId.get(membership.collectionId) ?? 0) + 1,
    );
  }

  return collections.map((collection) => ({
    ...collection,
    resolvedMemberCount: resolvedCountByCollectionId.get(collection.id) ?? 0,
  }));
}

/**
 * Folder Hierarchy Phase 1B — the explicit, safest current UI-compatibility
 * contract: root folders only (`parentId === null`), for callers that
 * still assume Collections are flat (every shipped UI today).
 *
 * `listVocabularyCollectionsWithResolvedCounts` above deliberately still
 * returns EVERY folder, root or nested — it must not silently bury child
 * folders forever inside the generic composition API; a future Organization
 * Manager (Phase 2+) genuinely needs to see the whole tree through that
 * same function. This helper exists so a root-only caller doesn't need to
 * inline its own `.filter(c => c.parentId === null)` (and risk a future
 * caller forgetting it) — it composes ON TOP of the generic function
 * rather than duplicating its resolved-count logic.
 *
 * Not called from any UI yet in this phase (`VocabularyPage.tsx` /
 * `VocabularyLibraryNav.tsx` are untouched) — today's behavior is already
 * equivalent to this helper's output, because no shipped UI can create a
 * non-root folder yet, so every real Collection already has
 * `parentId === null`. This helper exists so that equivalence is an
 * explicit, tested contract rather than an implicit accident that a future
 * nested-folder fixture (verifier or otherwise) could silently break.
 */
export function listRootVocabularyCollectionsWithResolvedCounts(
  items: UnifiedVocabularyItem[],
): VocabularyCollectionWithResolvedCount[] {
  return listVocabularyCollectionsWithResolvedCounts(items).filter(
    (collection) => collection.parentId === null,
  );
}

/**
 * Folder Hierarchy Phase 2 — DIRECT child folders of `parentId`, each with
 * its own DIRECT `resolvedMemberCount` (vocabulary assigned straight to
 * that child, never rolled up from ITS descendants). Composes on top of
 * `listVocabularyCollectionsWithResolvedCounts` exactly the way
 * `listRootVocabularyCollectionsWithResolvedCounts` above already does —
 * reusing the one resolved-count computation rather than a second,
 * grandchild-aware one — so a grandchild's membership can never leak into
 * a child's count here. An unresolvable `parentId` returns `[]`, the same
 * plain-filter contract `listChildVocabularyCollections` uses at the
 * storage layer.
 */
export function listChildVocabularyCollectionsWithResolvedCounts(
  parentId: string,
  items: UnifiedVocabularyItem[],
): VocabularyCollectionWithResolvedCount[] {
  return listVocabularyCollectionsWithResolvedCounts(items).filter(
    (collection) => collection.parentId === parentId,
  );
}

/**
 * Folder Hierarchy Phase 2 — the full breadcrumb chain for one folder,
 * ROOT-FIRST, INCLUDING the target folder itself as the last element (e.g.
 * `IELTS / Writing / Task 1` resolves to `[IELTS, Writing, Task 1]`). Never
 * persisted — recomputed fresh on every call by projecting the current
 * Collections into `folderTree.ts`'s minimal `{id, parentId}` shape (the
 * same projection convention `vocabularyCollectionStorage.ts`'s own
 * `toFolderTreeNodes` already establishes) and delegating the actual walk
 * to that module's pure `getFolderAncestorChain` — never a second,
 * independent traversal/cycle strategy here.
 *
 * Returns `null` — never a partial or fabricated path — when `collectionId`
 * doesn't resolve to a stored Collection, or when the ancestor chain itself
 * cannot be safely proven (a duplicate id, a cycle, or a missing ancestor
 * anywhere in the tree, per `getFolderAncestorChain`'s own contract).
 */
export function getVocabularyCollectionPath(
  collectionId: string,
): VocabularyCollection[] | null {
  const collections = listVocabularyCollections();
  const collectionById = new Map(collections.map((c) => [c.id, c]));
  const target = collectionById.get(collectionId);
  if (!target) return null;

  const folderTreeNodes: FolderTreeNode[] = collections.map((c) => ({
    id: c.id,
    parentId: c.parentId,
  }));
  const ancestorIds = getFolderAncestorChain(collectionId, folderTreeNodes);
  if (ancestorIds === null) return null;

  const ancestors = ancestorIds
    .map((id) => collectionById.get(id))
    .filter((c): c is VocabularyCollection => c !== undefined);
  // Structurally unreachable given getFolderAncestorChain's own contract
  // (every id it returns came from this same `collections` array) — kept
  // as an explicit refusal rather than trusting that invariant silently,
  // per the "never a partial/fabricated path" requirement.
  if (ancestors.length !== ancestorIds.length) return null;

  return [...ancestors, target];
}

/**
 * Folder Hierarchy Phase 3 — the id of `collectionId`'s ROOT ancestor
 * (itself, if `collectionId` already IS a root). The one place this
 * matters today: keeping the correct sidebar root row highlighted while a
 * descendant folder is the active scope, without widening the root-only
 * sidebar feed itself (that feed still only ever lists roots — this just
 * tells the nav WHICH root row corresponds to the true active scope).
 *
 * `null` under the same corruption/unresolved contract as
 * `getVocabularyCollectionPath` (which this delegates to) — never
 * fabricates a guessed root when the ancestor chain cannot be safely
 * proven, or when `collectionId` itself doesn't resolve.
 */
export function getVocabularyCollectionRootAncestorId(
  collectionId: string,
): string | null {
  return getVocabularyCollectionPath(collectionId)?.[0]?.id ?? null;
}

/**
 * Folder Hierarchy Phase 4 — `collectionId`'s depth (root = 1), for the one
 * thing UI needs it for: deciding whether to show Create Subfolder as
 * enabled or disabled. Never re-implements Phase 1A's tree math — this is
 * a thin projection into `folderTree.ts`'s own `getFolderDepth`, the exact
 * same function `validateCreateChildFolder` (the actual write-path
 * authority, via `createVocabularyCollection`) already relies on
 * internally. This function's result is display-affordance ONLY; a stale
 * or wrong read here can never produce an invalid write, since storage
 * re-validates independently on every create call.
 *
 * `null` under the same corruption contract as `getVocabularyCollectionPath`/
 * `getVocabularyCollectionRootAncestorId` — a duplicate id anywhere, a
 * cycle, a missing ancestor, or an unresolved `collectionId` all fail
 * closed here, never fabricating a depth that would wrongly enable
 * creation under an unproven parent.
 */
export function getVocabularyCollectionDepth(collectionId: string): number | null {
  const collections = listVocabularyCollections();
  const folderTreeNodes: FolderTreeNode[] = collections.map((c) => ({
    id: c.id,
    parentId: c.parentId,
  }));
  return getFolderDepth(collectionId, folderTreeNodes);
}

/** A Collection with its resolved direct count, plus the one thing
 * Organization Manager's tree rows/detail pane need that no other caller
 * has needed before: how many DIRECT (never recursive) safe child folders
 * it has — see `buildVocabularyOrganizationManagerTree`'s own doc comment
 * for why this is derived from the SAFE grouping rather than a raw scan. */
export type VocabularyOrganizationManagerNode = VocabularyCollectionWithResolvedCount & {
  directChildCount: number;
};

export type VocabularyOrganizationManagerTree = {
  /** Root nodes (`parentId === null`) whose own ancestry is provably safe,
   * in storage order. */
  safeRoots: VocabularyOrganizationManagerNode[];
  /** DIRECT children of a given SAFE parent id, in storage order. Every
   * safe non-root node appears in exactly one entry here, keyed by its own
   * `parentId`. A parent with no safe children simply has no entry (look
   * up with `?? []`). */
  childrenByParentId: Map<string, VocabularyOrganizationManagerNode[]>;
  /** O(1) identity lookup for every safe node, by id. */
  nodesById: Map<string, VocabularyOrganizationManagerNode>;
  /** Collections excluded because their own ancestry could not be safely
   * proven (a duplicate id anywhere in the tree, a cycle, or a missing
   * parent link) — never present in `safeRoots`/`childrenByParentId`/
   * `nodesById`, never fabricated into the tree, never silently promoted
   * to root. */
  unsafeCount: number;
};

/**
 * Vocabulary Folder Hierarchy Phase 5 — the smallest composition-layer
 * helper Organization Manager needs: groups the already-existing
 * all-depth flat set (`listVocabularyCollectionsWithResolvedCounts`) into
 * a parent/child shape, without re-implementing any cycle/duplicate-id
 * detection at all. Every node's ancestry is proven (or rejected) by
 * delegating to `folderTree.ts`'s own `getFolderAncestorChain` — the same
 * function `getVocabularyCollectionPath` above already trusts for the same
 * "never fabricate a path" contract, reused here rather than a second
 * traversal strategy.
 *
 * A collection whose own ancestor chain cannot be safely walked (a
 * duplicate id anywhere in the tree, a cycle, or a missing parent link) is
 * excluded from `safeRoots`/`childrenByParentId`/`nodesById` entirely and
 * counted once into `unsafeCount` — Organization Manager renders every
 * OTHER, still-provable branch normally and shows a small structural
 * warning for the rest, never a repair action, never storage mutation.
 * Because a node excluded this way can never appear as anyone's parent
 * either (its own subtree, if any, fails the same per-node ancestry proof
 * — a missing/cyclic ancestor higher up poisons every descendant's walk
 * too), no unsafe branch can be silently attached under a healthy one.
 *
 * `directChildCount` on each node is derived from this SAME safe grouping
 * (never a raw unfiltered scan of every collection) — so an excluded/
 * unsafe folder can never inflate its parent's displayed child count past
 * what Organization Manager actually renders as that parent's children.
 *
 * Storage order is preserved throughout — no sorting is ever applied;
 * `safeRoots` and every array in `childrenByParentId` keep the exact
 * relative order `listVocabularyCollections()` already returns. No
 * recursive vocabulary aggregation: `resolvedMemberCount` on each node
 * remains the same DIRECT-only count `listVocabularyCollectionsWithResolvedCounts`
 * already computes, untouched here. Never persisted, never mutates
 * storage — a pure read-time projection, safe to recompute on every call.
 */
export function buildVocabularyOrganizationManagerTree(
  items: UnifiedVocabularyItem[],
): VocabularyOrganizationManagerTree {
  const collections = listVocabularyCollectionsWithResolvedCounts(items);
  const folderTreeNodes: FolderTreeNode[] = collections.map((c) => ({
    id: c.id,
    parentId: c.parentId,
  }));

  const safeCollections: VocabularyCollectionWithResolvedCount[] = [];
  let unsafeCount = 0;
  for (const collection of collections) {
    const ancestorChain = getFolderAncestorChain(collection.id, folderTreeNodes);
    if (ancestorChain === null) {
      unsafeCount += 1;
      continue;
    }
    safeCollections.push(collection);
  }

  // First pass: bucket the SAFE set by parentId only, so directChildCount
  // (second pass, below) can never count an excluded/unsafe child.
  const safeChildrenByParentId = new Map<string, VocabularyCollectionWithResolvedCount[]>();
  for (const collection of safeCollections) {
    if (collection.parentId === null) continue;
    const siblings = safeChildrenByParentId.get(collection.parentId);
    if (siblings) siblings.push(collection);
    else safeChildrenByParentId.set(collection.parentId, [collection]);
  }

  const safeRoots: VocabularyOrganizationManagerNode[] = [];
  const childrenByParentId = new Map<string, VocabularyOrganizationManagerNode[]>();
  const nodesById = new Map<string, VocabularyOrganizationManagerNode>();

  for (const collection of safeCollections) {
    const node: VocabularyOrganizationManagerNode = {
      ...collection,
      directChildCount: safeChildrenByParentId.get(collection.id)?.length ?? 0,
    };
    nodesById.set(node.id, node);

    if (node.parentId === null) {
      safeRoots.push(node);
    } else {
      const siblings = childrenByParentId.get(node.parentId);
      if (siblings) siblings.push(node);
      else childrenByParentId.set(node.parentId, [node]);
    }
  }

  return { safeRoots, childrenByParentId, nodesById, unsafeCount };
}

/**
 * Folder Hierarchy Phase 7 — the exact destructive impact a recursive
 * delete of `sourceId` would have RIGHT NOW, computed fresh from live
 * storage (never from the Manager's own `VocabularyOrganizationManagerTree`
 * snapshot, which may be stale by the time this is called). Used BOTH to
 * render the Manager's delete-confirmation copy AND, unchanged, as the
 * `expectedImpact` snapshot `deleteVocabularyCollectionSubtree` re-
 * validates against at commit time — the same object serves both jobs so
 * there is only ever one preview computation, never a UI copy and a
 * separate commit-time snapshot that could drift apart.
 *
 * `deletedCollectionIds`/`membershipAssociationKeys` are the exact SET
 * data the commit-time comparison needs (never counts alone, per the
 * owner-locked `impact_changed` contract). `descendantCount`/
 * `uniqueVocabularyItemCount` are the two numbers the confirmation copy
 * actually shows the learner.
 *
 * `uniqueVocabularyItemCount` deliberately deduplicates by
 * `savedVocabularyItemId` — a word directly filed in two folders inside
 * the SAME subtree (e.g. Task 1 and Academic Essays, both under Writing)
 * must count once, never twice; summing each folder's own
 * `resolvedMemberCount` would double-count exactly this case. A DANGLING
 * membership (its `savedVocabularyItemId` no longer resolves to a live
 * item) is still a real row `deleteVocabularyCollectionSubtree` will
 * delete, so it's included in `membershipAssociationKeys` (the exact
 * destructive set) — but it's excluded from `uniqueVocabularyItemCount`
 * (the learner-facing "how many of MY WORDS are affected" number), since
 * a dangling row was never a live word to begin with.
 *
 * Delegates subtree discovery entirely to `folderTree.ts`'s own
 * `getFolderSubtreeIds` — no cycle/ancestry math reimplemented here.
 * Returns `null` under that function's exact contract: unknown
 * `sourceId`, a duplicate id anywhere, the source's own ancestry
 * unwalkable, or a cycle within the subtree itself.
 */
export type VocabularyFolderDeleteSubtreePreview = {
  sourceId: string;
  sourceName: string;
  deletedParentId: string | null;
  deletedCollectionIds: string[];
  descendantCount: number;
  membershipAssociationKeys: string[];
  uniqueVocabularyItemCount: number;
};

export function buildVocabularyFolderDeleteSubtreePreview(
  sourceId: string,
  items: UnifiedVocabularyItem[],
): VocabularyFolderDeleteSubtreePreview | null {
  const collections = listVocabularyCollections();
  const source = collections.find((c) => c.id === sourceId);
  if (!source) return null;

  const folderTreeNodes: FolderTreeNode[] = collections.map((c) => ({
    id: c.id,
    parentId: c.parentId,
  }));
  const deletedCollectionIds = getFolderSubtreeIds(sourceId, folderTreeNodes);
  if (deletedCollectionIds === null) return null;

  const subtreeIdSet = new Set(deletedCollectionIds);
  const subtreeMemberships = listVocabularyCollectionMemberships().filter((m) =>
    subtreeIdSet.has(m.collectionId),
  );
  const membershipAssociationKeys = subtreeMemberships.map(
    (m) => `${m.collectionId}:${m.savedVocabularyItemId}`,
  );

  const liveSavedVocabularyItemIds = new Set(items.map((item) => item.savedVocabularyItemId));
  const uniqueLiveVocabularyItemIds = new Set(
    subtreeMemberships
      .filter((m) => liveSavedVocabularyItemIds.has(m.savedVocabularyItemId))
      .map((m) => m.savedVocabularyItemId),
  );

  return {
    sourceId: source.id,
    sourceName: source.name,
    deletedParentId: source.parentId,
    deletedCollectionIds,
    descendantCount: deletedCollectionIds.length - 1,
    membershipAssociationKeys,
    uniqueVocabularyItemCount: uniqueLiveVocabularyItemIds.size,
  };
}

/** Reasons `evaluateVocabularyFolderMoveDestination` can mark a candidate
 * destination ineligible. `self`/`descendant`/`depth_exceeded` are passed
 * straight through from `validateFolderMove`'s own
 * `FolderMoveValidationReason` — never re-derived. `current_parent` is a
 * UI-only classification layered on top of what `validateFolderMove`
 * would otherwise just call `valid: true` (an ordinary, harmless no-op
 * move) — distinguishing it here lets the destination picker explain
 * *why* a structurally-fine-looking row is disabled. `duplicate` is a
 * sibling-name collision at the candidate destination. `corrupted` also
 * covers the (practically unreachable, given `tree` only ever contains
 * already-safe nodes) case where `validateFolderMove` itself cannot
 * prove safety — folded together with a missing source/candidate rather
 * than thrown, since this is read-only display code that must never
 * crash a render. */
export type VocabularyFolderMoveDestinationReason =
  | "self"
  | "descendant"
  | "depth_exceeded"
  | "current_parent"
  | "duplicate"
  | "corrupted";

export type VocabularyFolderMoveDestinationEligibility =
  | { eligible: true }
  | { eligible: false; reason: VocabularyFolderMoveDestinationReason };

/**
 * Folder Hierarchy Phase 6 — read-only UI GUIDANCE for Organization
 * Manager's destination picker: is `candidateParentId` (or `null` for
 * root) a sensible move destination for `sourceId`, and if not, why not.
 *
 * This is never the write authority. `moveVocabularyCollection` (storage)
 * always re-reads fresh Collections and re-runs the equivalent checks
 * independently at commit time — a stale/favorable answer from this
 * function when a picker opened can never, by itself, produce a write.
 *
 * Delegates every structural question (self/descendant/depth) to
 * `folderTree.ts`'s own `validateFolderMove` — no cycle/subtree-height/
 * depth math is reimplemented here. Operates entirely on the ALREADY-BUILT
 * `tree` (`buildVocabularyOrganizationManagerTree`'s output) rather than
 * re-deriving a parallel hierarchy — corrupted/unsafe folders are already
 * absent from `tree`, so they are never offered as candidates in the
 * first place (nothing extra needed here for that case).
 *
 * `current_parent` is checked BEFORE calling `validateFolderMove`
 * (structurally, `validateFolderMove` has no concept of "the folder's
 * existing parent" distinct from any other valid target — it would
 * simply return `valid: true` for both) so the picker can label a
 * same-parent (or root-to-root) candidate distinctly, matching the
 * owner-locked "Vị trí hiện tại" treatment.
 */
export function evaluateVocabularyFolderMoveDestination(
  sourceId: string,
  candidateParentId: string | null,
  tree: VocabularyOrganizationManagerTree,
): VocabularyFolderMoveDestinationEligibility {
  const sourceNode = tree.nodesById.get(sourceId);
  if (!sourceNode) {
    return { eligible: false, reason: "corrupted" };
  }

  if (sourceNode.parentId === candidateParentId) {
    return { eligible: false, reason: "current_parent" };
  }

  const folderNodes: FolderTreeNode[] = Array.from(tree.nodesById.values()).map((node) => ({
    id: node.id,
    parentId: node.parentId,
  }));
  const structural = validateFolderMove(sourceId, candidateParentId, folderNodes);
  if (!structural.valid) {
    // "not_found" is practically unreachable here (candidateParentId is
    // only ever passed in from a row `tree` itself rendered), but folded
    // into "corrupted" rather than thrown — this is display code, not a
    // write path, and must fail soft.
    return { eligible: false, reason: structural.reason === "not_found" ? "corrupted" : structural.reason };
  }

  const normalizedSourceName = sourceNode.name.trim().toLowerCase();
  const siblings = candidateParentId === null ? tree.safeRoots : (tree.childrenByParentId.get(candidateParentId) ?? []);
  const hasDuplicateSibling = siblings.some(
    (sibling) => sibling.id !== sourceId && sibling.name.trim().toLowerCase() === normalizedSourceName,
  );
  if (hasDuplicateSibling) {
    return { eligible: false, reason: "duplicate" };
  }

  return { eligible: true };
}

/**
 * Folder Hierarchy Phase 6 — learner-facing (owner-locked) copy for a
 * `VocabularyFolderMoveDestinationReason` — the destination-picker's own
 * disabled-row explanation, shown via the same `title`-attribute pattern
 * every other disabled action in Organization Manager already uses (e.g.
 * "+ Tạo thư mục con" at depth 4), never an always-visible paragraph per
 * row.
 */
export function formatVocabularyFolderMoveDestinationReason(
  reason: VocabularyFolderMoveDestinationReason,
): string {
  switch (reason) {
    case "self":
      return "Không thể di chuyển vào chính thư mục này.";
    case "descendant":
      return "Không thể di chuyển vào thư mục con của chính nó.";
    case "current_parent":
      return "Vị trí hiện tại";
    case "depth_exceeded":
      return "Thư mục sẽ vượt quá độ sâu tối đa.";
    case "duplicate":
      return "Đã có thư mục cùng tên ở vị trí này.";
    case "corrupted":
      return "Cấu trúc thư mục bị lỗi.";
  }
}

/**
 * The live vocabulary items belonging to one Collection — a pre-filter
 * step meant to run BEFORE `filterAndSortVocabularyItems` (search/lesson/
 * sourceKind/level/sort compose on top of this narrowed set, never the
 * other way round). Never a Collection-specific card shape; the returned
 * items are the exact same `UnifiedVocabularyItem`s `VocabularyCard`
 * already knows how to render. A dangling membership (pointing at an id
 * no longer in `items`) simply cannot match anything here — there is no
 * separate exclusion step needed, filtering by real items already
 * excludes it.
 */
export function filterItemsByCollection(
  items: UnifiedVocabularyItem[],
  collectionId: string,
): UnifiedVocabularyItem[] {
  const memberSavedVocabularyItemIds = new Set(
    listVocabularyCollectionMemberships()
      .filter((membership) => membership.collectionId === collectionId)
      .map((membership) => membership.savedVocabularyItemId),
  );
  return items.filter((item) =>
    memberSavedVocabularyItemIds.has(item.savedVocabularyItemId),
  );
}

/**
 * The Collections a single, already-live item currently belongs to —
 * used by the inspector's "Thuộc bộ từ" section and the picker's checked-
 * state. Takes `savedVocabularyItemId` directly (never `.id`/term/
 * sourceKind/lessonId), per the locked integrity boundary. The only
 * dangling case possible on this path is a membership row's
 * `collectionId` pointing at a deleted Collection — filtered out via the
 * same `collectionById` map, never surfaced as a phantom entry.
 */
export function listResolvedCollectionsForItem(
  savedVocabularyItemId: string,
): VocabularyCollection[] {
  const memberships = listMembershipsForItem(savedVocabularyItemId);
  const collectionById = new Map(
    listVocabularyCollections().map((collection) => [collection.id, collection]),
  );
  return memberships
    .map((membership) => collectionById.get(membership.collectionId))
    .filter((collection): collection is VocabularyCollection => collection !== undefined);
}

/**
 * VOC-10 Phase 3D — the one canonical "delete this Library item entirely"
 * orchestration, shared by single-card Delete and bulk Delete so neither
 * call site re-derives the sequence independently.
 *
 * Deliberately NOT folded into `removeSavedVocabularyItemById` itself
 * (`vocabularyIdentityStorage.ts`): that function is also reached, via
 * `vocabPackStorage.ts`'s `removeSavedLexiconItem`, by several Reading-side
 * "un-save from My Lexicon" call sites (`LexiconOverviewModal.tsx`,
 * `ReadingStudyPage.tsx`, `ReadingExamPage.tsx`, the attempt Review route,
 * `useReviewManualLexiconSelections.ts`) that intentionally do NOT delete
 * the underlying `ManualLexiconSelection` — per this project's own
 * checkpoint, "My Lexicon Remove only removes the saved state, not the
 * original Manual Selection source." Baking the legacy cleanup into the
 * shared low-level primitive would silently turn every one of those
 * unsave-only actions into a full destructive delete. The Library's
 * Delete action means something stronger — removing the word entirely —
 * so that extra step is composed here, one layer up, where only the
 * Library's own two call sites (`VocabularyCard`'s single-item Delete and
 * `VocabularyPage`'s bulk Delete) reach it.
 */
export function deleteVocabularyLibraryItem(item: UnifiedVocabularyItem): void {
  if (item.sourceKind === "manual" || item.sourceKind === "quick_translate") {
    removeManualLexiconSelection(item.id);
  }
  removeSavedVocabularyItemById(item.savedVocabularyItemId);
}

/**
 * Maps a Collection create/rename validation failure to learner-facing
 * Vietnamese copy — owner-locked wording for the original three; never
 * exposes the raw error code to the UI layer.
 *
 * Folder Hierarchy Phase 1B: also accepts the three new parent/depth
 * reasons `createVocabularyCollection` can now return for a non-null
 * `parentId`. No shipped UI passes a non-null `parentId` yet, so these
 * three branches are unreachable through the learner-facing app today —
 * kept here (rather than narrowing this function back down) purely so the
 * switch stays exhaustive against `VocabularyCollectionCreateError` and
 * this one function remains the single place Collection/folder validation
 * copy lives, the same "one function, reused by every caller" shape this
 * codebase already uses for `formatDueLabel`. The existing rename call
 * site (`VocabularyCollectionHeader.tsx`) is unaffected: it narrows
 * `"not_found"` away before ever reaching this function, so it only ever
 * passes the original three.
 */
export function formatVocabularyCollectionNameError(
  error: VocabularyCollectionCreateError,
): string {
  switch (error) {
    case "empty":
      return "Nhập tên bộ từ.";
    case "too_long":
      return "Tên bộ từ tối đa 60 ký tự.";
    case "duplicate":
      return "Tên bộ từ này đã tồn tại.";
    case "parent_not_found":
      return "Không tìm thấy thư mục cha.";
    case "parent_corrupted":
      return "Cấu trúc thư mục bị lỗi.";
    case "max_depth_exceeded":
      return "Đã đạt độ sâu tối đa.";
  }
}

/**
 * Folder Hierarchy Phase 6 — maps a `moveVocabularyCollection` failure to
 * learner-facing Vietnamese copy. Deliberately a SEPARATE formatter from
 * `formatVocabularyCollectionNameError` above, never reused for
 * `"duplicate"` — that function's copy ("Tên bộ từ này đã tồn tại.") is
 * written for an inline text-input context (typing a name while a form is
 * open); Move's duplicate is a destination-collision discovered after a
 * click, with no input in view, so it gets its own, destination-specific
 * wording (owner-locked).
 */
export function formatVocabularyCollectionMoveError(
  error: VocabularyCollectionMoveError,
): string {
  switch (error) {
    case "source_not_found":
      return "Không tìm thấy thư mục cần di chuyển.";
    case "destination_not_found":
      return "Không tìm thấy thư mục đích.";
    case "self":
      return "Không thể di chuyển thư mục vào chính nó.";
    case "descendant":
      return "Không thể di chuyển thư mục vào thư mục con của chính nó.";
    case "depth_exceeded":
      return "Thư mục sẽ vượt quá độ sâu tối đa.";
    case "duplicate":
      return "Đã có thư mục cùng tên ở vị trí này.";
    case "corrupted":
      return "Cấu trúc thư mục bị lỗi.";
  }
}

/**
 * Folder Hierarchy Phase 7 — maps a `deleteVocabularyCollectionSubtree`
 * failure to learner-facing Vietnamese copy. A separate formatter from
 * both `formatVocabularyCollectionNameError` and
 * `formatVocabularyCollectionMoveError` — recursive delete's own reason
 * set is neither name-validation nor move-destination shaped, and
 * `has_child_folders` (the ordinary leaf-delete refusal) is deliberately
 * never reused here either: that refusal means "this delete cannot
 * happen at all here," while `impact_changed` means "this delete can
 * happen, but not with what you already confirmed" — different enough
 * situations to warrant their own copy.
 */
export function formatVocabularyCollectionDeleteSubtreeError(
  error: VocabularyCollectionDeleteSubtreeError,
): string {
  switch (error) {
    case "not_found":
      return "Không tìm thấy thư mục cần xóa.";
    case "corrupted":
      return "Cấu trúc thư mục bị lỗi.";
    case "impact_changed":
      return "Nội dung các thư mục đã thay đổi. Vui lòng kiểm tra lại trước khi xóa.";
  }
}
