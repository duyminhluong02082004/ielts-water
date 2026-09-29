import type {
  WritingBarChart,
  WritingChart as WritingChartData,
  WritingLineGraphChart,
  WritingMapChart,
  WritingMixedSubChart,
  WritingPieChart,
  WritingProcessChart,
  WritingTableChart,
} from "../../types/writing.types";

// Renders a Task 1 chart from its authored data (WRT-01 §5.2). Plain SVG —
// no charting library, because the three MVP kinds are simple enough that
// a dependency would cost more than it saves, and because the output must
// be deterministic: the same data always draws the same picture the
// examiner-style prompt text describes.

const SERIES_COLORS = ["#0e7490", "#b45309", "#4d7c0f", "#7e22ce", "#be123c"];

const VIEW_W = 640;
const VIEW_H = 340;
const PAD = { top: 24, right: 24, bottom: 64, left: 64 };

function niceMax(values: number[]) {
  const max = Math.max(0, ...values);
  if (max === 0) return 10;
  const magnitude = 10 ** Math.floor(Math.log10(max));
  const normalized = max / magnitude;
  const step = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  return step * magnitude;
}

function Legend({ labels }: { labels: string[] }) {
  return (
    <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-700">
      {labels.map((label, index) => (
        <li key={label} className="flex items-center gap-2">
          <span
            aria-hidden
            className="inline-block h-3 w-3 rounded-sm"
            style={{ background: SERIES_COLORS[index % SERIES_COLORS.length] }}
          />
          {label}
        </li>
      ))}
    </ul>
  );
}

function YAxis({
  max,
  unit,
  label,
  plotH,
}: {
  max: number;
  unit: string;
  label: string;
  plotH: number;
}) {
  const ticks = 5;
  return (
    <g>
      {Array.from({ length: ticks + 1 }, (_, i) => {
        const value = (max / ticks) * i;
        const y = PAD.top + plotH - (value / max) * plotH;
        return (
          <g key={i}>
            <line
              x1={PAD.left}
              x2={VIEW_W - PAD.right}
              y1={y}
              y2={y}
              stroke="#e2e8f0"
              strokeWidth={1}
            />
            <text
              x={PAD.left - 8}
              y={y + 4}
              textAnchor="end"
              fontSize={11}
              fill="#475569"
            >
              {Number.isInteger(value) ? value : value.toFixed(1)}
              {unit === "%" ? "%" : ""}
            </text>
          </g>
        );
      })}
      <text
        transform={`translate(14 ${PAD.top + plotH / 2}) rotate(-90)`}
        textAnchor="middle"
        fontSize={11}
        fill="#334155"
      >
        {label}
      </text>
    </g>
  );
}

function LineGraph({ chart }: { chart: WritingLineGraphChart }) {
  const plotW = VIEW_W - PAD.left - PAD.right;
  const plotH = VIEW_H - PAD.top - PAD.bottom;
  const max = niceMax(chart.series.flatMap((s) => s.values));
  const stepX = chart.xLabels.length > 1 ? plotW / (chart.xLabels.length - 1) : 0;

  const x = (i: number) => PAD.left + i * stepX;
  const y = (v: number) => PAD.top + plotH - (v / max) * plotH;

  return (
    <figure>
      <svg
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        role="img"
        aria-label={`Biểu đồ đường: ${chart.series.map((s) => s.label).join(", ")}`}
        className="h-auto w-full"
      >
        <YAxis max={max} unit={chart.unit} label={chart.yAxisLabel} plotH={plotH} />
        {chart.xLabels.map((label, i) => (
          <text
            key={label}
            x={x(i)}
            y={PAD.top + plotH + 20}
            textAnchor="middle"
            fontSize={11}
            fill="#475569"
          >
            {label}
          </text>
        ))}
        <text
          x={PAD.left + plotW / 2}
          y={VIEW_H - 14}
          textAnchor="middle"
          fontSize={11}
          fill="#334155"
        >
          {chart.xAxisLabel}
        </text>
        {chart.series.map((series, si) => {
          const color = SERIES_COLORS[si % SERIES_COLORS.length];
          const points = series.values.map((v, i) => `${x(i)},${y(v)}`).join(" ");
          return (
            <g key={series.label}>
              <polyline
                points={points}
                fill="none"
                stroke={color}
                strokeWidth={2.5}
                strokeLinejoin="round"
              />
              {series.values.map((v, i) => (
                <circle key={i} cx={x(i)} cy={y(v)} r={3.5} fill={color} />
              ))}
            </g>
          );
        })}
      </svg>
      <Legend labels={chart.series.map((s) => s.label)} />
    </figure>
  );
}

