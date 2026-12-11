"use client";

import { useCallback, useEffect, useState } from "react";
import { useAccount } from "../auth/AccountProvider";
import {
  listReadingExplanations,
  requestReadingExplanation,
  type ReadingErrorType,
  type ReadingExplanation,
  type ReadingExplanationFailure,
} from "../../lib/api/readingExplanationsClient";
import { formatParagraphLabel } from "../../lib/reading/paragraphLabel";
import { clearAccountSaveFailed } from "../../lib/content/accountSaveNotice";
import { syncReadingAttempt } from "../../lib/reading/syncReadingAttempt";
import type { LearningAttempt } from "../../types/learning.types";
import styles from "./ReadingAiExplanation.module.css";
import { UpgradePrompt } from "../premium/UpgradePrompt";

const ERROR_LABEL: Record<Exclude<ReadingErrorType, "UNKNOWN">, string> = {
  NOT_GIVEN_CONFUSION: "Nhầm giữa False/No và Not Given",
  KEYWORD_MATCHING: "Chỉ dò từ khoá",
  PARAPHRASE_MISUNDERSTANDING: "Chưa nhận ra cách diễn đạt khác (paraphrase)",
  DETAIL_MISREAD: "Đọc nhầm chi tiết",
  INFERENCE_ERROR: "Suy luận quá xa bài đọc",
  VOCABULARY_MISUNDERSTANDING: "Chưa hiểu từ vựng",
  QUESTION_REQUIREMENT_MISUNDERSTANDING: "Chưa đúng yêu cầu đề",
};

const FAILURE_TEXT: Record<ReadingExplanationFailure, string> = {
  not_authenticated: "Đăng nhập để dùng giải thích AI.",
  not_found: "Bài làm chưa được lưu lên tài khoản. Hãy thử lại sau giây lát.",
  ai_unavailable: "Giải thích AI tạm thời chưa sẵn sàng.",
  daily_limit: "Bạn đã dùng hết lượt giải thích AI hôm nay. Hãy quay lại vào ngày mai.",
  not_explainable: "Câu này không cần hoặc không thể giải thích bằng AI.",
  network: "Không thể kết nối. Hãy thử lại.",
  unexpected: "Đã có lỗi. Hãy thử lại.",
};

/**
 * The AI explanations of one historical Reading attempt. Makes sure the
 * attempt is on the learner's account (an older attempt may never have been
 * synced), then only reads what exists; the AI runs per question on request.
 */
export function useReadingAiExplanations(attempt: LearningAttempt | null) {
  const { state: account } = useAccount();
  const signedIn = account.status === "signed-in";
  const clientRef = attempt?.id ?? null;
  const [aiAvailable, setAiAvailable] = useState(false);
  const [items, setItems] = useState<Record<number, ReadingExplanation>>({});
  const [requesting, setRequesting] = useState<Record<number, boolean>>({});
  const [failures, setFailures] = useState<Record<number, ReadingExplanationFailure>>({});
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!signedIn || !attempt || !clientRef) return;
    let cancelled = false;
    void (async () => {
      if (tick === 0 && (await syncReadingAttempt(attempt))) clearAccountSaveFailed("READING", attempt.id);
      const result = await listReadingExplanations(clientRef);
      if (cancelled || !result.ok) return;
      setAiAvailable(result.data.aiAvailable);
      setItems(Object.fromEntries(result.data.items.map((item) => [item.questionId, item])));
    })();
    return () => {
      cancelled = true;
    };
  }, [signedIn, attempt, clientRef, tick]);

  const working = Object.values(items).some((item) => item.status === "pending" || item.status === "processing");
  useEffect(() => {
    if (!working) return;
    const timer = setTimeout(() => setTick((value) => value + 1), 2500);
    return () => clearTimeout(timer);
  }, [working, tick]);

  const request = useCallback(
    async (questionId: number) => {
      if (!clientRef) return;
      setRequesting((current) => ({ ...current, [questionId]: true }));
      setFailures((current) => {
        const next = { ...current };
        delete next[questionId];
        return next;
      });
      const result = await requestReadingExplanation(clientRef, questionId);
      setRequesting((current) => ({ ...current, [questionId]: false }));
      if (result.ok) setItems((current) => ({ ...current, [questionId]: result.data }));
      else setFailures((current) => ({ ...current, [questionId]: result.failure }));
    },
    [clientRef],
  );

  return { aiAvailable, items, requesting, failures, request };
}

