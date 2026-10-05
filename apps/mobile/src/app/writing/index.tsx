import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Button, Card, Eyebrow, Loading, Notice, Screen } from "../../components/ui";
import { CATEGORY_LABEL, listWritingTasks, type WritingTaskSummary } from "../../lib/writing";
import { colors, radius, space, type } from "../../lib/theme";

/** MOB-06 — the Writing prompts, Task 1 or Task 2. */
export default function WritingTasksScreen() {
  const [task, setTask] = useState<1 | 2>(2);
  const [tasks, setTasks] = useState<Record<1 | 2, WritingTaskSummary[] | undefined>>({ 1: undefined, 2: undefined });
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (tasks[task]) return;
    let cancelled = false;
    void listWritingTasks(task).then((result) => {
      if (cancelled) return;
      if (result.ok) {
        setFailed(false);
        setTasks((current) => ({ ...current, [task]: result.data.items }));
      } else setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, [task, tasks, attempt]);

  const list = tasks[task];

  return (
    <Screen edges={[]}>
      <View style={{ gap: 4 }}>
        <Eyebrow>Writing</Eyebrow>
        <Text style={type.title}>Chọn đề viết</Text>
        <Text style={type.body}>Viết ngay trên điện thoại — bản nháp tự lưu trên máy. Nộp xong, AI chấm theo 4 tiêu chí IELTS.</Text>
      </View>

      <View style={styles.segment}>
        {([1, 2] as const).map((value) => (
          <Pressable
            key={value}
            accessibilityRole="tab"
            accessibilityState={{ selected: task === value }}
            onPress={() => setTask(value)}
            style={[styles.segmentItem, task === value && styles.segmentActive]}
          >
            <Text style={[styles.segmentText, task === value && { color: colors.brandInk }]}>Task {value}</Text>
          </Pressable>
        ))}
      </View>

      {failed ? (
        <>
          <Notice tone="danger">Không tải được danh sách đề. Kiểm tra mạng rồi thử lại.</Notice>
          <Button label="Thử lại" onPress={() => setAttempt((value) => value + 1)} />
        </>
      ) : !list ? (
        <Loading label="Đang tải đề…" />
      ) : (
        list.map((item) => (
          <Pressable
            key={item.slug}
            accessibilityRole="button"
            accessibilityLabel={`Mở đề ${item.title}`}
            onPress={() => router.push({ pathname: "/writing/[slug]", params: { slug: item.slug } })}
            style={({ pressed }) => [pressed && { opacity: 0.85 }]}
          >
            <Card>
              <View style={styles.tags}>
                <Text style={styles.tag}>{CATEGORY_LABEL[item.category] ?? item.category}</Text>
                <Text style={styles.meta}>
                  {item.minimumWords}+ từ · {item.recommendedMinutes} phút · band {item.estimatedBand}
                </Text>
              </View>
              <Text style={type.heading}>{item.title}</Text>
              <Text style={type.body} numberOfLines={3}>
                {item.promptText}
              </Text>
            </Card>
          </Pressable>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  segment: { flexDirection: "row", backgroundColor: "#e2f3f8", borderRadius: radius.pill, padding: 4 },
  segmentItem: { flex: 1, paddingVertical: 9, borderRadius: radius.pill, alignItems: "center" },
  segmentActive: { backgroundColor: colors.surface },
  segmentText: { fontSize: 14, fontWeight: "700", color: colors.textMuted },
  tags: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.xs },
  tag: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.brandInk,
    backgroundColor: colors.brandSoft,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
    overflow: "hidden",
  },
  meta: { fontSize: 12, color: colors.textFaint },
});
