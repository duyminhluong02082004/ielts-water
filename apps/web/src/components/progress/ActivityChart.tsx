"use client";

import { useEffect, useRef, useState } from "react";
import type { ProgressActivity, ProgressSkill } from "../../lib/api/progressClient";
import { SKILL_META, SKILL_ORDER, formatStudyTime } from "./progressLabels";

const HEIGHT = 220;
const PAD = { top: 12, right: 8, bottom: 26, left: 28 };
// Roughly one date label per this many pixels, so labels never collide.
const LABEL_SPACING_PX = 56;

/**
 * The chart is drawn at its container's real pixel width (rather than a fixed
 * viewBox scaled down), so axis text stays 11 px on a phone instead of
 * shrinking to an unreadable 5 px.
 */
export function useContainerWidth(fallback: number) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver((entries) => {
      const next = Math.round(entries[0].contentRect.width);
      if (next > 0) setWidth(next);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

function bucketLabel(key: string, granularity: "day" | "month"): string {
  const [year, month, day] = key.split("-");
  return granularity === "day" ? `${day}/${month}` : `${month}/${year}`;
}

/**
 * Completed activities per day (or per month for a long "all time"), stacked
 * by skill. Hand-drawn SVG like the Writing charts — no chart library. Every
 * bar comes from the API; an empty range says so instead of drawing zeros as
 * if they meant something.
 */
export function ActivityChart({ activity, skill }: { activity: ProgressActivity; skill: ProgressSkill | null }) {
  // The measured wrapper is always the same element, whichever state is shown.
  const { ref, width } = useContainerWidth(720);
  return (
    <div ref={ref}>
      <ChartBody activity={activity} skill={skill} width={width} />
    </div>
  );
}

function ChartBody({ activity, skill, width: WIDTH }: { activity: ProgressActivity; skill: ProgressSkill | null; width: number }) {
  const [hovered, setHovered] = useState<number | null>(null);
  const { buckets, granularity } = activity;
  const skills = skill ? [skill] : SKILL_ORDER;

  if (activity.totals.activities === 0) {
    return (
      <div className="flex h-56 items-center justify-center rounded-2xl border border-dashed border-slate-300 text-sm text-slate-500">
        Chưa có hoạt động nào trong khoảng thời gian này.
      </div>
    );
  }

  const max = Math.max(1, ...buckets.map((bucket) => bucket.total));
  const niceMax = max <= 4 ? max : Math.ceil(max / 2) * 2;
  const plotW = WIDTH - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const slot = plotW / buckets.length;
  const barW = Math.max(2, Math.min(28, slot * 0.7));
  const y = (value: number) => PAD.top + plotH - (value / niceMax) * plotH;
  const labelEvery = Math.max(1, Math.ceil(buckets.length / Math.max(2, Math.floor(plotW / LABEL_SPACING_PX))));
  const ticks = niceMax <= 4 ? Array.from({ length: niceMax + 1 }, (_, i) => i) : [0, niceMax / 2, niceMax];
  const focus = hovered === null ? null : buckets[hovered];

  return (
    <div>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        width={WIDTH}
        height={HEIGHT}
        className="block max-w-full"
        role="img"
        aria-label={`Biểu đồ hoạt động: ${activity.totals.activities} hoạt động trong ${buckets.length} ${granularity === "day" ? "ngày" : "tháng"}`}
        onMouseLeave={() => setHovered(null)}
      >
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={PAD.left} x2={WIDTH - PAD.right} y1={y(tick)} y2={y(tick)} stroke="#e2e8f0" strokeWidth={1} />
            <text x={PAD.left - 6} y={y(tick) + 4} textAnchor="end" fontSize={11} fill="#64748b">
              {tick}
            </text>
          </g>
        ))}
        {buckets.map((bucket, index) => {
          const x = PAD.left + index * slot + (slot - barW) / 2;
          let stackTop = y(0);
          return (
            <g key={bucket.key} onMouseEnter={() => setHovered(index)} onFocus={() => setHovered(index)} tabIndex={0}>
              <rect x={PAD.left + index * slot} y={PAD.top} width={slot} height={plotH} fill={hovered === index ? "#f1f5f9" : "transparent"} />
              {skills.map((name) => {
                const count = bucket.bySkill[name];
                if (!count) return null;
                const height = (count / niceMax) * plotH;
                stackTop -= height;
                return <rect key={name} x={x} y={stackTop} width={barW} height={height} rx={2} fill={SKILL_META[name].swatch} />;
              })}
              {index % labelEvery === 0 || index === buckets.length - 1 ? (
                <text x={x + barW / 2} y={HEIGHT - 8} textAnchor="middle" fontSize={11} fill="#64748b">
                  {bucketLabel(bucket.key, granularity)}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>

      <div className="mt-2 flex min-h-6 flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
        <div className="flex flex-wrap gap-3">
          {skills.map((name) => (
            <span key={name} className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: SKILL_META[name].swatch }} aria-hidden />
              {SKILL_META[name].label}
            </span>
          ))}
        </div>
        <span aria-live="polite">
          {focus
            ? `${bucketLabel(focus.key, granularity)}: ${focus.total} hoạt động · ${formatStudyTime(focus.studySeconds)}`
            : `Tổng: ${activity.totals.activities} hoạt động · ${formatStudyTime(activity.totals.studySeconds)}`}
        </span>
      </div>

      <table className="sr-only">
        <caption>Số hoạt động theo {granularity === "day" ? "ngày" : "tháng"}</caption>
        <thead>
          <tr>
            <th>Thời gian</th>
            {skills.map((name) => (
              <th key={name}>{SKILL_META[name].label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {buckets
            .filter((bucket) => bucket.total > 0)
            .map((bucket) => (
              <tr key={bucket.key}>
                <td>{bucketLabel(bucket.key, granularity)}</td>
                {skills.map((name) => (
                  <td key={name}>{bucket.bySkill[name]}</td>
                ))}
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}
