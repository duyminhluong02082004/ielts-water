"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ProductShell } from "../layout/ProductShell";
import { LessonContextHeader } from "./LessonContextHeader";
import { VocabularyFilterBar } from "./VocabularyFilterBar";
import { VocabularyCard } from "./VocabularyCard";
import {
  VocabularyLibraryNav,
  type VocabularyLibraryScope,
  type VocabularyLibraryView,
} from "./VocabularyLibraryNav";
import { VocabularyCollectionHeader } from "./VocabularyCollectionHeader";
import { VocabularyFolderSection } from "./VocabularyFolderSection";
import { VocabularyFolderBreadcrumb } from "./VocabularyFolderBreadcrumb";
import { VocabularyReviewPreviewRail } from "./VocabularyReviewPreviewRail";
import { VocabularyReviewCompactBar } from "./VocabularyReviewCompactBar";
import { VocabularyItemInspector } from "./VocabularyItemInspector";
import { VocabularyBulkActionsPanel } from "./VocabularyBulkActionsPanel";
import { VocabularyBulkActionsCompactBar } from "./VocabularyBulkActionsCompactBar";
import {
  buildVocabularyOrganizationManagerTree,
  deleteVocabularyLibraryItem,
  filterAndSortVocabularyItems,
  filterItemsByCollection,
  getLessonTitleMap,
  getVocabularyCollectionPath,
  getVocabularyCollectionRootAncestorId,
  listChildVocabularyCollectionsWithResolvedCounts,
  listRootVocabularyCollectionsWithResolvedCounts,
  listVocabularyCollectionsWithResolvedCounts,
  loadAllSavedVocabularyItems,
  buildGlobalVocabQuizPool,
  type UnifiedVocabularyItem,
  type VocabularyFilterQuery,
} from "../../lib/vocabulary/vocabularyData";
import { VocabularyOrganizationManager } from "./VocabularyOrganizationManager";
import {
  createVocabularyCollection,
  removeItemFromCollection,
} from "../../storage/reading-study/vocabularyCollectionStorage";
import type { CreateVocabularyCollectionResult } from "../../types/vocabularyCollection.types";
import {
  buildVocabularyReviewQueue,
  summarizeVocabularyReviewQueue,
} from "../../lib/vocabulary/reviewQueue";
import { groupVocabularyByLesson } from "../../lib/vocabulary/lessonVocabularyGroups";
import { canStartVocabQuiz } from "../../lib/reading-study/vocabQuizBuilder";
import { VocabQuizModal } from "../reading-study/VocabQuizModal";
import { VocabularyReviewQueueModal } from "./VocabularyReviewQueueModal";
import { VOCABULARY_SYNCED_EVENT } from "../../lib/vocabulary/sync/vocabularySync";
import { MistakeWordsSection } from "./in-use/MistakeWordsSection";

// VOC-10 Phase 2A: how many due terms the right rail's preview names —
// a glance list, not the review session itself (that's
// DEFAULT_REVIEW_SESSION_SIZE, a different, larger concern).
const REVIEW_PREVIEW_LIMIT = 5;

