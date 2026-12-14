import { useNavigation } from "expo-router";
import { usePreventRemove } from "expo-router/react-navigation";
import { useEffect, useRef, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { confirmAction } from "../lib/confirm";
import { colors, radius, shadow, space, type } from "../lib/theme";
import { Icon } from "./Icon";
import { Card } from "./ui";

/** 3725 → "62:05". */
export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const mm = String(hours > 0 ? minutes : Math.floor(safe / 60)).padStart(2, "0");
  return hours > 0 ? `${hours}:${mm}:${String(seconds).padStart(2, "0")}` : `${mm}:${String(seconds).padStart(2, "0")}`;
}

/**
 * Seconds left until `deadline` (epoch ms), ticking every second; null while
 * there is no sitting. `onExpire` runs once when it reaches zero.
 */
export function useCountdown(deadline: number | null, onExpire: () => void): number | null {
  const [now, setNow] = useState(() => Date.now());
  const expired = useRef(false);
  const latest = useRef(onExpire);
  useEffect(() => {
    latest.current = onExpire;
  });

  useEffect(() => {
    expired.current = false;
    if (deadline === null) return;
    const first = setTimeout(() => setNow(Date.now()), 0);
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [deadline]);

  const remaining = deadline === null ? null : Math.max(0, Math.ceil((deadline - now) / 1000));
  useEffect(() => {
    if (remaining === 0 && !expired.current) {
      expired.current = true;
      latest.current();
    }
  }, [remaining]);
  return remaining;
}

/** Asks before leaving the screen (header back, iOS swipe, Android back) while `active`. */
export function useLeaveGuard(active: boolean, message: string = "Bài làm được lưu trên máy này nhưng đồng hồ vẫn chạy. Bạn có thể quay lại làm tiếp nếu còn giờ.") {
  const navigation = useNavigation();
  usePreventRemove(active, ({ data }) => {
    confirmAction(
      {
        title: "Rời khỏi bài thi?",
        message,
        confirmLabel: "Rời đi",
        cancelLabel: "Ở lại làm bài",
        destructive: true,
      },
      () => navigation.dispatch(data.action),
    );
  });
}

/** The countdown, the answered count and the way into the question overview. */
export function ExamTopBar({ remaining, answered, total, onOverview }: { remaining: number; answered: number; total: number; onOverview: () => void }) {
  const urgent = remaining <= 300;
  return (
    <View style={styles.topBar}>
      <View style={[styles.timer, urgent && styles.timerUrgent]} accessibilityRole="timer" accessibilityLabel={`Còn lại ${formatClock(remaining)}`}>
        <Text style={[styles.timerText, urgent && { color: colors.danger }]}>{formatClock(remaining)}</Text>
      </View>
      <Text style={styles.answered}>
        Đã làm {answered}/{total}
      </Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Tổng quan các câu hỏi" onPress={onOverview} style={styles.overviewButton}>
        <Text style={styles.overviewText}>Tổng quan</Text>
      </Pressable>
    </View>
  );
}

export type OverviewGroup = {
  title: string;
  items: { number: number; answered: boolean; flagged: boolean; onPress: () => void }[];
};

/** Every question as a numbered tile: answered, flagged or still empty. Tap one to jump to it. */
export function ExamOverview({ visible, groups, onClose }: { visible: boolean; groups: OverviewGroup[]; onClose: () => void }) {
  const all = groups.flatMap((group) => group.items);
  const answered = all.filter((item) => item.answered).length;
  const flagged = all.filter((item) => item.flagged).length;
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Đóng" />
      <View style={styles.sheet}>
        <View style={styles.sheetHead}>
          <Text style={type.heading}>Tổng quan câu hỏi</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Đóng" onPress={onClose} hitSlop={12} style={styles.closeButton}>
            <Icon name="close" color={colors.textMuted} />
          </Pressable>
        </View>
        <Text style={type.small}>
          {answered}/{all.length} câu đã làm · {flagged} câu đánh dấu · {all.length - answered} câu chưa làm
        </Text>
        <ScrollView contentContainerStyle={{ gap: space.md, paddingVertical: space.sm }}>
          {groups.map((group) => (
            <View key={group.title} style={{ gap: space.xs }}>
              <Text style={styles.groupTitle}>{group.title}</Text>
              <View style={styles.grid}>
                {group.items.map((item) => (
                  <Pressable
                    key={item.number}
                    accessibilityRole="button"
                    accessibilityLabel={`Câu ${item.number}${item.answered ? ", đã làm" : ", chưa làm"}${item.flagged ? ", đã đánh dấu" : ""}`}
                    onPress={() => {
                      onClose();
                      item.onPress();
                    }}
                    style={[styles.tile, item.answered && styles.tileAnswered, item.flagged && styles.tileFlagged]}
                  >
                    <Text style={[styles.tileText, item.answered && { color: colors.brandInk }]}>{item.number}</Text>
                    {item.flagged ? <Text style={styles.tileFlag}>⚑</Text> : null}
                  </Pressable>
                ))}
              </View>
            </View>
          ))}
          <View style={styles.legend}>
            <Text style={type.small}>Ô xanh: đã làm · ô trắng: chưa làm · ⚑: đánh dấu để xem lại</Text>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

/** Small flag toggle shown on a question while sitting an exam. */
export function FlagButton({ on, onPress }: { on: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={on ? "Bỏ đánh dấu câu này" : "Đánh dấu câu này để xem lại"}
      onPress={onPress}
      hitSlop={6}
      style={[styles.flag, on && styles.flagOn]}
    >
      <Text style={[styles.flagText, on && { color: "#b45309" }]}>⚑</Text>
    </Pressable>
  );
}

/** Score, band estimate (when the test qualifies) and accuracy per question type. */
export function ExamResultCard({
  score,
  maxScore,
  band,
  stats,
  timedOut,
  saveLine,
  onRetrySave,
}: {
  score: number;
  maxScore: number;
  band: number | undefined;
  stats: { label: string; correct: number; total: number }[];
  timedOut: boolean;
  saveLine: string;
  onRetrySave?: (() => void) | null;
}) {
  return (
    <Card tone="brand">
      <Text style={styles.resultLabel}>Kết quả bài thi</Text>
      <Text style={styles.resultScore}>
        {score}/{maxScore} câu đúng
      </Text>
      {band !== undefined ? (
        <View style={styles.bandRow}>
          <Text style={styles.bandValue}>{band.toFixed(1)}</Text>
          <Text style={[type.small, { flex: 1 }]}>Band ước tính — chỉ là ước lượng từ số câu đúng của bài đủ độ dài, không phải điểm chính thức.</Text>
        </View>
      ) : null}
      {timedOut ? <Text style={[type.small, { color: colors.danger }]}>Hết giờ — bài đã được nộp tự động.</Text> : null}
      {stats.length ? (
        <View style={{ gap: 6 }}>
          <Text style={styles.statsTitle}>Theo dạng câu hỏi</Text>
          {stats.map((row) => (
            <View key={row.label} style={styles.statRow}>
              <Text style={styles.statLabel} numberOfLines={2}>
                {row.label}
              </Text>
              <View style={styles.statBar}>
                <View style={[styles.statFill, { width: `${row.total ? Math.round((row.correct / row.total) * 100) : 0}%` }]} />
              </View>
              <Text style={styles.statValue}>
                {row.correct}/{row.total}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      {saveLine ? <Text style={type.small}>{saveLine}</Text> : null}
      {onRetrySave ? (
        <Pressable accessibilityRole="button" onPress={onRetrySave} style={styles.retry}>
          <Text style={styles.retryText}>Lưu lại</Text>
        </Pressable>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  timer: { minWidth: 84, paddingVertical: 8, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.brandSoft, alignItems: "center" },
  timerUrgent: { backgroundColor: colors.dangerSoft },
  timerText: { fontSize: 18, fontWeight: "800", color: colors.brandInk, fontVariant: ["tabular-nums"] },
  answered: { flex: 1, fontSize: 13, fontWeight: "600", color: colors.textMuted },
  overviewButton: { minHeight: 44, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.brandSoftBorder, justifyContent: "center", backgroundColor: colors.brandSoft },
  overviewText: { fontSize: 14, fontWeight: "700", color: colors.brandInk },
  backdrop: { flex: 1, backgroundColor: "rgba(15,23,42,0.35)" },
  sheet: { maxHeight: "80%", backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: space.md, gap: space.xs },
  sheetHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  closeButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  groupTitle: { fontSize: 12, fontWeight: "800", letterSpacing: 0.8, color: colors.navy, textTransform: "uppercase" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  tile: { width: 48, height: 48, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  tileAnswered: { backgroundColor: colors.brandSoft, borderColor: colors.brand },
  tileFlagged: { borderColor: "#f59e0b", borderWidth: 2 },
  tileText: { fontSize: 16, fontWeight: "700", color: colors.textMuted },
  tileFlag: { position: "absolute", top: 0, right: 4, fontSize: 12, color: "#b45309" },
  legend: { paddingTop: space.xs },
  flag: { width: 44, height: 44, marginTop: -8, marginRight: -8, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  flagOn: { backgroundColor: "#fef3c7" },
  flagText: { fontSize: 20, color: colors.textFaint },
  resultLabel: { fontSize: 12, fontWeight: "800", letterSpacing: 1.2, color: colors.brandStrong, textTransform: "uppercase" },
  resultScore: { fontSize: 24, fontWeight: "800", color: colors.text },
  bandRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  bandValue: { fontSize: 34, fontWeight: "800", color: colors.brandInk, minWidth: 64 },
  statsTitle: { fontSize: 12, fontWeight: "800", letterSpacing: 0.8, color: colors.navy, textTransform: "uppercase" },
  statRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  statLabel: { flex: 1.3, fontSize: 13, color: colors.text },
  statBar: { flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.border, overflow: "hidden" },
  statFill: { height: 8, backgroundColor: colors.brand },
  statValue: { width: 40, textAlign: "right", fontSize: 13, fontWeight: "700", color: colors.text },
  retry: { minHeight: 44, borderRadius: radius.md, borderWidth: 1, borderColor: colors.brandSoftBorder, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface, ...shadow.card },
  retryText: { fontSize: 15, fontWeight: "700", color: colors.brandStrong },
});
