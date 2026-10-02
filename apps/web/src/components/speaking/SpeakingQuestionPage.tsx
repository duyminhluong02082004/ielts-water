"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { ProductShell } from "../layout/ProductShell";
import { useAccount } from "../auth/AccountProvider";
import { TargetWordsPanel } from "../vocabulary/in-use/TargetWordsPanel";
import type { SpeakingTopic } from "../../lib/api/speakingClient";
import type { Recording } from "../../lib/speaking/useAudioRecorder";
import { useAnswerRecorder } from "../../lib/speaking/useAnswerRecorder";
import { useSpeakingSession } from "../../lib/speaking/useSpeakingSession";
import { SpeakingRecorder, PrimaryButton, SecondaryButton } from "./SpeakingRecorder";
import { SampleAnswer } from "./SampleAnswer";
import { SpeakingVocabularyList, UsefulExpressions } from "./SpeakingVocabularyList";
import { SpeakingPageFrame, SpeakingPageHeader, SpeakingSignInPrompt } from "./SpeakingPageHeader";
import { DISCUSSION_FOCUS_LABELS, PART_LABELS, PART_TITLES, getCategoryLabel } from "./speakingLabels";

const MAX_ANSWER_MS: Record<1 | 3, number> = { 1: 60_000, 3: 120_000 };

/** Part 1 and Part 3 practice: one question at a time, one recording each. */
export function SpeakingQuestionPage({ topic }: { topic: SpeakingTopic }) {
  const { state: account } = useAccount();
  const part = topic.part === 3 ? 3 : 1;

  return (
    <ProductShell>
      <SpeakingPageFrame narrow>
        <Link href="/speaking" className="text-sm font-bold text-cyan-700 hover:underline">
          ← IELTS Speaking
        </Link>
        <div className="mt-4">
          <SpeakingPageHeader
            eyebrow={`IELTS Speaking · ${PART_LABELS[part]} · ${PART_TITLES[part]}`}
            title={topic.title}
            description={`Chủ đề: ${getCategoryLabel(topic.category)} · Band ${topic.estimatedBand}`}
          />
        </div>

        {account.status === "loading" ? <p className="text-sm text-slate-500">Đang tải…</p> : null}
        {account.status === "signed-out" ? (
          <div className="space-y-6">
            <QuestionList topic={topic} />
            <SpeakingSignInPrompt message="Đăng nhập để ghi âm và lưu câu trả lời của bạn." />
          </div>
        ) : null}
        {account.status === "signed-in" ? <Practice topic={topic} part={part} /> : null}
      </SpeakingPageFrame>
    </ProductShell>
  );
}

