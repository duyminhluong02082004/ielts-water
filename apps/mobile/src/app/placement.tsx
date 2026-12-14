import { Redirect, router, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLeaveGuard } from "../components/ExamKit";
import { GoalForm, PlacementResultView } from "../components/placement";
import { PlacementListening, PlacementReading, TestFrame } from "../components/placementTest";
import { Button, Card, Eyebrow, Loading, Notice } from "../components/ui";
import { useAccount } from "../lib/account";
import { getLearnerSummary, getPlacementTest, listPlacementResults, submitPlacement } from "../lib/learner";
import {
  PLACEMENT_TEXT,
  canStartTest,
  entryStep,
  gapToTarget,
  isHeldAtPlacement,
  placementLoadFailureText,
  placementSubmitFailure,
  retakeLine,
  retakeTooSoonMessage,
  stepAfterGoalSaved,
  type Goal,
  type LearnerSummary,
  type PlacementResult,
  type PlacementRetake,
  type PlacementTest,
} from "../lib/learnerRules";
import { colors, space, type } from "../lib/theme";
import { useExamKeepAwake } from "../lib/useExamKeepAwake";

type Step = "loading" | "goal" | "intro" | "reading" | "listening" | "result";

const STEP_LABELS: { step: Exclude<Step, "loading">; label: string }[] = [
  { step: "goal", label: "1. Mục tiêu" },
  { step: "intro", label: "2. Giới thiệu" },
  { step: "reading", label: "3. Reading" },
  { step: "listening", label: "4. Listening" },
  { step: "result", label: "5. Kết quả" },
];

const LEAVE_MESSAGE = "Nếu rời đi bây giờ, câu trả lời của bạn sẽ mất và bạn phải làm lại bài từ đầu.";
const OPEN_RETAKE: PlacementRetake = { availableNow: true, nextAvailableAt: null };

/**
 * PLAN-01 on the app — the entry test: goal, intro, a Reading part (20 minutes, timed), a Listening part (played
 * once) and the result. Mandatory once for a LEARNER (the gate in the root layout sends them here); later it is the
 * goal editor and the retake. Every score is the server's.
 */
export default function PlacementScreen() {
  const { state } = useAccount();
  if (state.status === "signed-out") return <Redirect href="/login" />;
  if (state.status !== "signed-in") return <Loading />;
  return <Flow />;
}

