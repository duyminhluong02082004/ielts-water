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
import { usePreparationCountdown } from "../../lib/speaking/usePreparationCountdown";
import { SpeakingCueCard } from "./SpeakingCueCard";
import { SpeakingRecorder, PrimaryButton, SecondaryButton } from "./SpeakingRecorder";
import { SpeakingTimer } from "./SpeakingTimer";
import { SampleAnswer } from "./SampleAnswer";
import { SpeakingVocabularyList, UsefulExpressions } from "./SpeakingVocabularyList";
import { SpeakingPageFrame, SpeakingPageHeader, SpeakingSignInPrompt } from "./SpeakingPageHeader";
import { getCategoryLabel } from "./speakingLabels";

const SPEAKING_LIMIT_MS = 120_000;

/** Part 2 practice: one minute to prepare, then up to two minutes speaking. */
export function SpeakingCueCardPage({ topic }: { topic: SpeakingTopic }) {
  const { state: account } = useAccount();

  return (
    <ProductShell>
      <SpeakingPageFrame narrow>
        <Link href="/speaking" className="text-sm font-bold text-cyan-700 hover:underline">
          ← IELTS Speaking
        </Link>
        <div className="mt-4">
          <SpeakingPageHeader
            eyebrow="IELTS Speaking · Part 2 · Nói một mình"
            title={topic.title}
            description={`Chủ đề: ${getCategoryLabel(topic.category)} · Band ${topic.estimatedBand}`}
          />
        </div>

        {account.status === "loading" ? <p className="text-sm text-slate-500">Đang tải…</p> : null}
        {account.status === "signed-out" ? (
          <div className="space-y-6">
            <SpeakingCueCard question={topic.questions[0]} />
            <SpeakingSignInPrompt message="Đăng nhập để luyện cue card có tính giờ và lưu bản ghi." />
          </div>
        ) : null}
        {account.status === "signed-in" ? <CueCardPractice topic={topic} /> : null}
      </SpeakingPageFrame>
    </ProductShell>
  );
}

type Phase = "ready" | "preparing" | "speaking";

function CueCardPractice({ topic }: { topic: SpeakingTopic }) {
  const router = useRouter();
  const question = topic.questions[0];
  const preparationSeconds = question.preparationSeconds ?? 60;
  const session = useSpeakingSession({ lessonId: topic.slug, mode: "PRACTICE", enabled: true });
  const [phase, setPhase] = useState<Phase>("ready");
  const [notes, setNotes] = useState("");
  const [showSample, setShowSample] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [finishError, setFinishError] = useState(false);

  const saved = session.recordings[question.key] ?? null;
  const { saveRecording } = session;
  const save = useCallback((recording: Recording) => saveRecording(question.key, recording), [saveRecording, question.key]);
  const answer = useAnswerRecorder({ maxDurationMs: SPEAKING_LIMIT_MS, save });

  const { markStarted } = session;
  const beginSpeaking = useCallback(() => {
    markStarted();
    setPhase("speaking");
    void answer.start();
  }, [answer, markStarted]);
  const preparation = usePreparationCountdown(beginSpeaking);

  const busy = answer.status === "recording" || answer.status === "requesting" || answer.saveState === "saving";

  const finish = async () => {
    setFinishing(true);
    setFinishError(false);
    const result = await session.finish([question.key]);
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

  const preparing = phase === "preparing" && preparation.remaining !== null;

  return (
    <div className="space-y-6">
      <SpeakingCueCard question={question} />
      {/* VOC-11: words to try while planning the talk. */}
      <TargetWordsPanel context="speaking" />

      <div className="grid gap-4 sm:grid-cols-2">
        <SpeakingTimer
          label="Thời gian chuẩn bị"
          seconds={preparing ? Math.ceil(preparation.remaining ?? 0) : phase === "ready" ? preparationSeconds : 0}
          tone={preparing ? "warning" : "neutral"}
        />
        <SpeakingTimer
          label="Thời gian nói"
          seconds={answer.status === "recording" || answer.status === "stopped" ? answer.elapsedMs / 1000 : 0}
          limitSeconds={SPEAKING_LIMIT_MS / 1000}
          tone={answer.status === "recording" ? "active" : "neutral"}
        />
      </div>

      {phase === "ready" && !saved ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-5">
          <p className="text-sm leading-relaxed text-slate-600">
            Bạn có 1 phút để chuẩn bị và ghi chú. Hết giờ chuẩn bị, micro sẽ tự bật để bạn nói tối đa 2 phút — có
            thể dừng sớm khi đã nói xong.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <PrimaryButton
              onClick={() => {
                markStarted();
                setPhase("preparing");
                preparation.start(preparationSeconds);
              }}
            >
              Bắt đầu chuẩn bị (1:00)
            </PrimaryButton>
            <SecondaryButton onClick={beginSpeaking}>Bỏ qua, nói luôn</SecondaryButton>
          </div>
        </div>
      ) : null}

      {preparing ? (
        <div className="rounded-3xl border border-amber-200 bg-amber-50 p-5">
          <label className="block text-sm font-black text-amber-900">
            Ghi chú nháp (chỉ hiện trên máy bạn)
            <textarea
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              rows={4}
              className="mt-2 w-full rounded-2xl border border-amber-200 bg-white p-3 text-sm font-normal text-slate-800 outline-none focus:border-amber-500"
              placeholder="Ý chính, ví dụ, từ vựng muốn dùng…"
            />
          </label>
          <div className="mt-3">
            <SecondaryButton onClick={preparation.skip}>Đã sẵn sàng — bắt đầu nói</SecondaryButton>
          </div>
        </div>
      ) : null}

      {phase === "speaking" && notes.trim() ? (
        <div className="rounded-2xl bg-amber-50 px-4 py-3 text-sm whitespace-pre-wrap text-amber-900">{notes}</div>
      ) : null}

      {phase === "speaking" || saved ? (
        <SpeakingRecorder answer={answer} saved={saved} startLabel="Bắt đầu nói" />
      ) : null}

      {saved ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setShowSample((value) => !value)}
            className="text-sm font-black text-cyan-700 hover:underline"
          >
            {showSample ? "Ẩn câu trả lời mẫu" : "Xem câu trả lời mẫu & từ vựng"}
          </button>
          <PrimaryButton onClick={() => void finish()} disabled={busy || finishing}>
            {finishing ? "Đang nộp…" : "Nộp bài & xem lại"}
          </PrimaryButton>
        </div>
      ) : null}
      {finishError ? <p role="alert" className="text-sm text-rose-700">Chưa nộp được bài. Hãy thử lại.</p> : null}

      {showSample && saved ? (
        <div className="space-y-4">
          <SampleAnswer lines={question.sampleAnswer} />
          <SpeakingVocabularyList items={question.vocabulary} />
        </div>
      ) : null}

      <UsefulExpressions items={topic.usefulExpressions} />
      {topic.relatedTopicSlug ? (
        <p className="text-sm text-slate-600">
          Luyện tiếp phần thảo luận Part 3 của chủ đề này:{" "}
          <Link href={`/speaking/part-3/${topic.relatedTopicSlug}`} className="font-black text-cyan-700 hover:underline">
            Part 3 →
          </Link>
        </p>
      ) : null}
      <p className="text-xs text-slate-400">Nguồn: {topic.source}</p>
    </div>
  );
}
