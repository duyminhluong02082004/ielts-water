"use client";

import { useState } from "react";
import type { ReadingListingAvailability } from "./readingListingMetadata";
import type { ReadingListingLearnerState } from "../../lib/reading/learnerLessonState";

type ReadingTestCardProps = {
  id: string;
  title: string;
  source: string;
  difficulty?: string;
  topic: string;
  questionTypePreview: string[];
  // Full, uncapped type-label list — same data questionTypePreview is
  // already sliced from (see readingListingMetadata.ts's toPreview()).
  // Only read when the learner expands "+N more"; no new metadata.
  questionTypeLabels: string[];
  typeCount: number;
  moreTypeCount: number;
  passages: number;
  questions: number;
  estimatedTime: number;
  availability: ReadingListingAvailability;
  description: string;
  // Undefined while learner state hasn't resolved yet (client-only read)
  // or for Coming Soon cards, which never have one.
  learnerState?: ReadingListingLearnerState;
  // PLAN-02: set while the list is filtered by a question type, so the lesson opens with that type already chosen.
  practiceType?: string | null;
};

const LEARNER_STATE_BADGE: Record<
  ReadingListingLearnerState,
  { label: string; className: string }
> = {
  unseen: { label: "Chưa xem", className: "bg-slate-100 text-slate-500" },
  inProgress: { label: "Đang làm", className: "bg-amber-100 text-amber-700" },
  completed: { label: "Đã hoàn thành", className: "bg-emerald-100 text-emerald-700" },
};

export function ReadingTestCard({
  id,
  title,
  source,
  difficulty,
  topic,
  questionTypePreview,
  questionTypeLabels,
  typeCount,
  moreTypeCount,
  passages,
  questions,
  estimatedTime,
  availability,
  description,
  learnerState,
  practiceType,
}: ReadingTestCardProps) {
  const isAvailable = availability === "available";
  const [isQuestionTypesExpanded, setIsQuestionTypesExpanded] = useState(false);
  const visibleQuestionTypes = isQuestionTypesExpanded
    ? questionTypeLabels
    : questionTypePreview;

  const badge = !isAvailable
    ? { label: "Sắp ra mắt", className: "bg-slate-100 text-slate-500" }
    : learnerState
      ? LEARNER_STATE_BADGE[learnerState]
      : LEARNER_STATE_BADGE.unseen;

  return (
    <article className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-xl">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.2em] text-cyan-700">
            {source}
          </p>
          <h2 className="mt-2 text-2xl font-black text-slate-950">{title}</h2>
        </div>

        <span
          className={`rounded-full px-3 py-1 text-xs font-black ${badge.className}`}
        >
          {badge.label}
        </span>
      </div>

      <p className="mt-4 text-sm leading-6 text-slate-600">{description}</p>

      <div className="mt-5 flex flex-wrap gap-2">
        {difficulty && (
          <span className="rounded-full bg-cyan-50 px-3 py-1 text-xs font-bold text-cyan-700">
            {difficulty}
          </span>
        )}
        <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">
          {topic}
        </span>
        <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700">
          {estimatedTime} phút
        </span>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-3">
        <div className="rounded-2xl bg-slate-50 p-3 text-center">
          <p className="text-xl font-black text-slate-950">{passages}</p>
          <p className="text-xs font-bold text-slate-500">Bài đọc</p>
        </div>

        <div className="rounded-2xl bg-slate-50 p-3 text-center">
          <p className="text-xl font-black text-slate-950">{questions}</p>
          <p className="text-xs font-bold text-slate-500">Câu hỏi</p>
        </div>

        <div className="rounded-2xl bg-slate-50 p-3 text-center">
          <p className="text-xl font-black text-slate-950">{typeCount}</p>
          <p className="text-xs font-bold text-slate-500">Loại</p>
        </div>
      </div>

      <div className="mt-5">
        <p className="text-xs font-black uppercase tracking-[0.16em] text-slate-400">
          Loại câu hỏi
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {visibleQuestionTypes.map((type) => (
            <span
              key={type}
              className="rounded-full border border-slate-200 px-3 py-1 text-xs font-bold text-slate-600"
            >
              {type}
            </span>
          ))}
          {moreTypeCount > 0 && (
            <button
              type="button"
              onClick={() => setIsQuestionTypesExpanded((current) => !current)}
              aria-expanded={isQuestionTypesExpanded}
              className="rounded-full border border-dashed border-slate-300 px-3 py-1 text-xs font-bold text-slate-500 hover:border-cyan-300 hover:text-cyan-700"
            >
              {isQuestionTypesExpanded ? "Thu gọn" : `+${moreTypeCount} nữa`}
            </button>
          )}
        </div>
      </div>

      <div className="mt-6">
  <a
    href={isAvailable ? `/reading/${id}/start${practiceType ? `?scope=type:${encodeURIComponent(practiceType)}` : ""}` : "#"}
    className={`inline-flex rounded-2xl px-5 py-3 text-sm font-black ${
      isAvailable
        ? "bg-cyan-600 text-white hover:bg-cyan-700"
        : "cursor-not-allowed bg-slate-100 text-slate-400"
    }`}
  >
    Bắt đầu bài học →
  </a>

  {isAvailable && (
    <p className="mt-3 text-xs font-bold leading-5 text-slate-500">
      Chọn Học, Luyện tập, hoặc Thi có tính giờ ở màn hình tiếp theo.
    </p>
  )}
</div>
    </article>
  );
}
