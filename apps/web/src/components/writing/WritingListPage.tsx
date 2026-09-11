"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ProductShell } from "../layout/ProductShell";
import { getPublishedWritingPrompts } from "../../data/writing/writing-prompts";
import {
  WRITING_DRAFTS_CHANGED_EVENT,
  hasDraftProgress,
  listWritingDrafts,
  type WritingDraft,
} from "../../storage/writing/writingDraftStorage";
import { countWords } from "../../lib/writing/wordCount";
import type { WritingPrompt } from "../../types/writing.types";
import { getCategoryLabel, getTaskLabel, getTopicLabel } from "./writingLabels";

function useWritingDrafts() {
  const [drafts, setDrafts] = useState<Record<string, WritingDraft>>({});

  useEffect(() => {
    // Same deferred read VocabularyPage uses: localStorage is read after
    // mount so server and first client render agree, and the write is not
    // synchronous inside the effect.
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

function PromptCard({
  prompt,
  draft,
}: {
  prompt: WritingPrompt;
  draft?: WritingDraft;
}) {
  const words = draft ? countWords(draft.text) : 0;

  return (
    <Link
      href={`/writing/${prompt.id}`}
      className="group flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-cyan-600 hover:shadow-md"
    >
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full bg-cyan-50 px-2.5 py-1 font-semibold text-cyan-800">
          {getTaskLabel(prompt.task)}
        </span>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
          {getCategoryLabel(prompt)}
        </span>
        <span className="text-slate-500">{getTopicLabel(prompt.topic)}</span>
        <span className="text-slate-400">·</span>
        <span className="text-slate-500">{prompt.difficulty}</span>
      </div>

      <h3 className="text-lg font-bold text-slate-900 group-hover:text-cyan-800">
        {prompt.title}
      </h3>

      <p className="line-clamp-3 text-sm leading-relaxed text-slate-600">
        {prompt.prompt.text}
      </p>

      <div className="mt-auto flex items-center justify-between pt-2 text-xs text-slate-500">
        <span>
          {prompt.prompt.recommendedMinutes} phút · tối thiểu {prompt.prompt.minWords} từ
        </span>
        {draft ? (
          <span className="font-semibold text-amber-700">
            Bản nháp · {words} từ
          </span>
        ) : (
          <span className="font-semibold text-cyan-700">Bắt đầu →</span>
        )}
      </div>
    </Link>
  );
}

export function WritingListPage() {
  const prompts = getPublishedWritingPrompts();
  const drafts = useWritingDrafts();
  const task2 = prompts.filter((p) => p.task === 2);
  const task1 = prompts.filter((p) => p.task === 1);

  return (
    <ProductShell>
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <header className="mb-8">
          <p className="text-xs font-semibold uppercase tracking-wide text-cyan-700">
            IELTS Writing
          </p>
          <h1 className="mt-1 text-3xl font-bold text-slate-900">
            Luyện viết
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
            Chọn một đề, viết trong điều kiện thi thật — đúng thời gian, đếm từ
            trực tiếp — và bài của bạn được lưu tự động ngay trên trình duyệt
            này. Task 2 chiếm hai phần ba điểm Writing, nên hãy bắt đầu từ đó.
          </p>
        </header>

        <section className="mb-10">
          <h2 className="mb-4 text-xl font-bold text-slate-900">
            Task 2 — Bài luận
            <span className="ml-2 text-sm font-normal text-slate-500">
              {task2.length} đề · 40 phút · 250 từ
            </span>
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {task2.map((prompt) => (
              <PromptCard key={prompt.id} prompt={prompt} draft={drafts[prompt.id]} />
            ))}
          </div>
        </section>

        <section>
          <h2 className="mb-4 text-xl font-bold text-slate-900">
            Task 1 — Mô tả biểu đồ
            <span className="ml-2 text-sm font-normal text-slate-500">
              {task1.length} đề · 20 phút · 150 từ
            </span>
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {task1.map((prompt) => (
              <PromptCard key={prompt.id} prompt={prompt} draft={drafts[prompt.id]} />
            ))}
          </div>
        </section>
      </div>
    </ProductShell>
  );
}
