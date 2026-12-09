import { Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ExamOverview, ExamResultCard, ExamTopBar, formatClock, useCountdown, useLeaveGuard } from "../../../components/ExamKit";
import { QuestionCard } from "../../../components/ListeningQuestionCard";
import { Button, Card, Loading, Notice } from "../../../components/ui";
import { confirmAction } from "../../../lib/confirm";
import { clearExamDraft, loadExamDraft, nowMs, saveExamDraft, toAnswerMap, type ExamDraft } from "../../../lib/examDraft";
import {
  allQuestions,
  getListeningTest,
  isCorrect,
  listeningBandEstimate,
  listeningStatsByType,
  saveListeningExamAttempt,
  scriptLines,
  toItem,
  type ListeningTest,
  type ScriptLine,
} from "../../../lib/listening";
import { useScriptPlayer } from "../../../lib/useScriptPlayer";
import { colors, radius, shadow, space, type } from "../../../lib/theme";
import { useExamKeepAwake } from "../../../lib/useExamKeepAwake";

type Phase = "intro" | "running" | "done";
type SaveState = "idle" | "saving" | "saved" | "failed";
type ExamLine = ScriptLine & { sectionNumber: number };

/**
 * MOB-13 — the whole Listening test as a timed sitting (the website's Mock
 * Test): every section in order, the recording heard once through the
 * device's voice (as in section practice — the app plays no other audio),
 * one countdown for the test, answers kept on the phone as they are typed,
 * a confirmation before handing in and an automatic hand-in at zero. Marked
 * with the website's rule; saved as an EXAM attempt like the website's.
 */
