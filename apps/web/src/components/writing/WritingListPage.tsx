"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ProductShell } from "../layout/ProductShell";
import { listWritingTasks, type WritingTaskSummary } from "../../lib/api/writingContentClient";
import {
  WRITING_DRAFTS_CHANGED_EVENT,
  hasDraftProgress,
  listWritingDrafts,
  type WritingDraft,
} from "../../storage/writing/writingDraftStorage";
import {
  WRITING_SUBMISSIONS_CHANGED_EVENT,
  countWritingSubmissionsByPrompt,
} from "../../storage/writing/writingSubmissionStorage";
import { countWords } from "../../lib/writing/wordCount";
import { getCategoryLabel, getTaskLabel, getTopicLabel } from "./writingLabels";

const DIFFICULTY_LABELS: Record<string, string> = { EASY: "Dễ", MEDIUM: "Trung bình", HARD: "Khó" };
const CATEGORY_OPTIONS = [
  "OPINION",
  "DISCUSSION",
  "PROBLEM_SOLUTION",
  "ADVANTAGE_DISADVANTAGE",
  "TWO_PART",
  "LINE_GRAPH",
  "BAR_CHART",
  "TABLE",
  "PIE_CHART",
  "PROCESS",
  "MAP",
  "MIXED",
];

function useWritingDrafts() {
  const [drafts, setDrafts] = useState<Record<string, WritingDraft>>({});

  useEffect(() => {
    const load = () => {
      const byPrompt: Record<string, WritingDraft> = {};
      for (const draft of listWritingDrafts()) {
        if (hasDraftProgress(draft)) byPrompt[draft.promptId] = draft;
      }
      setDrafts(byPrompt);
    };
    const timer = setTimeout(load, 0);
    window.addEventListener(WRITING_DRAFTS_CHANGED_EVENT, load);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(WRITING_DRAFTS_CHANGED_EVENT, load);
    };
  }, []);

  return drafts;
}

function useWritingSubmissionCounts() {
  const [counts, setCounts] = useState<Record<string, number>>({});

  useEffect(() => {
    const load = () => setCounts(countWritingSubmissionsByPrompt());
    const timer = setTimeout(load, 0);
    window.addEventListener(WRITING_SUBMISSIONS_CHANGED_EVENT, load);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(WRITING_SUBMISSIONS_CHANGED_EVENT, load);
    };
  }, []);

  return counts;
}

function PromptCard({
  prompt,
  draft,
  submissionCount = 0,
}: {
  prompt: WritingTaskSummary;
  draft?: WritingDraft;
  submissionCount?: number;
}) {
  const words = draft ? countWords(draft.text) : 0;

  return (
    <Link
      href={`/writing/${prompt.slug}`}
      className="group flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-cyan-600 hover:shadow-md"
    >
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full bg-cyan-50 px-2.5 py-1 font-semibold text-cyan-800">
          {getTaskLabel(prompt.task)}
        </span>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
          {getCategoryLabel(
            prompt.task === 1
              ? { task: 1, category: prompt.category as never }
              : { task: 2, category: prompt.category as never, variant: (prompt.variant ?? undefined) as never },
          )}
        </span>
        <span className="text-slate-500">{getTopicLabel(prompt.topic as never)}</span>
        <span className="text-slate-400">·</span>
        <span className="text-slate-500">Band {prompt.estimatedBand}</span>
        {submissionCount > 0 ? (
          <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-800">
            Đã nộp {submissionCount} lần
          </span>
        ) : null}
      </div>

      <h3 className="text-lg font-bold text-slate-900 group-hover:text-cyan-800">{prompt.title}</h3>

      <p className="line-clamp-3 text-sm leading-relaxed text-slate-600">{prompt.promptText}</p>

      <div className="mt-auto flex items-center justify-between pt-2 text-xs text-slate-500">
        <span>
          {prompt.recommendedMinutes} phút · tối thiểu {prompt.minimumWords} từ
        </span>
        {draft ? (
          <span className="font-semibold text-amber-700">Bản nháp · {words} từ</span>
        ) : (
          <span className="font-semibold text-cyan-700">Bắt đầu →</span>
        )}
      </div>
    </Link>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
  optionLabels,
  allLabel,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
  optionLabels?: Record<string, string>;
  allLabel: string;
}) {
  return (
    <label className="flex flex-col gap-1 text-xs font-bold text-slate-500">
      {label}
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800"
      >
        <option value="">{allLabel}</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {optionLabels?.[option] ?? option}
          </option>
        ))}
      </select>
    </label>
  );
}

type LoadState =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "ready"; prompts: WritingTaskSummary[] };

