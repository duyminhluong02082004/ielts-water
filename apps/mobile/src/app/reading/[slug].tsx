import { Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Icon } from "../../components/Icon";
import { Button, Card, Loading, Notice } from "../../components/ui";
import {
  answerKind,
  checkReadingAnswers,
  getReadingLesson,
  listParaphraseMaps,
  newClientRef,
  paragraphLabel,
  QUESTION_TYPE_LABEL,
  RELATION_LABEL,
  saveReadingAttempt,
  type ParaphraseMap,
  type ReadingCheck,
  type ReadingLesson,
  type ReadingQuestion,
} from "../../lib/reading";
import { colors, radius, shadow, space, type } from "../../lib/theme";

type View_ = "passage" | "questions";
type Highlight = { paragraphId: string | null; text: string } | null;
type SaveState = "idle" | "saving" | "saved" | "failed";

/**
 * MOB-04 — one Reading lesson on a phone: the passage and the questions as
 * two views to switch between (a phone has no room for them side by side),
 * then the marked answers with the teacher's explanation, the evidence shown
 * in the passage, and each question's paraphrase map.
 */
export default function ReadingLessonScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const [lesson, setLesson] = useState<ReadingLesson | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  // ADM-02: 410 means an admin has hidden this lesson.
  const [hidden, setHidden] = useState(false);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [view, setView] = useState<View_>("passage");
  const [passage, setPassage] = useState(1);
  const [picking, setPicking] = useState<ReadingQuestion | null>(null);
  const [check, setCheck] = useState<ReadingCheck | null>(null);
  const [checking, setChecking] = useState(false);
  const [checkFailed, setCheckFailed] = useState(false);
  const [confirmEmpty, setConfirmEmpty] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [maps, setMaps] = useState<Record<number, ParaphraseMap>>({});
  const [highlight, setHighlight] = useState<Highlight>(null);
  const startedAt = useRef(new Date().toISOString());
  const clientRef = useRef<string | null>(null);
  const scroll = useRef<ScrollView>(null);
  const paragraphY = useRef<Record<string, number>>({});

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    void getReadingLesson(slug).then((result) => {
      if (cancelled) return;
      if (result.ok) setLesson(result.data);
      else {
        setHidden(result.failure.kind === "http" && result.failure.status === 410);
        setLoadFailed(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const passages = useMemo(() => [...new Set((lesson?.paragraphs ?? []).map((paragraph) => paragraph.passageNumber))].sort((a, b) => a - b), [lesson]);
  const answeredCount = Object.values(answers).filter((answer) => answer.trim()).length;
  const results = useMemo(() => new Map((check?.results ?? []).map((result) => [result.questionId, result])), [check]);

  if (loadFailed) {
    return (
      <Shell title="Reading">
        <View style={{ padding: space.md, gap: space.md }}>
          <Notice tone={hidden ? "info" : "danger"}>{hidden ? "Bài này đang tạm ẩn. Bạn có thể chọn bài khác; những lần làm trước vẫn còn trong lịch sử." : "Không tải được bài này. Kiểm tra mạng rồi thử lại."}</Notice>
        </View>
      </Shell>
    );
  }
  if (!lesson) {
    return (
      <Shell title="Reading">
        <Loading label="Đang mở bài đọc…" />
      </Shell>
    );
  }

  const paragraphs = lesson.paragraphs.filter((paragraph) => paragraph.passageNumber === passage);
  const questions = lesson.questions.filter((question) => question.passageNumber === passage);

  function setAnswer(questionId: number, value: string) {
    if (check) return;
    setAnswers((current) => ({ ...current, [questionId]: value }));
    setConfirmEmpty(false);
  }

  async function submit() {
    if (!lesson) return;
    const unanswered = lesson.questions.length - answeredCount;
    if (unanswered > 0 && !confirmEmpty) {
      setConfirmEmpty(true);
      return;
    }
    setChecking(true);
    setCheckFailed(false);
    const result = await checkReadingAnswers(lesson.slug, answers, startedAt.current);
    setChecking(false);
    if (!result.ok) {
      setCheckFailed(true);
      return;
    }
    setCheck(result.data);
    setView("questions");
    scroll.current?.scrollTo({ y: 0, animated: false });
    void save(result.data);
    void listParaphraseMaps(lesson.slug).then((maps) => {
      if (!maps.ok) return;
      setMaps(Object.fromEntries(maps.data.items.filter((item) => item.map).map((item) => [item.questionId, item.map as ParaphraseMap])));
    });
  }

  async function save(result: ReadingCheck) {
    if (!lesson) return;
    clientRef.current ??= newClientRef(lesson.slug);
    setSaveState("saving");
    const submittedAt = new Date().toISOString();
    const saved = await saveReadingAttempt({
      clientRef: clientRef.current,
      lesson,
      check: result,
      startedAt: startedAt.current,
      submittedAt,
      timeSpentSeconds: Math.max(0, Math.round((Date.parse(submittedAt) - Date.parse(startedAt.current)) / 1000)),
    });
    setSaveState(saved.ok ? "saved" : "failed");
  }

  function restart() {
    setAnswers({});
    setCheck(null);
    setMaps({});
    setHighlight(null);
    setSaveState("idle");
    setConfirmEmpty(false);
    setView("passage");
    startedAt.current = new Date().toISOString();
    clientRef.current = null;
    scroll.current?.scrollTo({ y: 0, animated: false });
  }

  function showInPassage(question: ReadingQuestion, paragraphId: string | null, text: string) {
    setPassage(question.passageNumber);
    setHighlight({ paragraphId, text });
    setView("passage");
    // After the passage view lays out, bring the paragraph into view.
    setTimeout(() => {
      const target = paragraphId ?? lesson?.paragraphs.find((paragraph) => paragraph.text.toLowerCase().includes(text.toLowerCase()))?.id;
      const y = target ? paragraphY.current[target] : undefined;
      scroll.current?.scrollTo({ y: Math.max(0, (y ?? 0) - 12), animated: true });
    }, 60);
  }

  return (
    <Shell title={lesson.title}>
      <View style={styles.toolbar}>
        {passages.length > 1 ? (
          <View style={styles.passageTabs}>
            {passages.map((number) => (
              <Chip key={number} label={`Passage ${number}`} active={number === passage} onPress={() => setPassage(number)} />
            ))}
          </View>
        ) : null}
        <View style={styles.segment} accessibilityRole="tablist">
          <Segment label="Bài đọc" active={view === "passage"} onPress={() => setView("passage")} />
          <Segment
            label={check ? `Kết quả ${check.score}/${check.maxScore}` : `Câu hỏi ${answeredCount}/${lesson.questions.length}`}
            active={view === "questions"}
            onPress={() => setView("questions")}
          />
        </View>
      </View>

      <ScrollView ref={scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {view === "passage" ? (
          paragraphs.map((paragraph) => (
            <View key={paragraph.id} onLayout={(event) => (paragraphY.current[paragraph.id] = event.nativeEvent.layout.y)} style={styles.paragraph}>
              <Text style={styles.paragraphLabel}>{paragraphLabel(paragraph.label)}</Text>
              <HighlightedText text={paragraph.text} highlight={highlight && (!highlight.paragraphId || highlight.paragraphId === paragraph.id) ? highlight.text : null} />
            </View>
          ))
        ) : (
          <>
            {check ? (
              <Card tone="brand">
                <Text style={styles.scoreLabel}>Kết quả</Text>
                <Text style={styles.score}>
                  {check.score}/{check.maxScore} câu đúng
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
                {saveState === "failed" ? <Button label="Lưu lại" variant="secondary" onPress={() => void save(check)} /> : null}
              </Card>
            ) : null}
            {questions.map((question, index) => (
              <QuestionCard
                key={question.id}
                question={question}
                showInstruction={index === 0 || questions[index - 1].groupInstruction !== question.groupInstruction}
                answer={answers[question.id] ?? ""}
                duplicateLetter={isDuplicateLetter(question, questions, answers)}
                result={results.get(question.id)}
                map={maps[question.id]}
                onAnswer={(value) => setAnswer(question.id, value)}
                onPick={() => setPicking(question)}
                onShowInPassage={(paragraphId, text) => showInPassage(question, paragraphId, text)}
              />
            ))}
          </>
        )}
      </ScrollView>

      <View style={styles.footer}>
        {check ? (
          <Button label="Làm lại bài này" variant="secondary" onPress={restart} />
        ) : (
          <>
            {confirmEmpty ? (
              <Text style={styles.warn}>
                Còn {lesson.questions.length - answeredCount} câu chưa trả lời. Bấm “Nộp bài” lần nữa để nộp luôn.
              </Text>
            ) : null}
            {checkFailed ? <Text style={styles.warn}>Chưa nộp được. Kiểm tra mạng rồi thử lại.</Text> : null}
            <Button label="Nộp bài" loading={checking} onPress={() => void submit()} />
          </>
        )}
      </View>

      <Modal visible={picking !== null} transparent animationType="slide" onRequestClose={() => setPicking(null)}>
        <Pressable style={styles.backdrop} onPress={() => setPicking(null)} accessibilityLabel="Đóng" />
        <View style={styles.sheet}>
          <View style={styles.sheetHead}>
            <Text style={type.heading}>Câu {picking?.questionNumber}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Đóng" onPress={() => setPicking(null)} hitSlop={12}>
              <Icon name="close" color={colors.textMuted} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ gap: 8, paddingBottom: space.lg }}>
            {picking && answerKind(picking).kind === "pick"
              ? (answerKind(picking) as { choices: { value: string; label: string }[] }).choices.map((choice) => {
                  const selected = answers[picking.id] === choice.value;
                  return (
                    <Pressable
                      key={choice.value}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => {
                        setAnswer(picking.id, choice.value);
                        setPicking(null);
                      }}
                      style={[styles.option, selected && styles.optionSelected]}
                    >
                      <Text style={[styles.optionValue, selected && { color: "#fff", backgroundColor: colors.brandStrong }]}>{choice.value}</Text>
                      <Text style={[styles.optionLabel, selected && { color: colors.brandInk }]}>{choice.label}</Text>
                    </Pressable>
                  );
                })
              : null}
          </ScrollView>
        </View>
      </Modal>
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

function Segment({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: active }} onPress={onPress} style={[styles.segmentItem, active && styles.segmentActive]}>
      <Text style={[styles.segmentText, active && { color: colors.brandInk }]}>{label}</Text>
    </Pressable>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress} style={[styles.chip, active && styles.chipActive]}>
      <Text style={[styles.chipText, active && { color: "#fff" }]}>{label}</Text>
    </Pressable>
  );
}

