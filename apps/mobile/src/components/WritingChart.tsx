import { ScrollView, StyleSheet, Text, View } from "react-native";
import { colors, radius, space, type } from "../lib/theme";

/**
 * MOB-06 — a Task 1 visual on a phone, as its data: what the learner needs to
 * describe is the figures, and a table of them stays exact and readable at
 * any width (a drawn chart would need guessing at values from pixels). The
 * shapes are the seeded chart JSON the website draws from.
 */

type Series = { label: string; values: number[] };
type Chart =
  | { kind: "LINE_GRAPH"; unit?: string; series: Series[]; xLabels: string[]; xAxisLabel?: string; yAxisLabel?: string }
  | { kind: "BAR_CHART"; unit?: string; series: Series[]; categories: string[]; valueAxisLabel?: string; categoryAxisLabel?: string }
  | { kind: "PIE_CHART"; unit?: string; slices: { label: string; value: number }[]; title?: string }
  | { kind: "TABLE"; columns: string[]; rows: { label: string; cells: (number | string)[] }[]; unit?: string }
  | { kind: "PROCESS"; steps: { label: string; description?: string }[] }
  | { kind: "MAP"; beforeLabel?: string; afterLabel?: string; changes: { label: string; description: string }[] }
  | { kind: "MIXED"; charts: Chart[] };

export function WritingChart({ chart }: { chart: unknown }) {
  const data = chart as Chart | null;
  if (!data || typeof data !== "object" || !("kind" in data)) return null;
  return (
    <View style={{ gap: space.sm }}>
      <Text style={styles.caption}>Số liệu của đề</Text>
      <ChartBody chart={data} />
    </View>
  );
}

function ChartBody({ chart }: { chart: Chart }) {
  switch (chart.kind) {
    case "LINE_GRAPH":
      return (
        <DataTable
          unit={chart.unit}
          axis={[chart.xAxisLabel, chart.yAxisLabel].filter(Boolean).join(" · ")}
          header={chart.xLabels}
          rows={chart.series.map((series) => ({ label: series.label, cells: series.values }))}
        />
      );
    case "BAR_CHART":
      return (
        <DataTable
          unit={chart.unit}
          axis={[chart.categoryAxisLabel, chart.valueAxisLabel].filter(Boolean).join(" · ")}
          header={chart.categories}
          rows={chart.series.map((series) => ({ label: series.label, cells: series.values }))}
        />
      );
    case "TABLE":
      return <DataTable unit={chart.unit} header={chart.columns.slice(1)} corner={chart.columns[0]} rows={chart.rows} />;
    case "PIE_CHART": {
      const max = Math.max(...chart.slices.map((slice) => slice.value), 1);
      return (
        <View style={{ gap: 8 }}>
          {chart.title ? <Text style={type.small}>{chart.title}</Text> : null}
          {chart.unit ? <Text style={type.small}>Đơn vị: {chart.unit}</Text> : null}
          {chart.slices.map((slice) => (
            <View key={slice.label} style={{ gap: 3 }}>
              <View style={styles.sliceHead}>
                <Text style={styles.sliceLabel}>{slice.label}</Text>
                <Text style={styles.sliceValue}>{slice.value}</Text>
              </View>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${(slice.value / max) * 100}%` }]} />
              </View>
            </View>
          ))}
        </View>
      );
    }
    case "PROCESS":
      return (
        <View style={{ gap: 8 }}>
          {chart.steps.map((step, index) => (
            <View key={step.label} style={styles.step}>
              <Text style={styles.stepNumber}>{index + 1}</Text>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.stepLabel}>{step.label}</Text>
                {step.description ? <Text style={type.small}>{step.description}</Text> : null}
              </View>
            </View>
          ))}
        </View>
      );
    case "MAP":
      return (
        <View style={{ gap: 8 }}>
          {chart.beforeLabel || chart.afterLabel ? (
            <Text style={type.small}>
              {chart.beforeLabel} → {chart.afterLabel}
            </Text>
          ) : null}
          {chart.changes.map((change) => (
            <View key={change.label} style={styles.change}>
              <Text style={styles.stepLabel}>{change.label}</Text>
              <Text style={type.small}>{change.description}</Text>
            </View>
          ))}
        </View>
      );
    case "MIXED":
      return (
        <View style={{ gap: space.md }}>
          {chart.charts.map((inner, index) => (
            <ChartBody key={index} chart={inner} />
          ))}
        </View>
      );
    default:
      return null;
  }
}

function DataTable({
  header,
  rows,
  unit,
  axis,
  corner,
}: {
  header: string[];
  rows: { label: string; cells: (number | string)[] }[];
  unit?: string;
  axis?: string;
  corner?: string;
}) {
  return (
    <View style={{ gap: 6 }}>
      {axis ? <Text style={type.small}>{axis}</Text> : null}
      {unit ? <Text style={type.small}>Đơn vị: {unit}</Text> : null}
      {header.length > 3 ? <Text style={type.small}>Vuốt ngang để xem hết bảng →</Text> : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={styles.table}>
          <View style={[styles.tr, styles.thead]}>
            <Text style={[styles.th, styles.first]}>{corner ?? ""}</Text>
            {header.map((cell) => (
              <Text key={cell} style={styles.th}>
                {cell}
              </Text>
            ))}
          </View>
          {rows.map((row, index) => (
            <View key={row.label} style={[styles.tr, index % 2 === 1 && styles.zebra]}>
              <Text style={[styles.td, styles.first, { fontWeight: "700" }]}>{row.label}</Text>
              {row.cells.map((cell, cellIndex) => (
                <Text key={cellIndex} style={styles.td}>
                  {cell}
                </Text>
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  caption: { fontSize: 12, fontWeight: "800", letterSpacing: 0.8, color: colors.brandStrong, textTransform: "uppercase" },
  table: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, overflow: "hidden" },
  tr: { flexDirection: "row" },
  thead: { backgroundColor: colors.brandSoft },
  zebra: { backgroundColor: colors.surfaceMuted },
  th: { width: 84, padding: 8, fontSize: 12, fontWeight: "800", color: colors.brandInk },
  td: { width: 84, padding: 8, fontSize: 14, color: colors.text },
  first: { width: 128 },
  sliceHead: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  sliceLabel: { flex: 1, fontSize: 14, color: colors.text },
  sliceValue: { fontSize: 14, fontWeight: "800", color: colors.text },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.surfaceMuted, overflow: "hidden" },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.brand },
  step: { flexDirection: "row", gap: space.sm, alignItems: "flex-start" },
  stepNumber: {
    width: 26,
    height: 26,
    borderRadius: 13,
    textAlign: "center",
    lineHeight: 26,
    fontWeight: "800",
    color: colors.brandInk,
    backgroundColor: colors.brandSoft,
    overflow: "hidden",
  },
  stepLabel: { fontSize: 15, fontWeight: "700", color: colors.text },
  change: { borderLeftWidth: 3, borderLeftColor: colors.brandSoftBorder, paddingLeft: space.sm, gap: 2 },
});
