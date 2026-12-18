"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { getStudyPlan, type StudyPlan } from "../../lib/api/planClient";
import { bestLine, ctaLabel, gapLine, itemReason, itemTitle, milestoneLine, minutesLabel, paceNote, progressPercent, progressText, skillTargetLine, targetLine, weekLabel } from "../../lib/plan/planLabels";
import { useAccount } from "../auth/AccountProvider";
import { useScrollToHashOnce } from "../progress/useScrollToHashOnce";
import styles from "./WeeklyPlan.module.css";

/**
 * "Kế hoạch tuần này" — this week's study plan, for a signed-in learner who has a goal.
 * Like the streak card it only ever adds to the page: nothing while loading, signed out,
 * without a goal, or when the request fails (a placeholder plan would be worse than none).
 */
export function WeeklyPlanCard() {
  const { state } = useAccount();
  const accountId = state.status === "signed-in" ? state.account.id : null;
  const timeZone = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", []);
  const [plan, setPlan] = useState<StudyPlan | null>(null);

  useEffect(() => {
    if (!accountId) return;
    let cancelled = false;
    void getStudyPlan(timeZone).then((result) => {
      if (!cancelled && result.ok) setPlan(result.data);
    });
    return () => {
      cancelled = true;
    };
  }, [accountId, timeZone]);

  const visible = Boolean(accountId && plan && plan.status === "READY" && plan.items.length > 0);
  useScrollToHashOnce("weekly-plan", visible);

  if (!accountId || !plan || plan.status !== "READY" || plan.items.length === 0) return null;

  const gap = gapLine(plan);
  const pace = paceNote(plan);
  const milestone = milestoneLine(plan);
  const warn = plan.pace?.enoughTime === false;

  return (
    <section id="weekly-plan" className={styles.card} aria-label="Kế hoạch tuần này">
      <div className={styles.head}>
        <h2 className={styles.title}>Kế hoạch tuần này</h2>
        <span className={styles.week}>{weekLabel(plan.weekStart, plan.weekEnd)}</span>
      </div>
      {milestone ? <p className={styles.milestone}>{milestone}</p> : null}
      {gap ? <p className={styles.summary}>{gap}</p> : null}
      {pace ? <p className={`${styles.pace} ${warn ? styles.paceWarn : ""}`}>{pace}</p> : null}
      <div className={styles.totals}>
        <span>
          Đã xong {plan.completedItems}/{plan.totalItems} mục
        </span>
        <span>Thời gian dự kiến {minutesLabel(plan.minutesPlanned)} (ước tính)</span>
      </div>

      <ul className={styles.list}>
        {plan.items.map((item) => {
          const target = targetLine(item) ?? skillTargetLine(plan, item);
          const best = bestLine(item);
          return (
          <li key={item.key} className={`${styles.item} ${item.completed ? styles.itemDone : ""}`}>
            <div className={styles.itemBody}>
              <p className={styles.itemTitle}>{itemTitle(item)}</p>
              <p className={styles.itemReason}>{itemReason(item)}</p>
              {target ? <p className={styles.itemTarget}>{target}</p> : null}
              {best ? <p className={`${styles.itemBest} ${best.met ? styles.itemBestMet : ""}`}>{best.text}</p> : null}
              {item.lessonTitle ? (
                <p className={styles.itemLesson}>
                  Gợi ý: {item.lessonTitle}
                  {item.sectionNumber ? ` · Phần ${item.sectionNumber}` : ""}
                </p>
              ) : null}
              <div className={styles.itemMeta}>
                <span className={item.completed ? styles.check : undefined}>{item.completed ? "✓ " : ""}{progressText(item)}</span>
                <span className={styles.meter} role="img" aria-label={`Đã làm ${progressPercent(item)}%`}>
                  <span className={styles.meterFill} style={{ width: `${progressPercent(item)}%` }} />
                </span>
                <span>{minutesLabel(item.minutes)} (ước tính)</span>
              </div>
            </div>
            <Link href={item.href} className={`${styles.cta} ${item.completed ? styles.ctaQuiet : ""}`}>
              {ctaLabel(item)}
            </Link>
          </li>
          );
        })}
      </ul>

      <div className={styles.foot}>
        <span>Kế hoạch được tính lại mỗi tuần từ mục tiêu, bài đầu vào và các lỗi sai gần đây của bạn.</span>
        <Link href="/progress/insights" className={styles.footLink}>
          Xem phân tích lỗi sai →
        </Link>
      </div>
    </section>
  );
}
