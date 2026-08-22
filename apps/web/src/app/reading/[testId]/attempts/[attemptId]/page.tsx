"use client";

import {
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ExamTopBar } from "../../../../../components/reading-exam/ExamTopBar";
import { getReadingLessonById } from "../../../../../data/reading/reading-lessons";
import { PassagePanel } from "../../../../../components/reading-exam/PassagePanel";
import { QuestionPanel } from "../../../../../components/reading-exam/QuestionPanel";
import {
  QuestionNavigator,
  type QuestionNavigatorPassageGroup,
} from "../../../../../components/reading-exam/QuestionNavigator";
import { ReviewSummaryBar } from "../../../../../components/reading-exam/ReviewSummaryBar";
import { AttemptHistoryPanel } from "../../../../../components/reading-exam/AttemptHistoryPanel";
import { ScoreRevealOverlay } from "../../../../../components/reading-exam/ScoreRevealOverlay";
import {
  getFullReadingScope,
  resolveReadingScopeFromConfig,
} from "../../../../../lib/reading-exam/readingScopeConfig";
import { getScopeParamFromScopeConfig } from "../../../../../lib/reading-exam/readingExamUrl";
import type { LearningAttempt } from "../../../../../types/learning.types";
import styles from "../../../../../styles/readingExam.module.css";
import {
  getReadingAccuracyPercent,
  isFullReadingBandEligible,
} from "../../../../../lib/reading-exam/scoring";
import { buildHistoricalAnswerResultsByQuestionId } from "../../../../../lib/reading/answerHistoricalResolution";
import {
  getAttemptReviewPath,
  resolveAttemptReviewReturnTarget,
} from "../../../../../lib/reading-exam/attemptReviewReturnTarget";
import { resolveReadingStudyScope } from "../../../../../lib/reading-study/readingStudyResolver";
import { StudyAssistDrawer } from "../../../../../components/reading-exam/StudyAssistDrawer";
import { ReviewVocabularySelection } from "../../../../../components/reading-exam/ReviewVocabularySelection";
import { PassageLayerControl } from "../../../../../components/reading-exam/PassageLayerControl";
import { useReviewManualLexiconSelections } from "../../../../../lib/reading-exam/useReviewManualLexiconSelections";
import { getQuestionLanguageHelpHintId } from "../../../../../lib/reading/questionLanguageHelp";
import type {
  QuestionLanguageHelpContext,
  QuestionLanguageHelpRenderUnit,
  QuestionManualLexiconRenderContext,
} from "../../../../../components/reading-exam/QuestionAnnotationText";
import { isQuestionManualLexiconSelection } from "../../../../../types/readingStudy.types";
import Link from "next/link";

type QuestionNavigatorItem = {
  id: number;
  targetId: string;
  highlightQuestionId?: number;
};

function getParamValue(param: string | string[] | undefined) {
  if (Array.isArray(param)) {
    return param[0] ?? "";
  }

  return param ?? "";
}

function formatSubmittedTime(submittedAt?: string) {
  if (!submittedAt) return "Not submitted";

  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(submittedAt));
}

function formatTimeSpent(seconds?: number) {
  if (seconds === undefined) return "Unknown time";

  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;

  if (minutes === 0) {
    return `${remainingSeconds}s`;
  }

  return `${minutes}m ${remainingSeconds}s`;
}

function getCorrectAnswers(
  questions: {
    id: number;
    correctAnswer: string;
  }[],
) {
  return Object.fromEntries(
    questions.map((question) => [question.id, question.correctAnswer]),
  ) as Record<number, string>;
}

function getAttemptAnswers(attempt: LearningAttempt) {
  return Object.fromEntries(
    attempt.responses
      .filter((response) => response.questionId !== undefined)
      .map((response) => [response.questionId, response.userAnswer]),
  ) as Record<number, string>;
}

function getQuestionPassageNumber(question: { passageNumber?: number }) {
  return typeof question.passageNumber === "number"
    ? question.passageNumber
    : 1;
}

function getParagraphPassageNumber(
  paragraph: {
    id: string;
    titleEn?: string;
    titleVi?: string;
    passageNumber?: number;
  },
  index: number,
) {
  if (typeof paragraph.passageNumber === "number") {
    return paragraph.passageNumber;
  }

  const rawText = [paragraph.id, paragraph.titleEn, paragraph.titleVi]
    .join(" ")
    .toLowerCase();

  const match =
    rawText.match(/passage\s*[-_ ]?\s*(\d+)/i) ??
    rawText.match(/(?:^|[^a-z0-9])p\s*[-_ ]?\s*(\d+)(?:$|[^a-z0-9])/i) ??
    rawText.match(/bài\s*đọc\s*(\d+)/i) ??
    rawText.match(/bai\s*doc\s*(\d+)/i);

  if (match?.[1]) {
    const parsed = Number(match[1]);

    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }

  return index + 1;
}

