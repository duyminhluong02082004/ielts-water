"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ProductShell } from "../layout/ProductShell";
import {
  listSpeakingMockTests,
  listSpeakingTopics,
  type SpeakingMockTestSummary,
  type SpeakingTopicSummary,
} from "../../lib/api/speakingClient";
import {
  DIFFICULTY_LABELS,
  PART_DESCRIPTIONS,
  PART_LABELS,
  PART_TITLES,
  getCategoryLabel,
  practiceHref,
} from "./speakingLabels";
import { SpeakingNavLinks, SpeakingPageFrame, SpeakingPageHeader } from "./SpeakingPageHeader";

type LoadState =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "ready"; topics: SpeakingTopicSummary[]; mockTests: SpeakingMockTestSummary[] };

const PARTS = [1, 2, 3] as const;

export function SpeakingListPage() {
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [part, setPart] = useState("");
  const [category, setCategory] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [band, setBand] = useState("");

  useEffect(() => {
    let cancelled = false;
    void Promise.all([listSpeakingTopics(), listSpeakingMockTests()]).then(([topics, mockTests]) => {
      if (cancelled) return;
      if (!topics.ok || !mockTests.ok) {
        setState({ kind: "error" });
        return;
      }
      setState({ kind: "ready", topics: topics.data, mockTests: mockTests.data });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const allTopics = useMemo(() => (state.kind === "ready" ? state.topics : []), [state]);
  // Options come from the whole bank, so a filter that narrows to nothing
  // never also empties the dropdown that would undo it.
  const categories = useMemo(() => Array.from(new Set(allTopics.map((topic) => topic.category))).sort(), [allTopics]);
  const bands = useMemo(() => Array.from(new Set(allTopics.map((topic) => topic.estimatedBand))).sort(), [allTopics]);

  const filtered = allTopics.filter(
    (topic) =>
      (!part || topic.part === Number(part)) &&
      (!category || topic.category === category) &&
      (!difficulty || topic.difficulty === difficulty) &&
      (!band || topic.estimatedBand === band),
  );
  const filtersActive = Boolean(part || category || difficulty || band);

  return (
    <ProductShell>
      <SpeakingPageFrame>
        <SpeakingPageHeader
          title="Luyện nói IELTS Speaking."
          description="Ghi âm câu trả lời, nghe lại chính mình, so với câu trả lời mẫu và tự đánh giá. Chọn từng Part để luyện, hoặc làm một bài thi đầy đủ."
          actions={<SpeakingNavLinks />}
        />

        <div className="mb-10 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {PARTS.map((value) => (
            <a
              key={value}
              href={`#part-${value}`}
              className="flex flex-col rounded-3xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-xl"
            >
              <span className="text-xs font-black uppercase tracking-[0.2em] text-cyan-700">{PART_LABELS[value]}</span>
              <span className="mt-2 text-lg font-black text-slate-950">{PART_TITLES[value]}</span>
              <span className="mt-2 text-sm leading-6 text-slate-600">{PART_DESCRIPTIONS[value]}</span>
              <span className="mt-auto pt-4 text-sm font-black text-cyan-700">Luyện {PART_LABELS[value]} →</span>
            </a>
          ))}
          <Link
            href="/speaking/mock-test"
            className="flex flex-col rounded-3xl border border-cyan-600 bg-cyan-50 p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-xl"
          >
            <span className="text-xs font-black uppercase tracking-[0.2em] text-cyan-800">Full Speaking Test</span>
            <span className="mt-2 text-lg font-black text-slate-950">Thi thử đầy đủ</span>
            <span className="mt-2 text-sm leading-6 text-slate-700">
              Part 1 → Part 2 → Part 3 liền mạch như phòng thi, khoảng 11–14 phút.
            </span>
            <span className="mt-auto pt-4 text-sm font-black text-cyan-800">
              {state.kind === "ready" ? `${state.mockTests.length} đề thi thử →` : "Xem đề thi thử →"}
            </span>
          </Link>
        </div>

        <Link
          href="/speaking/examiner"
          className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-cyan-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-cyan-400 hover:shadow-lg"
        >
          <span>
            <span className="block text-xs font-black uppercase tracking-[0.2em] text-cyan-700">Mới · Giám khảo AI</span>
            <span className="mt-1 block text-lg font-black text-slate-950">Thi Speaking bằng giọng nói với giám khảo AI</span>
            <span className="mt-1 block text-sm leading-6 text-slate-600">
              Giám khảo hỏi, bạn trả lời — và được hỏi thêm dựa trên chính câu bạn vừa nói, như thi thật.
            </span>
          </span>
          <span className="rounded-2xl bg-cyan-600 px-4 py-2.5 text-sm font-black text-white">Vào phòng thi →</span>
        </Link>

        <div className="mb-8 flex flex-wrap items-end gap-3">
          <FilterSelect
            label="Part"
            value={part}
            onChange={setPart}
            options={["1", "2", "3"]}
            optionLabels={{ "1": "Part 1", "2": "Part 2", "3": "Part 3" }}
            allLabel="Tất cả Part"
          />
          <FilterSelect
            label="Chủ đề"
            value={category}
            onChange={setCategory}
            options={categories}
            optionLabels={Object.fromEntries(categories.map((value) => [value, getCategoryLabel(value)]))}
            allLabel="Tất cả chủ đề"
          />
          <FilterSelect
            label="Độ khó"
            value={difficulty}
            onChange={setDifficulty}
            options={["EASY", "MEDIUM", "HARD"]}
            optionLabels={DIFFICULTY_LABELS}
            allLabel="Tất cả độ khó"
          />
          <FilterSelect label="Band" value={band} onChange={setBand} options={bands} allLabel="Tất cả band" />
          {filtersActive ? (
            <button
              type="button"
              onClick={() => {
                setPart("");
                setCategory("");
                setDifficulty("");
                setBand("");
              }}
              className="pb-2 text-xs font-black text-cyan-700 hover:underline"
            >
              Đặt lại bộ lọc
            </button>
          ) : null}
        </div>

        {state.kind === "loading" ? <p className="text-sm text-slate-500">Đang tải…</p> : null}
        {state.kind === "error" ? (
          <p className="text-sm text-rose-700">Không thể tải ngân hàng câu hỏi. Hãy thử lại.</p>
        ) : null}
        {state.kind === "ready" && filtered.length === 0 ? (
          <p className="text-sm text-slate-500">Không có chủ đề nào phù hợp với bộ lọc này.</p>
        ) : null}

        {PARTS.map((value) => {
          const topics = filtered.filter((topic) => topic.part === value);
          if (topics.length === 0) return null;
          return (
            <section key={value} id={`part-${value}`} className="mb-12 scroll-mt-24">
              <h2 className="mb-1 text-2xl font-black tracking-tight text-slate-950">
                {PART_LABELS[value]} — {PART_TITLES[value]}
              </h2>
              <p className="mb-5 text-sm text-slate-500">{topics.length} chủ đề</p>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {topics.map((topic) => (
                  <SpeakingTopicCard key={topic.id} topic={topic} />
                ))}
              </div>
            </section>
          );
        })}
      </SpeakingPageFrame>
    </ProductShell>
  );
}

export function SpeakingTopicCard({ topic }: { topic: SpeakingTopicSummary }) {
  return (
    <Link
      href={practiceHref(topic.part, topic.slug)}
      className="group flex flex-col rounded-3xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-xl"
    >
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full bg-cyan-50 px-3 py-1 font-bold text-cyan-700">{PART_LABELS[topic.part]}</span>
        <span className="rounded-full bg-slate-100 px-3 py-1 font-bold text-slate-600">{getCategoryLabel(topic.category)}</span>
        <span className="rounded-full bg-amber-50 px-3 py-1 font-bold text-amber-700">
          {DIFFICULTY_LABELS[topic.difficulty] ?? topic.difficulty}
        </span>
        <span className="text-slate-500">Band {topic.estimatedBand}</span>
      </div>
      <h3 className="mt-3 text-lg font-black text-slate-950 group-hover:text-cyan-800">{topic.title}</h3>
      <p className="mt-2 line-clamp-2 text-sm leading-6 text-slate-600">{topic.preview}</p>
      <div className="mt-auto flex items-center justify-between pt-4 text-xs text-slate-500">
        <span>{topic.part === 2 ? "1 phút chuẩn bị · nói 1–2 phút" : `${topic.questionCount} câu hỏi`}</span>
        <span className="font-black text-cyan-700">Luyện →</span>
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
