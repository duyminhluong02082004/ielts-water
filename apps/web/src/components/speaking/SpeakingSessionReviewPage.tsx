"use client";

import Link from "next/link";
import { SpeakingAiAssessmentPanel, SpeakingAnswerAiFeedback, useSpeakingAiAssessment } from "./SpeakingAiAssessment";
import { useEffect, useState } from "react";
import { ProductShell } from "../layout/ProductShell";
import { useAccount } from "../auth/AccountProvider";
import {
  getSpeakingMockTest,
  getSpeakingSession,
  getSpeakingTopic,
  type SpeakingQuestion,
  type SpeakingSession,
} from "../../lib/api/speakingClient";
import { RecordingPlayer } from "./RecordingPlayer";
import { PronunciationTranscript } from "./PronunciationTranscript";
import { UsedWordsPanel } from "../vocabulary/in-use/UsedWordsPanel";
import { SampleAnswer } from "./SampleAnswer";
import { SelfReviewForm } from "./SelfReviewForm";
import { SpeakingCueCard } from "./SpeakingCueCard";
import { SpeakingVocabularyList, UsefulExpressions } from "./SpeakingVocabularyList";
import { SpeakingNavLinks, SpeakingPageFrame, SpeakingPageHeader, SpeakingSignInPrompt } from "./SpeakingPageHeader";
import {
  PART_LABELS,
  formatDuration,
  getLessonKindLabel,
  getPartFromLessonId,
  getSpeakingFailureMessage,
  isExaminerLesson,
  mockSlugForLesson,
  practiceHref,
} from "./speakingLabels";

// A follow-up the AI examiner asked (AI-05) is reviewed like a question,
// right after the question it followed — but it has no sample answer.
type ReviewItem = { part: 1 | 2 | 3; question: SpeakingQuestion; followUp?: true };

function followUpQuestion(turn: SpeakingSession["examinerTurns"][number], part: 1 | 2 | 3): SpeakingQuestion {
  return {
    key: turn.key,
    order: 0,
    part,
    questionType: part === 3 ? "DISCUSSION" : "SHORT_ANSWER",
    questionText: turn.questionText,
    cueCardPoints: [],
    cueCardClosing: null,
    followUpQuestions: [],
    discussionFocus: null,
    difficulty: "",
    estimatedBand: "",
    recommendedSeconds: 0,
    preparationSeconds: null,
    sampleAnswer: [],
    vocabulary: [],
  };
}

type LoadState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | {
      kind: "ready";
      session: SpeakingSession;
      title: string;
      items: ReviewItem[];
      usefulExpressions: string[];
    };

export function SpeakingSessionReviewPage({ attemptId }: { attemptId: string }) {
  const { state: account } = useAccount();

  return (
    <ProductShell>
      <SpeakingPageFrame narrow>
        {account.status === "loading" ? <p className="text-sm text-slate-500">Đang tải…</p> : null}
        {account.status === "signed-out" ? (
          <SpeakingSignInPrompt message="Đăng nhập để xem lại phiên luyện Speaking của bạn." />
        ) : null}
        {account.status === "signed-in" ? <Review attemptId={attemptId} /> : null}
      </SpeakingPageFrame>
    </ProductShell>
  );
}

