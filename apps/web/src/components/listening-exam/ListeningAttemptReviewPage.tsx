"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { BrandHomeLink } from "../layout/BrandHomeLink";
import { useAccount } from "../auth/AccountProvider";
import { getListeningTest } from "../../lib/api/listeningContentClient";
import { getAttempt, type AttemptFailure, type AttemptResource } from "../../lib/api/attemptsClient";
import { buildListeningHistoricalAnswerResultsByQuestionId } from "../../lib/listening-exam/answerHistoricalResolution";
import { getListeningAccuracyPercent } from "../../lib/listening-exam/listeningBandScore";
import { resolveListeningRun } from "../../lib/listening-study/listeningTestResolver";
import { useSectionPlayback } from "../../lib/listening-exam/useSectionPlayback";
import { ListeningTranscriptPanel } from "./ListeningTranscriptPanel";
import { ListeningAudioPlayer } from "./ListeningAudioPlayer";
import { ListeningAiExplanation } from "./ListeningAiExplanation";
import {
  listListeningExplanations,
  requestListeningExplanation,
  type ExplanationFailure,
  type ListeningExplanation,
} from "../../lib/api/listeningExplanationsClient";
import type { ListeningTest } from "../../types/listening.types";

type ListeningAttemptReviewPageProps = {
  testId: string;
  attemptId: string;
};

type ContentState =
  | { kind: "loading" }
  | { kind: "not_found" }
  | { kind: "ready"; test: ListeningTest };

type AttemptState =
  | { kind: "loading" }
  | { kind: "failed"; failure: AttemptFailure }
  | { kind: "mismatch" }
  | { kind: "ready"; attempt: AttemptResource };

/** Parses the section number back out of an Attempt's lessonId, if this
 * attempt was a single-section practice run rather than the full Mock
 * Test — see ListeningExamPage's `contentRef` construction. */
function parseSectionNumber(lessonId: string, testSlug: string): number | undefined {
  const prefix = `${testSlug}:section-`;
  if (!lessonId.startsWith(prefix)) return undefined;

  const parsed = Number(lessonId.slice(prefix.length));
  return Number.isFinite(parsed) ? parsed : undefined;
}

/**
 * A deliberately smaller Attempt Review than Reading's: score header
 * (+ per-section breakdown and band for a full Mock Test), per-question
 * breakdown (historically resolved, see answerHistoricalResolution.ts —
 * never recomputed against content that may have changed since), the full
 * transcript per section, and the test's vocabulary list. No evidence
 * linking, no saved-vocabulary bridge, no annotations — Listening's data
 * model has no paragraphs/evidence quotes to hang those on, and saving a
 * word into the learner's own account lexicon is a separate, not-yet-built
 * feature (Reading's own vocabulary save isn't wired to the backend either
 * yet) — this shows the test's vocabulary, it doesn't save it.
 */
