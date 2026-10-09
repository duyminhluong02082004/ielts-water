import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Card, Loading, Notice } from "../../components/ui";
import { deleteWord, dueLabel, getWord, STATUS_LABEL, updateWord, wordDetails, type SavedWord, type WordStatus } from "../../lib/vocabulary";
import { colors, radius, space, type } from "../../lib/theme";

const STATUSES: WordStatus[] = ["NEW", "LEARNING", "KNOWN", "HIDDEN"];

/** MOB-08 — one saved word: its meaning and sentence, its review state, and what the learner can change. */
export default function WordScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [word, setWord] = useState<SavedWord | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    void getWord(id).then((result) => {
      if (cancelled) return;
      if (result.ok) setWord(result.data);
      else setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, [id]);

  async function change(body: { status?: WordStatus; isFavorite?: boolean }) {
    if (!word) return;
    setBusy(true);
    setError(null);
    const result = await updateWord(word.id, body);
    setBusy(false);
    if (result.ok) setWord(result.data);
    else setError("Chưa lưu được thay đổi. Hãy thử lại.");
  }

  async function remove() {
    if (!word) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setBusy(true);
    const result = await deleteWord(word.id);
    setBusy(false);
    if (result.ok) router.back();
    else setError("Chưa xoá được từ này. Hãy thử lại.");
  }

  if (failed) {
    return (
      <Shell title="Từ vựng">
        <View style={{ padding: space.md }}>
          <Notice tone="danger">Không mở được từ này.</Notice>
        </View>
      </Shell>
    );
  }
  if (!word) {
    return (
      <Shell title="Từ vựng">
        <Loading />
      </Shell>
    );
  }

  const details = wordDetails(word);

  return (
    <Shell title={word.term}>
      <ScrollView contentContainerStyle={styles.content}>
        <Card>
          <View style={styles.head}>
            <Text style={styles.term}>{word.term}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={word.isFavorite ? "Bỏ yêu thích" : "Yêu thích"}
              disabled={busy}
              onPress={() => void change({ isFavorite: !word.isFavorite })}
              hitSlop={10}
            >
              <Text style={[styles.star, word.isFavorite && { color: "#f59e0b" }]}>{word.isFavorite ? "★" : "☆"}</Text>
            </Pressable>
          </View>
          {details.meaning ? <Text style={styles.meaning}>{details.meaning}</Text> : <Text style={type.small}>Nghĩa của từ này đang được lưu trên website.</Text>}
          {details.context ? <Text style={styles.context}>“{details.context}”</Text> : null}
          {details.source ? <Text style={type.small}>{details.source}</Text> : null}
        </Card>

        <Card>
          <Text style={type.heading}>Ôn tập</Text>
          <Text style={type.body}>{dueLabel(word)}</Text>
          <Text style={type.small}>
            Đã ôn {word.reviewCount} lần · nhớ {word.correctCount} · quên {word.wrongCount}
          </Text>
        </Card>

        <Card>
          <Text style={type.heading}>Trạng thái</Text>
          <View style={styles.statuses}>
            {STATUSES.map((status) => (
              <Pressable
                key={status}
                accessibilityRole="button"
                accessibilityState={{ selected: word.status === status }}
                disabled={busy}
                onPress={() => void change({ status })}
                style={[styles.statusChip, word.status === status && styles.statusActive]}
              >
                <Text style={[styles.statusText, word.status === status && { color: "#fff" }]}>{STATUS_LABEL[status]}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={type.small}>“Đã ẩn” bỏ từ khỏi sổ và lịch ôn, nhưng vẫn giữ trên tài khoản.</Text>
        </Card>

        {error ? <Text style={styles.warn}>{error}</Text> : null}
        <Button label={confirmDelete ? "Bấm lần nữa để xoá hẳn" : "Xoá từ này"} variant="ghost" loading={busy && confirmDelete} onPress={() => void remove()} />
      </ScrollView>
    </Shell>
  );
}

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.tint }} edges={["bottom"]}>
      <Stack.Screen options={{ title }} />
      {children}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.md, gap: space.md, paddingBottom: space.xl * 2 },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm },
  term: { fontSize: 28, fontWeight: "900", color: colors.text, flexShrink: 1 },
  star: { fontSize: 28, color: colors.textFaint },
  meaning: { fontSize: 17, lineHeight: 24, fontWeight: "600", color: colors.text },
  context: { fontSize: 15, lineHeight: 22, fontStyle: "italic", color: colors.textMuted },
  statuses: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  statusChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  statusActive: { backgroundColor: colors.navy, borderColor: colors.navy },
  statusText: { fontSize: 13, fontWeight: "700", color: colors.textMuted },
  warn: { fontSize: 13, color: colors.danger, textAlign: "center" },
});
