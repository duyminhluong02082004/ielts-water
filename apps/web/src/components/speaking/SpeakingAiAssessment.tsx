"use client";

import { useEffect, useState } from "react";
import {
  getSpeakingAiAssessment,
  requestSpeakingAiAssessment,
  type SpeakingAiAssessment,
  type SpeakingAiFailure,
  type SpeakingAnswerFeedback,
  type SpeakingCriterion,
} from "../../lib/api/speakingAiClient";
import { UpgradePrompt } from "../premium/UpgradePrompt";

const CRITERION_NAMES = {
  fluencyCoherence: { name: "Fluency & Coherence", nameVi: "Trôi chảy và mạch lạc" },
  lexicalResource: { name: "Lexical Resource", nameVi: "Vốn từ vựng" },
  grammaticalRange: { name: "Grammatical Range & Accuracy", nameVi: "Ngữ pháp: đa dạng và chính xác" },
} as const;

const FAILURE_TEXT: Record<SpeakingAiFailure, string> = {
  not_authenticated: "Bạn cần đăng nhập lại để chấm bằng AI.",
  ai_unavailable: "Chấm Speaking bằng AI tạm thời chưa sẵn sàng.",
  daily_limit: "Bạn đã dùng hết lượt chấm AI hôm nay. Hãy quay lại vào ngày mai.",
  waiting: "Transcript của các bản ghi vẫn đang được tạo. Đợi một chút rồi thử lại.",
  no_speech: "Chưa có đủ lời nói trong các bản ghi để chấm.",
  network: "Không thể kết nối. Hãy thử lại.",
  unexpected: "Đã có lỗi. Hãy thử lại.",
};

/**
 * Loads the session's AI assessment once, re-reading while transcripts or the
 * assessment are being made. The AI only runs when the learner asks.
 */
export function useSpeakingAiAssessment(attemptId: string, enabled: boolean) {
  const [assessment, setAssessment] = useState<SpeakingAiAssessment | null>(null);
  const [requesting, setRequesting] = useState(false);
  const [failure, setFailure] = useState<SpeakingAiFailure | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void getSpeakingAiAssessment(attemptId).then((result) => {
      if (!cancelled && result.ok) setAssessment(result.data);
    });
    return () => {
      cancelled = true;
    };
  }, [attemptId, enabled, tick]);

  const busy = assessment?.readiness === "waiting" || assessment?.status === "pending" || assessment?.status === "processing";
  useEffect(() => {
    if (!busy) return;
    const timer = setTimeout(() => setTick((value) => value + 1), 3000);
    return () => clearTimeout(timer);
  }, [busy, tick]);

  async function request() {
    setRequesting(true);
    setFailure(null);
    const result = await requestSpeakingAiAssessment(attemptId);
    setRequesting(false);
    if (result.ok) setAssessment(result.data);
    else setFailure(result.failure);
  }

  return { assessment, requesting, failure, request };
}