export default function ListeningExamScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const [test, setTest] = useState<ListeningTest | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  // ADM-02: 410 means an admin has hidden this test.
  const [hidden, setHidden] = useState(false);
  const [draft, setDraft] = useState<ExamDraft | null>(null);
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [phase, setPhase] = useState<Phase>("intro");
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [flagged, setFlagged] = useState<number[]>([]);
  const [sectionNumber, setSectionNumber] = useState(1);
  const [deadline, setDeadline] = useState<number | null>(null);
  const [overview, setOverview] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [heardResumed, setHeardResumed] = useState(false);
  const [openedAt] = useState(() => nowMs());
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const startedMs = useRef(0);
  const startedAt = useRef(new Date().toISOString());
  const clientRef = useRef<string | null>(null);
  const finished = useRef(false);
  // A resumed sitting that was handed in but never saved goes straight to saving again.
  const resubmit = useRef(false);
  const lastPlayedSection = useRef<number | null>(null);
  const scroll = useRef<ScrollView>(null);
  const questionY = useRef<Record<number, number>>({});

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    void getListeningTest(slug).then((result) => {
      if (cancelled) return;
      if (result.ok) {
        setTest(result.data);
        setSectionNumber(result.data.sections[0]?.sectionNumber ?? 1);
      } else {
        setHidden(result.failure.kind === "http" && result.failure.status === 410);
        setLoadFailed(true);
      }
    });
    void loadExamDraft("listening", slug).then((saved) => {
      if (cancelled) return;
      setDraft(saved);
      setDraftLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const sections = useMemo(() => [...(test?.sections ?? [])].sort((a, b) => a.sectionNumber - b.sectionNumber), [test]);
  // The whole recording: every section's script, in order.
  const lines = useMemo<ExamLine[]>(() => sections.flatMap((section) => scriptLines(section).map((line) => ({ ...line, sectionNumber: section.sectionNumber }))), [sections]);
  const questions = useMemo(() => (test ? allQuestions(test) : []), [test]);
  const player = useScriptPlayer(lines);
  const { playing: playerPlaying, current: playerLine, finished: playerFinished } = player;
  const heard = playerFinished || heardResumed;
  const answeredCount = questions.filter((question) => (answers[question.questionNumber] ?? "").trim()).length;
  const running = phase === "running";
  const done = phase === "done";
  // MOB-17: the screen stays on only while the timed sitting is running.
  useExamKeepAwake(running);
  const totalSeconds = (test?.durationMinutes ?? 0) * 60;

  async function save() {
    if (!test) return;
    setSaveState("saving");
    const submittedAt = new Date().toISOString();
    const elapsed = Math.max(0, Math.round((Date.parse(submittedAt) - Date.parse(startedAt.current)) / 1000));
    const saved = await saveListeningExamAttempt({
      clientRef: clientRef.current ?? `app-${test.slug}-exam-${nowMs().toString(36)}`,
      test,
      answers,
      startedAt: startedAt.current,
      submittedAt,
      timeSpentSeconds: Math.min(totalSeconds, elapsed),
    });
    setSaveState(saved.ok ? "saved" : "failed");
    // The sitting stays on the phone until the account has it.
    if (saved.ok) void clearExamDraft("listening", test.slug);
  }

  function finish() {
    if (finished.current || !test) return;
    finished.current = true;
    player.stop();
    setPhase("done");
    setOverview(false);
    setSectionNumber(sections[0]?.sectionNumber ?? 1);
    scroll.current?.scrollTo({ y: 0, animated: false });
    // Mark the sitting handed in first, so a failed save is retried rather than the exam reopened.
    void saveExamDraft("listening", test.slug, {
      v: 1,
      startedAt: startedMs.current,
      clientRef: clientRef.current ?? "",
      answers: { ...answers },
      flagged,
      audioLine: playerLine,
      audioDone: heard,
      submitted: true,
    }).then(() => save());
  }

  const remaining = useCountdown(running ? deadline : null, () => {
    setTimedOut(true);
    finish();
  });
  useLeaveGuard(running);

  useEffect(() => {
    if (!resubmit.current || phase !== "done") return;
    resubmit.current = false;
    void save();
    // save is re-created every render; this fires once per resumed sitting.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, answers]);

  // The visible section follows the recording as it moves on.
  useEffect(() => {
    if (!running || !playerPlaying) return;
    const playing = lines[playerLine]?.sectionNumber;
    if (playing !== undefined && playing !== lastPlayedSection.current) {
      lastPlayedSection.current = playing;
      setSectionNumber(playing);
    }
  }, [running, playerPlaying, playerLine, lines]);

  // Keep the sitting on the phone as it goes, so a restart does not lose it.
  useEffect(() => {
    if (!running || finished.current || !slug || deadline === null) return;
    void saveExamDraft("listening", slug, {
      v: 1,
      startedAt: startedMs.current,
      clientRef: clientRef.current ?? "",
      answers: { ...answers },
      flagged,
      audioLine: playerLine,
      audioDone: heard,
    });
  }, [running, slug, deadline, answers, flagged, playerLine, heard]);

  const title = test ? `${test.title} · Thi cả đề` : "Listening";

  if (loadFailed) {
    return (
      <Shell title={title}>
        <View style={{ padding: space.md }}>
          <Notice tone={hidden ? "info" : "danger"}>{hidden ? "Bài này đang tạm ẩn. Bạn có thể chọn bài khác; những lần làm trước vẫn còn trong lịch sử." : "Không tải được bài nghe này. Kiểm tra mạng rồi thử lại."}</Notice>
        </View>
      </Shell>
    );
  }
  if (!test) {
    return (
      <Shell title={title}>
        <Loading label="Đang mở đề thi…" />
      </Shell>
    );
  }

  const section = sections.find((entry) => entry.sectionNumber === sectionNumber) ?? sections[0];
  const items = section ? section.questions.map(toItem) : [];
  const sectionIndex = sections.findIndex((entry) => entry.sectionNumber === section?.sectionNumber);

  function startExam(resume: ExamDraft | null) {
    if (!test) return;
    finished.current = false;
    resubmit.current = false;
    const started = resume?.startedAt ?? nowMs();
    startedMs.current = started;
    startedAt.current = new Date(started).toISOString();
    clientRef.current = resume?.clientRef || `app-${test.slug}-exam-${nowMs().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    setAnswers(resume ? toAnswerMap(resume.answers) : {});
    setFlagged(resume?.flagged ?? []);
    setTimedOut(false);
    setSaveState("idle");
    setHeardResumed(Boolean(resume?.audioDone));
    setSectionNumber(sections[0]?.sectionNumber ?? 1);
    lastPlayedSection.current = null;
    if (resume?.submitted) {
      // Handed in earlier but never saved: save it again, do not reopen the exam.
      finished.current = true;
      resubmit.current = true;
      setDeadline(null);
      setPhase("done");
      return;
    }
    setDeadline(started + test.durationMinutes * 60_000);
    setPhase("running");
    if (resume) {
      player.seek(resume.audioLine ?? 0);
      const at = lines[resume.audioLine ?? 0]?.sectionNumber;
      if (at !== undefined) setSectionNumber(at);
    } else {
      // The recording starts with the clock, as in the exam room.
      player.restart();
    }
  }

  function submit() {
    if (remaining === 0) {
      finish();
      return;
    }
    const note = flagged.length ? `, ${flagged.length} câu đang đánh dấu` : "";
    confirmAction(
      {
        title: "Nộp bài thi?",
        message: `Bạn đã làm ${answeredCount}/${questions.length} câu${note}. Nộp rồi sẽ không sửa được.`,
        confirmLabel: "Nộp bài",
        cancelLabel: "Làm tiếp",
      },
      finish,
    );
  }

  function reset() {
    finished.current = false;
    player.stop();
    setPhase("intro");
    // An unsaved handed-in sitting is still on the phone: bring its resume card back.
    if (slug) void loadExamDraft("listening", slug).then(setDraft);
    setAnswers({});
    setFlagged([]);
    setDeadline(null);
    setTimedOut(false);
    setHeardResumed(false);
    setSaveState("idle");
    setSectionNumber(sections[0]?.sectionNumber ?? 1);
  }

  function setAnswer(questionNumber: number, value: string) {
    if (!running || remaining === 0) return;
    setAnswers((current) => ({ ...current, [questionNumber]: value }));
  }

  function toggleFlag(questionNumber: number) {
    setFlagged((current) => (current.includes(questionNumber) ? current.filter((n) => n !== questionNumber) : [...current, questionNumber]));
  }

  function goToSection(number: number, scrollToTop = true) {
    setSectionNumber(number);
    if (scrollToTop) scroll.current?.scrollTo({ y: 0, animated: false });
  }

  // ---- intro ----
  if (phase === "intro") {
    const left = draft ? Math.max(0, Math.ceil((draft.startedAt + totalSeconds * 1000 - openedAt) / 1000)) : 0;
    const noAudio = lines.length === 0;
    return (
      <Shell title={title}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={type.title}>{test.title}</Text>
          <Text style={type.small}>
            {sections.length} section · {questions.length} câu hỏi · {test.durationMinutes} phút
          </Text>

          {draftLoaded && draft ? (
            <Card tone="brand">
              <Text style={type.heading}>Bài thi đang làm dở</Text>
              <Text style={type.body}>
                {draft.submitted
                  ? "Bài này đã nộp nhưng chưa lưu được vào tài khoản. Bấm để nộp và lưu lại."
                  : left > 0
                  ? `Đồng hồ vẫn chạy: còn ${formatClock(left)}. Bài làm của bạn đã được lưu trên máy.${draft.audioDone ? "" : " Phần nghe sẽ tiếp tục từ chỗ bạn dừng."}`
                  : "Đã hết giờ. Bấm tiếp tục để nộp phần bạn đã làm."}
              </Text>
              <Button label={draft.submitted ? "Nộp và lưu lại" : left > 0 ? "Tiếp tục bài thi" : "Nộp phần đã làm"} onPress={() => startExam(draft)} />
              <Button
                label="Bỏ bài này"
                variant="ghost"
                onPress={() =>
                  confirmAction(
                    { title: "Bỏ bài thi đang làm?", message: "Các câu trả lời đã lưu sẽ bị xoá.", confirmLabel: "Bỏ bài", destructive: true },
                    () => {
                      void clearExamDraft("listening", test.slug);
                      setDraft(null);
                    },
                  )
                }
              />
            </Card>
          ) : null}

          <Card>
            <Text style={type.heading}>Thi thử cả đề</Text>
            <Text style={type.body}>• Nghe lần lượt {sections.length} section, mỗi đoạn ghi âm chỉ phát một lần (bạn được tạm dừng nhưng không nghe lại).</Text>
            <Text style={type.body}>• Đồng hồ {test.durationMinutes} phút bắt đầu cùng lúc với phần nghe và tự nộp bài khi hết giờ.</Text>
            <Text style={type.body}>• Bài làm được lưu trên máy; thoát app rồi quay lại vẫn làm tiếp được nếu còn giờ.</Text>
            <Text style={type.body}>• Đáp án, giải thích và lời thoại chỉ hiện sau khi nộp. Giọng đọc là giọng của máy, nên hãy đeo tai nghe và để chế độ im lặng tắt.</Text>
            {noAudio ? <Notice tone="danger">Đề này chưa có lời thoại để phát nên chưa thi cả đề được. Bạn vẫn luyện từng section được.</Notice> : null}
            <Button
              label={!draftLoaded ? "Đang kiểm tra…" : draft ? "Thi lại từ đầu" : "Bắt đầu thi"}
              variant={draft ? "secondary" : "primary"}
              disabled={noAudio || !draftLoaded}
              onPress={() =>
                draft
                  ? confirmAction({ title: "Thi lại từ đầu?", message: "Bài đang làm dở sẽ bị xoá.", confirmLabel: "Thi lại", destructive: true }, () => startExam(null))
                  : startExam(null)
              }
            />
          </Card>
        </ScrollView>
      </Shell>
    );
  }

  // ---- running / done ----
  const score = done ? questions.filter((question) => isCorrect(answers[question.questionNumber] ?? "", question)).length : 0;
  const playingLabel = lines[player.current] ? `Section ${lines[player.current].sectionNumber}` : "";
  const sectionLineOffset = lines.findIndex((line) => line.sectionNumber === section?.sectionNumber);

  return (
    <Shell title={title}>
      {running && remaining !== null ? <ExamTopBar remaining={remaining} answered={answeredCount} total={questions.length} onOverview={() => setOverview(true)} /> : null}

      {running ? (
        <View style={styles.player}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.playerTitle}>{heard ? "Đã nghe hết" : player.playing ? `Đang phát · ${playingLabel}` : player.started ? `Tạm dừng · ${playingLabel}` : "Phần nghe"}</Text>
            <Text style={type.small}>{heard ? "Mỗi đoạn chỉ phát một lần." : `Câu thoại ${Math.min(player.current + 1, lines.length)}/${lines.length} · chỉ nghe một lần`}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={player.playing ? "Tạm dừng" : "Phát"}
            disabled={heard}
            onPress={player.playing ? player.pause : player.play}
            style={[styles.playButton, heard && { opacity: 0.4 }]}
          >
            <Text style={styles.playIcon}>{player.playing ? "❚❚" : "▶"}</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={styles.tabs}>
        {sections.map((entry) => (
          <Pressable
            key={entry.sectionNumber}
            accessibilityRole="button"
            accessibilityState={{ selected: entry.sectionNumber === section?.sectionNumber }}
            onPress={() => goToSection(entry.sectionNumber)}
            style={[styles.chip, entry.sectionNumber === section?.sectionNumber && styles.chipActive]}
          >
            <Text style={[styles.chipText, entry.sectionNumber === section?.sectionNumber && { color: "#fff" }]}>Section {entry.sectionNumber}</Text>
          </Pressable>
        ))}
      </View>

      <ScrollView ref={scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {done ? (
          <ExamResultCard
            score={score}
            maxScore={questions.length}
            band={listeningBandEstimate(score, questions.length)}
            stats={listeningStatsByType(questions, answers)}
            timedOut={timedOut}
            saveLine={saveState === "saving" ? "Đang lưu vào tài khoản…" : saveState === "saved" ? "Đã lưu vào tài khoản — tính vào Tiến độ của bạn." : saveState === "failed" ? "Chưa lưu được vào tài khoản." : ""}
            onRetrySave={saveState === "failed" ? () => void save() : null}
          />
        ) : null}

        {section?.description && running ? <Text style={type.small}>{section.description}</Text> : null}

        {items.map((item, index) => (
          <View key={item.question.id} onLayout={(event) => (questionY.current[item.question.questionNumber] = event.nativeEvent.layout.y)}>
            <QuestionCard
              item={item}
              showType={index === 0 || items[index - 1].question.questionType !== item.question.questionType}
              answer={answers[item.question.questionNumber] ?? ""}
              submitted={done}
              onAnswer={(value) => setAnswer(item.question.questionNumber, value)}
              flag={running ? { on: flagged.includes(item.question.questionNumber), toggle: () => toggleFlag(item.question.questionNumber) } : undefined}
            />
          </View>
        ))}

        {running && sectionIndex >= 0 && sectionIndex < sections.length - 1 ? (
          <Button label={`Sang Section ${sections[sectionIndex + 1].sectionNumber} →`} variant="secondary" onPress={() => goToSection(sections[sectionIndex + 1].sectionNumber)} />
        ) : null}

        {done && section ? (
          <Card>
            <Text style={type.heading}>Lời thoại · Section {section.sectionNumber}</Text>
            <Text style={type.small}>Bấm vào câu nào để nghe lại câu đó.</Text>
            {lines
              .map((line, index) => ({ line, index }))
              .filter(({ line }) => line.sectionNumber === section.sectionNumber)
              .map(({ line, index }) => (
                <Pressable
                  key={index}
                  accessibilityRole="button"
                  accessibilityLabel={`Nghe lại câu ${index - sectionLineOffset + 1}`}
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
        {done ? (
          <Button label="Thi lại / đổi chế độ" variant="secondary" onPress={reset} />
        ) : (
          <>
            {remaining === 0 ? <Text style={styles.warn}>Hết giờ. Đang nộp bài…</Text> : null}
            <Button label={`Nộp bài (${answeredCount}/${questions.length})`} onPress={submit} />
          </>
        )}
      </View>

      <ExamOverview
        visible={overview}
        onClose={() => setOverview(false)}
        groups={sections.map((entry) => ({
          title: `Section ${entry.sectionNumber}`,
          items: entry.questions.map((question) => ({
            number: question.questionNumber,
            answered: Boolean((answers[question.questionNumber] ?? "").trim()),
            flagged: flagged.includes(question.questionNumber),
            onPress: () => {
              goToSection(entry.sectionNumber, false);
              setTimeout(() => scroll.current?.scrollTo({ y: Math.max(0, (questionY.current[question.questionNumber] ?? 0) - 8), animated: true }), 150);
            },
          })),
        }))}
      />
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
  playButton: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.brandStrong, alignItems: "center", justifyContent: "center" },
  playIcon: { color: "#fff", fontSize: 16, fontWeight: "900" },
  tabs: { flexDirection: "row", flexWrap: "wrap", gap: 6, paddingHorizontal: space.md, paddingVertical: space.xs },
  chip: { minHeight: 40, paddingHorizontal: 14, justifyContent: "center", borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  chipActive: { backgroundColor: colors.brandStrong, borderColor: colors.brandStrong },
  chipText: { fontSize: 13, fontWeight: "700", color: colors.textMuted },
  content: { padding: space.md, paddingTop: space.sm, gap: space.md, paddingBottom: space.xl * 2 },
  line: { paddingVertical: 8, paddingHorizontal: space.sm, borderRadius: radius.sm, gap: 2 },
  lineActive: { backgroundColor: "#fef9c3" },
  speaker: { fontSize: 12, fontWeight: "800", color: colors.brandStrong },
  lineText: { fontSize: 15, lineHeight: 22, color: colors.text },
  footer: { padding: space.md, paddingTop: space.sm, gap: space.xs, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface },
  warn: { fontSize: 13, color: colors.danger },
});
