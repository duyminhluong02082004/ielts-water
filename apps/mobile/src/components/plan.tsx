import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, G, Line, Polyline, Text as SvgText } from "react-native-svg";
import { getBandProgress, getStudyPlan } from "../lib/learner";
import {
  CHART_NOTE,
  chartSummary,
  ctaLabel,
  etaLine,
  formatBand,
  formatDate,
  formatDayMonth,
  gapLine,
  itemReason,
  itemTitle,
  minutesLabel,
  paceAdvice,
  paceNote,
  planItemRoute,
  progressPercent,
  progressText,
  retakeLine,
  RETAKE_ROUTE,
  stateCopy,
  targetLabel,
  trendLine,
  weekLabel,
  xScale,
  yDomain,
  GOAL_EDIT_ROUTE,
  type BandPoint,
  type BandProgress,
  type StudyPlan,
} from "../lib/learnerRules";
import { timeZone } from "../lib/api";
import { colors, radius, space, type } from "../lib/theme";
import { Button, Card } from "./ui";

/** How many unfinished items the compact card (Home) shows. */
const COMPACT_ITEMS = 3;

/**
 * "Kế hoạch tuần này" — this week's study plan, for a learner who has a goal. Like the streak card it only ever
 * adds to the page: nothing while loading, without a goal, or when the request fails (a placeholder plan would be
 * worse than none). `compact` (Home) shows the next few unfinished items and a way to the whole plan.
 */
export function WeeklyPlanCard({ compact = false, refreshKey = 0 }: { compact?: boolean; /** Bump to reload (pull-to-refresh). */ refreshKey?: number }) {
  const [plan, setPlan] = useState<StudyPlan | null>(null);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void getStudyPlan().then((result) => {
        if (!cancelled && result.ok) setPlan(result.data);
      });
      return () => {
        cancelled = true;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [refreshKey]),
  );

  if (!plan || plan.status !== "READY" || plan.items.length === 0) return null;

  const gap = gapLine(plan);
  const pace = paceNote(plan);
  const warn = plan.pace?.enoughTime === false;
  const unfinished = plan.items.filter((item) => !item.completed);
  const shown = compact ? (unfinished.length > 0 ? unfinished : plan.items).slice(0, COMPACT_ITEMS) : plan.items;

  return (
    <Card>
      <View style={styles.head}>
        <Text style={[type.heading, { flex: 1 }]}>Kế hoạch tuần này</Text>
        <Text style={type.small}>{weekLabel(plan.weekStart, plan.weekEnd)}</Text>
      </View>
      {!compact && gap ? <Text style={type.body}>{gap}</Text> : null}
      {!compact && pace ? <Text style={[styles.pace, warn && styles.paceWarn]}>{pace}</Text> : null}
      <View style={styles.totals}>
        <Text style={styles.totalText}>
          Đã xong {plan.completedItems}/{plan.totalItems} mục
        </Text>
        <Text style={type.small}>Thời gian dự kiến {minutesLabel(plan.minutesPlanned)} (ước tính)</Text>
      </View>

      {shown.map((item) => (
        <View key={item.key} style={[styles.item, item.completed && { opacity: 0.75 }]}>
          <Text style={styles.itemTitle}>{itemTitle(item)}</Text>
          {!compact ? <Text style={type.small}>{itemReason(item)}</Text> : null}
          {item.lessonTitle ? (
            <Text style={type.small}>
              Gợi ý: {item.lessonTitle}
              {item.sectionNumber ? ` · Phần ${item.sectionNumber}` : ""}
            </Text>
          ) : null}
          <View style={styles.meta}>
            <Text style={[styles.metaText, item.completed && { color: colors.success }]}>{item.completed ? "✓ " : ""}{progressText(item)}</Text>
            <View style={styles.meter} accessibilityRole="progressbar" accessibilityLabel={`Đã làm ${progressPercent(item)}%`}>
              <View style={[styles.meterFill, { width: `${progressPercent(item)}%` }]} />
            </View>
            <Text style={type.small}>{minutesLabel(item.minutes)}</Text>
          </View>
          <Button label={ctaLabel(item)} variant={item.completed ? "secondary" : "primary"} onPress={() => router.push(planItemRoute(item.href))} />
        </View>
      ))}

      {compact ? (
        <Pressable accessibilityRole="button" onPress={() => router.navigate("/progress")} style={styles.more}>
          <Text style={styles.moreText}>Xem cả kế hoạch →</Text>
        </Pressable>
      ) : (
        <Text style={type.small}>Kế hoạch được tính lại mỗi tuần từ mục tiêu, bài đầu vào và các lỗi sai gần đây của bạn.</Text>
      )}
    </Card>
  );
}

