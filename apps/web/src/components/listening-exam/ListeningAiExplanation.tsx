"use client";

import type {
  EvidenceQuote,
  ExplanationFailure,
  ListeningErrorType,
  ListeningExplanation,
} from "../../lib/api/listeningExplanationsClient";
import { UpgradePrompt } from "../premium/UpgradePrompt";

const ERROR_TYPE_LABEL: Record<Exclude<ListeningErrorType, "UNKNOWN">, string> = {
  MISHEARD_INFORMATION: "Nghe nhầm thông tin",
  PARAPHRASE_MISUNDERSTANDING: "Chưa nhận ra cách nói khác (paraphrase)",
  DISTRACTOR_CONFUSION: "Bị đánh lừa bởi thông tin gây nhiễu",
  KEYWORD_MISUNDERSTANDING: "Hiểu sai từ khoá",
  DETAIL_MISREAD: "Nhầm chi tiết",
  VOCABULARY_MISUNDERSTANDING: "Chưa hiểu từ vựng",
  SPELLING_ERROR: "Sai chính tả",
  NUMBER_OR_NAME_ERROR: "Sai số hoặc tên riêng",
  QUESTION_REQUIREMENT_MISUNDERSTANDING: "Chưa đúng yêu cầu của đề",
};

const FAILURE_MESSAGE: Record<ExplanationFailure["kind"], string> = {
  not_authenticated: "Bạn cần đăng nhập lại để dùng giải thích AI.",
  not_found: "Không tìm thấy bài làm này.",
  ai_unavailable: "Giải thích AI tạm thời chưa sẵn sàng.",
  daily_limit: "Bạn đã dùng hết lượt giải thích AI hôm nay. Hãy quay lại vào ngày mai.",
  not_explainable: "Câu này không cần hoặc không thể giải thích bằng AI.",
  network: "Không thể kết nối. Hãy thử lại.",
  unexpected: "Đã có lỗi. Hãy thử lại.",
};

