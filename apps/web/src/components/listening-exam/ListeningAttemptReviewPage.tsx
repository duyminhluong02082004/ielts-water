"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { BrandHomeLink } from "../layout/BrandHomeLink";
import { useAccount } from "../auth/AccountProvider";
import { getListeningLessonById } from "../../data/listening/listening-lessons";
import { getAttempt, type AttemptFailure, type AttemptResource } from "../../lib/api/attemptsClient";
import { buildListeningHistoricalAnswerResultsByQuestionId } from "../../lib/listening-exam/answerHistoricalResolution";
import { useScriptPlayback } from "../../lib/listening-exam/useScriptPlayback";

type ListeningAttemptReviewPageProps = {
  testId: string;
  attemptId: string;
};

type LoadState =
  | { kind: "loading" }
  | { kind: "failed"; failure: AttemptFailure }
  | { kind: "mismatch" }
  | { kind: "ready"; attempt: AttemptResource };

/**
 * A deliberately smaller Attempt Review than Reading's: score header,
 * per-question breakdown (historically resolved, see
 * answerHistoricalResolution.ts — never recomputed against a lesson that
 * may have changed since), and the full transcript. No evidence linking, no
 * vocabulary bridge, no annotations — Listening's data model has no
 * paragraphs or evidence quotes to hang those on, and none of that was
 * asked for.
 */
