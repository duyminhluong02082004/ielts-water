"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getLearnerSummary, type LearnerSummary } from "../../lib/api/placementClient";
import { formatBand } from "../../lib/placement/placementLabels";
import { useAccount } from "../auth/AccountProvider";
import styles from "./Placement.module.css";

function useLearnerSummary(): LearnerSummary | null {
  const { state } = useAccount();
  const accountId = state.status === "signed-in" ? state.account.id : null;
  const [summary, setSummary] = useState<LearnerSummary | null>(null);

  useEffect(() => {
    if (!accountId) return;
    let cancelled = false;
    void getLearnerSummary().then((result) => {
      if (!cancelled && result.ok) setSummary(result.data);
    });
    return () => {
      cancelled = true;
    };
  }, [accountId]);

  return accountId ? summary : null;
}

/**
 * Home banner for a signed-in learner who has not set a goal or taken the
 * entry test yet. Like the streak card it only adds to the page: nothing while
 * loading, signed out, on a failed request, or once both are done.
 */
export function PlacementBanner() {
  const summary = useLearnerSummary();
  if (!summary || (summary.goal && summary.latestPlacement)) return null;

  return (
    <section className={styles.banner} aria-label="Kiểm tra đầu vào">
      <div className={styles.bannerText}>
        <p className={styles.bannerTitle}>Làm bài kiểm tra đầu vào (~30 phút)</p>
        <p className={styles.bannerSub}>Đặt band mục tiêu và biết trình độ Reading, Listening hiện tại của bạn — điểm xuất phát để theo dõi tiến bộ.</p>
      </div>
      <Link href="/placement" className={styles.primary}>
        {summary.goal ? "Làm bài kiểm tra" : "Bắt đầu"}
      </Link>
    </section>
  );
}

/** "Mục tiêu & kiểm tra đầu vào" card for /progress and the profile page. */
export function GoalPlacementCard() {
  const summary = useLearnerSummary();
  if (!summary) return null;

  const { goal, latestPlacement } = summary;
  const line = goal
    ? `Mục tiêu ${formatBand(goal.targetBand)}${latestPlacement ? ` · Trình độ đầu vào ước tính ${formatBand(latestPlacement.overallBand)}` : " · Chưa làm bài kiểm tra đầu vào"}`
    : "Bạn chưa đặt mục tiêu band và chưa làm bài kiểm tra đầu vào.";

  return (
    <section className={styles.linkCard} aria-label="Mục tiêu và kiểm tra đầu vào">
      <div className={styles.bannerText}>
        <p className={styles.bannerTitle}>Mục tiêu & kiểm tra đầu vào</p>
        <p className={styles.bannerSub}>{line}</p>
      </div>
      <Link href="/placement" className={styles.secondary}>
        {goal && latestPlacement ? "Xem kết quả" : "Bắt đầu"}
      </Link>
    </section>
  );
}
