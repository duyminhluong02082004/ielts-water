"use client";

import { useEffect, useMemo, useState } from "react";
import {
  READING_DRAFTS_CHANGED_EVENT,
  clearReadingAttemptDraftFromDraft,
  listReadingAttemptDrafts,
  type ReadingAttemptDraft,
} from "../../storage/reading-exam/attemptDraftStorage";
import { buildReadingDraftCard } from "../../lib/reading/draftCardViewModel";

export function ReadingDraftPanel() {
  const [drafts, setDrafts] = useState<ReadingAttemptDraft[]>([]);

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

  return (
    <section className="mb-8 rounded-[2rem] border border-cyan-100 bg-cyan-50/70 p-5 shadow-sm">
      <div className="mb-4">
        <p className="text-xs font-black uppercase tracking-[0.22em] text-cyan-700">
          Bài đang làm dở
        </p>

        <h2 className="mt-2 text-2xl font-black tracking-tight text-slate-950">
          Continue where you left off.
        </h2>

        <p className="mt-2 max-w-3xl text-sm font-semibold leading-6 text-slate-600">
          Những bài này được lưu tạm trên trình duyệt hiện tại. Bạn có thể tiếp
          tục làm hoặc bỏ bản lưu nếu muốn bắt đầu lại.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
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
              className="rounded-3xl border border-cyan-100 bg-white p-5 shadow-sm"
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