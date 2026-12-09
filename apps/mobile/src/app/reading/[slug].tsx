import { Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Icon } from "../../components/Icon";
import { ExamOverview, ExamResultCard, ExamTopBar, FlagButton, formatClock, useCountdown, useLeaveGuard } from "../../components/ExamKit";
import { Button, Card, Loading, Notice } from "../../components/ui";
import { confirmAction } from "../../lib/confirm";
import { clearExamDraft, loadExamDraft, nowMs, saveExamDraft, toAnswerMap, type ExamDraft } from "../../lib/examDraft";
import {
  answerKind,
  canSitReadingExam,
  passageNumbers,
  READING_EXAM_MINUTES,
  readingBandEstimate,
  readingStatsByType,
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
import { useExamKeepAwake } from "../../lib/useExamKeepAwake";

type View_ = "passage" | "questions";
type Highlight = { paragraphId: string | null; text: string } | null;
type SaveState = "idle" | "saving" | "saved" | "failed";
// MOB-13: "choose" is the first screen of a lesson — practice (the original flow) or a timed sitting.
type Mode = "choose" | "practice" | "exam";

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

  // MOB-13 — the timed sitting.
  const [mode, setMode] = useState<Mode>("choose");
  const [draft, setDraft] = useState<ExamDraft | null>(null);
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [deadline, setDeadline] = useState<number | null>(null);
  const [flagged, setFlagged] = useState<number[]>([]);
  const [overview, setOverview] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const startedMs = useRef(0);
  const questionY = useRef<Record<number, number>>({});
  const finished = useRef(false);
  // One hand-in at a time: the clock running out and an open confirm dialog must not both submit.
  const inFlight = useRef(false);
  // A resumed sitting that was handed in but never saved goes straight to submitting again.
  const resubmit = useRef(false);
  const exam = mode === "exam";
  // MOB-17: the screen stays on only while the timed sitting is running.
  useExamKeepAwake(exam && !check && !timedOut && !checking && deadline !== null);

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    void loadExamDraft("reading", slug).then((saved) => {
      if (cancelled) return;
      setDraft(saved);
      setDraftLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  async function save(result: ReadingCheck) {
    if (!lesson) return;
    clientRef.current ??= newClientRef(lesson.slug);
    setSaveState("saving");
    const submittedAt = new Date().toISOString();
    const elapsed = Math.max(0, Math.round((Date.parse(submittedAt) - Date.parse(startedAt.current)) / 1000));
    const saved = await saveReadingAttempt({
      mode: exam ? "EXAM" : "PRACTICE",
      bandEstimate: exam ? readingBandEstimate(result.score, result.maxScore) : undefined,
      clientRef: clientRef.current,
      lesson,
      check: result,
      startedAt: startedAt.current,
      submittedAt,
      timeSpentSeconds: exam ? Math.min(READING_EXAM_MINUTES * 60, elapsed) : elapsed,
    });
    setSaveState(saved.ok ? "saved" : "failed");
    // The sitting stays on the phone until the account has it.
    if (saved.ok && exam) void clearExamDraft("reading", lesson.slug);
  }

  async function runCheck() {
    if (!lesson || inFlight.current) return;
    inFlight.current = true;
    setChecking(true);
    setCheckFailed(false);
    const result = await checkReadingAnswers(lesson.slug, answers, startedAt.current);
    setChecking(false);
    if (!result.ok) {
      inFlight.current = false;
      setCheckFailed(true);
      return;
    }
    if (exam) {
      finished.current = true;
      await saveExamDraft("reading", lesson.slug, {
        v: 1,
        startedAt: startedMs.current,
        clientRef: clientRef.current ?? "",
        answers: { ...answers },
        flagged,
        submitted: true,
        check: result.data,
      });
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

  const remaining = useCountdown(exam && !check ? deadline : null, () => {
    setTimedOut(true);
    void runCheck();
  });
  useLeaveGuard(exam && !check);

  useEffect(() => {
    if (!resubmit.current || !exam || !check) return;
    resubmit.current = false;
    void save(check);
    // save is re-created every render; this fires once per resumed sitting.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exam, check]);

  // Keep the sitting on the phone as it goes, so a restart does not lose it.
  useEffect(() => {
    if (!exam || check || finished.current || !slug || deadline === null) return;
    void saveExamDraft("reading", slug, {
      v: 1,
      startedAt: startedMs.current,
      clientRef: clientRef.current ?? "",
      answers: { ...answers },
      flagged,
    });
  }, [exam, check, slug, deadline, answers, flagged]);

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

  if (mode === "choose") {
    return (
      <Shell title={lesson.title}>
        <ModeChoice
          lesson={lesson}
          draft={draft}
          ready={draftLoaded}
          onPractice={() => {
            startedAt.current = new Date().toISOString();
            clientRef.current = null;
            setMode("practice");
          }}
          onStartExam={() => startExam(null)}
          onResumeExam={() => startExam(draft)}
          onDiscardDraft={() => {
            void clearExamDraft("reading", lesson.slug);
            setDraft(null);
          }}
        />
      </Shell>
    );
  }

  const paragraphs = lesson.paragraphs.filter((paragraph) => paragraph.passageNumber === passage);
  const questions = lesson.questions.filter((question) => question.passageNumber === passage);

  function setAnswer(questionId: number, value: string) {
    if (check || (exam && remaining === 0)) return;
    setAnswers((current) => ({ ...current, [questionId]: value }));
    setConfirmEmpty(false);
  }

  function startExam(resume: ExamDraft | null) {
    if (!lesson) return;
    finished.current = false;
    inFlight.current = false;
    // A handed-in sitting carries its marking: resume shows the results and retries the save only.
    const handedIn = resume?.submitted && resume.check ? (resume.check as ReadingCheck) : null;
    resubmit.current = handedIn !== null;
    finished.current = handedIn !== null;
    const started = resume?.startedAt ?? nowMs();
    startedMs.current = started;
    startedAt.current = new Date(started).toISOString();
    clientRef.current = resume?.clientRef || newClientRef(lesson.slug);
    setAnswers(resume ? toAnswerMap(resume.answers) : {});
    setFlagged(resume?.flagged ?? []);
    setCheck(handedIn);
    setMaps({});
    setHighlight(null);
    setSaveState("idle");
    setCheckFailed(false);
    setTimedOut(false);
    setConfirmEmpty(false);
    setPassage(passages[0] ?? 1);
    setView(handedIn ? "questions" : "passage");
    setDeadline(handedIn ? null : started + READING_EXAM_MINUTES * 60_000);
    setMode("exam");
  }

  function submit() {
    if (!lesson) return;
    if (exam) {
      if (remaining === 0) {
        void runCheck();
        return;
      }
      const note = flagged.length ? `, ${flagged.length} câu đang đánh dấu` : "";
      confirmAction(
        {
          title: "Nộp bài thi?",
          message: `Bạn đã làm ${answeredCount}/${lesson.questions.length} câu${note}. Nộp rồi sẽ không sửa được.`,
          confirmLabel: "Nộp bài",
          cancelLabel: "Làm tiếp",
        },
        () => void runCheck(),
      );
      return;
    }
    const unanswered = lesson.questions.length - answeredCount;
    if (unanswered > 0 && !confirmEmpty) {
      setConfirmEmpty(true);
      return;
    }
    void runCheck();
  }

  function jumpToQuestion(question: ReadingQuestion) {
    setPassage(question.passageNumber);
    setView("questions");
    setTimeout(() => scroll.current?.scrollTo({ y: Math.max(0, (questionY.current[question.id] ?? 0) - 8), animated: true }), 150);
  }

  function toggleFlag(questionId: number) {
    setFlagged((current) => (current.includes(questionId) ? current.filter((id) => id !== questionId) : [...current, questionId]));
  }

  function restart() {
    inFlight.current = false;
    finished.current = false;
    if (exam) {
      // Back to the first screen: practice or a new sitting.
      // An unsaved handed-in sitting is still on the phone: bring its resume card back.
      if (slug) void loadExamDraft("reading", slug).then(setDraft);
      setDeadline(null);
      setFlagged([]);
      setTimedOut(false);
      setMode("choose");
    }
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
      {exam && !check && remaining !== null ? (
        <ExamTopBar remaining={remaining} answered={answeredCount} total={lesson.questions.length} onOverview={() => setOverview(true)} />
      ) : null}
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
            {check && exam ? (
              <ExamResultCard
                score={check.score}
                maxScore={check.maxScore}
                band={readingBandEstimate(check.score, check.maxScore)}
                stats={readingStatsByType(lesson, check)}
                timedOut={timedOut}
                saveLine={saveLine(saveState)}
                onRetrySave={saveState === "failed" ? () => void save(check) : null}
              />
            ) : check ? (
              <Card tone="brand">
                <Text style={styles.scoreLabel}>Kết quả</Text>
                <Text style={styles.score}>
                  {check.score}/{check.maxScore} câu đúng
                </Text>
                <Text style={type.small}>{saveLine(saveState)}</Text>
                {saveState === "failed" ? <Button label="Lưu lại" variant="secondary" onPress={() => void save(check)} /> : null}
              </Card>
            ) : null}
            {questions.map((question, index) => (
              <View key={question.id} onLayout={(event) => (questionY.current[question.id] = event.nativeEvent.layout.y)}>
              <QuestionCard
                question={question}
                lockedInput={exam && remaining === 0}
                flag={exam && !check ? { on: flagged.includes(question.id), toggle: () => toggleFlag(question.id) } : undefined}
                showInstruction={index === 0 || questions[index - 1].groupInstruction !== question.groupInstruction}
                answer={answers[question.id] ?? ""}
                duplicateLetter={isDuplicateLetter(question, questions, answers)}
                result={results.get(question.id)}
                map={maps[question.id]}
                onAnswer={(value) => setAnswer(question.id, value)}
                onPick={() => setPicking(question)}
                onShowInPassage={(paragraphId, text) => showInPassage(question, paragraphId, text)}
              />
              </View>
            ))}
            {exam && !check && passages.indexOf(passage) < passages.length - 1 ? (
              <Button label={`Sang Passage ${passages[passages.indexOf(passage) + 1]} →`} variant="secondary" onPress={() => { setPassage(passages[passages.indexOf(passage) + 1]); scroll.current?.scrollTo({ y: 0, animated: false }); }} />
            ) : null}
          </>
        )}
      </ScrollView>

      <View style={styles.footer}>
        {check ? (
          <Button label={exam ? "Thi lại / đổi chế độ" : "Làm lại bài này"} variant="secondary" onPress={restart} />
        ) : exam ? (
          <>
            {remaining === 0 ? <Text style={styles.warn}>{checkFailed ? "Hết giờ nhưng chưa nộp được. Kiểm tra mạng rồi bấm “Nộp bài” để thử lại; bài làm của bạn vẫn được giữ." : "Hết giờ. Đang nộp bài…"}</Text> : null}
            {checkFailed && remaining !== 0 ? <Text style={styles.warn}>Chưa nộp được. Kiểm tra mạng rồi thử lại.</Text> : null}
            <Button label={`Nộp bài (${answeredCount}/${lesson.questions.length})`} loading={checking} onPress={submit} />
          </>
        ) : (
          <>
            {confirmEmpty ? (
              <Text style={styles.warn}>
                Còn {lesson.questions.length - answeredCount} câu chưa trả lời. Bấm “Nộp bài” lần nữa để nộp luôn.
              </Text>
            ) : null}
            {checkFailed ? <Text style={styles.warn}>Chưa nộp được. Kiểm tra mạng rồi thử lại.</Text> : null}
            <Button label="Nộp bài" loading={checking} onPress={submit} />
          </>
        )}
      </View>

      <ExamOverview
        visible={overview}
        onClose={() => setOverview(false)}
        groups={passages.map((number) => ({
          title: `Passage ${number}`,
          items: lesson.questions
            .filter((question) => question.passageNumber === number)
            .map((question) => ({
              number: question.questionNumber,
              answered: Boolean((answers[question.id] ?? "").trim()),
              flagged: flagged.includes(question.id),
              onPress: () => jumpToQuestion(question),
            })),
        }))}
      />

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

function saveLine(state: SaveState): string {
  if (state === "saving") return "Đang lưu vào tài khoản…";
  if (state === "saved") return "Đã lưu vào tài khoản — tính vào Tiến độ của bạn.";
  if (state === "failed") return "Chưa lưu được vào tài khoản.";
  return "";
}

/** MOB-13: the first screen of a lesson — practise at your own pace, or sit it as a timed test. */
function ModeChoice({
  lesson,
  draft,
  ready,
  onPractice,
  onStartExam,
  onResumeExam,
  onDiscardDraft,
}: {
  lesson: ReadingLesson;
  draft: ExamDraft | null;
  ready: boolean;
  onPractice: () => void;
  onStartExam: () => void;
  onResumeExam: () => void;
  onDiscardDraft: () => void;
}) {
  const eligible = canSitReadingExam(lesson);
  const [openedAt] = useState(() => nowMs());
  const passageCount = passageNumbers(lesson).length;
  const left = draft ? Math.max(0, Math.ceil((draft.startedAt + READING_EXAM_MINUTES * 60_000 - openedAt) / 1000)) : 0;
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={type.title}>{lesson.title}</Text>
      <Text style={type.small}>
        {passageCount} passage · {lesson.questions.length} câu hỏi
      </Text>

      {ready && draft && eligible ? (
        <Card tone="brand">
          <Text style={type.heading}>Bài thi đang làm dở</Text>
          <Text style={type.body}>
            {draft.submitted
              ? "Bài này đã nộp nhưng chưa lưu được vào tài khoản. Bấm để nộp và lưu lại."
              : left > 0
                ? `Đồng hồ vẫn chạy: còn ${formatClock(left)}. Bài làm của bạn đã được lưu trên máy.`
                : "Đã hết giờ. Bấm tiếp tục để nộp phần bạn đã làm."}
          </Text>
          <Button label={draft.submitted ? "Nộp và lưu lại" : left > 0 ? "Tiếp tục bài thi" : "Nộp phần đã làm"} onPress={onResumeExam} />
          <Button
            label="Bỏ bài này"
            variant="ghost"
            onPress={() =>
              confirmAction(
                { title: "Bỏ bài thi đang làm?", message: "Các câu trả lời đã lưu sẽ bị xoá.", confirmLabel: "Bỏ bài", destructive: true },
                onDiscardDraft,
              )
            }
          />
        </Card>
      ) : null}

      <Card>
        <Text style={type.heading}>Luyện tập</Text>
        <Text style={type.body}>Làm theo nhịp của bạn, không tính giờ. Nộp bài để xem đáp án, lời giải thích và bằng chứng trong bài.</Text>
        <Button label="Bắt đầu luyện tập" variant={eligible ? "secondary" : "primary"} onPress={onPractice} />
      </Card>

      <Card>
        <Text style={type.heading}>Thi thử có giờ</Text>
        <Text style={type.body}>
          {READING_EXAM_MINUTES} phút cho cả đề như thi thật. Đồng hồ chạy ngay khi bạn bắt đầu và bài tự nộp khi hết giờ; đáp án chỉ hiện sau khi nộp. Có band ước tính.
        </Text>
        {!ready ? (
          <Text style={type.small}>Đang kiểm tra bài đang làm dở…</Text>
        ) : eligible ? (
          <Button label={draft ? "Thi lại từ đầu" : "Bắt đầu thi thử"} onPress={() => (draft ? confirmAction({ title: "Thi lại từ đầu?", message: "Bài đang làm dở sẽ bị xoá.", confirmLabel: "Thi lại", destructive: true }, onStartExam) : onStartExam())} />
        ) : (
          <Notice>Bài này chưa đủ độ dài của một đề thi (cần 3 passage và 36–42 câu) nên chỉ luyện tập được. Hãy chọn một đề đầy đủ để thi thử có giờ.</Notice>
        )}
      </Card>
    </ScrollView>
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
  lockedInput = false,
  flag,
}: {
  lockedInput?: boolean;
  flag?: { on: boolean; toggle: () => void };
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
  const locked = Boolean(result) || lockedInput;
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
          {flag ? <FlagButton on={flag.on} onPress={flag.toggle} /> : null}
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