export default function AttemptReviewPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const testId = getParamValue(params.testId);
  const attemptId = getParamValue(params.attemptId);

  // Explicit, validated return context — never trusted as raw browser
  // history. resolveAttemptReviewReturnTarget only ever hands back a
  // same-lesson start/attempts path, falling back to this lesson's start
  // page for anything missing, malformed, or pointing outside that
  // allowlist (including any /exam route).
  const returnTarget = useMemo(
    () =>
      resolveAttemptReviewReturnTarget({
        testId,
        candidate: searchParams.get("returnTo"),
      }),
    [testId, searchParams],
  );

  const readingLessonBundle = useMemo(() => {
    if (!testId) return null;

    return getReadingLessonById(testId);
  }, [testId]);

  const lesson = readingLessonBundle?.lesson ?? null;

  const [attempt, setAttempt] = useState<LearningAttempt | null>(null);
  const [submittedAttempts, setSubmittedAttempts] = useState<LearningAttempt[]>(
    [],
  );
  const [hasLoaded, setHasLoaded] = useState(false);
  const [activeQuestionId, setActiveQuestionId] = useState<number | null>(null);
  const [activeEvidence, setActiveEvidence] = useState<{
  text: string;
  questionId: number;
  questionNumber: number;
} | null>(null);
  const [isAttemptHistoryVisible, setIsAttemptHistoryVisible] = useState(false);
  const [isReviewSummaryVisible, setIsReviewSummaryVisible] = useState(true);
  const [isNotesVisible, setIsNotesVisible] = useState(false);
  const [attemptIndex, setAttemptIndex] = useState<number | null>(null);
  const [attemptCount, setAttemptCount] = useState(0);
  const [reviewPassageWidth, setReviewPassageWidth] = useState(54);
  const [reviewTheme, setReviewTheme] = useState<"midnight" | "paper">(
    "paper",
  );
  const [readingFontScale, setReadingFontScale] = useState(1);
  const [showSavedHighlights, setShowSavedHighlights] = useState(true);
  const [isStudyAssistVisible, setIsStudyAssistVisible] = useState(false);
  // Transient presentation only — gates whether the score-reveal
  // celebration plays on THIS mount. Set from the one-shot `justSubmitted`
  // query param (see the effect below) and never read as, or derived
  // into, attempt data: score/band/correctness always come from the
  // persisted `attempt` object regardless of this flag.
  const [isScoreRevealOpen, setIsScoreRevealOpen] = useState(false);
  // RD-06 UX polish: "My Lexicon" is a single consolidated passage-layer
  // mode, default OFF — governs BOTH whether saved Manual Lexicon marks
  // render on the passage AND whether a new selection starts the capture
  // flow. One hook instance shared by PassagePanel (renders the saved
  // marks) and ReviewVocabularySelection (captures new selections) below.
  const [isMyLexiconOn, setIsMyLexiconOn] = useState(false);
  const manualLexicon = useReviewManualLexiconSelections(testId);


  const attemptScopeConfig = attempt?.scopeConfig ?? null;

const resolvedScope = useMemo(() => {
  if (!lesson) return null;

  if (attemptScopeConfig) {
    return resolveReadingScopeFromConfig({
      lesson,
      scopeConfig: attemptScopeConfig,
    });
  }

  return getFullReadingScope(lesson);
}, [lesson, attemptScopeConfig]);

const activeQuestions = resolvedScope?.visibleQuestions ?? [];
const activeQuestionGroups = resolvedScope?.visibleQuestionGroups ?? [];
const activeParagraphs = resolvedScope?.visibleParagraphs ?? [];
const activeNavigatorItems = resolvedScope?.visibleNavigatorItems ?? [];
const scopeLabel =
  resolvedScope?.scopeConfig.scopeLabel ?? lesson?.subtitle ?? "";
  
const passageNumbersInScope = resolvedScope?.scopeConfig.passageNumbers ?? [];
const passageNumbersSignature = passageNumbersInScope.join("|");
const hasMultiplePassagesInScope = passageNumbersInScope.length > 1;

const [requestedPassageNumber, setRequestedPassageNumber] = useState<
  number | null
>(null);

const activeReviewPassageNumber = useMemo(() => {
  const firstPassageNumber = passageNumbersInScope[0] ?? null;

  if (
    requestedPassageNumber &&
    passageNumbersInScope.includes(requestedPassageNumber)
  ) {
    return requestedPassageNumber;
  }

  return firstPassageNumber;
}, [passageNumbersSignature, requestedPassageNumber]);

const activeReviewParagraphs = useMemo(() => {
  if (!hasMultiplePassagesInScope || activeReviewPassageNumber === null) {
    return activeParagraphs;
  }

  const filteredParagraphs = activeParagraphs.filter((paragraph, index) => {
    return (
      getParagraphPassageNumber(paragraph, index) === activeReviewPassageNumber
    );
  });

  return filteredParagraphs.length > 0 ? filteredParagraphs : activeParagraphs;
}, [
  activeParagraphs,
  activeReviewPassageNumber,
  hasMultiplePassagesInScope,
]);