export function ListeningAttemptReviewPage({ testId, attemptId }: ListeningAttemptReviewPageProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const justSubmitted = searchParams.get("justSubmitted") === "1";
  const autoSubmittedByTimer = searchParams.get("autoSubmitted") === "1";
  const { state: accountState } = useAccount();

  const [contentState, setContentState] = useState<ContentState>({ kind: "loading" });
  const [attemptState, setAttemptState] = useState<AttemptState>({ kind: "loading" });
  // AI explanations of wrong answers — only read here; generated on request.
  const [aiAvailable, setAiAvailable] = useState(false);
  const [explanations, setExplanations] = useState<Record<number, ListeningExplanation>>({});
  const [requesting, setRequesting] = useState<Record<number, boolean>>({});
  const [explanationFailures, setExplanationFailures] = useState<Record<number, ExplanationFailure>>({});
  const [pollTick, setPollTick] = useState(0);
  const seekers = useRef(new Map<number, (segmentOrder: number) => void>());
  const readyAttemptId = attemptState.kind === "ready" ? attemptState.attempt.id : null;

  useEffect(() => {
    let cancelled = false;

    void getListeningTest(testId).then((result) => {
      if (cancelled) return;
      setContentState(result.ok ? { kind: "ready", test: result.test } : { kind: "not_found" });
    });

    return () => {
      cancelled = true;
    };
  }, [testId]);

  useEffect(() => {
    if (accountState.status !== "signed-in") return;

    let cancelled = false;

    void getAttempt(attemptId).then((result) => {
      if (cancelled) return;

      if (!result.ok) {
        setAttemptState({ kind: "failed", failure: result.failure });
        return;
      }

      const attempt = result.attempt;
      const matches =
        attempt.skill === "LISTENING" && attempt.contentRef.lessonId.startsWith(testId) && attempt.status === "SUBMITTED";

      setAttemptState(matches ? { kind: "ready", attempt } : { kind: "mismatch" });
    });

    return () => {
      cancelled = true;
    };
  }, [accountState.status, attemptId, testId]);

  useEffect(() => {
    if (!readyAttemptId) return;
    let cancelled = false;
    void listListeningExplanations(readyAttemptId).then((result) => {
      if (cancelled || !result.ok) return;
      setAiAvailable(result.data.aiAvailable);
      setExplanations(Object.fromEntries(result.data.items.map((item) => [item.questionNumber, item])));
    });
    return () => {
      cancelled = true;
    };
  }, [readyAttemptId, pollTick]);

  // While anything is being generated, re-read every 2.5s until it settles.
  const generating = Object.values(explanations).some((item) => item.status === "pending" || item.status === "processing");
  useEffect(() => {
    if (!generating) return;
    const timer = setTimeout(() => setPollTick((tick) => tick + 1), 2500);
    return () => clearTimeout(timer);
  }, [generating, pollTick]);

  const requestExplanation = useCallback(
    async (questionNumber: number) => {
      if (!readyAttemptId) return;
      setRequesting((current) => ({ ...current, [questionNumber]: true }));
      setExplanationFailures((current) => {
        const next = { ...current };
        delete next[questionNumber];
        return next;
      });
      const result = await requestListeningExplanation(readyAttemptId, questionNumber);
      setRequesting((current) => ({ ...current, [questionNumber]: false }));
      if (result.ok) setExplanations((current) => ({ ...current, [questionNumber]: result.data }));
      else setExplanationFailures((current) => ({ ...current, [questionNumber]: result.failure }));
    },
    [readyAttemptId],
  );

  const registerSeek = useCallback((sectionNumber: number, seek: ((segmentOrder: number) => void) | null) => {
    if (seek) seekers.current.set(sectionNumber, seek);
    else seekers.current.delete(sectionNumber);
  }, []);

  const listenToEvidence = useCallback((sectionNumber: number, segmentOrder: number) => {
    document.getElementById(`listening-review-transcript-${sectionNumber}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    seekers.current.get(sectionNumber)?.(segmentOrder);
  }, []);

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

  // Signed out: nothing is loading, ask them to sign in (the attempt is never requested).
  if (accountState.status === "signed-out") {
    return (
      <main className="mx-auto min-h-screen max-w-6xl px-4 py-8">
        {kicker}
        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-sm text-slate-700">Bạn cần đăng nhập để xem kết quả đã lưu của bài nghe này.</p>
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

  if (contentState.kind === "loading" || accountState.status === "loading" || attemptState.kind === "loading") {
    return (
      <main className="mx-auto min-h-screen max-w-6xl px-4 py-8">
        {kicker}
        <p className="mt-6 text-sm text-slate-500">Đang tải…</p>
      </main>
    );
  }

  if (contentState.kind === "not_found") {
    return (
      <main className="mx-auto min-h-screen max-w-6xl px-4 py-8">
        {kicker}
        <p className="mt-6 text-sm text-slate-600">Không tìm thấy bài nghe này.</p>
      </main>
    );
  }

  if (attemptState.kind === "failed" || attemptState.kind === "mismatch") {
    const message =
      attemptState.kind === "failed" && attemptState.failure.kind === "not_found"
        ? "Không tìm thấy bài làm này — có thể đường dẫn không còn đúng."
        : attemptState.kind === "failed" && attemptState.failure.kind === "network"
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

  const test = contentState.test;
  const attempt = attemptState.attempt;
  const sectionNumber = parseSectionNumber(attempt.contentRef.lessonId, test.slug);
  const run = resolveListeningRun(test, sectionNumber);

  const score = attempt.score ?? 0;
  const maxScore = attempt.maxScore ?? run.totalQuestions;
  const accuracyPercent = getListeningAccuracyPercent(score, maxScore);

  const liveCorrectAnswerById = Object.fromEntries(
    run.questions.map((question) => [question.questionNumber, question.correctAnswer]),
  );
  const resultsByQuestionNumber = buildListeningHistoricalAnswerResultsByQuestionId({
    responses: attempt.responses,
    liveCorrectAnswerById,
  });

  const sectionScores =
    run.mode === "FULL_TEST"
      ? run.sections.map((section) => {
          const questionNumbers = new Set(section.questions.map((question) => question.questionNumber));
          const sectionResponses = attempt.responses.filter(
            (response) => response.questionNumber !== null && questionNumbers.has(response.questionNumber),
          );
          const correct = sectionResponses.filter((response) => response.isCorrect).length;
          return { sectionNumber: section.sectionNumber, correct, total: section.questions.length };
        })
      : null;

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

      <h1 className="mt-2 text-3xl font-black text-slate-950 md:text-4xl">{test.title}</h1>
      {sectionNumber ? (
        <p className="mt-1 text-base text-slate-600">Phần {sectionNumber}</p>
      ) : (
        <p className="mt-1 text-base text-slate-600">Mock Test — cả 4 phần</p>
      )}

      <section className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center">
        <p className="text-4xl font-black text-emerald-800">
          {score}/{maxScore}
        </p>
        <p className="mt-1 text-base text-emerald-700">
          Độ chính xác: {accuracyPercent}%
          {attempt.bandEstimate !== null ? ` · Ước tính Band ${attempt.bandEstimate}` : ""}
        </p>
      </section>

      {sectionScores ? (
        <section className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {sectionScores.map((row) => (
            <div key={row.sectionNumber} className="rounded-xl border border-slate-200 bg-white p-3 text-center">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Phần {row.sectionNumber}</p>
              <p className="mt-1 text-lg font-black text-slate-900">
                {row.correct}/{row.total}
              </p>
            </div>
          ))}
        </section>
      ) : null}

      <section className="mt-6 space-y-3">
        {run.questions.map((question) => {
          const response = attempt.responses.find((candidate) => candidate.questionNumber === question.questionNumber);
          const result = resultsByQuestionNumber[question.questionNumber];
          const explanation = explanations[question.questionNumber];
          const questionSection = run.sections.find((section) =>
            section.questions.some((candidate) => candidate.questionNumber === question.questionNumber),
          );

          return (
            <div
              key={question.id}
              className={`rounded-2xl border p-5 md:p-6 ${
                result?.isCorrect ? "border-emerald-200 bg-emerald-50" : "border-rose-200 bg-rose-50"
              }`}
            >
              <p className="text-base font-bold text-slate-900 md:text-lg">
                Câu {question.questionNumber}. {question.kind === "options" ? question.questionText : question.prompt}
              </p>
              <p className="mt-2 text-sm leading-6 text-slate-700">
                Bạn trả lời: <span className="font-bold">{response?.userAnswer || "(bỏ trống)"}</span>
              </p>
              {!result?.isCorrect ? (
                <p className="text-sm leading-6 text-slate-700">
                  Đáp án đúng:{" "}
                  <span className="font-bold">{result?.correctAnswerDisplay ?? question.correctAnswer}</span>
                </p>
              ) : null}
              <p className="mt-1 text-sm font-bold text-slate-500">{result?.isCorrect ? "Đúng" : "Sai"}</p>
              <p className="mt-1 text-sm leading-6 text-slate-600">{question.explanation}</p>
              {aiAvailable && explanation && !result?.isCorrect && questionSection ? (
                <ListeningAiExplanation
                  explanation={explanation}
                  requesting={Boolean(requesting[question.questionNumber])}
                  failure={explanationFailures[question.questionNumber] ?? null}
                  hasRealAudio={Boolean(questionSection.audioUrl)}
                  onRequest={() => void requestExplanation(question.questionNumber)}
                  onListen={(segmentOrder) => listenToEvidence(questionSection.sectionNumber, segmentOrder)}
                />
              ) : null}
            </div>
          );
        })}
      </section>

      {run.sections.map((section) => (
        <ListeningReviewTranscriptSection key={section.id} section={section} registerSeek={registerSeek} />
      ))}

      {test.vocabulary.length > 0 ? (
        <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 md:p-6">
          <p className="text-xs font-black uppercase tracking-[0.16em] text-slate-400">Từ vựng trong bài</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {test.vocabulary.map((entry) => (
              <div key={entry.id} className="rounded-xl border border-slate-200 p-4">
                <p className="text-base font-bold text-slate-900">
                  {entry.term}
                  {entry.ipa ? <span className="ml-2 font-normal text-slate-400">{entry.ipa}</span> : null}
                </p>
                <p className="mt-1 text-sm text-slate-700">{entry.meaning}</p>
                {entry.example ? (
                  <p className="mt-1 text-sm italic text-slate-500">&ldquo;{entry.example}&rdquo;</p>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}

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

function ListeningReviewTranscriptSection({
  section,
  registerSeek,
}: {
  section: ListeningTest["sections"][number];
  registerSeek: (sectionNumber: number, seek: ((segmentOrder: number) => void) | null) => void;
}) {
  const [playback, audioRef] = useSectionPlayback(section);
  const { seekToSegment } = playback;

  // Lets an AI evidence quote play its own transcript segment in this player.
  useEffect(() => {
    registerSeek(section.sectionNumber, (segmentOrder) => {
      const index = section.transcript.findIndex((segment) => segment.order === segmentOrder);
      if (index >= 0) seekToSegment(index);
    });
    return () => registerSeek(section.sectionNumber, null);
  }, [registerSeek, section.sectionNumber, section.transcript, seekToSegment]);

  return (
    <section
      id={`listening-review-transcript-${section.sectionNumber}`}
      className="mt-8 scroll-mt-4 rounded-2xl border border-slate-200 bg-white p-5 md:p-6"
    >
      <p className="text-xs font-black uppercase tracking-[0.16em] text-slate-400">
        Lời thoại đầy đủ{section.title ? ` — Phần ${section.sectionNumber}` : ""}
      </p>
      <div className="mt-3">
        <ListeningAudioPlayer section={section} playback={playback} audioRef={audioRef} />
      </div>
      <div className="mt-4">
        <ListeningTranscriptPanel section={section} playback={playback} />
      </div>
    </section>
  );
}
