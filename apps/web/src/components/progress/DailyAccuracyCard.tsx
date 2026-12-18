"use client";

import type { BandProgress, DailyAccuracy } from "../../lib/api/bandProgressClient";
import { DAILY_EMPTY, DAILY_NOTE, dailyHasData, dailySummary, dailyTargetLabel, formatDailyDay, percentLabel } from "../../lib/progress/dailyAccuracyLabels";
import { useContainerWidth } from "./ActivityChart";
import styles from "./DailyAccuracy.module.css";

const HEIGHT = 200;
const PAD = { top: 14, right: 12, bottom: 26, left: 38 };

type SkillKey = "reading" | "listening";
// One colour source: the CSS Module classes; SVG strokes use currentColor.
const SERIES: { key: SkillKey; label: string }[] = [
  { key: "reading", label: "Reading" },
  { key: "listening", label: "Listening" },
];

/**
 * "Độ chính xác theo ngày (30 ngày)": share of correct answers per day for Reading and Listening, with the
 * target accuracy of this week's milestone as a dashed line. Accuracy only — never turned into a band.
 */
export function DailyAccuracyCard({ progress }: { progress: Pick<BandProgress, "daily" | "dailyTarget"> }) {
  const daily = progress.daily ?? [];
  const target = progress.dailyTarget ?? { reading: null, listening: null };
  // An older API has no daily series at all: show nothing rather than a misleading empty state.
  if (daily.length === 0) return null;
  const hasData = dailyHasData(daily);
  return (
    <section className={styles.card} aria-label="Độ chính xác theo ngày">
      <h2 className={styles.title}>Độ chính xác theo ngày (30 ngày)</h2>
      {hasData ? (
        <>
          <p className={styles.sub}>Tỷ lệ câu đúng của các bài Reading và Listening bạn nộp mỗi ngày (kể cả bài luyện từng phần).</p>
          <Chart daily={daily} target={target} />
          <ul className={styles.legend} aria-label="Chú thích biểu đồ">
            {SERIES.map((series) => (
              <li key={series.key} className={series.key === "reading" ? styles.readingColor : styles.listeningColor}>
                <span className={styles.swatchLine} aria-hidden /> <span className={styles.legendText}>{series.label}</span>
              </li>
            ))}
            {SERIES.filter((series) => target[series.key] !== null).map((series) => (
              <li key={`${series.key}-target`} className={series.key === "reading" ? styles.readingColor : styles.listeningColor}>
                <span className={styles.swatchTarget} aria-hidden /> <span className={styles.legendText}>{dailyTargetLabel(series.label, target[series.key]!)}</span>
              </li>
            ))}
          </ul>
          <p className={styles.note}>{DAILY_NOTE}</p>
        </>
      ) : (
        <p className={styles.empty}>{DAILY_EMPTY}</p>
      )}
    </section>
  );
}

function Chart({ daily, target }: { daily: DailyAccuracy[]; target: { reading: number | null; listening: number | null } }) {
  const { ref, width } = useContainerWidth(640);
  const W = Math.max(260, width);
  const left = PAD.left;
  const right = W - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const x = (index: number) => left + 6 + (index / Math.max(1, daily.length - 1)) * (right - left - 12);
  const y = (value: number) => PAD.top + plotH - value * plotH;
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const labelIndexes = [0, Math.floor((daily.length - 1) / 2), daily.length - 1];

  return (
    <>
      <div ref={ref} className={styles.chartBox}>
        <svg className={styles.svg} width={W} height={HEIGHT} viewBox={`0 0 ${W} ${HEIGHT}`} role="img" aria-label={dailySummary(daily, target)}>
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={left} x2={right} y1={y(tick)} y2={y(tick)} stroke="#e2e8f0" strokeWidth={1} />
              <text className={styles.axis} x={left - 6} y={y(tick) + 4} textAnchor="end">
                {percentLabel(tick)}
              </text>
            </g>
          ))}
          {SERIES.map((series) => {
            const goal = target[series.key];
            return goal === null ? null : <line key={`${series.key}-target`} x1={left} x2={right} y1={y(goal)} y2={y(goal)} stroke="currentColor" strokeWidth={1.5} strokeDasharray="6 4" opacity={0.7} className={series.key === "reading" ? styles.readingColor : styles.listeningColor} />;
          })}
          {labelIndexes.map((index, position) => (
            <text key={index} className={styles.axis} x={x(index)} y={HEIGHT - 8} textAnchor={position === 0 ? "start" : position === labelIndexes.length - 1 ? "end" : "middle"}>
              {formatDailyDay(daily[index].day)}
            </text>
          ))}
          {SERIES.map((series) => {
            const points = daily.flatMap((entry, index) => (entry[series.key] === null ? [] : [{ index, value: entry[series.key] as number }]));
            return (
              <g key={series.key} className={series.key === "reading" ? styles.readingColor : styles.listeningColor}>
                {points.length > 1 ? <polyline points={points.map((point) => `${x(point.index).toFixed(1)},${y(point.value).toFixed(1)}`).join(" ")} fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" /> : null}
                {points.map((point) => (
                  <circle key={point.index} cx={x(point.index)} cy={y(point.value)} r={4} fill="currentColor" stroke="#fff" strokeWidth={1.5} />
                ))}
              </g>
            );
          })}
        </svg>
      </div>
      <ul className={styles.srOnly} aria-label="Độ chính xác theo từng ngày">
        {daily
          .filter((entry) => entry.readingAttempts + entry.listeningAttempts > 0)
          .map((entry) => (
            <li key={entry.day}>
              {formatDailyDay(entry.day)}: Reading {entry.reading === null ? "không có bài" : percentLabel(entry.reading)}, Listening {entry.listening === null ? "không có bài" : percentLabel(entry.listening)}
            </li>
          ))}
      </ul>
    </>
  );
}