const navigatorPassageGroups = useMemo<QuestionNavigatorPassageGroup[]>(() => {
  if (!hasMultiplePassagesInScope) return [];

  return passageNumbersInScope
    .map((passageNumber) => {
      const questionIdsForPassage = new Set(
        activeQuestions
          .filter(
            (question) => getQuestionPassageNumber(question) === passageNumber,
          )
          .map((question) => question.id),
      );

      const items = activeNavigatorItems.filter((item) =>
        questionIdsForPassage.has(item.id),
      );

      return {
        passageNumber,
        label: `Passage ${passageNumber}`,
        items,
      };
    })
    .filter((group) => group.items.length > 0);
}, [
  activeNavigatorItems,
  activeQuestions,
  hasMultiplePassagesInScope,
  passageNumbersSignature,
]);


  const answers = useMemo(() => {
    if (!attempt) return {};

    return getAttemptAnswers(attempt);
  }, [attempt]);



const correctAnswers = useMemo(() => {
  return getCorrectAnswers(activeQuestions);
}, [activeQuestions]);

// Historical Attempt Review: per-question correctness/answer-key resolved
// from the persisted attempt (response.isCorrect / correctAnswerSnapshot),
// not recomputed against the live lesson data above — see
// lib/reading/answerHistoricalResolution.ts for why. Passed to
// ReviewSummaryBar / QuestionPanel / QuestionNavigator, which fall back to
// their existing live-comparison behavior whenever a question id has no
// entry here (e.g. attempt is still null while loading).
const historicalResults = useMemo(() => {
  if (!attempt) return {};

  return buildHistoricalAnswerResultsByQuestionId({
    responses: attempt.responses,
    liveCorrectAnswerById: correctAnswers,
  });
}, [attempt, correctAnswers]);

// Question Language Help (V1) — Historical Review is always FREE (see the
// mode-policy matrix): local render-only meanings, never touching
// assistUsage/revealedHintIds (there is no wallet here at all — this page
// never persisted one and must not start now). Scoped to this attempt's
// resolved question scope, same narrowing ReadingExamPage applies, so a
// partial-scope historical attempt never surfaces entries for questions
// outside what was actually practiced.
const activeQuestionLanguageHelpEntries = useMemo(() => {
  const entries = lesson?.questionLanguageHelp ?? [];

  if (entries.length === 0) return entries;

  // Read scope straight off resolvedScope (a stable useMemo result)
  // rather than the activeQuestions/activeQuestionGroups consts below,
  // which fall back to a fresh `?? []` array on every render when scope
  // is null and would otherwise make this memo recompute unnecessarily.
  const questionIds = new Set(
    (resolvedScope?.visibleQuestions ?? []).map((question) => question.id),
  );
  const groupIds = new Set(
    (resolvedScope?.visibleQuestionGroups ?? []).map((group) => group.id),
  );

  return entries.filter((entry) =>
    entry.target.scope === "GROUP_OPTION"
      ? groupIds.has(entry.target.groupId)
      : questionIds.has(entry.target.questionId),
  );
}, [lesson, resolvedScope]);

const questionLanguageHelpContext = useMemo(():
  | QuestionLanguageHelpContext
  | undefined => {
  if (activeQuestionLanguageHelpEntries.length === 0) return undefined;

  const unitsByHintId = new Map<string, QuestionLanguageHelpRenderUnit>();

  for (const entry of activeQuestionLanguageHelpEntries) {
    unitsByHintId.set(getQuestionLanguageHelpHintId(entry.target), {
      meaningVi: entry.meaningVi,
    });
  }

  return { unitsByHintId };
}, [activeQuestionLanguageHelpEntries]);

