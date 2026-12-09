import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Button, Card, Eyebrow, Loading, Notice, Screen } from "../../components/ui";
import { listTopics, type SpeakingTopicSummary } from "../../lib/speaking";
import { colors, radius, space, type } from "../../lib/theme";

const PART_HINT: Record<number, string> = {
  1: "Câu hỏi ngắn về bản thân — trả lời khoảng 30 giây mỗi câu.",
  2: "Cue card: 1 phút chuẩn bị, nói tối đa 2 phút.",
  3: "Thảo luận sâu hơn — giải thích, so sánh, đưa ví dụ.",
};

/** MOB-07 — Speaking topics, Part 1, 2 or 3. */
export default function SpeakingTopicsScreen() {
  const [part, setPart] = useState(1);
  const [topics, setTopics] = useState<Record<number, SpeakingTopicSummary[] | undefined>>({});
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (topics[part]) return;
    let cancelled = false;
    void listTopics(part).then((result) => {
      if (cancelled) return;
      if (result.ok) {
        setFailed(false);
        setTopics((current) => ({ ...current, [part]: result.data.items }));
      } else setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, [part, topics, retry]);

  const list = topics[part];

  return (
    <Screen edges={[]}>
      <View style={{ gap: 4 }}>
        <Eyebrow>Speaking</Eyebrow>
        <Text style={type.title}>Chọn chủ đề</Text>
        <Text style={type.body}>Ghi âm câu trả lời bằng micro điện thoại, nghe lại, rồi nhận nhận xét phát âm và chấm AI.</Text>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Thi thử Speaking với giám khảo AI"
        onPress={() => router.push("/speaking/mock")}
        style={({ pressed }) => [pressed && { opacity: 0.85 }]}
      >
        <Card tone="brand">
          <Text style={styles.meta}>MỚI · GIÁM KHẢO AI</Text>
          <Text style={type.heading}>Thi thử Speaking</Text>
          <Text style={type.body}>Thi cả Part 1 → 2 → 3 bằng giọng nói với giám khảo Owl, được hỏi thêm như thi thật.</Text>
        </Card>
      </Pressable>
      <Button label="Lịch sử Speaking" variant="secondary" onPress={() => router.push("/speaking/history")} />

      <View style={styles.segment}>
        {[1, 2, 3].map((value) => (
          <Pressable
            key={value}
            accessibilityRole="tab"
            accessibilityState={{ selected: part === value }}
            onPress={() => setPart(value)}
            style={[styles.segmentItem, part === value && styles.segmentActive]}
          >
            <Text style={[styles.segmentText, part === value && { color: colors.brandInk }]}>Part {value}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={type.small}>{PART_HINT[part]}</Text>

      {failed ? (
        <>
          <Notice tone="danger">Không tải được chủ đề. Kiểm tra mạng rồi thử lại.</Notice>
          <Button label="Thử lại" onPress={() => setRetry((value) => value + 1)} />
        </>
      ) : !list ? (
        <Loading label="Đang tải chủ đề…" />
      ) : (
        list.map((topic) => (
          <Pressable
            key={topic.slug}
            accessibilityRole="button"
            accessibilityLabel={`Mở chủ đề ${topic.title}`}
            onPress={() => router.push({ pathname: "/speaking/[slug]", params: { slug: topic.slug } })}
            style={({ pressed }) => [pressed && { opacity: 0.85 }]}
          >
            <Card>
              <Text style={styles.meta}>
                {topic.questionCount} câu · band {topic.estimatedBand}
              </Text>
              <Text style={type.heading}>{topic.title}</Text>
              <Text style={type.body} numberOfLines={2}>
                {topic.preview}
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
  meta: { fontSize: 12, fontWeight: "700", color: colors.textFaint, marginBottom: space.xs / 2 },
});
