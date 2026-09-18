"use client";

import type { ReactNode } from "react";
import { useEffect, useMemo, useRef, useState } from "react";

import {
  isPassageManualLexiconSelection,
  type LexiconEntry,
  type ManualLexiconSelection,
} from "../../types/readingStudy.types";

import {
  buildVocabPackPreview,
  createUserVocabPackFromPreview,
} from "../../lib/reading-study/vocabPackBuilder";
import { listSessionLexiconEntriesByLesson } from "../../storage/reading-study/sessionLexiconStorage";
import {
  listSavedLexiconItemsByLesson,
  removeSavedLexiconItem,
  saveUserVocabPackWithLexiconItems,
  upsertSavedLexiconItem,
} from "../../storage/reading-study/vocabPackStorage";
import {
  listManualLexiconSelectionsByLesson,
  removeManualLexiconSelection,
  updateManualLexiconSelectionNote,
} from "../../storage/reading-study/manualLexiconStorage";
import {
  buildLessonLexiconQuizPool,
  canStartVocabQuiz,
  MIN_QUIZ_POOL_ITEMS,
  type VocabQuizGateReasonCode,
} from "../../lib/reading-study/vocabQuizBuilder";
import { VocabQuizModal } from "./VocabQuizModal";
import {
  getManualSelectionLocationLabel,
  getManualSelectionParagraphId,
  isEntryHighlighted,
  LexiconEntryCard,
  ManualSelectionCard,
} from "./LexiconCards";

import styles from "../../styles/readingStudy.module.css";

// Source tabs (Teacher Lexicon / Looked-up Words / Manual Selections) show
// where vocabulary can come from; "my" is the saved destination — kept
// visually distinct in the tab row (see the divider + destination style
// rendered below).
export type LexiconTab = "teacher" | "lookedUp" | "manual" | "my";
// "az" sorts alphabetically; "passage" (the default) follows reading
// order. "Recommended order" was removed — it read as an unexplained
// internal ranking to learners.
type SortMode = "passage" | "az";
// Looked-up Words and Manual Selections both care about "have I saved this
// yet", not CEFR level/type — those don't describe a learner-authored
// fragment or make the looked-up list any easier to scan.
type SavedStatusFilter = "all" | "unsaved" | "saved";
// My Lexicon's "source" is a best-effort classification, not a persisted
// field: a saved authored entry is "lookedUp" if the learner ever clicked
// it this session (sessionEntryIds), else "teacher"; a saved manual
// selection is always "manual". Good enough for filtering without adding
// new tracking to SavedLexiconItem.
type MyLexiconSourceFilter = "all" | "teacher" | "lookedUp" | "manual";

// IELTS Reading passages don't realistically use A1/A2 vocabulary, so the
// level filter only offers the bands that actually show up in lesson data.
const CEFR_LEVEL_OPTIONS = ["B1", "B2", "C1", "C2"];

type LexiconOverviewModalProps = {
  isOpen: boolean;
  onClose: () => void;
  lessonId: string;
  lessonTitle: string;
  entries: LexiconEntry[];
  recommendedEntries: LexiconEntry[];
  /** Every lexicon entry in the lesson, unlike `entries` above which is
   * scoped to the passage currently being studied — needed so the
   * Battle quiz pool can draw on saved words from every passage in the
   * lesson, not just the one on screen right now. Not used for anything
   * this modal displays (Teacher Lexicon/Looked-up/Manual tabs all still
   * use the passage-scoped `entries`). */
  allLessonLexiconEntries: LexiconEntry[];
  paragraphs: { id: string }[];
  getParagraphLabel: (paragraphId: string) => string;
  /** Which tab the modal should show as soon as it opens. Defaults to "teacher". */
  initialTab?: LexiconTab;
  /** Reports the active tab back to the parent whenever it changes while
   * open — lets an "Open Vocabulary" entry point reopen on whatever tab
   * was last shown instead of always resetting to Teacher Lexicon. */
  onActiveTabChange?: (tab: LexiconTab) => void;
};

function normalizeQuery(value: string) {
  return value.trim().toLowerCase();
}

// canStartVocabQuiz only returns a scope-neutral reason code — this modal
// is the one place that knows its quiz pool is the whole lesson's My
// Lexicon, so that scope-specific copy lives here, not in the builder.
function getLessonQuizDisabledReason(
  reasonCode: VocabQuizGateReasonCode | undefined,
) {
  if (reasonCode === "TOO_FEW_DISTINCT_ANSWERS") {
    return "Need a bit more variety — some saved meanings are too similar.";
  }

  return `Save at least ${MIN_QUIZ_POOL_ITEMS} words to unlock the quiz.`;
}

function matchesSearch(entry: LexiconEntry, query: string) {
  if (!query) return true;

  const haystack = [
    entry.text,
    entry.meaningVi,
    entry.simpleMeaningEn,
    ...entry.collocations,
    ...entry.synonyms,
  ]
    .join(" ")
    .toLowerCase();

  return haystack.includes(query);
}

function matchesLevel(entry: LexiconEntry, level: string) {
  if (level === "all") return true;

  return String(entry.level ?? "").includes(level);
}

function matchesType(entry: LexiconEntry, type: string) {
  if (type === "all") return true;

  return entry.type === type;
}

