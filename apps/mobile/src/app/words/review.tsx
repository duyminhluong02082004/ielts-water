import { router, Stack } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Card, Loading, Notice } from "../../components/ui";
import { GRADE_LABEL, GRADES, intervalLabel, isDue, listAllWords, nextSchedule, reviewWord, wordDetails, type Grade, type SavedWord } from "../../lib/vocabulary";
import { colors, radius, space, type } from "../../lib/theme";

/** One sitting is short on purpose: the scheduler brings the rest back later. */
const SESSION_SIZE = 20;

/**
 * MOB-08 — a review session of the words due now, one flashcard at a time:
 * recall, turn the card, grade how well it came back. The grade schedules
 * the word (the website's scheduler) and is recorded on the account, so the
 * website's review queue moves on with it.
 */
export default function ReviewScreen() {
  const [queue, setQueue] = useState<SavedWord[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tally, setTally] = useState({ remembered: 0, forgot: 0, skipped: 0 });

  useEffect(() => {
    let cancelled = false;
    void listAllWords().then((result) => {
      if (cancelled) return;
      if (!result.ok) {
        setFailed(true);
        return;
      }
      // Most overdue first, as the website's queue orders it.
      const due = result.data
        .filter((word) => isDue(word))
        .sort((a, b) => Date.parse(a.nextReviewAt ?? a.savedAt) - Date.parse(b.nextReviewAt ?? b.savedAt))
        .slice(0, SESSION_SIZE);
      setQueue(due);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const word = queue?.[index] ?? null;
  const previews = useMemo(() => {
    if (!word) return null;
    const now = new Date();
    return Object.fromEntries(GRADES.map((grade) => [grade, nextSchedule(grade, word, now).intervalDays])) as Record<Grade, number>;
  }, [word]);

  async function grade(choice: Grade) {
    if (!word) return;
    setSaving(true);
    setError(null);
    const result = await reviewWord(word, choice);
    setSaving(false);
    if (!result.ok && !(result.failure.kind === "http" && result.failure.status === 409)) {
      setError("Chưa lưu được lượt ôn. Kiểm tra mạng rồi chấm lại.");
      return;
    }
    // 409: reviewed elsewhere meanwhile — that review stands; this card is skipped.
    const conflicted = !result.ok;
    setTally((current) => ({
      remembered: current.remembered + (!conflicted && choice !== "again" ? 1 : 0),
      forgot: current.forgot + (!conflicted && choice === "again" ? 1 : 0),
      skipped: current.skipped + (conflicted ? 1 : 0),
    }));
    setRevealed(false);
    setIndex((value) => value + 1);
  }

  if (failed) {
    return (
      <Shell>
        <View style={{ padding: space.md }}>
          <Notice tone="danger">Không tải được từ cần ôn. Kiểm tra mạng rồi thử lại.</Notice>
        </View>
      </Shell>
    );
  }
  if (!queue) {
    return (
      <Shell>
        <Loading label="Đang chuẩn bị thẻ…" />
      </Shell>
    );
  }

  if (!word) {
    const total = tally.remembered + tally.forgot;
    return (
      <Shell>
        <View style={styles.content}>
          <Card tone="brand">
            <Text style={styles.doneTitle}>{queue.length === 0 ? "Không có từ nào đến hạn" : "Xong lượt ôn!"}</Text>
            {queue.length ? (
              <Text style={type.body}>
                Bạn đã ôn {total} từ: nhớ {tally.remembered}, quên {tally.forgot}.
                {tally.skipped ? ` ${tally.skipped} từ vừa được ôn ở nơi khác nên được bỏ qua.` : ""} Từ quên sẽ quay lại sau ít phút; từ nhớ được giãn lịch ôn.
              </Text>
            ) : (
              <Text style={type.body}>Quay lại sau, hoặc lưu thêm từ để ôn.</Text>
            )}
            <Button label="Về sổ từ" onPress={() => router.back()} />
          </Card>
        </View>
      </Shell>
    );
  }

  const details = wordDetails(word);

  return (
    <Shell>
      <View style={styles.content}>
        <Text style={styles.progress}>
          Thẻ {index + 1} / {queue.length}
        </Text>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${(index / queue.length) * 100}%` }]} />
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={revealed ? "Thẻ đã lật" : "Lật thẻ để xem nghĩa"}
          disabled={revealed}
          onPress={() => setRevealed(true)}
          style={styles.card}
        >
          <Text style={styles.term}>{word.term}</Text>
          {revealed ? (
            <View style={{ gap: space.sm, alignItems: "center" }}>
              <Text style={styles.meaning}>{details.meaning ?? "(nghĩa đang lưu trên website)"}</Text>
              {details.context ? <Text style={styles.context}>“{details.context}”</Text> : null}
            </View>
          ) : (
            <Text style={type.small}>Nhớ lại nghĩa của từ, rồi chạm để lật thẻ</Text>
          )}
        </Pressable>

        {revealed && previews ? (
          <View style={{ gap: space.xs }}>
            <Text style={[type.small, { textAlign: "center" }]}>Bạn nhớ từ này thế nào?</Text>
            <View style={styles.grades}>
              {GRADES.map((choice) => (
                <Pressable
                  key={choice}
                  accessibilityRole="button"
                  accessibilityLabel={`${GRADE_LABEL[choice]}, ôn lại sau ${intervalLabel(previews[choice])}`}
                  disabled={saving}
                  onPress={() => void grade(choice)}
                  style={[styles.grade, choice === "again" && styles.gradeAgain, choice === "easy" && styles.gradeEasy, saving && { opacity: 0.6 }]}
                >
                  <Text style={styles.gradeLabel}>{GRADE_LABEL[choice]}</Text>
                  <Text style={styles.gradeInterval}>{intervalLabel(previews[choice])}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}
        {error ? <Text style={styles.warn}>{error}</Text> : null}
      </View>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.tint }} edges={["bottom"]}>
      <Stack.Screen options={{ title: "Ôn từ vựng" }} />
      {children}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { flex: 1, padding: space.md, gap: space.md },
  progress: { fontSize: 13, fontWeight: "800", color: colors.textMuted, textAlign: "center" },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.border, overflow: "hidden" },
  fill: { height: 6, backgroundColor: colors.brand },
  card: {
    flex: 1,
    maxHeight: 420,
    alignItems: "center",
    justifyContent: "center",
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderCyan,
  },
  term: { fontSize: 32, fontWeight: "900", color: colors.text, textAlign: "center" },
  meaning: { fontSize: 19, lineHeight: 26, fontWeight: "700", color: colors.brandInk, textAlign: "center" },
  context: { fontSize: 15, lineHeight: 22, fontStyle: "italic", color: colors.textMuted, textAlign: "center" },
  grades: { flexDirection: "row", gap: 8 },
  grade: { flex: 1, alignItems: "center", paddingVertical: 12, borderRadius: radius.md, backgroundColor: colors.brandSoft, borderWidth: 1, borderColor: colors.brandSoftBorder },
  gradeAgain: { backgroundColor: colors.dangerSoft, borderColor: "#fecdd3" },
  gradeEasy: { backgroundColor: colors.successSoft, borderColor: "#a7f3d0" },
  gradeLabel: { fontSize: 15, fontWeight: "800", color: colors.text },
  gradeInterval: { fontSize: 11, fontWeight: "700", color: colors.textFaint },
  doneTitle: { fontSize: 22, fontWeight: "900", color: colors.text },
  warn: { fontSize: 13, color: colors.danger, textAlign: "center" },
});
