import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AnswerRecorder } from "../../components/AnswerRecorder";
import { PronunciationFeedback } from "../../components/PronunciationFeedback";
import { Button, Card, Loading, Notice } from "../../components/ui";
import {
  getTopic,
  MAX_SECONDS,
  playbackUri,
  recordingErrorMessage,
  sampleLines,
  startSpeakingAttempt,
  submitSpeakingAttempt,
  uploadRecording,
  type SpeakingRecording,
  type SpeakingTopic,
} from "../../lib/speaking";
import { colors, radius, space, type } from "../../lib/theme";

/**
 * MOB-07 — practising one topic: its questions one at a time (Part 2's cue
 * card with an optional 1-minute preparation timer), each answer recorded,
 * listened to and saved; then the session is submitted and reviewed.
 */
export default function SpeakingPracticeScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const [topic, setTopic] = useState<SpeakingTopic | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  // ADM-02: 410 means an admin has hidden this topic.
  const [hidden, setHidden] = useState(false);
  const [index, setIndex] = useState(0);
  const [recordings, setRecordings] = useState<Record<string, SpeakingRecording>>({});
  const [finishing, setFinishing] = useState(false);
  const [finishFailed, setFinishFailed] = useState(false);
  const [showSample, setShowSample] = useState(false);
  const [prepLeft, setPrepLeft] = useState<number | null>(null);
  const attemptId = useRef<string | null>(null);
  // Set on the first saved answer: this run's own id (a retried start returns the same attempt) and start time.
  const clientRef = useRef<string | null>(null);
  const startedAt = useRef<number | null>(null);

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    void getTopic(slug).then((result) => {
      if (cancelled) return;
      if (result.ok) setTopic(result.data);
      else {
        setHidden(result.failure.kind === "http" && result.failure.status === 410);
        setLoadFailed(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  // Part 2's preparation minute, counting down once started.
  useEffect(() => {
    if (prepLeft === null || prepLeft <= 0) return;
    const timer = setTimeout(() => setPrepLeft((value) => (value === null ? null : value - 1)), 1000);
    return () => clearTimeout(timer);
  }, [prepLeft]);

  if (loadFailed) {
    return (
      <Shell title="Speaking">
        <View style={{ padding: space.md }}>
          <Notice tone={hidden ? "info" : "danger"}>{hidden ? "Bài này đang tạm ẩn. Bạn có thể chọn bài khác; những lần làm trước vẫn còn trong lịch sử." : "Không tải được chủ đề này. Kiểm tra mạng rồi thử lại."}</Notice>
        </View>
      </Shell>
    );
  }
  if (!topic || !slug) {
    return (
      <Shell title="Speaking">
        <Loading label="Đang mở chủ đề…" />
      </Shell>
    );
  }

  const question = topic.questions[index];
  const saved = recordings[question.key];
  const savedCount = Object.keys(recordings).length;
  const sample = sampleLines(question);

  async function save(take: { uri: string; durationMs: number; startedAt: string; completedAt: string }): Promise<string | null> {
    if (!topic) return "Chưa mở được chủ đề.";
    if (!attemptId.current) {
      clientRef.current ??= `app-${topic.slug}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      startedAt.current ??= Date.now();
      const started = await startSpeakingAttempt(topic.slug, clientRef.current);
      if (!started.ok) return started.failure.kind === "network" ? "Không kết nối được máy chủ." : "Chưa tạo được phiên luyện. Hãy thử lại.";
      attemptId.current = started.data.id;
    }
    const uploaded = await uploadRecording({ attemptId: attemptId.current, questionKey: question.key, ...take });
    if (!uploaded.ok) return recordingErrorMessage(uploaded);
    setRecordings((current) => ({ ...current, [question.key]: uploaded.data }));
    return null;
  }

  async function finish() {
    if (!topic || !attemptId.current) return;
    setFinishing(true);
    setFinishFailed(false);
    const result = await submitSpeakingAttempt(
      attemptId.current,
      topic.questions.map((entry) => entry.key),
      recordings,
      Math.round((Date.now() - (startedAt.current ?? Date.now())) / 1000),
    );
    setFinishing(false);
    if (!result.ok) {
      setFinishFailed(true);
      return;
    }
    router.replace({ pathname: "/speaking/session/[attemptId]", params: { attemptId: attemptId.current } });
  }

  function goTo(next: number) {
    setIndex(next);
    setShowSample(false);
    setPrepLeft(null);
  }

  return (
    <Shell title={`Part ${topic.part} · ${topic.title}`}>
      <View style={styles.steps}>
        {topic.questions.map((entry, entryIndex) => (
          <Pressable
            key={entry.key}
            accessibilityRole="button"
            accessibilityState={{ selected: entryIndex === index }}
            accessibilityLabel={`Câu ${entryIndex + 1}${recordings[entry.key] ? ", đã lưu" : ""}`}
            onPress={() => goTo(entryIndex)}
            style={[styles.step, recordings[entry.key] && styles.stepDone, entryIndex === index && styles.stepCurrent]}
          >
            <Text style={[styles.stepText, (entryIndex === index || recordings[entry.key]) && { color: "#fff" }]}>
              {entryIndex + 1}
              {recordings[entry.key] && entryIndex !== index ? " ✓" : ""}
            </Text>
          </Pressable>
        ))}
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Card>
          <Text style={type.eyebrow}>
            Câu {index + 1} / {topic.questions.length}
          </Text>
          <Text style={styles.question}>{question.questionText}</Text>
          {question.cueCardPoints.length ? (
            <View style={{ gap: 4 }}>
              <Text style={styles.cueLabel}>You should say:</Text>
              {question.cueCardPoints.map((point) => (
                <Text key={point} style={type.body}>
                  • {point}
                </Text>
              ))}
              {question.cueCardClosing ? <Text style={[type.body, { color: colors.text }]}>{question.cueCardClosing}</Text> : null}
            </View>
          ) : (
            <Text style={type.small}>Gợi ý: trả lời khoảng {question.recommendedSeconds} giây.</Text>
          )}
          {question.preparationSeconds ? (
            prepLeft === null ? (
              <Button label={`Chuẩn bị ${question.preparationSeconds} giây`} variant="secondary" onPress={() => setPrepLeft(question.preparationSeconds)} />
            ) : (
              <Text style={[styles.prep, prepLeft <= 0 && { color: colors.success }]}>
                {prepLeft > 0 ? `Thời gian chuẩn bị: ${prepLeft} giây` : "Hết giờ chuẩn bị — bắt đầu nói!"}
              </Text>
            )
          ) : null}
        </Card>

        <Card>
          <AnswerRecorder key={question.key} maxSeconds={MAX_SECONDS[topic.part] ?? 120} savedUrl={saved ? playbackUri(saved.playbackUrl) : null} onSave={save} />
          {saved ? <Text style={styles.saved}>✓ Đã lưu câu trả lời cho câu này</Text> : null}
        </Card>

        {/* Pronunciation of the saved answer, as soon as it is ready. */}
        {saved ? (
          <Card>
            <Text style={type.heading}>Phát âm của bạn</Text>
            <PronunciationFeedback key={saved.id} recordingId={saved.id} playbackUrl={saved.playbackUrl} />
          </Card>
        ) : null}

        {sample.length ? (
          <Card>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: showSample }} onPress={() => setShowSample((value) => !value)}>
              <Text style={styles.sampleToggle}>{showSample ? "Ẩn câu trả lời mẫu" : "Xem câu trả lời mẫu & từ vựng"}</Text>
            </Pressable>
            {showSample ? (
              <View style={{ gap: space.sm }}>
                <Text style={[type.body, { color: colors.text }]}>{sample.join(" ")}</Text>
                {question.vocabulary.map((word) => (
                  <Text key={word.word} style={type.small}>
                    <Text style={{ fontWeight: "800", color: colors.text }}>{word.word}</Text>
                    {word.ipa ? ` ${word.ipa}` : ""} — {word.meaning}
                  </Text>
                ))}
              </View>
            ) : null}
          </Card>
        ) : null}
      </ScrollView>

      <View style={styles.footer}>
        {finishFailed ? <Text style={styles.warn}>Chưa nộp được. Kiểm tra mạng rồi thử lại.</Text> : null}
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Button label="← Câu trước" variant="secondary" disabled={index === 0} onPress={() => goTo(index - 1)} />
          </View>
          <View style={{ flex: 1 }}>
            {index < topic.questions.length - 1 ? (
              <Button label="Câu tiếp →" variant="secondary" onPress={() => goTo(index + 1)} />
            ) : (
              <Button label={`Hoàn thành (${savedCount})`} loading={finishing} disabled={savedCount === 0} onPress={() => void finish()} />
            )}
          </View>
        </View>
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
  steps: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: space.md, paddingTop: space.sm },
  step: { minWidth: 40, height: 36, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", paddingHorizontal: 10 },
  stepDone: { backgroundColor: colors.success, borderColor: colors.success },
  stepCurrent: { backgroundColor: colors.navy, borderColor: colors.navy },
  stepText: { fontSize: 14, fontWeight: "800", color: colors.textMuted },
  content: { padding: space.md, gap: space.md, paddingBottom: space.xl * 2 },
  question: { fontSize: 20, lineHeight: 28, fontWeight: "800", color: colors.text },
  cueLabel: { fontSize: 13, fontWeight: "800", color: colors.navy },
  prep: { fontSize: 15, fontWeight: "800", color: colors.fire, textAlign: "center" },
  saved: { fontSize: 13, fontWeight: "700", color: colors.success, textAlign: "center" },
  sampleToggle: { fontSize: 14, fontWeight: "800", color: colors.brandStrong },
  footer: { padding: space.md, paddingTop: space.sm, gap: space.xs, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface },
  row: { flexDirection: "row", gap: space.sm },
  warn: { fontSize: 13, color: colors.danger },
});
