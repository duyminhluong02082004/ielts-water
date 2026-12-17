import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Icon } from "../../components/Icon";
import { NotificationBell } from "../../components/NotificationBell";
import { Owl } from "../../components/Owl";
import { WeeklyPlanCard } from "../../components/plan";
import { Card, Eyebrow } from "../../components/ui";
import { displayNameOf, useAccount } from "../../lib/account";
import { api, timeZone } from "../../lib/api";
import { ON_APP, SKILL_HINT, SKILLS, formatStudyTime } from "../../lib/skills";
import { colors, radius, space, type } from "../../lib/theme";

type Streak = {
  currentStreak: number;
  longestStreak: number;
  activeToday: boolean;
  today: { date: string; activities: number; studySeconds: number };
  week: { date: string; activities: number; studySeconds: number }[];
};

const WEEKDAY = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const weekdayOf = (date: string) => {
  const [year, month, day] = date.split("-").map(Number);
  return WEEKDAY[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
};

export default function HomeScreen() {
  const { state } = useAccount();
  const [streak, setStreak] = useState<Streak | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const result = await api<Streak>(`/progress/streak?tz=${encodeURIComponent(timeZone())}`);
    if (result.ok) setStreak(result.data);
  }, []);

  // Re-read whenever Home comes back into view (e.g. after finishing a lesson).
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const name = state.status === "signed-in" ? displayNameOf(state.account) : "";

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.tint }} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={colors.brand} />}
      >
        <View style={styles.hello}>
          <View style={{ flex: 1, gap: 4 }}>
            <Eyebrow>IELTS Water</Eyebrow>
            <Text style={type.title}>Chào {name} 👋</Text>
            <Text style={type.body}>Học từ chính câu mình làm sai.</Text>
          </View>
          <View style={{ alignItems: "center", gap: space.xs }}>
            <NotificationBell />
            <Pressable
              onPress={() => router.push("/tutor")}
              accessibilityRole="button"
              accessibilityLabel="Mở IELTS AI Tutor"
              style={({ pressed }) => (pressed ? { opacity: 0.7 } : null)}
            >
              <Owl size={56} pose="happy" />
            </Pressable>
          </View>
        </View>

        <Card style={{ gap: space.sm }}>
          <View style={styles.streakRow}>
            <View style={[styles.flame, streak?.currentStreak ? null : { opacity: 0.45 }]}>
              <Text style={{ fontSize: 28 }}>🔥</Text>
            </View>
            <View style={{ flex: 1 }}>
              {streak && streak.currentStreak > 0 ? (
                <Text style={styles.streakTitle}>
                  <Text style={styles.streakCount}>{streak.currentStreak}</Text> ngày học liên tiếp
                </Text>
              ) : (
                <Text style={styles.streakTitle}>Bắt đầu chuỗi ngày học</Text>
              )}
              <Text style={[type.small, streak && !streak.activeToday && streak.currentStreak > 0 ? { color: "#b45309", fontWeight: "700" } : null]}>
                {!streak
                  ? "Đang tải…"
                  : streak.activeToday
                    ? `Hôm nay: ${streak.today.activities} bài · ${formatStudyTime(streak.today.studySeconds)} — chuỗi đã được giữ.`
                    : streak.currentStreak > 0
                      ? "Hôm nay bạn chưa làm trọn bài nào — hoàn thành 1 bài để giữ chuỗi."
                      : "Hoàn thành 1 bài hôm nay để bắt đầu chuỗi."}
              </Text>
            </View>
          </View>
          {streak ? (
            <View style={styles.week}>
              {streak.week.map((day) => {
                const active = day.activities > 0;
                const isToday = day.date === streak.today.date;
                return (
                  <View key={day.date} style={styles.day} accessibilityLabel={`${weekdayOf(day.date)}: ${active ? `${day.activities} bài` : "chưa học"}`}>
                    <View style={[styles.dot, active && styles.dotActive, isToday && styles.dotToday]}>
                      {active ? <Icon name="check" size={14} color="#fff" strokeWidth={3} /> : null}
                    </View>
                    <Text style={[styles.dayLabel, isToday && { color: colors.brandStrong }]}>{isToday ? "Nay" : weekdayOf(day.date)}</Text>
                  </View>
                );
              })}
            </View>
          ) : null}
          {streak ? <Text style={type.small}>Dài nhất: {streak.longestStreak} ngày</Text> : null}
        </Card>

        <WeeklyPlanCard compact />

        <Text style={type.heading}>Luyện kỹ năng</Text>
        <View style={styles.grid}>
          {SKILLS.map((skill) => (
            <Pressable
              key={skill.id}
              onPress={() => router.push(ON_APP[skill.id] ?? "/practice")}
              style={({ pressed }) => [styles.skill, { backgroundColor: skill.tint }, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel={`Luyện ${skill.label}`}
            >
              <Icon name={skill.icon} color={colors.navy} size={24} />
              <View style={{ gap: 2 }}>
                <Text style={styles.skillLabel}>{skill.label}</Text>
                <Text style={styles.skillHint} numberOfLines={2}>
                  {SKILL_HINT[skill.id]}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>

        <Pressable onPress={() => router.push("/tutor")} style={({ pressed }) => [pressed && { opacity: 0.9 }]} accessibilityRole="button">
          <Card tone="brand" style={styles.tutorCard}>
            <Owl size={48} />
            <View style={{ flex: 1 }}>
              <Text style={type.heading}>Hỏi IELTS AI Tutor</Text>
              <Text style={type.small}>Mẹo làm bài, giải thích từ vựng, kế hoạch ôn luyện…</Text>
            </View>
            <Icon name="chevronRight" color={colors.brandStrong} />
          </Card>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.md, paddingBottom: 140, gap: space.md },
  hello: { flexDirection: "row", alignItems: "center", gap: space.md, paddingTop: space.sm },
  streakRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  flame: { width: 54, height: 54, borderRadius: radius.md, backgroundColor: colors.fireSoft, borderWidth: 1, borderColor: "#fed7aa", alignItems: "center", justifyContent: "center" },
  streakTitle: { fontSize: 17, fontWeight: "700", color: colors.text },
  streakCount: { fontSize: 28, fontWeight: "800", color: colors.fire },
  week: { flexDirection: "row", justifyContent: "space-between" },
  day: { alignItems: "center", gap: 4 },
  dot: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: colors.border, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface },
  dotActive: { backgroundColor: colors.fire, borderColor: colors.fire },
  dotToday: { borderColor: colors.brand },
  dayLabel: { fontSize: 11, fontWeight: "700", color: colors.textFaint },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  skill: { flexBasis: "47%", flexGrow: 1, borderRadius: radius.lg, padding: space.md, gap: 8, minHeight: 92, justifyContent: "space-between" },
  skillLabel: { fontSize: 16, fontWeight: "800", color: colors.navy },
  skillHint: { fontSize: 12, lineHeight: 16, color: colors.textMuted },
  tutorCard: { flexDirection: "row", alignItems: "center", gap: space.md },
});
