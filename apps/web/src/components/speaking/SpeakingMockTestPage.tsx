"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { ProductShell } from "../layout/ProductShell";
import { useAccount } from "../auth/AccountProvider";
import type { SpeakingMockTest, SpeakingQuestion } from "../../lib/api/speakingClient";
import type { Recording } from "../../lib/speaking/useAudioRecorder";
import { useAnswerRecorder } from "../../lib/speaking/useAnswerRecorder";
import { useSpeakingSession } from "../../lib/speaking/useSpeakingSession";
import { SpeakingCueCard } from "./SpeakingCueCard";
import { usePreparationCountdown } from "../../lib/speaking/usePreparationCountdown";
import { SpeakingRecorder, PrimaryButton, SecondaryButton } from "./SpeakingRecorder";
import { SpeakingTimer } from "./SpeakingTimer";
import { SpeakingPageFrame, SpeakingPageHeader, SpeakingSignInPrompt } from "./SpeakingPageHeader";
import { PART_LABELS, PART_TITLES } from "./speakingLabels";

type Step = { part: 1 | 2 | 3; topicTitle: string; question: SpeakingQuestion };

const MAX_ANSWER_MS: Record<1 | 2 | 3, number> = { 1: 60_000, 2: 120_000, 3: 120_000 };

function buildSteps(test: SpeakingMockTest): Step[] {
  return [
    ...test.part1Topics.flatMap((topic) =>
      topic.questions.map((question) => ({ part: 1 as const, topicTitle: topic.title, question })),
    ),
    ...test.part2Topic.questions.map((question) => ({ part: 2 as const, topicTitle: test.part2Topic.title, question })),
    ...test.part3Topic.questions.map((question) => ({ part: 3 as const, topicTitle: test.part3Topic.title, question })),
  ];
}

function readStepIndex(draftState: unknown, stepCount: number): number | null {
  const value = (draftState as { stepIndex?: unknown } | null)?.stepIndex;
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < stepCount ? value : null;
}

export function SpeakingMockTestPage({ test }: { test: SpeakingMockTest }) {
  const { state: account } = useAccount();

  return (
    <ProductShell>
      <SpeakingPageFrame narrow>
        <Link href="/speaking/mock-test" className="text-sm font-bold text-cyan-700 hover:underline">
          ← Danh sách đề thi thử
        </Link>
        <div className="mt-4">
          <SpeakingPageHeader eyebrow="IELTS Speaking · Full Speaking Test" title={test.title} />
        </div>
        {account.status === "loading" ? <p className="text-sm text-slate-500">Đang tải…</p> : null}
        {account.status === "signed-out" ? (
          <SpeakingSignInPrompt message="Đăng nhập để làm bài thi thử Speaking và lưu bản ghi." />
        ) : null}
        {account.status === "signed-in" ? <MockTest test={test} /> : null}
      </SpeakingPageFrame>
    </ProductShell>
  );
}

