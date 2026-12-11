"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { getCoach, requestCoach, type Coach, type CoachFailure } from "../../lib/api/premiumClient";
import { COACH_FAILURE_TEXT, formatDate } from "../../lib/premium/premiumLabels";
import { useAccount } from "../auth/AccountProvider";
import styles from "./AiCoachCard.module.css";

const DISCLAIMER = "Do AI tạo – chỉ mang tính tham khảo. Các mức band chỉ là ước tính từ bài luyện của bạn, không phải điểm chính thức.";

/** What a Free learner sees: clearly an example, never their own data. */
const SAMPLE = {
  headline: "Tuần này bạn tiến bộ đều",
  points: ["Bạn đã hoàn thành hơn một nửa kế hoạch tuần, giữ nhịp này nhé.", "Dạng True/False/Not Given vẫn là điểm yếu: hãy luyện thêm một bài trước cuối tuần.", "Nghe lại các phần Listening bạn sai nhiều nhất để củng cố."],
};

/**
 * "AI Coach" — a short weekly note written from the learner's own goal, entry test and plan. Premium and staff can ask
 * for one (3 a day); a Free learner sees an example and the way to upgrade. Like the other progress cards it adds to
 * the page only: nothing while loading, signed out, or when the first read fails.
 */
export function AiCoachCard() {
  const { state } = useAccount();
  const accountId = state.status === "signed-in" ? state.account.id : null;
  const timeZone = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", []);
  const [coach, setCoach] = useState<Coach | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<CoachFailure | null>(null);

  useEffect(() => {
    if (!accountId) return;
    let cancelled = false;
    void getCoach(timeZone).then((result) => {
      if (!cancelled && result.ok) setCoach(result.data);
    });
    return () => {
      cancelled = true;
    };
  }, [accountId, timeZone]);

  if (!accountId || !coach) return null;

  async function onAsk() {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    const result = await requestCoach(timeZone);
    setBusy(false);
    if (result.ok) setCoach(result.data);
    else setFailure(result.failure);
  }

  if (coach.status === "LOCKED") {
    return (
      <section className={styles.card} aria-label="AI Coach">
        <div className={styles.head}>
          <h2 className={styles.title}>AI Coach</h2>
          <span className={styles.tag}>Premium · Ví dụ</span>
        </div>
        <p className={styles.quiet}>Mỗi tuần, AI Coach đọc mục tiêu, bài đầu vào và kế hoạch của bạn rồi viết vài dòng nhận xét. Đây là một ví dụ:</p>
        <p className={styles.headline}>{SAMPLE.headline}</p>
        <ul className={`${styles.points} ${styles.sample}`}>
          {SAMPLE.points.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
        <div className={styles.actions}>
          <Link href="/premium" className={styles.button}>
            Mở khoá AI Coach với Premium
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className={styles.card} aria-label="AI Coach">
      <div className={styles.head}>
        <h2 className={styles.title}>AI Coach</h2>
        {coach.note ? <span className={styles.meta}>Viết ngày {formatDate(coach.note.generatedAt)}</span> : null}
      </div>

      {coach.status === "NO_GOAL" ? <p className={styles.quiet}>{COACH_FAILURE_TEXT.no_goal}</p> : null}
      {!coach.aiAvailable ? <p className={styles.quiet}>{COACH_FAILURE_TEXT.ai_unavailable}</p> : null}

      {coach.note ? (
        <>
          <p className={styles.headline}>{coach.note.headline}</p>
          <ul className={styles.points}>
            {coach.note.points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        </>
      ) : coach.status === "NOT_GENERATED" ? (
        <p className={styles.quiet}>Bạn chưa có nhận xét cho tuần này. Bấm nút bên dưới để AI Coach viết một nhận xét ngắn từ kế hoạch của bạn.</p>
      ) : null}

      {coach.status !== "NO_GOAL" && coach.aiAvailable ? (
        <div className={styles.actions}>
          <button type="button" className={styles.button} disabled={busy || coach.remainingToday <= 0} onClick={() => void onAsk()}>
            {busy ? "Đang viết nhận xét…" : coach.note ? "Nhận nhận xét mới" : "Nhận nhận xét tuần này"}
          </button>
          <span className={styles.meta}>Còn {coach.remainingToday} lượt hôm nay</span>
        </div>
      ) : null}

      {failure ? (
        <p className={styles.error} role="alert">
          {COACH_FAILURE_TEXT[failure]}
        </p>
      ) : null}
      {coach.note ? <p className={styles.meta}>{DISCLAIMER}</p> : null}
    </section>
  );
}