function matchesParagraph(paragraphId: string | undefined, filter: string) {
  if (filter === "all") return true;

  return paragraphId === filter;
}

// Manual selections have no level/type/highlight/priority metadata, so
// they're only ever filtered by free-text search — never by the CEFR
// level, POS type, highlight, or priority controls, which don't apply to
// learner-authored fragments.
function matchesManualSearch(selection: ManualLexiconSelection, query: string) {
  if (!query) return true;

  const haystack = [
    selection.selectedText,
    selection.contextSentence,
    selection.note ?? "",
  ]
    .join(" ")
    .toLowerCase();

  return haystack.includes(query);
}

function matchesSavedStatus(
  id: string,
  filter: SavedStatusFilter,
  savedEntryIds: Set<string>,
) {
  if (filter === "all") return true;

  const isSaved = savedEntryIds.has(id);

  return filter === "saved" ? isSaved : !isSaved;
}

// Each source tab (Teacher Lexicon / Looked-up Words / Manual Selections)
// gets one of these: a single compact context line on the left, an
// optional small CTA pill on the right — kept above the filters so it's
// never lost below them, but deliberately slim so it doesn't push the
// actual lexicon cards down. My Lexicon uses it too, with no action,
// since it's the saved destination, not a source with something to add.
function LexiconSourceBar({
  contextLabel,
  action,
}: {
  contextLabel: string;
  action?: ReactNode;
}) {
  return (
    <div className={styles.lexiconSourceBar}>
      <p className={styles.lexiconSourceBarLabel}>{contextLabel}</p>

      {action ? (
        <div className={styles.lexiconSourceBarAction}>{action}</div>
      ) : null}
    </div>
  );
}

// Shown in My Lexicon's empty state — points the learner at where words
// actually come from instead of just saying "empty" with no next step.
// Deliberately does not save anything itself; clicking only switches tabs.
function MyLexiconSourceCard({
  title,
  count,
  description,
  buttonLabel,
  onReview,
}: {
  title: string;
  count: number;
  description: string;
  buttonLabel: string;
  onReview: () => void;
}) {
  // Hidden rather than shown disabled — a zero-count card has nothing the
  // learner can act on, so it's just dead weight in an already-empty state.
  if (count === 0) return null;

  return (
    <article
      className={styles.myLexiconSourceCard}
      onClick={onReview}
      role="button"
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onReview();
        }
      }}
    >
      <div>
        <h4 className={styles.myLexiconSourceCardTitle}>
          {title} ({count})
        </h4>
        <p className={styles.myLexiconSourceCardDescription}>{description}</p>
      </div>

      <button
        type="button"
        className={styles.myLexiconSourceCardButton}
        onClick={(event) => {
          event.stopPropagation();
          onReview();
        }}
      >
        {buttonLabel}
      </button>
    </article>
  );
}

