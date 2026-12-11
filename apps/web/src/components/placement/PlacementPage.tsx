"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  getLearnerSummary,
  getPlacementTest,
  submitPlacement,
  type Goal,
  type LearnerSummary,
  type PlacementResult,
  type PlacementTest,
} from "../../lib/api/placementClient";
import { gapToTarget } from "../../lib/placement/placementLabels";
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
    if (loaded.data.latestPlacement) {
      setResult(loaded.data.latestPlacement);
      setStep("result");
    } else {
      setStep("goal");
    }
  }, [markPlacementDone]);

  useEffect(() => {
    // Loads the learner's goal and latest result once on arrival.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadSummary();
  }, [loadSummary]);

  async function prepareTest() {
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
  }

  function handleGoalSaved(saved: Goal) {
    setGoal(saved);
    setStep("intro");
    void prepareTest();
  }

  function startReading() {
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
      setLimitReached(submitted.failure.kind === "unexpected" && submitted.failure.code === "PLACEMENT_LIMIT_REACHED");
      setSubmitError(
        submitted.failure.kind === "unexpected" && submitted.failure.code === "PLACEMENT_LIMIT_REACHED"
          ? "Hôm nay bạn đã làm bài kiểm tra này nhiều lần. Hãy quay lại vào ngày mai."
          : "Chưa nộp được bài. Câu trả lời của bạn vẫn còn đây — hãy thử nộp lại.",
      );
      return;
    }
    markPlacementDone();
    setResult(submitted.data);
    setSummary((previous) => {
      const currentGoal = previous?.goal ?? goal;
      return { goal: currentGoal, latestPlacement: submitted.data, gapToGoal: currentGoal ? gapToTarget(currentGoal.targetBand, submitted.data.overallBand) : null, placementRequired: false };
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

  const showSteps = step !== "reading" && step !== "listening";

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
          <h1 className={styles.title}>Bạn muốn đạt band mấy?</h1>
          <p className={styles.lead}>
            Cho IELTS Water biết mục tiêu của bạn, rồi làm một bài kiểm tra ngắn (khoảng 30 phút) để biết bạn đang đứng ở đâu. Kết quả là điểm xuất phát để theo dõi sự tiến bộ.
          </p>
          <GoalForm initial={goal} onSaved={handleGoalSaved} />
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
            <div className={styles.actions}>
              <button type="button" className={styles.secondary} onClick={() => setStep("goal")}>
                Sửa mục tiêu
              </button>
              {testError ? (
                <button type="button" className={styles.primary} onClick={() => void prepareTest()}>
                  Tải lại đề
                </button>
              ) : (
                <button type="button" className={styles.primary} onClick={startReading} disabled={!test}>
                  {test ? "Bắt đầu làm bài" : "Đang tải đề…"}
                </button>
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
          onRetake={() => {
            setStep("goal");
            setResult(null);
          }}
        />
      ) : null}
    </>
  );
}
