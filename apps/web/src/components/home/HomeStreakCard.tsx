"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useAccount } from "../auth/AccountProvider";
import { getProgressStreak, type ProgressStreak } from "../../lib/api/progressClient";
import { formatStudyTime } from "../progress/progressLabels";
import styles from "./HomeStreakCard.module.css";

const WEEKDAY = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

function weekdayOf(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  return WEEKDAY[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
}

/**
 * The study streak, for signed-in learners: consecutive days with at least
 * one completed activity. Like the Continue Learning strip it only ever adds
 * to the page — while loading, signed out, or if the request fails it renders
 * nothing rather than a placeholder number.
 */
export function HomeStreakCard() {
  const { state: account } = useAccount();
  const timeZone = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", []);
  const [streak, setStreak] = useState<ProgressStreak | null>(null);

  useEffect(() => {
    if (account.status !== "signed-in") return;
    let cancelled = false;
    void getProgressStreak(timeZone).then((result) => {
      if (!cancelled && result.ok) setStreak(result.data);
    });
    return () => {
      cancelled = true;
    };
  }, [account.status, timeZone]);

  if (account.status !== "signed-in" || !streak) return null;

  const { currentStreak, activeToday, today, week, longestStreak } = streak;
  const headline = currentStreak > 0 ? `${currentStreak} ngày học liên tiếp` : "Bắt đầu chuỗi ngày học";
  const sub = activeToday
    ? `Hôm nay: ${today.activities} bài · ${formatStudyTime(today.studySeconds)} — chuỗi đã được giữ.`
    : currentStreak > 0
      ? "Hôm nay bạn chưa học — hoàn thành 1 bài bất kỳ để giữ chuỗi."
      : "Hoàn thành 1 bài bất kỳ hôm nay để bắt đầu chuỗi.";

  return (
    <section className={styles.card} aria-label="Chuỗi ngày học">
      <div className={`${styles.flame} ${currentStreak > 0 ? "" : styles.flameIdle}`} aria-hidden>
        🔥
      </div>

      <div>
        <p className={styles.headline}>{headline}</p>
        <p className={`${styles.sub} ${!activeToday && currentStreak > 0 ? styles.subAlert : ""}`}>{sub}</p>
        <ol className={styles.week} aria-label="7 ngày gần nhất">
          {week.map((day) => {
            const active = day.activities > 0;
            const isToday = day.date === today.date;
            const label = `${weekdayOf(day.date)} ${day.date.slice(8)}/${day.date.slice(5, 7)}: ${
              active ? `${day.activities} bài, ${formatStudyTime(day.studySeconds)}` : "chưa học"
            }`;
            return (
              <li key={day.date} className={styles.day} title={label} aria-label={label}>
                <span className={`${styles.dot} ${active ? styles.dotActive : ""} ${isToday ? styles.dotToday : ""}`}>
                  {active ? "✓" : ""}
                </span>
                {isToday ? "Nay" : weekdayOf(day.date)}
              </li>
            );
          })}
        </ol>
      </div>

      <div className={styles.side}>
        <p className={styles.best}>
          Dài nhất: <strong>{longestStreak} ngày</strong>
        </p>
        <Link href="/progress" className={styles.link}>
          Xem tiến độ →
        </Link>
      </div>

      <p className={styles.note}>
        Mỗi ngày hoàn thành ít nhất 1 bài Listening, Writing hoặc Speaking để giữ chuỗi.
      </p>
    </section>
  );
}