type Props = {
  explanation: ReadingExplanation;
  requesting: boolean;
  failure: ReadingExplanationFailure | null;
  onRequest: () => void;
  /** Highlights the quote in the passage (the Review page's evidence toggle). */
  onShowInPassage: (quote: string) => void;
};

export function ReadingAiExplanation({ explanation, requesting, failure, onRequest, onShowInPassage }: Props) {
  const { status, result } = explanation;
  const working = requesting || status === "pending" || status === "processing";

  if (status === "completed" && result) {
    const errorLabel = result.errorType !== "UNKNOWN" ? ERROR_LABEL[result.errorType] : null;
    return (
      <section className={styles.panel} aria-label="Giải thích bằng AI">
        <p className={styles.kicker}>✨ Giải thích bằng AI</p>

        {result.whyLearnerWrong ? <Block title="Vì sao đáp án của bạn chưa đúng">{result.whyLearnerWrong}</Block> : null}
        <Block title="Vì sao đáp án đúng là như vậy">{result.whyCorrect}</Block>

        <div className={styles.block}>
          <p className={styles.blockTitle}>Bằng chứng trong bài đọc</p>
          <ul className={styles.quotes}>
            {result.evidence.map((quote) => (
              <li key={`${quote.paragraphId}-${quote.quote}`} className={styles.quote}>
                <p className={styles.quoteText}>
                  <span className={styles.quoteLabel}>{formatParagraphLabel(quote.paragraphLabel)}:</span> “{quote.quote}”
                </p>
                <button type="button" className={styles.quoteButton} onClick={() => onShowInPassage(quote.quote)}>
                  Xem trong bài
                </button>
              </li>
            ))}
          </ul>
        </div>

        {result.optionAnalysis.length ? (
          <div className={styles.block}>
            <p className={styles.blockTitle}>Vì sao các lựa chọn khác không phù hợp</p>
            <ul className={styles.list}>
              {result.optionAnalysis.map((entry) => (
                <li key={entry.option}>
                  <strong>{entry.option}</strong> — {entry.whyNot}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {errorLabel ? (
          <div className={styles.block}>
            <p className={styles.blockTitle}>Loại lỗi</p>
            <p className={styles.text}>
              <span className={styles.errorChip}>{errorLabel}</span> {result.errorReason}
            </p>
          </div>
        ) : null}

        <Block title="Cách tránh lỗi này">{result.howToAvoid}</Block>

        {result.vocabulary.length ? (
          <div className={styles.block}>
            <p className={styles.blockTitle}>Từ vựng trong ngữ cảnh</p>
            <ul className={styles.list}>
              {result.vocabulary.map((entry) => (
                <li key={entry.term}>
                  <strong>{entry.term}</strong> — {entry.meaningInContext}
                  {entry.paraphraseOf ? <span className={styles.muted}> · thay cho “{entry.paraphraseOf}”</span> : null}
                  {entry.whyItMatters ? <span className={styles.muted}> · {entry.whyItMatters}</span> : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <p className={styles.footnote}>Giải thích do AI tạo, chỉ dựa trên bài đọc. Đáp án đúng luôn theo đáp án của đề.</p>
      </section>
    );
  }

  return (
    <div className={styles.idle}>
      {status === "insufficient_evidence" ? (
        <p className={styles.notice}>Bài đọc không có đủ thông tin để AI giải thích chắc chắn câu này — hãy xem phần giải thích ở trên.</p>
      ) : working ? (
        <p className={styles.working} role="status">
          <span className={styles.spinner} aria-hidden />
          AI đang đọc lại bài và phân tích câu này…
        </p>
      ) : (
        <>
          {status === "failed" ? <p className={styles.failed}>AI chưa giải thích được câu này.</p> : null}
          <button type="button" className={styles.requestButton} onClick={onRequest}>
            {status === "failed" ? "Thử lại" : "✨ Giải thích bằng AI"}
          </button>
        </>
      )}
      {failure ? <p className={styles.failed}>{FAILURE_TEXT[failure]}</p> : null}
      {failure === "daily_limit" ? <UpgradePrompt feature="READING_EXPLANATION" /> : null}
    </div>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className={styles.block}>
      <p className={styles.blockTitle}>{title}</p>
      <p className={styles.text}>{children}</p>
    </div>
  );
}
