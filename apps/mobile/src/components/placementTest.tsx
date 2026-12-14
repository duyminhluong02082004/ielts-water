import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { API_BASE_URL } from "../lib/api";
import { confirmAction } from "../lib/confirm";
import { countAnswered, type PlacementReadingQuestion, type PlacementTest } from "../lib/learnerRules";
import { colors, radius, space, type } from "../lib/theme";
import { useScriptPlayer } from "../lib/useScriptPlayer";
import { formatClock, useCountdown } from "./ExamKit";
import { PlacementReadingQuestionField } from "./placement";
import { Button, Card, Field, Notice } from "./ui";

const LISTENING_NOTE_SCRIPT =
  "Bài nghe được đọc bằng giọng đọc tiếng Anh của điện thoại và chỉ phát một lần, giống đề thi thật. Hãy đọc lướt các câu hỏi bên dưới trước khi bấm nghe.";
const LISTENING_NOTE_AUDIO = "Bài nghe chỉ phát một lần duy nhất, giống đề thi thật. Hãy đọc lướt các câu hỏi bên dưới trước khi bấm nghe.";

/** The sticky bar of a part: its name, how many questions are answered and (Reading) the countdown. */
function PartBar({ title, answered, total, remaining }: { title: string; answered: number; total: number; remaining?: number | null }) {
  const urgent = remaining !== null && remaining !== undefined && remaining <= 120;
  return (
    <View style={styles.bar}>
      <View style={{ flex: 1 }}>
        <Text style={styles.barTitle}>{title}</Text>
        <Text style={type.small}>
          Đã trả lời {answered}/{total} câu
        </Text>
      </View>
      {remaining !== null && remaining !== undefined ? (
        <View style={[styles.timer, urgent && { backgroundColor: colors.dangerSoft }]} accessibilityRole="timer" accessibilityLabel={`Còn lại ${formatClock(remaining)}`}>
          <Text style={[styles.timerText, urgent && { color: colors.danger }]}>{formatClock(remaining)}</Text>
        </View>
      ) : null}
    </View>
  );
}

const AUDIO_LOAD_TIMEOUT_MS = 15_000;
const AUDIO_BROKEN_TEXT = "Không phát được bài nghe trên máy này. Bạn vẫn có thể trả lời các câu hỏi và nộp bài, nhưng kết quả Listening sẽ thấp.";

/** Part 1: one passage with its questions and a countdown that moves on by itself at 0. */
export function PlacementReading({
  part,
  answers,
  onAnswer,
  onFinish,
}: {
  part: PlacementTest["reading"];
  answers: Record<string, string>;
  onAnswer: (questionNumber: number, value: string) => void;
  /** `timedOut` is true when the countdown ended rather than the learner pressing the button. */
  onFinish: (timedOut: boolean) => void;
}) {
  // The clock starts when this part appears and survives re-renders.
  const [deadline] = useState(() => Date.now() + part.timeLimitMinutes * 60_000);
  const [pane, setPane] = useState<"passage" | "questions">("passage");
  const finished = useRef(false);

  const finish = (timedOut: boolean) => {
    if (finished.current) return;
    finished.current = true;
    onFinish(timedOut);
  };
  const remaining = useCountdown(deadline, () => finish(true));

  // Consecutive questions that share an instruction sit under one heading.
  const groups = useMemo(() => {
    const result: { instruction: string; hint: string | null; questions: PlacementReadingQuestion[] }[] = [];
    for (const question of part.questions) {
      const last = result[result.length - 1];
      if (last && last.instruction === question.instruction && last.hint === question.answerHint) last.questions.push(question);
      else result.push({ instruction: question.instruction, hint: question.answerHint, questions: [question] });
    }
    return result;
  }, [part.questions]);

  const answered = countAnswered(answers);
  const total = part.questions.length;

  function submit() {
    const missing = total - answered;
    if (missing > 0) {
      confirmAction(
        { title: "Còn câu chưa trả lời", message: `Bạn còn ${missing} câu chưa trả lời. Nộp phần Reading và sang phần Listening?`, confirmLabel: "Nộp và sang Listening", cancelLabel: "Làm tiếp" },
        () => finish(false),
      );
    } else finish(false);
  }

  return (
    <View style={{ flex: 1 }}>
      <PartBar title="Phần 1 · Reading" answered={answered} total={total} remaining={remaining ?? part.timeLimitMinutes * 60} />
      <View style={styles.tabs} accessibilityRole="tablist">
        <PaneTab label="Bài đọc" selected={pane === "passage"} onPress={() => setPane("passage")} />
        <PaneTab label={`Câu hỏi (${answered}/${total})`} selected={pane === "questions"} onPress={() => setPane("questions")} />
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" key={pane}>
        {pane === "passage" ? (
          <>
            <Text style={type.heading}>{part.title}</Text>
            {part.paragraphs.map((paragraph) => (
              <View key={paragraph.label} style={{ gap: 2 }}>
                <Text style={styles.paragraphLabel}>Đoạn {paragraph.label}</Text>
                <Text style={styles.paragraph}>{paragraph.text}</Text>
              </View>
            ))}
            <Button label="Sang phần câu hỏi" variant="secondary" onPress={() => setPane("questions")} />
          </>
        ) : (
          <>
            {groups.map((group) => (
              <View key={group.questions[0].questionNumber} style={{ gap: space.sm }}>
                <Text style={styles.instruction}>
                  Câu {group.questions[0].questionNumber}–{group.questions[group.questions.length - 1].questionNumber}. {group.instruction}
                  {group.hint ? ` ${group.hint}` : ""}
                </Text>
                {group.questions.map((question) => (
                  <PlacementReadingQuestionField
                    key={question.questionNumber}
                    question={question}
                    value={answers[String(question.questionNumber)] ?? ""}
                    onChange={(value) => onAnswer(question.questionNumber, value)}
                  />
                ))}
              </View>
            ))}
            <Button label="Nộp phần Reading và sang phần Listening" onPress={submit} />
          </>
        )}
      </ScrollView>
    </View>
  );
}