export function WritingListPage() {
  const [task, setTask] = useState<"" | "1" | "2">("");
  const [topic, setTopic] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [category, setCategory] = useState("");
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [allPrompts, setAllPrompts] = useState<WritingTaskSummary[] | null>(null);

  const drafts = useWritingDrafts();
  const submissionCounts = useWritingSubmissionCounts();

  useEffect(() => {
    let cancelled = false;
    void listWritingTasks().then((result) => {
      if (!cancelled && result.ok) setAllPrompts(result.items);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    void listWritingTasks({
      task: task ? (Number(task) as 1 | 2) : undefined,
      topic: topic || undefined,
      difficulty: difficulty || undefined,
      category: category || undefined,
    }).then((result) => {
      if (cancelled) return;
      setState(result.ok ? { kind: "ready", prompts: result.items } : { kind: "error" });
    });

    return () => {
      cancelled = true;
    };
  }, [task, topic, difficulty, category]);

  const topics = useMemo(() => Array.from(new Set((allPrompts ?? []).map((p) => p.topic))).sort(), [allPrompts]);

  const prompts = state.kind === "ready" ? state.prompts : [];
  const task2 = prompts.filter((p) => p.task === 2);
  const task1 = prompts.filter((p) => p.task === 1);

  return (
    <ProductShell>
      <div className="min-h-screen bg-slate-50 text-slate-950">
      <section className="mx-auto max-w-6xl px-5 py-10">
        <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm font-black uppercase tracking-[0.22em] text-cyan-700">IELTS Water Writing</p>
            <h1 className="mt-3 text-4xl font-black tracking-tight text-slate-950 md:text-5xl">
              Chọn đề Writing của bạn.
            </h1>
            <p className="mt-4 max-w-2xl text-lg leading-8 text-slate-600">
              Chọn một đề, viết trong điều kiện thi thật — đúng thời gian, đếm từ trực tiếp — và bài của
              bạn được lưu tự động. Task 2 chiếm hai phần ba điểm Writing, nhưng trong phòng thi Task 1
              luôn làm trước.
            </p>
          </div>
          <div className="flex gap-2">
            <Link
              href="/writing/progress"
              className="inline-flex rounded-2xl border border-cyan-600 px-4 py-2 text-sm font-black text-cyan-700 hover:bg-cyan-50"
            >
              Tiến độ
            </Link>
            <Link
              href="/writing/history"
              className="inline-flex rounded-2xl border border-cyan-600 px-4 py-2 text-sm font-black text-cyan-700 hover:bg-cyan-50"
            >
              Lịch sử
            </Link>
          </div>
        </div>

        <div className="mb-8 flex flex-wrap gap-3">
          <FilterSelect
            label="Task"
            value={task}
            onChange={(value) => setTask(value as "" | "1" | "2")}
            options={["1", "2"]}
            optionLabels={{ "1": "Task 1", "2": "Task 2" }}
            allLabel="Tất cả"
          />
          <FilterSelect label="Chủ đề" value={topic} onChange={setTopic} options={topics} allLabel="Tất cả chủ đề" />
          <FilterSelect
            label="Độ khó"
            value={difficulty}
            onChange={setDifficulty}
            options={["EASY", "MEDIUM", "HARD"]}
            optionLabels={DIFFICULTY_LABELS}
            allLabel="Tất cả độ khó"
          />
          <FilterSelect
            label="Dạng đề"
            value={category}
            onChange={setCategory}
            options={CATEGORY_OPTIONS}
            optionLabels={Object.fromEntries(
              CATEGORY_OPTIONS.map((c) => [
                c,
                getCategoryLabel(
                  ["LINE_GRAPH", "BAR_CHART", "TABLE", "PIE_CHART", "PROCESS", "MAP", "MIXED"].includes(c)
                    ? { task: 1, category: c as never }
                    : { task: 2, category: c as never },
                ),
              ]),
            )}
            allLabel="Tất cả dạng đề"
          />
        </div>

        {state.kind === "loading" ? <p className="text-sm text-slate-500">Đang tải…</p> : null}
        {state.kind === "error" ? (
          <p className="text-sm text-rose-700">Không thể tải danh sách đề. Hãy thử lại.</p>
        ) : null}

        {state.kind === "ready" && prompts.length === 0 ? (
          <p className="text-sm text-slate-500">Không có đề nào phù hợp với bộ lọc này.</p>
        ) : null}

        {task1.length > 0 ? (
          <section className="mb-10">
            <h2 className="mb-4 text-xl font-bold text-slate-900">
              Task 1 — Mô tả biểu đồ
              <span className="ml-2 text-sm font-normal text-slate-500">
                {task1.length} đề · 20 phút · 150 từ
              </span>
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {task1.map((prompt) => (
                <PromptCard
                  key={prompt.id}
                  prompt={prompt}
                  draft={drafts[prompt.slug]}
                  submissionCount={submissionCounts[prompt.slug]}
                />
              ))}
            </div>
          </section>
        ) : null}

        {task2.length > 0 ? (
          <section>
            <h2 className="mb-4 text-xl font-bold text-slate-900">
              Task 2 — Bài luận
              <span className="ml-2 text-sm font-normal text-slate-500">
                {task2.length} đề · 40 phút · 250 từ
              </span>
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {task2.map((prompt) => (
                <PromptCard
                  key={prompt.id}
                  prompt={prompt}
                  draft={drafts[prompt.slug]}
                  submissionCount={submissionCounts[prompt.slug]}
                />
              ))}
            </div>
          </section>
        ) : null}
      </section>
      </div>
    </ProductShell>
  );
}
