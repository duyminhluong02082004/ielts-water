"use client";

import type { ReactNode } from "react";
import type {
  AssessmentFailure,
  WritingAssessment,
  WritingCorrection,
  WritingCriterionResult,
} from "../../lib/api/writingAssessmentClient";
import { UpgradePrompt } from "../premium/UpgradePrompt";

/** Rubric criteria as the Writing framework names them (writingRubricFramework.ts). */
export type RubricCriterionName = { id: string; name: string; nameVi: string };

const RESULT_KEY_TO_RUBRIC_ID = {
  taskAchievement: "TASK_ACHIEVEMENT",
  taskResponse: "TASK_RESPONSE",
  coherenceCohesion: "COHERENCE_COHESION",
  lexicalResource: "LEXICAL_RESOURCE",
  grammaticalRangeAccuracy: "GRAMMATICAL_RANGE_ACCURACY",
} as const;

const CORRECTION_TYPE_LABEL: Record<WritingCorrection["type"], string> = {
  grammar: "Ngữ pháp",
  vocabulary: "Từ vựng",
  spelling: "Chính tả",
  punctuation: "Dấu câu",
  cohesion: "Liên kết",
  task: "Yêu cầu đề",
};

const FAILURE_MESSAGE: Record<AssessmentFailure["kind"], string> = {
  not_authenticated: "Bạn cần đăng nhập lại để chấm bài bằng AI.",
  not_found: "Không tìm thấy bài viết này.",
  ai_unavailable: "Chấm bài bằng AI tạm thời chưa sẵn sàng.",
  daily_limit: "Bạn đã dùng hết lượt chấm AI hôm nay. Hãy quay lại vào ngày mai.",
  too_short: "Bài viết quá ngắn để chấm theo tiêu chí IELTS.",
  network: "Không thể kết nối. Hãy thử lại.",
  unexpected: "Đã có lỗi. Hãy thử lại.",
};

function formatBand(band: number): string {
  return band.toFixed(1);
}

type Props = {
  assessment: WritingAssessment;
  requesting: boolean;
  failure: AssessmentFailure | null;
  rubric: RubricCriterionName[];
  onRequest: () => void;
};

/**
 * The AI assessment of one essay: AI-estimated bands per criterion, a task
 * band the backend calculated from them, feedback tied to this essay and
 * corrections quoted from it. Nothing runs until the learner asks.
 */
export function WritingAiAssessment({ assessment, requesting, failure, rubric, onRequest }: Props) {
  const { status, result } = assessment;
  const working = requesting || status === "pending" || status === "processing";

  return (
    <section className="mb-6 rounded-xl border border-cyan-200 bg-white p-5" aria-label="Chấm bài bằng AI">
      <h2 className="text-sm font-semibold text-slate-900">✨ Chấm bài bằng AI</h2>

      {status === "completed" && result ? (
        <CompletedAssessment result={result} rubric={rubric} />
      ) : (
        <div className="mt-2">
          {!assessment.assessable ? (
            <p className="text-sm text-slate-600">Bài viết quá ngắn để chấm theo tiêu chí IELTS (cần ít nhất 40 từ).</p>
          ) : working ? (
            <p className="inline-flex items-center gap-2 rounded-xl bg-cyan-50 px-4 py-3 text-sm font-bold text-cyan-800" role="status">
              <span className="h-3 w-3 animate-spin rounded-full border-2 border-cyan-700 border-t-transparent motion-reduce:animate-none" aria-hidden />
              AI đang chấm bài của bạn… thường mất dưới một phút.
            </p>
          ) : (
            <>
              <p className="text-sm leading-relaxed text-slate-600">
                AI chấm bài theo bốn tiêu chí IELTS, ước tính band từng tiêu chí và chỉ ra lỗi cụ thể ngay trong bài của bạn.
              </p>
              {status === "failed" ? <p className="mt-2 text-sm text-rose-700">AI chưa chấm được bài này.</p> : null}
              <button
                type="button"
                onClick={onRequest}
                className="mt-3 min-h-10 rounded-lg bg-cyan-700 px-4 py-2 text-sm font-semibold text-white hover:bg-cyan-800"
              >
                {status === "failed" ? "Thử chấm lại" : "Chấm bài bằng AI"}
              </button>
              <p className="mt-2 text-xs text-slate-400">
                Khi bấm chấm, bài viết của bạn được gửi tới dịch vụ AI (Google Gemini) để đánh giá.
              </p>
            </>
          )}
          {failure ? <p className="mt-2 text-sm text-rose-700">{FAILURE_MESSAGE[failure.kind]}</p> : null}
          {failure?.kind === "daily_limit" ? <UpgradePrompt feature="WRITING_ASSESSMENT" /> : null}
        </div>
      )}
    </section>
  );
}