// Batch 4: saved question-side Manual Lexicon marks — gated on the exact
// same consolidated My Lexicon toggle (isMyLexiconOn) PassagePanel already
// uses above, not a second toggle and not showQuestionTypeGuidance's
// isHintPanelOpen. Mirrors PassagePanel's own
// manualLexiconSelections/onSelectManualLexiconSelection wiring — same
// "click a mark -> find the selection -> openSelectionPopover" flow,
// applied to the question side.
const questionManualLexiconContext = useMemo(():
  | QuestionManualLexiconRenderContext
  | undefined => {
  if (!isMyLexiconOn) return undefined;

  return {
    selections: manualLexicon.selections.filter(
      isQuestionManualLexiconSelection,
    ),
    onSelectManualLexiconSelection: ({ selectionId, rect }) => {
      const selection = manualLexicon.selections.find(
        (item) => item.id === selectionId,
      );

      if (selection) {
        manualLexicon.openSelectionPopover(selection, rect);
      }
    },
  };
}, [isMyLexiconOn, manualLexicon]);

  // Post-submit Assist (Task 08): free Gist / Sentence Help / Teacher
  // Lexicon access for historical Review, reusing the exact same
  // StudyAssistDrawer content pipeline the in-place post-submit
  // ReadingExamPage view already uses — not a separate, parallel
  // implementation. Built from the persisted attempt's own responses
  // (never live-recomputed) so mistake-linked vocab reflects what the
  // learner actually got wrong at submission time, consistent with this
  // page's historical-results-first approach elsewhere.
  const studyAssistAttempt = useMemo(() => {
    if (!attempt) return null;

    return {
      id: attempt.id,
      responses: attempt.responses.map((response) => ({
        questionId: response.questionId,
        isCorrect: response.isCorrect,
      })),
    };
  }, [attempt]);

  const resolvedStudyAssist = useMemo(() => {
    if (!lesson || !resolvedScope) return null;

    return resolveReadingStudyScope({
      lesson,
      scopeConfig: resolvedScope.scopeConfig,
      attempt: studyAssistAttempt,
    });
  }, [lesson, resolvedScope, studyAssistAttempt]);

  const activeStudyAssistPassageMapItems = useMemo(() => {
    if (!resolvedStudyAssist) return [];
    if (activeReviewPassageNumber === null) {
      return resolvedStudyAssist.visiblePassageMaps;
    }

    return resolvedStudyAssist.visiblePassageMaps.filter(
      (item) => item.passageNumber === activeReviewPassageNumber,
    );
  }, [resolvedStudyAssist, activeReviewPassageNumber]);

  const activeStudyAssistLexiconEntries = useMemo(() => {
    if (!resolvedStudyAssist) return [];
    if (activeReviewPassageNumber === null) {
      return resolvedStudyAssist.visibleLexiconEntries;
    }

    return resolvedStudyAssist.visibleLexiconEntries.filter((entry) =>
      entry.occurrences.some(
        (occurrence) => occurrence.passageNumber === activeReviewPassageNumber,
      ),
    );
  }, [resolvedStudyAssist, activeReviewPassageNumber]);

  const activeStudyAssistSentenceBreakdowns = useMemo(() => {
    if (!resolvedStudyAssist) return [];
    if (activeReviewPassageNumber === null) {
      return resolvedStudyAssist.visibleSentenceBreakdowns;
    }

    return resolvedStudyAssist.visibleSentenceBreakdowns.filter(
      (item) => item.passageNumber === activeReviewPassageNumber,
    );
  }, [resolvedStudyAssist, activeReviewPassageNumber]);

  // Pure navigation (no draft to save — the attempt is already submitted
  // and frozen). Always a push, never a replace, so browser Back naturally
  // returns to this Review screen rather than skipping over it.
  function getStudyHref(paragraphId?: string) {
    const scopeParam = getScopeParamFromScopeConfig(resolvedScope?.scopeConfig);
    const params = new URLSearchParams();

    if (scopeParam !== "full") {
      params.set("scope", scopeParam);
    }

    if (paragraphId) {
      params.set("paragraph", paragraphId);
    }

    const queryString = params.toString();

    return queryString
      ? `/reading/${testId}/study?${queryString}`
      : `/reading/${testId}/study`;
  }

  function handleStudyParagraph(paragraphId: string) {
    router.push(getStudyHref(paragraphId));
  }

  function handleStudyThisLesson() {
    router.push(getStudyHref());
  }

  const score = attempt?.score ?? 0;
  // const maxScore = attempt?.maxScore ?? lesson?.questions.length ?? 0;
  const maxScore = attempt?.maxScore ?? activeQuestions.length;
  const hasAnnotations = Boolean(attempt?.annotations.length);

  const canShowBandEstimate = isFullReadingBandEligible(maxScore);
  const accuracyPercent = getReadingAccuracyPercent(score, maxScore);

  const reviewThemeClass =
    reviewTheme === "midnight" ? styles.attemptReviewDark : "";

  const attemptStatusLabel =
    attemptIndex !== null && attemptCount > 0
      ? `Viewing Attempt ${attemptIndex} of ${attemptCount}`
      : "Viewing attempt";

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      if (!testId || !attemptId) {
        setAttempt(null);
        setSubmittedAttempts([]);
        setHasLoaded(true);
        return;
      }

      const attemptsStorageKey = `ielts-water-reading-attempts-${testId}`;
      const rawAttempts = window.localStorage.getItem(attemptsStorageKey);

      if (!rawAttempts) {
        setAttempt(null);
        setSubmittedAttempts([]);
        setHasLoaded(true);
        return;
      }

      try {
        const attempts = JSON.parse(rawAttempts) as LearningAttempt[];
        const matchedAttempt =
          attempts.find((item) => item.id === attemptId) ?? null;
        const matchedIndex = attempts.findIndex(
          (item) => item.id === attemptId,
        );

        setSubmittedAttempts(attempts);
        setAttempt(matchedAttempt);
        setAttemptIndex(
          matchedIndex >= 0 ? attempts.length - matchedIndex : null,
        );
        setAttemptCount(attempts.length);
      } catch {
        setAttempt(null);
        setSubmittedAttempts([]);
        setAttemptIndex(null);
        setAttemptCount(0);
      }

      setHasLoaded(true);
    }, 0);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [attemptId, testId]);

  // Just-submitted presentation (transient only): a fresh submission from
  // ReadingExamPage lands here with `?justSubmitted=1`. Consumed exactly
  // once — open the score-reveal celebration, then immediately strip the
  // flag via router.replace so a refresh (or reopening this same attempt
  // later from Attempt History, which never sets the flag) never replays
  // it. This never gates or substitutes for any attempt data: `attempt`
  // itself is already loaded from localStorage above regardless of
  // whether this flag is present.
  useEffect(() => {
    if (!hasLoaded || !attempt) return;
    if (searchParams.get("justSubmitted") !== "1") return;

    // Deferred one macrotask, same pattern as the attempt-load effect
    // above — avoids calling setState synchronously within the effect
    // body.
    const timeoutId = window.setTimeout(() => {
      setIsScoreRevealOpen(true);

      const nextParams = new URLSearchParams(searchParams.toString());
      nextParams.delete("justSubmitted");

      const nextQuery = nextParams.toString();
      const canonicalPath = getAttemptReviewPath(testId, attemptId);

      router.replace(nextQuery ? `${canonicalPath}?${nextQuery}` : canonicalPath);
    }, 0);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [hasLoaded, attempt, searchParams, testId, attemptId, router]);

  function scrollToElement(
    elementId: string,
    block: ScrollLogicalPosition = "start",
  ) {
    window.setTimeout(() => {
      const target = document.getElementById(elementId);

      if (!target) return;

      target.scrollIntoView({
        behavior: "smooth",
        block,
      });
    }, 0);
  }

function handleToggleEvidence(evidence: string, questionId?: number) {
  setActiveEvidence((current) => {
    if (current?.text === evidence) {
      return null;
    }

//     const matchedQuestion = lesson?.questions.find(
//   (question) => question.id === questionId,
// );

    const matchedQuestion = activeQuestions.find(
  (question) => question.id === questionId,
);

    return {
      text: evidence,
      questionId: matchedQuestion?.id ?? questionId ?? 0,
      questionNumber: matchedQuestion?.questionNumber ?? questionId ?? 0,
    };
  });
}

  function handleHideEvidence() {
    setActiveEvidence(null);
  }

 function handleJumpToQuestionFromSummary(questionId: number) {
  const targetQuestion = activeQuestions.find(
    (question) => question.id === questionId,
  );

  if (targetQuestion?.passageNumber) {
    setRequestedPassageNumber(targetQuestion.passageNumber);
  }

  setActiveQuestionId(questionId);
  scrollToElement(`question-${questionId}`, "center");
}

  function handleNavigatorJump(item: QuestionNavigatorItem) {
    const questionId = item.highlightQuestionId ?? item.id;
    const targetId =
      item.highlightQuestionId !== undefined
        ? `question-${item.highlightQuestionId}`
        : item.targetId;

    const targetQuestion = activeQuestions.find(
      (question) => question.id === questionId,
    );

    if (targetQuestion?.passageNumber) {
      setRequestedPassageNumber(targetQuestion.passageNumber);
    }

    setActiveQuestionId(questionId);
    scrollToElement(targetId, "center");
  }

  function handleSelectReviewPassage(passageNumber: number) {
    setRequestedPassageNumber(passageNumber);

    const firstQuestionInPassage = activeQuestions.find(
      (question) => getQuestionPassageNumber(question) === passageNumber,
    );

    if (firstQuestionInPassage) {
      setActiveQuestionId(firstQuestionInPassage.id);
    }
  }

  function handleShowAttemptHistory() {
    setIsAttemptHistoryVisible(true);
    scrollToElement("attempt-review-history");
  }

  function handleShowReviewSummary() {
    setIsReviewSummaryVisible(true);
    scrollToElement("attempt-review-summary");
  }

  function handleShowNotes() {
    setIsNotesVisible(true);
    scrollToElement("attempt-review-notes");
  }

  function handleToggleReviewTheme() {
    setReviewTheme((current) =>
      current === "midnight" ? "paper" : "midnight",
    );
  }

  function handleDecreaseFontScale() {
    setReadingFontScale((current) => Math.max(0.9, Number((current - 0.05).toFixed(2))));
  }

  function handleIncreaseFontScale() {
    setReadingFontScale((current) => Math.min(1.25, Number((current + 0.05).toFixed(2))));
  }

  function handleReviewDividerMouseDown(
    event: ReactMouseEvent<HTMLButtonElement>,
  ) {
    event.preventDefault();

    function handleMouseMove(moveEvent: MouseEvent) {
      const shell = document.getElementById("attempt-review-exam-shell");

      if (!shell) return;

      const rect = shell.getBoundingClientRect();
      const rawPercent = ((moveEvent.clientX - rect.left) / rect.width) * 100;
      const clampedPercent = Math.min(68, Math.max(38, rawPercent));

      setReviewPassageWidth(clampedPercent);
    }

    function handleMouseUp() {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    }

    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);
  }

  if (!hasLoaded) {
    return (
      <main className={`${styles.attemptReviewPage} ${reviewThemeClass}`}>
        <section className={styles.attemptReviewShell}>
          <p className={styles.attemptReviewLoading}>Loading attempt...</p>
        </section>
      </main>
    );
  }

  if (!lesson) {
  return (
    <main className={`${styles.attemptReviewPage} ${reviewThemeClass}`}>
      <section className={styles.attemptReviewShell}>
        <p className={styles.attemptReviewKicker}>Attempt Review</p>
        <h1 className={styles.attemptReviewTitle}>Reading lesson not found</h1>
        <p className={styles.attemptReviewSubtitle}>
          This Reading lesson does not exist or has not been registered in the
          reading lesson data source yet.
        </p>
      </section>
    </main>
  );
}

  if (!attempt) {
    return (
      <main className={`${styles.attemptReviewPage} ${reviewThemeClass}`}>
        <section className={styles.attemptReviewShell}>
          <p className={styles.attemptReviewKicker}>Attempt Review</p>
          <h1 className={styles.attemptReviewTitle}>Attempt not found</h1>
          <p className={styles.attemptReviewSubtitle}>
            This attempt may have been removed from localStorage, or it belongs
            to another browser/device.
          </p>
        </section>
      </main>
    );
  }

  const reviewSubtitle = (
    <div className={styles.reviewTopbarSubtitleStack}>
      <span>
        Previous Attempt
        {attemptIndex !== null && attemptCount > 0
          ? ` · Attempt ${attemptIndex} of ${attemptCount}`
          : ""}{" "}
        · {scopeLabel}
      </span>

      <span className={styles.reviewTopbarSubtitleMuted}>
        Submitted on {formatSubmittedTime(attempt.submittedAt)} · Time spent:{" "}
        {formatTimeSpent(attempt.timeSpentSeconds)}
      </span>
    </div>
  );

  return (
    <main className={`${styles.attemptReviewPage} ${reviewThemeClass}`}>
      <ExamTopBar
        title={lesson.title}
        subtitle={reviewSubtitle}
        timerText="Reviewing"
        submitted={true}
        attemptMode="EXAM"
        onGoHome={() => router.push("/")}
        onSubmit={() => {}}
        onReset={() => router.push(`/reading/${testId}/start`)}
        rightSlot={
          <div className={styles.attemptReviewScoreCard}>
            <span className={styles.attemptReviewScore}>
              {score}/{maxScore}
            </span>

            <span className={styles.attemptReviewBand}>
              {canShowBandEstimate
                ? `Band estimate: ${attempt.bandEstimate ?? "N/A"}/9`
                : `Practice accuracy: ${accuracyPercent}%`}
            </span>
          </div>
        }
      />

      <div className={styles.attemptReviewActionBar}>
        <div className={styles.attemptReviewActionLeft}>
          <Link
            href={returnTarget}
            className={styles.reviewToolToggleButton}
            title="Back to Reading"
          >
            ← Back to Reading
          </Link>

          <Link
            href={`/reading/${testId}/start`}
            className={styles.reviewToolToggleButton}
            title="Practice this lesson again"
          >
            Practice again
          </Link>
        </div>

        

        <div className={styles.attemptReviewActionButtons}>
          <button
            type="button"
            className={styles.reviewToolToggleButton}
            onClick={handleStudyThisLesson}
            title="Open this lesson in Study Mode"
          >
            <span aria-hidden>📘</span>
            <span className={styles.reviewToolButtonText}>
              Study this lesson
            </span>
          </button>

          <button
            type="button"
            className={styles.reviewToolToggleButton}
            onClick={() => setIsStudyAssistVisible(true)}
            title="Open Study Assist — free Gist, Sentence Help and Teacher Lexicon"
          >
            <span aria-hidden>🧠</span>
            <span className={styles.reviewToolButtonText}>Assist</span>
          </button>

          <PassageLayerControl
            icon="🌙"
            label="Dark"
            isOn={reviewTheme === "midnight"}
            onToggle={handleToggleReviewTheme}
            switchAriaLabel="Dark mode"
            switchTitle={
              reviewTheme === "midnight"
                ? "Dark mode is on — toggle off for Paper mode"
                : "Paper mode is on — toggle on for Dark mode"
            }
          />

          <button
            type="button"
            className={styles.reviewToolToggleButton}
            onClick={handleDecreaseFontScale}
            title="Decrease text size"
            aria-label="Decrease text size"
          >
            A−
          </button>

          <button
            type="button"
            className={styles.reviewToolToggleButton}
            onClick={handleIncreaseFontScale}
            title="Increase text size"
            aria-label="Increase text size"
          >
            A+
          </button>

          <button
            type="button"
            className={styles.reviewToolToggleButton}
            onClick={() =>
              setIsAttemptHistoryVisible((current) => !current)
            }
            title={
              isAttemptHistoryVisible
                ? "Hide attempt history"
                : "Show attempt history"
            }
            aria-label={
              isAttemptHistoryVisible
                ? "Hide attempt history"
                : "Show attempt history"
            }
          >
            <span aria-hidden>🕘</span>
            <span className={styles.reviewToolButtonText}>
              {isAttemptHistoryVisible ? "Hide history" : "History"}
            </span>
          </button>

          <button
            type="button"
            className={styles.reviewToolToggleButton}
            onClick={() => {
              if (isReviewSummaryVisible) {
                setIsReviewSummaryVisible(false);
                return;
              }

              handleShowReviewSummary();
            }}
            title={
              isReviewSummaryVisible
                ? "Hide review summary"
                : "Show review summary"
            }
            aria-label={
              isReviewSummaryVisible
                ? "Hide review summary"
                : "Show review summary"
            }
          >
            <span aria-hidden>📊</span>
            <span className={styles.reviewToolButtonText}>
              {isReviewSummaryVisible ? "Hide summary" : "Summary"}
            </span>
          </button>

          {/* Marks and My Lexicon are both learner-controlled passage
              layers (Highlight/Note visibility vs. Manual Lexicon
              visibility+capture) — placed adjacently as one consistent
              switch pair rather than differently-shaped buttons. */}
          <PassageLayerControl
            icon="🖍️"
            label="Marks"
            // Never show ON when there's nothing to show — an empty
            // attempt must not fake an active state just because the
            // internal preference defaults true.
            isOn={hasAnnotations && showSavedHighlights}
            onToggle={() => setShowSavedHighlights((current) => !current)}
            disabled={!hasAnnotations}
            switchAriaLabel={
              hasAnnotations
                ? showSavedHighlights
                  ? "Hide passage highlights and notes"
                  : "Show passage highlights and notes"
                : "This attempt has no highlights or notes yet"
            }
            switchTitle={
              hasAnnotations
                ? showSavedHighlights
                  ? "Hide passage highlights and notes"
                  : "Show passage highlights and notes"
                : "This attempt has no highlights or notes yet."
            }
          />

          <PassageLayerControl
            icon="🔖"
            label="My Lexicon"
            isOn={isMyLexiconOn}
            onToggle={() => setIsMyLexiconOn((value) => !value)}
            switchAriaLabel={
              isMyLexiconOn ? "Turn off My Lexicon" : "Turn on My Lexicon"
            }
            switchTitle={
              isMyLexiconOn
                ? "Hide saved vocabulary and turn off selection capture"
                : "Show saved vocabulary and enable selection capture"
            }
            infoText="When enabled, your saved vocabulary appears in the passage and selecting a new word or phrase lets you quickly copy and save it to My Lexicon. Turn it off for normal reading/selection."
          />

          

          {/* {hasAnnotations ? (
            <button
              type="button"
              className={styles.reviewToolToggleButton}
              onClick={() => {
                if (isNotesVisible) {
                  setIsNotesVisible(false);
                  return;
                }

                handleShowNotes();
              }}
              title={isNotesVisible ? "Hide notes panel" : "Show notes panel"}
              aria-label={
                isNotesVisible ? "Hide notes panel" : "Show notes panel"
              }
            >
              <span aria-hidden>📝</span>
              <span className={styles.reviewToolButtonText}>
                {isNotesVisible ? "Hide notes" : "Notes"}
              </span>
            </button>
          ) : (
            <button
              type="button"
              className={styles.reviewToolToggleButtonDisabled}
              disabled
              title="No saved notes"
            >
              📝 No notes
            </button>
          )} */}

          {/* {activeEvidence && (
            <button
              type="button"
              className={styles.hideEvidenceButton}
              onClick={handleHideEvidence}
              title="Hide active evidence"
              aria-label="Hide active evidence"
            >
              <span aria-hidden>👁️</span> Hide evidence
            </button>
          )} */}
        </div>
      </div>

      <section
  id="attempt-review-exam-shell"
  className={`${styles.attemptReviewExamShell} ${styles.readingFontScaleHost} ${styles.readingExamFontScaled}`}
  style={
    {
      gridTemplateColumns: `${reviewPassageWidth}% 10px minmax(0, 1fr)`,
      "--reading-font-scale": String(readingFontScale),
      "--reading-body-font-size": `${18 * readingFontScale}px`,
      "--reading-question-font-size": `${18 * readingFontScale}px`,
      "--reading-question-title-font-size": `${34 * readingFontScale}px`,
      "--reading-section-title-font-size": `${24 * readingFontScale}px`,
      "--reading-input-font-size": `${17 * readingFontScale}px`,
      "--reading-option-font-size": `${16 * readingFontScale}px`,
    } as CSSProperties
  }
>
        <div className={styles.attemptReviewPassageColumn}>
          <PassagePanel
            paragraphs={activeReviewParagraphs}
            activeEvidence={activeEvidence}
            readOnly
            savedAnnotations={attempt.annotations}
            showSavedAnnotations={showSavedHighlights}
            // RD-06 UX polish: gated on the consolidated My Lexicon
            // toggle — this route is always post-submit already, but the
            // toggle now also governs whether previously saved marks
            // render, not just new-selection capture.
            manualLexiconSelections={
              isMyLexiconOn ? manualLexicon.selections : []
            }
            onSelectManualLexiconSelection={
              isMyLexiconOn
                ? ({ selectionId, rect }) => {
                    const selection = manualLexicon.selections.find(
                      (item) => item.id === selectionId,
                    );

                    if (selection) {
                      manualLexicon.openSelectionPopover(selection, rect);
                    }
                  }
                : undefined
            }
          />
        </div>

        <button
          type="button"
          className={styles.attemptReviewResizeDivider}
          onMouseDown={handleReviewDividerMouseDown}
          aria-label="Resize passage and question panels"
        >
          <span />
        </button>

        <div className={styles.attemptReviewQuestionColumn}>
          {isAttemptHistoryVisible && (
            <div id="attempt-review-history">
              <AttemptHistoryPanel
                attempts={submittedAttempts}
                latestAttemptId={submittedAttempts[0]?.id}
                currentAttemptId={attempt.id}
                onClose={() => setIsAttemptHistoryVisible(false)}
              />
            </div>
          )}

          {isReviewSummaryVisible && (
            <div id="attempt-review-summary">
              <ReviewSummaryBar
                questions={activeQuestions}
                answers={answers}
                onJumpToQuestion={handleJumpToQuestionFromSummary}
                onClose={() => setIsReviewSummaryVisible(false)}
                historicalResults={historicalResults}
              />
            </div>
          )}

          {hasAnnotations && isNotesVisible && (
            <section
              id="attempt-review-notes"
              className={styles.attemptNotesPanel}
            >
              <div className={styles.attemptNotesHeader}>
                <div>
                  <Link href="/" className={styles.attemptReviewBrand}>
                    <span className={styles.attemptReviewBrandMark}>▰</span>
                    <span>IELTS Water</span>
                  </Link>
                  <p className={styles.attemptReviewKicker}>
                    Notes & Highlights
                  </p>
                  <h2 className={styles.attemptNotesTitle}>
                    Saved from this attempt
                  </h2>
                </div>

                <button
                  type="button"
                  className={styles.reviewToolCloseButton}
                  onClick={() => setIsNotesVisible(false)}
                  aria-label="Hide notes and highlights"
                >
                  ×
                </button>
              </div>

              <div className={styles.attemptNotesList}>
                {attempt.annotations.map((annotation) => (
                  <article
                    key={annotation.id}
                    className={styles.attemptNoteItem}
                  >
                    <div className={styles.attemptNoteTopLine}>
                      <span className={styles.attemptNoteType}>
                        {annotation.type === "NOTE" ? "Note" : "Highlight"}
                      </span>

                      {annotation.color && (
                        <span className={styles.attemptNoteColor}>
                          {annotation.color}
                        </span>
                      )}
                    </div>

                    {annotation.selectedText && (
                      <p className={styles.attemptNoteSelectedText}>
                        “{annotation.selectedText}”
                      </p>
                    )}

                    {annotation.noteText && (
                      <p className={styles.attemptNoteBody}>
                        {annotation.noteText}
                      </p>
                    )}
                  </article>
                ))}
              </div>
            </section>
          )}

          <QuestionPanel
            questions={activeQuestions}
            questionGroups={activeQuestionGroups}
            answers={answers}
            submitted={true}
            activeQuestionId={activeQuestionId}
            activeEvidence={activeEvidence}
            onAnswerChange={() => {}}
            onToggleEvidence={handleToggleEvidence}
            onJumpToQuestionFromSummary={handleJumpToQuestionFromSummary}
            // Historical Review: question annotations render read-only
            // (no onSelectAnnotation, matching PassagePanel's own
            // read-only usage a few lines above) and Question-Type
            // Guidance is always free here — see the Task 09 mode-policy
            // matrix.
            annotations={attempt.annotations}
            showQuestionTypeGuidance
            languageHelp={questionLanguageHelpContext}
            manualLexicon={questionManualLexiconContext}
            historicalResults={historicalResults}
          />
        </div>
      </section>

      <QuestionNavigator
  items={activeNavigatorItems}
  passageGroups={navigatorPassageGroups}
  activePassageNumber={activeReviewPassageNumber}
  onSelectPassage={handleSelectReviewPassage}
  answers={answers}
  submitted
  activeQuestionId={activeQuestionId}
  correctAnswers={correctAnswers}
  onJumpToQuestion={handleNavigatorJump}
  historicalResults={historicalResults}
/>

      <StudyAssistDrawer
        lessonId={testId}
        sourceAttemptId={attempt.id}
        vocabPackSource="attempt_history"
        isOpen={isStudyAssistVisible}
        onClose={() => setIsStudyAssistVisible(false)}
        submitted
        attemptMode="EXAM"
        scopeLabel={scopeLabel}
        activePassageNumber={activeReviewPassageNumber}
        passageMapItems={activeStudyAssistPassageMapItems}
        lexiconEntries={activeStudyAssistLexiconEntries}
        sentenceBreakdowns={activeStudyAssistSentenceBreakdowns}
        mistakeLinkedLexiconEntries={
          resolvedStudyAssist?.mistakeLinkedLexiconEntries ?? []
        }
        answerCriticalLexiconEntries={
          resolvedStudyAssist?.answerCriticalLexiconEntries ?? []
        }
        onStudyParagraph={handleStudyParagraph}
      />

      <ReviewVocabularySelection
        lessonId={testId}
        rootId="attempt-review-exam-shell"
        paragraphs={activeReviewParagraphs}
        isCaptureModeOn={isMyLexiconOn}
        manualLexicon={manualLexicon}
      />

      <ScoreRevealOverlay
        isOpen={isScoreRevealOpen}
        correct={score}
        total={maxScore}
        onClose={() => setIsScoreRevealOpen(false)}
      />
    </main>
  );
}