function MockTest({ test }: { test: SpeakingMockTest }) {
  const router = useRouter();
  const steps = useMemo(() => buildSteps(test), [test]);
  const session = useSpeakingSession({ lessonId: test.slug, mode: "EXAM", enabled: true });
  // null until the learner starts (or the saved position is restored below).
  const [chosenIndex, setChosenIndex] = useState<number | null>(null);
  const [starting, setStarting] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [part2Phase, setPart2Phase] = useState<"ready" | "preparing" | "speaking">("ready");

  // A restored session resumes at its saved position; nothing to set in an
  // effect — it is derived from the loaded draft until the learner moves on.
  const resumedIndex = session.attemptId ? readStepIndex(session.draftState, steps.length) ?? 0 : null;
  const stepIndex = chosenIndex ?? resumedIndex;
  const step = stepIndex === null ? null : steps[stepIndex];
  const saved = step ? session.recordings[step.question.key] ?? null : null;

  const { saveRecording } = session;
  const questionKey = step?.question.key ?? "";
  const save = useCallback((recording: Recording) => saveRecording(questionKey, recording), [saveRecording, questionKey]);
  const answer = useAnswerRecorder({ maxDurationMs: MAX_ANSWER_MS[step?.part ?? 1], save, autoSave: true });

  const beginPart2Speaking = useCallback(() => {
    setPart2Phase("speaking");
    void answer.start();
  }, [answer]);
  const preparation = usePreparationCountdown(beginPart2Speaking);

  const busy = answer.status === "recording" || answer.status === "requesting" || answer.saveState === "saving";

  const progressByPart = ([1, 2, 3] as const).map((part) => {
    const inPart = steps.filter((item) => item.part === part);
    const done = inPart.filter((item) => session.recordings[item.question.key]).length;
    return { part, done, total: inPart.length };
  });

  const moveTo = (next: number) => {
    answer.reset();
    setPart2Phase("ready");
    setChosenIndex(next);
    void session.saveDraft({ stepIndex: next });
  };

  const start = async () => {
    setStarting(true);
    setError(null);
    const id = await session.ensureAttempt();
    setStarting(false);
    if (!id) {
      setError("Không bắt đầu được bài thi. Hãy thử lại.");
      return;
    }
    moveTo(0);
  };

  const finish = async () => {
    setFinishing(true);
    setError(null);
    const result = await session.finish(steps.map((item) => item.question.key));
    if (result.ok) {
      router.push(`/speaking/sessions/${result.attemptId}`);
    } else {
      setFinishing(false);
      setError("Chưa nộp được bài thi. Hãy thử lại.");
    }
  };

  const abandon = async () => {
    await session.abandon();
    router.push("/speaking/mock-test");
  };

  if (session.load === "loading") return <p className="text-sm text-slate-500">Đang tải bài thi…</p>;
  if (session.load === "error") return <p className="text-sm text-rose-700">Không thể tải bài thi. Hãy tải lại trang.</p>;

  if (!step || stepIndex === null) {
    return (
      <div className="space-y-5 rounded-3xl border border-slate-200 bg-white p-6">
        <h2 className="text-xl font-black text-slate-950">Trước khi bắt đầu</h2>
        <ul className="space-y-2 text-sm leading-relaxed text-slate-700">
          <li>• Part 1: {progressByPart[0].total} câu hỏi ngắn, mỗi câu tối đa 1 phút.</li>
          <li>• Part 2: 1 phút chuẩn bị, micro tự bật, nói tối đa 2 phút.</li>
          <li>• Part 3: {progressByPart[2].total} câu thảo luận, mỗi câu tối đa 2 phút.</li>
          <li>• Mỗi câu được lưu ngay khi bạn dừng ghi âm. Nếu lỡ thoát ra, bạn có thể quay lại làm tiếp.</li>
          <li>• Bài thi không chấm điểm tự động — sau khi nộp, bạn nghe lại và tự đánh giá.</li>
        </ul>
        {error ? <p role="alert" className="text-sm text-rose-700">{error}</p> : null}
        <PrimaryButton onClick={() => void start()} disabled={starting}>
          {starting ? "Đang chuẩn bị…" : "Bắt đầu bài thi"}
        </PrimaryButton>
      </div>
    );
  }

  const isLast = stepIndex === steps.length - 1;
  const partStepNumber = steps.slice(0, stepIndex + 1).filter((item) => item.part === step.part).length;
  const partStepTotal = progressByPart[step.part - 1].total;
  const preparing = part2Phase === "preparing" && preparation.remaining !== null;

  return (
    <div className="space-y-6">
      <section aria-label="Tiến độ bài thi" className="grid gap-3 rounded-3xl border border-slate-200 bg-white p-5 sm:grid-cols-3">
        {progressByPart.map(({ part, done, total }) => (
          <div key={part}>
            <div className="flex justify-between text-xs font-black">
              <span className={part === step.part ? "text-cyan-800" : "text-slate-500"}>{PART_LABELS[part]}</span>
              <span className="tabular-nums text-slate-500">
                {done}/{total}
              </span>
            </div>
            <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-cyan-600 transition-all" style={{ width: `${(done / total) * 100}%` }} />
            </div>
          </div>
        ))}
      </section>

      <p className="text-sm font-black text-slate-700">
        {PART_LABELS[step.part]} — {PART_TITLES[step.part]} · {step.topicTitle} · Câu {partStepNumber}/{partStepTotal}
      </p>

      {step.part === 2 ? (
        <>
          <SpeakingCueCard question={step.question} />
          <div className="grid gap-4 sm:grid-cols-2">
            <SpeakingTimer
              label="Thời gian chuẩn bị"
              seconds={preparing ? Math.ceil(preparation.remaining ?? 0) : part2Phase === "ready" ? 60 : 0}
              tone={preparing ? "warning" : "neutral"}
            />
            <SpeakingTimer
              label="Thời gian nói"
              seconds={answer.status === "recording" || answer.status === "stopped" ? answer.elapsedMs / 1000 : 0}
              limitSeconds={120}
              tone={answer.status === "recording" ? "active" : "neutral"}
            />
          </div>
          {part2Phase === "ready" && !saved ? (
            <PrimaryButton
              onClick={() => {
                setPart2Phase("preparing");
                preparation.start(step.question.preparationSeconds ?? 60);
              }}
            >
              Bắt đầu 1 phút chuẩn bị
            </PrimaryButton>
          ) : null}
          {preparing ? (
            <SecondaryButton onClick={preparation.skip}>Đã sẵn sàng — bắt đầu nói</SecondaryButton>
          ) : null}
          {part2Phase === "speaking" || saved ? <SpeakingRecorder answer={answer} saved={saved} showPronunciation={false} /> : null}
        </>
      ) : (
        <>
          <article className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-2xl font-black leading-snug text-slate-950">{step.question.questionText}</h2>
          </article>
          <SpeakingRecorder answer={answer} saved={saved} showPronunciation={false} />
        </>
      )}

      {error ? <p role="alert" className="text-sm text-rose-700">{error}</p> : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => void abandon()}
          disabled={busy || finishing}
          className="text-sm font-bold text-slate-500 hover:text-rose-700 hover:underline disabled:opacity-50"
        >
          Bỏ bài thi
        </button>
        <div className="flex flex-wrap gap-2">
          {!saved && !isLast ? (
            <SecondaryButton onClick={() => moveTo(stepIndex + 1)} disabled={busy}>
              Bỏ qua câu này
            </SecondaryButton>
          ) : null}
          {isLast ? (
            <PrimaryButton onClick={() => void finish()} disabled={busy || finishing}>
              {finishing ? "Đang nộp…" : "Hoàn thành bài thi"}
            </PrimaryButton>
          ) : (
            <PrimaryButton onClick={() => moveTo(stepIndex + 1)} disabled={busy || !saved}>
              {steps[stepIndex + 1].part !== step.part ? `Sang ${PART_LABELS[steps[stepIndex + 1].part]} →` : "Câu tiếp theo →"}
            </PrimaryButton>
          )}
        </div>
      </div>
    </div>
  );
}