function Review({ attemptId }: { attemptId: string }) {
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const submitted = state.kind === "ready" && state.session.attempt.status === "SUBMITTED";
  const ai = useSpeakingAiAssessment(attemptId, submitted);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const session = await getSpeakingSession(attemptId);
      if (cancelled) return;
      if (!session.ok) {
        setState({ kind: "error", message: getSpeakingFailureMessage(session.failure) });
        return;
      }

      const lessonId = session.data.attempt.lessonId;
      const kind = getPartFromLessonId(lessonId);

      if (kind === "mock") {
        // An examiner session (spk-live-*) is that mock test, plus its follow-ups.
        const test = await getSpeakingMockTest(mockSlugForLesson(lessonId));
        if (cancelled) return;
        if (!test.ok) {
          setState({ kind: "error", message: "Không tìm thấy nội dung của bài thi này." });
          return;
        }
        const scripted: ReviewItem[] = [
          ...test.data.part1Topics.flatMap((topic) => topic.questions.map((question) => ({ part: 1 as const, question }))),
          ...test.data.part2Topic.questions.map((question) => ({ part: 2 as const, question })),
          ...test.data.part3Topic.questions.map((question) => ({ part: 3 as const, question })),
        ];
        const turns = session.data.examinerTurns ?? [];
        const items = scripted.flatMap((item): ReviewItem[] => {
          const turn = turns.find((candidate) => candidate.parentKey === item.question.key);
          return turn ? [item, { part: item.part, question: followUpQuestion(turn, item.part), followUp: true }] : [item];
        });
        setState({
          kind: "ready",
          session: session.data,
          title: test.data.title,
          items,
          usefulExpressions: test.data.part2Topic.usefulExpressions,
        });
        return;
      }

      const topic = await getSpeakingTopic(lessonId);
      if (cancelled) return;
      if (!topic.ok) {
        setState({ kind: "error", message: "Không tìm thấy nội dung của phiên luyện tập này." });
        return;
      }
      setState({
        kind: "ready",
        session: session.data,
        title: topic.data.title,
        items: topic.data.questions.map((question) => ({ part: topic.data.part, question })),
        usefulExpressions: topic.data.usefulExpressions,
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [attemptId]);

  if (state.kind === "loading") return <p className="text-sm text-slate-500">Đang tải phiên luyện tập…</p>;
  if (state.kind === "error") {
    return (
      <div className="space-y-3">
        <p className="text-sm text-rose-700">{state.message}</p>
        <Link href="/speaking/history" className="text-sm font-black text-cyan-700 hover:underline">
          ← Lịch sử Speaking
        </Link>
      </div>
    );
  }

  const { session, title, items } = state;
  const byKey = new Map(session.recordings.map((recording) => [recording.questionKey, recording]));
  const spokenSeconds = session.recordings.reduce((sum, recording) => sum + recording.durationMs, 0) / 1000;
  const lessonId = session.attempt.lessonId;
  const kind = getPartFromLessonId(lessonId);
  const continueHref = isExaminerLesson(lessonId)
    ? `/speaking/examiner/${mockSlugForLesson(lessonId)}`
    : kind === "mock"
      ? `/speaking/mock-test/${lessonId}`
      : practiceHref(kind, lessonId);
  // Scripted questions are numbered; a follow-up keeps its question's number.
  const numbers = items.reduce<number[]>((acc, item) => [...acc, (acc.at(-1) ?? 0) + (item.followUp ? 0 : 1)], []);

  return (
    <div className="space-y-6">
      <Link href="/speaking/history" className="text-sm font-bold text-cyan-700 hover:underline">
        ← Lịch sử Speaking
      </Link>
      <SpeakingPageHeader
        eyebrow={`IELTS Speaking · ${getLessonKindLabel(lessonId)} · Xem lại`}
        title={title}
        actions={<SpeakingNavLinks />}
      />

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Fact label="Bản ghi" value={`${session.recordings.length}/${items.length} câu`} />
        <Fact label="Thời lượng nói" value={formatDuration(spokenSeconds)} />
        <Fact label="Thời gian phiên" value={formatDuration(session.attempt.timeSpentSeconds)} />
        <Fact
          label="Ngày"
          value={new Date(session.attempt.submittedAt ?? session.attempt.startedAt).toLocaleDateString("vi-VN")}
        />
      </dl>

      {session.attempt.status === "IN_PROGRESS" ? (
        <p className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Phiên này chưa hoàn thành.{" "}
          <Link href={continueHref} className="font-black underline">
            Tiếp tục luyện
          </Link>
        </p>
      ) : null}

      {ai.assessment?.aiAvailable ? (
        <SpeakingAiAssessmentPanel
          assessment={ai.assessment}
          requesting={ai.requesting}
          failure={ai.failure}
          onRequest={() => void ai.request()}
        />
      ) : (
        <p className="rounded-2xl bg-slate-100 px-4 py-3 text-sm text-slate-700">
          Speaking chưa có chấm điểm tự động, nên ở đây không có band. Hãy nghe lại, so với câu trả lời mẫu và tự
          đánh giá ở cuối trang.
        </p>
      )}

      {/* VOC-11: saved words used in the spoken answers. */}
      {session.attempt.status === "SUBMITTED" ? <UsedWordsPanel attemptId={session.attempt.id} context="speaking" /> : null}

      <ol className="space-y-5">
        {items.map(({ part, question, followUp }, index) => {
          const recording = byKey.get(question.key);
          const aiFeedback = ai.assessment?.result?.answers.find((answer) => answer.questionKey === question.key);
          return (
            <li key={question.key} className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-black uppercase tracking-[0.18em] text-cyan-700">
                {PART_LABELS[part]} · {followUp ? "Câu hỏi thêm của giám khảo" : `Câu ${numbers[index]}`}
              </p>
              {part === 2 && !followUp ? (
                <SpeakingCueCard question={question} />
              ) : (
                <h2 className="text-xl font-black leading-snug text-slate-950">{question.questionText}</h2>
              )}
              {recording ? (
                <>
                  <RecordingPlayer key={recording.id} src={recording.playbackUrl} durationMs={recording.durationMs} />
                  <PronunciationTranscript key={`p-${recording.id}`} recordingId={recording.id} playbackUrl={recording.playbackUrl} />
                  {aiFeedback ? <SpeakingAnswerAiFeedback feedback={aiFeedback} /> : null}
                </>
              ) : (
                <p className="text-sm italic text-slate-500">Bạn chưa ghi âm câu này.</p>
              )}
              {!followUp ? (
                <details className="group rounded-2xl bg-slate-50 p-3">
                  <summary className="cursor-pointer text-sm font-black text-cyan-700">
                    Câu trả lời mẫu & từ vựng
                  </summary>
                  <div className="mt-3 space-y-3">
                    <SampleAnswer lines={question.sampleAnswer} />
                    <SpeakingVocabularyList items={question.vocabulary} />
                  </div>
                </details>
              ) : null}
            </li>
          );
        })}
      </ol>

      <UsefulExpressions items={state.usefulExpressions} />
      <SelfReviewForm attemptId={session.attempt.id} initial={session.selfReview} />
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <dt className="text-xs font-black uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-1 text-lg font-black text-slate-950">{value}</dd>
    </div>
  );
}
