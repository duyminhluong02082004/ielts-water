import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Button, Card, Eyebrow, Loading, Notice, Screen } from "../../../components/ui";
import { listOpenLessonIds, liveLessonIdFor, listMockTests, type MockTestSummary } from "../../../lib/examiner";
import { listTopics } from "../../../lib/speaking";
import { colors, space, type } from "../../../lib/theme";

const DIFFICULTY: Record<string, string> = { EASY: "Dễ", MEDIUM: "Trung bình", HARD: "Khó" };

/** MOB-14 — the full Speaking mock tests (Part 1 → 2 → 3), taken with the AI examiner. */
export default function SpeakingMockListScreen() {
  const [tests, setTests] = useState<MockTestSummary[] | null>(null);
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  useFocusEffect(
    useCallback(() => {
    void retry; // "Thử lại" bumps it, so the screen loads again
    let cancelled = false;
    void (async () => {
      const [list, p1, p2, p3, attempts] = await Promise.all([listMockTests(), listTopics(1), listTopics(2), listTopics(3), listOpenLessonIds()]);
      if (cancelled) return;
      if (!list.ok) {
        setFailed(true);
        return;
      }
      setTitles(Object.fromEntries([p1, p2, p3].flatMap((result) => (result.ok ? result.data.items.map((topic) => [topic.slug, topic.title] as const) : []))));
      setOpen(attempts);
      setTests(list.data.items);
    })();
    return () => {
      cancelled = true;
    };
    }, [retry]),
  );

  return (
    <Screen edges={[]}>
      <View style={{ gap: 4 }}>
        <Eyebrow>Speaking · Thi thử đầy đủ</Eyebrow>
        <Text style={type.title}>Thi thử với giám khảo AI</Text>
        <Text style={type.body}>
          Giám khảo Owl hỏi bằng giọng nói, lắng nghe bạn trả lời và hỏi thêm dựa trên chính câu bạn vừa nói. Part 1 → Part 2 (1 phút chuẩn bị) → Part 3, khoảng 12–15 phút.
        </Text>
      </View>

      {failed ? (
        <>
          <Notice tone="danger">Không tải được danh sách đề. Kiểm tra mạng rồi thử lại.</Notice>
          <Button label="Thử lại" onPress={() => {
              setFailed(false);
              setRetry((value) => value + 1);
            }} />
        </>
      ) : !tests ? (
        <Loading label="Đang tải đề thi…" />
      ) : tests.length === 0 ? (
        <Notice>Chưa có đề thi thử nào.</Notice>
      ) : (
        tests.map((test, index) => {
          const unfinished = open.has(liveLessonIdFor(test.slug));
          return (
            <Pressable
              key={test.slug}
              accessibilityRole="button"
              accessibilityLabel={`${unfinished ? "Tiếp tục" : "Bắt đầu"} ${test.title}`}
              onPress={() => router.push({ pathname: "/speaking/mock/[slug]", params: { slug: test.slug } })}
              style={({ pressed }) => [pressed && { opacity: 0.85 }]}
            >
              <Card>
                <Text style={styles.meta}>
                  Đề {index + 1} · {DIFFICULTY[test.difficulty] ?? test.difficulty} · band {test.estimatedBand}
                  {unfinished ? " · đang làm dở" : ""}
                </Text>
                <Text style={type.heading}>{test.title}</Text>
                <Text style={type.small}>Part 1: {test.part1TopicSlugs.map((slug) => titles[slug] ?? "—").join(" · ")}</Text>
                <Text style={type.small}>Part 2: {titles[test.part2TopicSlug] ?? "—"}</Text>
                <Text style={type.small}>Part 3: {titles[test.part3TopicSlug] ?? "—"}</Text>
                <Text style={styles.cta}>{unfinished ? "Tiếp tục bài thi →" : "Thi với giám khảo →"}</Text>
              </Card>
            </Pressable>
          );
        })
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  meta: { fontSize: 12, fontWeight: "700", color: colors.textFaint, marginBottom: space.xs / 2 },
  cta: { fontSize: 14, fontWeight: "800", color: colors.brandStrong, marginTop: space.xs },
});