function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(whole / 60)).padStart(2, "0")}:${String(whole % 60).padStart(2, "0")}`;
}

type Props = {
  explanation: ListeningExplanation;
  requesting: boolean;
  failure: ExplanationFailure | null;
  /** Real audio has true timestamps; the TTS fallback only has authored ones, which are not shown. */
  hasRealAudio: boolean;
  onRequest: () => void;
  onListen: (segmentOrder: number) => void;
};

/**
 * The AI part of one wrong answer's review card. Nothing is fetched or
 * generated until the learner asks; a finished explanation is simply shown.
 */
export function ListeningAiExplanation({ explanation, requesting, failure, hasRealAudio, onRequest, onListen }: Props) {
  const { status, result } = explanation;
  const working = requesting || status === "pending" || status === "processing";

  if (status === "completed" && result) {
    const errorLabel = result.errorType !== "UNKNOWN" ? ERROR_TYPE_LABEL[result.errorType] : null;
    return (
      <div className="mt-4 rounded-2xl border border-cyan-200 bg-white p-4 md:p-5">
        <p className="text-xs font-black uppercase tracking-[0.16em] text-cyan-700">✨ Giải thích bằng AI</p>

        {result.whyLearnerWrong ? (
          <Block title="Vì sao đáp án của bạn chưa đúng">{result.whyLearnerWrong}</Block>
        ) : null}
        <Block title="Vì sao đáp án đúng là như vậy">{result.whyCorrect}</Block>

        <div className="mt-3">
          <p className="text-sm font-bold text-slate-900">Bằng chứng trong lời thoại</p>
          <ul className="mt-2 space-y-2">
            {result.evidence.map((quote) => (
              <Quote key={`${quote.segmentOrder}-${quote.quote}`} quote={quote} hasRealAudio={hasRealAudio} onListen={onListen} />
            ))}
          </ul>
        </div>

        {result.distractor ? (
          <div className="mt-3">
            <p className="text-sm font-bold text-slate-900">Chỗ dễ gây nhầm</p>
            <ul className="mt-2">
              <Quote quote={result.distractor} hasRealAudio={hasRealAudio} onListen={onListen} tone="warning" />
            </ul>
            <p className="mt-1 text-sm leading-6 text-slate-700">{result.distractor.note}</p>
          </div>
        ) : null}

        {errorLabel ? (
          <div className="mt-3">
            <p className="text-sm font-bold text-slate-900">Loại lỗi</p>
            <p className="mt-1 text-sm leading-6 text-slate-700">
              <span className="mr-2 inline-flex rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">{errorLabel}</span>
              {result.errorReason}
            </p>
          </div>
        ) : null}

        <Block title="Cách tránh lỗi này">{result.howToAvoid}</Block>

        {result.vocabulary.length > 0 ? (
          <div className="mt-3">
            <p className="text-sm font-bold text-slate-900">Từ vựng cần nhớ</p>
            <ul className="mt-1 space-y-1">
              {result.vocabulary.map((entry) => (
                <li key={entry.term} className="text-sm leading-6 text-slate-700">
                  <span className="font-bold text-slate-900">{entry.term}</span> — {entry.meaningVi}
                  {entry.note ? <span className="text-slate-500"> · {entry.note}</span> : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <p className="mt-4 text-xs text-slate-400">Giải thích do AI tạo, chỉ dựa trên lời thoại của bài. Đáp án đúng luôn theo đáp án của đề.</p>
      </div>
    );
  }

  return (
    <div className="mt-4">
      {status === "insufficient_evidence" ? (
        <p className="rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-600">
          Lời thoại không có đủ thông tin để AI giải thích chắc chắn câu này — hãy xem phần giải thích ở trên.
        </p>
      ) : working ? (
        <p className="inline-flex items-center gap-2 rounded-xl bg-cyan-50 px-4 py-3 text-sm font-bold text-cyan-800" role="status">
          <span className="h-3 w-3 animate-spin rounded-full border-2 border-cyan-700 border-t-transparent motion-reduce:animate-none" aria-hidden />
          AI đang phân tích lời thoại…
        </p>
      ) : (
        <>
          {status === "failed" ? <p className="mb-2 text-sm text-rose-700">AI chưa giải thích được câu này.</p> : null}
          <button
            type="button"
            onClick={onRequest}
            className="min-h-10 rounded-xl border border-cyan-300 bg-white px-4 py-2 text-sm font-bold text-cyan-800 hover:bg-cyan-50"
          >
            {status === "failed" ? "Thử lại" : "✨ Giải thích bằng AI"}
          </button>
        </>
      )}
      {failure ? <p className="mt-2 text-sm text-rose-700">{FAILURE_MESSAGE[failure.kind]}</p> : null}
      {failure?.kind === "daily_limit" ? <UpgradePrompt feature="LISTENING_EXPLANATION" /> : null}
    </div>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-3">
      <p className="text-sm font-bold text-slate-900">{title}</p>
      <p className="mt-1 text-sm leading-6 text-slate-700">{children}</p>
    </div>
  );
}

function Quote({
  quote,
  hasRealAudio,
  onListen,
  tone = "evidence",
}: {
  quote: EvidenceQuote;
  hasRealAudio: boolean;
  onListen: (segmentOrder: number) => void;
  tone?: "evidence" | "warning";
}) {
  return (
    <li
      className={`flex flex-col gap-2 rounded-xl border-l-4 px-3 py-2 sm:flex-row sm:items-center sm:justify-between ${
        tone === "warning" ? "border-amber-400 bg-amber-50" : "border-cyan-500 bg-cyan-50"
      }`}
    >
      <p className="text-sm leading-6 text-slate-800">
        {quote.speaker ? <span className="font-bold">{quote.speaker}: </span> : null}
        <span className="italic">&ldquo;{quote.quote}&rdquo;</span>
        {hasRealAudio ? (
          <span className="ml-2 text-xs text-slate-500">
            {formatClock(quote.startTime)} → {formatClock(quote.endTime)}
          </span>
        ) : null}
      </p>
      <button
        type="button"
        onClick={() => onListen(quote.segmentOrder)}
        className="min-h-9 shrink-0 self-start rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-cyan-800 ring-1 ring-cyan-200 hover:bg-cyan-100 sm:self-auto"
      >
        ▶ Nghe lại đoạn này
      </button>
    </li>
  );
}