/**
 * "Tiến bộ band (ước tính)" — the entry-test baseline against the latest sitting, an honest ETA to the goal and the
 * retake button. Nothing while loading or when the request fails.
 */
export function BandProgressCard({ refreshKey = 0 }: { refreshKey?: number }) {
  const [progress, setProgress] = useState<BandProgress | null>(null);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void getBandProgress().then((result) => {
        if (!cancelled && result.ok) setProgress(result.data);
      });
      return () => {
        cancelled = true;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [refreshKey]),
  );

  if (!progress) return null;

  const copy = stateCopy(progress.status);
  const headline = etaLine(progress);
  const advice = paceAdvice(progress);
  const trend = trendLine(progress.trend);
  const retake = retakeLine(progress.retake);
  const { baseline, current } = progress;
  const placementCount = progress.points.filter((point) => point.source === "PLACEMENT").length;

  return (
    <Card>
      <View style={styles.head}>
        <Text style={[type.heading, { flex: 1 }]}>Tiến bộ band (ước tính)</Text>
      </View>
      {baseline && current && baseline.date !== current.date ? (
        <Text style={type.small}>
          Từ {formatDate(baseline.date)} đến {formatDate(current.date)}
        </Text>
      ) : null}

      {baseline && current ? (
        <View style={styles.bands}>
          <BandBox value={formatBand(baseline.overallBand)} label="Đầu vào (ước tính)" sub={formatDate(baseline.date)} />
          <BandBox value={formatBand(current.overallBand)} label="Hiện tại (ước tính)" sub={formatDate(current.date)} />
          {progress.goal ? <BandBox value={formatBand(progress.goal.targetBand)} label="Mục tiêu" sub={`${progress.goal.weeklyHours} giờ học/tuần`} /> : null}
        </View>
      ) : null}

      {copy ? (
        <>
          <Text style={type.body}>{copy.text}</Text>
          <Button label={copy.cta} onPress={() => router.push(copy.route)} />
        </>
      ) : null}

      {headline ? <Text style={[type.body, { color: colors.text, fontWeight: "600" }]}>{headline}</Text> : null}
      {advice ? (
        <View style={[styles.advice, advice.tone === "warn" && styles.adviceWarn, advice.tone === "ok" && styles.adviceOk]}>
          <Text style={{ fontSize: 14, lineHeight: 20, color: advice.tone === "warn" ? "#92400e" : advice.tone === "ok" ? colors.success : colors.brandInk }}>{advice.text}</Text>
          {advice.editGoal ? (
            <Pressable accessibilityRole="link" onPress={() => router.push(GOAL_EDIT_ROUTE)} hitSlop={6} style={{ minHeight: 32, justifyContent: "center" }}>
              <Text style={styles.moreText}>Cập nhật mục tiêu</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {trend ? <Text style={type.body}>{trend}</Text> : null}

      {progress.points.length > 0 ? <BandChart progress={progress} /> : null}
      {placementCount === 1 && baseline ? (
        <Text style={type.small}>
          {progress.retake.availableNow || !progress.retake.nextAvailableAt
            ? "Làm lại bài kiểm tra để thấy thay đổi so với điểm đầu vào."
            : `Làm lại bài kiểm tra sau ngày ${formatDate(progress.retake.nextAvailableAt)} để thấy thay đổi.`}
        </Text>
      ) : null}

      {baseline ? (
        retake.available ? (
          <Button label={retake.label} variant="secondary" onPress={() => router.push(RETAKE_ROUTE)} />
        ) : (
          <Text style={[type.small, { textAlign: "center" }]} accessibilityState={{ disabled: true }}>
            {retake.label}
          </Text>
        )
      ) : null}
    </Card>
  );
}

function BandBox({ value, label, sub }: { value: string; label: string; sub: string }) {
  return (
    <View style={styles.bandBox}>
      <Text style={styles.bandValue}>{value}</Text>
      <Text style={styles.bandLabel}>{label}</Text>
      <Text style={styles.bandSub}>{sub}</Text>
    </View>
  );
}

// ---- the chart ---------------------------------------------------------------------------------------------------

const HEIGHT = 220;
const PAD = { top: 18, right: 14, bottom: 28, left: 30 };
const LABEL_SPACING_PX = 64;
const BRAND = "#0e7490";
const TARGET_COLOR = "#b45309";
const SKILL_SWATCH = { READING: "#06b6d4", LISTENING: "#8b5cf6" } as const;

type PlacementPoint = Extract<BandPoint, { source: "PLACEMENT" }>;
type FullTestPoint = Extract<BandPoint, { source: "FULL_TEST" }>;

/**
 * Overall band over time, drawn with react-native-svg: the entry-test sittings as a line (the first one labelled
 * "Đầu vào"), full-length Reading/Listening tests as hollow markers, the goal as a dashed line. Time-scaled on x. No
 * projection line: the card says "ước tính" in words, the chart does not draw a promise.
 */
export function BandChart({ progress }: { progress: BandProgress }) {
  const [width, setWidth] = useState(0);
  const zone = timeZone();
  return (
    <View style={{ gap: space.xs }}>
      <View onLayout={(event) => setWidth(Math.floor(event.nativeEvent.layout.width))} accessible accessibilityRole="image" accessibilityLabel={chartSummary(progress, zone)}>
        {width > 0 ? <ChartBody progress={progress} width={Math.max(260, width)} timeZone={zone} /> : <View style={{ height: HEIGHT }} />}
      </View>
      <View style={styles.legend}>
        <LegendItem color={BRAND} filled label="Tổng, từ bài kiểm tra đầu vào (ước tính)" />
        <LegendItem color={SKILL_SWATCH.READING} label="Reading, cả bài (ước tính)" />
        <LegendItem color={SKILL_SWATCH.LISTENING} label="Listening, cả bài (ước tính)" />
        <LegendItem color={TARGET_COLOR} dashed label="Mục tiêu" />
      </View>
      <Text style={type.small}>{CHART_NOTE}</Text>
    </View>
  );
}

function LegendItem({ color, label, filled = false, dashed = false }: { color: string; label: string; filled?: boolean; dashed?: boolean }) {
  return (
    <View style={styles.legendItem}>
      {dashed ? (
        <View style={{ width: 14, height: 0, borderTopWidth: 2, borderStyle: "dashed", borderColor: color }} />
      ) : (
        <View style={{ width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: color, backgroundColor: filled ? color : "#fff" }} />
      )}
      <Text style={[type.small, { flex: 1 }]}>{label}</Text>
    </View>
  );
}

function ChartBody({ progress, width, timeZone: zone }: { progress: BandProgress; width: number; timeZone: string }) {
  const target = progress.goal?.targetBand ?? null;
  const placements = useMemo(() => progress.points.filter((point): point is PlacementPoint => point.source === "PLACEMENT"), [progress.points]);
  const fullTests = useMemo(() => progress.points.filter((point): point is FullTestPoint => point.source === "FULL_TEST"), [progress.points]);

  const bandOf = (point: BandPoint) => (point.source === "PLACEMENT" ? point.overallBand : point.band);
  const [low, high] = yDomain(progress.points.map(bandOf), target);
  const times = progress.points.map((point) => new Date(point.date).getTime());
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

  const line = placements.map((point) => `${x(new Date(point.date).getTime()).toFixed(1)},${y(point.overallBand).toFixed(1)}`).join(" ");

  return (
    <Svg width={width} height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`}>
      {ticks.map((tick) => (
        <G key={tick}>
          <Line x1={left} x2={right} y1={y(tick)} y2={y(tick)} stroke="#e2e8f0" strokeWidth={1} />
          <SvgText x={left - 6} y={y(tick) + 4} fontSize={10} fill={colors.textFaint} textAnchor="end">
            {formatBand(tick)}
          </SvgText>
        </G>
      ))}

      {target !== null ? (
        <G>
          <Line x1={left} x2={right} y1={y(target)} y2={y(target)} stroke={TARGET_COLOR} strokeWidth={1.5} strokeDasharray="6 4" />
          <SvgText x={right} y={y(target) - 5} fontSize={10} fontWeight="700" fill={TARGET_COLOR} textAnchor="end">
            {targetLabel(target)}
          </SvgText>
        </G>
      ) : null}

      {dateTicks.map((time) => (
        <SvgText key={time} x={Math.min(right - 8, Math.max(left + 8, x(time)))} y={HEIGHT - 8} fontSize={10} fill={colors.textFaint} textAnchor="middle">
          {formatDayMonth(new Date(time).toISOString(), zone)}
        </SvgText>
      ))}

      {placements.length > 1 ? <Polyline points={line} fill="none" stroke={BRAND} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" /> : null}

      {fullTests.map((point) => (
        <Circle key={`${point.skill}-${point.date}`} cx={x(new Date(point.date).getTime())} cy={y(point.band)} r={5} fill="#fff" stroke={SKILL_SWATCH[point.skill]} strokeWidth={2.5} />
      ))}

      {placements.map((point, index) => {
        const cx = x(new Date(point.date).getTime());
        const cy = y(point.overallBand);
        const first = progress.baseline !== null && point.date === progress.baseline.date;
        const lastOne = index === placements.length - 1;
        const label = first ? `Đầu vào ${formatBand(point.overallBand)}` : lastOne || placements.length <= 4 ? formatBand(point.overallBand) : null;
        const anchor = cx < left + 40 ? "start" : cx > right - 60 ? "end" : "middle";
        return (
          <G key={point.date}>
            <Circle cx={cx} cy={cy} r={5} fill={BRAND} stroke="#fff" strokeWidth={2} />
            {label ? (
              <SvgText x={cx} y={cy + 17} fontSize={10.5} fontWeight="700" fill={BRAND} textAnchor={anchor}>
                {label}
              </SvgText>
            ) : null}
          </G>
        );
      })}
    </Svg>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: space.sm },
  pace: { fontSize: 14, lineHeight: 20, color: colors.brandInk, backgroundColor: colors.brandSoft, borderRadius: radius.md, padding: space.sm, overflow: "hidden" },
  paceWarn: { color: "#92400e", backgroundColor: "#fffbeb" },
  totals: { gap: 2 },
  totalText: { fontSize: 14, fontWeight: "700", color: colors.text },
  item: { gap: 6, paddingTop: space.sm, borderTopWidth: 1, borderTopColor: colors.borderCyan },
  itemTitle: { fontSize: 15, fontWeight: "800", color: colors.text },
  meta: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  metaText: { fontSize: 13, fontWeight: "700", color: colors.textMuted },
  meter: { flex: 1, minWidth: 60, height: 8, borderRadius: 4, backgroundColor: colors.border, overflow: "hidden" },
  meterFill: { height: 8, backgroundColor: colors.brand },
  more: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
  moreText: { fontSize: 14, fontWeight: "700", color: colors.brandStrong },
  bands: { flexDirection: "row", gap: space.xs },
  bandBox: { flex: 1, alignItems: "center", gap: 2, paddingVertical: space.sm, paddingHorizontal: 4, borderRadius: radius.md, backgroundColor: colors.brandSoft, borderWidth: 1, borderColor: colors.brandSoftBorder },
  bandValue: { fontSize: 24, fontWeight: "800", color: colors.brandInk },
  bandLabel: { fontSize: 12, fontWeight: "800", color: colors.text, textAlign: "center" },
  bandSub: { fontSize: 11, color: colors.textFaint, textAlign: "center" },
  advice: { borderRadius: radius.md, padding: space.sm, backgroundColor: colors.brandSoft, gap: 2 },
  adviceWarn: { backgroundColor: "#fffbeb" },
  adviceOk: { backgroundColor: colors.successSoft },
  legend: { gap: 4 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 8 },
});
