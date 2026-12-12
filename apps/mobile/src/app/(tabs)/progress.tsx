import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Icon } from "../../components/Icon";
import { BandProgressCard, WeeklyPlanCard } from "../../components/plan";
import { AiCoachCard } from "../../components/premium";
import { Button, Card, Eyebrow, Loading, Notice } from "../../components/ui";
import { api } from "../../lib/api";
import { SKILLS, formatStudyTime, type SkillId } from "../../lib/skills";
import { colors, radius, space, type } from "../../lib/theme";

type Overview = {
  overall: { completedActivities: number; totalActivities: number; percentage: number; studyTimeSeconds: number; questionsAnswered: number; accuracy: number | null };
  skills: {
    reading: { completedLessons: number; totalLessons: number; percentage: number; accuracy: number | null };
    listening: { completedTests: number; totalTests: number; percentage: number; accuracy: number | null };
    writing: { completedTasks: number; totalTasks: number; percentage: number; averageWords: number | null };
    speaking: { completedTopics: number; totalTopics: number; percentage: number; totalSpeakingSeconds: number };
  };
};

type HistoryItem = { attemptId: string; skill: SkillId; title: string | null; submittedAt: string; score: number | null; maxScore: number | null; bandEstimate: number | null };

export default function ProgressScreen() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  // Bumped on pull-to-refresh so the plan, band and coach cards reload with the rest.
  const [refreshKey, setRefreshKey] = useState(0);

  const load = useCallback(async () => {
    const [o, h] = await Promise.all([api<Overview>("/progress"), api<{ items: HistoryItem[] }>("/progress/history?limit=10")]);
    if (o.ok) setOverview(o.data);
    if (h.ok) setHistory(h.data.items);
    setFailed(!o.ok);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const skillRows = overview
    ? [
        { id: "READING" as const, done: overview.skills.reading.completedLessons, total: overview.skills.reading.totalLessons, pct: overview.skills.reading.percentage, note: overview.skills.reading.accuracy === null ? null : `Chính xác ${overview.skills.reading.accuracy}%` },
        { id: "LISTENING" as const, done: overview.skills.listening.completedTests, total: overview.skills.listening.totalTests, pct: overview.skills.listening.percentage, note: overview.skills.listening.accuracy === null ? null : `Chính xác ${overview.skills.listening.accuracy}%` },
        { id: "WRITING" as const, done: overview.skills.writing.completedTasks, total: overview.skills.writing.totalTasks, pct: overview.skills.writing.percentage, note: overview.skills.writing.averageWords === null ? null : `TB ${overview.skills.writing.averageWords} từ/bài` },
        { id: "SPEAKING" as const, done: overview.skills.speaking.completedTopics, total: overview.skills.speaking.totalTopics, pct: overview.skills.speaking.percentage, note: overview.skills.speaking.totalSpeakingSeconds ? `Đã nói ${formatStudyTime(overview.skills.speaking.totalSpeakingSeconds)}` : null },
      ]
    : [];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.tint }} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); setRefreshKey((key) => key + 1); await load(); setRefreshing(false); }} tintColor={colors.brand} />}
      >
        <View style={{ gap: 4, paddingTop: space.sm }}>
          <Eyebrow>Tiến độ</Eyebrow>
          <Text style={type.title}>Bạn đã đi được bao xa</Text>
        </View>

        <WeeklyPlanCard refreshKey={refreshKey} />
        <BandProgressCard refreshKey={refreshKey} />
        <AiCoachCard refreshKey={refreshKey} />

        {failed ? <Notice tone="danger">Không tải được tiến độ. Kéo xuống để thử lại.</Notice> : null}
        {!overview && !failed ? <Loading /> : null}

        {overview ? (
          <>
            <View style={styles.stats}>
              <Stat label="Hoàn thành" value={`${overview.overall.percentage}%`} note={`${overview.overall.completedActivities}/${overview.overall.totalActivities} bài`} />
              <Stat label="Thời gian học" value={formatStudyTime(overview.overall.studyTimeSeconds)} />
              <Stat label="Câu đã trả lời" value={String(overview.overall.questionsAnswered)} />
              <Stat label="Độ chính xác" value={overview.overall.accuracy === null ? "—" : `${overview.overall.accuracy}%`} />
            </View>

            <Card>
              <Text style={type.heading}>Theo kỹ năng</Text>
              {skillRows.map((row) => {
                const skill = SKILLS.find((candidate) => candidate.id === row.id)!;
                return (
                  <View key={row.id} style={{ gap: 6, paddingVertical: 4 }}>
                    <View style={styles.rowHead}>
                      <Icon name={skill.icon} size={18} color={colors.navy} />
                      <Text style={styles.rowLabel}>{skill.label}</Text>
                      <Text style={type.small}>
                        {row.done}/{row.total}
                        {row.note ? ` · ${row.note}` : ""}
                      </Text>
                    </View>
                    <View style={styles.bar}>
                      <View style={[styles.barFill, { width: `${Math.min(100, row.pct)}%` }]} />
                    </View>
                  </View>
                );
              })}
            </Card>

            <Card tone="brand">
              <Text style={type.heading}>Bạn hay sai ở đâu?</Text>
              <Text style={type.body}>Xem dạng câu hay sai, lỗi lặp lại và nên luyện gì tiếp.</Text>
              <Button label="Xem phân tích lỗi sai" onPress={() => router.push("/insights")} />
            </Card>

            <Card>
              <Text style={type.heading}>Bài làm gần đây</Text>
              {history.length === 0 ? <Text style={type.body}>Chưa có bài nào. Làm một bài để bắt đầu nhé!</Text> : null}
              {history.map((item) => {
                const skill = SKILLS.find((candidate) => candidate.id === item.skill);
                return (
                  <View key={item.attemptId} style={styles.historyRow}>
                    {skill ? <Icon name={skill.icon} size={18} color={colors.brandStrong} /> : null}
                    <View style={{ flex: 1 }}>
                      <Text style={styles.historyTitle} numberOfLines={1}>
                        {item.title ?? "Nội dung không còn trên hệ thống"}
                      </Text>
                      <Text style={type.small}>{new Date(item.submittedAt).toLocaleDateString("vi-VN")}</Text>
                    </View>
                    <Text style={styles.historyScore}>
                      {item.score !== null && item.maxScore ? `${item.score}/${item.maxScore}` : item.bandEstimate !== null ? `Band ${item.bandEstimate}` : ""}
                    </Text>
                  </View>
                );
              })}
              <Button label="Xem toàn bộ lịch sử" variant="secondary" onPress={() => router.push("/history")} />
            </Card>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <View style={styles.stat}>
      <Text style={type.small}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
      {note ? <Text style={type.small}>{note}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.md, paddingBottom: 140, gap: space.md },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  stat: { flexBasis: "47%", flexGrow: 1, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderCyan, padding: space.md, gap: 2 },
  statValue: { fontSize: 22, fontWeight: "800", color: colors.text },
  rowHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  rowLabel: { flex: 1, fontSize: 15, fontWeight: "700", color: colors.text },
  bar: { height: 8, borderRadius: 4, backgroundColor: colors.brandSoft, overflow: "hidden" },
  barFill: { height: 8, borderRadius: 4, backgroundColor: colors.brand },
  historyRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6, borderTopWidth: 1, borderTopColor: colors.borderCyan },
  historyTitle: { fontSize: 14, fontWeight: "600", color: colors.text },
  historyScore: { fontSize: 13, fontWeight: "700", color: colors.brandStrong },
});
