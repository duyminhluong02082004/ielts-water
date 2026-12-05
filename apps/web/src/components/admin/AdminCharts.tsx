"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import styles from "./AdminDashboard.module.css";

/*
 * ADM-03 — small inline-SVG charts for the admin dashboard (no chart library).
 * Marks carry the series colour; every number and label uses text tokens.
 * Every chart has a table twin (toggle) so no value depends on hover.
 */

export type Tip = { x: number; y: number; title: string; rows: { color?: string; name: string; value: string }[] };

export const SERIES = { blue: "var(--viz-1)", orange: "var(--viz-2)", aqua: "var(--viz-3)", muted: "var(--viz-muted)" } as const;

const fmt = (n: number) => n.toLocaleString("vi-VN");
/** Compact only when it would not fit: 1.234 stays, 12.345 becomes 12,3K. */
const compact = (n: number) => (n >= 10000 ? `${(n / 1000).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}K` : fmt(n));

/** A round axis maximum and step for roughly `ticks` gridlines. */
function niceScale(max: number, ticks = 4): { max: number; step: number } {
  const safe = Math.max(max, 1);
  const raw = safe / ticks;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const unit = [1, 2, 5, 10].find((u) => u * pow >= raw) ?? 10;
  const step = Math.max(1, unit * pow);
  return { max: Math.ceil(safe / step) * step, step };
}

