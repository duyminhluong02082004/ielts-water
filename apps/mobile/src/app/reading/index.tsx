import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Icon } from "../../components/Icon";
import { Button, Card, Eyebrow, Loading, Notice, Screen } from "../../components/ui";
import { listReadingLessons, QUESTION_TYPE_LABEL, type ReadingLessonSummary } from "../../lib/reading";
import { colors, radius, space, type } from "../../lib/theme";

/** MOB-04 — the Reading lessons, from the API. */
export default function ReadingLessonsScreen() {
  const [lessons, setLessons] = useState<ReadingLessonSummary[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    const result = await listReadingLessons();
    if (result.ok) setLessons(result.data);
    else setFailed(true);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void listReadingLessons().then((result) => {
      if (cancelled) return;
      if (result.ok) setLessons(result.data);
      else setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Screen edges={[]}>
      <View style={{ gap: 4 }}>
        <Eyebrow>Reading</Eyebrow>
        <Text style={type.title}>Chọn bài đọc</Text>
        <Text style={type.body}>Luyện tập có đáp án kèm bằng chứng trong bài, hoặc thi thử có giờ (60 phút) với đề đủ 3 đoạn.</Text>
      </View>

      {failed ? (
        <>
          <Notice tone="danger">Không tải được danh sách bài. Kiểm tra mạng rồi thử lại.</Notice>
          <Button label="Thử lại" onPress={() => void load()} />
        </>
      ) : !lessons ? (
        <Loading label="Đang tải bài đọc…" />
      ) : (
        lessons.map((lesson) => (
          <Pressable
            key={lesson.slug}
            accessibilityRole="button"
            accessibilityLabel={`Mở bài ${lesson.title}`}
            onPress={() => router.push({ pathname: "/reading/[slug]", params: { slug: lesson.slug } })}
            style={({ pressed }) => [pressed && { opacity: 0.85 }]}
          >
            <Card>
              <View style={styles.row}>
                <View style={styles.icon}>
                  <Icon name="reading" color={colors.navy} size={22} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={type.heading}>{lesson.title}</Text>
                  <Text style={type.small}>
                    {lesson.passageCount > 1 ? `${lesson.passageCount} passages · ` : ""}
                    {lesson.questionCount} câu hỏi
                  </Text>
                </View>
              </View>
              <View style={styles.tags}>
                {lesson.questionTypes.slice(0, 4).map((questionType) => (
                  <Text key={questionType} style={styles.tag}>
                    {QUESTION_TYPE_LABEL[questionType] ?? questionType}
                  </Text>
                ))}
                {lesson.questionTypes.length > 4 ? <Text style={styles.tag}>+{lesson.questionTypes.length - 4}</Text> : null}
              </View>
            </Card>
          </Pressable>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space.sm },
  icon: { width: 44, height: 44, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: "#e0f7fa" },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  tag: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.textMuted,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
    overflow: "hidden",
  },
});