export function ListeningAttemptReviewPage({ testId, attemptId }: ListeningAttemptReviewPageProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const justSubmitted = searchParams.get("justSubmitted") === "1";
  const autoSubmittedByTimer = searchParams.get("autoSubmitted") === "1";
  const { state: accountState } = useAccount();
  const lesson = getListeningLessonById(testId);
  const playback = useScriptPlayback(lesson?.script ?? []);

  const [state, setState] = useState<LoadState>({ kind: "loading" });

  useEffect(() => {
    if (accountState.status !== "signed-in") return;

    let cancelled = false;

    void getAttempt(attemptId).then((result) => {
      if (cancelled) return;

      if (!result.ok) {
        setState({ kind: "failed", failure: result.failure });
        return;
      }

      const attempt = result.attempt;
      const matches =
        attempt.skill === "LISTENING" && attempt.contentRef.lessonId === testId && attempt.status === "SUBMITTED";

      setState(matches ? { kind: "ready", attempt } : { kind: "mismatch" });
    });

    return () => {
      cancelled = true;
    };
  }, [accountState.status, attemptId, testId]);

  const kicker = (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-black uppercase tracking-[0.2em] text-cyan-700">
      <button
        type="button"
        onClick={() => router.back()}
        className="appearance-none border-0 bg-transparent p-0 font-black uppercase tracking-[0.2em] text-cyan-700 hover:underline"
      >
        ← Quay lại
      </button>
      <span aria-hidden="true">·</span>
      <BrandHomeLink className="hover:underline" />
      <span>· Listening · Xem lại kết quả</span>
    </p>
  );

  if (!lesson) {
    return (
      <main className="mx-auto min-h-screen max-w-6xl px-4 py-8">
        {kicker}
        <p className="mt-6 text-sm text-slate-600">Không tìm thấy bài nghe này.</p>
      </main>
    );
  }

  if (accountState.status === "loading") {
    return (
      <main className="mx-auto min-h-screen max-w-6xl px-4 py-8">
        {kicker}
        <p className="mt-6 text-sm text-slate-500">Đang tải…</p>
      </main>
    );
  }

  if (accountState.status === "signed-out") {
    return (
      <main className="mx-auto min-h-screen max-w-6xl px-4 py-8">
        {kicker}
        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-sm text-slate-700">
            Bạn cần đăng nhập để xem kết quả đã lưu của bài nghe này.
          </p>
          <Link
            href="/login"
            className="mt-3 inline-flex rounded-xl bg-cyan-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-cyan-800"
          >
            Đăng nhập
          </Link>
        </div>
      </main>
    );
  }

  if (state.kind === "loading") {
    return (
      <main className="mx-auto min-h-screen max-w-6xl px-4 py-8">
        {kicker}
        <p className="mt-6 text-sm text-slate-500">Đang tải kết quả…</p>
      </main>
    );
  }

  if (state.kind === "failed" || state.kind === "mismatch") {
    const message =
      state.kind === "failed" && state.failure.kind === "not_found"
        ? "Không tìm thấy bài làm này — có thể đường dẫn không còn đúng."
        : state.kind === "failed" && state.failure.kind === "network"
          ? "Không thể kết nối để tải kết quả. Hãy thử lại."
          : "Không tìm thấy kết quả phù hợp với bài nghe này.";

    return (
      <main className="mx-auto min-h-screen max-w-6xl px-4 py-8">
        {kicker}
        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-sm text-slate-700">{message}</p>
          <Link
            href={`/listening/${testId}/exam`}
            className="mt-3 inline-flex rounded-xl bg-cyan-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-cyan-800"
          >
            Làm lại bài nghe
          </Link>
        </div>
      </main>
    );
  }

  const attempt = state.attempt;
  const score = attempt.score ?? 0;
  const maxScore = attempt.maxScore ?? lesson.questions.length;
  const accuracyPercent = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;

  const liveCorrectAnswerById = Object.fromEntries(
    lesson.questions.map((question) => [question.id, question.correctAnswer]),
  );
  const resultsByQuestionId = buildListeningHistoricalAnswerResultsByQuestionId({
    responses: attempt.responses,
    liveCorrectAnswerById,
  });

  return (
    <main className="mx-auto min-h-screen max-w-6xl px-4 py-8">
      {kicker}

      {justSubmitted ? (
        <p className="mt-3 rounded-xl bg-emerald-50 px-4 py-2 text-sm font-bold text-emerald-800">
          {autoSubmittedByTimer
            ? "⏰ Hết giờ — bài đã được tự động nộp và kết quả đã được lưu lại."
            : "🎉 Đã nộp bài — kết quả của bạn đã được lưu lại."}
        </p>
      ) : null}

      <h1 className="mt-2 text-3xl font-black text-slate-950 md:text-4xl">{lesson.title}</h1>
      <p className="mt-1 text-base text-slate-600">{lesson.subtitle}</p>

      <section className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center">
        <p className="text-4xl font-black text-emerald-800">
          {score}/{maxScore}
        </p>
        <p className="mt-1 text-base text-emerald-700">Độ chính xác: {accuracyPercent}%</p>
      </section>

      <section className="mt-6 space-y-3">
        {lesson.questions.map((question) => {
          const response = attempt.responses.find((candidate) => candidate.questionId === question.id);
          const result = resultsByQuestionId[question.id];

          return (
            <div
              key={question.id}
              className={`rounded-2xl border p-5 md:p-6 ${
                result?.isCorrect ? "border-emerald-200 bg-emerald-50" : "border-rose-200 bg-rose-50"
              }`}
            >
              <p className="text-base font-bold text-slate-900 md:text-lg">
                Câu {question.questionNumber}. {question.questionText}
              </p>
              <p className="mt-2 text-sm leading-6 text-slate-700">
                Bạn trả lời: <span className="font-bold">{response?.userAnswer || "(bỏ trống)"}</span>
              </p>
              {!result?.isCorrect ? (
                <p className="text-sm leading-6 text-slate-700">
                  Đáp án đúng: <span className="font-bold">{result?.correctAnswerDisplay ?? question.correctAnswer}</span>
                </p>
              ) : null}
              <p className="mt-1 text-sm font-bold text-slate-500">
                {result?.isCorrect ? "Đúng" : "Sai"}
              </p>
              <p className="mt-1 text-sm leading-6 text-slate-600">{question.explanationVi}</p>
            </div>
          );
        })}
      </section>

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

      <div className="mt-6 flex justify-center">
        <Link
          href={`/listening/${testId}/exam`}
          className="rounded-xl border border-cyan-300 bg-white px-6 py-3 text-base font-bold text-cyan-800 hover:bg-cyan-50"
        >
          Làm lại
        </Link>
      </div>
    </main>
  );
}
