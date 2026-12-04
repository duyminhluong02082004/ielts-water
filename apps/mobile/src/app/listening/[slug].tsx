import { Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Icon } from "../../components/Icon";
import { Button, Card, Loading, Notice } from "../../components/ui";
import {
  getListeningTest,
  isCorrect,
  QUESTION_TYPE_LABEL,
  saveListeningAttempt,
  scriptLines,
  toItem,
  type ListeningItem,
  type ListeningTest,
} from "../../lib/listening";
import { useScriptPlayer } from "../../lib/useScriptPlayer";
import { colors, radius, shadow, space, type } from "../../lib/theme";

type SaveState = "idle" | "saving" | "saved" | "failed";

/**
 * MOB-05 — one Listening section on a phone: the recording player on top,
 * the questions below; after marking, each answer with its key and
 * explanation, and the transcript to read and replay line by line.
 */
export default function ListeningSectionScreen() {
  const { slug, section: sectionParam } = useLocalSearchParams<{ slug: string; section?: string }>();
  const sectionNumber = Number(sectionParam) || 1;
  const [test, setTest] = useState<ListeningTest | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  // ADM-02: 410 means an admin has hidden this test.
  const [hidden, setHidden] = useState(false);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [submitted, setSubmitted] = useState(false);
  const [confirmEmpty, setConfirmEmpty] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const startedAt = useRef(new Date().toISOString());
  const clientRef = useRef<string | null>(null);
  const scroll = useRef<ScrollView>(null);

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    void getListeningTest(slug).then((result) => {
      if (cancelled) return;
      if (result.ok) setTest(result.data);
      else {
        setHidden(result.failure.kind === "http" && result.failure.status === 410);
        setLoadFailed(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const section = test?.sections.find((entry) => entry.sectionNumber === sectionNumber) ?? null;
  const lines = useMemo(() => (section ? scriptLines(section) : []), [section]);
  const items = useMemo(() => (section ? section.questions.map(toItem) : []), [section]);
  const player = useScriptPlayer(lines);
  const answered = items.filter((item) => (answers[item.question.questionNumber] ?? "").trim()).length;
  const score = submitted ? items.filter((item) => isCorrect(answers[item.question.questionNumber] ?? "", item.question)).length : 0;

  const title = test ? `${test.title} · Section ${sectionNumber}` : "Listening";

  if (loadFailed || (test && !section)) {
    return (
      <Shell title={title}>
        <View style={{ padding: space.md }}>
          <Notice tone={hidden ? "info" : "danger"}>{hidden ? "Bài này đang tạm ẩn. Bạn có thể chọn bài khác; những lần làm trước vẫn còn trong lịch sử." : "Không tải được bài nghe này. Kiểm tra mạng rồi thử lại."}</Notice>
        </View>
      </Shell>
    );
  }
  if (!test || !section) {
    return (
      <Shell title={title}>
        <Loading label="Đang mở bài nghe…" />
      </Shell>
    );
  }

  async function save() {
    if (!test || !section) return;
    clientRef.current ??= `app-${test.slug}-s${section.sectionNumber}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    setSaveState("saving");
    const submittedAt = new Date().toISOString();
    const saved = await saveListeningAttempt({
      clientRef: clientRef.current,
      slug: test.slug,
      section,
      answers,
      startedAt: startedAt.current,
      submittedAt,
      timeSpentSeconds: Math.max(0, Math.round((Date.parse(submittedAt) - Date.parse(startedAt.current)) / 1000)),
    });
    setSaveState(saved.ok ? "saved" : "failed");
  }

  function submit() {
    if (answered < items.length && !confirmEmpty) {
      setConfirmEmpty(true);
      return;
    }
    player.stop();
    setSubmitted(true);
    scroll.current?.scrollTo({ y: 0, animated: false });
    void save();
  }

  function restart() {
    player.stop();
    setAnswers({});
    setSubmitted(false);
    setConfirmEmpty(false);
    setSaveState("idle");
    startedAt.current = new Date().toISOString();
    clientRef.current = null;
    scroll.current?.scrollTo({ y: 0, animated: false });
  }

  return (
    <Shell title={title}>
      <View style={styles.player}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.playerTitle}>{section.title ?? `Section ${sectionNumber}`}</Text>
          <Text style={type.small}>
            {player.playing
              ? `Đang phát · câu ${player.current + 1}/${lines.length}`
              : player.finished
                ? "Đã nghe hết"
                : player.started
                  ? `Tạm dừng · câu ${player.current + 1}/${lines.length}`
                  : `${lines.length} câu thoại · giọng đọc của máy`}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={player.playing ? "Tạm dừng" : "Phát"}
          onPress={player.playing ? player.pause : player.play}
          style={styles.playButton}
        >
          <Text style={styles.playIcon}>{player.playing ? "❚❚" : "▶"}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Nghe lại từ đầu" onPress={player.restart} style={styles.restartButton}>
          <Text style={styles.restartText}>↺</Text>
        </Pressable>
      </View>

      <ScrollView ref={scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {section.description ? <Text style={type.small}>{section.description}</Text> : null}

        {submitted ? (
          <Card tone="brand">
            <Text style={styles.scoreLabel}>Kết quả</Text>
            <Text style={styles.score}>
              {score}/{items.length} câu đúng
            </Text>
            <Text style={type.small}>
              {saveState === "saving"
                ? "Đang lưu vào tài khoản…"
                : saveState === "saved"
                  ? "Đã lưu vào tài khoản — tính vào Tiến độ của bạn."
                  : saveState === "failed"
                    ? "Chưa lưu được vào tài khoản."
                    : ""}
            </Text>
            {saveState === "failed" ? <Button label="Lưu lại" variant="secondary" onPress={() => void save()} /> : null}
          </Card>
        ) : null}

        {items.map((item, index) => (
          <QuestionCard
            key={item.question.id}
            item={item}
            showType={index === 0 || items[index - 1].question.questionType !== item.question.questionType}
            answer={answers[item.question.questionNumber] ?? ""}
            submitted={submitted}
            onAnswer={(value) => {
              if (submitted) return;
              setAnswers((current) => ({ ...current, [item.question.questionNumber]: value }));
              setConfirmEmpty(false);
            }}
          />
        ))}

        {submitted && lines.length ? (
          <Card>
            <Text style={type.heading}>Lời thoại</Text>
            <Text style={type.small}>Bấm vào câu nào để nghe lại câu đó.</Text>
            {lines.map((line, index) => (
              <Pressable
                key={index}
                accessibilityRole="button"
                accessibilityLabel={`Nghe lại câu ${index + 1}`}
                onPress={() => player.playLine(index)}
                style={[styles.line, player.playing && player.current === index && styles.lineActive]}
              >
                {line.speaker ? <Text style={styles.speaker}>{line.speaker}</Text> : null}
                <Text style={styles.lineText}>{line.text}</Text>
              </Pressable>
            ))}
          </Card>
        ) : null}
      </ScrollView>

      <View style={styles.footer}>
        {submitted ? (
          <Button label="Làm lại section này" variant="secondary" onPress={restart} />
        ) : (
          <>
            {confirmEmpty ? (
              <Text style={styles.warn}>Còn {items.length - answered} câu chưa trả lời. Bấm “Nộp bài” lần nữa để nộp luôn.</Text>
            ) : null}
            <Button label={`Nộp bài (${answered}/${items.length})`} onPress={submit} />
          </>
        )}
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

function QuestionCard({
  item,
  showType,
  answer,
  submitted,
  onAnswer,
}: {
  item: ListeningItem;
  showType: boolean;
  answer: string;
  submitted: boolean;
  onAnswer: (value: string) => void;
}) {
  const { question } = item;
  const correct = submitted ? isCorrect(answer, question) : null;
  // Matching and map options answer by letter: show the letter with its label. A multiple-choice option is its own text.
  const keyOption = item.kind === "options" ? item.options.find((option) => option.key === question.correctAnswer) : undefined;
  const keyLabel = keyOption && keyOption.label !== keyOption.key ? keyOption.label : undefined;

  return (
    <View style={{ gap: space.xs }}>
      {showType ? <Text style={styles.typeLabel}>{QUESTION_TYPE_LABEL[question.questionType]}</Text> : null}
      <Card style={correct === null ? undefined : { borderColor: correct ? "#a7f3d0" : "#fecdd3" }}>
        <View style={styles.questionHead}>
          <Text style={styles.number}>{question.questionNumber}</Text>
          <Text style={[type.body, { flex: 1, color: colors.text }]}>{item.prompt}</Text>
          {correct !== null ? (
            <View style={[styles.verdict, { backgroundColor: correct ? colors.successSoft : colors.dangerSoft }]}>
              <Icon name={correct ? "check" : "close"} size={16} color={correct ? colors.success : colors.danger} />
            </View>
          ) : null}
        </View>

        {item.kind === "options" ? (
          <View style={{ gap: 8 }}>
            {item.options.map((option) => {
              const selected = answer === option.key;
              const isKey = submitted && option.key === question.correctAnswer;
              return (
                <Pressable
                  key={option.key}
                  accessibilityRole="radio"
                  accessibilityState={{ selected, disabled: submitted }}
                  disabled={submitted}
                  onPress={() => onAnswer(option.key)}
                  style={[styles.choice, selected && styles.choiceSelected, isKey && styles.choiceKey, selected && submitted && !correct && styles.choiceWrong]}
                >
                  <Text style={[styles.choiceText, selected && { fontWeight: "700", color: colors.brandInk }]}>
                    {option.key !== option.label ? `${option.key}. ${option.label}` : option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : (
          <TextInput
            value={answer}
            onChangeText={onAnswer}
            editable={!submitted}
            placeholder="Nhập câu trả lời"
            placeholderTextColor={colors.textFaint}
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel={`Câu trả lời câu ${question.questionNumber}`}
            style={styles.input}
          />
        )}

        {submitted ? (
          <View style={{ gap: space.xs }}>
            <Text style={styles.key}>
              Đáp án: <Text style={{ fontWeight: "800", color: colors.success }}>{keyLabel ? `${question.correctAnswer}. ${keyLabel}` : question.correctAnswer}</Text>
              {question.acceptedAnswers.length ? <Text>{`  (hoặc ${question.acceptedAnswers.join(", ")})`}</Text> : null}
              {!correct ? <Text style={{ color: colors.danger }}>{`   ·   Bạn trả lời: ${answer.trim() || "(bỏ trống)"}`}</Text> : null}
            </Text>
            {question.explanation ? <Text style={type.body}>{question.explanation}</Text> : null}
          </View>
        ) : null}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  player: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    margin: space.md,
    marginBottom: space.xs,
    padding: space.sm,
    paddingLeft: space.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderCyan,
    ...shadow.card,
  },
  playerTitle: { fontSize: 15, fontWeight: "800", color: colors.text },
  playButton: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.brandStrong, alignItems: "center", justifyContent: "center" },
  playIcon: { color: "#fff", fontSize: 16, fontWeight: "900" },
  restartButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.brandSoft, alignItems: "center", justifyContent: "center" },
  restartText: { color: colors.brandInk, fontSize: 20, fontWeight: "800" },
  content: { padding: space.md, paddingTop: space.sm, gap: space.md, paddingBottom: space.xl * 2 },
  typeLabel: { fontSize: 12, fontWeight: "800", color: colors.navy, paddingHorizontal: 4, paddingTop: space.xs },
  questionHead: { flexDirection: "row", gap: space.sm, alignItems: "flex-start" },
  number: {
    minWidth: 28,
    height: 28,
    borderRadius: 14,
    textAlign: "center",
    lineHeight: 28,
    fontWeight: "800",
    color: colors.brandInk,
    backgroundColor: colors.brandSoft,
    overflow: "hidden",
  },
  verdict: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  choice: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingVertical: 11, paddingHorizontal: 14, backgroundColor: colors.surface },
  choiceSelected: { borderColor: colors.brand, backgroundColor: colors.brandSoft },
  choiceKey: { borderColor: "#6ee7b7", backgroundColor: colors.successSoft },
  choiceWrong: { borderColor: "#fda4af", backgroundColor: colors.dangerSoft },
  choiceText: { fontSize: 15, lineHeight: 21, color: colors.text },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingVertical: 11,
    paddingHorizontal: 14,
    fontSize: 16,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  key: { fontSize: 14, color: colors.textMuted },
  line: { paddingVertical: 8, paddingHorizontal: space.sm, borderRadius: radius.sm, gap: 2 },
  lineActive: { backgroundColor: "#fef9c3" },
  speaker: { fontSize: 12, fontWeight: "800", color: colors.brandStrong },
  lineText: { fontSize: 15, lineHeight: 22, color: colors.text },
  footer: { padding: space.md, paddingTop: space.sm, gap: space.xs, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface },
  warn: { fontSize: 13, color: colors.danger },
  scoreLabel: { fontSize: 12, fontWeight: "800", letterSpacing: 1.2, color: colors.brandStrong, textTransform: "uppercase" },
  score: { fontSize: 24, fontWeight: "800", color: colors.text },
});