export function SpeakingAiAssessmentPanel({
  assessment,
  requesting,
  failure,
  onRequest,
}: {
  assessment: SpeakingAiAssessment;
  requesting: boolean;
  failure: SpeakingAiFailure | null;
  onRequest: () => void;
}) {
  const { status, result, readiness } = assessment;
  const working = requesting || status === "pending" || status === "processing";

  return (
    <section className="rounded-3xl border border-cyan-200 bg-white p-5 shadow-sm" aria-label="Chấm Speaking bằng AI">
      <h2 className="text-lg font-black text-slate-950">✨ Chấm Speaking bằng AI</h2>

      {status === "completed" && result ? (
        <div className="mt-3 space-y-4">
          <p className="rounded-2xl bg-cyan-50 p-4 text-sm leading-6 text-slate-700">{result.summary}</p>
          <div className="grid gap-3 md:grid-cols-3">
            {(Object.keys(CRITERION_NAMES) as (keyof typeof CRITERION_NAMES)[]).map((key) => (
              <CriterionCard key={key} name={CRITERION_NAMES[key]} value={result.criteria[key]} />
            ))}
          </div>
          <div className="rounded-2xl border border-slate-200 p-4">
            <p className="text-sm font-black text-slate-900">
              Phát âm <span className="font-normal text-slate-500">(Pronunciation)</span>
            </p>
            <p className="mt-1 text-sm text-slate-600">
              Không có band: phát âm cần được nghe, không chấm được từ chữ, và điểm của công cụ phát âm không phải band IELTS. Xem
              phân tích từng từ dưới mỗi câu.
            </p>
            {result.pronunciationAdvice.length ? (
              <ul className="mt-2 space-y-1">
                {result.pronunciationAdvice.map((item, index) => (
                  <li key={index} className="flex gap-2 text-sm leading-6 text-slate-700">
                    <span aria-hidden className="font-bold text-cyan-700">
                      →
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          {result.priorityImprovements.length ? (
            <div>
              <p className="text-sm font-black text-slate-900">Ưu tiên luyện trước</p>
              <ol className="mt-1 space-y-1">
                {result.priorityImprovements.map((item, index) => (
                  <li key={index} className="flex gap-2 text-sm leading-6 text-slate-700">
                    <span className="font-bold text-cyan-700">{index + 1}.</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ol>
            </div>
          ) : null}
          <p className="text-xs text-slate-500">
            Band do AI ước tính từ transcript của chính bạn, để tham khảo — không phải điểm IELTS chính thức, và không có band tổng
            vì thiếu tiêu chí Phát âm. Nhận xét chi tiết từng câu nằm trong mỗi câu bên dưới.
          </p>
        </div>
      ) : (
        <div className="mt-2 space-y-2">
          {readiness === "waiting" ? (
            <p className="text-sm text-slate-600" role="status">
              Đang tạo transcript từ bản ghi của bạn… AI chấm được ngay sau khi xong.
            </p>
          ) : readiness === "no_speech" ? (
            <p className="text-sm text-slate-600">Chưa có đủ lời nói trong các bản ghi để chấm bằng AI.</p>
          ) : working ? (
            <p className="inline-flex items-center gap-2 rounded-xl bg-cyan-50 px-4 py-3 text-sm font-bold text-cyan-800" role="status">
              <span className="h-3 w-3 animate-spin rounded-full border-2 border-cyan-700 border-t-transparent motion-reduce:animate-none" aria-hidden />
              AI đang nghe lại transcript và chấm bài của bạn…
            </p>
          ) : (
            <>
              <p className="text-sm leading-6 text-slate-600">
                AI đọc transcript những gì bạn đã nói (không phải câu trả lời mẫu), ước tính band Fluency, Lexical Resource và
                Grammar, chỉ ra lỗi cụ thể và gợi ý cách nói tự nhiên hơn cho từng câu.
              </p>
              {status === "failed" ? <p className="text-sm text-rose-700">AI chưa chấm được phiên này.</p> : null}
              <button
                type="button"
                onClick={onRequest}
                className="min-h-10 rounded-xl bg-cyan-700 px-4 py-2 text-sm font-black text-white hover:bg-cyan-800"
              >
                {status === "failed" ? "Thử chấm lại" : "Chấm Speaking bằng AI"}
              </button>
              <p className="text-xs text-slate-400">Khi bấm chấm, transcript các câu trả lời được gửi tới dịch vụ AI (Google Gemini).</p>
            </>
          )}
          {failure ? <p className="text-sm text-rose-700">{FAILURE_TEXT[failure]}</p> : null}
          {failure === "daily_limit" ? <UpgradePrompt feature="SPEAKING_ASSESSMENT" /> : null}
        </div>
      )}
    </section>
  );
}

function CriterionCard({ name, value }: { name: { name: string; nameVi: string }; value: SpeakingCriterion }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-sm font-black text-slate-900">
          {name.nameVi} <span className="block text-xs font-normal text-slate-500">{name.name}</span>
        </p>
        <span className="shrink-0 rounded-full bg-white px-2.5 py-0.5 text-sm font-black text-cyan-800 ring-1 ring-cyan-200">
          {value.band.toFixed(1)}
        </span>
      </div>
      <List items={value.strengths} marker="+" color="text-emerald-600" />
      <List items={value.weaknesses} marker="–" color="text-rose-600" />
      <List items={value.improvements} marker="→" color="text-cyan-700" />
    </div>
  );
}

function List({ items, marker, color }: { items: string[]; marker: string; color: string }) {
  if (!items.length) return null;
  return (
    <ul className="mt-2 space-y-1">
      {items.map((item, index) => (
        <li key={index} className="flex gap-2 text-sm leading-6 text-slate-700">
          <span aria-hidden className={`font-bold ${color}`}>
            {marker}
          </span>
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

const RELEVANCE: Record<SpeakingAnswerFeedback["relevance"], { label: string; className: string }> = {
  ON_TOPIC: { label: "Đúng trọng tâm", className: "bg-emerald-100 text-emerald-800" },
  PARTLY: { label: "Đúng một phần", className: "bg-amber-100 text-amber-800" },
  OFF_TOPIC: { label: "Lạc đề", className: "bg-rose-100 text-rose-800" },
};

/** AI feedback on one recorded answer, shown inside that question's card. */
export function SpeakingAnswerAiFeedback({ feedback }: { feedback: SpeakingAnswerFeedback }) {
  const relevance = RELEVANCE[feedback.relevance];
  return (
    <div className="space-y-2 rounded-2xl border border-cyan-200 bg-cyan-50/40 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-black text-cyan-800">✨ AI nhận xét câu này</p>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${relevance.className}`}>{relevance.label}</span>
        <span className="text-xs text-slate-500">
          {feedback.facts.wordCount} từ
          {feedback.facts.wordsPerMinute ? ` · ${feedback.facts.wordsPerMinute} từ/phút` : ""} · {feedback.facts.longPauses} lần ngắt quãng dài
        </span>
      </div>
      <p className="text-sm leading-6 text-slate-700">{feedback.comment}</p>
      {feedback.corrections.length ? (
        <ul className="space-y-1.5">
          {feedback.corrections.map((correction, index) => (
            <li key={index} className="text-sm leading-6">
              <span className="text-rose-700 line-through decoration-rose-400">{correction.original}</span>
              <span className="mx-2 text-slate-400" aria-hidden>
                →
              </span>
              <span className="font-bold text-emerald-700">{correction.correction}</span>
              <span className="block text-slate-600">{correction.explanation}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {feedback.betterVersion ? (
        <div className="rounded-xl bg-white p-3">
          <p className="text-xs font-black uppercase tracking-wide text-slate-500">Cách nói tự nhiên hơn — giữ ý của bạn</p>
          <p className="mt-1 text-sm italic leading-6 text-slate-800">{feedback.betterVersion}</p>
        </div>
      ) : null}
    </div>
  );
}
