import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Card, Eyebrow, Loading, Notice } from "../../components/ui";
import { dueLabel, getMistakeWords, isDue, listAllWords, saveMistakeWord, STATUS_LABEL, wordDetails, type MistakeWord, type SavedWord } from "../../lib/vocabulary";
import { colors, radius, space, type } from "../../lib/theme";

type Filter = "all" | "due" | "favorite" | "known";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "Tất cả" },
  { id: "due", label: "Đến hạn" },
  { id: "favorite", label: "Yêu thích" },
  { id: "known", label: "Đã thuộc" },
];

const MISTAKES_SHOWN = 5;

/**
 * MOB-08 — the learner's word book on the app, from their account: what is
 * due, a review session, the words behind their own wrong answers to save,
 * and every saved word. The same book the website shows.
 */
export default function VocabularyScreen() {
  const [words, setWords] = useState<SavedWord[] | null>(null);
  const [mistakes, setMistakes] = useState<MistakeWord[]>([]);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [list, fromMistakes] = await Promise.all([listAllWords(), getMistakeWords()]);
    if (list.ok) {
      setWords(list.data);
      setFailed(false);
    } else setFailed(true);
    if (fromMistakes.ok) setMistakes(fromMistakes.data);
  }, []);

  // Re-read whenever the tab comes back into view (after a review, a change to a word…).
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  // A hidden word stays on the account but out of the book and the counts.
  const visible = useMemo(() => (words ?? []).filter((word) => word.status !== "HIDDEN"), [words]);
  const due = visible.filter((word) => isDue(word));
  const shown = visible
    .filter((word) => (filter === "due" ? isDue(word) : filter === "favorite" ? word.isFavorite : filter === "known" ? word.status === "KNOWN" : true))
    .filter((word) => {
      const query = search.trim().toLowerCase();
      if (!query) return true;
      const details = wordDetails(word);
      return word.term.toLowerCase().includes(query) || (details.meaning ?? "").toLowerCase().includes(query);
    });
  const savedTerms = new Set((words ?? []).map((word) => word.term.trim().toLowerCase()));
  const openMistakes = mistakes.filter((word) => !word.savedItemId && !savedTerms.has(word.term.trim().toLowerCase()));

  async function save(word: MistakeWord) {
    setSaving(word.term);
    const result = await saveMistakeWord(word);
    setSaving(null);
    if (result.ok) await load();
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.tint }} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
            tintColor={colors.brand}
          />
        }
      >
        <View style={{ gap: 4, paddingTop: space.sm }}>
          <Eyebrow>Từ vựng</Eyebrow>
          <Text style={type.title}>Sổ từ của bạn</Text>
          <Text style={type.small}>Cùng sổ từ với website — lưu hay ôn ở đâu cũng được tính.</Text>
        </View>

        {failed && !words ? (
          <>
            <Notice tone="danger">Không tải được sổ từ. Kiểm tra mạng rồi kéo xuống để thử lại.</Notice>
            <Button label="Thử lại" onPress={() => void load()} />
          </>
        ) : !words ? (
          <Loading label="Đang tải sổ từ…" />
        ) : (
          <>
            <View style={styles.stats}>
              <Stat label="Tổng" value={visible.length} />
              <Stat label="Đến hạn" value={due.length} accent />
              <Stat label="Đang học" value={visible.filter((word) => word.status === "LEARNING").length} />
              <Stat label="Đã thuộc" value={visible.filter((word) => word.status === "KNOWN").length} />
            </View>

            <Card tone="brand">
              <Text style={type.heading}>{due.length ? `${due.length} từ đến hạn ôn` : "Không có từ nào đến hạn"}</Text>
              <Text style={type.small}>
                {due.length ? "Mỗi thẻ: nhớ lại nghĩa, lật thẻ, rồi chấm mức nhớ — lịch ôn tự giãn ra theo bạn." : "Quay lại sau, hoặc lưu thêm từ để ôn."}
              </Text>
              <Button label="Ôn ngay" disabled={due.length === 0} onPress={() => router.push("/words/review")} />
            </Card>

            {openMistakes.length ? (
              <Card>
                <Text style={type.heading}>Từ trong câu bạn làm sai</Text>
                <Text style={type.small}>Lấy từ phần giải thích AI của các câu Reading và Listening bạn trả lời sai.</Text>
                {openMistakes.slice(0, MISTAKES_SHOWN).map((word) => (
                  <View key={`${word.lessonId}-${word.term}`} style={styles.mistake}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.term}>{word.term}</Text>
                      {word.meaning ? <Text style={type.small}>{word.meaning}</Text> : null}
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Lưu từ ${word.term} để ôn`}
                      disabled={saving !== null}
                      onPress={() => void save(word)}
                      style={[styles.saveChip, saving === word.term && { opacity: 0.6 }]}
                    >
                      <Text style={styles.saveChipText}>{saving === word.term ? "Đang lưu…" : "Lưu để ôn"}</Text>
                    </Pressable>
                  </View>
                ))}
                {openMistakes.length > MISTAKES_SHOWN ? <Text style={type.small}>Còn {openMistakes.length - MISTAKES_SHOWN} từ nữa — lưu bớt rồi sẽ hiện tiếp.</Text> : null}
              </Card>
            ) : null}

            <View style={styles.filters}>
              {FILTERS.map((entry) => (
                <Pressable
                  key={entry.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: filter === entry.id }}
                  onPress={() => setFilter(entry.id)}
                  style={[styles.filter, filter === entry.id && styles.filterActive]}
                >
                  <Text style={[styles.filterText, filter === entry.id && { color: "#fff" }]}>{entry.label}</Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Tìm từ hoặc nghĩa…"
              placeholderTextColor={colors.textFaint}
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="Tìm từ"
              style={styles.search}
            />

            {shown.length === 0 ? (
              <Text style={[type.body, { textAlign: "center", paddingVertical: space.lg }]}>
                {words.length === 0 ? "Chưa có từ nào. Lưu từ khi học Reading, hoặc từ các câu bạn làm sai ở trên." : "Không có từ nào khớp."}
              </Text>
            ) : (
              shown.map((word) => {
                const details = wordDetails(word);
                return (
                  <Pressable
                    key={word.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Mở từ ${word.term}`}
                    onPress={() => router.push({ pathname: "/words/[id]", params: { id: word.id } })}
                    style={({ pressed }) => [styles.word, pressed && { opacity: 0.85 }]}
                  >
                    <View style={styles.wordHead}>
                      <Text style={styles.term}>
                        {word.term}
                        {word.isFavorite ? "  ★" : ""}
                      </Text>
                      <Text style={[styles.status, word.status === "KNOWN" && styles.statusKnown]}>{STATUS_LABEL[word.status]}</Text>
                    </View>
                    {details.meaning ? (
                      <Text style={type.body} numberOfLines={2}>
                        {details.meaning}
                      </Text>
                    ) : null}
                    <Text style={[type.small, isDue(word) && { color: "#b45309", fontWeight: "700" }]}>{dueLabel(word)}</Text>
                  </Pressable>
                );
              })
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Stat({ label, value, accent = false }: { label: string; value: number; accent?: boolean }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, accent && value > 0 && { color: "#b45309" }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.md, paddingBottom: 140, gap: space.md },
  stats: { flexDirection: "row", gap: 8 },
  stat: { flex: 1, alignItems: "center", paddingVertical: 10, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  statValue: { fontSize: 22, fontWeight: "900", color: colors.text },
  statLabel: { fontSize: 11, fontWeight: "700", color: colors.textFaint },
  mistake: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.border },
  saveChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.pill, backgroundColor: colors.brandStrong },
  saveChipText: { fontSize: 13, fontWeight: "800", color: "#fff" },
  filters: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  filter: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  filterActive: { backgroundColor: colors.navy, borderColor: colors.navy },
  filterText: { fontSize: 13, fontWeight: "700", color: colors.textMuted },
  search: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingVertical: 10, paddingHorizontal: 14, fontSize: 15, color: colors.text, backgroundColor: colors.surface },
  word: { gap: 4, padding: space.md, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  wordHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm },
  term: { fontSize: 17, fontWeight: "800", color: colors.text, flexShrink: 1 },
  status: {
    fontSize: 11,
    fontWeight: "800",
    color: colors.brandInk,
    backgroundColor: colors.brandSoft,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
    overflow: "hidden",
  },
  statusKnown: { color: colors.success, backgroundColor: colors.successSoft },
});
