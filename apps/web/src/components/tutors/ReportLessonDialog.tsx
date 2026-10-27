"use client";

import { useState } from "react";
import { DISPUTE_REASON_LABELS, reportLesson, type DisputeReason } from "../../lib/api/tutorsClient";
import styles from "./Tutors.module.css";

const REASONS = Object.keys(DISPUTE_REASON_LABELS) as DisputeReason[];

/** PAY-02 — a learner reports a problem with a paid lesson; the tutor's payment stays held until an admin decides. */
export function ReportLessonDialog({ bookingId, holdHours, onClose, onSent }: { bookingId: string; holdHours: number; onClose: () => void; onSent: () => void }) {
  const [reason, setReason] = useState<DisputeReason | null>(null);
  const [details, setDetails] = useState("");
  const [state, setState] = useState<{ kind: "idle" | "sending" } | { kind: "error"; message: string }>({ kind: "idle" });

  const send = async () => {
    if (!reason) return;
    setState({ kind: "sending" });
    const result = await reportLesson(bookingId, reason, details.trim() || undefined);
    if (result.ok) onSent();
    else
      setState({
        kind: "error",
        message: result.code === "ALREADY_REPORTED" ? "Buổi học này đã được báo cáo." : result.code === "OUTSIDE_WINDOW" || result.code === "NOT_DISPUTABLE" ? `Chỉ báo cáo được trong ${holdHours} giờ sau buổi học.` : "Chưa gửi được. Hãy thử lại.",
      });
  };

  return (
    <div className={styles.backdrop} role="presentation" onClick={onClose}>
      <div className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="report-lesson-title" onClick={(event) => event.stopPropagation()}>
        <h2 id="report-lesson-title" className={styles.name}>
          Báo cáo sự cố với buổi học
        </h2>
        <p className={styles.hint}>Khoản thanh toán cho tutor được giữ lại tới khi đội IELTS Water xem xét. Nếu báo cáo đúng, bạn được hoàn tiền đầy đủ.</p>
        <div className={styles.reasonList} role="radiogroup" aria-label="Lý do">
          {REASONS.map((value) => (
            <label key={value} className={styles.reasonItem}>
              <input type="radio" name="lesson-report" checked={reason === value} onChange={() => setReason(value)} />
              {DISPUTE_REASON_LABELS[value]}
            </label>
          ))}
        </div>
        <textarea className={styles.textarea} style={{ minHeight: "4.5rem" }} maxLength={1000} placeholder="Mô tả chuyện gì đã xảy ra (không bắt buộc)" value={details} onChange={(event) => setDetails(event.target.value)} aria-label="Mô tả" />
        {state.kind === "error" ? <p className={styles.error}>{state.message}</p> : null}
        <div className={styles.dialogActions}>
          <button type="button" className={styles.secondary} onClick={onClose}>
            Huỷ
          </button>
          <button type="button" className={styles.primary} disabled={!reason || state.kind === "sending"} onClick={send}>
            {state.kind === "sending" ? "Đang gửi…" : "Gửi báo cáo"}
          </button>
        </div>
      </div>
    </div>
  );
}