function Flow() {
  const { state: account, signOut, markPlacementDone } = useAccount();
  const params = useLocalSearchParams<{ goal?: string; retake?: string }>();
  const gated = account.status === "signed-in" && isHeldAtPlacement(account.account);

  const [step, setStep] = useState<Step>("loading");
  const [summary, setSummary] = useState<LearnerSummary | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [goal, setGoal] = useState<Goal | null>(null);
  const [editOnly, setEditOnly] = useState(false);

  const [test, setTest] = useState<PlacementTest | null>(null);
  const [testError, setTestError] = useState<string | null>(null);
  const [readingAnswers, setReadingAnswers] = useState<Record<string, string>>({});
  const [listeningAnswers, setListeningAnswers] = useState<Record<string, string>>({});
  const startedAt = useRef<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [limitReached, setLimitReached] = useState(false);
  const [tooSoon, setTooSoon] = useState(false);
  const [result, setResult] = useState<PlacementResult | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [previous, setPrevious] = useState<PlacementResult | null>(null);
  const [retake, setRetake] = useState<PlacementRetake>(OPEN_RETAKE);
  const [checkingRetake, setCheckingRetake] = useState(false);
  const [lockedNotice, setLockedNotice] = useState<string | null>(null);

  const inTest = step === "reading" || step === "listening";
  // A submit that can never succeed (cooldown, daily limit) frees the learner to leave without the "lose your answers" prompt.
  useLeaveGuard(inTest && !tooSoon && !limitReached, LEAVE_MESSAGE);
  useExamKeepAwake(inTest);

  const prepareTest = useCallback(async () => {
    setTestError(null);
    const loaded = await getPlacementTest();
    if (!loaded.ok) {
      setTestError(placementLoadFailureText(loaded.failure));
      return;
    }
    setTest(loaded.data);
  }, []);

  /** The result just before `latestId`, if the learner has one. Best effort: no comparison on a failed request. */
  const loadPrevious = useCallback(async (latestId: string) => {
    const loaded = await listPlacementResults(2);
    if (!loaded.ok) return;
    const [newest, older] = loaded.data.items;
    setPrevious(newest?.id === latestId && older ? older : null);
  }, []);

  const wantsGoal = params.goal === "1";
  const wantsRetake = params.retake === "1";

  const loadSummary = useCallback(async () => {
    setLoadError(false);
    const loaded = await getLearnerSummary();
    if (!loaded.ok) {
      setLoadError(true);
      return;
    }
    // Another device may have finished the entry test: the server is right, so lift the gate here too.
    if (!loaded.data.placementRequired) markPlacementDone();
    const retakeInfo = loaded.data.placementRetake ?? OPEN_RETAKE;
    setSummary(loaded.data);
    setGoal(loaded.data.goal);
    setRetake(retakeInfo);
    if (loaded.data.latestPlacement) {
      const latest = loaded.data.latestPlacement;
      setResult(latest);
      void loadPrevious(latest.id);
      // "?retake=1" (Progress): the intro when a new sitting is open. "?goal=1": the goal editor.
      const next = entryStep({ hasResult: true, retakeAvailable: retakeInfo.availableNow, hasGoal: Boolean(loaded.data.goal) }, { goal: wantsGoal, retake: wantsRetake });
      setStep(next);
      setEditOnly(next === "goal");
      if (next === "intro") void prepareTest();
    } else {
      setStep("goal");
    }
  }, [markPlacementDone, loadPrevious, prepareTest, wantsGoal, wantsRetake]);

  useEffect(() => {
    // Loads the learner's goal and latest result once on arrival.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadSummary();
  }, [loadSummary]);

  function handleGoalSaved(saved: Goal) {
    setGoal(saved);
    const next = stepAfterGoalSaved({ hasResult: Boolean(summary?.latestPlacement), retakeAvailable: retake.availableNow, editOnly });
    // The result may have been cleared when a retake began; the latest one is still on the summary.
    if (next === "result" && !result && summary?.latestPlacement) setResult(summary.latestPlacement);
    setSummary((before) => (before ? { ...before, goal: saved, gapToGoal: before.latestPlacement ? gapToTarget(saved.targetBand, before.latestPlacement.overallBand) : null } : before));
    setStep(next);
    setEditOnly(false);
    if (next === "intro") void prepareTest();
  }

  function backToResult() {
    setEditOnly(false);
    setStep("result");
  }

  async function startReading() {
    // The cooldown may have started on another device since this screen loaded: check before walking into a 30-minute test.
    if (summary?.latestPlacement) {
      setCheckingRetake(true);
      setLockedNotice(null);
      try {
        const fresh = await getLearnerSummary();
        if (fresh.ok) {
          const freshRetake = fresh.data.placementRetake ?? OPEN_RETAKE;
          setRetake(freshRetake);
          if (!freshRetake.availableNow) {
            setLockedNotice(retakeTooSoonMessage(freshRetake.nextAvailableAt ?? undefined, undefined, freshRetake.cooldownDays));
            return;
          }
        }
      } finally {
        setCheckingRetake(false);
      }
    }
    setReadingAnswers({});
    setListeningAnswers({});
    setSubmitError(null);
    setTimedOut(false);
    setTooSoon(false);
    setLimitReached(false);
    startedAt.current = Date.now();
    setStep("reading");
  }

  function finishReading(byTimer: boolean) {
    setTimedOut(byTimer);
    setStep("listening");
  }

  async function finishListening() {
    if (submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    const durationSeconds = startedAt.current ? Math.min(4 * 60 * 60, Math.round((Date.now() - startedAt.current) / 1000)) : undefined;
    const submitted = await submitPlacement({ readingAnswers, listeningAnswers, durationSeconds });
    setSubmitting(false);
    if (!submitted.ok) {
      const failure = placementSubmitFailure(submitted.failure);
      if (failure.kind === "too_soon") {
        const days = failure.cooldownDays ?? retake.cooldownDays;
        setTooSoon(true);
        setRetake({ availableNow: false, nextAvailableAt: failure.nextAvailableAt ?? null, cooldownDays: days });
        setSubmitError(retakeTooSoonMessage(failure.nextAvailableAt, undefined, days));
        return;
      }
      setLimitReached(failure.kind === "limit");
      setSubmitError(failure.kind === "limit" ? PLACEMENT_TEXT.limit : PLACEMENT_TEXT.submitFailed);
      return;
    }
    markPlacementDone();
    setTooSoon(false);
    setLimitReached(false);
    setResult(submitted.data);
    setSummary((before) => {
      const currentGoal = before?.goal ?? goal;
      return {
        goal: currentGoal,
        latestPlacement: submitted.data,
        gapToGoal: currentGoal ? gapToTarget(currentGoal.targetBand, submitted.data.overallBand) : null,
        placementRequired: false,
        placementRetake: before?.placementRetake ?? OPEN_RETAKE,
      };
    });
    // Whether another sitting is open now (a redo within 24 hours still is) and what changed since last time.
    void loadPrevious(submitted.data.id);
    void getLearnerSummary().then((fresh) => {
      if (fresh.ok) setRetake(fresh.data.placementRetake ?? OPEN_RETAKE);
    });
    setStep("result");
  }

  const header = (
    <Stack.Screen options={{ title: "Kiểm tra đầu vào", headerBackVisible: !gated, gestureEnabled: !gated }} />
  );

  if (loadError) {
    return (
      <PageFrame>
        {header}
        <Notice tone="danger">{PLACEMENT_TEXT.summaryFailed}</Notice>
        <Button label="Thử lại" onPress={() => void loadSummary()} />
        {gated ? <GatedFooter onSignOut={() => void signOut()} /> : null}
      </PageFrame>
    );
  }

  if (step === "loading") {
    return (
      <PageFrame>
        {header}
        <Loading />
      </PageFrame>
    );
  }

  if (step === "reading" && test) {
    return (
      <TestFrame>
        {header}
        <PlacementReading
          part={test.reading}
          answers={readingAnswers}
          onAnswer={(questionNumber, value) => setReadingAnswers((current) => ({ ...current, [String(questionNumber)]: value }))}
          onFinish={finishReading}
        />
      </TestFrame>
    );
  }

  if (step === "listening" && test) {
    return (
      <TestFrame>
        {header}
        {timedOut || submitError ? (
          <View style={{ padding: space.sm, gap: space.xs, backgroundColor: colors.tint }}>
            {timedOut ? <Notice>Đã hết giờ phần Reading nên hệ thống tự chuyển sang phần Listening.</Notice> : null}
            {submitError ? <Notice tone="danger">{submitError}</Notice> : null}
            {tooSoon ? <Button label="Xem tiến độ" variant="secondary" onPress={() => router.replace("/progress")} /> : null}
            {limitReached ? (
              <>
                <Button label="Quản lý tài khoản" variant="secondary" onPress={() => router.push("/settings")} />
                <Button label="Đăng xuất" variant="ghost" onPress={() => void signOut()} />
              </>
            ) : null}
          </View>
        ) : null}
        <PlacementListening
          part={test.listening}
          answers={listeningAnswers}
          onAnswer={(questionNumber, value) => setListeningAnswers((current) => ({ ...current, [String(questionNumber)]: value }))}
          submitting={submitting}
          onFinish={() => void finishListening()}
        />
      </TestFrame>
    );
  }

  const canStart = canStartTest({ hasResult: Boolean(summary?.latestPlacement), retakeAvailable: retake.availableNow });
  // The goal editor opened on its own (edit-only) is not part of the test flow, so it shows no progress steps.
  const showSteps = !(step === "goal" && editOnly);

  return (
    <PageFrame key={step}>
      {header}
      {showSteps ? <Steps current={step} /> : null}

      {step === "goal" ? (
        <>
          <View style={{ gap: 4 }}>
            <Eyebrow>Mục tiêu & kiểm tra đầu vào</Eyebrow>
            <Text style={type.title}>{editOnly ? "Cập nhật mục tiêu của bạn" : "Bạn muốn đạt band mấy?"}</Text>
          </View>
          {gated ? <Notice>Bài kiểm tra đầu vào bắt buộc một lần để hệ thống lập lộ trình phù hợp cho bạn. Làm xong là bạn vào học bình thường.</Notice> : null}
          <Text style={type.body}>
            {editOnly
              ? "Chỉnh band mục tiêu, ngày thi hoặc số giờ học mỗi tuần. Lộ trình và ước tính tiến độ sẽ được tính lại theo mục tiêu mới."
              : "Cho IELTS Water biết mục tiêu của bạn, rồi làm một bài kiểm tra ngắn (khoảng 30 phút) để biết bạn đang đứng ở đâu. Kết quả là điểm xuất phát để theo dõi sự tiến bộ."}
          </Text>
          <GoalForm initial={goal} onSaved={handleGoalSaved} submitLabel={editOnly ? "Lưu mục tiêu" : undefined} />
          {result ? <Button label="Quay lại kết quả" variant="secondary" onPress={backToResult} /> : null}
        </>
      ) : null}

      {step === "intro" ? (
        <>
          <View style={{ gap: 4 }}>
            <Eyebrow>Kiểm tra đầu vào</Eyebrow>
            <Text style={type.title}>Sẵn sàng chưa?</Text>
          </View>
          <Text style={type.body}>Bài kiểm tra gồm 2 phần, khoảng {test?.estimatedMinutes ?? 30} phút.</Text>
          <Card>
            <View style={styles.part}>
              <Text style={styles.partName}>Phần 1 · Reading — {test?.reading.timeLimitMinutes ?? 20} phút</Text>
              <Text style={type.small}>1 bài đọc và {test?.reading.questions.length ?? 13} câu hỏi. Hết giờ, hệ thống tự chuyển sang phần Listening.</Text>
            </View>
            <View style={styles.part}>
              <Text style={styles.partName}>Phần 2 · Listening — khoảng 8 phút</Text>
              <Text style={type.small}>1 đoạn hội thoại và {test?.listening.questions.length ?? 10} câu hỏi. Bài nghe chỉ phát một lần, giống đề thi thật.</Text>
            </View>
            <View style={{ gap: 6 }}>
              <Rule>Làm ở nơi yên tĩnh, bật loa hoặc đeo tai nghe, tăng âm lượng và tắt chế độ im lặng.</Rule>
              <Rule>Không cần tra từ điển — kết quả chỉ dùng để gợi ý lộ trình cho bạn.</Rule>
              <Rule>Câu nào chưa chắc, cứ chọn đáp án bạn thấy hợp lý nhất.</Rule>
              <Rule>Đừng thoát khỏi ứng dụng giữa chừng, câu trả lời sẽ mất.</Rule>
            </View>
          </Card>
          {testError ? <Notice tone="danger">{testError}</Notice> : null}
          {lockedNotice ? <Notice>{lockedNotice}</Notice> : null}
          {testError ? (
            <Button label="Tải lại đề" onPress={() => void prepareTest()} />
          ) : canStart ? (
            <Button label={checkingRetake ? "Đang kiểm tra…" : test ? "Bắt đầu làm bài" : "Đang tải đề…"} onPress={() => void startReading()} disabled={!test} loading={checkingRetake} />
          ) : (
            <Text style={[type.small, { textAlign: "center" }]}>{retakeLine(retake).label}</Text>
          )}
          <Button label="Sửa mục tiêu" variant="secondary" onPress={() => setStep("goal")} />
        </>
      ) : null}

      {step === "result" && result ? (
        <PlacementResultView
          result={result}
          goal={goal ?? summary?.goal ?? null}
          previous={previous}
          retake={retake}
          onEditGoal={() => {
            setEditOnly(true);
            setStep("goal");
          }}
          onRetake={() => {
            setEditOnly(false);
            // The previous result stays: the goal step offers "Quay lại kết quả" while one exists.
            setStep("goal");
          }}
        />
      ) : null}

      {gated && (step === "goal" || step === "intro") ? <GatedFooter onSignOut={() => void signOut()} /> : null}
    </PageFrame>
  );
}

function PageFrame({ children }: { children: ReactNode }) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.tint }} edges={["bottom"]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

function Steps({ current }: { current: Step }) {
  const currentIndex = STEP_LABELS.findIndex((item) => item.step === current);
  return (
    <View style={styles.steps} accessibilityLabel="Các bước">
      {STEP_LABELS.map(({ step, label }, index) => (
        <Text key={step} style={[styles.step, step === current && styles.stepActive, index < currentIndex && styles.stepDone]}>
          {label}
        </Text>
      ))}
    </View>
  );
}

function Rule({ children }: { children: string }) {
  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      <Text style={[type.body, { color: colors.brandStrong }]}>•</Text>
      <Text style={[type.body, { flex: 1 }]}>{children}</Text>
    </View>
  );
}

/** For a learner held at the entry test: the way to another account or to the account settings. */
function GatedFooter({ onSignOut }: { onSignOut: () => void }) {
  return (
    <Card>
      <Text style={styles.partName}>Cần đổi tài khoản?</Text>
      <Button label="Cài đặt tài khoản" variant="secondary" onPress={() => router.push("/settings")} />
      <Button label="Đăng xuất" variant="ghost" onPress={onSignOut} />
    </Card>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.md, paddingBottom: 60, gap: space.md },
  steps: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  step: { fontSize: 12, fontWeight: "700", color: colors.textFaint },
  stepActive: { color: colors.brandInk },
  stepDone: { color: colors.success },
  part: { gap: 2 },
  partName: { fontSize: 15, fontWeight: "800", color: colors.text },
});
