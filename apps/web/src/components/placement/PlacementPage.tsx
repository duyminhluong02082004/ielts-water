"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  getLearnerSummary,
  getPlacementTest,
  listPlacementResults,
  submitPlacement,
  type Goal,
  type LearnerSummary,
  type PlacementResult,
  type PlacementRetake,
  type PlacementTest,
} from "../../lib/api/placementClient";
import { gapToTarget } from "../../lib/placement/placementLabels";
import { canStartTest, entryStep, stepAfterGoalSaved } from "../../lib/placement/placementFlow";
import { retakeLine, retakeTooSoonMessage } from "../../lib/progress/bandProgressLabels";
import { useAccount } from "../auth/AccountProvider";
import { ProductShell } from "../layout/ProductShell";
import { GoalForm } from "./GoalForm";
import { PlacementListening } from "./PlacementListening";
import { PlacementReading } from "./PlacementReading";
import { PlacementResultView } from "./PlacementResultView";
import styles from "./Placement.module.css";

type Step = "loading" | "goal" | "intro" | "reading" | "listening" | "result";

const STEP_LABELS: { step: Exclude<Step, "loading">; label: string }[] = [
  { step: "goal", label: "1. Mục tiêu" },
  { step: "intro", label: "2. Giới thiệu" },
  { step: "reading", label: "3. Reading" },
  { step: "listening", label: "4. Listening" },
  { step: "result", label: "5. Kết quả" },
];

export function PlacementPage() {
  const { state: account } = useAccount();

  return (
    <ProductShell>
      <div className={styles.page}>
        <div className={styles.wrap}>
          {account.status === "loading" ? <div aria-busy="true" style={{ minHeight: "50vh" }} /> : null}
          {account.status === "signed-out" ? <SignInPrompt /> : null}
          {account.status === "signed-in" ? <Flow /> : null}
        </div>
      </div>
    </ProductShell>
  );
}

function SignInPrompt() {
  return (
    <div className={`${styles.card} ${styles.narrow}`} style={{ textAlign: "center" }}>
      <h1 className={styles.cardTitle}>Đăng nhập để làm bài kiểm tra đầu vào</h1>
      <p className={styles.muted} style={{ marginTop: 8 }}>
        Mục tiêu và kết quả được lưu vào tài khoản để bạn theo dõi sự tiến bộ về sau.
      </p>
      <div className={styles.actions} style={{ justifyContent: "center" }}>
        <Link href="/login" className={styles.primary}>
          Đăng nhập
        </Link>
        <Link href="/register" className={styles.secondary}>
          Tạo tài khoản
        </Link>
      </div>
    </div>
  );
}

