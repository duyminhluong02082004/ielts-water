"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { BrandHomeLink } from "../layout/BrandHomeLink";
import { useAccount } from "../auth/AccountProvider";
import { buildListeningAttemptResponses, calculateListeningScore } from "../../lib/listening-exam/scoring";
import { getListeningAccuracyPercent, getListeningBandEstimate } from "../../lib/listening-exam/listeningBandScore";
import { startAttempt, submitAttempt } from "../../lib/api/attemptsClient";
import {
  clearListeningAttemptDraft,
  hasAnyAnswer,
  loadListeningAttemptDraft,
  saveListeningAttemptDraft,
} from "../../lib/listening-exam/attemptDraftStorage";
import { resolveListeningRun } from "../../lib/listening-study/listeningTestResolver";
import { ListeningSectionRunBlock } from "./ListeningSectionRunBlock";
import type { ListeningTest } from "../../types/listening.types";
import type { AttemptResponse } from "../../types/learning.types";
import { listeningStartRequest } from "../../lib/content/startRequests";

type ListeningExamPageProps = {
  test: ListeningTest;
  /** Practice one section. Absent = the full 4-section Mock Test. */
  sectionNumber?: number;
};

function formatDuration(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

/**
 * Listening's exam page — practices one section, or (sectionNumber absent)
 * runs the full Mock Test. One content model, two presentation modes
 * (LST-01 decision), so this is the same component either way; only
 * `resolveListeningRun` and `contentRef` below change shape.
 *
 * Answers stay in-memory plus a localStorage draft while the learner works
 * — only the finished attempt is saved through the API, and only for a
 * signed-in learner. A guest can still take the lesson end to end; they
 * just get the inline score+transcript view instead of a saved,
 * shareable-later Attempt Review page. That fallback is also what a
 * signed-in learner sees if saving fails (network/API error): a failed save
 * must never look like a failed exam.
 */
export function ListeningExamPage({ test, sectionNumber }: ListeningExamPageProps) {
  const router = useRouter();
  const { state: accountState } = useAccount();

  const run = useMemo(() => resolveListeningRun(test, sectionNumber), [test, sectionNumber]);
  // Scopes the draft/attempt to which slice of the test this page is
  // running — practicing Section 1 and Section 2 (or the full Mock Test)
  // are independent attempts of the same test, not one shared draft.
  const contentRef = sectionNumber ? `${test.slug}:section-${sectionNumber}` : test.slug;

  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [responses, setResponses] = useState<AttemptResponse[] | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [autoSubmittedByTimer, setAutoSubmittedByTimer] = useState(false);
  const autoSubmitTriggeredRef = useRef(false);
  const [startedAt, setStartedAt] = useState(() => Date.now());
  const [timerTick, setTimerTick] = useState(() => Date.now());
  const [restoredDraftAt, setRestoredDraftAt] = useState<number | null>(null);

  const timeLimitSeconds = run.timeLimitMinutes * 60;
  const elapsedSeconds = Math.max(0, Math.floor((timerTick - startedAt) / 1000));
  const remainingSeconds = Math.max(0, timeLimitSeconds - elapsedSeconds);

  useEffect(() => {
    if (submitted) return;

    const intervalId = window.setInterval(() => {
      setTimerTick(Date.now());
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [submitted]);

  useEffect(() => {
    const draft = loadListeningAttemptDraft(contentRef);
    if (!draft || !hasAnyAnswer(draft.answers)) return;

    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAnswers(draft.answers);
    setStartedAt(draft.startedAt);
    setRestoredDraftAt(draft.savedAt);
    setTimerTick(Date.now());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (submitted) return;
    if (!hasAnyAnswer(answers)) return;

    saveListeningAttemptDraft(contentRef, { answers, startedAt });
  }, [answers, contentRef, startedAt, submitted]);

  function hasUnsavedProgress() {
    if (submitted) return false;
    return hasAnyAnswer(answers);
  }

  function confirmLeaveCurrentAttempt() {
    if (!hasUnsavedProgress()) return true;

    return window.confirm(
      "Bạn chưa nộp bài. Bài làm hiện tại đã được lưu tạm trên trình duyệt này — bạn có thể quay lại và tiếp tục sau, miễn là dùng cùng thiết bị/trình duyệt. Bạn vẫn muốn rời trang chứ?",
    );
  }

  useEffect(() => {
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      if (submitted || !hasAnyAnswer(answers)) return;
      event.preventDefault();
      event.returnValue = "";
    }

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [answers, submitted]);

  function handleDiscardDraftAndRestart() {
    clearListeningAttemptDraft(contentRef);
    setAnswers({});
    setRestoredDraftAt(null);
    setStartedAt(Date.now());
  }

  function handleGoBack() {
    if (!confirmLeaveCurrentAttempt()) return;
    router.back();
  }

  function handleGoHome() {
    if (!confirmLeaveCurrentAttempt()) return;
    router.push("/");
  }

  function handleAnswerChange(questionNumber: number, value: string) {
    setAnswers((previous) => ({ ...previous, [questionNumber]: value }));
  }

  async function handleSubmit() {
    if (submitting) return;
    setSubmitting(true);

    const localAttemptId = `listening-local-${Date.now()}`;
    const builtResponses = buildListeningAttemptResponses({
      questions: run.questions,
      answers,
      attemptId: localAttemptId,
    });
    const score = calculateListeningScore(builtResponses);
    const total = run.totalQuestions;

    // The local draft is kept until the attempt is stored (or the learner is a guest): a failed save must
    // never also destroy the only copy of their answers (ADM-02: a hidden lesson can refuse the save).
    const stored = accountState.status !== "signed-in";

    if (accountState.status === "signed-in") {
      const started = await startAttempt(listeningStartRequest({ mode: run.mode, contentRef, startedAtMs: startedAt }));

      if (started.ok) {
        const bandEstimate = getListeningBandEstimate(score, total);
        const submittedResult = await submitAttempt(started.attempt.id, {
          submittedAt: new Date().toISOString(),
          timeSpentSeconds: Math.round((Date.now() - startedAt) / 1000),
          score,
          maxScore: total,
          ...(bandEstimate !== undefined ? { bandEstimate } : {}),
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
          clearListeningAttemptDraft(contentRef);
          const timerParam = autoSubmitTriggeredRef.current ? "&autoSubmitted=1" : "";
          router.push(`/listening/${test.slug}/attempts/${submittedResult.attempt.id}?justSubmitted=1${timerParam}`);
          return;
        }
      }

      setSaveFailed(true);
    }

    if (stored) clearListeningAttemptDraft(contentRef);
    setResponses(builtResponses);
    setSubmitted(true);
    setSubmitting(false);
  }

  useEffect(() => {
    if (submitted || submitting) return;
    if (remainingSeconds > 0) return;
    if (autoSubmitTriggeredRef.current) return;

    autoSubmitTriggeredRef.current = true;
    setAutoSubmittedByTimer(true);
    void handleSubmit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remainingSeconds, submitted, submitting]);

  function handleRetry() {
    setAnswers({});
    setResponses(null);
    setSubmitted(false);
    setSaveFailed(false);
    setAutoSubmittedByTimer(false);
    autoSubmitTriggeredRef.current = false;
    setStartedAt(Date.now());
    setRestoredDraftAt(null);
  }

  const score = responses ? calculateListeningScore(responses) : 0;
  const total = run.totalQuestions;
  const answeredCount = Object.values(answers).filter((value) => value.trim()).length;
  const bandEstimate = getListeningBandEstimate(score, total);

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
        <span>· Listening{run.mode === "FULL_TEST" ? " · Mock Test" : ` · Phần ${sectionNumber}`}</span>
      </p>

      <h1 className="mt-2 text-3xl font-black text-slate-950 md:text-4xl">{test.title}</h1>
      {test.description ? <p className="mt-1 text-base text-slate-600">{test.description}</p> : null}

      <div className="mt-3 flex flex-wrap gap-2">
        <span className="rounded-full bg-indigo-50 px-3 py-1.5 text-sm font-bold text-indigo-700">
          {test.topic}
        </span>
        <span className="rounded-full bg-cyan-50 px-3 py-1.5 text-sm font-bold text-cyan-700">
          {test.difficulty}
        </span>
        <span className="rounded-full bg-slate-100 px-3 py-1.5 text-sm font-bold text-slate-600">
          {test.source}
        </span>
        {!submitted ? (
          <span
            className={`rounded-full px-3 py-1.5 text-sm font-bold ${
              remainingSeconds <= 60 ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-700"
            }`}
          >
            ⏱ Còn lại {formatDuration(remainingSeconds)}
          </span>
        ) : null}
      </div>

      {restoredDraftAt && !submitted ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-indigo-50 px-4 py-3 text-sm text-indigo-800">
          <span>Đã khôi phục bài làm dở trước đó của bạn.</span>
          <button
            type="button"
            onClick={handleDiscardDraftAndRestart}
            className="font-bold underline hover:no-underline"
          >
            Bỏ qua, làm lại từ đầu
          </button>
        </div>
      ) : null}

      {run.sections.map((section) => (
        <ListeningSectionRunBlock
          key={section.id}
          section={section}
          showSectionHeading={run.mode === "FULL_TEST"}
          answers={answers}
          onAnswerChange={handleAnswerChange}
          submitted={submitted}
          responses={responses}
        />
      ))}

      {!submitted ? (
        <div className="sticky bottom-4 mt-6 flex items-center justify-between rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-lg backdrop-blur">
          <p className="text-base text-slate-600">
            Đã trả lời {answeredCount}/{total} câu · ⏱ Còn lại {formatDuration(remainingSeconds)}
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
          {autoSubmittedByTimer ? (
            <p className="mb-2 text-sm font-bold text-amber-700">⏰ Hết giờ — bài đã được tự động nộp.</p>
          ) : null}
          <p className="text-4xl font-black text-emerald-800">
            {score}/{total}
          </p>
          <p className="mt-1 text-base text-emerald-700">
            Độ chính xác: {getListeningAccuracyPercent(score, total)}%
            {bandEstimate !== undefined ? ` · Ước tính Band ${bandEstimate}` : ""}
          </p>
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
    </main>
  );
}
