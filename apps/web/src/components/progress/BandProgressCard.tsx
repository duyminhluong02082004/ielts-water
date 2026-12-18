"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { getBandProgress, type BandProgress } from "../../lib/api/bandProgressClient";
import { formatBand } from "../../lib/placement/placementLabels";
import { etaLine, formatDate, paceAdvice, projectionCopy, retakeLine, stateCopy, trendLine } from "../../lib/progress/bandProgressLabels";
import { useAccount } from "../auth/AccountProvider";
import { BandChart } from "./BandChart";
import { DailyAccuracyCard } from "./DailyAccuracyCard";
import styles from "./BandProgress.module.css";
import { useScrollToHashOnce } from "./useScrollToHashOnce";

/**
 * "Tiến bộ band (ước tính)" — the entry-test baseline against the latest sitting, an honest ETA to the goal, and
 * the retake button. Like the weekly plan card it only ever adds to the page: nothing while loading, signed out
 * or when the request fails.
 */
export function BandProgressCard() {
  const { state } = useAccount();
  const accountId = state.status === "signed-in" ? state.account.id : null;
  const timeZone = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", []);
  const [progress, setProgress] = useState<BandProgress | null>(null);

  useEffect(() => {
    if (!accountId) return;
    let cancelled = false;
    void getBandProgress(timeZone).then((result) => {
      if (!cancelled && result.ok) setProgress(result.data);
    });
    return () => {
      cancelled = true;
    };
  }, [accountId, timeZone]);

  useScrollToHashOnce("band-progress", Boolean(accountId && progress));

  if (!accountId || !progress) return null;

  const copy = stateCopy(progress.status);
  const headline = etaLine(progress);
  const advice = paceAdvice(progress);
  const trend = trendLine(progress.trend);
  const projection = projectionCopy(progress);
  const retake = retakeLine(progress.retake);
  const { baseline, current } = progress;

  return (
    <>
    <section id="band-progress" className={styles.card} aria-label="Tiến bộ band">
      <div className={styles.head}>
        <h2 className={styles.title}>Tiến bộ band (ước tính)</h2>
        {baseline && current && baseline.date !== current.date ? <span className={styles.badge}>Từ {formatDate(baseline.date)} đến {formatDate(current.date)}</span> : null}
      </div>

      {baseline && current ? (
        <div className={styles.bands}>
          <div className={styles.bandBox}>
            <span className={styles.bandValue}>{formatBand(baseline.overallBand)}</span>
            <span className={styles.bandLabel}>Đầu vào (ước tính)</span>
            <span className={styles.bandSub}>{formatDate(baseline.date)}</span>
          </div>
          <div className={styles.bandBox}>
            <span className={styles.bandValue}>{formatBand(current.overallBand)}</span>
            <span className={styles.bandLabel}>Hiện tại (ước tính)</span>
            <span className={styles.bandSub}>{formatDate(current.date)}</span>
          </div>
          {progress.goal ? (
            <div className={styles.bandBox}>
              <span className={styles.bandValue}>{formatBand(progress.goal.targetBand)}</span>
              <span className={styles.bandLabel}>Mục tiêu</span>
              <span className={styles.bandSub}>{progress.goal.weeklyHours} giờ học/tuần</span>
            </div>
          ) : null}
        </div>
      ) : null}

      {copy ? (
        <>
          <p className={styles.state}>{copy.text}</p>
          <div className={styles.actions}>
            <Link href={copy.href} className={styles.button}>
              {copy.cta}
            </Link>
          </div>
        </>
      ) : null}

      {headline ? <p className={styles.headline}>{headline}</p> : null}
      {advice && !projection?.hasCapWarning ? <p className={`${styles.advice} ${advice.tone === "warn" ? styles.adviceWarn : advice.tone === "ok" ? styles.adviceOk : ""}`}>{advice.text}{advice.href ? <> <Link href={advice.href}>Cập nhật mục tiêu</Link></> : null}</p> : null}
      {trend ? <p className={styles.trend}>{trend}</p> : null}
      {projection ? (
        <div className={`${styles.projection} ${projection.tone === "ok" ? styles.projectionOk : styles.projectionWarn}`}>
          {projection.lines.map((line) => (
            <p key={line}>{line}</p>
          ))}
          <p className={styles.projectionNote}>{projection.note}</p>
        </div>
      ) : null}

      {progress.points.length > 0 ? <BandChart progress={progress} timeZone={timeZone} /> : null}
      {progress.points.filter((point) => point.source === "PLACEMENT").length === 1 && baseline ? (
        <p className={styles.single}>
          {progress.retake.availableNow || !progress.retake.nextAvailableAt
            ? "Làm lại bài kiểm tra để thấy thay đổi so với điểm đầu vào."
            : `Làm lại bài kiểm tra sau ngày ${formatDate(progress.retake.nextAvailableAt)} để thấy thay đổi.`}
        </p>
      ) : null}

      {baseline ? (
        <div className={styles.actions}>
          {retake.available ? (
            <Link href="/placement?retake=1" className={`${styles.button} ${styles.buttonQuiet}`}>
              {retake.label}
            </Link>
          ) : (
            <span className={styles.disabled} aria-disabled="true">
              {retake.label}
            </span>
          )}
        </div>
      ) : null}
    </section>
    <DailyAccuracyCard progress={progress} />
    </>
  );
}