function Flow() {
  const { state: account, signOut, markPlacementDone } = useAccount();
  const gated = account.status === "signed-in" && account.account.role === "LEARNER" && account.account.placementRequired === true;
  const [limitReached, setLimitReached] = useState(false);
  const [step, setStep] = useState<Step>("loading");
  const [summary, setSummary] = useState<LearnerSummary | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [goal, setGoal] = useState<Goal | null>(null);

  const [test, setTest] = useState<PlacementTest | null>(null);
  const [testError, setTestError] = useState<string | null>(null);
  const [readingAnswers, setReadingAnswers] = useState<Record<string, string>>({});
  const [listeningAnswers, setListeningAnswers] = useState<Record<string, string>>({});
  const startedAt = useRef<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [result, setResult] = useState<PlacementResult | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  // PLAN-03: the result before the latest one (to show the change) and whether another sitting is open yet.
  const [previous, setPrevious] = useState<PlacementResult | null>(null);
  const [retake, setRetake] = useState<PlacementRetake>({ availableNow: true, nextAvailableAt: null });
  const [tooSoon, setTooSoon] = useState(false);
  // True while the cooldown is being re-checked just before the test starts; and what to tell the learner if it turns out to be closed.
  const [checkingRetake, setCheckingRetake] = useState(false);
  const [lockedNotice, setLockedNotice] = useState<string | null>(null);
  // True while the goal editor was opened on its own (not as part of a retake): saving or going back returns to the result.
  const [editOnly, setEditOnly] = useState(false);

  const prepareTest = useCallback(async () => {
    setTestError(null);
    const loaded = await getPlacementTest();
    if (!loaded.ok) {
      setTestError(
        loaded.failure.kind === "unexpected" && loaded.failure.code === "PLACEMENT_UNAVAILABLE"
          ? "Bài kiểm tra đầu vào tạm thời chưa sẵn sàng. Bạn hãy quay lại sau nhé."
          : "Chưa tải được đề. Hãy kiểm tra kết nối và thử lại.",
      );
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

  const loadSummary = useCallback(async () => {
    setLoadError(false);
    const loaded = await getLearnerSummary();
    if (!loaded.ok) {
      setLoadError(true);
      return;
    }
    // Another tab may have finished the entry test: the server is right, so lift the gate here too.
    if (!loaded.data.placementRequired) markPlacementDone();
    setSummary(loaded.data);
    setGoal(loaded.data.goal);
    setRetake(loaded.data.placementRetake ?? { availableNow: true, nextAvailableAt: null });
    if (loaded.data.latestPlacement) {
      const latest = loaded.data.latestPlacement;
      setResult(latest);
      void loadPrevious(latest.id);
      // "/placement?retake=1" (progress page): the intro when a new sitting is open. "?goal=1": the goal editor.
      const params = new URLSearchParams(window.location.search);
      const retakeInfo = loaded.data.placementRetake ?? { availableNow: true, nextAvailableAt: null };
      const next = entryStep({ hasResult: true, retakeAvailable: retakeInfo.availableNow, hasGoal: Boolean(loaded.data.goal) }, { goal: params.get("goal") === "1", retake: params.get("retake") === "1" });
      setStep(next);
      setEditOnly(next === "goal");
      if (next === "intro") void prepareTest();
    } else {
      setStep("goal");
    }
  }, [markPlacementDone, loadPrevious, prepareTest]);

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
    else window.scrollTo({ top: 0 });
  }

  function backToResult() {
    setEditOnly(false);
    setStep("result");
    window.scrollTo({ top: 0 });
  }

  async function startReading() {
    // The cooldown may have started in another tab since this page loaded: check before walking into a 30-minute test.
    if (summary?.latestPlacement) {
      setCheckingRetake(true);
      setLockedNotice(null);
      try {
        const fresh = await getLearnerSummary();
        if (fresh.ok) {
          const freshRetake = fresh.data.placementRetake ?? { availableNow: true, nextAvailableAt: null };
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
    startedAt.current = Date.now();
    setStep("reading");
    window.scrollTo({ top: 0 });
  }

  function finishReading(byTimer: boolean) {
    setTimedOut(byTimer);
    setStep("listening");
    window.scrollTo({ top: 0 });
  }

  async function finishListening() {
    setSubmitting(true);
    setSubmitError(null);
    const durationSeconds = startedAt.current ? Math.min(4 * 60 * 60, Math.round((Date.now() - startedAt.current) / 1000)) : undefined;
    const submitted = await submitPlacement({ readingAnswers, listeningAnswers, durationSeconds });
    setSubmitting(false);
    if (!submitted.ok) {
      const failure = submitted.failure;
      if (failure.kind === "unexpected" && failure.code === "PLACEMENT_RETAKE_TOO_SOON") {
        setTooSoon(true);
        setRetake({ availableNow: false, nextAvailableAt: failure.nextAvailableAt ?? null, cooldownDays: failure.cooldownDays ?? retake.cooldownDays });
        setSubmitError(retakeTooSoonMessage(failure.nextAvailableAt, undefined, failure.cooldownDays ?? retake.cooldownDays));
        return;
      }
      setLimitReached(submitted.failure.kind === "unexpected" && submitted.failure.code === "PLACEMENT_LIMIT_REACHED");
      setSubmitError(
        submitted.failure.kind === "unexpected" && submitted.failure.code === "PLACEMENT_LIMIT_REACHED"
          ? "Hôm nay bạn đã làm bài kiểm tra này nhiều lần. Hãy quay lại vào ngày mai."
          : "Chưa nộp được bài. Câu trả lời của bạn vẫn còn đây — hãy thử nộp lại.",
      );
      return;
    }
    markPlacementDone();
    setTooSoon(false);
    setResult(submitted.data);
    setSummary((before) => {
      const currentGoal = before?.goal ?? goal;
      return {
        goal: currentGoal,
        latestPlacement: submitted.data,
        gapToGoal: currentGoal ? gapToTarget(currentGoal.targetBand, submitted.data.overallBand) : null,
        placementRequired: false,
        placementRetake: before?.placementRetake ?? { availableNow: true, nextAvailableAt: null },
      };
    });
    // Whether another sitting is open now (a redo within 24 hours still is) and what changed since last time.
    void loadPrevious(submitted.data.id);
    void getLearnerSummary().then((fresh) => {
      if (fresh.ok) setRetake(fresh.data.placementRetake);
    });
    setStep("result");
    window.scrollTo({ top: 0 });
  }

  if (loadError) {
    return (
      <div className={`${styles.card} ${styles.narrow}`}>
        <p className={`${styles.notice} ${styles.noticeError}`} role="alert">
          Chưa tải được dữ liệu của bạn. Hãy thử lại.
        </p>
        <div className={styles.actions}>
          <button type="button" className={styles.primary} onClick={() => void loadSummary()}>
            Thử lại
          </button>
        </div>
      </div>
    );
  }

  if (step === "loading") return <div aria-busy="true" style={{ minHeight: "50vh" }} />;

  const canStart = canStartTest({ hasResult: Boolean(summary?.latestPlacement), retakeAvailable: retake.availableNow });
  // The goal editor opened on its own (edit-only) is not part of the test flow, so it shows no progress steps.
  const showSteps = step !== "reading" && step !== "listening" && !(step === "goal" && editOnly);

  return (
    <>
      {showSteps ? (
        <ol className={`${styles.steps} ${styles.narrow}`} aria-label="Các bước" style={{ marginBottom: 8 }}>
          {STEP_LABELS.map(({ step: key, label }, index) => {
            const currentIndex = STEP_LABELS.findIndex((item) => item.step === step);
            return (
              <li key={key} className={`${styles.step} ${key === step ? styles.stepActive : ""} ${index < currentIndex ? styles.stepDone : ""}`} aria-current={key === step ? "step" : undefined}>
                {label}
              </li>
            );
          })}
        </ol>
      ) : null}

      {step === "goal" ? (
        <div className={styles.narrow}>
          <p className={styles.eyebrow}>Mục tiêu & kiểm tra đầu vào</p>
          {gated ? (
            <p className={`${styles.notice} ${styles.narrow}`} role="status" style={{ marginBottom: 12 }}>
              Bài kiểm tra đầu vào bắt buộc một lần để hệ thống lập lộ trình phù hợp cho bạn. Làm xong là bạn vào học bình thường.
            </p>
          ) : null}
          <h1 className={styles.title}>{editOnly ? "Cập nhật mục tiêu của bạn" : "Bạn muốn đạt band mấy?"}</h1>
          <p className={styles.lead}>
            {editOnly
              ? "Chỉnh band mục tiêu, ngày thi hoặc số giờ học mỗi tuần. Lộ trình và ước tính tiến độ sẽ được tính lại theo mục tiêu mới."
              : "Cho IELTS Water biết mục tiêu của bạn, rồi làm một bài kiểm tra ngắn (khoảng 30 phút) để biết bạn đang đứng ở đâu. Kết quả là điểm xuất phát để theo dõi sự tiến bộ."}
          </p>
          <GoalForm initial={goal} onSaved={handleGoalSaved} submitLabel={editOnly ? "Lưu mục tiêu" : undefined} />
          {editOnly && result ? (
            <div className={styles.actions}>
              <button type="button" className={styles.secondary} onClick={backToResult}>
                Quay lại kết quả
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {step === "intro" ? (
        <div className={styles.narrow}>
          <p className={styles.eyebrow}>Kiểm tra đầu vào</p>
          <h1 className={styles.title}>Sẵn sàng chưa?</h1>
          <p className={styles.lead}>Bài kiểm tra gồm 2 phần, khoảng {test?.estimatedMinutes ?? 30} phút.</p>
          <div className={styles.card}>
            <div className={styles.parts}>
              <div className={styles.part}>
                <p className={styles.partName}>Phần 1 · Reading — {test?.reading.timeLimitMinutes ?? 20} phút</p>
                <p className={styles.partMeta}>1 bài đọc và {test?.reading.questions.length ?? 13} câu hỏi. Hết giờ, hệ thống tự chuyển sang phần Listening.</p>
              </div>
              <div className={styles.part}>
                <p className={styles.partName}>Phần 2 · Listening — khoảng 8 phút</p>
                <p className={styles.partMeta}>1 đoạn hội thoại và {test?.listening.questions.length ?? 10} câu hỏi. Bài nghe chỉ phát một lần, giống đề thi thật.</p>
              </div>
            </div>
            <ul className={styles.rules}>
              <li>Làm ở nơi yên tĩnh, bật loa hoặc đeo tai nghe.</li>
              <li>Không cần tra từ điển — kết quả chỉ dùng để gợi ý lộ trình cho bạn.</li>
              <li>Câu nào chưa chắc, cứ chọn đáp án bạn thấy hợp lý nhất.</li>
              <li>Đừng tải lại trang giữa chừng, câu trả lời sẽ mất.</li>
            </ul>
            {testError ? (
              <p className={`${styles.notice} ${styles.noticeError}`} role="alert">
                {testError}
              </p>
            ) : null}
            {lockedNotice ? (
              <p className={styles.notice} role="status">
                {lockedNotice}
              </p>
            ) : null}
            <div className={styles.actions}>
              <button type="button" className={styles.secondary} onClick={() => setStep("goal")}>
                Sửa mục tiêu
              </button>
              {testError ? (
                <button type="button" className={styles.primary} onClick={() => void prepareTest()}>
                  Tải lại đề
                </button>
              ) : (
                canStart ? (
                  <button type="button" className={styles.primary} onClick={() => void startReading()} disabled={!test || checkingRetake}>
                    {checkingRetake ? "Đang kiểm tra…" : test ? "Bắt đầu làm bài" : "Đang tải đề…"}
                  </button>
                ) : (
                  <span className={styles.retakeLocked} aria-disabled="true">
                    {retakeLine(retake).label}
                  </span>
                )
              )}
            </div>
          </div>
        </div>
      ) : null}

      {step === "reading" && test ? (
        <PlacementReading
          part={test.reading}
          answers={readingAnswers}
          onAnswer={(questionNumber, value) => setReadingAnswers((previous) => ({ ...previous, [String(questionNumber)]: value }))}
          onFinish={finishReading}
        />
      ) : null}

      {step === "listening" && test ? (
        <>
          {timedOut ? (
            <p className={`${styles.notice} ${styles.narrow}`} role="status" style={{ marginBottom: 12 }}>
              Đã hết giờ phần Reading nên hệ thống tự chuyển sang phần Listening.
            </p>
          ) : null}
          <PlacementListening
            part={test.listening}
            answers={listeningAnswers}
            onAnswer={(questionNumber, value) => setListeningAnswers((previous) => ({ ...previous, [String(questionNumber)]: value }))}
            submitting={submitting}
            onFinish={() => void finishListening()}
          />
          {submitError ? (
            <p className={`${styles.notice} ${styles.noticeError} ${styles.narrow}`} role="alert">
              {submitError}
            </p>
          ) : null}
          {tooSoon ? (
            <div className={`${styles.actions} ${styles.narrow}`}>
              <Link href="/progress" className={styles.secondary}>
                Xem tiến độ
              </Link>
            </div>
          ) : null}
          {limitReached ? (
            <div className={`${styles.actions} ${styles.narrow}`}>
              <button type="button" className={styles.secondary} onClick={() => void signOut()}>
                Đăng xuất
              </button>
              <Link href="/settings" className={styles.secondary}>
                Quản lý tài khoản
              </Link>
            </div>
          ) : null}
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
            window.scrollTo({ top: 0 });
          }}
          onRetake={() => {
            setEditOnly(false);
            setStep("goal");
            setResult(null);
          }}
        />
      ) : null}
    </>
  );
}
