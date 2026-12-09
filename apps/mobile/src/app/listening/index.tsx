import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Icon } from "../../components/Icon";
import { Button, Card, Eyebrow, Loading, Notice, Screen } from "../../components/ui";
import { listListeningTests, type ListeningTestSummary } from "../../lib/listening";
import { colors, radius, space, type } from "../../lib/theme";

const DIFFICULTY: Record<string, string> = { EASY: "Dễ", MEDIUM: "Trung bình", HARD: "Khó" };

/** MOB-05 — the Listening tests, each practised one section at a time. */
export default function ListeningTestsScreen() {
  const [tests, setTests] = useState<ListeningTestSummary[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    const result = await listListeningTests();
    if (result.ok) setTests(result.data.items);
    else setFailed(true);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void listListeningTests().then((result) => {
      if (cancelled) return;
      if (result.ok) setTests(result.data.items);
      else setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Screen edges={[]}>
      <View style={{ gap: 4 }}>
        <Eyebrow>Listening</Eyebrow>
        <Text style={type.title}>Chọn bài nghe</Text>
        <Text style={type.body}>Luyện từng section: nghe, trả lời, rồi xem đáp án cùng lời thoại. Hoặc thi thử cả đề có giờ: nghe một lần, tự nộp khi hết giờ, có band ước tính.</Text>
      </View>

      {failed ? (
        <>
          <Notice tone="danger">Không tải được danh sách bài nghe. Kiểm tra mạng rồi thử lại.</Notice>
          <Button label="Thử lại" onPress={() => void load()} />
        </>
      ) : !tests ? (
        <Loading label="Đang tải bài nghe…" />
      ) : (
        tests.map((test) => (
          <Card key={test.slug}>
            <View style={styles.row}>
              <View style={styles.icon}>
                <Icon name="listening" color={colors.navy} size={22} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={type.heading}>{test.title}</Text>
                <Text style={type.small}>
                  {test.questionCount} câu · {DIFFICULTY[test.difficulty] ?? test.difficulty}
                  {test.estimatedBand ? ` · band ~${test.estimatedBand}` : ""}
                </Text>
              </View>
            </View>
            <View style={styles.sections}>
              {Array.from({ length: test.sectionCount }, (_, index) => index + 1).map((section) => (
                <Pressable
                  key={section}
                  accessibilityRole="button"
                  accessibilityLabel={`${test.title}, Section ${section}`}
                  onPress={() => router.push({ pathname: "/listening/[slug]", params: { slug: test.slug, section: String(section) } })}
                  style={({ pressed }) => [styles.section, pressed && { opacity: 0.8 }]}
                >
                  <Text style={styles.sectionText}>Section {section}</Text>
                </Pressable>
              ))}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${test.title}, thi thử cả đề`}
              onPress={() => router.push({ pathname: "/listening/exam/[slug]", params: { slug: test.slug } })}
              style={({ pressed }) => [styles.exam, pressed && { opacity: 0.85 }]}
            >
              <Text style={styles.examText}>Thi thử cả đề · {test.durationMinutes} phút</Text>
            </Pressable>
          </Card>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space.sm },
  icon: { width: 44, height: 44, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: "#ede9fe" },
  sections: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  section: {
    flexGrow: 1,
    flexBasis: "45%",
    alignItems: "center",
    paddingVertical: 10,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.brandSoftBorder,
    backgroundColor: colors.brandSoft,
  },
  exam: { minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: radius.md, backgroundColor: colors.brandStrong },
  examText: { fontSize: 15, fontWeight: "700", color: "#fff" },
  sectionText: { fontSize: 14, fontWeight: "700", color: colors.brandInk },
});