function Practice({ topic, part }: { topic: SpeakingTopic; part: 1 | 3 }) {
  const router = useRouter();
  const session = useSpeakingSession({ lessonId: topic.slug, mode: "PRACTICE", enabled: true });
  const [index, setIndex] = useState(0);
  const [showSample, setShowSample] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [finishError, setFinishError] = useState(false);

  const question = topic.questions[index];
  const saved = session.recordings[question.key] ?? null;
  const { saveRecording } = session;
  const save = useCallback((recording: Recording) => saveRecording(question.key, recording), [saveRecording, question.key]);
  const answer = useAnswerRecorder({ maxDurationMs: MAX_ANSWER_MS[part], save });

  const busy = answer.status === "recording" || answer.status === "requesting" || answer.saveState === "saving";
  const savedCount = topic.questions.filter((item) => session.recordings[item.key]).length;

  const goTo = (next: number) => {
    answer.reset();
    setShowSample(false);
    setIndex(next);
  };

  const finish = async () => {
    setFinishing(true);
    setFinishError(false);
    const result = await session.finish(topic.questions.map((item) => item.key));
    if (result.ok) {
      router.push(`/speaking/sessions/${result.attemptId}`);
    } else {
      setFinishing(false);
      setFinishError(true);
    }
  };

  if (session.load === "loading") return <p className="text-sm text-slate-500">Đang tải phiên luyện tập…</p>;
  if (session.load === "error") {
    return <p className="text-sm text-rose-700">Không thể tải phiên luyện tập. Hãy tải lại trang.</p>;
  }

  return (
    <div className="space-y-6">
      {session.attemptId && savedCount > 0 && index === 0 && answer.status === "idle" ? (
        <p className="rounded-2xl bg-cyan-50 px-4 py-3 text-sm text-cyan-900">
          Bạn đang tiếp tục phiên luyện tập trước — {savedCount} câu đã có bản ghi.
        </p>
      ) : null}

      <nav aria-label="Các câu hỏi" className="flex flex-wrap gap-2">
        {topic.questions.map((item, itemIndex) => {
          const done = Boolean(session.recordings[item.key]);
          const current = itemIndex === index;
          return (
            <button
              key={item.key}
              type="button"
              disabled={busy}
              onClick={() => goTo(itemIndex)}
              aria-current={current ? "step" : undefined}
              className={`h-10 min-w-10 rounded-xl px-3 text-sm font-black transition disabled:cursor-not-allowed ${
                current
                  ? "bg-slate-900 text-white"
                  : done
                    ? "bg-emerald-100 text-emerald-800"
                    : "border border-slate-300 bg-white text-slate-600"
              }`}
            >
              {itemIndex + 1}
              {done && !current ? " ✓" : ""}
            </button>
          );
        })}
      </nav>

      <article className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-black uppercase tracking-[0.18em] text-cyan-700">
            Câu {index + 1} / {topic.questions.length}
          </span>
          {question.discussionFocus ? (
            <span className="rounded-full bg-slate-100 px-3 py-1 font-bold text-slate-600">
              {DISCUSSION_FOCUS_LABELS[question.discussionFocus] ?? question.discussionFocus}
            </span>
          ) : null}
        </div>
        <h2 className="mt-3 text-2xl font-black leading-snug text-slate-950">{question.questionText}</h2>
        <p className="mt-3 text-sm text-slate-500">Gợi ý: trả lời khoảng {question.recommendedSeconds} giây.</p>
      </article>

      <SpeakingRecorder answer={answer} saved={saved} />

      {/* VOC-11: words to try in the answers. */}
      <TargetWordsPanel context="speaking" />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SecondaryButton onClick={() => goTo(index - 1)} disabled={busy || index === 0}>
          ← Câu trước
        </SecondaryButton>
        {saved ? (
          <button
            type="button"
            onClick={() => setShowSample((value) => !value)}
            className="text-sm font-black text-cyan-700 hover:underline"
          >
            {showSample ? "Ẩn câu trả lời mẫu" : "Xem câu trả lời mẫu & từ vựng"}
          </button>
        ) : null}
        {index < topic.questions.length - 1 ? (
          <PrimaryButton onClick={() => goTo(index + 1)} disabled={busy}>
            Câu tiếp theo →
          </PrimaryButton>
        ) : (
          <PrimaryButton onClick={() => void finish()} disabled={busy || finishing || savedCount === 0}>
            {finishing ? "Đang lưu…" : "Hoàn thành & xem lại"}
          </PrimaryButton>
        )}
      </div>

      {index < topic.questions.length - 1 && savedCount > 0 ? (
        <p className="text-right text-xs text-slate-500">
          Muốn dừng ở đây?{" "}
          <button
            type="button"
            onClick={() => void finish()}
            disabled={busy || finishing}
            className="font-black text-cyan-700 hover:underline disabled:opacity-50"
          >
            Hoàn thành với {savedCount} câu đã ghi
          </button>
        </p>
      ) : null}
      {finishError ? <p role="alert" className="text-sm text-rose-700">Chưa lưu được phiên luyện tập. Hãy thử lại.</p> : null}

      {showSample && saved ? (
        <div className="space-y-4">
          <SampleAnswer lines={question.sampleAnswer} />
          <SpeakingVocabularyList items={question.vocabulary} />
        </div>
      ) : null}

      <UsefulExpressions items={topic.usefulExpressions} />
      {topic.relatedTopicSlug ? (
        <p className="text-sm text-slate-600">
          Các câu hỏi này tiếp nối một cue card Part 2.{" "}
          <Link href={`/speaking/part-2/${topic.relatedTopicSlug}`} className="font-black text-cyan-700 hover:underline">
            Luyện cue card đó →
          </Link>
        </p>
      ) : null}
      <p className="text-xs text-slate-400">Nguồn: {topic.source}</p>
    </div>
  );
}

function QuestionList({ topic }: { topic: SpeakingTopic }) {
  return (
    <ol className="space-y-2 rounded-3xl border border-slate-200 bg-white p-6">
      {topic.questions.map((question, index) => (
        <li key={question.key} className="text-base text-slate-800">
          <span className="mr-2 font-black text-cyan-700">{index + 1}.</span>
          {question.questionText}
        </li>
      ))}
    </ol>
  );
}
