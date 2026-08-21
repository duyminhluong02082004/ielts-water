"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  READING_DRAFTS_CHANGED_EVENT,
  clearReadingAttemptDraftFromDraft,
  listReadingAttemptDrafts,
  type ReadingAttemptDraft,
} from "../../storage/reading-exam/attemptDraftStorage";
import { buildReadingDraftCard } from "../../lib/reading/draftCardViewModel";

// Matches each card's rendered width (w-[320px]) + the row's gap-4 (16px)
// below, so one click of Previous/Next advances by roughly one card.
const DRAFT_RAIL_SCROLL_STEP = 336;

export function ReadingDraftPanel() {
  const [drafts, setDrafts] = useState<ReadingAttemptDraft[]>([]);
  const railRef = useRef<HTMLDivElement | null>(null);
  // Whether the rail can actually scroll further in either direction —
  // NOT the same as "how many drafts exist": 1-2 drafts that already fit
  // the container need no navigation chrome at all (both stay false).
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  useEffect(() => {
  function refreshDrafts() {
    setDrafts(listReadingAttemptDrafts());
  }

  const timeoutId = window.setTimeout(refreshDrafts, 0);

  window.addEventListener(READING_DRAFTS_CHANGED_EVENT, refreshDrafts);
  window.addEventListener("storage", refreshDrafts);
  window.addEventListener("focus", refreshDrafts);

  return () => {
    window.clearTimeout(timeoutId);
    window.removeEventListener(READING_DRAFTS_CHANGED_EVENT, refreshDrafts);
    window.removeEventListener("storage", refreshDrafts);
    window.removeEventListener("focus", refreshDrafts);
  };
}, []);

  const draftCards = useMemo(
    () => drafts.map(buildReadingDraftCard),
    [drafts],
  );

  // Recomputed on scroll/resize and whenever the card count changes (a
  // discard can turn a scrollable rail back into a fully-visible one).
  // Reads actual DOM measurements rather than guessing from count, since
  // "does it fit" depends on the container's real width.
  useEffect(() => {
    const rail = railRef.current;

    if (!rail) return;

    function updateScrollState() {
      if (!rail) return;

      setCanScrollLeft(rail.scrollLeft > 4);
      setCanScrollRight(
        rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 4,
      );
    }

    updateScrollState();

    rail.addEventListener("scroll", updateScrollState, { passive: true });
    window.addEventListener("resize", updateScrollState);

    return () => {
      rail.removeEventListener("scroll", updateScrollState);
      window.removeEventListener("resize", updateScrollState);
    };
  }, [draftCards.length]);

  function scrollRailBy(direction: 1 | -1) {
    railRef.current?.scrollBy({
      left: direction * DRAFT_RAIL_SCROLL_STEP,
      behavior: "smooth",
    });
  }

  function handleDiscardDraft(draft: ReadingAttemptDraft) {
    const confirmed = window.confirm(
      "Bỏ bản lưu tạm này? Câu trả lời, highlight và note đang làm dở của bài này sẽ bị xóa.",
    );

    if (!confirmed) return;

    clearReadingAttemptDraftFromDraft(draft);
    setDrafts(listReadingAttemptDrafts());
  }

  if (draftCards.length === 0) {
    return null;
  }

  // 1-2 drafts that already fit the container leave both false — no
  // Previous/Next chrome renders at all. Desktop-only (native swipe
  // already covers mobile discoverability).
  const showRailControls = canScrollLeft || canScrollRight;

  return (
    <section className="mb-8 rounded-[2rem] border border-cyan-100 bg-cyan-50/70 p-5 shadow-sm">
      <div className="mb-4 flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.22em] text-cyan-700">
            Bài đang làm dở
          </p>

          <h2 className="mt-2 text-2xl font-black tracking-tight text-slate-950">
            Continue where you left off.
          </h2>

          <p className="mt-2 max-w-3xl text-sm font-semibold leading-6 text-slate-600">
            Những bài này được lưu tạm trên trình duyệt hiện tại. Bạn có thể
            tiếp tục làm hoặc bỏ bản lưu nếu muốn bắt đầu lại.
          </p>
        </div>

        {showRailControls && (
          <div className="hidden shrink-0 gap-2 sm:flex">
            <button
              type="button"
              onClick={() => scrollRailBy(-1)}
              disabled={!canScrollLeft}
              aria-label="Show previous unfinished attempt"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-cyan-200 bg-white text-lg font-black text-cyan-700 hover:bg-cyan-50 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-white"
            >
              ‹
            </button>

            <button
              type="button"
              onClick={() => scrollRailBy(1)}
              disabled={!canScrollRight}
              aria-label="Show next unfinished attempt"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-cyan-200 bg-white text-lg font-black text-cyan-700 hover:bg-cyan-50 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-white"
            >
              ›
            </button>
          </div>
        )}
      </div>

      <div
        ref={railRef}
        className="flex gap-4 overflow-x-auto pb-2 snap-x snap-proximity scroll-smooth"
      >
        {draftCards.map(
          ({
            draft,
            title,
            source,
            topic,
            modeLabel,
            scopeLabel,
            continueHref,
            answeredCount,
            annotationCount,
            savedAtText,
          }) => (
            <article
              key={`${draft.lessonId}-${draft.attemptMode ?? "UNKNOWN"}-${
                draft.scopeConfig?.scopeId ?? "legacy"
              }`}
              className="w-[320px] shrink-0 snap-start rounded-3xl border border-cyan-100 bg-white p-5 shadow-sm"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-black uppercase tracking-[0.18em] text-cyan-700">
                    {source}
                  </p>

                  <h3 className="mt-2 text-xl font-black text-slate-950">
                    {title}
                  </h3>
                </div>

                <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-black text-amber-700">
                  In progress
                </span>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
                  {topic}
                </span>

                <span className="rounded-full bg-cyan-50 px-3 py-1 text-xs font-bold text-cyan-700">
                  {modeLabel}
                </span>

                <span className="rounded-full bg-violet-50 px-3 py-1 text-xs font-bold text-violet-700">
                  {scopeLabel}
                </span>

                <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                  {answeredCount} answers
                </span>

                <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">
                  {annotationCount} highlights/notes
                </span>
              </div>

              <p className="mt-4 text-sm font-bold text-slate-500">
                Lưu lần cuối:{" "}
                <span className="text-slate-800">{savedAtText}</span>
              </p>

              <div className="mt-5 flex flex-wrap gap-3">
                <a
                  href={continueHref}
                  className="rounded-2xl bg-cyan-600 px-5 py-3 text-sm font-black text-white hover:bg-cyan-700"
                >
                  Tiếp tục
                </a>

                <button
                  type="button"
                  onClick={() => handleDiscardDraft(draft)}
                  className="rounded-2xl border border-slate-300 bg-white px-5 py-3 text-sm font-black text-slate-700 hover:bg-slate-50"
                >
                  Bỏ bản lưu
                </button>
              </div>
            </article>
          ),
        )}
      </div>
    </section>
  );
}