export function LexiconOverviewModal({
  isOpen,
  onClose,
  lessonId,
  lessonTitle,
  entries,
  recommendedEntries,
  allLessonLexiconEntries,
  paragraphs,
  getParagraphLabel,
  initialTab = "teacher",
  onActiveTabChange,
}: LexiconOverviewModalProps) {
  const [activeTab, setActiveTab] = useState<LexiconTab>(initialTab);
  const [searchQuery, setSearchQuery] = useState("");
  const [paragraphFilter, setParagraphFilter] = useState("all");
  const [levelFilter, setLevelFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [sortMode, setSortMode] = useState<SortMode>("passage");
  const [savedStatusFilter, setSavedStatusFilter] =
    useState<SavedStatusFilter>("all");
  const [myLexiconSourceFilter, setMyLexiconSourceFilter] =
    useState<MyLexiconSourceFilter>("all");
  const [savedEntryIds, setSavedEntryIds] = useState<Set<string>>(new Set());
  const [sessionEntryIds, setSessionEntryIds] = useState<Set<string>>(
    new Set(),
  );
  // Ids in newest-viewed-first order (parallel to sessionEntryIds, which
  // is only a membership check) — used to sort the Looked-up Words tab.
  const [sessionEntryOrder, setSessionEntryOrder] = useState<string[]>([]);
  const [manualSelections, setManualSelections] = useState<
    ManualLexiconSelection[]
  >([]);
  const [isQuizOpen, setIsQuizOpen] = useState(false);

  // Applies initialTab only on the closed->open transition, never while
  // already open. Without this guard, onActiveTabChange below echoes every
  // tab change back into the parent's lexiconModalInitialTab state, which
  // flows back in as this effect's own initialTab dependency — an infinite
  // setActiveTab <-> onActiveTabChange loop ("Maximum update depth
  // exceeded") the moment the two ever briefly disagree (e.g. reopening
  // via an entry point that requests a specific tab while a different tab
  // was left active from the previous time the modal was open).
  const wasLexiconModalOpenRef = useRef(false);

  useEffect(() => {
    const justOpened = isOpen && !wasLexiconModalOpenRef.current;

    if (justOpened) {
      setActiveTab(initialTab);
    }

    wasLexiconModalOpenRef.current = isOpen;
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen) return;

    onActiveTabChange?.(activeTab);
  }, [isOpen, activeTab, onActiveTabChange]);

  useEffect(() => {
    if (!isOpen) return;

    const savedItems = listSavedLexiconItemsByLesson(lessonId);

    setSavedEntryIds(new Set(savedItems.map((item) => item.entryId)));

    const sessionEntries = listSessionLexiconEntriesByLesson(lessonId);

    setSessionEntryIds(new Set(sessionEntries.map((entry) => entry.entryId)));
    setSessionEntryOrder(sessionEntries.map((entry) => entry.entryId));

    // Manual selections already come back newest-created-first from
    // storage (see listManualLexiconSelectionsByLesson) — no extra
    // sorting needed here to satisfy "newest first" for this tab.
    setManualSelections(listManualLexiconSelectionsByLesson(lessonId));
  }, [isOpen, lessonId]);

  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const typeOptions = useMemo(
    () => Array.from(new Set(entries.map((entry) => entry.type))).sort(),
    [entries],
  );

  const paragraphOrderIndex = useMemo(() => {
    const map = new Map<string, number>();

    paragraphs.forEach((paragraph, index) => map.set(paragraph.id, index));

    return map;
  }, [paragraphs]);

  const paragraphOptions = useMemo(
    () =>
      paragraphs.map((paragraph) => ({
        id: paragraph.id,
        label: getParagraphLabel(paragraph.id),
      })),
    [paragraphs, getParagraphLabel],
  );

  const teacherBaseList = useMemo(() => {
    if (sortMode === "az") {
      return [...entries].sort((first, second) =>
        first.text.localeCompare(second.text),
      );
    }

    // "passage" (default): reading order.
    function getOrderIndex(entry: LexiconEntry) {
      const paragraphId = entry.occurrences[0]?.paragraphId;

      return paragraphId
        ? paragraphOrderIndex.get(paragraphId) ?? Number.MAX_SAFE_INTEGER
        : Number.MAX_SAFE_INTEGER;
    }

    return [...entries].sort(
      (first, second) =>
        getOrderIndex(first) - getOrderIndex(second) ||
        first.text.localeCompare(second.text),
    );
  }, [entries, sortMode, paragraphOrderIndex]);

  // "My Lexicon" resolves SavedLexiconItem.entryId against two independent
  // pools: authored LexiconEntry[] and the learner's own
  // ManualLexiconSelection[]. Neither list can stand in for the other, so
  // both are computed explicitly and rendered with their own card
  // component (LexiconEntryCard / ManualSelectionCard).
  //
  // Deliberately filters allLessonLexiconEntries (every passage), not the
  // passage-scoped `entries` prop Teacher Lexicon/Looked-up Words use —
  // My Lexicon and the Battle quiz built from it are both lesson-wide by
  // design (a learner's saved words don't stop existing when they switch
  // passages), so this is the one place in the modal that intentionally
  // ignores which passage is currently on screen.
  const myLexiconAuthoredEntries = useMemo(
    () =>
      allLessonLexiconEntries.filter((entry) => savedEntryIds.has(entry.id)),
    [allLessonLexiconEntries, savedEntryIds],
  );

  const sessionViewOrderIndex = useMemo(() => {
    const map = new Map<string, number>();

    sessionEntryOrder.forEach((entryId, index) => map.set(entryId, index));

    return map;
  }, [sessionEntryOrder]);

  // Newest opened first — sessionEntryOrder is already sorted that way, so
  // this just re-applies that order after filtering the authored list down
  // to looked-up entries (matching-index order isn't guaranteed by filter
  // alone, since `entries` itself is in passage order).
  const lookedUpEntries = useMemo(() => {
    return entries
      .filter((entry) => sessionEntryIds.has(entry.id))
      .sort(
        (first, second) =>
          (sessionViewOrderIndex.get(first.id) ?? Number.MAX_SAFE_INTEGER) -
          (sessionViewOrderIndex.get(second.id) ?? Number.MAX_SAFE_INTEGER),
      );
  }, [entries, sessionEntryIds, sessionViewOrderIndex]);

  const unsavedLookedUpEntries = useMemo(
    () => lookedUpEntries.filter((entry) => !savedEntryIds.has(entry.id)),
    [lookedUpEntries, savedEntryIds],
  );

  const unsavedManualSelections = useMemo(
    () =>
      manualSelections.filter((selection) => !savedEntryIds.has(selection.id)),
    [manualSelections, savedEntryIds],
  );

  const savedManualSelections = useMemo(
    () =>
      manualSelections.filter((selection) => savedEntryIds.has(selection.id)),
    [manualSelections, savedEntryIds],
  );

  // Lesson-wide quiz pool (current MVP scope: "My Lexicon Battle" fights
  // every saved word in the lesson, from any passage — not just the one on
  // screen). Now that myLexiconAuthoredEntries above is itself lesson-wide,
  // this can reuse it directly rather than keeping a second, identical
  // memo around — the My Lexicon tab display and the Battle pool are the
  // same underlying set. Memoized so VocabQuizModal's build-on-open effect
  // doesn't see a new array on every render (which would silently restart
  // an in-progress quiz). Note-less manual selections are dropped inside
  // the builder since they have nothing to quiz on.
  const lessonQuizPool = useMemo(
    () =>
      buildLessonLexiconQuizPool({
        lessonId,
        lessonTitle,
        authoredEntries: myLexiconAuthoredEntries,
        manualSelections: savedManualSelections,
        sessionEntryIds,
      }),
    [
      lessonId,
      lessonTitle,
      myLexiconAuthoredEntries,
      savedManualSelections,
      sessionEntryIds,
    ],
  );

  const lessonQuizGate = useMemo(
    () => canStartVocabQuiz(lessonQuizPool),
    [lessonQuizPool],
  );

  useEffect(() => {
    if (!isOpen) setIsQuizOpen(false);
  }, [isOpen]);

  // "custom" + every entry id bypasses vocabPackBuilder's tier scoring
  // entirely (packLevel "core" would silently drop plain, low-priority
  // words) — Teacher Pack must save every entry shown in this tab, not a
  // curated subset the learner never sees explained.
  const teacherPackPreview = useMemo(
    () =>
      buildVocabPackPreview({
        entries,
        packLevel: "custom",
        customEntryIds: entries.map((entry) => entry.id),
      }),
    [entries],
  );

  const unsavedTeacherPackEntryIds = useMemo(
    () =>
      teacherPackPreview.entryIds.filter(
        (entryId) => !savedEntryIds.has(entryId),
      ),
    [teacherPackPreview, savedEntryIds],
  );

  // RD-19: Study Mode's own Essential Pack — the exact same "essential"
  // tier scoring Review's Essential Pack card already applies
  // (shouldIncludeInEssentialPack in vocabPackBuilder.ts: answer-critical,
  // learningPriority === "essential", or high-transfer phrase-like
  // entries), run over this tab's own `entries`. mistakeLinkedEntries is
  // deliberately omitted (defaults to []) — Study Mode has no submitted
  // attempt, so there is no mistake-linked signal to pass, not a
  // redefinition of what "essential" means. The other inclusion criteria
  // are unaffected by that and still apply exactly as they do in Review.
  const essentialPackPreview = useMemo(
    () =>
      buildVocabPackPreview({
        entries,
        packLevel: "essential",
      }),
    [entries],
  );

  const unsavedEssentialPackEntryIds = useMemo(
    () =>
      essentialPackPreview.entryIds.filter(
        (entryId) => !savedEntryIds.has(entryId),
      ),
    [essentialPackPreview, savedEntryIds],
  );

  // Derived live from savedEntryIds (the same source every other saved-
  // state badge in this modal already reads), not from a separately
  // persisted pack record — so if the learner later removes one Essential
  // item from My Lexicon, this naturally flips back to false and the CTA
  // returns to "Save Essential Pack" on its own, no extra reconciliation
  // logic required.
  const hasSavedEssentialPack =
    essentialPackPreview.entryIds.length > 0 &&
    unsavedEssentialPackEntryIds.length === 0;

  const totalCount = entries.length;
  const highlightedCount = entries.filter(isEntryHighlighted).length;
  const lexiconOnlyCount = totalCount - highlightedCount;

  const query = normalizeQuery(searchQuery);

  // The count shown on the "My Lexicon" tab/header is always the sum of
  // what's actually rendered in that tab (authored cards + manual cards),
  // never a raw storage-ids count that could drift from the two pools.
  const myLexiconCount =
    myLexiconAuthoredEntries.length + savedManualSelections.length;

  // Each tab's visible list applies only the filters that make sense for
  // it — see the SavedStatusFilter/MyLexiconSourceFilter comments above.
  // Every tab shares search + paragraph; the rest are tab-specific.
  // Teacher Lexicon: + level + type.
  const visibleTeacherEntries = useMemo(
    () =>
      teacherBaseList.filter(
        (entry) =>
          matchesSearch(entry, query) &&
          matchesParagraph(entry.occurrences[0]?.paragraphId, paragraphFilter) &&
          matchesLevel(entry, levelFilter) &&
          matchesType(entry, typeFilter),
      ),
    [teacherBaseList, query, paragraphFilter, levelFilter, typeFilter],
  );

  // Looked-up Words: + saved-status only. No level/type — those describe
  // the lesson's curated tiers, not "have I opened/saved this".
  const visibleLookedUpEntries = useMemo(
    () =>
      lookedUpEntries.filter(
        (entry) =>
          matchesSearch(entry, query) &&
          matchesParagraph(entry.occurrences[0]?.paragraphId, paragraphFilter) &&
          matchesSavedStatus(entry.id, savedStatusFilter, savedEntryIds),
      ),
    [lookedUpEntries, query, paragraphFilter, savedStatusFilter, savedEntryIds],
  );

  // Manual Selections: + saved-status only. No level/type — manual
  // selections don't carry reliable CEFR/type data.
  const visibleManualSelections = useMemo(
    () =>
      manualSelections.filter(
        (selection) =>
          matchesManualSearch(selection, query) &&
          matchesParagraph(
            getManualSelectionParagraphId(selection),
            paragraphFilter,
          ) &&
          matchesSavedStatus(selection.id, savedStatusFilter, savedEntryIds),
      ),
    [manualSelections, query, paragraphFilter, savedStatusFilter, savedEntryIds],
  );

  // My Lexicon: + source only. Source is a best-effort split (see
  // MyLexiconSourceFilter) since mixed authored/manual entries don't share
  // level/type metadata cleanly.
  const visibleMyLexiconAuthoredEntries = useMemo(() => {
    if (myLexiconSourceFilter === "manual") return [];

    return myLexiconAuthoredEntries.filter((entry) => {
      if (!matchesSearch(entry, query)) return false;
      if (!matchesParagraph(entry.occurrences[0]?.paragraphId, paragraphFilter)) {
        return false;
      }
      if (myLexiconSourceFilter === "all") return true;

      const classification = sessionEntryIds.has(entry.id)
        ? "lookedUp"
        : "teacher";

      return classification === myLexiconSourceFilter;
    });
  }, [
    myLexiconAuthoredEntries,
    query,
    paragraphFilter,
    myLexiconSourceFilter,
    sessionEntryIds,
  ]);

  const visibleMyLexiconManualSelections = useMemo(() => {
    if (
      myLexiconSourceFilter === "teacher" ||
      myLexiconSourceFilter === "lookedUp"
    ) {
      return [];
    }

    return savedManualSelections.filter(
      (selection) =>
        matchesManualSearch(selection, query) &&
        matchesParagraph(
          getManualSelectionParagraphId(selection),
          paragraphFilter,
        ),
    );
  }, [savedManualSelections, query, paragraphFilter, myLexiconSourceFilter]);

  function handleToggleSave(entry: LexiconEntry) {
    if (savedEntryIds.has(entry.id)) {
      removeSavedLexiconItem({ entryId: entry.id, lessonId });

      setSavedEntryIds((previous) => {
        const next = new Set(previous);

        next.delete(entry.id);

        return next;
      });

      return;
    }

    upsertSavedLexiconItem({ entryId: entry.id, lessonId });

    setSavedEntryIds((previous) => new Set(previous).add(entry.id));
  }

  // Mirrors the exit prompt's Teacher Pack save (same "core" tier, same
  // pack-creation side effect) so accepting it here also suppresses the
  // exit prompt's tier options on a later visit, exactly as if it had been
  // saved from there.
  function handleAddTeacherPack() {
    const pack = createUserVocabPackFromPreview({
      lessonId,
      title: "Teacher Pack",
      source: "study_mode",
      preview: teacherPackPreview,
    });

    saveUserVocabPackWithLexiconItems(pack);

    setSavedEntryIds(
      (previous) => new Set([...previous, ...teacherPackPreview.entryIds]),
    );
  }

  // RD-19: same shape as handleAddTeacherPack above — createUserVocabPack-
  // FromPreview + saveUserVocabPackWithLexiconItems is the existing,
  // unchanged persistence path (SavedLexiconItem is keyed by entryId, so
  // re-saving after a partial removal never duplicates an entry). No new
  // storage model, no new provenance handling.
  function handleSaveEssentialPack() {
    if (essentialPackPreview.entryIds.length === 0) return;

    const pack = createUserVocabPackFromPreview({
      lessonId,
      title: "Essential Pack",
      source: "study_mode",
      preview: essentialPackPreview,
    });

    saveUserVocabPackWithLexiconItems(pack);

    setSavedEntryIds(
      (previous) => new Set([...previous, ...essentialPackPreview.entryIds]),
    );
  }

  function handleSaveUnsavedLookedUpWords() {
    const idsToSave = unsavedLookedUpEntries.map((entry) => entry.id);

    idsToSave.forEach((entryId) => {
      upsertSavedLexiconItem({ entryId, lessonId });
    });

    setSavedEntryIds((previous) => new Set([...previous, ...idsToSave]));
  }

  // Saving a manual selection only ever upserts a SavedLexiconItem — same
  // rule as looked-up words. It never creates a UserVocabPack and never
  // touches the Manual Selections source pool itself.
  function handleToggleSaveManualSelection(selection: ManualLexiconSelection) {
    if (savedEntryIds.has(selection.id)) {
      removeSavedLexiconItem({ entryId: selection.id, lessonId: selection.lessonId });

      setSavedEntryIds((previous) => {
        const next = new Set(previous);

        next.delete(selection.id);

        return next;
      });

      return;
    }

    upsertSavedLexiconItem({ entryId: selection.id, lessonId });

    setSavedEntryIds((previous) => new Set(previous).add(selection.id));
  }

  function handleSaveAllUnsavedManualSelections() {
    const idsToSave = unsavedManualSelections.map((selection) => selection.id);

    idsToSave.forEach((entryId) => {
      upsertSavedLexiconItem({ entryId, lessonId });
    });

    setSavedEntryIds((previous) => new Set([...previous, ...idsToSave]));
  }

  // Deletes the Manual Selection source. If it was already saved to My
  // Lexicon, this cascades to drop that SavedLexiconItem too — a synthetic
  // id with no backing selection can no longer be resolved or rendered
  // anywhere. This is the only direction the cascade runs: removing the
  // saved state (My Lexicon "Remove") never deletes the source.
  function handleDeleteManualSelection(selection: ManualLexiconSelection) {
    removeManualLexiconSelection(selection.id);

    if (savedEntryIds.has(selection.id)) {
      removeSavedLexiconItem({ entryId: selection.id, lessonId: selection.lessonId });

      setSavedEntryIds((previous) => {
        const next = new Set(previous);

        next.delete(selection.id);

        return next;
      });
    }

    setManualSelections((previous) =>
      previous.filter((item) => item.id !== selection.id),
    );
  }

  // The note lives only on ManualLexiconSelection — never duplicated onto
  // SavedLexiconItem — so updating it here is automatically reflected in
  // My Lexicon too, since both read from this same manualSelections list.
  function handleUpdateManualSelectionNote(
    selection: ManualLexiconSelection,
    note: string,
  ) {
    updateManualLexiconSelectionNote(selection.id, note);

    setManualSelections((previous) =>
      previous.map((item) =>
        item.id === selection.id ? { ...item, note } : item,
      ),
    );
  }

  if (!isOpen) return null;

  return (
    <>
    <div className={styles.modalOverlay} onClick={onClose}>
      <div
        className={`${styles.modalCard} ${styles.lexiconModalCardWide}`}
        role="dialog"
        aria-modal="true"
        aria-label="Lexicon Overview"
        onClick={(event) => event.stopPropagation()}
      >
        <div className={styles.modalHeader}>
          <div>
            <p className={styles.detailKicker}>Lexicon · {lessonTitle}</p>
            <h3 className={styles.modalTitle}>
              {totalCount} word{totalCount === 1 ? "" : "s"} & phrases from
              this reading
            </h3>
            <p className={styles.detailMeta}>
              {highlightedCount} highlighted in passage · {lexiconOnlyCount}{" "}
              lexicon-only · {myLexiconCount} saved
            </p>
          </div>

          <button
            type="button"
            className={styles.detailCloseButton}
            onClick={onClose}
          >
            Close
          </button>
        </div>

        <div className={styles.lexiconTabRow}>
          <button
            type="button"
            className={`${styles.lexiconTabButton} ${
              activeTab === "teacher" ? styles.lexiconTabButtonActive : ""
            }`}
            onClick={() => setActiveTab("teacher")}
          >
            Teacher Lexicon ({entries.length})
          </button>
          <button
            type="button"
            className={`${styles.lexiconTabButton} ${
              activeTab === "lookedUp" ? styles.lexiconTabButtonActive : ""
            }`}
            onClick={() => setActiveTab("lookedUp")}
          >
            Looked-up Words ({sessionEntryIds.size})
          </button>
          <button
            type="button"
            className={`${styles.lexiconTabButton} ${
              activeTab === "manual" ? styles.lexiconTabButtonActive : ""
            }`}
            onClick={() => setActiveTab("manual")}
          >
            Manual Selections ({manualSelections.length})
          </button>

          <span className={styles.lexiconTabDivider} aria-hidden="true" />

          <button
            type="button"
            className={`${styles.lexiconTabButton} ${styles.lexiconTabButtonDestination} ${
              activeTab === "my" ? styles.lexiconTabButtonActive : ""
            }`}
            onClick={() => setActiveTab("my")}
          >
            My Lexicon ({myLexiconCount})
          </button>
        </div>

        {activeTab === "teacher" ? (
          <>
            {/* RD-19: Study Mode's Essential Pack — a curated PREVIEW of
                this tab's own `entries` (same "essential" tier scoring
                Review's Essential Pack card uses), sitting above the full
                Teacher Lexicon browse area below so the two bulk actions
                read as "curated subset" vs. "everything", not as
                duplicate buttons for the same operation. */}
            <section className={styles.essentialPackCard}>
              <div>
                <h4 className={styles.myLexiconSourceCardTitle}>
                  Essential Pack
                </h4>
                <p className={styles.myLexiconSourceCardDescription}>
                  A curated, high-value set of vocabulary from this
                  lesson — answer-critical language and high-transfer
                  phrases worth learning first.
                </p>
              </div>

              <div className={styles.essentialPackStats}>
                <div className={styles.essentialPackStat}>
                  <strong className={styles.essentialPackStatValue}>
                    {essentialPackPreview.stats.totalItems}
                  </strong>
                  <p className={styles.essentialPackStatLabel}>items</p>
                </div>

                <div className={styles.essentialPackStat}>
                  <strong className={styles.essentialPackStatValue}>
                    {essentialPackPreview.stats.answerCriticalCount}
                  </strong>
                  <p className={styles.essentialPackStatLabel}>
                    answer-critical
                  </p>
                </div>

                <div className={styles.essentialPackStat}>
                  <strong className={styles.essentialPackStatValue}>
                    {essentialPackPreview.stats.transferCount}
                  </strong>
                  <p className={styles.essentialPackStatLabel}>transfer</p>
                </div>
              </div>

              <button
                type="button"
                className={styles.lexiconSourceBarCta}
                onClick={handleSaveEssentialPack}
                disabled={
                  essentialPackPreview.entryIds.length === 0 ||
                  hasSavedEssentialPack
                }
              >
                {hasSavedEssentialPack
                  ? "Pack Saved ✓"
                  : "Save Essential Pack"}
              </button>
            </section>

            <LexiconSourceBar
              contextLabel={`Teacher Lexicon · ${entries.length} prepared ${
                entries.length === 1 ? "entry" : "entries"
              } · ${highlightedCount} highlighted`}
              action={
                unsavedTeacherPackEntryIds.length > 0 ? (
                  <button
                    type="button"
                    className={styles.lexiconSourceBarCta}
                    onClick={handleAddTeacherPack}
                  >
                    Add Teacher Pack
                  </button>
                ) : null
              }
            />
          </>
        ) : null}

        {activeTab === "lookedUp" ? (
          <LexiconSourceBar
            contextLabel={`Looked-up Words · ${sessionEntryIds.size} opened while reading`}
            action={
              unsavedLookedUpEntries.length > 0 ? (
                <button
                  type="button"
                  className={styles.lexiconSourceBarCta}
                  onClick={handleSaveUnsavedLookedUpWords}
                >
                  Save {unsavedLookedUpEntries.length} word
                  {unsavedLookedUpEntries.length === 1 ? "" : "s"}
                </button>
              ) : null
            }
          />
        ) : null}

        {activeTab === "manual" ? (
          <LexiconSourceBar
            contextLabel={`Manual Selections · ${manualSelections.length} selected while reading`}
            action={
              unsavedManualSelections.length > 0 ? (
                <button
                  type="button"
                  className={styles.lexiconSourceBarCta}
                  onClick={handleSaveAllUnsavedManualSelections}
                >
                  Save {unsavedManualSelections.length} selection
                  {unsavedManualSelections.length === 1 ? "" : "s"}
                </button>
              ) : null
            }
          />
        ) : null}

        {activeTab === "my" ? (
          <LexiconSourceBar
            contextLabel={`My Lexicon · ${myLexiconCount} saved for this reading`}
            action={
              <div className={styles.vocabQuizEntryActions}>
                <button
                  type="button"
                  className={styles.vocabBattleCta}
                  disabled={!lessonQuizGate.canStart}
                  onClick={() => setIsQuizOpen(true)}
                >
                  ⚔ Battle Vocabulary
                </button>
                <p className={styles.vocabQuizEntryReason}>
                  {lessonQuizGate.canStart
                    ? `${lessonQuizPool.length} saved word${
                        lessonQuizPool.length === 1 ? "" : "s"
                      } ready`
                    : getLessonQuizDisabledReason(lessonQuizGate.reasonCode)}
                </p>
              </div>
            }
          />
        ) : null}

        <div className={styles.lexiconFilterRow}>
          <input
            type="text"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder={
              activeTab === "manual"
                ? "Search selected text, context, note..."
                : "Search word, meaning, collocation..."
            }
            className={styles.lexiconSearchInput}
          />

          <select
            value={paragraphFilter}
            onChange={(event) => setParagraphFilter(event.target.value)}
            className={styles.lexiconFilterSelect}
            aria-label="Filter by paragraph"
          >
            <option value="all">All paragraphs</option>
            {paragraphOptions.map((paragraph) => (
              <option key={paragraph.id} value={paragraph.id}>
                {paragraph.label}
              </option>
            ))}
          </select>

          {activeTab === "teacher" ? (
            <>
              <select
                value={levelFilter}
                onChange={(event) => setLevelFilter(event.target.value)}
                className={styles.lexiconFilterSelect}
                aria-label="Filter by CEFR level"
              >
                <option value="all">All levels</option>
                {CEFR_LEVEL_OPTIONS.map((level) => (
                  <option key={level} value={level}>
                    {level}
                  </option>
                ))}
              </select>

              <select
                value={typeFilter}
                onChange={(event) => setTypeFilter(event.target.value)}
                className={styles.lexiconFilterSelect}
                aria-label="Filter by type"
              >
                <option value="all">All types</option>
                {typeOptions.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>

              <select
                value={sortMode}
                onChange={(event) =>
                  setSortMode(event.target.value as SortMode)
                }
                className={styles.lexiconFilterSelect}
                aria-label="Sort order"
              >
                <option value="passage">Passage order</option>
                <option value="az">A-Z</option>
              </select>
            </>
          ) : null}

          {activeTab === "lookedUp" || activeTab === "manual" ? (
            <select
              value={savedStatusFilter}
              onChange={(event) =>
                setSavedStatusFilter(event.target.value as SavedStatusFilter)
              }
              className={styles.lexiconFilterSelect}
              aria-label="Filter by saved status"
            >
              <option value="all">All</option>
              <option value="unsaved">Unsaved</option>
              <option value="saved">Saved</option>
            </select>
          ) : null}

          {activeTab === "my" ? (
            <select
              value={myLexiconSourceFilter}
              onChange={(event) =>
                setMyLexiconSourceFilter(
                  event.target.value as MyLexiconSourceFilter,
                )
              }
              className={styles.lexiconFilterSelect}
              aria-label="Filter by source"
            >
              <option value="all">All sources</option>
              <option value="teacher">Teacher Lexicon</option>
              <option value="lookedUp">Looked-up Words</option>
              <option value="manual">Manual Selections</option>
            </select>
          ) : null}
        </div>

        <div className={styles.lexiconModalScrollArea}>
          {activeTab === "manual" ? (
            visibleManualSelections.length === 0 ? (
              <p className={styles.lexiconEmptyState}>
                {manualSelections.length === 0
                  ? "No manual selections yet. Select a word or phrase in the passage to add one."
                  : "No manual selections match these filters."}
              </p>
            ) : (
              <div className={styles.lexiconGrid}>
                {visibleManualSelections.map((selection) => (
                  <ManualSelectionCard
                    key={selection.id}
                    selection={selection}
                    isSaved={savedEntryIds.has(selection.id)}
                    paragraphLabel={getManualSelectionLocationLabel(
                      selection,
                      getParagraphLabel,
                    )}
                    showDeleteAction
                    showEditNoteAction
                    onToggleSave={handleToggleSaveManualSelection}
                    onDelete={handleDeleteManualSelection}
                    onUpdateNote={handleUpdateManualSelectionNote}
                  />
                ))}
              </div>
            )
          ) : activeTab === "my" ? (
            visibleMyLexiconAuthoredEntries.length === 0 &&
            visibleMyLexiconManualSelections.length === 0 ? (
              myLexiconCount === 0 ? (
                <div className={styles.myLexiconEmptyState}>
                  <p className={styles.lexiconEmptyState}>
                    Your My Lexicon is empty.
                    <br />
                    Review vocabulary sources and save the words you want to
                    study.
                  </p>

                  <div className={styles.myLexiconSourceCardGrid}>
                    <MyLexiconSourceCard
                      title="Teacher Lexicon"
                      count={entries.length}
                      description="Prepared vocabulary for this lesson."
                      buttonLabel="Review Teacher Lexicon"
                      onReview={() => setActiveTab("teacher")}
                    />
                    <MyLexiconSourceCard
                      title="Looked-up Words"
                      count={sessionEntryIds.size}
                      description="Words you opened while reading."
                      buttonLabel="Review Looked-up Words"
                      onReview={() => setActiveTab("lookedUp")}
                    />
                    <MyLexiconSourceCard
                      title="Manual Selections"
                      count={manualSelections.length}
                      description="Words or phrases you selected yourself."
                      buttonLabel="Review Manual Selections"
                      onReview={() => setActiveTab("manual")}
                    />
                  </div>
                </div>
              ) : (
                <p className={styles.lexiconEmptyState}>
                  No saved words match these filters.
                </p>
              )
            ) : (
              <div className={styles.lexiconGrid}>
                {visibleMyLexiconAuthoredEntries.map((entry) => {
                  const paragraphId = entry.occurrences[0]?.paragraphId;

                  return (
                    <LexiconEntryCard
                      key={entry.id}
                      entry={entry}
                      isSaved={savedEntryIds.has(entry.id)}
                      paragraphLabel={
                        paragraphId ? getParagraphLabel(paragraphId) : null
                      }
                      passageNumber={entry.occurrences[0]?.passageNumber}
                      showRemoveAction
                      showSavedStatusBadge={false}
                      onToggleSave={handleToggleSave}
                    />
                  );
                })}

                {visibleMyLexiconManualSelections.map((selection) => (
                  <ManualSelectionCard
                    key={selection.id}
                    selection={selection}
                    isSaved
                    paragraphLabel={getManualSelectionLocationLabel(
                      selection,
                      getParagraphLabel,
                    )}
                    passageNumber={
                      isPassageManualLexiconSelection(selection)
                        ? selection.passageNumber
                        : undefined
                    }
                    showDeleteAction={false}
                    showEditNoteAction={false}
                    onToggleSave={handleToggleSaveManualSelection}
                  />
                ))}
              </div>
            )
          ) : activeTab === "lookedUp" ? (
            visibleLookedUpEntries.length === 0 ? (
              <p className={styles.lexiconEmptyState}>
                {lookedUpEntries.length === 0
                  ? "Words you click while reading will appear here for quick review."
                  : "No looked-up words match these filters."}
              </p>
            ) : (
              <div className={styles.lexiconGrid}>
                {visibleLookedUpEntries.map((entry) => {
                  const paragraphId = entry.occurrences[0]?.paragraphId;

                  return (
                    <LexiconEntryCard
                      key={entry.id}
                      entry={entry}
                      isSaved={savedEntryIds.has(entry.id)}
                      paragraphLabel={
                        paragraphId ? getParagraphLabel(paragraphId) : null
                      }
                      showRemoveAction={false}
                      showSavedStatusBadge
                      onToggleSave={handleToggleSave}
                    />
                  );
                })}
              </div>
            )
          ) : visibleTeacherEntries.length === 0 ? (
            <p className={styles.lexiconEmptyState}>
              No lexicon entries match these filters.
            </p>
          ) : (
            <div className={styles.lexiconGrid}>
              {visibleTeacherEntries.map((entry) => {
                const paragraphId = entry.occurrences[0]?.paragraphId;

                return (
                  <LexiconEntryCard
                    key={entry.id}
                    entry={entry}
                    isSaved={savedEntryIds.has(entry.id)}
                    paragraphLabel={
                      paragraphId ? getParagraphLabel(paragraphId) : null
                    }
                    showRemoveAction={false}
                    showSavedStatusBadge={false}
                    onToggleSave={handleToggleSave}
                  />
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>

    <VocabQuizModal
      isOpen={isQuizOpen}
      quizTitle="Vocabulary Battle"
      scopeLabel={lessonTitle}
      poolItems={lessonQuizPool}
      onClose={() => setIsQuizOpen(false)}
    />
    </>
  );
}
