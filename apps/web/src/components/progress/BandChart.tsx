"use client";

import { useMemo } from "react";
import type { BandProgress, BandPoint } from "../../lib/api/bandProgressClient";
import { CHART_NOTE, chartSummary, formatDate, AXIS_YEAR_SPAN_DAYS, formatAxisDate, targetLabel, xScale, yDomain } from "../../lib/progress/bandProgressLabels";
import { formatBand } from "../../lib/placement/placementLabels";
import { useContainerWidth } from "./ActivityChart";
import styles from "./BandProgress.module.css";
import { SKILL_META } from "./progressLabels";

const HEIGHT = 230;
const PAD = { top: 18, right: 14, bottom: 28, left: 30 };
const LABEL_SPACING_PX = 64;
const BRAND = "#0e7490";
const TARGET_COLOR = "#b45309";
const MILESTONE_COLOR = "#7c3aed";

type PlacementPoint = Extract<BandPoint, { source: "PLACEMENT" }>;
type FullTestPoint = Extract<BandPoint, { source: "FULL_TEST" }>;

/**
 * Overall band over time, hand-drawn SVG like the activity chart: the entry-test sittings as a line (the first one
 * labelled "Đầu vào"), full-length Reading/Listening tests as hollow markers, the goal as a dashed line. Time-scaled
 * on x. No projection line: the card says "ước tính" in words, the chart does not draw a promise.
 */
export function BandChart({ progress, timeZone }: { progress: BandProgress; timeZone?: string }) {
  const { ref, width } = useContainerWidth(640);
  return (
    <div className={styles.chart}>
      <div ref={ref} className={styles.chartBox}>
        <ChartBody progress={progress} width={Math.max(260, width)} timeZone={timeZone} />
      </div>
      <Legend withMilestones={(progress.milestones ?? []).length > 1} />
      <PointsList points={progress.points} timeZone={timeZone} />
      <p className={styles.note}>{CHART_NOTE}</p>
    </div>
  );
}