function useWidth(): [React.RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

function Tooltip({ tip, width }: { tip: Tip | null; width: number }) {
  if (!tip) return null;
  const left = Math.min(Math.max(tip.x, 78), Math.max(width - 78, 78));
  return (
    <div className={styles.tooltip} style={{ left, top: Math.max(tip.y - 10, 0) }} aria-hidden="true">
      <div className={styles.tooltipTitle}>{tip.title}</div>
      {tip.rows.map((row) => (
        <div key={row.name} className={styles.tooltipRow}>
          {row.color ? <span className={styles.tooltipKey} style={{ background: row.color }} /> : null}
          <strong>{row.value}</strong>
          <span>{row.name}</span>
        </div>
      ))}
    </div>
  );
}

/** Card with title, optional legend and the chart / table-view toggle. */
export function ChartCard({
  title,
  subtitle,
  legend,
  chart,
  table,
  empty,
  headline,
}: {
  title: string;
  subtitle?: string;
  legend?: { name: string; color: string }[];
  chart: ReactNode;
  table: ReactNode;
  empty?: string | null;
  headline?: ReactNode;
}) {
  const [showTable, setShowTable] = useState(false);
  return (
    <figure className={styles.chartCard}>
      <figcaption className={styles.chartHead}>
        <div>
          <h2 className={styles.chartTitle}>{title}</h2>
          {subtitle ? <p className={styles.chartSub}>{subtitle}</p> : null}
        </div>
        {empty ? null : (
          <button type="button" className={styles.tableToggle} aria-pressed={showTable} onClick={() => setShowTable((value) => !value)}>
            {showTable ? "Xem biểu đồ" : "Xem dạng bảng"}
          </button>
        )}
      </figcaption>
      {headline}
      {empty ? (
        <p className={styles.chartEmpty}>{empty}</p>
      ) : showTable ? (
        <div className={styles.tableTwin}>{table}</div>
      ) : (
        <>
          {legend && legend.length > 1 ? (
            <ul className={styles.legend}>
              {legend.map((item) => (
                <li key={item.name}>
                  <span className={styles.legendKey} style={{ background: item.color }} />
                  {item.name}
                </li>
              ))}
            </ul>
          ) : null}
          {chart}
        </>
      )}
    </figure>
  );
}

export function DataTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <table className={styles.dataTable}>
      <thead>
        <tr>
          {head.map((cell, index) => (
            <th key={cell} className={index === 0 ? undefined : styles.num}>
              {cell}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={String(row[0])}>
            {row.map((cell, index) => (
              <td key={index} className={index === 0 ? undefined : styles.num}>
                {typeof cell === "number" ? fmt(cell) : cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** A column with a square baseline and a 4px rounded top. */
function columnPath(x: number, y: number, w: number, h: number): string {
  const r = Math.min(4, h / 2, w / 2);
  return `M${x},${y + h}L${x},${y + r}Q${x},${y} ${x + r},${y}L${x + w - r},${y}Q${x + w},${y} ${x + w},${y + r}L${x + w},${y + h}Z`;
}

type GroupSeries = { name: string; color: string; values: number[] };

/** Grouped columns: one group per category, one column per series. */
export function GroupedColumns({ categories, series, summary }: { categories: string[]; series: GroupSeries[]; summary: string }) {
  const [ref, measured] = useWidth();
  const width = measured || 320;
  const [tip, setTip] = useState<Tip | null>(null);
  const [hot, setHot] = useState<number | null>(null);
  const height = 220;
  const m = { l: 40, r: 8, t: 18, b: 26 };
  const pw = Math.max(width - m.l - m.r, 40);
  const ph = height - m.t - m.b;
  const { max, step } = niceScale(Math.max(...series.flatMap((s) => s.values)));
  const y = (value: number) => m.t + ph - (value / max) * ph;
  const band = pw / categories.length;
  const barW = Math.max(6, Math.min(24, (band - 14) / series.length - 2));
  const ticks: number[] = [];
  for (let t = 0; t <= max; t += step) ticks.push(t);

  const show = (index: number, x: number) => {
    setHot(index);
    setTip({ x, y: Math.min(...series.map((s) => y(s.values[index]))), title: categories[index], rows: series.map((s) => ({ color: s.color, name: s.name, value: fmt(s.values[index]) })) });
  };
  const hide = () => {
    setHot(null);
    setTip(null);
  };

  return (
    <div ref={ref} className={styles.plot} onPointerLeave={hide}>
      <svg width={width} height={height} role="group" aria-label={summary}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={m.l} x2={width - m.r} y1={y(t)} y2={y(t)} className={t === 0 ? styles.axis : styles.grid} />
            <text x={m.l - 6} y={y(t) + 4} textAnchor="end" className={styles.tick}>
              {compact(t)}
            </text>
          </g>
        ))}
        {categories.map((category, index) => {
          const cx = m.l + band * index + band / 2;
          const total = series.length * barW + (series.length - 1) * 2;
          return (
            <g key={category}>
              {hot === index ? <rect x={m.l + band * index + 2} y={m.t} width={band - 4} height={ph} className={styles.hoverBand} /> : null}
              {series.map((s, si) => {
                const value = s.values[index];
                const bx = cx - total / 2 + si * (barW + 2);
                const h = (value / max) * ph;
                return (
                  <g key={s.name}>
                    {value > 0 ? <path d={columnPath(bx, y(value), barW, h)} fill={s.color} /> : null}
                    {value > 0 ? (
                      <text x={bx + barW / 2} y={y(value) - 5} textAnchor="middle" className={styles.valueLabel}>
                        {compact(value)}
                      </text>
                    ) : null}
                  </g>
                );
              })}
              <text x={cx} y={height - 8} textAnchor="middle" className={styles.tick}>
                {category}
              </text>
              <rect
                x={m.l + band * index}
                y={m.t}
                width={band}
                height={ph + m.b}
                fill="transparent"
                tabIndex={0}
                role="img"
                aria-label={`${category}: ${series.map((s) => `${s.name} ${s.values[index]}`).join(", ")}`}
                className={styles.hit}
                onPointerMove={() => show(index, cx)}
                onFocus={() => show(index, cx)}
                onBlur={hide}
              />
            </g>
          );
        })}
      </svg>
      <Tooltip tip={tip} width={width} />
    </div>
  );
}

const ddmm = (iso: string) => {
  const [, month, day] = iso.split("-");
  return `${day}/${month}`;
};

/** One series over time: a hairline-grid area chart with a snapping crosshair. */
export function TrendArea({ days, color, name, summary }: { days: { date: string; value: number }[]; color: string; name: string; summary: string }) {
  const [ref, measured] = useWidth();
  const width = measured || 320;
  const [active, setActive] = useState<number | null>(null);
  const height = 150;
  const m = { l: 34, r: 12, t: 12, b: 24 };
  const pw = Math.max(width - m.l - m.r, 40);
  const ph = height - m.t - m.b;
  const n = days.length;
  const { max, step } = niceScale(Math.max(...days.map((d) => d.value)), 3);
  const x = (i: number) => m.l + (n > 1 ? (i / (n - 1)) * pw : pw / 2);
  const y = (v: number) => m.t + ph - (v / max) * ph;
  const line = days.map((d, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(d.value).toFixed(1)}`).join("");
  const area = `${line}L${x(n - 1).toFixed(1)},${y(0)}L${x(0).toFixed(1)},${y(0)}Z`;
  const ticks: number[] = [];
  for (let t = 0; t <= max; t += step) ticks.push(t);
  const xLabels = [n - 1, n - 5, n - 9, n - 13].filter((i) => i >= 0);

  const nearest = (event: PointerEvent<SVGRectElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - box.left) / box.width;
    setActive(Math.min(n - 1, Math.max(0, Math.round(ratio * (n - 1)))));
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.key === "ArrowLeft") setActive((i) => Math.max(0, (i ?? n - 1) - 1));
    else if (event.key === "ArrowRight") setActive((i) => Math.min(n - 1, (i ?? n - 1) + 1));
    else return;
    event.preventDefault();
  };
  const tip: Tip | null = active === null ? null : { x: x(active), y: y(days[active].value), title: ddmm(days[active].date), rows: [{ color, name, value: fmt(days[active].value) }] };
  const shown = active ?? n - 1;

  return (
    <div ref={ref} className={styles.plot} role="group" aria-label={`${name}, 14 ngày gần nhất. Dùng phím mũi tên trái và phải để xem từng ngày.`} tabIndex={0} onKeyDown={onKey} onFocus={() => setActive((i) => i ?? n - 1)} onBlur={() => setActive(null)} onPointerLeave={() => setActive(null)}>
      <svg width={width} height={height} role="img" aria-label={summary}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={m.l} x2={width - m.r} y1={y(t)} y2={y(t)} className={t === 0 ? styles.axis : styles.grid} />
            <text x={m.l - 6} y={y(t) + 4} textAnchor="end" className={styles.tick}>
              {compact(t)}
            </text>
          </g>
        ))}
        {xLabels.map((i) => (
          <text key={i} x={x(i)} y={height - 7} textAnchor={i === n - 1 ? "end" : "middle"} className={styles.tick}>
            {ddmm(days[i].date)}
          </text>
        ))}
        <path d={area} fill={color} fillOpacity={0.1} />
        <path d={line} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {active !== null ? <line x1={x(active)} x2={x(active)} y1={m.t} y2={y(0)} className={styles.axis} /> : null}
        <circle cx={x(shown)} cy={y(days[shown].value)} r={6} className={styles.ring} />
        <circle cx={x(shown)} cy={y(days[shown].value)} r={4} fill={color} />
        <rect x={m.l} y={m.t} width={pw} height={ph + 8} fill="transparent" onPointerMove={nearest} onPointerDown={nearest} />
      </svg>
      <Tooltip tip={tip} width={width} />
      <span className={styles.srOnly} aria-live="polite">
        {active === null ? "" : `${ddmm(days[active].date)}: ${fmt(days[active].value)} ${name.toLowerCase()}`}
      </span>
    </div>
  );
}

/** Ranked horizontal bars, one hue; the value sits at the tip. */
export function HorizontalBars({
  items,
  color,
  format = fmt,
  scaleMax,
}: {
  items: { name: string; value: number }[];
  color: string;
  format?: (value: number) => string;
  scaleMax?: number;
}) {
  const [ref, width] = useWidth();
  const [tip, setTip] = useState<Tip | null>(null);
  const max = Math.max(scaleMax ?? 0, ...items.map((item) => Math.abs(item.value)), 1);
  const total = items.reduce((sum, item) => sum + Math.abs(item.value), 0);
  const show = (item: { name: string; value: number }, el: HTMLElement, clientX?: number) => {
    const host = ref.current;
    if (!host) return;
    const hostBox = host.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    const share = total > 0 ? `${Math.round((Math.abs(item.value) / total) * 100)}% của tổng${item.value < 0 ? " (số âm)" : ""}` : "chưa có";
    setTip({ x: (clientX ?? box.left + box.width / 2) - hostBox.left, y: box.top - hostBox.top, title: item.name, rows: [{ color, name: share, value: format(item.value) }] });
  };
  return (
    <div ref={ref} className={styles.hbars} onPointerLeave={() => setTip(null)}>
      {items.map((item) => (
        <div
          key={item.name}
          className={styles.hrow}
          tabIndex={0}
          onPointerMove={(event) => show(item, event.currentTarget, event.clientX)}
          onFocus={(event) => show(item, event.currentTarget)}
          onBlur={() => setTip(null)}
        >
          <span className={styles.hname}>{item.name}</span>
          <span className={styles.htrack}>
            {item.value !== 0 ? <span className={styles.hbar} style={{ width: `${Math.max((Math.abs(item.value) / max) * 100, 1.5)}%`, background: color, opacity: item.value < 0 ? 0.45 : 1 }} /> : null}
          </span>
          <span className={styles.hvalue}>{format(item.value)}</span>
        </div>
      ))}
      <Tooltip tip={tip} width={width || 320} />
    </div>
  );
}