// Last-resort learner-facing label for a lesson id with no known title:
// "wrt-t2-advantage-disadvantage-language-apps" -> "Advantage disadvantage
// language apps". Never the raw slug.
function prettifyLessonId(id: string): string {
  const words = id
    .replace(/^wrt-t[12]-/, "")
    .split(/[-_]+/)
    .filter(Boolean);
  if (words.length === 0) return "Bài học";
  const text = words.join(" ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// VOC-10 Phase 2A: each left-rail view is a preset over the EXISTING
// VocabularyFilterQuery shape (favoritesOnly/dueOnly/sort) — no new
// filter concept. Switching views only touches these fields; search/
// lesson/level/sourceKind are left untouched so they keep composing with
// whichever view is active.
const VIEW_QUERY_PRESETS: Record<
  VocabularyLibraryView,
  Partial<VocabularyFilterQuery>
> = {
  all: { favoritesOnly: false, dueOnly: false, sort: "newest" },
  favorites: { favoritesOnly: true, dueOnly: false, sort: "newest" },
  recent: { favoritesOnly: false, dueOnly: false, sort: "newest" },
  due: { favoritesOnly: false, dueOnly: true, sort: "due_soonest" },
};

const VIEW_TITLES: Record<VocabularyLibraryView, string> = {
  all: "Tất cả từ vựng",
  favorites: "Từ yêu thích",
  recent: "Mới thêm gần đây",
  due: "Cần xem lại",
};

export function VocabularyPage() {
  const [items, setItems] = useState<UnifiedVocabularyItem[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const searchParams = useSearchParams();

  // RD-21C: which lesson's contextual surface (if any) is active,
  // independent of Browse All's own `query.lessonId` filter below —
  // deliberately a separate read of the same param so the dashboard <->
  // lesson-context surface swap is driven by how the learner arrived (the
  // URL), not by a later filter-dropdown change inside Browse All.
  //
  // RD-21D fix: this was originally a one-time `useState(() => ...)`
  // initializer, so client-side navigation to a DIFFERENT `?lessonId=` (or
  // back to bare /vocabulary) via a same-page <Link> left this permanently
  // stuck at whatever was true when the page first mounted — confirmed live
  // (a "From Your Reading" card click updated the URL and the browser's
  // history, but the contextual header/Today's Review/From Your Reading
  // sections never changed). Deriving it fresh from `searchParams` on every
  // render (useSearchParams() already returns a new value on navigation)
  // makes it track the current URL, not just the URL at mount.
  const lessonContextId = useMemo(() => {
    const raw = searchParams.get("lessonId");
    return raw && getLessonTitleMap().has(raw) ? raw : null;
  }, [searchParams]);

  // RD-21B: honors a `?lessonId=` deep link from Reading Review's
  // vocabulary bridge by pre-seeding the EXISTING lesson filter — no new
  // filter/UI, just the current query state's initial value. Validated
  // against the app's real lesson ids (getLessonTitleMap, already used
  // below for the filter dropdown) so an unknown/invalid id falls back to
  // "all" rather than silently producing an empty page; no query param at
  // all also falls back to "all", so normal /vocabulary is unaffected.
  const [query, setQuery] = useState<VocabularyFilterQuery>(() => {
    const rawLessonId = searchParams.get("lessonId");
    const isKnownLessonId = Boolean(
      rawLessonId && getLessonTitleMap().has(rawLessonId),
    );

    return {
      status: "all",
      lessonId: isKnownLessonId ? (rawLessonId as string) : "all",
      level: "all",
      sourceKind: "all",
      sort: "newest",
      searchQuery: "",
    };
  });
  // RD-21D fix: the lazy initializer above only seeds `query.lessonId`
  // correctly for the page's first mount. Client-side navigation to a
  // DIFFERENT `?lessonId=` (or back to bare /vocabulary) via a same-page
  // <Link> left Browse All's grid stuck showing whichever lesson was
  // active at mount — the same bug as lessonContextId above, confirmed
  // live. Fixed with React's own recommended pattern for resetting state
  // when a prop/external value changes — adjusting state during render,
  // not inside a useEffect (see "Adjusting some state when a prop
  // changes" in the React docs) — by comparing the current URL param
  // against the param this state was last synced to, and calling
  // setState conditionally in the render body itself. React re-renders
  // immediately before painting, so there is no visible flash of stale
  // state, and no effect-cascading-render lint violation.
  const currentLessonIdParam = searchParams.get("lessonId");
  const [syncedLessonIdParam, setSyncedLessonIdParam] = useState(
    currentLessonIdParam,
  );

  // VOC-10 Phase 2A/3B: which left-rail scope is active — purely
  // presentational (nav highlighting + the center's header); the actual
  // filtering happens through `query` (system views, via
  // VIEW_QUERY_PRESETS) or `scopeItems` (Collection scope, via
  // filterItemsByCollection) below. Kept as its own state rather than
  // derived from `query`, because "all" and "recent" are legitimately the
  // same query shape for V1 (recent is ordering-only) — deriving one from
  // the other would be ambiguous. Declared here, above the URL-sync block
  // below, so that block can reset it too.
  //
  // VOC-10 Phase 3B: `VocabularyLibraryScope` deliberately keeps system
  // views and Collections as two branches of one discriminated union,
  // never a `collectionId` field folded into `VocabularyFilterQuery` —
  // Collections are a navigation scope you switch INTO, not a secondary
  // filter that composes underneath whichever scope is active (owner-
  // locked).
  const [activeScope, setActiveScope] = useState<VocabularyLibraryScope>({
    kind: "system",
    view: "all",
  });

  function handleSelectScope(scope: VocabularyLibraryScope) {
    setActiveScope(scope);
    if (scope.kind === "system") {
      setQuery((prev) => ({ ...prev, ...VIEW_QUERY_PRESETS[scope.view] }));
    } else {
      // Owner-locked: activating a Collection must not accidentally
      // retain a system view's hidden favoritesOnly/dueOnly/sort
      // restriction — a Collection is a different navigation axis, not a
      // 5th system view, so switching into one resets those back to
      // neutral rather than silently carrying over whatever system view
      // was active before. search/lesson/sourceKind/level are left
      // untouched — those are legitimate cross-cutting secondary filters.
      setQuery((prev) => ({ ...prev, favoritesOnly: false, dueOnly: false, sort: "newest" }));
    }
  }

  if (currentLessonIdParam !== syncedLessonIdParam) {
    setSyncedLessonIdParam(currentLessonIdParam);

    const isKnownLessonId = Boolean(
      currentLessonIdParam && getLessonTitleMap().has(currentLessonIdParam),
    );

    setQuery({
      status: "all",
      lessonId: isKnownLessonId ? (currentLessonIdParam as string) : "all",
      level: "all",
      sourceKind: "all",
      sort: "newest",
      searchQuery: "",
    });
    // Arriving at a different (or bare) URL should return the left-rail
    // nav to "all" too, not leave it stuck highlighting whatever
    // scope was active before the navigation.
    setActiveScope({ kind: "system", view: "all" });
  }

  const savedTerms = useMemo(() => new Set(items.map((item) => item.normalizedTerm)), [items]);

  const [isQuizOpen, setIsQuizOpen] = useState(false);
  const [isReviewQueueOpen, setIsReviewQueueOpen] = useState(false);

  // Stable identity: the review queue passes this straight into a keyboard
  // effect dependency list.
  const reloadItems = useCallback(() => {
    setItems(loadAllSavedVocabularyItems());
    setIsLoaded(true);
  }, []);

  useEffect(() => {
    // Client-side deferred read to prevent hydration mismatch
    const timer = setTimeout(() => {
      reloadItems();
    }, 0);
    return () => clearTimeout(timer);
  }, [reloadItems]);

  // VOC-04: words brought down from the account, or changed elsewhere.
  useEffect(() => {
    window.addEventListener(VOCABULARY_SYNCED_EVENT, reloadItems);
    return () => window.removeEventListener(VOCABULARY_SYNCED_EVENT, reloadItems);
  }, [reloadItems]);

  // VOC-10 Phase 3B: a cache-busting counter, not itself the data — every
  // Collection/membership mutation (create/rename/delete a Collection,
  // add/remove/create-from-picker a membership) calls this, the exact
  // same "one reload signal, called after every mutation, no fine-
  // grained distinction" shape `reloadItems` already uses. Needed as its
  // own signal (separate from `items`) because a pure membership change
  // touches neither `items` nor the `VocabularyCollection` records
  // themselves — only join rows `useMemo` below has no other way to know
  // changed.
  const [membershipVersion, setMembershipVersion] = useState(0);
  const reloadCollections = useCallback(() => {
    setMembershipVersion((v) => v + 1);
  }, []);

  // Folder Hierarchy Phase 5 — Organization Manager is conditionally
  // mounted (`{isOrganizationManagerOpen && <...>}` below), the same
  // convention VocabularyReviewQueueModal/VocabQuizModal already use on
  // this page, so every ephemeral Manager state hook (selection,
  // expansion, drill location, inline form state) is guaranteed fresh on
  // every open and fully discarded on close with no extra reset wiring.
  const [isOrganizationManagerOpen, setIsOrganizationManagerOpen] = useState(false);

  // The GLOBAL, corruption-safe grouped tree Organization Manager renders
  // — computed here (the same "page computes derived read-model, passes
  // it down" convention collectionsWithCounts/rootCollectionsWithCounts
  // above already establish) so Manager's own mutations, which call
  // reloadCollections() the same way every other Collection mutation on
  // this page already does, refresh it for free via membershipVersion.
  const organizationManagerTree = useMemo(
    () => buildVocabularyOrganizationManagerTree(items),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, membershipVersion],
  );

  // Folder Hierarchy Phase 5 — the ONLY normal bridge from Organization
  // Manager's local selection into this page's real navigation state
  // ("Mở thư mục"): reuses the exact existing Collection-scope navigation,
  // then closes Manager. No new navigation primitive.
  function handleOpenFolderInLibrary(collectionId: string) {
    handleSelectScope({ kind: "collection", collectionId });
    setIsOrganizationManagerOpen(false);
  }

  // Folder Hierarchy Phase 5/7 (owner-locked) — a Manager delete must NOT
  // unconditionally reuse the existing onDeleted navigation callback below
  // (that would move activeScope for every Manager delete, including ones
  // that have nothing to do with what's currently open in the background).
  // The conditional lives here, on the page, because only the page knows
  // the CURRENT activeScope — Manager itself only ever read it once, at
  // open, to seed its own local selection.
  //
  // Folder Hierarchy Phase 7 — generalized from Phase 5's single-id
  // equality (`deletedId === activeScope.collectionId`) to SET
  // membership: a recursive delete can remove an active DESCENDANT of the
  // clicked folder without that descendant's id ever being the one
  // Manager was asked to delete, so membership in the FULL deleted set is
  // the only correct test. `deletedParentId` is always the SUBTREE
  // ROOT's own pre-delete parentId — mathematically the nearest surviving
  // ancestor for every id in the deleted set, source or descendant alike
  // (a subtree's root's own parent can never itself be inside that same
  // subtree), so the exact same Phase-4 deleted-active-folder navigation
  // (root -> Tất cả, nested -> immediate parent) applies unchanged,
  // regardless of which member of the subtree was actually active.
  function handleOrganizationManagerCollectionsDeleted(
    deletedCollectionIds: string[],
    deletedParentId: string | null,
  ) {
    reloadCollections();
    if (activeScope.kind === "collection" && deletedCollectionIds.includes(activeScope.collectionId)) {
      handleSelectScope(
        deletedParentId === null
          ? { kind: "system", view: "all" }
          : { kind: "collection", collectionId: deletedParentId },
      );
    }
  }

  // VOC-10 Phase 3B: the composition/read-model layer — resolved counts
  // computed from LIVE items only (see vocabularyData.ts's own comment on
  // why this can't live in vocabularyCollectionStorage.ts). Recomputes on
  // either `items` changing (e.g. a vocabulary delete drops a count) or
  // `membershipVersion` bumping (a pure Collection/membership mutation).
  // `membershipVersion` is deliberately not read inside the callback — it
  // exists only to invalidate this memo when raw storage (Collections/
  // memberships) changes underneath React with no other state to key
  // off; same accepted pattern as VocabQuizModal.tsx's own
  // exhaustive-deps suppressions in this codebase.
  const collectionsWithCounts = useMemo(
    () => listVocabularyCollectionsWithResolvedCounts(items),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, membershipVersion],
  );

  // Folder Hierarchy Phase 2: the root-only feed for the nav sidebar —
  // the one surface that stays deliberately flat forever (owner-locked).
  // collectionsWithCounts above stays full-depth and remains the ONLY
  // array used for activeCollection resolution and the stale-scope check
  // further down, so a future nested folder stays a valid active scope
  // even though it is deliberately absent from this root-only feed. Same
  // [items, membershipVersion] invalidation as collectionsWithCounts, for
  // the same reason.
  //
  // Folder Hierarchy Phase 8: every Add-to-Collection picker entry point
  // moved OFF this root-only feed onto `organizationManagerTree` above
  // (the same corruption-safe hierarchy Organization Manager already
  // renders) — a picker needs to offer nested Collections as membership
  // targets, which this array can never contain by construction. Do not
  // widen this feed itself; the sidebar's own root-only-ness is a
  // separate, still-locked product decision.
  const rootCollectionsWithCounts = useMemo(
    () => listRootVocabularyCollectionsWithResolvedCounts(items),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, membershipVersion],
  );

  // Folder Hierarchy Phase 3: the active folder's DIRECT child folders
  // only (never a recursive descendant listing) — independent of
  // query/search/filters entirely, since folders are not vocabulary
  // search results (owner-locked). Empty array for system-view scopes,
  // where no folder section renders at all. Same invalidation signals as
  // scopeItems below, for the same reason (a membership/Collection
  // mutation elsewhere must refresh this without items/activeScope
  // themselves changing).
  const childCollectionsWithCounts = useMemo(() => {
    if (activeScope.kind !== "collection") return [];
    return listChildVocabularyCollectionsWithResolvedCounts(activeScope.collectionId, items);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, activeScope, membershipVersion]);

  function handleCreateCollection(name: string): CreateVocabularyCollectionResult {
    const result = createVocabularyCollection(name);
    if (result.ok) reloadCollections();
    return result;
  }

  // Defensive backstop, not the primary mechanism — deleting the active
  // Collection already explicitly returns scope to "all" (see the
  // VocabularyCollectionHeader onDeleted wiring below). This only
  // catches the case where activeScope still names a Collection that no
  // longer resolves for some other reason, mirroring the exact "adjust
  // state during render" stale-cleanup pattern selectedItemId already
  // uses further below, so no stale Collection scope can ever render.
  if (
    activeScope.kind === "collection" &&
    !collectionsWithCounts.some((c) => c.id === activeScope.collectionId)
  ) {
    setActiveScope({ kind: "system", view: "all" });
  }

  const activeCollection =
    activeScope.kind === "collection"
      ? (collectionsWithCounts.find((c) => c.id === activeScope.collectionId) ?? null)
      : null;

  // Folder Hierarchy Phase 3: the active folder's full root-to-target
  // breadcrumb path (including the target), re-derived fresh on every
  // render straight from live storage — never memoized against `items`
  // (it doesn't depend on vocabulary at all), which is also what makes it
  // update automatically after a rename via the existing
  // reloadCollections/membershipVersion signal, with no separate wiring
  // and no cached/stored path. `null` when the ancestor chain cannot be
  // safely proven — the active folder itself may still be perfectly
  // valid in that case (see getVocabularyCollectionPath's own contract);
  // VocabularyFolderBreadcrumb renders nothing rather than a fabricated
  // path when this is null. A separately-stale active id is caught by the
  // stale-scope check above, before this would ever run against a dead id.
  const activeCollectionPath =
    activeScope.kind === "collection"
      ? getVocabularyCollectionPath(activeScope.collectionId)
      : null;

  // Same live, unmemoized derivation, for the one thing the root-only
  // sidebar needs to know without ever widening its own peer list: WHICH
  // root row corresponds to the true active scope. `null` under the same
  // corruption contract as the path above — never guesses a root.
  const activeRootAncestorId =
    activeScope.kind === "collection"
      ? getVocabularyCollectionRootAncestorId(activeScope.collectionId)
      : null;

  function handleNavigateToCollection(collectionId: string) {
    handleSelectScope({ kind: "collection", collectionId });
  }

  // Folder Hierarchy Phase 3 empty-state semantics (owner-locked):
  // TRUE EMPTY = no direct vocabulary AND no direct child folders. These
  // read the SAME already-resolved values every other Collection-scope
  // affordance already uses (activeCollection.resolvedMemberCount is
  // direct-only; childCollectionsWithCounts is direct-children-only) —
  // never a recursive/descendant total for either.
  const hasDirectVocabulary = activeCollection ? activeCollection.resolvedMemberCount > 0 : false;
  const hasDirectChildFolders = childCollectionsWithCounts.length > 0;

  // Folder Hierarchy Phase 3 pre-merge fix: a GLOBALLY empty vocabulary
  // library (items.length === 0) does NOT mean an active folder has no
  // navigable content — a folder's child folders exist independently of
  // whether any vocabulary has ever been saved anywhere. Distinguishes
  // "GLOBAL LIBRARY EMPTY" (no active Collection scope resolves at all —
  // the true owner-locked case for the generic empty-library card) from
  // "ACTIVE FOLDER TRUE EMPTY" (a real, resolved active folder that
  // itself happens to have zero direct vocabulary and zero direct
  // children) — the two are different states and must not collapse into
  // one just because items.length is 0 in both.
  const isActiveFolderScope = activeScope.kind === "collection" && activeCollection !== null;

  const isLessonContext = Boolean(lessonContextId);

  // RD-21C: scoped to the active lesson context when present. Today's
  // Review's dashboard summary and the lesson-context header's due count
  // both read this same review-queue summary — just over a different
  // (lesson-filtered vs full) item list — never a second scheduler. This
  // is also exactly what VocabularyReviewQueueModal below receives, so
  // "Review N due words" in a lesson context reviews that lesson's words,
  // via the one existing queue implementation.
  const reviewQueueItems = useMemo(
    () =>
      lessonContextId
        ? items.filter((item) => item.lessonId === lessonContextId)
        : items,
    [items, lessonContextId],
  );

  // Recomputed from `items`, so a graded card immediately moves the due count
  // once the queue reloads the list.
  const reviewSummary = useMemo(
    () => summarizeVocabularyReviewQueue(reviewQueueItems, new Date()),
    [reviewQueueItems],
  );

  const lessonGroups = useMemo(
    () => groupVocabularyByLesson(items, new Date()),
    [items],
  );

  const activeLessonGroup = useMemo(
    () =>
      lessonContextId
        ? (lessonGroups.find((group) => group.lessonId === lessonContextId) ??
          null)
        : null,
    [lessonGroups, lessonContextId],
  );

  const activeLessonTitle =
    activeLessonGroup?.lessonTitle ??
    (lessonContextId
      ? getLessonTitleMap().get(lessonContextId) || lessonContextId
      : "");

  // VOC-10 Phase 2A: the right rail's due-terms preview — real queue
  // construction (buildVocabularyReviewQueue), just capped to a glance-
  // sized list rather than a full review session.
  const dueQueuePreview = useMemo(
    () =>
      buildVocabularyReviewQueue(items, {
        now: new Date(),
        limit: REVIEW_PREVIEW_LIMIT,
      }),
    [items],
  );

  const favoritesCount = useMemo(
    () => items.filter((item) => item.isFavorite).length,
    [items],
  );

  const lessonOptions = useMemo(() => {
    const titleMap = getLessonTitleMap();
    const uniqueLessonIds = Array.from(new Set(items.map((i) => i.lessonId))).filter(Boolean);
    // Reading titles come from the lesson catalog; Listening/Writing/Speaking
    // words carry their own saved title. Never show the raw id.
    const savedTitleById = new Map<string, string>();
    for (const item of items) {
      const saved = item.lessonTitle?.trim();
      if (saved && saved !== item.lessonId && !savedTitleById.has(item.lessonId)) {
        savedTitleById.set(item.lessonId, saved);
      }
    }
    return uniqueLessonIds.map((id) => ({
      id,
      title: titleMap.get(id) || savedTitleById.get(id) || prettifyLessonId(id),
    }));
  }, [items]);

  // VOC-10 Phase 3B: Collection scope narrows the set FIRST, then the
  // existing secondary filters (search/lesson/sourceKind/level/sort)
  // compose on top of that narrowed set exactly as they already do for
  // system views — never a `collectionId` field inside `query` itself
  // (owner-locked). `membershipVersion` is a dependency here too: adding/
  // removing the active Collection's own membership (via the inspector's
  // picker) must update the visible grid immediately, even though
  // neither `items` nor `activeScope` changed.
  const scopeItems = useMemo(() => {
    if (activeScope.kind === "collection") {
      return filterItemsByCollection(items, activeScope.collectionId);
    }
    return items;
    // membershipVersion: same deliberate cache-invalidation signal as
    // collectionsWithCounts above — adding/removing the active
    // Collection's own membership must update the visible grid even
    // though neither `items` nor `activeScope` itself changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, activeScope, membershipVersion]);

  const filteredItems = useMemo(
    () => filterAndSortVocabularyItems(scopeItems, query),
    [scopeItems, query],
  );

  // VOC-10 Phase 2B: selection, keyed by savedVocabularyItemId (the
  // learner-owned identity — never legacy .id, term text, a source id, or
  // array index). Held at page level, the one canonical value both the
  // grid and the right rail read from.
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);

  function handleToggleSelect(savedVocabularyItemId: string) {
    setSelectedItemId((prev) =>
      prev === savedVocabularyItemId ? null : savedVocabularyItemId,
    );
  }

  // Derived from filteredItems, not the raw items list: this is what
  // makes "deleted", "excluded by a view switch", and "excluded by
  // search/filter" all resolve to the exact same outcome (selectedItem
  // becomes null, the rail falls back to the review preview) without
  // three separate cases to handle — a deleted item is absent from
  // filteredItems for the same reason a filtered-out item is. Favoriting
  // the selected item does NOT clear it through this path unless
  // favoriting also happens to remove it from the currently active view
  // (e.g. unfavoriting while on the "Yêu thích" view) — which is the
  // correct behavior, not a special case to add.
  const selectedItem = useMemo(
    () =>
      selectedItemId
        ? (filteredItems.find(
            (item) => item.savedVocabularyItemId === selectedItemId,
          ) ?? null)
        : null,
    [filteredItems, selectedItemId],
  );

  // Keeps selectedItemId itself in sync with the derivation above — the
  // derived `selectedItem` already goes null the instant filteredItems
  // stops containing it, so this is bookkeeping (so a stale id doesn't
  // linger in state), not what makes the UI correct. Same "adjust state
  // during render" pattern as the lessonId-sync block above (not a
  // useEffect — this repo's react-hooks/set-state-in-effect rule already
  // caught that first draft here, same as it did for RD-21D): React
  // re-renders before painting, so there's no visible flash and no
  // effect-cascade.
  if (
    selectedItemId &&
    !filteredItems.some((item) => item.savedVocabularyItemId === selectedItemId)
  ) {
    setSelectedItemId(null);
  }

  // Escape deselects. Hard reload is not expected to restore selection —
  // this is transient UI state, a plain useState, never persisted.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setSelectedItemId(null);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // VOC-10 Phase 3C — multi-select, kept conceptually and structurally
  // separate from single-item selection above (owner-locked): its own
  // state, never overloading selectedItemId to also hold a Set. Keyed
  // by savedVocabularyItemId exclusively, same as every other selection/
  // membership concern on this page.
  const [isMultiSelectMode, setIsMultiSelectMode] = useState(false);
  const [multiSelectedIds, setMultiSelectedIds] = useState<Set<string>>(
    () => new Set(),
  );

  function handleEnterMultiSelect() {
    // Single-item inspector must never coexist with bulk-selection state
    // — clearing selectedItemId here (rather than relying on the card's
    // own click-routing to eventually clear it) makes that true the
    // instant multi-select mode turns on, not just once a card is
    // clicked. activeScope/query are deliberately untouched, so the
    // current Library scope, search and filters carry over unchanged.
    setSelectedItemId(null);
    setIsMultiSelectMode(true);
    setMultiSelectedIds(new Set());
  }

  function handleExitMultiSelect() {
    setIsMultiSelectMode(false);
    setMultiSelectedIds(new Set());
  }

  // "Bỏ chọn" — deliberately distinct from handleExitMultiSelect above:
  // clears the selection but keeps multi-select mode active, useful
  // right after a bulk action when the learner wants to build a new
  // selection without leaving the mode.
  function handleClearMultiSelection() {
    setMultiSelectedIds(new Set());
  }

  function handleToggleMultiSelect(savedVocabularyItemId: string) {
    setMultiSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(savedVocabularyItemId)) next.delete(savedVocabularyItemId);
      else next.add(savedVocabularyItemId);
      return next;
    });
  }

  // Owner-locked: "Chọn tất cả" selects exactly the current FINAL
  // visible result set (scope + search + secondary filters already
  // applied via filteredItems) — never a hidden superset. Toggles to
  // "Bỏ chọn tất cả" once every visible item is already selected.
  const allVisibleSelected =
    filteredItems.length > 0 &&
    filteredItems.every((item) => multiSelectedIds.has(item.savedVocabularyItemId));

  function handleToggleSelectAllVisible() {
    if (allVisibleSelected) {
      setMultiSelectedIds(new Set());
    } else {
      setMultiSelectedIds(
        new Set(filteredItems.map((item) => item.savedVocabularyItemId)),
      );
    }
  }

  // Owner-locked reconciliation: multiSelectedIds is reduced to its
  // intersection with the current visible set on every render where
  // filteredItems no longer contains everything previously selected —
  // covers search changes, secondary-filter changes, system-view
  // changes, Collection-scope changes, a selected item being deleted,
  // and membership changes that remove selected items from the active
  // Collection, all through the ONE mechanism (filteredItems already
  // reacting to all of those), rather than six separate cases. Same
  // "adjust state during render" pattern as selectedItemId's own
  // cleanup above, extended from a single value to a Set. No hidden-
  // but-selected vocabulary can survive this.
  if (isMultiSelectMode && multiSelectedIds.size > 0) {
    const visibleIds = new Set(
      filteredItems.map((item) => item.savedVocabularyItemId),
    );
    let needsReconcile = false;
    for (const id of multiSelectedIds) {
      if (!visibleIds.has(id)) {
        needsReconcile = true;
        break;
      }
    }
    if (needsReconcile) {
      const reconciled = new Set<string>();
      for (const id of multiSelectedIds) {
        if (visibleIds.has(id)) reconciled.add(id);
      }
      setMultiSelectedIds(reconciled);
    }
  }

  // Bulk Remove — only ever called when activeScope.kind === "collection"
  // (the right-rail/compact-bar buttons that call this are themselves
  // only rendered in that case), removing selected memberships from the
  // ACTIVE Collection only. Never touches vocabulary, Favorite, review
  // state, or provenance — removeItemFromCollection's own contract
  // already guarantees that; this just loops it over the selection.
  function handleBulkRemoveFromActiveCollection() {
    if (activeScope.kind !== "collection") return;
    for (const savedVocabularyItemId of multiSelectedIds) {
      removeItemFromCollection(activeScope.collectionId, savedVocabularyItemId);
    }
    reloadCollections();
  }

  // Bulk Delete — VOC-10 Phase 3D: for each selected item, invoke the
  // exact same top-level deleteVocabularyLibraryItem orchestration
  // VocabularyCard's single-item Delete uses, rather than reimplementing
  // its surrounding legacy-cleanup logic here.
  function handleBulkDeleteSelected() {
    const selectedItems = items.filter((item) =>
      multiSelectedIds.has(item.savedVocabularyItemId),
    );
    for (const item of selectedItems) {
      deleteVocabularyLibraryItem(item);
    }
    reloadItems();
  }

  const quizPool = useMemo(() => buildGlobalVocabQuizPool(items), [items]);
  const quizGate = useMemo(() => canStartVocabQuiz(quizPool), [quizPool]);

  function handleQueryChange(partial: Partial<VocabularyFilterQuery>) {
    setQuery((prev) => ({ ...prev, ...partial }));
  }

  function handleResetAllFilters() {
    setActiveScope({ kind: "system", view: "all" });
    setQuery({
      status: "all",
      lessonId: "all",
      level: "all",
      sourceKind: "all",
      dueOnly: false,
      favoritesOnly: false,
      sort: "newest",
      searchQuery: "",
    });
  }

  return (
    <ProductShell>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12">
        {isLessonContext && (
          <LessonContextHeader
            lessonTitle={activeLessonTitle}
            savedCount={activeLessonGroup?.savedCount ?? 0}
            dueCount={reviewSummary.dueCount}
            onStartLessonReview={() => setIsReviewQueueOpen(true)}
          />
        )}

        {/* VOC-11: words behind the learner's own wrong answers. */}
        {isLoaded && !isLessonContext && <MistakeWordsSection savedTerms={savedTerms} />}

        {/* Content list or Empty states */}
        {!isLoaded ? (
          <div className="py-20 text-center text-slate-400">
            <div className="inline-block animate-spin w-8 h-8 border-4 border-cyan-600 border-t-transparent rounded-full mb-3" />
            <p className="text-sm font-medium">Đang tải sổ từ vựng của bạn...</p>
          </div>
        ) : isLessonContext ? (
          /* RD-21C lesson-context surface — a deep-linked, scoped view
             reached only via Reading Review's ?lessonId= bridge, left
             structurally as-is (filter bar + grid, no left/right rail):
             the new Library shell below is the default-page redesign,
             not a replacement for this separate, already-scoped surface. */
          <section>
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500 mb-3">
              Từ vựng của bài học này
            </h2>

            <VocabularyFilterBar
              query={query}
              onQueryChange={handleQueryChange}
              lessonOptions={lessonOptions}
              totalResults={filteredItems.length}
            />

            {filteredItems.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center my-6">
                <div className="text-3xl mb-2">🔍</div>
                <h3 className="text-base font-bold text-slate-800 mb-1">
                  Không tìm thấy từ vựng phù hợp
                </h3>
                <p className="text-xs text-slate-500 mb-4">
                  Hãy thử đổi từ khóa tìm kiếm hoặc bỏ chọn một số bộ lọc bên trên.
                </p>
                <button
                  type="button"
                  onClick={handleResetAllFilters}
                  className="text-xs font-semibold px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition-colors"
                >
                  Đặt lại toàn bộ bộ lọc
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-5">
                {filteredItems.map((item) => (
                  <VocabularyCard
                    key={`${item.sourceKind}-${item.lessonId}-${item.id}`}
                    item={item}
                    onItemUpdated={reloadItems}
                  />
                ))}
              </div>
            )}
          </section>
        ) : (
          /* VOC-10 Phase 2A/2B/2C: the default Library shell.
             Desktop (lg+, the reference layout) is unchanged: left-rail
             nav / center library / right-rail (review preview when
             nothing is selected, the item inspector when exactly one
             card is). Multi-select/bulk actions remain Phase 3.
             Visual polish: rail tracks trimmed from 220/320px to 200/300px
             — neither needs more (4 short nav labels; a due-count blurb,
             up to 5 terms, one button, one quiet link) — reclaiming 40px
             for the center, which is the column meant to dominate.

             Below lg, there is no permanent right rail — the desktop
             slot is hidden entirely (see the `hidden lg:block` wrapper
             below) rather than restacked under the grid: Review stays
             reachable via the compact bar instead, and the inspector
             opens as an overlay below the grid instead of occupying a
             third column that doesn't exist at this width. `order-*` +
             `lg:order-0` repositions the compact bar visually right
             after the nav on mobile/tablet without touching desktop's
             column placement, which is driven by plain DOM order. */
          <div className="grid grid-cols-1 lg:grid-cols-[200px_minmax(0,1fr)_300px] gap-6 items-start">
            <VocabularyLibraryNav
              activeScope={activeScope}
              onSelectScope={handleSelectScope}
              totalCount={items.length}
              favoritesCount={favoritesCount}
              dueCount={reviewSummary.dueCount}
              collections={rootCollectionsWithCounts}
              activeRootAncestorId={activeRootAncestorId}
              activeCollectionForDisplay={activeCollection}
              onCreateCollection={handleCreateCollection}
              onOpenOrganizationManager={() => setIsOrganizationManagerOpen(true)}
            />

            {/* VOC-10 Phase 3C: the compact-bar slot's three mutually
                exclusive states, matching the desktop right rail's own
                three states below — multi-select mode never shows the
                due-review compact bar, and vice versa. */}
            {isMultiSelectMode ? (
              // VLSS: fixed to the viewport bottom, not a normal in-flow
              // grid item — the audit found "Thoát chọn nhiều" (and every
              // bulk action) unreachable once a long card list scrolled
              // this bar away, since unlike the desktop right rail it was
              // never sticky. `order-2` is dropped: a `position: fixed`
              // element no longer participates in the grid's layout, so it
              // did nothing once fixed either way. The due-review compact
              // bar in the other branch below is deliberately left exactly
              // as it was — the audit only identified the multi-select
              // exit control as unreachable, not that one.
              <div className="lg:hidden fixed inset-x-0 bottom-0 z-40 px-4 sm:px-6 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                <VocabularyBulkActionsCompactBar
                  selectedIds={multiSelectedIds}
                  collectionTree={organizationManagerTree}
                  activeCollectionId={
                    activeScope.kind === "collection" ? activeScope.collectionId : null
                  }
                  onCollectionsChanged={reloadCollections}
                  onBulkRemoveFromActiveCollection={handleBulkRemoveFromActiveCollection}
                  onBulkDeleteSelected={handleBulkDeleteSelected}
                  onClearSelection={handleClearMultiSelection}
                  onExitMultiSelect={handleExitMultiSelect}
                />
              </div>
            ) : (
              !selectedItem && (
                <div className="lg:hidden order-2">
                  <VocabularyReviewCompactBar
                    dueCount={reviewSummary.dueCount}
                    onStartReview={() => setIsReviewQueueOpen(true)}
                    onStartQuiz={() => setIsQuizOpen(true)}
                    canQuiz={quizGate.canStart}
                  />
                </div>
              )
            )}

            <section className="min-w-0 order-3 lg:order-0">
              {activeScope.kind === "collection" && activeCollection ? (
                <>
                  <VocabularyFolderBreadcrumb
                    path={activeCollectionPath}
                    onNavigate={handleNavigateToCollection}
                    onNavigateToAll={() => handleSelectScope({ kind: "system", view: "all" })}
                  />
                  <VocabularyCollectionHeader
                    collection={activeCollection}
                    onRenamed={reloadCollections}
                    onDeleted={(parentId) => {
                      reloadCollections();
                      // Folder Hierarchy Phase 4 (locked post-delete
                      // navigation): a ROOT delete (parentId null) still
                      // returns to Tất cả — no stale Collection scope left
                      // pointing at what no longer exists. A NESTED delete
                      // now returns to its immediate parent instead of
                      // jumping all the way out to Tất cả — `parentId` is
                      // the pre-delete value the header captured before
                      // calling deleteVocabularyCollection, never
                      // rediscovered after the row is gone.
                      handleSelectScope(
                        parentId === null
                          ? { kind: "system", view: "all" }
                          : { kind: "collection", collectionId: parentId },
                      );
                    }}
                    onChildCreated={reloadCollections}
                  />
                  <VocabularyFolderSection
                    folders={childCollectionsWithCounts}
                    onSelectFolder={handleNavigateToCollection}
                  />
                </>
              ) : (
                <div className="mb-4">
                  <h1 className="text-xl font-bold text-slate-900">
                    {activeScope.kind === "system" ? VIEW_TITLES[activeScope.view] : ""}
                  </h1>
                  {activeScope.kind === "system" && activeScope.view !== "recent" && (
                    <p className="text-sm text-slate-500 mt-0.5">
                      {filteredItems.length} từ
                    </p>
                  )}
                </div>
              )}

              <VocabularyFilterBar
                query={query}
                onQueryChange={handleQueryChange}
                lessonOptions={lessonOptions}
                totalResults={filteredItems.length}
              />

              {/* VOC-10 Phase 3C: one control slot that morphs between
                  "enter multi-select" (normal mode) and "select all
                  visible" (multi-select mode) — kept compact and single-
                  purpose rather than showing both at once. "Chọn tất cả"
                  operates on filteredItems exactly (scope + search +
                  secondary filters already applied), never a hidden
                  superset, per the locked Select-All semantics.

                  VLSS pre-merge fix: with a genuinely empty GLOBAL library
                  (items.length === 0, not just a filtered/Collection-scoped
                  view), offering "☑ Chọn nhiều" is an entry control with
                  nothing to select — the owner asked for it to not be
                  offered there. Gated on the OR with isMultiSelectMode
                  (not a bare items.length > 0 check) so this slot keeps
                  rendering its already-correct, already-disabled "Chọn tất
                  cả (0)" state if multi-select is somehow still active when
                  the library empties out mid-session (e.g. bulk-deleting
                  every selected item) — that state doesn't crash or trap
                  the learner today (Thoát chọn nhiều stays reachable via
                  the rail/compact bar regardless), so it's left exactly as
                  it already behaves rather than being special-cased here
                  too. An empty search result or an empty Collection still
                  has real vocabulary in the library, so items.length > 0
                  there and this control is unaffected. */}
              {(items.length > 0 || isMultiSelectMode) && (
                <div className="flex justify-end mb-3">
                  {!isMultiSelectMode ? (
                    <button
                      type="button"
                      onClick={handleEnterMultiSelect}
                      className="text-xs font-semibold text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 px-2.5 py-1.5 rounded-lg transition-colors"
                    >
                      ☑ Chọn nhiều
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleToggleSelectAllVisible}
                      disabled={filteredItems.length === 0}
                      className="text-xs font-semibold text-indigo-700 hover:text-indigo-800 hover:bg-indigo-50 px-2.5 py-1.5 rounded-lg transition-colors disabled:text-slate-300 disabled:cursor-not-allowed"
                    >
                      {allVisibleSelected
                        ? "Bỏ chọn tất cả"
                        : `Chọn tất cả (${filteredItems.length})`}
                    </button>
                  )}
                </div>
              )}

              {items.length === 0 && !isActiveFolderScope ? (
                /* VLSS: the GLOBAL empty-library state — moved here (same
                   copy, unchanged) from what used to be a top-level branch
                   that replaced the entire shell. The real Library shell —
                   left nav (system views + Collections), toolbar, right
                   rail — stays mounted even with zero saved vocabulary;
                   only this center content becomes the empty message.
                   Folder Hierarchy Phase 3 pre-merge fix: gated on
                   `!isActiveFolderScope` too — a globally empty vocabulary
                   library does NOT imply an active FOLDER has no
                   navigable content (its child folders exist independently
                   of whether any vocabulary has ever been saved anywhere),
                   so a resolved active Collection scope now always falls
                   through to its own true-empty/children-only/grid
                   branches below instead of being overridden by this
                   generic message. Only a system-view scope (or no
                   resolved active Collection at all) reaches this branch. */
                <div className="bg-white rounded-3xl border border-slate-200/80 p-8 md:p-14 text-center max-w-2xl mx-auto shadow-sm my-6">
                  <div className="w-16 h-16 bg-cyan-50 rounded-2xl flex items-center justify-center text-3xl mx-auto mb-4 border border-cyan-100">
                    🔤
                  </div>
                  <h2 className="text-xl font-bold text-slate-900 mb-2">
                    Sổ từ vựng của bạn đang trống
                  </h2>
                  <p className="text-slate-600 text-sm leading-relaxed mb-6">
                    Khi làm bài tập Reading, bạn có thể bấm <strong>&quot;Lưu từ&quot;</strong> trong danh sách Teacher Lexicon hoặc <strong>bôi đen trực tiếp</strong> câu chữ trong bài đọc để lưu vào sổ từ vựng này.
                  </p>
                  <div className="flex flex-wrap justify-center gap-3">
                    <Link
                      href="/reading"
                      className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-cyan-700 hover:bg-cyan-800 text-white font-bold text-sm shadow-md transition-all"
                    >
                      <span>📖 Khám phá bài đọc ngay</span>
                    </Link>
                  </div>
                </div>
              ) : isActiveFolderScope &&
                activeCollection &&
                activeCollection.parentId === null &&
                !hasDirectVocabulary &&
                !hasDirectChildFolders ? (
                /* Folder Hierarchy Phase 3 — TRUE EMPTY, ROOT folder: no
                   direct vocabulary AND no direct child folders. Heading
                   updated for folder terminology; the supporting copy/CTA
                   (go add vocabulary from Tất cả) is preserved exactly —
                   this is the ONE case it remains factually correct, since
                   the Add-to-Collection picker DOES expose roots as
                   destinations. */
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center my-6">
                  <div className="text-3xl mb-2">🗂️</div>
                  <h3 className="text-base font-bold text-slate-800 mb-1">
                    Thư mục này đang trống
                  </h3>
                  <p className="text-xs text-slate-500 mb-4">
                    Chọn từ vựng trong Tất cả và thêm vào bộ này.
                  </p>
                  <button
                    type="button"
                    onClick={() => handleSelectScope({ kind: "system", view: "all" })}
                    className="text-xs font-semibold px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition-colors"
                  >
                    ← Xem Tất cả từ vựng
                  </button>
                </div>
              ) : isActiveFolderScope &&
                activeCollection &&
                activeCollection.parentId !== null &&
                !hasDirectVocabulary &&
                !hasDirectChildFolders ? (
                /* Folder Hierarchy Phase 3 pre-merge fix — TRUE EMPTY,
                   NESTED folder: same heading, but the root folder's CTA
                   promises an action ("pick vocabulary in Tất cả and add
                   it to this bộ") that a nested folder cannot actually
                   fulfill today — the Add-to-Collection picker is
                   intentionally root-only until the later hierarchical-
                   picker phase. Honest passive copy, no CTA button, no
                   hierarchical picker built here. */
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center my-6">
                  <div className="text-3xl mb-2">🗂️</div>
                  <h3 className="text-base font-bold text-slate-800 mb-1">
                    Thư mục này đang trống
                  </h3>
                  <p className="text-xs text-slate-500">
                    Chưa có từ vựng trực tiếp trong thư mục này.
                  </p>
                </div>
              ) : activeScope.kind === "collection" &&
                activeCollection &&
                !hasDirectVocabulary &&
                hasDirectChildFolders ? (
                /* Folder Hierarchy Phase 3 — CHILDREN-ONLY: zero direct
                   vocabulary but real child folders exist (already
                   rendered above, in VocabularyFolderSection) — this is
                   NOT empty, so no heavy empty-state card here, just a
                   quiet note that direct vocabulary specifically is
                   absent. */
                <p className="text-xs text-slate-500 text-center my-6">
                  Chưa có từ trực tiếp trong thư mục này.
                </p>
              ) : filteredItems.length === 0 ? (
                /* Empty State: No search/filter results */
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center my-6">
                  <div className="text-3xl mb-2">🔍</div>
                  <h3 className="text-base font-bold text-slate-800 mb-1">
                    Không tìm thấy từ vựng phù hợp
                  </h3>
                  <p className="text-xs text-slate-500 mb-4">
                    Hãy thử đổi từ khóa tìm kiếm hoặc bỏ chọn một số bộ lọc bên trên.
                  </p>
                  <button
                    type="button"
                    onClick={handleResetAllFilters}
                    className="text-xs font-semibold px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition-colors"
                  >
                    Đặt lại toàn bộ bộ lọc
                  </button>
                </div>
              ) : (
                /* Cards Grid — Visual Polish: auto-fit/minmax instead of
                   viewport-driven column counts (sm:/xl:), because this
                   grid's real constraint is the CENTER column's own width
                   (shrunk by the two rails sharing the row), not the
                   viewport. xl:grid-cols-3 used to trigger off a 1440px+
                   viewport even though the center here is only ~650-700px
                   at that width, forcing ~220px cards. minmax(300px, 1fr)
                   lets the browser fit however many 300px+ columns
                   genuinely fit — 1 on mobile, usually 2 around 650-850px,
                   naturally more on a wider center — with auto-fit (not
                   auto-fill) so existing cards stretch to fill the row
                   rather than leaving a reserved-but-empty track. 300px
                   chosen by inspecting VocabularyCard's own content: enough
                   room for its footer (due label + favorite + note +
                   delete) to sit on one line without wrapping. */
                <div className="grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] gap-4 md:gap-5">
                  {filteredItems.map((item) => (
                    <VocabularyCard
                      key={`${item.sourceKind}-${item.lessonId}-${item.id}`}
                      item={item}
                      onItemUpdated={reloadItems}
                      isSelected={item.savedVocabularyItemId === selectedItemId}
                      onToggleSelect={() =>
                        handleToggleSelect(item.savedVocabularyItemId)
                      }
                      isMultiSelectMode={isMultiSelectMode}
                      isMultiSelected={multiSelectedIds.has(item.savedVocabularyItemId)}
                      onToggleMultiSelect={() =>
                        handleToggleMultiSelect(item.savedVocabularyItemId)
                      }
                    />
                  ))}
                </div>
              )}
            </section>

            {/* VOC-10 Phase 2B/2C/3C: exactly one of these THREE rail
                states at a time — never stacked, never coexisting (a
                single-item inspector must never show while multi-select
                is active, per the locked instruction — enforced above by
                clearing selectedItemId on entry, but this ternary's own
                ordering, checking isMultiSelectMode first, is a second,
                structural guarantee of the same invariant). Desktop-
                only: below lg the inspector/bulk panel open as overlays/
                compact bars instead, and the review preview is replaced
                by the compact bar above. `hidden lg:block` is passed as
                a className INTO each component's own root element, never
                a wrapping `<div>` — a wrapper here would demote to being
                the grid's direct child instead of the sticky-positioned
                `<aside>`, which breaks `lg:sticky` (confirmed live in
                Phase 2C: the rail scrolled off-screen instead of
                sticking once a wrapper div sat between it and the
                grid). */}
            {isMultiSelectMode ? (
              <VocabularyBulkActionsPanel
                selectedIds={multiSelectedIds}
                collectionTree={organizationManagerTree}
                activeCollectionId={
                  activeScope.kind === "collection" ? activeScope.collectionId : null
                }
                onCollectionsChanged={reloadCollections}
                onBulkRemoveFromActiveCollection={handleBulkRemoveFromActiveCollection}
                onBulkDeleteSelected={handleBulkDeleteSelected}
                onClearSelection={handleClearMultiSelection}
                onExitMultiSelect={handleExitMultiSelect}
                className="hidden lg:block"
              />
            ) : selectedItem ? (
              <VocabularyItemInspector
                item={selectedItem}
                onClose={() => setSelectedItemId(null)}
                onItemUpdated={reloadItems}
                collectionTree={organizationManagerTree}
                onCollectionsChanged={reloadCollections}
                className="hidden lg:block"
              />
            ) : (
              <VocabularyReviewPreviewRail
                dueCount={reviewSummary.dueCount}
                previewTerms={dueQueuePreview.map((item) => item.term)}
                onStartReview={() => setIsReviewQueueOpen(true)}
                onStartQuiz={() => setIsQuizOpen(true)}
                canQuiz={quizGate.canStart}
                className="hidden lg:block"
              />
            )}
          </div>
        )}

        {/* VLSS: reserves scroll room below the card grid so the fixed
            bottom bulk-actions bar (below lg, multi-select only — see
            above) never permanently covers the last card or the exit
            control. Guarded on !isLessonContext too, matching exactly
            when that fixed bar can actually be mounted (the lesson-context
            surface's own grid never renders it). */}
        {isMultiSelectMode && !isLessonContext && (
          <div className="h-32 lg:hidden" aria-hidden="true" />
        )}

        {/* VOC-10 Phase 2C: below lg, selecting an item opens the same
            VocabularyItemInspector as an overlay instead of an inline
            rail column (there is none at this width) — reusing this
            app's existing modal-backdrop convention (see
            VocabularyReviewQueueModal) rather than introducing a new
            overlay pattern. Escape already clears selectedItemId via the
            keydown listener above, which closes this the same way it
            closes the desktop inspector. */}
        {selectedItem && (
          <div
            className="lg:hidden fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-start sm:items-center justify-center p-3 sm:p-6 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-label="Chi tiết từ vựng"
          >
            <div className="w-full sm:max-w-md">
              <VocabularyItemInspector
                item={selectedItem}
                onClose={() => setSelectedItemId(null)}
                onItemUpdated={reloadItems}
                collectionTree={organizationManagerTree}
                onCollectionsChanged={reloadCollections}
              />
            </div>
          </div>
        )}

        {/* Due-based Review Queue (VOC-02) — scoped to the active lesson
            context when present (reviewQueueItems above), the exact same
            modal/scheduler used everywhere else on this page. */}
        {isReviewQueueOpen && (
          <VocabularyReviewQueueModal
            items={reviewQueueItems}
            onClose={() => {
              setIsReviewQueueOpen(false);
              reloadItems();
            }}
            onSessionProgress={reloadItems}
          />
        )}

        {/* Global Vocab Quiz Modal */}
        {isQuizOpen && (
          <VocabQuizModal
            isOpen={isQuizOpen}
            quizTitle="Ôn tập Từ vựng Tổng hợp"
            scopeLabel="Tất cả bài học"
            poolItems={quizPool}
            onClose={() => setIsQuizOpen(false)}
            onSessionComplete={reloadItems}
          />
        )}

        {/* Folder Hierarchy Phase 5 — Organization Manager. Conditionally
            mounted (see the state's own comment above) rather than passed
            an `isOpen` prop, so every ephemeral Manager state hook resets
            for free on each open/close. */}
        {isOrganizationManagerOpen && (
          <VocabularyOrganizationManager
            tree={organizationManagerTree}
            items={items}
            activeScope={activeScope}
            onClose={() => setIsOrganizationManagerOpen(false)}
            onOpenFolderInLibrary={handleOpenFolderInLibrary}
            onCollectionsChanged={reloadCollections}
            onCollectionsDeleted={handleOrganizationManagerCollectionsDeleted}
          />
        )}
      </div>
    </ProductShell>
  );
}
