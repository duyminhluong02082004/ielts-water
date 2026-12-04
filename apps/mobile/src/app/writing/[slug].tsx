import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { WritingChart } from "../../components/WritingChart";
import { Button, Card, Loading, Notice } from "../../components/ui";
import { clearDraft, countWords, getWritingTask, loadDraft, saveDraft, submitEssay, type WritingDraft, type WritingTask } from "../../lib/writing";
import { colors, radius, space, type } from "../../lib/theme";

const SAVE_AFTER_MS = 800;

/**
 * MOB-06 — writing one essay on a phone: the prompt (and a Task 1's figures)
 * above a full-width editor with a live word count. The draft is kept on the
 * device as it is typed and restored on return; submitting saves it to the
 * account and opens its review.
 */
export default function WritingEditorScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const [task, setTask] = useState<WritingTask | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  // ADM-02: 410 means an admin has hidden this prompt.
  const [hidden, setHidden] = useState(false);
  const [text, setText] = useState("");
  const [draft, setDraft] = useState<WritingDraft | null>(null);
  const [showPrompt, setShowPrompt] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitFailed, setSubmitFailed] = useState(false);
  const [confirmShort, setConfirmShort] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    void loadDraft(slug)
      .then(async (saved) => [await getWritingTask(slug, saved?.startedAt), saved] as const)
      .then(([result, saved]) => {
      if (cancelled) return;
      if (!result.ok) {
        setHidden(result.failure.kind === "http" && result.failure.status === 410);
        setLoadFailed(true);
        return;
      }
      setTask(result.data);
      const restored = saved ?? {
        text: "",
        startedAt: new Date().toISOString(),
        clientRef: `app-${slug}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
        updatedAt: new Date().toISOString(),
      };
      setDraft(restored);
      setText(restored.text);
      if (restored.text) setShowPrompt(false);
    });
    return () => {
      cancelled = true;
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [slug]);

  function onChange(value: string) {
    setText(value);
    setConfirmShort(false);
    if (!slug || !draft) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      void saveDraft(slug, { ...draft, text: value, updatedAt: new Date().toISOString() });
    }, SAVE_AFTER_MS);
  }

  if (loadFailed) {
    return (
      <Shell title="Writing">
        <View style={{ padding: space.md }}>
          <Notice tone={hidden ? "info" : "danger"}>{hidden ? "Bài này đang tạm ẩn. Bạn có thể chọn bài khác; những lần làm trước vẫn còn trong lịch sử." : "Không tải được đề này. Kiểm tra mạng rồi thử lại."}</Notice>
        </View>
      </Shell>
    );
  }
  if (!task || !draft || !slug) {
    return (
      <Shell title="Writing">
        <Loading label="Đang mở đề…" />
      </Shell>
    );
  }

  const words = countWords(text);
  const enough = words >= task.minimumWords;

  async function submit() {
    if (!task || !draft || !slug || !text.trim()) return;
    if (!enough && !confirmShort) {
      setConfirmShort(true);
      return;
    }
    setSubmitting(true);
    setSubmitFailed(false);
    await saveDraft(slug, { ...draft, text, updatedAt: new Date().toISOString() });
    const result = await submitEssay({
      clientRef: draft.clientRef,
      slug,
      essay: text,
      startedAt: draft.startedAt,
      timeSpentSeconds: Math.max(0, Math.round((Date.now() - Date.parse(draft.startedAt)) / 1000)),
    });
    setSubmitting(false);
    if (!result.ok) {
      setSubmitFailed(true);
      return;
    }
    await clearDraft(slug);
    router.replace({ pathname: "/writing/review/[attemptId]", params: { attemptId: result.data.id } });
  }

  return (
    <Shell title={`Task ${task.task}`}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Card>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: showPrompt }} onPress={() => setShowPrompt((value) => !value)} style={styles.promptHead}>
            <Text style={[type.heading, { flex: 1 }]}>{task.title}</Text>
            <Text style={styles.toggle}>{showPrompt ? "Thu gọn" : "Xem đề"}</Text>
          </Pressable>
          {showPrompt ? (
            <View style={{ gap: space.sm }}>
              <Text style={[type.body, { color: colors.text }]}>{task.promptText}</Text>
              <Text style={[type.small, { fontStyle: "italic" }]}>{task.instruction}</Text>
              <Text style={type.small}>
                Nên dành khoảng {task.recommendedMinutes} phút · viết ít nhất {task.minimumWords} từ
              </Text>
              {task.task === 1 ? <WritingChart chart={task.chart} /> : null}
            </View>
          ) : null}
        </Card>

        <TextInput
          value={text}
          onChangeText={onChange}
          multiline
          textAlignVertical="top"
          autoCorrect={false}
          spellCheck={false}
          placeholder="Bắt đầu viết ở đây…"
          placeholderTextColor={colors.textFaint}
          accessibilityLabel="Bài viết của bạn"
          style={styles.editor}
        />
        <Text style={type.small}>Bản nháp tự lưu trên máy này — thoát app rồi quay lại vẫn còn.</Text>
      </ScrollView>

      <View style={styles.footer}>
        <View style={styles.countRow}>
          <Text style={[styles.count, enough && { color: colors.success }]}>
            {words} / {task.minimumWords} từ
          </Text>
          {!enough && words > 0 ? <Text style={type.small}>còn {task.minimumWords - words} từ</Text> : null}
        </View>
        {confirmShort ? (
          <Text style={styles.warn}>Bài chưa đủ {task.minimumWords} từ — bị trừ điểm Task. Bấm “Nộp bài” lần nữa để nộp luôn.</Text>
        ) : null}
        {submitFailed ? <Text style={styles.warn}>Chưa nộp được. Bài vẫn còn trong bản nháp — kiểm tra mạng rồi thử lại.</Text> : null}
        <Button label="Nộp bài" loading={submitting} disabled={!text.trim()} onPress={() => void submit()} />
      </View>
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
  promptHead: { flexDirection: "row", alignItems: "center", gap: space.sm },
  toggle: { fontSize: 13, fontWeight: "700", color: colors.brandStrong },
  editor: {
    minHeight: 360,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    padding: space.md,
    fontSize: 17,
    lineHeight: 28,
    color: colors.text,
    fontFamily: "serif",
  },
  footer: { padding: space.md, paddingTop: space.sm, gap: space.xs, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface },
  countRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
  count: { fontSize: 15, fontWeight: "800", color: colors.text },
  warn: { fontSize: 13, color: colors.danger },
});
