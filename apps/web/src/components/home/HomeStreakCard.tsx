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

// The streak this browser last showed this learner — a per-viewer
// convenience used only to decide whether to animate an increase. The
// numbers on the card always come from the API.
const SEEN_KEY = (accountId: string) => `iw.streak.seen.${accountId}`;

function readSeenStreak(accountId: string): number | null {
  try {
    const raw = window.localStorage.getItem(SEEN_KEY(accountId));
    const value = raw === null ? NaN : Number(raw);
    return Number.isInteger(value) && value >= 0 ? value : null;
  } catch {
    return null;
  }
}

function writeSeenStreak(accountId: string, value: number) {
  try {
    window.localStorage.setItem(SEEN_KEY(accountId), String(value));
  } catch {
    // Storage blocked: the card still works, it just never animates.
  }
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
  const [grewFrom, setGrewFrom] = useState<number | null>(null);
  const accountId = account.status === "signed-in" ? account.account.id : null;

  useEffect(() => {
    if (!accountId) return;
    let cancelled = false;
    void getProgressStreak(timeZone).then((result) => {
      if (cancelled || !result.ok) return;
      const seen = readSeenStreak(accountId);
      setGrewFrom(seen !== null && result.data.currentStreak > seen ? seen : null);
      writeSeenStreak(accountId, result.data.currentStreak);
      setStreak(result.data);
    });
    return () => {
      cancelled = true;
    };
  }, [accountId, timeZone]);

  if (!accountId || !streak) return null;

  const { currentStreak, activeToday, today, week, longestStreak } = streak;
  // Celebrate only a real increase since this learner last saw the card —
  // never on a first visit or an ordinary reload.
  const celebrate = grewFrom !== null;
  const sub = activeToday
    ? `Hôm nay: ${today.activities} bài · ${formatStudyTime(today.studySeconds)} — chuỗi đã được giữ.`
    : currentStreak > 0
      ? "Hôm nay bạn chưa làm trọn bài nào — hoàn thành 1 bài để giữ chuỗi."
      : "Hoàn thành 1 bài hôm nay để bắt đầu chuỗi.";

  return (
    <section
      className={`${styles.card} ${celebrate ? styles.celebrate : ""}`}
      aria-label="Chuỗi ngày học"
    >
      <div className={`${styles.flame} ${currentStreak > 0 ? styles.flameLit : styles.flameIdle}`} aria-hidden>
        {/* Lucide's flame, filled — the line style of the header icons. */}
        <svg className={styles.flameIcon} viewBox="0 0 24 24" width="30" height="30" strokeLinecap="round" strokeLinejoin="round">
          <path
            className={styles.flameOuter}
            d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"
          />
          <path className={styles.flameCore} d="M12 21a3 3 0 0 1-3-3c0-1.4 1-2.4 1.8-3.4.4.9 1 1.5 1.9 1.9C13.6 17 15 17.6 15 18a3 3 0 0 1-3 3z" />
        </svg>
      </div>

      <div className={styles.main}>
        {currentStreak > 0 ? (
          <p className={styles.headline}>
            <span className={styles.count}>
              {celebrate && (
                <span className={styles.countOld} aria-hidden>
                  {grewFrom}
                </span>
              )}
              <span className={celebrate ? styles.countNew : undefined}>{currentStreak}</span>
            </span>
            <span className={styles.countLabel}>ngày học liên tiếp</span>
          </p>
        ) : (
          <p className={styles.headline}>Bắt đầu chuỗi ngày học</p>
        )}
        <p className={`${styles.sub} ${!activeToday && currentStreak > 0 ? styles.subAlert : ""}`}>{sub}</p>
        <ol className={styles.week} aria-label="7 ngày gần nhất">
          {week.map((day) => {
            const active = day.activities > 0;
            const isToday = day.date === today.date;
            const label = `${weekdayOf(day.date)} ${day.date.slice(8)}/${day.date.slice(5, 7)}: ${
              active ? `${day.activities} bài, ${formatStudyTime(day.studySeconds)}` : "chưa có bài làm trọn"
            }`;
            const dotClass = [
              styles.dot,
              active ? styles.dotActive : "",
              isToday ? styles.dotToday : "",
              isToday && !active && currentStreak > 0 ? styles.dotPending : "",
              isToday && active && celebrate ? styles.dotJustDone : "",
            ].join(" ");
            return (
              <li key={day.date} className={`${styles.day} ${isToday ? styles.dayToday : ""}`} title={label} aria-label={label}>
                <span className={dotClass}>{active ? "✓" : ""}</span>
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
          Xem tiến độ <span className={styles.arrow} aria-hidden>→</span>
        </Link>
      </div>

      <p className={styles.note}>
        Mỗi ngày làm trọn ít nhất 1 bài để giữ chuỗi: Listening trả lời từ nửa số câu, Writing viết từ nửa số từ tối thiểu, Speaking ghi âm đủ các câu (Part 2 từ 30 giây).
      </p>
    </section>
  );
}
