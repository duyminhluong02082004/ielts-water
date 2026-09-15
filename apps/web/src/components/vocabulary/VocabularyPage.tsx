"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ProductShell } from "../layout/ProductShell";
import { VocabularyStatsHero } from "./VocabularyStatsHero";
import { TodaysReviewCard, type DueLearningStateBreakdown } from "./TodaysReviewCard";
import { LessonContextHeader } from "./LessonContextHeader";
import { LessonVocabularyCard } from "./LessonVocabularyCard";
import { RecentlySavedList } from "./RecentlySavedList";
import { VocabularyFilterBar } from "./VocabularyFilterBar";
import { VocabularyCard } from "./VocabularyCard";
import { VocabularySmartCollections } from "./VocabularySmartCollections";
import {
  calculateVocabularyStats,
  filterAndSortVocabularyItems,
  getLessonTitleMap,
  loadAllSavedVocabularyItems,
  buildGlobalVocabQuizPool,
  type UnifiedVocabularyItem,
  type VocabularyFilterQuery,
} from "../../lib/vocabulary/vocabularyData";
import {
  isVocabularyItemDue,
  summarizeVocabularyReviewQueue,
} from "../../lib/vocabulary/reviewQueue";
import type { VocabularyLearningState } from "../../lib/vocabulary/learningState";
import { groupVocabularyByLesson } from "../../lib/vocabulary/lessonVocabularyGroups";
import { canStartVocabQuiz } from "../../lib/reading-study/vocabQuizBuilder";
import { VocabQuizModal } from "../reading-study/VocabQuizModal";
import { VocabularyReviewQueueModal } from "./VocabularyReviewQueueModal";

// RD-21C: how many of the most-recently-saved items "Recently Saved" shows
// — a glance list, not another full grid.
const RECENTLY_SAVED_LIMIT = 6;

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
      learningState: "all",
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
      learningState: "all",
      sort: "newest",
      searchQuery: "",
    });
  }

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

  const isLessonContext = Boolean(lessonContextId);

  const stats = useMemo(() => calculateVocabularyStats(items), [items]);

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

  // VOC-06C: the "being due doesn't mean weak" breakdown Today's Review
  // shows — computed from the same reviewQueueItems (already carrying each
  // item's learningState from the read model, no separate derivation call
  // here), filtered to due ones only, so it only ever describes exactly
  // what the "Bắt đầu ôn tập" button is about to open.
  const dueLearningStateBreakdown: DueLearningStateBreakdown = useMemo(() => {
    const now = new Date();
    const dueItems = reviewQueueItems.filter((item) =>
      isVocabularyItemDue(item, now),
    );

    let needsAttentionCount = 0;
    let stillProgressingCount = 0;
    let masteredCount = 0;

    for (const item of dueItems) {
      if (item.learningState === "needs_attention") needsAttentionCount += 1;
      else if (item.learningState === "mastered") masteredCount += 1;
      else stillProgressingCount += 1;
    }

    return { needsAttentionCount, stillProgressingCount, masteredCount };
  }, [reviewQueueItems]);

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

  const recentlySavedItems = useMemo(() => {
    return [...items]
      .sort(
        (a, b) => new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime(),
      )
      .slice(0, RECENTLY_SAVED_LIMIT);
  }, [items]);

  const lessonOptions = useMemo(() => {
    const titleMap = getLessonTitleMap();
    const uniqueLessonIds = Array.from(new Set(items.map((i) => i.lessonId))).filter(Boolean);
    return uniqueLessonIds.map((id) => ({
      id,
      title: titleMap.get(id) || id,
    }));
  }, [items]);

  const filteredItems = useMemo(
    () => filterAndSortVocabularyItems(items, query),
    [items, query],
  );

  const quizPool = useMemo(() => buildGlobalVocabQuizPool(items), [items]);
  const quizGate = useMemo(() => canStartVocabQuiz(quizPool), [quizPool]);

  function handleQueryChange(partial: Partial<VocabularyFilterQuery>) {
    setQuery((prev) => ({ ...prev, ...partial }));
  }

  // VOC-06C: a Smart Collection card only ever changes the Browse All
  // filter and scrolls it into view — it never starts a review session
  // (that stays Today's Review's own, separate action) and never writes
  // anything anywhere (no persisted collection/folder state).
  const browseAllSectionRef = useRef<HTMLElement>(null);

  function handleSelectLearningState(state: VocabularyLearningState) {
    handleQueryChange({ learningState: state });
    browseAllSectionRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  return (
    <ProductShell>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12">
        {isLessonContext ? (
          <LessonContextHeader
            lessonTitle={activeLessonTitle}
            savedCount={activeLessonGroup?.savedCount ?? 0}
            dueCount={reviewSummary.dueCount}
            onStartLessonReview={() => setIsReviewQueueOpen(true)}
          />
        ) : (
          <VocabularyStatsHero stats={stats} reviewSummary={reviewSummary} />
        )}

        {/* Content list or Empty states */}
        {!isLoaded ? (
          <div className="py-20 text-center text-slate-400">
            <div className="inline-block animate-spin w-8 h-8 border-4 border-cyan-600 border-t-transparent rounded-full mb-3" />
            <p className="text-sm font-medium">Đang tải sổ từ vựng của bạn...</p>
          </div>
        ) : items.length === 0 ? (
          /* Empty State: No vocabulary saved at all */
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
        ) : (
          <>
            {!isLessonContext && (
              <>
                <TodaysReviewCard
                  dueCount={reviewSummary.dueCount}
                  newDueCount={reviewSummary.newDueCount}
                  learningDueCount={reviewSummary.learningDueCount}
                  dueLearningStateBreakdown={dueLearningStateBreakdown}
                  onStartReviewQueue={() => setIsReviewQueueOpen(true)}
                  onStartQuiz={() => setIsQuizOpen(true)}
                  canQuiz={quizGate.canStart}
                />

                <VocabularySmartCollections
                  items={items}
                  onSelectLearningState={handleSelectLearningState}
                />

                {lessonGroups.length > 0 && (
                  <section className="mb-8">
                    <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500 mb-3">
                      Từ các bài đọc của bạn
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {lessonGroups.map((group) => (
                        <LessonVocabularyCard key={group.lessonId} group={group} />
                      ))}
                    </div>
                  </section>
                )}

                <RecentlySavedList items={recentlySavedItems} />
              </>
            )}

            <section ref={browseAllSectionRef}>
              <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500 mb-3">
                {isLessonContext
                  ? "Từ vựng của bài học này"
                  : "Duyệt toàn bộ từ vựng"}
              </h2>

              <VocabularyFilterBar
                query={query}
                onQueryChange={handleQueryChange}
                lessonOptions={lessonOptions}
                totalResults={filteredItems.length}
              />

              {filteredItems.length === 0 ? (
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
                    onClick={() =>
                      setQuery({
                        status: "all",
                        lessonId: "all",
                        level: "all",
                        sourceKind: "all",
                        learningState: "all",
                        dueOnly: false,
                        sort: "newest",
                        searchQuery: "",
                      })
                    }
                    className="text-xs font-semibold px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition-colors"
                  >
                    Đặt lại toàn bộ bộ lọc
                  </button>
                </div>
              ) : (
                /* Cards Grid */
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
          </>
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
      </div>
    </ProductShell>
  );
}