function ChartBody({ progress, width, timeZone }: { progress: BandProgress; width: number; timeZone?: string }) {
  const target = progress.goal?.targetBand ?? null;
  const placements = useMemo(() => progress.points.filter((point): point is PlacementPoint => point.source === "PLACEMENT"), [progress.points]);
  const fullTests = useMemo(() => progress.points.filter((point): point is FullTestPoint => point.source === "FULL_TEST"), [progress.points]);

  const bandOf = (point: BandPoint) => (point.source === "PLACEMENT" ? point.overallBand : point.band);
  // PLAN-04: the weekly milestone path runs on to the exam (or estimated) date, so it widens both axes.
  const milestones = useMemo(() => (progress.milestones ?? []).map((point) => ({ time: Date.parse(`${point.weekStart}T00:00:00Z`), band: point.band })), [progress.milestones]);
  const [low, high] = yDomain([...progress.points.map(bandOf), ...milestones.map((point) => point.band)], target);
  const times = [...progress.points.map((point) => new Date(point.date).getTime()), ...milestones.map((point) => point.time)];
  const left = PAD.left;
  const right = width - PAD.right;
  const x = xScale(times, left + 8, right - 8);
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const y = (band: number) => PAD.top + plotH - ((band - low) / (high - low)) * plotH;

  const step = high - low > 4 ? 1 : 0.5;
  const ticks: number[] = [];
  for (let value = Math.ceil(low / step) * step; value <= high + 1e-9; value += step) ticks.push(Math.round(value * 10) / 10);

  const minTime = Math.min(...times);
  const maxTime = Math.max(...times);
  const labelCount = minTime === maxTime ? 1 : Math.max(2, Math.min(6, Math.floor((right - left) / LABEL_SPACING_PX)));
  const dateTicks = Array.from({ length: labelCount }, (_, index) => (labelCount === 1 ? minTime : minTime + ((maxTime - minTime) * index) / (labelCount - 1)));

  const milestoneLine = milestones.map((point) => `${x(point.time).toFixed(1)},${y(point.band).toFixed(1)}`).join(" ");
  const line = placements.map((point) => `${x(new Date(point.date).getTime()).toFixed(1)},${y(point.overallBand).toFixed(1)}`).join(" ");

  return (
    <svg className={styles.svg} width={width} height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`} role="img" aria-label={chartSummary(progress, timeZone)}>
      {ticks.map((tick) => (
        <g key={tick}>
          <line x1={left} x2={right} y1={y(tick)} y2={y(tick)} stroke="#e2e8f0" strokeWidth={1} />
          <text className={styles.axis} x={left - 6} y={y(tick) + 4} textAnchor="end">
            {formatBand(tick)}
          </text>
        </g>
      ))}

      {target !== null ? (
        <g>
          <line x1={left} x2={right} y1={y(target)} y2={y(target)} stroke={TARGET_COLOR} strokeWidth={1.5} strokeDasharray="6 4" />
          <text className={styles.targetLabel} x={right} y={y(target) - 5} textAnchor="end">
            {targetLabel(target)}
          </text>
        </g>
      ) : null}

      {milestones.length > 1 ? <polyline points={milestoneLine} fill="none" stroke={MILESTONE_COLOR} strokeWidth={2} strokeDasharray="2 4" strokeLinecap="round" /> : null}

      {dateTicks.map((time) => (
        <text key={time} className={styles.axis} x={Math.min(right - 8, Math.max(left + 8, x(time)))} y={HEIGHT - 8} textAnchor="middle">
          {formatAxisDate(new Date(time).toISOString(), timeZone, maxTime - minTime > AXIS_YEAR_SPAN_DAYS * 86_400_000)}
        </text>
      ))}

      {placements.length > 1 ? <polyline points={line} fill="none" stroke={BRAND} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" /> : null}

      {fullTests.map((point) => (
        <circle
          key={`${point.skill}-${point.date}`}
          cx={x(new Date(point.date).getTime())}
          cy={y(point.band)}
          r={5}
          fill="#fff"
          stroke={SKILL_META[point.skill].swatch}
          strokeWidth={2.5}
        />
      ))}

      {placements.map((point, index) => {
        const cx = x(new Date(point.date).getTime());
        const cy = y(point.overallBand);
        const first = progress.baseline !== null && point.date === progress.baseline.date;
        const lastOne = index === placements.length - 1;
        const label = first ? `Đầu vào ${formatBand(point.overallBand)}` : lastOne || placements.length <= 4 ? formatBand(point.overallBand) : null;
        const anchor = cx < left + 40 ? "start" : cx > right - 60 ? "end" : "middle";
        return (
          <g key={point.date}>
            <circle cx={cx} cy={cy} r={5} fill={BRAND} stroke="#fff" strokeWidth={2} />
            {label ? (
              <text className={styles.dotLabel} x={cx} y={cy + 17} textAnchor={anchor}>
                {label}
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}

function Legend({ withMilestones }: { withMilestones: boolean }) {
  return (
    <ul className={styles.legend} aria-label="Chú thích biểu đồ">
      <li>
        <span className={styles.swatchFilled} aria-hidden /> Tổng, từ bài kiểm tra đầu vào (ước tính)
      </li>
      <li style={{ color: SKILL_META.READING.swatch }}>
        <span className={styles.swatchHollow} aria-hidden /> <span style={{ color: "var(--color-text-muted)" }}>Reading, cả bài (ước tính)</span>
      </li>
      <li style={{ color: SKILL_META.LISTENING.swatch }}>
        <span className={styles.swatchHollow} aria-hidden /> <span style={{ color: "var(--color-text-muted)" }}>Listening, cả bài (ước tính)</span>
      </li>
      <li>
        <span className={styles.swatchTarget} aria-hidden /> Mục tiêu
      </li>
      {withMilestones ? (
        <li>
          <span className={styles.swatchMilestone} aria-hidden /> Lộ trình mốc tuần (ước tính)
        </li>
      ) : null}
    </ul>
  );
}

/** The same points as text, for screen readers and anyone who prefers a list. */
function PointsList({ points, timeZone }: { points: BandPoint[]; timeZone?: string }) {
  return (
    <ul className={styles.srOnly} aria-label="Các điểm band ước tính">
      {points.map((point) => (
        <li key={`${point.source}-${point.date}-${point.source === "FULL_TEST" ? point.skill : ""}`}>
          {point.source === "PLACEMENT"
            ? `${formatDate(point.date, timeZone)}: bài kiểm tra đầu vào, tổng ${formatBand(point.overallBand)} (ước tính), Reading ${formatBand(point.readingBand)}, Listening ${formatBand(point.listeningBand)}`
            : `${formatDate(point.date, timeZone)}: ${point.skill === "READING" ? "Reading" : "Listening"} cả bài "${point.title}", ${point.correct}/${point.total} câu, ${formatBand(point.band)} (ước tính)`}
        </li>
      ))}
    </ul>
  );
}
