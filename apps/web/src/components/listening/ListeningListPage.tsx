"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ProductShell } from "../layout/ProductShell";
import { listListeningTests } from "../../lib/api/listeningContentClient";
import type { ListeningTestSummary } from "../../types/listening.types";

const QUESTION_TYPE_LABELS: Record<string, string> = {
  MULTIPLE_CHOICE: "Multiple Choice",
  FORM_COMPLETION: "Form Completion",
  NOTE_COMPLETION: "Note Completion",
  TABLE_COMPLETION: "Table Completion",
  SENTENCE_COMPLETION: "Sentence Completion",
  SUMMARY_COMPLETION: "Summary Completion",
  MATCHING: "Matching",
  MAP_LABELLING: "Map Labelling",
};

type LoadState =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "ready"; allTests: ListeningTestSummary[]; filteredTests: ListeningTestSummary[] };

export function ListeningListPage() {
  const [topic, setTopic] = useState("");
  const [difficulty, setDifficulty] = useState("");
  // PLAN-02: "/listening?type=FORM_COMPLETION" opens the list already filtered to that question type.
  const typeFromLink = useSearchParams().get("type") ?? "";
  const [questionType, setQuestionType] = useState(Object.hasOwn(QUESTION_TYPE_LABELS, typeFromLink) ? typeFromLink : "");
  const [state, setState] = useState<LoadState>({ kind: "loading" });

  // Fetched once, unfiltered — the source for the topic/difficulty dropdown
  // options, so a filter narrowing results to zero never also empties the
  // dropdown that would undo it.
  const [allTests, setAllTests] = useState<ListeningTestSummary[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    void listListeningTests().then((result) => {
      if (cancelled) return;
      if (result.ok) setAllTests(result.items);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    void listListeningTests({
      topic: topic || undefined,
      difficulty: difficulty || undefined,
      questionType: questionType || undefined,
    }).then((result) => {
      if (cancelled) return;

      if (!result.ok) {
        setState({ kind: "error" });
        return;
      }

      setState({ kind: "ready", allTests: allTests ?? result.items, filteredTests: result.items });
    });

    return () => {
      cancelled = true;
    };
  }, [topic, difficulty, questionType, allTests]);

  const topics = useMemo(
    () => Array.from(new Set((allTests ?? []).map((test) => test.topic))).sort(),
    [allTests],
  );
  const difficulties = useMemo(
    () => Array.from(new Set((allTests ?? []).map((test) => test.difficulty))).sort(),
    [allTests],
  );

  return (
    <ProductShell>
      <div className="min-h-screen bg-slate-50 text-slate-950">
        <section className="mx-auto max-w-6xl px-5 py-10">
          <p className="text-sm font-black uppercase tracking-[0.22em] text-cyan-700">IELTS Water Listening</p>

          <h1 className="mt-3 text-4xl font-black tracking-tight text-slate-950 md:text-5xl">
            Chọn bài Listening của bạn.
          </h1>

          <div className="mt-6 flex flex-wrap gap-3">
            <FilterSelect
              label="Chủ đề"
              value={topic}
              onChange={setTopic}
              options={topics}
              allLabel="Tất cả chủ đề"
            />
            <FilterSelect
              label="Độ khó"
              value={difficulty}
              onChange={setDifficulty}
              options={difficulties}
              allLabel="Tất cả độ khó"
            />
            <FilterSelect
              label="Dạng câu hỏi"
              value={questionType}
              onChange={setQuestionType}
              options={Object.keys(QUESTION_TYPE_LABELS)}
              optionLabels={QUESTION_TYPE_LABELS}
              allLabel="Tất cả dạng câu hỏi"
            />
          </div>

          {state.kind === "loading" ? <p className="mt-8 text-sm text-slate-500">Đang tải…</p> : null}
          {state.kind === "error" ? (
            <p className="mt-8 text-sm text-rose-700">Không thể tải danh sách bài nghe. Hãy thử lại.</p>
          ) : null}
          {state.kind === "ready" && state.filteredTests.length === 0 ? (
            <p className="mt-8 text-sm text-slate-500">Không có bài nghe nào phù hợp với bộ lọc này.</p>
          ) : null}

          {state.kind === "ready" ? (
            <div className="mt-8 grid gap-5">
              {state.filteredTests.map((test) => (
                <article
                  key={test.id}
                  className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-xl"
                >
                  <p className="text-xs font-black uppercase tracking-[0.2em] text-cyan-700">{test.topic}</p>
                  <h2 className="mt-2 text-2xl font-black text-slate-950">{test.title}</h2>
                  {test.description ? <p className="mt-2 text-sm leading-6 text-slate-600">{test.description}</p> : null}

                  <div className="mt-4 flex flex-wrap gap-2">
                    <span className="rounded-full bg-cyan-50 px-3 py-1 text-xs font-bold text-cyan-700">
                      {test.difficulty}
                    </span>
                    <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700">
                      {test.durationMinutes} phút
                    </span>
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">
                      {test.questionCount} câu hỏi · {test.sectionCount} phần
                    </span>
                  </div>

                  <div className="mt-5 flex flex-wrap gap-3">
                    <Link
                      href={`/listening/${test.slug}/exam?section=1`}
                      className="inline-flex rounded-2xl bg-cyan-600 px-5 py-3 text-sm font-black text-white hover:bg-cyan-700"
                    >
                      Luyện tập từng phần →
                    </Link>
                    <Link
                      href={`/listening/${test.slug}/mock-test`}
                      className="inline-flex rounded-2xl border border-cyan-600 px-5 py-3 text-sm font-black text-cyan-700 hover:bg-cyan-50"
                    >
                      Làm Mock Test (40 câu) →
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          ) : null}
        </section>
      </div>
    </ProductShell>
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
