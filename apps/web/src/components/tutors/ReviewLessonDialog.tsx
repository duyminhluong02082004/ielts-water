"use client";

import { useState } from "react";
import { contactInfoText, reviewLesson } from "../../lib/api/tutorsClient";
import styles from "./Tutors.module.css";

const WORDS = ["", "Chưa tốt", "Tạm được", "Ổn", "Tốt", "Tuyệt vời"];

/** TUT-03 — the learner of a lesson that took place rates the tutor, once. */
export function ReviewLessonDialog({ bookingId, tutorName, onClose, onSent }: { bookingId: string; tutorName: string; onClose: () => void; onSent: () => void }) {
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState("");
  const [state, setState] = useState<{ kind: "idle" | "sending" } | { kind: "error"; message: string }>({ kind: "idle" });
  const shown = hover || rating;

  const send = async () => {
    if (!rating) return;
    setState({ kind: "sending" });
    const result = await reviewLesson(bookingId, rating, comment.trim() || undefined);
    if (result.ok) onSent();
    else
      setState({
        kind: "error",
        message:
          result.code === "CONTACT_INFO"
            ? contactInfoText(result.details)
            : result.code === "ALREADY_REVIEWED"
              ? "Buổi học này đã được đánh giá."
              : result.code === "TOO_LATE"
                ? "Đã quá thời hạn đánh giá buổi học này."
                : "Chưa gửi được. Hãy thử lại.",
      });
  };

  return (
    <div className={styles.backdrop} role="presentation" onClick={onClose}>
      <div className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="review-lesson-title" onClick={(event) => event.stopPropagation()}>
        <h2 id="review-lesson-title" className={styles.name}>
          Buổi học với {tutorName} thế nào?
        </h2>
        <p className={styles.hint}>Đánh giá của bạn hiện công khai trên trang tutor và giúp học viên khác chọn đúng người.</p>
        <div className={styles.starPicker} role="radiogroup" aria-label="Số sao" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              role="radio"
              aria-checked={rating === star}
              aria-label={`${star} sao`}
              className={`${styles.starButton} ${star <= shown ? styles.starButtonLit : ""}`}
              onMouseEnter={() => setHover(star)}
              onClick={() => setRating(star)}
            >
              ★
            </button>
          ))}
        </div>
        <p className={styles.hint} style={{ minHeight: "1.2em" }}>
          {WORDS[shown]}
        </p>
        <textarea
          className={styles.textarea}
          style={{ minHeight: "4.5rem" }}
          maxLength={1000}
          placeholder="Điều bạn thích, hoặc điều tutor có thể làm tốt hơn (không bắt buộc)"
          value={comment}
          onChange={(event) => setComment(event.target.value)}
          aria-label="Nhận xét"
        />
        {state.kind === "error" ? <p className={styles.error}>{state.message}</p> : null}
        <div className={styles.dialogActions}>
          <button type="button" className={styles.secondary} onClick={onClose}>
            Để sau
          </button>
          <button type="button" className={styles.primary} disabled={!rating || state.kind === "sending"} onClick={send}>
            {state.kind === "sending" ? "Đang gửi…" : "Gửi đánh giá"}
          </button>
        </div>
      </div>
    </div>
  );
}
