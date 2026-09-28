"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BrandHomeLink } from "../layout/BrandHomeLink";
import { useAccount } from "../auth/AccountProvider";
import { PLAYBACK_RATES, useScriptPlayback } from "../../lib/listening-exam/useScriptPlayback";
import { buildListeningAttemptResponses, calculateListeningScore } from "../../lib/listening-exam/scoring";
import { startAttempt, submitAttempt } from "../../lib/api/attemptsClient";
import { ListeningMultipleChoiceQuestion } from "./ListeningMultipleChoiceQuestion";
import { ListeningShortAnswerQuestion } from "./ListeningShortAnswerQuestion";
import type { ListeningLessonData } from "../../data/listening/listening-lessons";
import type { AttemptResponse } from "../../types/learning.types";

type ListeningExamPageProps = {
  lesson: ListeningLessonData;
};

function formatElapsedTime(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

/**
 * Listening's exam page. Answers stay in-memory while the learner works
 * (same as before persistence existed) — only the finished attempt is
 * saved, and only for a signed-in learner. A guest can still take the
 * lesson end to end; they just get today's inline score+transcript instead
 * of a saved, shareable-later Attempt Review page. That fallback is also
 * what a signed-in learner sees if saving fails (network/API error): a
 * failed save must never look like a failed exam.
 */
export function ListeningExamPage({ lesson }: ListeningExamPageProps) {
  const router = useRouter();
  const { state: accountState } = useAccount();
  const playback = useScriptPlayback(lesson.script);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [responses, setResponses] = useState<AttemptResponse[] | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [startedAt, setStartedAt] = useState(() => Date.now());
  // Ticks once a second while the attempt is in progress, purely to drive
  // the visible elapsed-time display below — the value actually sent to
  // the API at submit is computed fresh from Date.now(), not from this.
  const [timerTick, setTimerTick] = useState(() => Date.now());

  useEffect(() => {
    if (submitted) return;

    const intervalId = window.setInterval(() => {
      setTimerTick(Date.now());
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [submitted]);

  // No draft autosave exists for Listening (see the module doc above) — so
  // unlike Reading's own leave-guard, there is nothing to save here. Leaving
  // mid-attempt genuinely discards whatever the learner has answered so far,
  // which is exactly what this warns about.
  function hasUnsavedProgress() {
    if (submitted) return false;
    return Object.values(answers).some((value) => value.trim().length > 0);
  }

  function confirmLeaveCurrentAttempt() {
    if (!hasUnsavedProgress()) return true;

    return window.confirm(
      "Bạn chưa nộp bài — nếu rời trang bây giờ, phần bạn đã làm sẽ không được lưu lại. Bạn có chắc muốn rời trang không?",
    );
  }

  useEffect(() => {
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      const hasAnswers = Object.values(answers).some((value) => value.trim().length > 0);
      if (submitted || !hasAnswers) return;
      event.preventDefault();
      event.returnValue = "";
    }

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [answers, submitted]);

  function handleGoBack() {
    if (!confirmLeaveCurrentAttempt()) return;
    playback.stop();
    router.back();
  }

  function handleGoHome() {
    if (!confirmLeaveCurrentAttempt()) return;
    playback.stop();
    router.push("/");
  }

  function handleAnswerChange(questionId: number, value: string) {
    setAnswers((previous) => ({ ...previous, [questionId]: value }));
  }

  async function handleSubmit() {
    if (submitting) return;
    setSubmitting(true);

    const localAttemptId = `listening-local-${Date.now()}`;
    const builtResponses = buildListeningAttemptResponses({
      questions: [...lesson.questions],
      answers,
      attemptId: localAttemptId,
    });
    const score = calculateListeningScore(builtResponses);
    const total = lesson.questions.length;

    playback.stop();

    if (accountState.status === "signed-in") {
      const started = await startAttempt({
        skill: "LISTENING",
        mode: "PRACTICE",
        lessonId: lesson.testId,
      });

      if (started.ok) {
        const submittedResult = await submitAttempt(started.attempt.id, {
          submittedAt: new Date().toISOString(),
          timeSpentSeconds: Math.round((Date.now() - startedAt) / 1000),
          score,
          maxScore: total,
          responses: builtResponses.map((response) => ({
            responseType: response.responseType,
            questionId: response.questionId,
            questionNumber: response.questionNumber,
            userAnswer: response.userAnswer,
            correctAnswerSnapshot: response.correctAnswerSnapshot,
            isCorrect: response.isCorrect,
            score: response.isCorrect ? 1 : 0,
            maxScore: 1,
          })),
        });

        if (submittedResult.ok) {
          router.push(`/listening/${lesson.testId}/attempts/${submittedResult.attempt.id}?justSubmitted=1`);
          return;
        }
      }

      // Saving failed (network/API) — fall through to the same in-memory
      // result a guest sees, with a small honest note rather than pretending
      // the exam itself failed.
      setSaveFailed(true);
    }

    setResponses(builtResponses);
    setSubmitted(true);
    setSubmitting(false);
  }

  function handleRetry() {
    setAnswers({});
    setResponses(null);
    setSubmitted(false);
    setSaveFailed(false);
    setStartedAt(Date.now());
  }

  const score = responses ? calculateListeningScore(responses) : 0;
  const total = lesson.questions.length;
  const answeredCount = Object.values(answers).filter((value) => value.trim()).length;
  const elapsedSeconds = Math.max(0, Math.floor((timerTick - startedAt) / 1000));

  return (
    <main className="mx-auto min-h-screen max-w-6xl px-4 py-8">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-black uppercase tracking-[0.2em] text-cyan-700">
        <button
          type="button"
          onClick={handleGoBack}
          className="appearance-none border-0 bg-transparent p-0 font-black uppercase tracking-[0.2em] text-cyan-700 hover:underline"
        >
          ← Quay lại
        </button>
        <span aria-hidden="true">·</span>
        <BrandHomeLink
          className="hover:underline"
          onNavigate={(event) => {
            event.preventDefault();
            handleGoHome();
          }}
        />
        <span>· Listening</span>
      </p>

      <h1 className="mt-2 text-3xl font-black text-slate-950 md:text-4xl">{lesson.title}</h1>
      <p className="mt-1 text-base text-slate-600">{lesson.subtitle}</p>

      <div className="mt-3 flex flex-wrap gap-2">
        {lesson.topic ? (
          <span className="rounded-full bg-indigo-50 px-3 py-1.5 text-sm font-bold text-indigo-700">
            {lesson.topic}
          </span>
        ) : null}
        {lesson.difficulty ? (
          <span className="rounded-full bg-cyan-50 px-3 py-1.5 text-sm font-bold text-cyan-700">
            {lesson.difficulty}
          </span>
        ) : null}
        {lesson.source ? (
          <span className="rounded-full bg-slate-100 px-3 py-1.5 text-sm font-bold text-slate-600">
            {lesson.source}
          </span>
        ) : null}
        {!submitted ? (
          <span className="rounded-full bg-amber-50 px-3 py-1.5 text-sm font-bold text-amber-700">
            ⏱ {formatElapsedTime(elapsedSeconds)}
          </span>
        ) : null}
      </div>

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-6">
        <p className="text-xs font-black uppercase tracking-[0.16em] text-slate-400">Bài nghe</p>

        {playback.status === "unsupported" ? (
          <p className="mt-2 text-base text-rose-700">
            Trình duyệt này không hỗ trợ đọc văn bản thành giọng nói. Hãy thử Chrome hoặc Edge trên máy tính.
          </p>
        ) : (
          <>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              {playback.status === "idle" || playback.status === "finished" ? (
                <button
                  type="button"
                  onClick={playback.playFromStart}
                  className="rounded-xl bg-cyan-700 px-6 py-3 text-base font-bold text-white hover:bg-cyan-800"
                >
                  ▶ Phát từ đầu
                </button>
              ) : null}

              {playback.status === "playing" ? (
                <button
                  type="button"
                  onClick={playback.pause}
                  className="rounded-xl bg-slate-800 px-6 py-3 text-base font-bold text-white hover:bg-slate-900"
                >
                  ⏸ Tạm dừng
                </button>
              ) : null}

              {playback.status === "paused" ? (
                <button
                  type="button"
                  onClick={playback.resume}
                  className="rounded-xl bg-cyan-700 px-6 py-3 text-base font-bold text-white hover:bg-cyan-800"
                >
                  ▶ Tiếp tục
                </button>
              ) : null}

              {playback.status === "playing" || playback.status === "paused" ? (
                <button
                  type="button"
                  onClick={playback.playFromStart}
                  className="rounded-xl border border-slate-300 px-5 py-3 text-base font-bold text-slate-700 hover:bg-slate-50"
                >
                  ↺ Phát lại từ đầu
                </button>
              ) : null}

              <span className="text-sm text-slate-500">
                {playback.status === "playing"
                  ? "Đang phát…"
                  : playback.status === "paused"
                    ? "Đã tạm dừng"
                    : playback.status === "finished"
                      ? "Đã phát xong"
                      : "Chưa phát"}
              </span>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold text-slate-500">Tốc độ đọc:</span>
              {PLAYBACK_RATES.map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => playback.setRate(rate)}
                  aria-pressed={playback.rate === rate}
                  className={`rounded-full border px-4 py-1.5 text-sm font-bold ${
                    playback.rate === rate
                      ? "border-cyan-700 bg-cyan-700 text-white"
                      : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {rate === 1 ? "Bình thường" : rate < 1 ? "Chậm" : "Nhanh"}
                </button>
              ))}
              {playback.playCount > 0 ? (
                <span className="ml-auto text-sm text-slate-400">Đã phát {playback.playCount} lần</span>
              ) : null}
            </div>
          </>
        )}

        <p className="mt-3 text-sm text-slate-500">
          Bạn có thể phát lại nhiều lần khi luyện tập — đề thi thật chỉ phát một lần duy nhất.
        </p>
      </section>

      <section className="mt-6 space-y-3">
        {lesson.questions.map((question) => {
          const response = responses?.find((candidate) => candidate.questionId === question.id);

          return (
            <div key={question.id}>
              {question.rendererType === "SELECT" && question.options ? (
                <ListeningMultipleChoiceQuestion
                  questionNumber={question.questionNumber}
                  questionText={question.questionText}
                  options={question.options}
                  value={answers[question.id] ?? ""}
                  onChange={(value) => handleAnswerChange(question.id, value)}
                  disabled={submitted}
                />
              ) : (
                <ListeningShortAnswerQuestion
                  questionNumber={question.questionNumber}
                  questionText={question.questionText}
                  value={answers[question.id] ?? ""}
                  onChange={(value) => handleAnswerChange(question.id, value)}
                  disabled={submitted}
                />
              )}

              {submitted ? (
                <div
                  className={`mt-1 rounded-xl px-4 py-3 text-sm leading-6 ${
                    response?.isCorrect ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"
                  }`}
                >
                  <p className="font-bold">
                    {response?.isCorrect ? "Đúng" : `Sai — đáp án đúng: ${question.correctAnswer}`}
                  </p>
                  <p className="mt-0.5">{question.explanationVi}</p>
                </div>
              ) : null}
            </div>
          );
        })}
      </section>

      {!submitted ? (
        <div className="sticky bottom-4 mt-6 flex items-center justify-between rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-lg backdrop-blur">
          <p className="text-base text-slate-600">
            Đã trả lời {answeredCount}/{total} câu · ⏱ {formatElapsedTime(elapsedSeconds)}
          </p>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting}
            className="rounded-xl bg-emerald-600 px-6 py-3 text-base font-black text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Đang nộp…" : "Nộp bài"}
          </button>
        </div>
      ) : (
        <div className="sticky bottom-4 mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center shadow-lg">
          <p className="text-4xl font-black text-emerald-800">
            {score}/{total}
          </p>
          <p className="mt-1 text-base text-emerald-700">Điểm bài nghe của bạn.</p>
          {saveFailed ? (
            <p className="mt-1 text-sm text-amber-700">
              Không thể lưu kết quả lần này (lỗi kết nối) — nhưng đây vẫn là kết quả bạn đã làm.
            </p>
          ) : accountState.status !== "signed-in" ? (
            <p className="mt-1 text-sm text-slate-500">
              Đăng nhập để kết quả được lưu lại và xem lại sau này.
            </p>
          ) : null}
          <button
            type="button"
            onClick={handleRetry}
            className="mt-3 rounded-xl border border-emerald-300 bg-white px-5 py-2.5 text-base font-bold text-emerald-800 hover:bg-emerald-50"
          >
            Làm lại
          </button>
        </div>
      )}

      {submitted ? (
        <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 md:p-6">
          <p className="text-xs font-black uppercase tracking-[0.16em] text-slate-400">Lời thoại đầy đủ</p>
          <div className="mt-3 space-y-3 text-base leading-7 text-slate-700">
            {lesson.script.map((line, index) => (
              <p key={index} className="flex items-start gap-2">
                <button
                  type="button"
                  onClick={() => playback.playLine(index)}
                  disabled={playback.status === "unsupported"}
                  aria-label="Phát lại câu này"
                  className="mt-0.5 shrink-0 rounded-full border border-slate-300 px-2.5 py-1 text-sm hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {playback.replayingLineIndex === index ? "…" : "🔊"}
                </button>
                <span>
                  {line.speaker ? <span className="font-bold text-slate-900">{line.speaker}: </span> : null}
                  {line.text}
                </span>
              </p>
            ))}
          </div>
        </section>
      ) : null}
    </main>
  );
}