function CompletedAssessment({ result, rubric }: { result: NonNullable<WritingAssessment["result"]>; rubric: RubricCriterionName[] }) {
  const criteria = (Object.keys(RESULT_KEY_TO_RUBRIC_ID) as (keyof typeof RESULT_KEY_TO_RUBRIC_ID)[])
    .map((key) => ({ key, value: result.criteria[key], rubric: rubric.find((entry) => entry.id === RESULT_KEY_TO_RUBRIC_ID[key]) }))
    .filter((entry): entry is { key: keyof typeof RESULT_KEY_TO_RUBRIC_ID; value: WritingCriterionResult; rubric: RubricCriterionName | undefined } =>
      Boolean(entry.value),
    );

  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center gap-4 rounded-xl bg-cyan-50 p-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-cyan-800">Band ước tính</p>
          <p className="text-4xl font-black text-cyan-900">{formatBand(result.estimatedTaskBand)}</p>
        </div>
        <p className="min-w-[14rem] flex-1 text-sm leading-relaxed text-slate-700">{result.summary}</p>
      </div>
      <p className="mt-2 text-xs text-slate-500">
        Band do AI ước tính để bạn tham khảo, không phải điểm IELTS chính thức. Band của bài là trung bình bốn tiêu chí, làm tròn xuống
        nửa band. Số từ ({result.wordCount}/{result.minimumWords}) do hệ thống đếm.
      </p>

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {criteria.map(({ key, value, rubric: name }) => (
          <details key={key} className="rounded-lg border border-slate-200 bg-slate-50/60 p-4" open>
            <summary className="flex cursor-pointer items-baseline justify-between gap-3 text-sm font-medium text-slate-900">
              <span>
                {name?.nameVi ?? key} <span className="font-normal text-slate-500">({name?.name ?? key})</span>
              </span>
              <span className="shrink-0 rounded-full bg-white px-2.5 py-0.5 text-sm font-bold text-cyan-800 ring-1 ring-cyan-200">
                {formatBand(value.band)}
              </span>
            </summary>
            <FeedbackList title="Điểm tốt" items={value.strengths} tone="good" />
            <FeedbackList title="Cần cải thiện" items={value.weaknesses} tone="bad" />
            <FeedbackList title="Cách nâng band" items={value.improvements} tone="tip" />
          </details>
        ))}
      </div>

      {result.priorityImprovements.length > 0 ? (
        <div className="mt-4">
          <h3 className="text-sm font-semibold text-slate-900">Ưu tiên sửa trước</h3>
          <ol className="mt-2 space-y-1.5">
            {result.priorityImprovements.map((item, index) => (
              <li key={index} className="flex gap-2 text-sm leading-relaxed text-slate-700">
                <span className="font-bold text-cyan-800">{index + 1}.</span>
                <span>{item}</span>
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      {result.languageCorrections.length > 0 ? (
        <div className="mt-4">
          <h3 className="text-sm font-semibold text-slate-900">Lỗi cụ thể trong bài ({result.languageCorrections.length})</h3>
          <p className="mt-1 text-xs text-slate-500">Các chỗ này cũng được gạch chân trong phần “Bài viết của bạn”.</p>
          <ol className="mt-2 space-y-2">
            {result.languageCorrections.map((correction, index) => (
              <li key={index} id={`writing-correction-${index + 1}`} className="scroll-mt-4 rounded-lg border border-slate-200 p-3">
                <p className="text-xs font-semibold text-slate-500">
                  {index + 1}. {CORRECTION_TYPE_LABEL[correction.type]} · {correction.issue}
                </p>
                <p className="mt-1 text-sm leading-relaxed">
                  <span className="text-rose-700 line-through decoration-rose-400">{correction.original}</span>
                  <span className="mx-2 text-slate-400" aria-hidden>
                    →
                  </span>
                  <span className="font-medium text-emerald-700">{correction.correction}</span>
                </p>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">{correction.explanation}</p>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </div>
  );
}

function FeedbackList({ title, items, tone }: { title: string; items: string[]; tone: "good" | "bad" | "tip" }) {
  if (items.length === 0) return null;
  const marker = tone === "good" ? "+" : tone === "bad" ? "–" : "→";
  const color = tone === "good" ? "text-emerald-600" : tone === "bad" ? "text-rose-600" : "text-cyan-700";
  return (
    <div className="mt-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</p>
      <ul className="mt-1 space-y-1">
        {items.map((item, index) => (
          <li key={index} className="flex gap-2 text-sm leading-relaxed text-slate-700">
            <span aria-hidden className={`font-bold ${color}`}>
              {marker}
            </span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * One essay paragraph with each AI correction's quoted text underlined, so
 * the learner sees the mistake where they made it. Matching is
 * case-insensitive and takes each correction's first unclaimed occurrence.
 */
export function EssayParagraphWithCorrections({ text, corrections }: { text: string; corrections: WritingCorrection[] }): ReactNode {
  const lower = text.toLowerCase();
  const spans: { start: number; end: number; index: number }[] = [];
  corrections.forEach((correction, index) => {
    const needle = correction.original.toLowerCase();
    let from = 0;
    while (needle && from <= lower.length) {
      const start = lower.indexOf(needle, from);
      if (start < 0) return;
      const end = start + needle.length;
      if (!spans.some((span) => start < span.end && end > span.start)) {
        spans.push({ start, end, index });
        return;
      }
      from = start + 1;
    }
  });
  spans.sort((a, b) => a.start - b.start);

  const nodes: ReactNode[] = [];
  let cursor = 0;
  for (const span of spans) {
    if (span.start > cursor) nodes.push(text.slice(cursor, span.start));
    const correction = corrections[span.index];
    nodes.push(
      <a
        key={span.start}
        href={`#writing-correction-${span.index + 1}`}
        title={`${correction.issue}: ${correction.correction}`}
        className="rounded-sm bg-rose-50 text-inherit underline decoration-rose-400 decoration-wavy underline-offset-4"
      >
        {text.slice(span.start, span.end)}
        <sup className="ml-0.5 text-[10px] font-bold text-rose-600">{span.index + 1}</sup>
      </a>,
    );
    cursor = span.end;
  }
  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes;
}