function BarChart({ chart }: { chart: WritingBarChart }) {
  const plotW = VIEW_W - PAD.left - PAD.right;
  const plotH = VIEW_H - PAD.top - PAD.bottom;
  const max = niceMax(chart.series.flatMap((s) => s.values));
  const groupW = plotW / chart.categories.length;
  const barW = (groupW * 0.7) / chart.series.length;

  const y = (v: number) => PAD.top + plotH - (v / max) * plotH;

  return (
    <figure>
      <svg
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        role="img"
        aria-label={`Biểu đồ cột: ${chart.series.map((s) => s.label).join(", ")}`}
        className="h-auto w-full"
      >
        <YAxis max={max} unit={chart.unit} label={chart.valueAxisLabel} plotH={plotH} />
        {chart.categories.map((category, ci) => {
          const groupX = PAD.left + ci * groupW + groupW * 0.15;
          return (
            <g key={category}>
              {chart.series.map((series, si) => {
                const v = series.values[ci] ?? 0;
                return (
                  <rect
                    key={series.label}
                    x={groupX + si * barW}
                    y={y(v)}
                    width={barW - 2}
                    height={PAD.top + plotH - y(v)}
                    fill={SERIES_COLORS[si % SERIES_COLORS.length]}
                    rx={2}
                  />
                );
              })}
              <foreignObject
                x={PAD.left + ci * groupW}
                y={PAD.top + plotH + 6}
                width={groupW}
                height={PAD.bottom - 20}
              >
                <div
                  className="px-1 text-center text-[10px] leading-tight text-slate-600"
                  style={{ wordBreak: "break-word" }}
                >
                  {category}
                </div>
              </foreignObject>
            </g>
          );
        })}
      </svg>
      <Legend labels={chart.series.map((s) => s.label)} />
      <figcaption className="mt-1 text-xs text-slate-500">
        Đơn vị: {chart.unit}
      </figcaption>
    </figure>
  );
}