function PaneTab({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected }} onPress={onPress} style={[styles.tab, selected && styles.tabSelected]}>
      <Text style={[styles.tabText, selected && { color: colors.brandInk }]}>{label}</Text>
    </Pressable>
  );
}

/** Part 2: the recording plays once, like the real test; the learner answers while it plays and after. */
export function PlacementListening({
  part,
  answers,
  onAnswer,
  submitting,
  onFinish,
}: {
  part: PlacementTest["listening"];
  answers: Record<string, string>;
  onAnswer: (questionNumber: number, value: string) => void;
  submitting: boolean;
  onFinish: () => void;
}) {
  const answered = countAnswered(answers);
  const total = part.questions.length;
  const audioSource = part.audioUrl ? (part.audioUrl.startsWith("/") ? `${API_BASE_URL}${part.audioUrl}` : part.audioUrl) : null;

  function submit() {
    const missing = total - answered;
    if (missing > 0) {
      confirmAction(
        { title: "Còn câu chưa trả lời", message: `Bạn còn ${missing} câu chưa trả lời. Nộp bài và xem kết quả?`, confirmLabel: "Nộp bài", cancelLabel: "Làm tiếp" },
        onFinish,
      );
    } else onFinish();
  }

  return (
    <View style={{ flex: 1 }}>
      <PartBar title="Phần 2 · Listening" answered={answered} total={total} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Card>
          <Text style={type.heading}>{part.title}</Text>
          <Text style={type.body}>{audioSource ? LISTENING_NOTE_AUDIO : LISTENING_NOTE_SCRIPT}</Text>
          {audioSource ? <AudioOnce uri={audioSource} /> : <ScriptOnce lines={part.script} />}
        </Card>

        {part.questions.map((question) => (
          <Card key={question.questionNumber}>
            <View style={styles.questionHead}>
              <Text style={styles.number}>{question.questionNumber}</Text>
              <Text style={[type.body, { flex: 1, color: colors.text }]}>{question.prompt}</Text>
            </View>
            {question.kind === "options" ? (
              <View style={{ gap: 8 }} accessibilityRole="radiogroup">
                {question.options.map((option) => {
                  const selected = answers[String(question.questionNumber)] === option.key;
                  return (
                    <Pressable
                      key={option.key}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      onPress={() => onAnswer(question.questionNumber, option.key)}
                      style={[styles.choice, selected && styles.choiceSelected]}
                    >
                      <Text style={[styles.choiceText, selected && { fontWeight: "700", color: colors.brandInk }]}>
                        {option.key !== option.label ? `${option.key}. ${option.label}` : option.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <Field
                label={`Câu trả lời câu ${question.questionNumber}`}
                value={answers[String(question.questionNumber)] ?? ""}
                onChangeText={(value) => onAnswer(question.questionNumber, value)}
                placeholder="Nhập câu trả lời"
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={200}
              />
            )}
          </Card>
        ))}

        <Button label={submitting ? "Đang chấm bài…" : "Nộp bài và xem kết quả"} onPress={submit} loading={submitting} />
      </ScrollView>
    </View>
  );
}

/** The recording as read by the phone's own English voice: one start button, no pause and no replay. */
function ScriptOnce({ lines }: { lines: PlacementTest["listening"]["script"] }) {
  const player = useScriptPlayer(lines);
  return <OncePlayer started={player.started} finished={player.finished} onStart={player.play} />;
}

/** The recording as an audio file: loaded, then played once. */
function AudioOnce({ uri }: { uri: string }) {
  const player = useAudioPlayer(uri);
  const status = useAudioPlayerStatus(player);
  const [started, setStarted] = useState(false);
  const [finished, setFinished] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [failedToPlay, setFailedToPlay] = useState(false);
  const loaded = status.isLoaded;

  // A recording that has not loaded after a while is reported, but the start button stays: if it loads late it still plays.
  useEffect(() => {
    if (loaded) return;
    const timer = setTimeout(() => setTimedOut(true), AUDIO_LOAD_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [loaded]);

  useEffect(() => {
    const subscription = player.addListener("playbackStatusUpdate", (update) => {
      if (update.didJustFinish) setFinished(true);
    });
    return () => subscription.remove();
  }, [player]);

  const startedRef = useRef(false);
  async function start() {
    if (startedRef.current) return;
    startedRef.current = true;
    setStarted(true);
    try {
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
      player.play();
    } catch {
      setFailedToPlay(true);
    }
  }

  // Not shown once playback began (isLoaded can flicker mid-playback), only before it or when starting failed.
  const showNotice = !finished && (failedToPlay || (timedOut && !loaded && !started));
  return (
    <View style={{ gap: space.xs }}>
      {showNotice ? <Notice tone="danger">{AUDIO_BROKEN_TEXT}</Notice> : null}
      {failedToPlay ? null : <OncePlayer started={started} finished={finished} loading={!loaded} onStart={() => void start()} />}
    </View>
  );
}

function OncePlayer({ started, finished, loading = false, onStart }: { started: boolean; finished: boolean; loading?: boolean; onStart: () => void }) {
  if (finished) return <Notice tone="success">Bài nghe đã kết thúc. Hoàn tất các câu trả lời rồi nộp bài.</Notice>;
  if (started) return <Notice>Đang phát… Bạn có thể trả lời các câu hỏi ngay trong lúc nghe.</Notice>;
  return <Button label={loading ? "Đang tải bài nghe…" : "▶ Bắt đầu nghe (chỉ một lần)"} onPress={onStart} disabled={loading} />;
}

/** The full-height frame the test parts sit in (below the stack header). */
export function TestFrame({ children }: { children: ReactNode }) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.tint }} edges={["bottom"]}>
      {children}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.md, paddingVertical: space.xs, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border },
  barTitle: { fontSize: 15, fontWeight: "800", color: colors.text },
  timer: { minWidth: 84, paddingVertical: 8, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.brandSoft, alignItems: "center" },
  timerText: { fontSize: 18, fontWeight: "800", color: colors.brandInk, fontVariant: ["tabular-nums"] },
  tabs: { flexDirection: "row", gap: 8, padding: space.sm, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border },
  tab: { flex: 1, minHeight: 44, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface },
  tabSelected: { backgroundColor: colors.brandSoft, borderColor: colors.brand },
  tabText: { fontSize: 14, fontWeight: "700", color: colors.textMuted },
  content: { padding: space.md, paddingBottom: 60, gap: space.md },
  paragraphLabel: { fontSize: 12, fontWeight: "800", letterSpacing: 0.8, color: colors.brandStrong, textTransform: "uppercase" },
  paragraph: { fontSize: 16, lineHeight: 25, color: colors.text },
  instruction: { fontSize: 14, fontWeight: "700", lineHeight: 20, color: colors.navy },
  questionHead: { flexDirection: "row", gap: space.sm, alignItems: "flex-start" },
  number: { minWidth: 28, fontSize: 16, fontWeight: "800", color: colors.brandStrong },
  choice: { minHeight: 48, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 14, paddingVertical: 10, justifyContent: "center" },
  choiceSelected: { borderColor: colors.brand, backgroundColor: colors.brandSoft },
  choiceText: { fontSize: 15, lineHeight: 21, color: colors.text },
});