/** The paragraph text with the evidence being looked at marked. */
function HighlightedText({ text, highlight }: { text: string; highlight: string | null }) {
  const start = highlight ? text.toLowerCase().indexOf(highlight.toLowerCase()) : -1;
  if (!highlight || start < 0) return <Text style={styles.paragraphText}>{text}</Text>;
  return (
    <Text style={styles.paragraphText}>
      {text.slice(0, start)}
      <Text style={styles.mark}>{text.slice(start, start + highlight.length)}</Text>
      {text.slice(start + highlight.length)}
    </Text>
  );
}

/** "Choose N letters": the same letter picked on an earlier question of the group counts once. */
function isDuplicateLetter(question: ReadingQuestion, all: ReadingQuestion[], answers: Record<number, string>): boolean {
  if (question.questionType !== "MULTIPLE_SELECTION") return false;
  const letter = (answers[question.id] ?? "").trim().toLowerCase();
  if (!letter) return false;
  return all.some(
    (other) =>
      other.id < question.id &&
      other.questionType === "MULTIPLE_SELECTION" &&
      other.passageNumber === question.passageNumber &&
      other.groupInstruction === question.groupInstruction &&
      (answers[other.id] ?? "").trim().toLowerCase() === letter,
  );
}

function QuestionCard({
  question,
  showInstruction,
  answer,
  duplicateLetter,
  result,
  map,
  onAnswer,
  onPick,
  onShowInPassage,
}: {
  question: ReadingQuestion;
  showInstruction: boolean;
  answer: string;
  duplicateLetter: boolean;
  result: ReadingCheck["results"][number] | undefined;
  map: ParaphraseMap | undefined;
  onAnswer: (value: string) => void;
  onPick: () => void;
  onShowInPassage: (paragraphId: string | null, text: string) => void;
}) {
  const kind = answerKind(question);
  const locked = Boolean(result);
  // After marking, show the server's answer: "choose N letters" letters are placed on the question they belong to.
  const shownAnswer = result ? result.userAnswer : answer;
  const picked = kind.kind === "pick" ? kind.choices.find((choice) => choice.value === shownAnswer) : undefined;

  return (
    <View style={{ gap: space.xs }}>
      {showInstruction && question.groupInstruction ? (
        <View style={styles.instruction}>
          <Text style={styles.instructionType}>{QUESTION_TYPE_LABEL[question.questionType] ?? question.questionType}</Text>
          <Text style={type.small}>{question.groupInstruction}</Text>
        </View>
      ) : null}
      <Card style={result ? { borderColor: result.isCorrect ? "#a7f3d0" : "#fecdd3" } : undefined}>
        <View style={styles.questionHead}>
          <Text style={styles.number}>{question.questionNumber}</Text>
          <Text style={[type.body, { flex: 1, color: colors.text }]}>{question.questionText}</Text>
          {result ? (
            <View style={[styles.verdict, { backgroundColor: result.isCorrect ? colors.successSoft : colors.dangerSoft }]}>
              <Icon name={result.isCorrect ? "check" : "close"} size={16} color={result.isCorrect ? colors.success : colors.danger} />
            </View>
          ) : null}
        </View>

        {kind.kind === "choice" ? (
          <View style={{ gap: 8 }}>
            {kind.choices.map((choice) => {
              const selected = answer === choice.value;
              const isKey = result && result.correctAnswer.trim().toLowerCase() === choice.value.trim().toLowerCase();
              return (
                <Pressable
                  key={choice.value}
                  accessibilityRole="radio"
                  accessibilityState={{ selected, disabled: locked }}
                  disabled={locked}
                  onPress={() => onAnswer(choice.value)}
                  style={[styles.choice, selected && styles.choiceSelected, isKey && styles.choiceKey, selected && result && !result.isCorrect && styles.choiceWrong]}
                >
                  <Text style={[styles.choiceText, selected && { color: colors.brandInk, fontWeight: "700" }]}>{choice.label}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : kind.kind === "pick" ? (
          <Pressable accessibilityRole="button" disabled={locked} onPress={onPick} style={[styles.picker, picked && styles.choiceSelected]}>
            <Text style={[styles.choiceText, !picked && { color: colors.textFaint }]} numberOfLines={2}>
              {picked ? `${picked.value} — ${picked.label}` : "Chọn đáp án…"}
            </Text>
          </Pressable>
        ) : (
          <TextInput
            value={answer}
            onChangeText={onAnswer}
            editable={!locked}
            placeholder="Nhập câu trả lời"
            placeholderTextColor={colors.textFaint}
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel={`Câu trả lời câu ${question.questionNumber}`}
            style={styles.input}
          />
        )}

        {result ? (
          <View style={{ gap: space.xs }}>
            <Text style={styles.key}>
              Đáp án: <Text style={{ fontWeight: "800", color: colors.success }}>{result.correctAnswer}</Text>
              {!result.isCorrect ? <Text style={{ color: colors.danger }}>{`   ·   Bạn chọn: ${result.userAnswer.trim() || "(bỏ trống)"}`}</Text> : null}
            </Text>
            {duplicateLetter ? (
              <Text style={[type.small, { color: colors.danger }]}>Bạn đã chọn đáp án này ở một câu khác trong nhóm, nên chỉ tính một lần.</Text>
            ) : null}
            {result.explanationVi ? <Text style={type.body}>{result.explanationVi}</Text> : null}
            {result.evidenceText ? (
              <Pressable accessibilityRole="button" onPress={() => onShowInPassage(result.evidenceParagraphId, result.evidenceText as string)} style={styles.evidence}>
                <Text style={styles.evidenceText}>“{result.evidenceText}”</Text>
                <Text style={styles.evidenceLink}>Xem trong bài →</Text>
              </Pressable>
            ) : null}
            {map ? <MapView map={map} onShowInPassage={(text) => onShowInPassage(map.paragraphId, text)} /> : null}
          </View>
        ) : null}
      </Card>
    </View>
  );
}

/** RD-23's paraphrase map, stacked for a phone. */
function MapView({ map, onShowInPassage }: { map: ParaphraseMap; onShowInPassage: (text: string) => void }) {
  return (
    <View style={styles.map}>
      <Text style={styles.mapTitle}>Bản đồ diễn đạt lại · {paragraphLabel(map.paragraphLabel)}</Text>
      {map.pairs.map((pair, index) => (
        <View key={index} style={styles.pair}>
          <Text style={styles.pairQuestion}>“{pair.question}”</Text>
          <Text style={[styles.relation, pair.relation === "opposite" && styles.relationOpposite]}>{RELATION_LABEL[pair.relation]}</Text>
          {pair.passage ? (
            <Pressable accessibilityRole="button" onPress={() => onShowInPassage(pair.passage)}>
              <Text style={styles.pairPassage}>“{pair.passage}”</Text>
            </Pressable>
          ) : (
            <Text style={type.small}>không có trong bài</Text>
          )}
          <Text style={type.small}>{pair.note}</Text>
        </View>
      ))}
      <Text style={styles.takeaway}>{map.takeaway}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  toolbar: { paddingHorizontal: space.md, paddingTop: space.sm, paddingBottom: space.xs, gap: space.xs, backgroundColor: colors.tint },
  passageTabs: { flexDirection: "row", gap: 6, flexWrap: "wrap" },
  segment: { flexDirection: "row", backgroundColor: "#e2f3f8", borderRadius: radius.pill, padding: 4 },
  segmentItem: { flex: 1, paddingVertical: 9, borderRadius: radius.pill, alignItems: "center" },
  segmentActive: { backgroundColor: colors.surface, ...shadow.card },
  segmentText: { fontSize: 14, fontWeight: "700", color: colors.textMuted },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  chipActive: { backgroundColor: colors.brandStrong, borderColor: colors.brandStrong },
  chipText: { fontSize: 13, fontWeight: "700", color: colors.textMuted },
  content: { padding: space.md, gap: space.md, paddingBottom: space.xl * 2 },
  paragraph: { gap: 6 },
  paragraphLabel: { fontSize: 12, fontWeight: "800", letterSpacing: 0.8, color: colors.brandStrong, textTransform: "uppercase" },
  paragraphText: { fontSize: 16, lineHeight: 26, color: colors.text },
  mark: { backgroundColor: "#fef08a", color: colors.text },
  instruction: { gap: 2, paddingHorizontal: 4, paddingTop: space.xs },
  instructionType: { fontSize: 12, fontWeight: "800", color: colors.navy },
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
  picker: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: colors.surface },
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
  evidence: { borderLeftWidth: 3, borderLeftColor: "#facc15", backgroundColor: "#fefce8", borderRadius: radius.sm, padding: space.sm, gap: 4 },
  evidenceText: { fontSize: 14, lineHeight: 20, fontStyle: "italic", color: colors.text },
  evidenceLink: { fontSize: 13, fontWeight: "700", color: colors.brandStrong },
  map: { borderWidth: 1, borderColor: "#c7d2fe", backgroundColor: "#f5f7ff", borderRadius: radius.md, padding: space.sm, gap: space.sm },
  mapTitle: { fontSize: 12, fontWeight: "800", letterSpacing: 0.8, color: "#4338ca", textTransform: "uppercase" },
  pair: { backgroundColor: colors.surface, borderRadius: radius.sm, borderWidth: 1, borderColor: "#e0e7ff", padding: space.sm, gap: 4 },
  pairQuestion: { fontSize: 15, fontWeight: "700", color: colors.text },
  pairPassage: { fontSize: 15, fontWeight: "700", color: colors.brandStrong, textDecorationLine: "underline" },
  relation: {
    alignSelf: "flex-start",
    fontSize: 12,
    fontWeight: "800",
    color: colors.success,
    backgroundColor: colors.successSoft,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 2,
    overflow: "hidden",
  },
  relationOpposite: { color: colors.danger, backgroundColor: colors.dangerSoft },
  takeaway: { fontSize: 14, lineHeight: 20, fontWeight: "600", color: "#312e81" },
  footer: { padding: space.md, paddingTop: space.sm, gap: space.xs, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface },
  warn: { fontSize: 13, color: colors.danger },
  scoreLabel: { fontSize: 12, fontWeight: "800", letterSpacing: 1.2, color: colors.brandStrong, textTransform: "uppercase" },
  score: { fontSize: 24, fontWeight: "800", color: colors.text },
  backdrop: { flex: 1, backgroundColor: "rgba(15,23,42,0.35)" },
  sheet: { maxHeight: "70%", backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: space.md, gap: space.sm },
  sheetHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  option: { flexDirection: "row", gap: space.sm, alignItems: "center", borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: space.sm },
  optionSelected: { borderColor: colors.brand, backgroundColor: colors.brandSoft },
  optionValue: {
    minWidth: 32,
    textAlign: "center",
    fontWeight: "800",
    color: colors.brandInk,
    backgroundColor: colors.brandSoft,
    borderRadius: radius.sm,
    paddingVertical: 4,
    overflow: "hidden",
  },
  optionLabel: { flex: 1, fontSize: 15, lineHeight: 21, color: colors.text },
});