function Table({ chart }: { chart: WritingTableChart }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr>
            {chart.columns.map((column) => (
              <th
                key={column}
                scope="col"
                className="border-b-2 border-slate-300 bg-slate-50 px-3 py-2 text-left font-semibold text-slate-800"
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {chart.rows.map((row) => (
            <tr key={row.label} className="odd:bg-white even:bg-slate-50/60">
              <th
                scope="row"
                className="border-b border-slate-200 px-3 py-2 text-left font-medium text-slate-800"
              >
                {row.label}
              </th>
              {row.cells.map((cell, i) => (
                <td
                  key={i}
                  className="border-b border-slate-200 px-3 py-2 tabular-nums text-slate-700"
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PieChartView({ chart }: { chart: WritingPieChart }) {
  const total = chart.slices.reduce((sum, slice) => sum + slice.value, 0) || 1;
  const radius = 110;
  const cx = VIEW_W / 2;
  const cy = VIEW_H / 2;

  // Prefix sum of angles up to (not including) each slice, rather than a
  // mutable running total — a reassigned outer-scope variable inside a
  // render-phase .map() trips react-hooks/immutability.
  const startAngles = chart.slices.reduce<number[]>((angles, slice) => {
    const previous = angles.at(-1) ?? -Math.PI / 2; // start at 12 o'clock
    angles.push(previous + (slice.value / total) * Math.PI * 2);
    return angles;
  }, []);

  const arcs = chart.slices.map((slice, index) => {
    const angle = (slice.value / total) * Math.PI * 2;
    const startAngle = index === 0 ? -Math.PI / 2 : startAngles[index - 1];
    const endAngle = startAngle + angle;

    const x1 = cx + radius * Math.cos(startAngle);
    const y1 = cy + radius * Math.sin(startAngle);
    const x2 = cx + radius * Math.cos(endAngle);
    const y2 = cy + radius * Math.sin(endAngle);
    const largeArc = angle > Math.PI ? 1 : 0;

    return {
      key: slice.label,
      path: `M ${cx} ${cy} L ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2} Z`,
      color: SERIES_COLORS[index % SERIES_COLORS.length],
      percent: Math.round((slice.value / total) * 100),
    };
  });

  return (
    <figure>
      <svg
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        role="img"
        aria-label={`Biểu đồ tròn: ${chart.slices.map((s) => s.label).join(", ")}`}
        className="h-auto w-full"
      >
        {arcs.map((arc) => (
          <path key={arc.key} d={arc.path} fill={arc.color} stroke="#fff" strokeWidth={1.5} />
        ))}
      </svg>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-700">
        {chart.slices.map((slice, index) => (
          <li key={slice.label} className="flex items-center gap-2">
            <span
              aria-hidden
              className="inline-block h-3 w-3 rounded-sm"
              style={{ background: SERIES_COLORS[index % SERIES_COLORS.length] }}
            />
            {slice.label} — {arcs[index].percent}%
          </li>
        ))}
      </ul>
      <figcaption className="mt-1 text-xs text-slate-500">Đơn vị: {chart.unit}</figcaption>
    </figure>
  );
}

function ProcessView({ chart }: { chart: WritingProcessChart }) {
  return (
    <ol className="flex flex-col gap-2">
      {chart.steps.map((step, index) => (
        <li key={step.label} className="flex gap-3">
          <div className="flex flex-col items-center">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-cyan-700 text-xs font-bold text-white">
              {index + 1}
            </span>
            {index < chart.steps.length - 1 ? (
              <span aria-hidden className="mt-1 h-full w-px flex-1 bg-slate-300" />
            ) : null}
          </div>
          <div className="pb-3">
            <p className="text-sm font-semibold text-slate-900">{step.label}</p>
            <p className="mt-0.5 text-sm leading-relaxed text-slate-600">{step.description}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

function MapView({ chart }: { chart: WritingMapChart }) {
  return (
    <div>
      <div className="grid grid-cols-2 gap-3 text-center text-xs font-semibold uppercase tracking-wide text-slate-500">
        <div className="rounded-lg bg-slate-100 py-2">{chart.beforeLabel}</div>
        <div className="rounded-lg bg-slate-100 py-2">{chart.afterLabel}</div>
      </div>
      <ul className="mt-3 space-y-2">
        {chart.changes.map((change) => (
          <li key={change.label} className="rounded-lg border border-slate-200 p-3">
            <p className="text-sm font-semibold text-slate-900">{change.label}</p>
            <p className="mt-0.5 text-sm leading-relaxed text-slate-600">{change.description}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function MixedSubChart({ chart }: { chart: WritingMixedSubChart }) {
  switch (chart.kind) {
    case "LINE_GRAPH":
      return <LineGraph chart={chart} />;
    case "BAR_CHART":
      return <BarChart chart={chart} />;
    case "TABLE":
      return <Table chart={chart} />;
    case "PIE_CHART":
      return <PieChartView chart={chart} />;
  }
}

export function WritingChart({ chart }: { chart: WritingChartData }) {
  switch (chart.kind) {
    case "LINE_GRAPH":
      return <LineGraph chart={chart} />;
    case "BAR_CHART":
      return <BarChart chart={chart} />;
    case "TABLE":
      return <Table chart={chart} />;
    case "PIE_CHART":
      return <PieChartView chart={chart} />;
    case "PROCESS":
      return <ProcessView chart={chart} />;
    case "MAP":
      return <MapView chart={chart} />;
    case "MIXED":
      return (
        <div className="space-y-6">
          {chart.charts.map((sub, index) => (
            <div key={index}>
              <MixedSubChart chart={sub} />
            </div>
          ))}
        </div>
      );
  }
}
