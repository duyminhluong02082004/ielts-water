"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ProductShell } from "../layout/ProductShell";
import { useAccount } from "../auth/AccountProvider";
import { listAttempts } from "../../lib/api/attemptsClient";
import {
  listSpeakingMockTests,
  listSpeakingTopics,
  type SpeakingMockTestSummary,
} from "../../lib/api/speakingClient";
import { DIFFICULTY_LABELS } from "./speakingLabels";
import { SpeakingNavLinks, SpeakingPageFrame, SpeakingPageHeader } from "./SpeakingPageHeader";

type LoadState =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "ready"; tests: SpeakingMockTestSummary[]; titles: Record<string, string> };

/** spk-mock-01 → spk-live-01: the same test taken with the AI examiner (AI-05). */
function liveLessonIdFor(slug: string): string {
  return slug.replace(/^spk-mock-/, "spk-live-");
}

/**
 * The full mock tests. With `examiner`, the same list opens each test in the
 * AI examiner room instead (AI-05) — same tests, spoken as a conversation.
 */
export function SpeakingMockTestListPage({ examiner = false }: { examiner?: boolean }) {
  const { state: account } = useAccount();
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [inProgress, setInProgress] = useState<Set<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    void Promise.all([listSpeakingMockTests(), listSpeakingTopics()]).then(([tests, topics]) => {
      if (cancelled) return;
      if (!tests.ok || !topics.ok) {
        setState({ kind: "error" });
        return;
      }
      setState({
        kind: "ready",
        tests: tests.data,
        titles: Object.fromEntries(topics.data.map((topic) => [topic.slug, topic.title])),
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (account.status !== "signed-in") return;
    let cancelled = false;
    void listAttempts({ skill: "SPEAKING", status: "IN_PROGRESS", limit: 100 }).then((result) => {
      if (cancelled || !result.ok) return;
      setInProgress(new Set(result.items.map((attempt) => attempt.contentRef.lessonId)));
    });
    return () => {
      cancelled = true;
    };
  }, [account.status]);

  return (
    <ProductShell>
      <SpeakingPageFrame>
        <Link href="/speaking" className="text-sm font-bold text-cyan-700 hover:underline">
          ← IELTS Speaking
        </Link>
        <div className="mt-4">
          {examiner ? (
            <SpeakingPageHeader
              eyebrow="IELTS Water Speaking · Giám khảo AI"
              title="Thi Speaking với giám khảo AI."
              description="Giám khảo Owl hỏi bằng giọng nói, lắng nghe bạn trả lời và hỏi thêm dựa trên chính câu bạn vừa nói — như một buổi thi thật. Sau bài thi, bạn nghe lại, xem phát âm từng từ và nhận nhận xét theo tiêu chí IELTS."
              actions={<SpeakingNavLinks />}
            />
          ) : (
            <SpeakingPageHeader
              eyebrow="IELTS Water Speaking · Full Speaking Test"
              title="Thi thử Speaking đầy đủ."
              description="Mỗi đề gồm Part 1 (hai chủ đề quen thuộc), Part 2 (cue card, 1 phút chuẩn bị, nói 1–2 phút) và Part 3 (thảo luận). Bài làm được lưu sau từng câu, nên bạn có thể tiếp tục nếu lỡ thoát ra."
              actions={<SpeakingNavLinks />}
            />
          )}
        </div>

        {!examiner ? (
          <Link
            href="/speaking/examiner"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-cyan-200 bg-cyan-50 p-5 hover:border-cyan-400"
          >
            <span>
              <span className="block text-xs font-black uppercase tracking-[0.2em] text-cyan-700">Mới · Giám khảo AI</span>
              <span className="mt-1 block text-lg font-black text-slate-950">Thi bằng giọng nói với giám khảo — được hỏi vặn như thi thật</span>
            </span>
            <span className="rounded-2xl bg-cyan-600 px-4 py-2.5 text-sm font-black text-white">Vào phòng thi →</span>
          </Link>
        ) : null}

        {state.kind === "loading" ? <p className="text-sm text-slate-500">Đang tải…</p> : null}
        {state.kind === "error" ? <p className="text-sm text-rose-700">Không thể tải danh sách đề. Hãy thử lại.</p> : null}

        {state.kind === "ready" ? (
          <div className="grid gap-5 lg:grid-cols-2">
            {state.tests.map((test, index) => (
              <article key={test.id} className="flex flex-col rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-black uppercase tracking-[0.2em] text-cyan-700">Đề {index + 1}</span>
                  <span className="rounded-full bg-amber-50 px-3 py-1 font-bold text-amber-700">
                    {DIFFICULTY_LABELS[test.difficulty] ?? test.difficulty}
                  </span>
                  <span className="text-slate-500">Band {test.estimatedBand}</span>
                  {inProgress.has(examiner ? liveLessonIdFor(test.slug) : test.slug) ? (
                    <span className="rounded-full bg-cyan-50 px-3 py-1 font-bold text-cyan-800">Đang làm dở</span>
                  ) : null}
                </div>
                <h2 className="mt-2 text-2xl font-black text-slate-950">{test.title}</h2>
                <dl className="mt-4 space-y-1.5 text-sm text-slate-600">
                  <div className="flex gap-2">
                    <dt className="w-14 shrink-0 font-black text-slate-900">Part 1</dt>
                    <dd>{test.part1TopicSlugs.map((slug) => state.titles[slug] ?? "—").join(" · ")}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-14 shrink-0 font-black text-slate-900">Part 2</dt>
                    <dd>{state.titles[test.part2TopicSlug] ?? "—"}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-14 shrink-0 font-black text-slate-900">Part 3</dt>
                    <dd>{state.titles[test.part3TopicSlug] ?? "—"}</dd>
                  </div>
                </dl>
                <Link
                  href={examiner ? `/speaking/examiner/${test.slug}` : `/speaking/mock-test/${test.slug}`}
                  className="mt-5 inline-flex self-start rounded-2xl bg-cyan-600 px-5 py-3 text-sm font-black text-white hover:bg-cyan-700"
                >
                  {inProgress.has(examiner ? liveLessonIdFor(test.slug) : test.slug)
                    ? "Tiếp tục bài thi →"
                    : examiner
                      ? "Thi với giám khảo →"
                      : "Làm bài thi →"}
                </Link>
              </article>
            ))}
          </div>
        ) : null}
      </SpeakingPageFrame>
    </ProductShell>
  );
}
