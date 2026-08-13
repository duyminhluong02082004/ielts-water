"use client";

import type { ReadingQuestionType } from "../../types/reading.types";
import type {
  ReadingDiscoveryProgress,
  ReadingDiscoverySort,
} from "../../lib/reading/readingDiscovery";

const PROGRESS_OPTIONS: { value: ReadingDiscoveryProgress; label: string }[] = [
  { value: "all", label: "All" },
  { value: "unseen", label: "Unseen" },
  { value: "inProgress", label: "In progress" },
  { value: "completed", label: "Completed" },
];

const SORT_OPTIONS: { value: ReadingDiscoverySort; label: string }[] = [
  { value: "featured", label: "Featured" },
  { value: "recentlyPracticed", label: "Recently practised" },
  { value: "shortest", label: "Shortest first" },
  { value: "az", label: "A–Z" },
];

type ReadingFilterBarProps = {
  searchValue: string;
  onSearchChange: (value: string) => void;
  progress: ReadingDiscoveryProgress;
  onProgressChange: (value: ReadingDiscoveryProgress) => void;
  questionTypeOptions: { value: ReadingQuestionType; label: string }[];
  questionType: ReadingQuestionType | null;
  onQuestionTypeChange: (value: ReadingQuestionType | null) => void;
  topicOptions: string[];
  topic: string | null;
  onTopicChange: (value: string | null) => void;
  sort: ReadingDiscoverySort;
  onSortChange: (value: ReadingDiscoverySort) => void;
};

export function ReadingFilterBar({
  searchValue,
  onSearchChange,
  progress,
  onProgressChange,
  questionTypeOptions,
  questionType,
  onQuestionTypeChange,
  topicOptions,
  topic,
  onTopicChange,
  sort,
  onSortChange,
}: ReadingFilterBarProps) {
  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <input
        className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold outline-none transition focus:border-cyan-500 focus:bg-white"
        placeholder="Search reading lessons..."
        value={searchValue}
        onChange={(event) => onSearchChange(event.target.value)}
        aria-label="Search reading lessons"
      />

      <div
        className="mt-4 flex flex-wrap gap-2"
        role="group"
        aria-label="Filter by your progress"
      >
        {PROGRESS_OPTIONS.map((option) => {
          const isActive = option.value === progress;

          return (
            <button
              key={option.value}
              type="button"
              onClick={() => onProgressChange(option.value)}
              aria-pressed={isActive}
              className={`rounded-full px-4 py-2 text-xs font-black transition ${
                isActive
                  ? "bg-cyan-600 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-3">
        <select
          className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold outline-none"
          value={questionType ?? ""}
          onChange={(event) =>
            onQuestionTypeChange(
              event.target.value ? (event.target.value as ReadingQuestionType) : null,
            )
          }
          aria-label="Filter by question type"
        >
          <option value="">All question types</option>
          {questionTypeOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>

        <select
          className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold outline-none"
          value={topic ?? ""}
          onChange={(event) => onTopicChange(event.target.value || null)}
          aria-label="Filter by topic"
        >
          <option value="">All topics</option>
          {topicOptions.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>

        <select
          className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold outline-none"
          value={sort}
          onChange={(event) => onSortChange(event.target.value as ReadingDiscoverySort)}
          aria-label="Sort reading lessons"
        >
          {SORT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
    </section>
  );
}
