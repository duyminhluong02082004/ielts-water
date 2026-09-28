"use client";

import { useState } from "react";
import { BrandHomeLink } from "../layout/BrandHomeLink";
import { useScriptPlayback } from "../../lib/listening-exam/useScriptPlayback";
import { buildListeningAttemptResponses, calculateListeningScore } from "../../lib/listening-exam/scoring";
import { ListeningMultipleChoiceQuestion } from "./ListeningMultipleChoiceQuestion";
import { ListeningShortAnswerQuestion } from "./ListeningShortAnswerQuestion";
import type { ListeningLessonData } from "../../data/listening/listening-lessons";
import type { AttemptResponse } from "../../types/learning.types";

type ListeningExamPageProps = {
  lesson: ListeningLessonData;
};

/**
 * First Listening pass — deliberately minimal, one mode, no timer, no
 * persistence (in-memory only; a page refresh loses progress, same as
 * Reading before its own draft storage existed). Proves: authored script
 * data -> browser-synthesised audio (useScriptPlayback, no TTS vendor) ->
 * question UI -> scored submit -> transcript reveal, end to end for one
 * demo lesson. `AttemptResponse`/scoring reuse the same skill-agnostic
 * shape (types/learning.types.ts) Reading already populates with
 * `skill: "READING"`, so wiring this to the real Attempts API later is a
 * persistence change, not a rebuild of this page.
 */
export function ListeningExamPage({ lesson }: ListeningExamPageProps) {
  const playback = useScriptPlayback(lesson.script);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [submitted, setSubmitted] = useState(false);
  const [responses, setResponses] = useState<AttemptResponse[] | null>(null);

  function handleAnswerChange(questionId: number, value: string) {
    setAnswers((previous) => ({ ...previous, [questionId]: value }));
  }

  function handleSubmit() {
    const attemptId = `listening-demo-${Date.now()}`;
    const builtResponses = buildListeningAttemptResponses({
      questions: [...lesson.questions],
      answers,
      attemptId,
    });

    setResponses(builtResponses);
    setSubmitted(true);
    playback.stop();
  }

  function handleRetry() {
    setAnswers({});
    setResponses(null);
    setSubmitted(false);
  }

  const score = responses ? calculateListeningScore(responses) : 0;
  const total = lesson.questions.length;
  const answeredCount = Object.values(answers).filter((value) => value.trim()).length;

  return (
    <main className="mx-auto min-h-screen max-w-3xl px-4 py-8">
      <p className="text-xs font-black uppercase tracking-[0.2em] text-cyan-700">
        <BrandHomeLink className="hover:underline" /> · Listening
      </p>

      <h1 className="mt-2 text-2xl font-black text-slate-950">{lesson.title}</h1>
      <p className="mt-1 text-sm text-slate-600">{lesson.subtitle}</p>

      <div className="mt-3 flex flex-wrap gap-2">
        {lesson.topic ? (
          <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">
            {lesson.topic}
          </span>
        ) : null}
        {lesson.difficulty ? (
          <span className="rounded-full bg-cyan-50 px-3 py-1 text-xs font-bold text-cyan-700">
            {lesson.difficulty}
          </span>
        ) : null}
        {lesson.source ? (
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">
            {lesson.source}
          </span>
        ) : null}
      </div>

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <p className="text-xs font-black uppercase tracking-[0.16em] text-slate-400">Bài nghe</p>

        {playback.status === "unsupported" ? (
          <p className="mt-2 text-sm text-rose-700">
            Trình duyệt này không hỗ trợ đọc văn bản thành giọng nói. Hãy thử Chrome hoặc Edge trên máy tính.
          </p>
        ) : (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            {playback.status === "idle" || playback.status === "finished" ? (
              <button
                type="button"
                onClick={playback.playFromStart}
                className="rounded-xl bg-cyan-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-cyan-800"
              >
                ▶ Phát từ đầu
              </button>
            ) : null}

            {playback.status === "playing" ? (
              <button
                type="button"
                onClick={playback.pause}
                className="rounded-xl bg-slate-800 px-5 py-2.5 text-sm font-bold text-white hover:bg-slate-900"
              >
                ⏸ Tạm dừng
              </button>
            ) : null}

            {playback.status === "paused" ? (
              <button
                type="button"
                onClick={playback.resume}
                className="rounded-xl bg-cyan-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-cyan-800"
              >
                ▶ Tiếp tục
              </button>
            ) : null}

            {playback.status === "playing" || playback.status === "paused" ? (
              <button
                type="button"
                onClick={playback.playFromStart}
                className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50"
              >
                ↺ Phát lại từ đầu
              </button>
            ) : null}

            <span className="text-xs text-slate-500">
              {playback.status === "playing"
                ? "Đang phát…"
                : playback.status === "paused"
                  ? "Đã tạm dừng"
                  : playback.status === "finished"
                    ? "Đã phát xong"
                    : "Chưa phát"}
            </span>
          </div>
        )}

        <p className="mt-3 text-xs text-slate-500">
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
                  className={`mt-1 rounded-xl px-4 py-2 text-xs leading-5 ${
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
          <p className="text-sm text-slate-600">
            Đã trả lời {answeredCount}/{total} câu.
          </p>
          <button
            type="button"
            onClick={handleSubmit}
            className="rounded-xl bg-emerald-600 px-6 py-3 text-sm font-black text-white hover:bg-emerald-700"
          >
            Nộp bài
          </button>
        </div>
      ) : (
        <div className="sticky bottom-4 mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center shadow-lg">
          <p className="text-3xl font-black text-emerald-800">
            {score}/{total}
          </p>
          <p className="mt-1 text-sm text-emerald-700">Điểm bài nghe của bạn.</p>
          <button
            type="button"
            onClick={handleRetry}
            className="mt-3 rounded-xl border border-emerald-300 bg-white px-5 py-2.5 text-sm font-bold text-emerald-800 hover:bg-emerald-50"
          >
            Làm lại
          </button>
        </div>
      )}

      {submitted ? (
        <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-black uppercase tracking-[0.16em] text-slate-400">Lời thoại đầy đủ</p>
          <div className="mt-3 space-y-2 text-sm leading-6 text-slate-700">
            {lesson.script.map((line, index) => (
              <p key={index}>
                {line.speaker ? <span className="font-bold text-slate-900">{line.speaker}: </span> : null}
                {line.text}
              </p>
            ))}
          </div>
        </section>
      ) : null}
    </main>
  );
}
