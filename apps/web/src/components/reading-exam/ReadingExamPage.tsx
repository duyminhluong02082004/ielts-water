"use client";

import {
  formatTimer,
  getElapsedSecondsFromStart,
  getRemainingSeconds,
  isTimerExpired,
} from "../../lib/reading-exam/timerUtils";
import {
  classifyReadingDraftResume,
  type ReadingDraftResumeResolution,
} from "../../lib/reading-exam/draftResumeResolution";

import {
  clearReadingAttemptDraft,
  clearReadingAttemptDraftFromDraft,
  // Aliased: this file already has an unrelated local hasDraftProgress()
  // (zero-arg, checks the live in-memory attempt state, not a saved
  // draft) — keep the two namespaces distinct rather than shadowing it.
  hasDraftProgress as hasDraftProgressFromDraft,
  loadReadingAttemptDraft,
  saveReadingAttemptDraft,
  type PracticeAssistUsage,
  type ReadingAttemptDraft,
  type ReadingAttemptMode,
} from "../../storage/reading-exam/attemptDraftStorage";
import {
  canAffordHint,
  computeAssistBudget,
  createInitialAssistUsage,
  getParagraphGistHintId,
  getPointsRemaining,
  getQuestionLanguageHelpBundleCeiling,
  getQuestionLanguageHelpBundleCost,
  getQuestionLanguageHelpUnitCost,
  getSentenceHelpHintId,
  getTeacherLexiconHintId,
  getTeacherLexiconStaticCandidates,
  hasRevealedHint,
  PARAGRAPH_GIST_COST,
  SENTENCE_HELP_COST,
  spendPoints,
  spendPointsForPool,
  TEACHER_LEXICON_HINT_COST,
  type TeacherLexiconHint,
} from "../../lib/reading-exam/practiceAssistEconomy";
import { getSentenceHelpReadiness } from "../../lib/reading/sentenceHelpReadiness";
import {
  buildQuestionLanguageHelpPools,
  getQuestionLanguageHelpHintId,
  getQuestionLanguageHelpPoolId,
} from "../../lib/reading/questionLanguageHelp";
import { getScopeParamFromScopeConfig } from "../../lib/reading-exam/readingExamUrl";
import { getAttemptReviewPath } from "../../lib/reading-exam/attemptReviewReturnTarget";
import {
  addAnnotationWithOverlapResolution,
  convertAnnotationToNote,
  deleteAnnotation,
  removeNoteFromAnnotation,
  updateAnnotationColor,
} from "../../lib/reading-exam/annotationUtils";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type {
  ReadingLessonData,
  ReadingLessonNavigatorItems,
} from "../../data/reading/reading-lessons";
import styles from "../../styles/readingExam.module.css";
import { ExamTopBar } from "./ExamTopBar";
import {
  PassagePanel,
  type ParagraphGistHint,
  type SentenceHelpHint,
} from "./PassagePanel";
import {
  QuestionNavigator,
  type QuestionNavigatorPassageGroup,
} from "./QuestionNavigator";
import { QuestionPanel } from "./QuestionPanel";
import { SelectionToolbar } from "./SelectionToolbar";
import { ReviewVocabularySelection } from "./ReviewVocabularySelection";
import { PassageLayerControl } from "./PassageLayerControl";
import { useReviewManualLexiconSelections } from "../../lib/reading-exam/useReviewManualLexiconSelections";
import type {
  QuestionLanguageHelpBundleRenderState,
  QuestionLanguageHelpContext,
  QuestionLanguageHelpRenderUnit,
} from "./QuestionAnnotationText";
import type {
  QuestionNavigatorItem,
  ReadingQuestionType,
  ReadingScopeConfig,
} from "../../types/reading.types";
import { ScoreRevealOverlay } from "./ScoreRevealOverlay";
import { useRouter, useSearchParams } from "next/navigation";
import { getReadingRouteConfig } from "../../lib/reading-exam/readingRouteConfig";
import {
  resolveReadingScopeFromConfig,
  resolveReadingScopeFromSearchParams,
} from "../../lib/reading-exam/readingScopeConfig";
import {
  ANSWER_RECALL_QUESTION_TYPES,
  normalizeForOverlapCheck,
  validateReadingLesson,
} from "../../data/reading/validateReadingLesson";

import type {
  AttemptAnnotation,
  LearningAttempt,
} from "../../types/learning.types";

import { AttemptHistoryPanel } from "./AttemptHistoryPanel";
import { ReviewSummaryBar } from "./ReviewSummaryBar";
import { NoteDrawer } from "./NoteDrawer";
import { StudyAssistDrawer } from "./StudyAssistDrawer";
import { PracticeAssistRail } from "./PracticeAssistRail";
import {
  getReadingStudyData,
  resolveReadingStudyScope,
} from "../../lib/reading-study/readingStudyResolver";

import {
  buildReadingAttemptResponses,
  calculateReadingScore,
  getReadingBandEstimate,
  getReadingReviewSummary,
} from "../../lib/reading-exam/scoring";
import { resolveSentenceBreakdownTarget } from "../../lib/reading/sentenceBreakdownIntegrity";
import { areReadingAnswersEquivalent } from "../../lib/reading/answerScoring";
// type QuestionNavigatorItem = {
//   id: number;
//   targetId: string;
//   highlightQuestionId?: number;
// };



type ReadingTimerMode = "STRICT_EXAM" | "CUSTOM_PRACTICE" | "UNTIMED";

type ReadingTimerConfig = {
  mode: ReadingTimerMode;
  durationSeconds: number;
  autoSubmitOnExpire: boolean;
};


type ReadingDraftSnapshot = ReadingAttemptDraft;

const READING_TIMER_OPTIONS = [
  { label: "10 min", seconds: 10 * 60 },
  { label: "15 min", seconds: 15 * 60 },
  { label: "20 min", seconds: 20 * 60 },
  { label: "30 min", seconds: 30 * 60 },
  { label: "45 min", seconds: 45 * 60 },
  { label: "60 min · IELTS", seconds: 60 * 60 },
  { label: "75 min", seconds: 75 * 60 },
  { label: "90 min", seconds: 90 * 60 },
] as const;

const DEFAULT_READING_TIMER_CONFIG: ReadingTimerConfig = {
  mode: "STRICT_EXAM",
  durationSeconds: 60 * 60,
  autoSubmitOnExpire: true,
};

const DEFAULT_READING_ATTEMPT_MODE: ReadingAttemptMode = "EXAM";


type ReadingExamPageProps = {
  lesson: ReadingLessonData;
  navigatorItems: ReadingLessonNavigatorItems;
};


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

function isStudyAssistAnswerCorrect({
  userAnswer,
  correctAnswer,
}: {
  userAnswer?: string;
  correctAnswer: string;
}) {
  return areReadingAnswersEquivalent(userAnswer, correctAnswer);
}

// Practice Assist Credits (Sentence Help): true when at least one in-scope
// answer-recall question (SENTENCE_COMPLETION, SHORT_ANSWER, etc. — see
// ANSWER_RECALL_QUESTION_TYPES) is mapped to this sentence via its
// evidenceText being a substring of the sentence's original text.
// evidenceText is used only for this mapping — never as answer-candidate
// text (that's correctAnswer's job, checked separately by the validator).
function isSentenceRiskyInScope(
  breakdownOriginal: string,
  activeQuestions: {
    questionType: ReadingQuestionType;
    evidence: string;
    evidenceText?: string;
  }[],
) {
  const normalizedOriginal = normalizeForOverlapCheck(breakdownOriginal);

  return activeQuestions.some((question) => {
    if (!ANSWER_RECALL_QUESTION_TYPES.has(question.questionType)) {
      return false;
    }

    const evidenceForMapping = (question.evidenceText ?? question.evidence).trim();

    if (!evidenceForMapping) return false;

    return normalizedOriginal.includes(
      normalizeForOverlapCheck(evidenceForMapping),
    );
  });
}

export function ReadingExamPage({
  lesson,
}: ReadingExamPageProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const routeConfig = useMemo(
    () =>
      getReadingRouteConfig({
        lesson,
        searchParams,
      }),
    [lesson, searchParams],
  );

  const routeResolvedScope = useMemo(
  () =>
    resolveReadingScopeFromSearchParams({
      lesson,
      searchParams,
    }),
  [lesson, searchParams],
);


const routeScopeParam = searchParams.get("scope") ?? "full";
const routeModeParam = searchParams.get("mode") ?? "";
const routeMinutesParam = searchParams.get("minutes") ?? "";

const routeSignature = `${lesson.testId}:${routeModeParam}:${routeScopeParam}:${routeMinutesParam}`;

const [activeScopeConfig, setActiveScopeConfig] =
  useState<ReadingScopeConfig>(() => routeResolvedScope.scopeConfig);

const hasRestoredDraftScopeRef = useRef(false);

// useEffect(() => {
//   if (hasRestoredDraftScopeRef.current) return;

//   setActiveScopeConfig(routeResolvedScope.scopeConfig);
// }, [routeResolvedScope.scopeConfig]);

const resolvedScope = useMemo(
  () =>
    resolveReadingScopeFromConfig({
      lesson,
      scopeConfig: activeScopeConfig,
    }),
  [lesson, activeScopeConfig],
);

const scopeConfig = resolvedScope.scopeConfig;
const activeQuestions = resolvedScope.visibleQuestions;
const activeQuestionGroups = resolvedScope.visibleQuestionGroups;
const activeParagraphs = resolvedScope.visibleParagraphs;
const activeNavigatorItems = resolvedScope.visibleNavigatorItems;


const passageNumbersInScope = scopeConfig.passageNumbers;
const passageNumbersSignature = passageNumbersInScope.join("|");
const hasMultiplePassagesInScope = passageNumbersInScope.length > 1;

const [requestedPassageNumber, setRequestedPassageNumber] = useState<
  number | null
>(null);

const activePassageNumber = useMemo(() => {
  const firstPassageNumber = passageNumbersInScope[0] ?? null;

  if (
    requestedPassageNumber &&
    passageNumbersInScope.includes(requestedPassageNumber)
  ) {
    return requestedPassageNumber;
  }

  return firstPassageNumber;
}, [passageNumbersSignature, requestedPassageNumber]);


const activePassageQuestions = useMemo(() => {
  if (!hasMultiplePassagesInScope || activePassageNumber === null) {
    return activeQuestions;
  }

  return activeQuestions.filter(
    (question) => getQuestionPassageNumber(question) === activePassageNumber,
  );
}, [activeQuestions, activePassageNumber, hasMultiplePassagesInScope]);

const activePassageQuestionIds = useMemo(
  () => new Set(activePassageQuestions.map((question) => question.id)),
  [activePassageQuestions],
);

const activePassageQuestionGroups = useMemo(() => {
  if (!hasMultiplePassagesInScope || activePassageNumber === null) {
    return activeQuestionGroups;
  }

  return activeQuestionGroups.filter((group) =>
    group.questionIds.some((questionId) =>
      activePassageQuestionIds.has(questionId),
    ),
  );
}, [
  activeQuestionGroups,
  activePassageQuestionIds,
  activePassageNumber,
  hasMultiplePassagesInScope,
]);

const activePassageParagraphs = useMemo(() => {
  if (!hasMultiplePassagesInScope || activePassageNumber === null) {
    return activeParagraphs;
  }

  const filteredParagraphs = activeParagraphs.filter((paragraph, index) => {
    return getParagraphPassageNumber(paragraph, index) === activePassageNumber;
  });

  return filteredParagraphs.length > 0 ? filteredParagraphs : activeParagraphs;
}, [activeParagraphs, activePassageNumber, hasMultiplePassagesInScope]);

const activePassageNavigatorItems = useMemo(() => {
  if (!hasMultiplePassagesInScope || activePassageNumber === null) {
    return activeNavigatorItems;
  }

  return activeNavigatorItems.filter((item) =>
    activePassageQuestionIds.has(item.id),
  );
}, [
  activeNavigatorItems,
  activePassageQuestionIds,
  activePassageNumber,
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


  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [annotations, setAnnotations] = useState<AttemptAnnotation[]>([]);

const [annotationToolbarPosition, setAnnotationToolbarPosition] = useState<{
  top: number;
  left: number;
} | null>(null);

const [editingAnnotationId, setEditingAnnotationId] = useState<string | null>(
  null,
);

const [selectedAnnotationId, setSelectedAnnotationId] = useState<string | null>(
  null,
);

const [editingNoteValue, setEditingNoteValue] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [activeQuestionId, setActiveQuestionId] = useState<number | null>(null);
  const [timerTick, setTimerTick] = useState(() => Date.now());
const [timerConfig, setTimerConfig] = useState<ReadingTimerConfig>(
  () => routeConfig.timerConfig,
);

const [attemptMode, setAttemptMode] = useState<ReadingAttemptMode>(
  () => routeConfig.attemptMode,
);

// Practice Assist Credits budget for this attempt. Computed once from the
// initial route scope; a restored draft (handleContinueDraft) or a fresh
// restart (handleStartFreshFromDraft) can replace it, and the route-change
// reset effect below clears it so a new scope/mode gets a fresh budget.
const [assistUsage, setAssistUsage] = useState<PracticeAssistUsage | null>(
  () =>
    routeConfig.attemptMode === "PRACTICE"
      ? createInitialAssistUsage(
          computeAssistBudget({
            scopeConfig: routeResolvedScope.scopeConfig,
            questionCount: routeResolvedScope.visibleQuestions.length,
          }),
        )
      : null,
);

// Which unlocked Paragraph Gists are currently shown expanded. Local-only,
// never persisted — an unlocked gist is always free to expand/collapse, so
// there's nothing to save; a reload/resume intentionally starts collapsed.
const [expandedGistIds, setExpandedGistIds] = useState<Set<string>>(
  () => new Set(),
);

// Same local-only pattern as expandedGistIds, kept as a separate state
// (not shared/renamed) so this Phase's work stays purely additive on top
// of the already-merged Paragraph Gist behavior.
const [expandedSentenceHelpIds, setExpandedSentenceHelpIds] = useState<
  Set<string>
>(() => new Set());

// Same local-only pattern again, for Teacher Lexicon. The setter isn't
// wired to any interaction yet (Batch 4 adds the marker click handler
// that toggles it) — kept as real state now, not a hardcoded false, so
// the hint model below doesn't need retrofitting once that handler exists.
const [expandedTeacherLexiconIds, setExpandedTeacherLexiconIds] = useState<
  Set<string>
>(() => new Set());

// Practice Assist Credits (Assist Mode redesign): pure visibility toggle,
// never charged and never touches assistUsage. Off by default so Practice
// always opens on a completely clean passage. Local-only, reset (like
// expandedGistIds) whenever the attempt route/draft changes.
const [isAssistModeActive, setIsAssistModeActive] = useState(false);

// Namespaced hint id (paragraph-gist:... / sentence-help:...) of the one
// hint currently showing an unlock confirm prompt, or null. Shared across
// both hint types — their ids can't collide — so at most one prompt is
// ever open at a time.
const [pendingHintId, setPendingHintId] = useState<string | null>(null);

const shouldUseTimer = timerConfig.mode !== "UNTIMED";
const timerDurationSeconds = timerConfig.durationSeconds;

const getCurrentRemainingSeconds = useCallback(() => {
  if (!shouldUseTimer) return 0;

  return getRemainingSeconds({
    startedAt: attemptStartedAtRef.current,
    durationSeconds: timerDurationSeconds,
    now: new Date(),
  });
}, [shouldUseTimer, timerDurationSeconds]);
  const [passageWidth, setPassageWidth] = useState(52);
  const [activeEvidence, setActiveEvidence] = useState<{
  text: string;
  questionId: number;
  questionNumber: number;
} | null>(null);

  const layoutRef = useRef<HTMLElement | null>(null);
  const [isScoreRevealOpen, setIsScoreRevealOpen] = useState(false);
  const draftLessonId = lesson.testId;


  const currentDraftKeyParams = useMemo(
  () => ({
    lessonId: draftLessonId,
    attemptMode,
    scopeId: scopeConfig.scopeId,
  }),
  [draftLessonId, attemptMode, scopeConfig.scopeId],
);

const hasLoadedDraftRef = useRef(false);
const attemptStartedAtRef = useRef(new Date().toISOString());
const [pendingDraft, setPendingDraft] = useState<ReadingDraftSnapshot | null>(
  null,
);

// Classified once, at the moment a draft is discovered — not recomputed
// on every timer tick — so the resume prompt's wording (Continue vs.
// "your timed attempt expired" vs. "unsupported saved attempt") can't
// flip out from under the learner while they're reading it. Deliberately
// a function of the draft + "now" only, never of the current route/URL,
// so an ambiguous legacy draft can never be resolved by guessing from
// wherever the learner happened to navigate in from.
const pendingDraftResolution = useMemo<ReadingDraftResumeResolution | null>(
  () => (pendingDraft ? classifyReadingDraftResume(pendingDraft, Date.now()) : null),
  [pendingDraft],
);

// Synchronous, ref-based submission guard. `submitted` (React state) is
// not enough on its own: two calls to handleSubmit landing in the same
// event-loop turn (e.g. a manual click racing the auto-submit effect)
// would both read the same stale `submitted === false` closure before
// either state update commits. This ref is checked-and-set as the very
// first synchronous step, so the second call always sees it already
// locked, regardless of render timing.
const submissionLockRef = useRef(false);

// handleSubmit is a plain function declaration, not useCallback'd — it
// closes over most of this component's state (answers, annotations,
// scopeConfig, timerConfig, ...) on purpose, the same way saveCurrentDraftNow
// does, so wrapping it would just move that same huge dependency list here.
// Kept as a ref instead: synced to the latest handleSubmit after every
// render (below), so the effect that reads it never needs handleSubmit in
// its own dependency array — it only depends on isFinalizingExpiredDraft,
// which is the only thing that should ever re-trigger it.
const handleSubmitRef = useRef(handleSubmit);

useEffect(() => {
  handleSubmitRef.current = handleSubmit;
});

// Set by handleFinalizeExpiredDraft once the draft's answers/annotations/
// timer have been restored into state; the effect below fires the actual
// submission on the next render, once those setters have committed (see
// the comment on handleFinalizeExpiredDraft for why this can't just call
// handleSubmit inline). Reading handleSubmitRef.current here (rather than
// closing over handleSubmit directly) still gets that same fresh,
// post-restoration closure — the ref-sync effect above runs on every
// render, including the one right after restoreDraftAnswerState's setters
// commit, and this effect's own setTimeout callback only executes a full
// macrotask later, after that sync has already happened.
const [isFinalizingExpiredDraft, setIsFinalizingExpiredDraft] =
  useState(false);

useEffect(() => {
  if (!isFinalizingExpiredDraft) return;

  // Deferred the same way the ordinary auto-submit effect below defers
  // its own handleSubmit call — avoids calling setState synchronously
  // within the effect body.
  const timeoutId = window.setTimeout(() => {
    setIsFinalizingExpiredDraft(false);
    handleSubmitRef.current({ skipConfirm: true });
  }, 0);

  return () => {
    window.clearTimeout(timeoutId);
  };
}, [isFinalizingExpiredDraft]);

const lastRouteSignatureRef = useRef(routeSignature);

useEffect(() => {
  if (lastRouteSignatureRef.current === routeSignature) return;

  lastRouteSignatureRef.current = routeSignature;

  const firstQuestionId =
    routeResolvedScope.visibleNavigatorItems[0]?.id ??
    routeResolvedScope.visibleQuestions[0]?.id ??
    null;

  hasRestoredDraftScopeRef.current = false;
  hasLoadedDraftRef.current = false;

  setPendingDraft(null);
  setActiveScopeConfig(routeResolvedScope.scopeConfig);
  setAttemptMode(routeConfig.attemptMode);
  setTimerConfig(routeConfig.timerConfig);

  setAnswers({});
  setAnnotations([]);
  setSubmitted(false);
  submissionLockRef.current = false;
  setIsScoreRevealOpen(false);
  setIsAttemptHistoryVisible(false);
  setIsReviewSummaryVisible(false);
  setIsStudyAssistVisible(false);

  setAssistUsage(
    routeConfig.attemptMode === "PRACTICE"
      ? createInitialAssistUsage(
          computeAssistBudget({
            scopeConfig: routeResolvedScope.scopeConfig,
            questionCount: routeResolvedScope.visibleQuestions.length,
          }),
        )
      : null,
  );
  setExpandedGistIds(new Set());
  setExpandedSentenceHelpIds(new Set());
  setExpandedTeacherLexiconIds(new Set());
  setIsAssistModeActive(false);
  setPendingHintId(null);

  setActiveQuestionId(firstQuestionId);
  clearTeacherEvidence();
  setActiveEvidence(null);
  setSelectedAnnotationId(null);
  setAnnotationToolbarPosition(null);
  setEditingAnnotationId(null);
  setEditingNoteValue("");
  setShowSavedAnnotations(true);

  attemptStartedAtRef.current = new Date().toISOString();
  setTimerTick(Date.now());
}, [routeSignature, routeResolvedScope, routeConfig]);

const pendingDraftSavedAtText = useMemo(() => {
  if (!pendingDraft?.savedAt) return "";

  const savedDate = new Date(pendingDraft.savedAt);

  if (Number.isNaN(savedDate.getTime())) return "";

  return savedDate.toLocaleString("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
  });
}, [pendingDraft?.savedAt]);


useEffect(() => {
  if (submitted) return;

  const handleBeforeUnload = (event: BeforeUnloadEvent) => {
    if (pendingDraft) return;

    const hasAnswers = Object.values(answers).some(
      (answer) => typeof answer === "string" && answer.trim(),
    );

    const hasAnnotations = annotations.length > 0;
    const hasStartedTimedAttempt = shouldUseTimer;

    if (!hasAnswers && !hasAnnotations && !hasStartedTimedAttempt) return;

    saveReadingAttemptDraft({
      lessonId: draftLessonId,
      answers,
      scopeConfig,
      annotations,
      attemptMode,
      startedAt: attemptStartedAtRef.current,
      timerConfig,
      remainingSecondsAtSave:
      timerConfig.mode === "CUSTOM_PRACTICE"
        ? getCurrentRemainingSeconds()
        : undefined,
      lastActiveQuestionId: activeQuestionId,
      assistUsage: assistUsage ?? undefined,
      savedAt: new Date().toISOString(),
    });

    event.preventDefault();
    event.returnValue = "";
  };

  window.addEventListener("beforeunload", handleBeforeUnload);

  return () => {
    window.removeEventListener("beforeunload", handleBeforeUnload);
  };
}, [
  activeQuestionId,
  answers,
  scopeConfig,
  annotations,
  assistUsage,
  getCurrentRemainingSeconds,
  attemptMode,
  draftLessonId,
  pendingDraft,
  shouldUseTimer,
  submitted,
  timerConfig,
]);


useEffect(() => {
  if (submitted) return;

  const intervalId = window.setInterval(() => {
    setTimerTick(Date.now());
  }, 1000);

  return () => {
    window.clearInterval(intervalId);
  };
}, [submitted]);
const attemptsStorageKey = `ielts-water-reading-attempts-${lesson.testId}`;
const [submittedAttempts, setSubmittedAttempts] = useState<LearningAttempt[]>([]);

const [isAttemptHistoryVisible, setIsAttemptHistoryVisible] = useState(true);
const [isReviewSummaryVisible, setIsReviewSummaryVisible] = useState(true);
const [isStudyAssistVisible, setIsStudyAssistVisible] = useState(false);
const [reviewTheme, setReviewTheme] = useState<"paper" | "midnight">("paper");
const [readingFontScale, setReadingFontScale] = useState(1);
const [showSavedAnnotations, setShowSavedAnnotations] = useState(true);

const hasSavedAnnotations = annotations.length > 0;

// RD-06 UX polish: "My Lexicon" is now a single consolidated passage-layer
// mode, default OFF — it governs BOTH whether previously saved Manual
// Lexicon marks render on the passage AND whether a new selection starts
// the capture flow. (Previously these were split: the toggle only gated
// capture, while saved marks rendered independently whenever data
// existed — confusing when the control read "OFF" but bookmarks were
// still visible.) One hook instance shared by PassagePanel (renders the
// saved marks, routes clicks back here) and ReviewVocabularySelection
// (captures new selections) below.
const [isMyLexiconOn, setIsMyLexiconOn] = useState(false);
const manualLexicon = useReviewManualLexiconSelections(lesson.testId);


const selectedAnnotation =
  annotations.find((annotation) => annotation.id === selectedAnnotationId) ??
  null;

const editingAnnotation =
  annotations.find((annotation) => annotation.id === editingAnnotationId) ??
  null;

const annotationToolbarStyle: CSSProperties | undefined =
  annotationToolbarPosition
    ? {
        top: annotationToolbarPosition.top,
        left: annotationToolbarPosition.left,
      }
    : undefined;
const pageClassName = `${styles.page} ${
  reviewTheme === "midnight" ? styles.readingExamDark : ""
} ${styles.readingExamFontScaled}`;

const loadSubmittedAttempts = useCallback(() => {
    const existingAttemptsRaw = window.localStorage.getItem(attemptsStorageKey);

    if (!existingAttemptsRaw) {
      setSubmittedAttempts([]);
      return;
    }

    try {
      const existingAttempts = JSON.parse(
        existingAttemptsRaw,
      ) as LearningAttempt[];

      setSubmittedAttempts(existingAttempts);
    } catch {
      setSubmittedAttempts([]);
    }
  }, [attemptsStorageKey]);

  

  
useEffect(() => {
  const timeoutId = window.setTimeout(() => {
    loadSubmittedAttempts();
  }, 0);

  return () => {
    window.clearTimeout(timeoutId);
  };
}, [loadSubmittedAttempts]);


useEffect(() => {
  const parsedDraft = loadReadingAttemptDraft(currentDraftKeyParams);

  if (!parsedDraft) {
    hasLoadedDraftRef.current = true;
    return;
  }

  if (!hasDraftProgressFromDraft(parsedDraft)) {
    clearReadingAttemptDraft(currentDraftKeyParams);
    hasLoadedDraftRef.current = true;
    return;
  }

  const timeoutId = window.setTimeout(() => {
    setPendingDraft(parsedDraft);
  }, 0);

  return () => {
    window.clearTimeout(timeoutId);
  };
}, [currentDraftKeyParams]);







  useEffect(() => {
  const validation = validateReadingLesson(lesson);

  if (validation.errors.length > 0) {
    console.error("Reading lesson validation errors:", validation.errors);
  }

  if (validation.warnings.length > 0) {
    console.warn("Reading lesson validation warnings:", validation.warnings);
  }
}, []);


  useEffect(() => {
    const styleId = "teacher-evidence-highlight-style";

    if (document.getElementById(styleId)) return;

    const style = document.createElement("style");
    style.id = styleId;
    style.textContent = `
      ::highlight(teacher-evidence) {
        background: rgba(34, 211, 238, 0.55);
        color: inherit;
        text-decoration: underline;
        text-decoration-color: rgba(8, 145, 178, 0.95);
        text-decoration-thickness: 3px;
        text-underline-offset: 5px;
      }
    `;

    document.head.appendChild(style);
  }, []);

  const elapsedSeconds = useMemo(() => {
  return getElapsedSecondsFromStart(
    attemptStartedAtRef.current,
    new Date(timerTick),
  );
}, [timerTick]);

const remainingSeconds = useMemo(() => {
  if (!shouldUseTimer) return 0;

  return getRemainingSeconds({
    startedAt: attemptStartedAtRef.current,
    durationSeconds: timerDurationSeconds,
    now: new Date(timerTick),
  });
}, [timerTick, shouldUseTimer, timerDurationSeconds]);

const timerText = useMemo(() => {
  if (!shouldUseTimer) return "Untimed";

  return formatTimer(remainingSeconds);
}, [remainingSeconds, shouldUseTimer]);

const hasTimerExpired = shouldUseTimer && isTimerExpired(remainingSeconds);

const correctAnswers = Object.fromEntries(
  activeQuestions.map((question) => [
    question.id,
    question.correctAnswer,
  ]),
);

const reviewSummary = getReadingReviewSummary(
  activeQuestions,
  answers,
);


const studyAssistAttempt = useMemo(() => {
  if (!submitted) return null;

  return {
    id: `study-assist-${lesson.testId}`,
    responses: activeQuestions.map((question) => ({
      questionId: question.id,
      isCorrect: isStudyAssistAnswerCorrect({
        userAnswer: answers[question.id],
        correctAnswer: question.correctAnswer,
      }),
    })),
  };
}, [activeQuestions, answers, lesson.testId, submitted]);

const resolvedStudyAssist = useMemo(
  () =>
    resolveReadingStudyScope({
      lesson,
      scopeConfig,
      attempt: studyAssistAttempt,
    }),
  [lesson, scopeConfig, studyAssistAttempt],
);

const isStudyAssistUnlocked =
  submitted || attemptMode === "PRACTICE" || attemptMode === "STUDY";

// Question-Type Guidance (Task 09, Layer 1) mode policy: hidden only in
// pre-submit Strict Exam, for exam realism — free everywhere else
// (Practice, Study, and any submitted state, including a submitted EXAM
// attempt). Deliberately not folded into isStudyAssistUnlocked above —
// that flag also governs the credit-adjacent Study Assist drawer surface,
// while Question-Type Guidance is never charged and has its own, simpler
// policy (see the Task 09 final report's mode-policy matrix).
const showQuestionTypeGuidance = submitted || attemptMode !== "EXAM";

// Question Language Help (V1): authored entries scoped to the active
// practice/exam scope only, mirroring how Study Assist/Teacher Lexicon
// content is already scoped — a narrow-scope attempt (e.g. one question
// group) must never inflate a pool's size (and therefore its bundle
// price) with questions the learner isn't even practicing.
const activeQuestionLanguageHelpEntries = useMemo(() => {
  const entries = lesson.questionLanguageHelp ?? [];

  if (entries.length === 0) return entries;

  const questionIds = new Set(activeQuestions.map((question) => question.id));
  const groupIds = new Set(activeQuestionGroups.map((group) => group.id));

  return entries.filter((entry) =>
    entry.target.scope === "GROUP_OPTION"
      ? groupIds.has(entry.target.groupId)
      : questionIds.has(entry.target.questionId),
  );
}, [lesson.questionLanguageHelp, activeQuestions, activeQuestionGroups]);

const questionLanguageHelpPools = useMemo(
  () => buildQuestionLanguageHelpPools(activeQuestionLanguageHelpEntries),
  [activeQuestionLanguageHelpEntries],
);

// Same hidden-in-pre-submit-Strict-Exam / free-everywhere-else policy as
// Question-Type Guidance (a separate flag, not a reuse of
// showQuestionTypeGuidance, since the two are conceptually different
// products that only happen to share a mode policy today). Paid mode
// additionally requires an actual wallet to charge against — pre-submit
// EXAM and STUDY never have one (assistUsage is only created for
// PRACTICE), so both already fall back to the free StudyAssistDrawer path
// for Gist/Sentence Help/Teacher Lexicon; Language Help follows the same
// precedent rather than inventing a third policy.
const isQuestionLanguageHelpVisible = submitted || attemptMode !== "EXAM";
const isQuestionLanguageHelpPaid =
  !submitted && attemptMode === "PRACTICE" && Boolean(assistUsage);

const activeQuestionLanguageHelpUnits = useMemo(():
  | Map<string, QuestionLanguageHelpRenderUnit>
  | undefined => {
  if (!isQuestionLanguageHelpVisible) return undefined;

  const map = new Map<string, QuestionLanguageHelpRenderUnit>();

  if (!isQuestionLanguageHelpPaid || !assistUsage) {
    // Free mode: any submitted state, or a non-Practice pre-submit
    // context. No cost, no persisted reveal state — see
    // QuestionLanguageHelpUnit's doc comment for why "revealed" here is
    // purely local UI state, never assistUsage.revealedHintIds.
    for (const entry of activeQuestionLanguageHelpEntries) {
      map.set(getQuestionLanguageHelpHintId(entry.target), {
        meaningVi: entry.meaningVi,
      });
    }

    return map;
  }

  for (const entry of activeQuestionLanguageHelpEntries) {
    const hintId = getQuestionLanguageHelpHintId(entry.target);
    const poolId = getQuestionLanguageHelpPoolId(entry.target);
    const pool = questionLanguageHelpPools.get(poolId);

    if (!pool) continue;

    const cost = getQuestionLanguageHelpUnitCost({ pool, usage: assistUsage });

    map.set(hintId, {
      meaningVi: entry.meaningVi,
      paid: {
        cost,
        isRevealed: hasRevealedHint(assistUsage, hintId),
        canAfford: canAffordHint(assistUsage, cost),
        isPending: pendingHintId === hintId,
        onSelect: () => handleSelectQuestionLanguageHelpUnit(hintId),
        onConfirm: () => handleConfirmQuestionLanguageHelpUnit(hintId, poolId),
        onCancel: handleCancelPendingHint,
      },
    });
  }

  return map;
  // Provably safe to omit handleSelectQuestionLanguageHelpUnit /
  // handleConfirmQuestionLanguageHelpUnit, not just conventionally safe:
  // both only read `activeQuestionLanguageHelpUnits` itself (this very
  // memo — self-referential) plus setAssistUsage/setPendingHintId, which
  // are React state setters with a stable identity ESLint already exempts
  // (see handleCancelPendingHint below, never flagged). Whenever this memo
  // returns its cached value unchanged (deps didn't change), the `unit`
  // each closure looks up via activeQuestionLanguageHelpUnits.get(hintId)
  // is by construction the same object the closure was built against —
  // there is no external state these functions read that isn't already
  // tracked by this array. Listing them would force a full recompute every
  // render (they're plain function declarations, a new reference each
  // time) for zero behavioral change. A ref-based "always latest" escape
  // hatch was considered and rejected: it would trade a proven-safe
  // suppression for real indirection that fixes nothing. Same precedent as
  // VocabQuizModal.tsx's startNewSession() suppression.
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [
  isQuestionLanguageHelpVisible,
  isQuestionLanguageHelpPaid,
  activeQuestionLanguageHelpEntries,
  questionLanguageHelpPools,
  assistUsage,
  pendingHintId,
]);

// Bundle actions exist only in paid mode — post-submit Review has nothing
// left to discount once nothing costs anything (every unit's own free
// trigger already covers "open this meaning").
const activeQuestionLanguageHelpBundles = useMemo(():
  | Map<string, QuestionLanguageHelpBundleRenderState>
  | undefined => {
  if (!isQuestionLanguageHelpPaid || !assistUsage) return undefined;

  const map = new Map<string, QuestionLanguageHelpBundleRenderState>();

  for (const pool of questionLanguageHelpPools.values()) {
    const ceiling = getQuestionLanguageHelpBundleCeiling(pool.memberHintIds.length);

    if (ceiling === null) continue;

    const revealedCount = pool.memberHintIds.filter((hintId) =>
      hasRevealedHint(assistUsage, hintId),
    ).length;
    const remainingCost = getQuestionLanguageHelpBundleCost({ pool, usage: assistUsage });
    const poolId = pool.poolId;

    map.set(poolId, {
      memberHintIds: pool.memberHintIds,
      remainingCost,
      hasAnyRevealed: revealedCount > 0,
      isFullyRevealed: revealedCount === pool.memberHintIds.length,
      canAfford: canAffordHint(assistUsage, remainingCost),
      isPending: pendingHintId === poolId,
      onSelect: () => handleSelectQuestionLanguageHelpBundle(poolId),
      onConfirm: () => handleConfirmQuestionLanguageHelpBundle(poolId),
      onCancel: handleCancelPendingHint,
    });
  }

  return map;
  // Same self-referential-and-therefore-self-consistent reasoning as
  // activeQuestionLanguageHelpUnits above — handleSelectQuestionLanguageHelpBundle
  // / handleConfirmQuestionLanguageHelpBundle only read this memo's own
  // pool data plus stable setState setters, so omitting them cannot go
  // stale; listing them would only force an unnecessary recompute.
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [isQuestionLanguageHelpPaid, assistUsage, questionLanguageHelpPools, pendingHintId]);

const questionLanguageHelpContext = useMemo(():
  | QuestionLanguageHelpContext
  | undefined => {
  if (!activeQuestionLanguageHelpUnits) return undefined;

  return {
    unitsByHintId: activeQuestionLanguageHelpUnits,
    bundlesByPoolId: activeQuestionLanguageHelpBundles,
  };
}, [activeQuestionLanguageHelpUnits, activeQuestionLanguageHelpBundles]);

const studyAssistActivePassageNumber =
  activePassageNumber ?? passageNumbersInScope[0] ?? null;

const activeStudyAssistPassageMapItems = useMemo(() => {
  if (studyAssistActivePassageNumber === null) {
    return resolvedStudyAssist.visiblePassageMaps;
  }

  return resolvedStudyAssist.visiblePassageMaps.filter(
    (item) => item.passageNumber === studyAssistActivePassageNumber,
  );
}, [resolvedStudyAssist.visiblePassageMaps, studyAssistActivePassageNumber]);

// Practice Assist Credits: Paragraph Gist hints, Practice pre-submit only.
// Only paragraphs with authored practiceGistEn/Vi get an entry — everything
// else (Kakapo, the full-test demo, any lesson without this content) simply
// offers no Gist control, by design (see Phase 2 plan).
const activeParagraphGistHints = useMemo((): ParagraphGistHint[] | undefined => {
  if (attemptMode !== "PRACTICE" || submitted || !assistUsage) {
    return undefined;
  }

  return activeStudyAssistPassageMapItems
    .filter(
      (item): item is typeof item & { practiceGistEn: string; practiceGistVi: string } =>
        Boolean(item.practiceGistEn && item.practiceGistVi),
    )
    .map((item) => {
      const hintId = getParagraphGistHintId(item.paragraphId);
      const isRevealed = hasRevealedHint(assistUsage, hintId);

      return {
        id: hintId,
        paragraphId: item.paragraphId,
        gistEn: item.practiceGistEn,
        gistVi: item.practiceGistVi,
        cost: PARAGRAPH_GIST_COST,
        isRevealed,
        isExpanded: isRevealed && expandedGistIds.has(hintId),
        canAfford: canAffordHint(assistUsage, PARAGRAPH_GIST_COST),
      };
    });
}, [
  attemptMode,
  submitted,
  assistUsage,
  activeStudyAssistPassageMapItems,
  expandedGistIds,
]);

// Practice Assist Credits: selecting a marker never charges by itself.
// A locked hint opens (or, on a repeat click, closes) the shared confirm
// prompt; an unlocked hint is the existing free expand/collapse toggle.
// Shared across Gist and Sentence Help since pendingHintId is one value.
function handleSelectParagraphGist(paragraphId: string) {
  const hintId = getParagraphGistHintId(paragraphId);
  const hint = activeParagraphGistHints?.find(
    (candidate) => candidate.paragraphId === paragraphId,
  );

  if (!hint) return;

  if (hint.isRevealed) {
    setPendingHintId(null);
    setExpandedGistIds((previous) => {
      const next = new Set(previous);

      if (next.has(hintId)) {
        next.delete(hintId);
      } else {
        next.add(hintId);
      }

      return next;
    });

    return;
  }

  setPendingHintId((previous) => (previous === hintId ? null : hintId));
}

// The actual charge — only reachable via the confirm prompt's Unlock
// button, never from selecting the marker itself. Race-safe functional
// update + idempotent spendPoints, same pattern as Phase 1/2.
function handleConfirmParagraphGist(paragraphId: string) {
  const hintId = getParagraphGistHintId(paragraphId);

  setAssistUsage((previous) => {
    if (!previous || !canAffordHint(previous, PARAGRAPH_GIST_COST)) {
      return previous;
    }

    return spendPoints(previous, hintId, PARAGRAPH_GIST_COST);
  });

  setExpandedGistIds((previous) => {
    if (previous.has(hintId)) return previous;

    const next = new Set(previous);
    next.add(hintId);
    return next;
  });

  setPendingHintId(null);
}

const activeStudyAssistLexiconEntries = useMemo(() => {
  if (studyAssistActivePassageNumber === null) {
    return resolvedStudyAssist.visibleLexiconEntries;
  }

  return resolvedStudyAssist.visibleLexiconEntries.filter((entry) =>
    entry.occurrences.some(
      (occurrence) =>
        occurrence.passageNumber === studyAssistActivePassageNumber,
    ),
  );
}, [resolvedStudyAssist.visibleLexiconEntries, studyAssistActivePassageNumber]);

const activeStudyAssistSentenceBreakdowns = useMemo(() => {
  if (studyAssistActivePassageNumber === null) {
    return resolvedStudyAssist.visibleSentenceBreakdowns;
  }

  return resolvedStudyAssist.visibleSentenceBreakdowns.filter(
    (item) => item.passageNumber === studyAssistActivePassageNumber,
  );
}, [
  resolvedStudyAssist.visibleSentenceBreakdowns,
  studyAssistActivePassageNumber,
]);

// Practice Assist Credits: Sentence Help readiness, computed against the
// FULL (unscoped) lesson — not the current attempt's scope — so a partial
// scope (e.g. "Passage 1 only") never makes an incomplete lesson look
// ready just because the scoped subset happens to pass. See
// getSentenceHelpReadiness's doc comment for the exact per-paragraph
// checks; this is a coverage-completeness gate, separate from and
// complementary to PassagePanel's own render-time character-offset lookup
// (computeSentenceRows), which locates already-resolved sentence text
// rather than deciding sentence identity itself.
const fullLessonStudyData = useMemo(() => getReadingStudyData(lesson), [lesson]);

const sentenceHelpReadiness = useMemo(
  () =>
    getSentenceHelpReadiness({
      passageMaps: fullLessonStudyData.passageMaps,
      sentenceBreakdowns: fullLessonStudyData.sentenceBreakdowns,
      paragraphs: lesson.paragraphs,
    }),
  [fullLessonStudyData, lesson.paragraphs],
);

// Practice Assist Credits: Sentence Help hints, Practice pre-submit only.
// Gated on sentenceHelpReadiness.isReady — an incompletely-covered lesson
// shows zero Sentence Help anywhere, not even its individually-safe
// entries, so coverage gaps can never leak which sentences matter (see
// getSentenceHelpReadiness's own doc comment for the all-or-nothing
// policy this enforces). Content selection per sentence: if a risky
// answer-recall question is mapped to it (in the current scope), use
// practiceHelpEn/Vi — and if that safe content isn't authored, suppress
// the hint entirely rather than falling back to simpleEnglish/vietnamese
// (fail closed). Otherwise simpleEnglish/vietnamese is safe to use as-is.
const activeSentenceHelpHints = useMemo((): SentenceHelpHint[] | undefined => {
  if (
    attemptMode !== "PRACTICE" ||
    submitted ||
    !assistUsage ||
    !sentenceHelpReadiness.isReady
  ) {
    return undefined;
  }

  const paragraphTextById = new Map(
    lesson.paragraphs.map((paragraph) => [paragraph.id, paragraph.text]),
  );

  return activeStudyAssistSentenceBreakdowns.reduce<SentenceHelpHint[]>(
    (hints, breakdown) => {
      const isRiskyInScope = isSentenceRiskyInScope(
        breakdown.original,
        activeQuestions,
      );

      let contentEn: string;
      let contentVi: string;

      if (isRiskyInScope) {
        if (!breakdown.practiceHelpEn || !breakdown.practiceHelpVi) {
          return hints;
        }

        contentEn = breakdown.practiceHelpEn;
        contentVi = breakdown.practiceHelpVi;
      } else {
        contentEn = breakdown.simpleEnglish;
        contentVi = breakdown.vietnamese;
      }

      // PassagePanel must search for the CANONICALLY RESOLVED real
      // sentence text, never the raw authored breakdown.original — the
      // two can differ in case/whitespace even when sentenceHelpReadiness
      // already treats them as the same real sentence (its identity check
      // is case-insensitive and whitespace-collapsed). Resolving here
      // means PassagePanel only ever has to locate already-known-correct
      // passage text, never re-decide sentence identity itself. Should
      // always resolve given the lesson-wide readiness gate above; skip
      // (fail closed) rather than guess if it somehow doesn't.
      const paragraphText = paragraphTextById.get(breakdown.paragraphId);

      const resolution = paragraphText
        ? resolveSentenceBreakdownTarget({
            paragraphText,
            breakdownOriginal: breakdown.original,
          })
        : null;

      if (!resolution || resolution.status !== "matched") {
        return hints;
      }

      const hintId = getSentenceHelpHintId(breakdown.id);
      const isRevealed = hasRevealedHint(assistUsage, hintId);

      hints.push({
        id: hintId,
        paragraphId: breakdown.paragraphId,
        text: resolution.sentenceText,
        contentEn,
        contentVi,
        cost: SENTENCE_HELP_COST,
        isRevealed,
        isExpanded: isRevealed && expandedSentenceHelpIds.has(hintId),
        canAfford: canAffordHint(assistUsage, SENTENCE_HELP_COST),
        // Looked up from the complete-lesson map computed alongside
        // readiness — fixed before this risk-filter skip could ever run,
        // so a sibling sentence suppressed here can never renumber this
        // one. See getSentenceHelpReadiness's doc comment.
        sentenceOrdinal: sentenceHelpReadiness.sentenceOrdinalsById.get(
          breakdown.id,
        ),
      });

      return hints;
    },
    [],
  );
}, [
  attemptMode,
  submitted,
  assistUsage,
  sentenceHelpReadiness.isReady,
  sentenceHelpReadiness.sentenceOrdinalsById,
  activeStudyAssistSentenceBreakdowns,
  activeQuestions,
  expandedSentenceHelpIds,
  lesson.paragraphs,
]);

function handleSelectSentenceHelp(hintId: string) {
  const hint = activeSentenceHelpHints?.find(
    (candidate) => candidate.id === hintId,
  );

  if (!hint) return;

  if (hint.isRevealed) {
    setPendingHintId(null);
    setExpandedSentenceHelpIds((previous) => {
      const next = new Set(previous);

      if (next.has(hintId)) {
        next.delete(hintId);
      } else {
        next.add(hintId);
      }

      return next;
    });

    return;
  }

  setPendingHintId((previous) => (previous === hintId ? null : hintId));
}

function handleConfirmSentenceHelp(hintId: string) {
  setAssistUsage((previous) => {
    if (!previous || !canAffordHint(previous, SENTENCE_HELP_COST)) {
      return previous;
    }

    return spendPoints(previous, hintId, SENTENCE_HELP_COST);
  });

  setExpandedSentenceHelpIds((previous) => {
    if (previous.has(hintId)) return previous;

    const next = new Set(previous);
    next.add(hintId);
    return next;
  });

  setPendingHintId(null);
}

// Practice Assist Credits: Teacher Lexicon hints, Practice pre-submit only.
// Unlike Sentence Help/Paragraph Gist, there is deliberately NO
// answer/evidence safety filtering here — see the Phase 4 semantic reset:
// a Teacher Lexicon hint may reveal, contain, or paraphrase an answer,
// because the learner explicitly chose to unlock it and spent a credit.
// Eligibility is therefore a purely static, full-lesson data/location
// computation. Deliberately sourced from fullLessonStudyData.lexicon (the
// complete, unfiltered per-lesson lexicon — same source Sentence Help's
// readiness check already uses), NOT resolvedStudyAssist.visibleLexiconEntries
// — that Study-scope resolver exists for a different purpose (Study Mode's
// passage/question-relatedness scoping) and would silently narrow which
// entries are even considered, which is exactly the answer-adjacent
// filtering this feature must not inherit.
const teacherLexiconStaticEligibility = useMemo(
  () =>
    getTeacherLexiconStaticCandidates({
      lexiconEntries: fullLessonStudyData.lexicon,
      paragraphs: lesson.paragraphs,
    }),
  [fullLessonStudyData, lesson.paragraphs],
);

// UI relevance only, not answer protection: don't offer a hint for a
// paragraph that isn't actually being rendered right now. Filters against
// activePassageParagraphs's own ids — the exact array already passed to
// <PassagePanel paragraphs={activePassageParagraphs} .../> below — rather
// than reasoning separately about passage-number cardinality
// (hasMultiplePassagesInScope only describes whether the SCOPE spans
// multiple passages; a multi-passage lesson with a scope narrowed to one
// passage has hasMultiplePassagesInScope === false but must still exclude
// every other passage's candidates, since teacherLexiconStaticEligibility
// is sourced from the full, unscoped lesson). Paragraph-id membership is
// correct regardless of scope shape, with no question-id involvement.
const activePassageParagraphIds = useMemo(
  () => new Set(activePassageParagraphs.map((paragraph) => paragraph.id)),
  [activePassageParagraphs],
);

const activePassageTeacherLexiconCandidates = useMemo(
  () =>
    teacherLexiconStaticEligibility.candidates.filter((candidate) =>
      activePassageParagraphIds.has(candidate.paragraphId),
    ),
  [teacherLexiconStaticEligibility, activePassageParagraphIds],
);

// Practice Assist Credits: entryId -> full LexiconEntry, for resolving the
// minimal Practice payload below. Built once from the same full-lesson
// source teacherLexiconStaticEligibility uses, not a Study-scoped list.
const teacherLexiconEntryById = useMemo(
  () => new Map(fullLessonStudyData.lexicon.map((entry) => [entry.id, entry])),
  [fullLessonStudyData],
);

// Practice Assist Credits: Teacher Lexicon hint model. Resolves ONLY
// text/simpleMeaningEn/meaningVi from the full lexicon entry — every
// Study-only field (collocations, synonyms, exampleBank, usageNote,
// source, level, priority, isAnswerCritical, etc.) is left behind here and
// never reaches PassagePanel. A candidate whose entry can't be resolved
// (should never happen — getTeacherLexiconStaticCandidates only produces a
// candidate for an entry it already validated) is skipped rather than
// crashing the passage.
const activeTeacherLexiconHints = useMemo((): TeacherLexiconHint[] | undefined => {
  if (attemptMode !== "PRACTICE" || submitted || !assistUsage) {
    return undefined;
  }

  return activePassageTeacherLexiconCandidates.flatMap((candidate) => {
    const entry = teacherLexiconEntryById.get(candidate.entryId);

    if (!entry) return [];

    const hintId = getTeacherLexiconHintId(candidate.entryId);
    const isRevealed = hasRevealedHint(assistUsage, hintId);

    return [
      {
        id: hintId,
        entryId: candidate.entryId,
        paragraphId: candidate.paragraphId,
        anchorText: candidate.anchorText,
        spans: candidate.spans,
        text: entry.text,
        simpleMeaningEn: entry.simpleMeaningEn,
        meaningVi: entry.meaningVi,
        cost: TEACHER_LEXICON_HINT_COST,
        isRevealed,
        isExpanded: isRevealed && expandedTeacherLexiconIds.has(hintId),
        canAfford: canAffordHint(assistUsage, TEACHER_LEXICON_HINT_COST),
      },
    ];
  });
}, [
  attemptMode,
  submitted,
  assistUsage,
  activePassageTeacherLexiconCandidates,
  teacherLexiconEntryById,
  expandedTeacherLexiconIds,
]);

// Practice Assist Credits: selecting a marker never charges by itself —
// same shared pendingHintId pattern as Gist/Sentence Help above.
function handleSelectTeacherLexiconHint(hintId: string) {
  const hint = activeTeacherLexiconHints?.find(
    (candidate) => candidate.id === hintId,
  );

  if (!hint) return;

  if (hint.isRevealed) {
    setPendingHintId(null);
    setExpandedTeacherLexiconIds((previous) => {
      const next = new Set(previous);

      if (next.has(hintId)) {
        next.delete(hintId);
      } else {
        next.add(hintId);
      }

      return next;
    });

    return;
  }

  setPendingHintId((previous) => (previous === hintId ? null : hintId));
}

function handleConfirmTeacherLexiconHint(hintId: string) {
  setAssistUsage((previous) => {
    if (!previous || !canAffordHint(previous, TEACHER_LEXICON_HINT_COST)) {
      return previous;
    }

    return spendPoints(previous, hintId, TEACHER_LEXICON_HINT_COST);
  });

  setExpandedTeacherLexiconIds((previous) => {
    if (previous.has(hintId)) return previous;

    const next = new Set(previous);
    next.add(hintId);
    return next;
  });

  setPendingHintId(null);
}

function handleCancelPendingHint() {
  setPendingHintId(null);
}

// Question Language Help (V1) — individual unit. Reads the already-
// resolved unit (cost/isRevealed already computed against the pool's
// ceiling) rather than recomputing pool math here, matching how
// handleSelectParagraphGist reads activeParagraphGistHints instead of
// recomputing readiness. A 0-cost unit (the pool's bundle ceiling was
// already reached via other members) reveals immediately — there is
// nothing to confirm for a free action, so no pending prompt opens.
function handleSelectQuestionLanguageHelpUnit(hintId: string) {
  const unit = activeQuestionLanguageHelpUnits?.get(hintId);

  if (!unit?.paid || unit.paid.isRevealed) return;

  if (unit.paid.cost === 0) {
    setAssistUsage((previous) => (previous ? spendPoints(previous, hintId, 0) : previous));
    setPendingHintId(null);
    return;
  }

  setPendingHintId((previous) => (previous === hintId ? null : hintId));
}

// The actual charge — only reachable via the confirm prompt's Unlock
// button. Re-derives cost from the live assistUsage inside the functional
// update (not the possibly-stale `unit.paid.cost` closed over above) so a
// race against another spend on the same pool can never under-charge.
function handleConfirmQuestionLanguageHelpUnit(hintId: string, poolId: string) {
  const pool = questionLanguageHelpPools.get(poolId);

  setAssistUsage((previous) => {
    if (!previous || !pool) return previous;

    const cost = getQuestionLanguageHelpUnitCost({ pool, usage: previous });

    if (!canAffordHint(previous, cost)) return previous;

    return spendPoints(previous, hintId, cost);
  });

  setPendingHintId(null);
}

// Question Language Help (V1) — bundle action for one pool. Reveals every
// still-unrevealed member atomically via spendPointsForPool, never a loop
// of individual spendPoints calls (see that function's doc comment for
// why). Same 0-cost-reveals-immediately shortcut as the individual-unit
// handler above.
function handleSelectQuestionLanguageHelpBundle(poolId: string) {
  const bundle = activeQuestionLanguageHelpBundles?.get(poolId);

  if (!bundle || bundle.isFullyRevealed) return;

  if (bundle.remainingCost === 0) {
    setAssistUsage((previous) =>
      previous ? spendPointsForPool(previous, bundle.memberHintIds, 0) : previous,
    );
    setPendingHintId(null);
    return;
  }

  setPendingHintId((previous) => (previous === poolId ? null : poolId));
}

function handleConfirmQuestionLanguageHelpBundle(poolId: string) {
  const pool = questionLanguageHelpPools.get(poolId);

  setAssistUsage((previous) => {
    if (!previous || !pool) return previous;

    const remainingCost = getQuestionLanguageHelpBundleCost({ pool, usage: previous });

    if (!canAffordHint(previous, remainingCost)) return previous;

    return spendPointsForPool(previous, pool.memberHintIds, remainingCost);
  });

  setPendingHintId(null);
}

function handleToggleAssistMode() {
  setIsAssistModeActive((previous) => !previous);
}

// Practice Assist Credits: the "Show hint locations" toggle only renders
// when there's at least one hint to offer in the current scope — derived
// from data already computed for other purposes, not a lesson-ID check.
const hasAnyHintLocations =
  (activeParagraphGistHints?.length ?? 0) > 0 ||
  (activeSentenceHelpHints?.length ?? 0) > 0 ||
  (activeTeacherLexiconHints?.length ?? 0) > 0;

// Compact rail count shown while Assist Mode is off (or at 0 credits) —
// the intentional substitute for passage-visible feedback in that state.
const unlockedHintCount =
  (activeParagraphGistHints?.filter((hint) => hint.isRevealed).length ?? 0) +
  (activeSentenceHelpHints?.filter((hint) => hint.isRevealed).length ?? 0) +
  (activeTeacherLexiconHints?.filter((hint) => hint.isRevealed).length ?? 0);

function hasDraftProgress() {
  const hasAnswers = Object.values(answers).some(
    (answer) => answer && answer.trim(),
  );

  const hasAnnotations = annotations.length > 0;

  // Using a hint is attempt progress too — spending credits before
  // answering anything is still real progress a Reset would discard.
  const hasUsedAssist = (assistUsage?.revealedHintIds.length ?? 0) > 0;

  return hasAnswers || hasAnnotations || hasUsedAssist;
}

const saveCurrentDraftNow = useCallback(() => {
  if (submitted) return false;
  if (pendingDraft) return false;

  const hasAnswers = Object.values(answers).some(
    (answer) => typeof answer === "string" && answer.trim(),
  );

  const hasAnnotations = annotations.length > 0;

  const hasStartedTimedAttempt = shouldUseTimer;

  if (!hasAnswers && !hasAnnotations && !hasStartedTimedAttempt) {
    clearReadingAttemptDraft(currentDraftKeyParams);
    return false;
  }

  saveReadingAttemptDraft({
  lessonId: draftLessonId,
  answers,
  scopeConfig,
  annotations,
  attemptMode,
  startedAt: attemptStartedAtRef.current,
  timerConfig,
  remainingSecondsAtSave:
    timerConfig.mode === "CUSTOM_PRACTICE"
      ? getCurrentRemainingSeconds()
      : undefined,
  lastActiveQuestionId: activeQuestionId,
  assistUsage: assistUsage ?? undefined,
  savedAt: new Date().toISOString(),
});

  return true;
}, [
  activeQuestionId,
  currentDraftKeyParams,
  shouldUseTimer,
  answers,
  scopeConfig,
  annotations,
  attemptMode,
  assistUsage,
  getCurrentRemainingSeconds,
  draftLessonId,
  pendingDraft,
  submitted,
  timerConfig,
]);

useEffect(() => {
  if (!hasLoadedDraftRef.current) return;

  saveCurrentDraftNow();
}, [saveCurrentDraftNow]);

useEffect(() => {
  function handleBeforeUnload(event: BeforeUnloadEvent) {
    const hasAnswers = Object.values(answers).some(
      (answer) => typeof answer === "string" && answer.trim(),
    );

    const hasAnnotations = annotations.length > 0;

    if (submitted || pendingDraft || (!hasAnswers && !hasAnnotations)) return;

    saveCurrentDraftNow();

    event.preventDefault();
    event.returnValue = "";
  }

  window.addEventListener("beforeunload", handleBeforeUnload);

  return () => {
    window.removeEventListener("beforeunload", handleBeforeUnload);
  };
}, [answers, annotations, pendingDraft, saveCurrentDraftNow, submitted]);



// Shared by handleContinueDraft and handleFinalizeExpiredDraft — every
// piece of restoring a draft's answer-side state that has nothing to do
// with which timer-resume branch applies. Kept as one function so the two
// callers can never silently drift apart on what "restore this draft"
// means.
function restoreDraftAnswerState(draft: ReadingDraftSnapshot) {
  if (draft.answers) {
    setAnswers(draft.answers);
  }

  if (draft.annotations) {
    setAnnotations(draft.annotations);
  }

  if (draft.scopeConfig) {
    hasRestoredDraftScopeRef.current = true;
    setActiveScopeConfig(draft.scopeConfig);
  }

  const restoredAttemptMode = draft.attemptMode ?? DEFAULT_READING_ATTEMPT_MODE;

  setAttemptMode(restoredAttemptMode);

  if (draft.assistUsage) {
    setAssistUsage(draft.assistUsage);
  } else if (restoredAttemptMode === "PRACTICE") {
    // Draft saved before Practice Assist Credits existed — compute a
    // fresh budget for the restored scope rather than leaving it unset.
    setAssistUsage(
      createInitialAssistUsage(
        computeAssistBudget({
          scopeConfig: draft.scopeConfig ?? scopeConfig,
          questionCount: activeQuestions.length,
        }),
      ),
    );
  } else {
    setAssistUsage(null);
  }

  setExpandedGistIds(new Set());
  setExpandedSentenceHelpIds(new Set());
  setExpandedTeacherLexiconIds(new Set());
  setIsAssistModeActive(false);
  setPendingHintId(null);

  if (typeof draft.lastActiveQuestionId === "number") {
    const restoredQuestion = activeQuestions.find(
      (question) => question.id === draft.lastActiveQuestionId,
    );

    if (restoredQuestion?.passageNumber) {
      setRequestedPassageNumber(restoredQuestion.passageNumber);
    }

    setActiveQuestionId(draft.lastActiveQuestionId);
  }
}

// Called only by handleFinalizeExpiredDraft, once the learner has
// explicitly clicked "Finalize" on the expired-draft prompt. Submits the
// SAVED answers exactly as they were when the attempt expired — it must
// not resume the draft as an active, still-answerable attempt (that would
// let the learner keep working on a timed test whose time is already
// up). Restoring state here and then flagging isFinalizingExpiredDraft
// (rather than calling handleSubmit directly) is deliberate: handleSubmit
// reads answers/annotations/etc. from component state, and those setters
// above have not committed yet within this same synchronous call — the
// effect below runs on the next render, after they have.
function finalizeExpiredDraft(
  draft: ReadingDraftSnapshot,
  resolution: Extract<
    ReadingDraftResumeResolution,
    { kind: "strict-exam-expired" }
  >,
) {
  restoreDraftAnswerState(draft);

  attemptStartedAtRef.current = resolution.startedAt;
  setTimerConfig(resolution.timerConfig);

  setTimerTick(Date.now());
  setPendingDraft(null);
  hasLoadedDraftRef.current = true;
  setIsFinalizingExpiredDraft(true);
}

// Resumes a draft as a normal, still-answerable attempt. Only valid for
// the resolutions that mean exactly that — Practice (always resumable,
// pause model) and a Strict Exam draft that is NOT expired, plus
// Untimed/Study. An expired Strict Exam or an unsupported legacy draft
// must never be resumed as active — the prompt is switched to that
// state instead (see below) so the learner explicitly chooses
// Finalize/Start Fresh, exactly as if it had been classified that way
// from the start.
//
// Deliberately re-runs classifyReadingDraftResume against Date.now() HERE,
// at the moment of the click, rather than trusting the memoized
// pendingDraftResolution the prompt was rendered with. That memo is
// intentionally frozen at discovery time so the prompt's wording can't
// change out from under the learner while they're reading it (see its own
// comment) — but real wall-clock time keeps passing for a Strict Exam
// draft while the prompt sits open. Applying a stale "still active"
// classification after the learner finally clicks Continue is exactly
// what let a borderline-remaining draft resume with an already-expired
// startedAt, which the live timer effect would then catch on its very
// next tick and auto-submit — "resumed, then immediately auto-submitted,"
// with no chance for the learner to see why or make a choice.
//
// Re-checking right before acting closes that window — but the fix is
// NOT to auto-finalize here. A draft that has crossed into expired since
// the prompt opened must surface the same explicit expired-draft prompt
// (Finalize / Start Fresh) an already-expired draft would have shown from
// the start, and wait for that separate click, rather than silently
// submitting on the learner's behalf. Forcing a new pendingDraft object
// reference (same underlying draft, new identity) re-triggers the
// pendingDraftResolution memo above with a fresh Date.now(), which now
// correctly reads "strict-exam-expired" and switches the rendered prompt
// — the draft itself is preserved, not cleared, and no submission happens
// until handleFinalizeExpiredDraft runs.
function handleContinueDraft() {
  if (!pendingDraft) return;

  const freshResolution = classifyReadingDraftResume(pendingDraft, Date.now());

  if (freshResolution.kind === "unsupported") return;

  if (freshResolution.kind === "strict-exam-expired") {
    setPendingDraft({ ...pendingDraft });
    return;
  }

  restoreDraftAnswerState(pendingDraft);

  if (freshResolution.kind === "practice") {
    // Practice pauses while away: reconstruct a synthetic start time so
    // the restored countdown continues from the saved remaining seconds,
    // never from how long the learner was actually absent.
    const { timerConfig, remainingSeconds } = freshResolution;

    const resumedStartedAt = new Date(
      Date.now() -
        Math.max(0, timerConfig.durationSeconds - remainingSeconds) * 1000,
    ).toISOString();

    attemptStartedAtRef.current = resumedStartedAt;
    setTimerConfig(timerConfig);
  } else {
    // strict-exam-active or untimed: keep the real original start time —
    // an active Strict Exam keeps counting on true wall-clock time.
    attemptStartedAtRef.current = pendingDraft.startedAt;
    setTimerConfig(freshResolution.timerConfig);
  }

  setTimerTick(Date.now());
  setPendingDraft(null);
  hasLoadedDraftRef.current = true;
}

// The learner chose "Finalize attempt / View result" on an expired Strict
// Exam draft. Re-checks fresh (see handleContinueDraft's comment) rather
// than trusting the memoized pendingDraftResolution — expiry is monotonic
// so this can only ever still read "strict-exam-expired" in practice, but
// re-deriving keeps this function correct on its own rather than relying
// on that invariant holding forever.
function handleFinalizeExpiredDraft() {
  if (!pendingDraft) return;

  const freshResolution = classifyReadingDraftResume(pendingDraft, Date.now());

  if (freshResolution.kind !== "strict-exam-expired") return;

  finalizeExpiredDraft(pendingDraft, freshResolution);
}

function handleStartFreshFromDraft() {
  const confirmed = window.confirm(
    "Bạn có chắc muốn bắt đầu lại không? Bài đang làm, đáp án, ghi chú và đồng hồ hiện tại sẽ bị xóa. Cấu hình mới từ trang setup hoặc đường link hiện tại sẽ được áp dụng.",
  );

  if (!confirmed) return;

  const freshSearchParams =
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search)
      : searchParams;

  const freshRouteScope = resolveReadingScopeFromSearchParams({
    lesson,
    searchParams: freshSearchParams,
  });

  const freshFirstQuestionId =
    freshRouteScope.visibleNavigatorItems[0]?.id ??
    freshRouteScope.visibleQuestions[0]?.id ??
    null;

  if (pendingDraft) {
    clearReadingAttemptDraftFromDraft(pendingDraft);
  } else {
    clearReadingAttemptDraft(currentDraftKeyParams);
  }

  setAnswers({});
  setAnnotations([]);
  setSubmitted(false);
  submissionLockRef.current = false;
  setRequestedPassageNumber(null);
  setActiveQuestionId(freshFirstQuestionId);
  clearTeacherEvidence();
  setActiveEvidence(null);
  setSelectedAnnotationId(null);
  setAnnotationToolbarPosition(null);
  setEditingAnnotationId(null);
  setEditingNoteValue("");
  setShowSavedAnnotations(true);

  attemptStartedAtRef.current = new Date().toISOString();
  hasRestoredDraftScopeRef.current = false;
  hasLoadedDraftRef.current = true;
  setActiveScopeConfig(freshRouteScope.scopeConfig);
  setTimerConfig(routeConfig.timerConfig);
  setAttemptMode(routeConfig.attemptMode);
  setAssistUsage(
    routeConfig.attemptMode === "PRACTICE"
      ? createInitialAssistUsage(
          computeAssistBudget({
            scopeConfig: freshRouteScope.scopeConfig,
            questionCount: freshRouteScope.visibleQuestions.length,
          }),
        )
      : null,
  );
  setExpandedGistIds(new Set());
  setExpandedSentenceHelpIds(new Set());
  setExpandedTeacherLexiconIds(new Set());
  setIsAssistModeActive(false);
  setPendingHintId(null);
  setTimerTick(Date.now());

  setPendingDraft(null);
}

function hasUnsavedExamProgress() {
  if (submitted) return false;

  const hasAnswers = Object.values(answers).some((answer) => answer.trim());
  const hasAnnotations = annotations.length > 0;

  return hasAnswers || hasAnnotations;
}

function confirmLeaveCurrentAttempt() {
  if (!hasDraftProgress()) return true;

  saveCurrentDraftNow();

  return window.confirm(
    "Bạn đang có bài làm chưa nộp. Tiến trình hiện tại đã được lưu tạm trên trình duyệt này, nhưng bạn nên tiếp tục trên cùng thiết bị/trình duyệt để khôi phục chính xác. Bạn vẫn muốn rời trang chứ?",
  );
}
function handleGoHome() {
  if (!confirmLeaveCurrentAttempt()) return;

  router.push("/");
}

// Pause & Study: save the in-progress Practice attempt (no confirm dialog —
// this is non-destructive and explicit) and jump to Study Mode for the
// same lesson/scope. Study Mode's own "Resume Practice" affordance picks
// the draft back up from there.
function handlePauseAndStudy() {
  saveCurrentDraftNow();

  const scopeParam = getScopeParamFromScopeConfig(scopeConfig);
  const params = new URLSearchParams();

  if (scopeParam !== "full") {
    params.set("scope", scopeParam);
  }

  const queryString = params.toString();

  router.push(
    queryString
      ? `/reading/${lesson.testId}/study?${queryString}`
      : `/reading/${lesson.testId}/study`,
  );
}

function getStudyHref(paragraphId?: string) {
  const scopeParam = getScopeParamFromScopeConfig(scopeConfig);
  const params = new URLSearchParams();

  if (scopeParam !== "full") {
    params.set("scope", scopeParam);
  }

  if (paragraphId) {
    params.set("paragraph", paragraphId);
  }

  const queryString = params.toString();

  return queryString
    ? `/reading/${lesson.testId}/study?${queryString}`
    : `/reading/${lesson.testId}/study`;
}

// Post-submit "Study this lesson" / "Study this paragraph". Unlike Pause &
// Study, submitted is a plain, ephemeral useState(false) — not derived
// from the URL or from checking whether a matching submitted attempt
// already exists — so a remount of THIS SAME /exam URL (confirmed via
// browser Back, and confirmed to persist across a hard reload too) renders
// as a brand-new, fully re-answerable attempt: "Submit" re-enabled, inputs
// enabled, and — since the draft was cleared on submit but the mount-time
// autosave effect doesn't know that — a fresh empty draft gets recreated
// the moment the page remounts. Resubmitting from there would create a
// second LearningAttempt for what the learner experiences as "the same"
// attempt. AttemptHistoryPanel already hit this exact problem for its own
// links out of this route (see its openFromLiveAttempt/"a single
// replace is the only mechanism proven to reliably remove /exam from
// history" comment, Task 06) — same fix applies here: a single
// router.replace() when leaving the already-submitted view removes /exam
// from history outright, so Back skips straight to whatever safely
// preceded it (this lesson's start page) instead of landing back on a
// route this component can't safely resume into.
//
// isStudyAssistUnlocked also allows opening this same Assist drawer
// pre-submit during Practice (a separate, pre-existing bypass — see the
// Task 08 audit's "Pause & Study economy bypass" note, intentionally out
// of scope here). Reached that way, /exam still represents a genuinely
// resumable in-progress attempt, so route like Pause & Study instead:
// save the draft first, then push (no history-removal concern — Back
// landing on an in-progress, resumable attempt is fine).
function handleStudyThisLesson() {
  if (!submitted) {
    saveCurrentDraftNow();
    router.push(getStudyHref());
    return;
  }

  router.replace(getStudyHref());
}

function handleStudyParagraph(paragraphId: string) {
  if (!submitted) {
    saveCurrentDraftNow();
    router.push(getStudyHref(paragraphId));
    return;
  }

  router.replace(getStudyHref(paragraphId));
}

  function handleAnswerChange(questionId: number, value: string) {
  if (submitted) return;

  setAnswers((currentAnswers) => ({
    ...currentAnswers,
    [questionId]: value,
  }));
}


function createSubmittedAttempt(): LearningAttempt {
  const submittedAt = new Date().toISOString();
  const attemptId = `attempt-${lesson.testId}-${Date.now()}`;

  const responses = buildReadingAttemptResponses({
    questions: activeQuestions,
    answers,
    attemptId,
    submittedAt,
  });

  const correct = calculateReadingScore(responses);
  const total = activeQuestions.length;
  const bandEstimate = getReadingBandEstimate(correct, total);

  return {
    id: attemptId,
    userId: "demo-user",
    examType: "IELTS",
    skill: "READING",
    lessonId: lesson.testId,
    scopeConfig,
    mode: attemptMode,
    status: "SUBMITTED",
    startedAt: attemptStartedAtRef.current,
    submittedAt,
    timeSpentSeconds: shouldUseTimer
      ? Math.min(
          timerDurationSeconds,
          getElapsedSecondsFromStart(attemptStartedAtRef.current),
        )
      : getElapsedSecondsFromStart(attemptStartedAtRef.current),
    score: correct,
    maxScore: total,
    ...(bandEstimate !== undefined ? { bandEstimate } : {}),
    responses,
    // Draft-phase annotations carry the "draft-attempt" placeholder (see
    // SelectionToolbar.createAnnotation's comment — a draft has no real
    // attempt identity until now). `responses` above already gets the
    // real attemptId via buildReadingAttemptResponses; annotations must
    // match that same invariant in the frozen snapshot, so every
    // annotation is re-stamped with the real, just-minted attemptId here
    // — a local, one-time relabel at the submit boundary, not a new
    // attempt-identity system. The draft itself, and any already-submitted
    // attempt, are untouched.
    annotations: annotations.map((annotation) => ({ ...annotation, attemptId })),
    // Practice Assist Credits history (Batch 5): the raw, final in-memory
    // assistUsage for THIS attempt, captured now, synchronously, before the
    // draft is cleared below in handleSubmit — never re-derived from the
    // (about-to-be-deleted) saved draft. Only for Practice: assistUsage is
    // already null for every other mode (see its useState initializer),
    // and the attemptMode check here keeps that explicit rather than
    // relying on that incidentally. No transformation — the same
    // {budget, pointsSpent, revealedHintIds} shape a live draft carries.
    ...(attemptMode === "PRACTICE" && assistUsage ? { assistUsage } : {}),
  };
}





function saveSubmittedAttempt(attempt: LearningAttempt) {
  const existingAttemptsRaw = window.localStorage.getItem(attemptsStorageKey);

  let existingAttempts: LearningAttempt[] = [];

  if (existingAttemptsRaw) {
    try {
      existingAttempts = JSON.parse(existingAttemptsRaw) as LearningAttempt[];
    } catch {
      existingAttempts = [];
    }
  }

  const updatedAttempts = [attempt, ...existingAttempts];

  window.localStorage.setItem(
    attemptsStorageKey,
    JSON.stringify(updatedAttempts),
  );

  setSubmittedAttempts(updatedAttempts);
}


function handleSelectAnnotation(payload: {
  annotationId: string;
  rect: {
    top: number;
    left: number;
    right: number;
    bottom: number;
    width: number;
    height: number;
  };
}) {
  const centerX = payload.rect.left + payload.rect.width / 2;
  const safeLeft = Math.min(window.innerWidth - 150, Math.max(150, centerX));
  const safeTop =
    payload.rect.top > 86 ? payload.rect.top - 58 : payload.rect.bottom + 12;

  setSelectedAnnotationId(payload.annotationId);
  setAnnotationToolbarPosition({
    top: safeTop,
    left: safeLeft,
  });
}

function clearSelectedAnnotation() {
  setSelectedAnnotationId(null);
  setAnnotationToolbarPosition(null);
}

// Submitted-attempt annotation policy (Task 09, overriding the earlier
// audit's suggestion of a mutable post-submit region): once submitted,
// annotations are frozen exactly like answers/score/timing. Every handler
// that would mutate an annotation guards on `submitted` and becomes a
// true no-op rather than silently succeeding in memory only — this is the
// fix for the previous immediate-post-submit "phantom edit" behavior,
// where these same handlers ran with no guard at all and their result was
// never persisted. See handleSelectAnnotation's call sites below for the
// other half of the fix: the entry point that would set
// selectedAnnotationId is itself disabled post-submit, so in practice
// these guards are defense in depth, not the primary gate.
function handleDeleteSelectedAnnotation() {
  if (submitted) return;
  if (!selectedAnnotationId) return;

  setAnnotations((current) =>
    deleteAnnotation(current, selectedAnnotationId),
  );

  clearSelectedAnnotation();
}

function handleChangeSelectedAnnotationColor(
  color: NonNullable<AttemptAnnotation["color"]>,
) {
  if (submitted) return;
  if (!selectedAnnotationId) return;

  setAnnotations((current) =>
    updateAnnotationColor(current, selectedAnnotationId, color),
  );
}

function handleOpenEditSelectedNote() {
  if (submitted) return;
  if (!selectedAnnotation) return;

  setEditingAnnotationId(selectedAnnotation.id);
  setEditingNoteValue(selectedAnnotation.noteText ?? "");
  clearSelectedAnnotation();
}

function handleSaveEditedNote() {
  if (submitted) return;
  if (!editingAnnotationId) return;

  const trimmedNote = editingNoteValue.trim();

  if (!trimmedNote) return;

  setAnnotations((current) =>
    convertAnnotationToNote(current, editingAnnotationId, trimmedNote),
  );

  setEditingAnnotationId(null);
  setEditingNoteValue("");
}

function handleRemoveEditedNote() {
  if (submitted) return;
  if (!editingAnnotationId) return;

  setAnnotations((current) =>
    removeNoteFromAnnotation(current, editingAnnotationId),
  );

  setEditingAnnotationId(null);
  setEditingNoteValue("");
}

function handleCloseEditNote() {
  setEditingAnnotationId(null);
  setEditingNoteValue("");
}

function handleSubmit(options?: { skipConfirm?: boolean }) {
  if (submitted || submissionLockRef.current) return;

  if (!options?.skipConfirm) {
    const confirmed = window.confirm(
      "Bạn có chắc muốn nộp bài không? Sau khi nộp, hệ thống sẽ chuyển sang chế độ xem lại bài.",
    );

    if (!confirmed) return;
  }

  // Set synchronously, before any of the (also synchronous) side effects
  // below, so a second handleSubmit call arriving before this render
  // commits — manual click racing the auto-submit effect, or the effect
  // re-firing — sees the lock immediately rather than the still-stale
  // `submitted === false` from its own closure. A cancelled confirm
  // above never reaches this line, so declining to submit never locks
  // anything out.
  submissionLockRef.current = true;

  saveCurrentDraftNow();
  clearTeacherEvidence();
  setActiveEvidence(null);

  const submittedAttempt = createSubmittedAttempt();
  saveSubmittedAttempt(submittedAttempt);

  // Annotations freeze at submit (Task 09): any in-flight annotation edit
  // UI must not carry across the submitted boundary, since every edit
  // handler above now no-ops once `submitted` is true anyway.
  clearSelectedAnnotation();
  setEditingAnnotationId(null);
  setEditingNoteValue("");

  setSubmitted(true);
  setIsScoreRevealOpen(true);
  setIsAttemptHistoryVisible(true);
  setIsReviewSummaryVisible(true);
  clearReadingAttemptDraft(currentDraftKeyParams);

  // Canonical review architecture: the attempt is fully persisted above
  // (saveSubmittedAttempt already wrote it to the same localStorage array
  // Attempt History/attempts/[attemptId] read), so this route's job is
  // done — hand off to the one canonical Review surface via router.replace
  // (never push) so /exam is removed from history outright rather than
  // left reachable by browser Back. `justSubmitted=1` is a purely
  // transient presentation flag the Review route reads once to trigger
  // the score-reveal celebration and then strips from the URL — it is
  // never treated as attempt data itself (see that route's handling).
  router.replace(
    `${getAttemptReviewPath(lesson.testId, submittedAttempt.id)}?justSubmitted=1`,
  );
}

function handleTimerDurationChange(durationSeconds: number) {
  if (submitted) return;

  setTimerConfig({
    mode: durationSeconds === 60 * 60 ? "STRICT_EXAM" : "CUSTOM_PRACTICE",
    durationSeconds,
    autoSubmitOnExpire: true,
  });

  attemptStartedAtRef.current = new Date().toISOString();
setAttemptMode(DEFAULT_READING_ATTEMPT_MODE);
setTimerTick(Date.now());
}

useEffect(() => {
  if (submitted) return;
  if (!shouldUseTimer) return;
  if (!timerConfig.autoSubmitOnExpire) return;
  if (!hasTimerExpired) return;

  const timeoutId = window.setTimeout(() => {
    handleSubmit({ skipConfirm: true });
  }, 0);

  return () => {
    window.clearTimeout(timeoutId);
  };
}, [
  hasTimerExpired,
  submitted,
  shouldUseTimer,
  timerConfig.autoSubmitOnExpire,
]);

  function clearTeacherEvidence() {
    const cssWithHighlights = CSS as unknown as {
      highlights?: {
        delete: (name: string) => void;
      };
    };

    cssWithHighlights.highlights?.delete("teacher-evidence");

    const oldEvidenceSpans = document.querySelectorAll(
      `.${styles.teacherEvidenceFocus}`,
    );

    oldEvidenceSpans.forEach((element) => {
      const parent = element.parentNode;

      if (!parent) return;

      while (element.firstChild) {
        parent.insertBefore(element.firstChild, element);
      }

      parent.removeChild(element);
      parent.normalize();
    });

    const previousParagraphs = document.querySelectorAll(
      `.${styles.teacherEvidenceParagraphFocus}`,
    );

    previousParagraphs.forEach((element) => {
      element.classList.remove(styles.teacherEvidenceParagraphFocus);
    });
  }

function handleReset() {
  if (!submitted && hasDraftProgress()) {
    const confirmed = window.confirm(
      "Reset bài làm này? Tất cả câu trả lời, highlight, note và bản lưu tạm hiện tại sẽ bị xóa.",
    );

    if (!confirmed) return;
  }

  setAnswers({});
  setSubmitted(false);
  submissionLockRef.current = false;
  setActiveQuestionId(null);
  clearTeacherEvidence();
  setActiveEvidence(null);
  setIsScoreRevealOpen(false);
  setAnnotations([]);
  setShowSavedAnnotations(true);
  setSelectedAnnotationId(null);
  setAnnotationToolbarPosition(null);
  setEditingAnnotationId(null);
  setEditingNoteValue("");

  // Reset / Start Over begins a genuinely fresh Practice attempt, so every
  // attempt-scoped Assist Credits entitlement must go back to zero too —
  // regardless of whether any question was ever answered (using a hint is
  // itself attempt progress). Same reset shape already used for a route
  // change and for "start fresh from draft" below, so reload/resume
  // (which restores pendingDraft.assistUsage instead) is unaffected.
  setAssistUsage(
    attemptMode === "PRACTICE"
      ? createInitialAssistUsage(
          computeAssistBudget({
            scopeConfig,
            questionCount: activeQuestions.length,
          }),
        )
      : null,
  );
  setExpandedGistIds(new Set());
  setExpandedSentenceHelpIds(new Set());
  setExpandedTeacherLexiconIds(new Set());
  setIsAssistModeActive(false);
  setPendingHintId(null);

  attemptStartedAtRef.current = new Date().toISOString();
  setTimerTick(Date.now());

  clearReadingAttemptDraft(currentDraftKeyParams);

  const questionsScrollArea = document.getElementById("question-column-scroll");
  const fallbackQuestionsScrollArea = document.getElementById("questions-scroll-area");
  const passageScrollArea = document.getElementById("passage-scroll-area");

  const activeQuestionsScrollArea =
    questionsScrollArea ?? fallbackQuestionsScrollArea;

  if (activeQuestionsScrollArea) {
    activeQuestionsScrollArea.scrollTo({ top: 0, behavior: "smooth" });
  }

  if (passageScrollArea) {
    passageScrollArea.scrollTo({ top: 0, behavior: "smooth" });
  }
}

function handleJumpToQuestion(item: QuestionNavigatorItem) {
  const targetReadingQuestion = activeQuestions.find(
    (question) => question.id === item.id,
  );

  if (targetReadingQuestion?.passageNumber) {
    setRequestedPassageNumber(targetReadingQuestion.passageNumber);
  }

  const questionsScrollArea = document.getElementById("question-column-scroll");

  const targetId =
    submitted && item.highlightQuestionId
      ? `question-${item.highlightQuestionId}`
      : item.targetId;

  window.requestAnimationFrame(() => {
    const targetQuestionElement = document.getElementById(targetId);

    if (!questionsScrollArea || !targetQuestionElement) {
      console.warn("Cannot find target:", {
        ...item,
        resolvedTargetId: targetId,
      });
      return;
    }

    const containerRect = questionsScrollArea.getBoundingClientRect();
    const targetRect = targetQuestionElement.getBoundingClientRect();

    const top =
      questionsScrollArea.scrollTop + targetRect.top - containerRect.top - 18;

    questionsScrollArea.scrollTo({
      top,
      behavior: "smooth",
    });
  });

  setActiveQuestionId(item.highlightQuestionId ?? item.id);
}



function handleSelectPassage(passageNumber: number) {
  setRequestedPassageNumber(passageNumber);

  const firstQuestionInPassage = activeQuestions.find(
    (question) => getQuestionPassageNumber(question) === passageNumber,
  );

  if (firstQuestionInPassage) {
    setActiveQuestionId(firstQuestionInPassage.id);
    clearTeacherEvidence();
    setActiveEvidence(null);
  }
}

function handleJumpToQuestionFromSummary(questionId: number) {
  const targetItem = activeNavigatorItems.find(
    (item) => item.id === questionId,
  );

  if (!targetItem) return;

  handleJumpToQuestion({
    ...targetItem,
    highlightQuestionId: questionId,
  });
}

  const handleDividerMouseDown = useCallback(() => {
    function handleMouseMove(event: MouseEvent) {
      if (!layoutRef.current) return;

      const rect = layoutRef.current.getBoundingClientRect();
      const nextWidth = ((event.clientX - rect.left) / rect.width) * 100;

      const minWidth = 42;
      const maxWidth = 68;

      setPassageWidth(Math.min(maxWidth, Math.max(minWidth, nextWidth)));
    }

    function handleMouseUp() {
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    }

    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
  }, []);

  // function getTextNodes(root: HTMLElement) {
  //   const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  //   const nodes: Array<{
  //     node: Text;
  //     start: number;
  //     end: number;
  //   }> = [];

  //   let fullText = "";
  //   let currentNode = walker.nextNode();

  //   while (currentNode) {
  //     const textNode = currentNode as Text;
  //     const text = textNode.textContent ?? "";

  //     nodes.push({
  //       node: textNode,
  //       start: fullText.length,
  //       end: fullText.length + text.length,
  //     });

  //     fullText += text;
  //     currentNode = walker.nextNode();
  //   }

  //   return {
  //     fullText,
  //     nodes,
  //   };
  // }

  function normalizeEvidenceText(text: string) {
  return text
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function getTextNodesWithNormalizedMap(root: HTMLElement) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);

  const nodes: Array<{
    node: Text;
    originalStart: number;
    originalEnd: number;
  }> = [];

  let originalText = "";
  let currentNode = walker.nextNode();

  while (currentNode) {
    const textNode = currentNode as Text;
    const text = textNode.textContent ?? "";

    nodes.push({
      node: textNode,
      originalStart: originalText.length,
      originalEnd: originalText.length + text.length,
    });

    originalText += text;
    currentNode = walker.nextNode();
  }

  return {
    originalText,
    nodes,
  };
}

function findEvidenceRange(root: HTMLElement, evidence: string) {
  const { originalText, nodes } = getTextNodesWithNormalizedMap(root);

  const normalizedOriginal = normalizeEvidenceText(originalText);
  const normalizedEvidence = normalizeEvidenceText(evidence);

  const normalizedStartIndex = normalizedOriginal.indexOf(normalizedEvidence);

  if (normalizedStartIndex === -1) return null;

  // Vì ta chỉ normalize nhẹ apostrophe/quote/space, đa số index vẫn khớp tốt.
  // Nếu có lệch space nhỏ, ta fallback bằng cách tìm exact trước.
  let startIndex = originalText.indexOf(evidence);

  if (startIndex === -1) {
    const simpleEvidence = evidence.replace(/[’‘]/g, "'").replace(/[“”]/g, '"');
    startIndex = originalText
      .replace(/[’‘]/g, "'")
      .replace(/[“”]/g, '"')
      .indexOf(simpleEvidence);
  }

  if (startIndex === -1) {
    startIndex = normalizedStartIndex;
  }

  const endIndex = startIndex + evidence.length;

  const startItem = nodes.find(
    (item) => startIndex >= item.originalStart && startIndex <= item.originalEnd,
  );

  const endItem = nodes.find(
    (item) => endIndex >= item.originalStart && endIndex <= item.originalEnd,
  );

  if (!startItem || !endItem) return null;

  const range = document.createRange();

  range.setStart(startItem.node, startIndex - startItem.originalStart);
  range.setEnd(endItem.node, endIndex - endItem.originalStart);

  return range;
}

function handleToggleEvidence(evidence: string, questionId?: number) {
    const passageScrollArea = document.getElementById("passage-scroll-area");

    if (!passageScrollArea) return;

if (activeEvidence?.text === evidence) {
  clearTeacherEvidence();
  setActiveEvidence(null);
  return;
}



    clearTeacherEvidence();

    const evidenceRange = findEvidenceRange(passageScrollArea, evidence);

    if (!evidenceRange) {
      console.warn("Evidence not found:", evidence);
      return;
    }

    const highlightApi = CSS as unknown as {
      highlights?: {
        set: (name: string, highlight: unknown) => void;
      };
    };

    const HighlightConstructor = window as unknown as {
      Highlight?: new (...ranges: Range[]) => unknown;
    };

    if (!highlightApi.highlights || !HighlightConstructor.Highlight) {
      console.warn("CSS Highlight API is not supported in this browser.");
      return;
    }

    const teacherEvidenceHighlight = new HighlightConstructor.Highlight(
      evidenceRange,
    );

    highlightApi.highlights.set("teacher-evidence", teacherEvidenceHighlight);

const matchedQuestion = activeQuestions.find(
  (question) => question.id === questionId,
);
setActiveEvidence({
  text: evidence,
  questionId: matchedQuestion?.id ?? questionId ?? 0,
  questionNumber: matchedQuestion?.questionNumber ?? questionId ?? 0,
});    

    const rect = evidenceRange.getBoundingClientRect();
    const containerRect = passageScrollArea.getBoundingClientRect();

    passageScrollArea.scrollTo({
      top:
        passageScrollArea.scrollTop +
        rect.top -
        containerRect.top -
        passageScrollArea.clientHeight / 2 +
        rect.height / 2,
      behavior: "smooth",
    });
  }


//   function handleShowReviewTools() {
//   setIsReviewSummaryVisible(true);

//   window.setTimeout(() => {
//     const reviewSummary = document.getElementById("review-summary-bar");

//     if (reviewSummary) {
//       reviewSummary.scrollIntoView({
//         behavior: "smooth",
//         block: "start",
//       });
//     }
//   }, 0);
// }

function scrollQuestionColumnToElement(elementId: string) {
  window.setTimeout(() => {
    const scrollArea = document.getElementById("question-column-scroll");
    const target = document.getElementById(elementId);

    if (!scrollArea || !target) return;

    const scrollAreaRect = scrollArea.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();

    const top = scrollArea.scrollTop + targetRect.top - scrollAreaRect.top - 14;

    scrollArea.scrollTo({
      top,
      behavior: "smooth",
    });
  }, 0);
}

function handleShowReviewSummary() {
  setIsReviewSummaryVisible(true);
  scrollQuestionColumnToElement("review-summary-bar");
}

function handleShowAttemptHistory() {
  setIsAttemptHistoryVisible(true);
  scrollQuestionColumnToElement("attempt-history-panel");
}

function handleToggleAttemptHistory() {
  if (isAttemptHistoryVisible) {
    setIsAttemptHistoryVisible(false);
    return;
  }

  handleShowAttemptHistory();
}

function handleToggleReviewSummary() {
  if (isReviewSummaryVisible) {
    setIsReviewSummaryVisible(false);
    return;
  }

  handleShowReviewSummary();
}

function handleToggleReviewTheme() {
  setReviewTheme((currentTheme) =>
    currentTheme === "midnight" ? "paper" : "midnight",
  );
}

function handleDecreaseReadingFontScale() {
  setReadingFontScale((currentScale) =>
    Math.max(0.9, Math.round((currentScale - 0.1) * 10) / 10),
  );
}

function handleIncreaseReadingFontScale() {
  setReadingFontScale((currentScale) =>
    Math.min(1.3, Math.round((currentScale + 0.1) * 10) / 10),
  );
}
function getAttemptModeSubtitle({
  attemptMode,
  timerConfig,
  scopeLabel,
}: {
  attemptMode: ReadingAttemptMode;
  timerConfig: ReadingTimerConfig;
  scopeLabel: string;
}) {
  if (attemptMode === "STUDY") {
    return `Study Mode · Untimed · ${scopeLabel}`;
  }

  if (attemptMode === "PRACTICE") {
    const practiceMinutes = Math.round(timerConfig.durationSeconds / 60);

    return `Practice Mode · ${practiceMinutes} minutes · ${scopeLabel}`;
  }

  return `Timed Test · 60 minutes · ${scopeLabel}`;
}

const attemptSubtitle = getAttemptModeSubtitle({
  attemptMode,
  timerConfig,
  scopeLabel: scopeConfig.scopeLabel,
});
const readingBodyFontSize = `${Math.round(18 * readingFontScale * 10) / 10}px`;
const readingInstructionFontSize = `${Math.round(18 * readingFontScale * 10) / 10}px`;
const readingQuestionTitleFontSize = `${Math.round(34 * readingFontScale * 10) / 10}px`;
const readingOptionFontSize = `${Math.round(16 * readingFontScale * 10) / 10}px`;

const layoutStyle = {
  gridTemplateColumns: `${passageWidth}% 12px minmax(0, 1fr)`,
  "--reading-body-font-size": readingBodyFontSize,
  "--reading-instruction-font-size": readingInstructionFontSize,
  "--reading-question-title-font-size": readingQuestionTitleFontSize,
  "--reading-option-font-size": readingOptionFontSize,
} as CSSProperties;

  return (
    <main
      className={pageClassName}
      style={
        {
          "--reading-body-font-size": `${18 * readingFontScale}px`,
          "--reading-question-font-size": `${18 * readingFontScale}px`,
          "--reading-question-title-font-size": `${34 * readingFontScale}px`,
          "--reading-section-title-font-size": `${24 * readingFontScale}px`,
          "--reading-input-font-size": `${17 * readingFontScale}px`,
        } as React.CSSProperties
      }
    >



      
    <ExamTopBar
      title={lesson.title}
      subtitle={attemptSubtitle}
      timerText={timerText}
      submitted={submitted}
      attemptMode={attemptMode}
      onGoHome={handleGoHome}
      onSubmit={handleSubmit}
      onReset={handleReset}
    />



      {pendingDraft && pendingDraftResolution && (
  <div className={styles.restoreDraftOverlay} role="dialog" aria-modal="true">
    <section className={styles.restoreDraftCard}>
      {pendingDraftResolution.kind === "unsupported" ? (
        <>
          <p className={styles.restoreDraftKicker}>Bài làm dở</p>

          <h2 className={styles.restoreDraftTitle}>
            Không thể khôi phục bài làm dở này
          </h2>

          <p className={styles.restoreDraftText}>
            Bản lưu tạm này ở một định dạng cũ mà hệ thống hiện tại không thể
            khôi phục lại đồng hồ một cách an toàn. Bạn có thể bắt đầu một
            bài làm mới.
          </p>

          {pendingDraftSavedAtText && (
            <p className={styles.restoreDraftMeta}>
              Lưu lần cuối: <strong>{pendingDraftSavedAtText}</strong>
            </p>
          )}

          <div className={styles.restoreDraftActions}>
            <button
              type="button"
              className={styles.primaryButton}
              onClick={handleStartFreshFromDraft}
            >
              Bắt đầu bài mới
            </button>
          </div>
        </>
      ) : pendingDraftResolution.kind === "strict-exam-expired" ? (
        <>
          <p className={styles.restoreDraftKicker}>Bài thi đã hết giờ</p>

          <h2 className={styles.restoreDraftTitle}>
            Thời gian làm bài đã kết thúc trong lúc bạn vắng mặt
          </h2>

          <p className={styles.restoreDraftText}>
            Đây là bài thi có tính giờ và đồng hồ đã về 0 trong lúc bạn không
            ở trang này. Bạn có thể nộp các câu trả lời đã lưu để xem kết
            quả, hoặc bắt đầu một bài làm mới.
          </p>

          {pendingDraftSavedAtText && (
            <p className={styles.restoreDraftMeta}>
              Lưu lần cuối: <strong>{pendingDraftSavedAtText}</strong>
            </p>
          )}

          <div className={styles.restoreDraftActions}>
            <button
              type="button"
              className={`${styles.button} ${styles.secondaryButton}`}
              onClick={handleStartFreshFromDraft}
            >
              Bắt đầu lại
            </button>

            <button
              type="button"
              className={styles.primaryButton}
              onClick={handleFinalizeExpiredDraft}
            >
              Nộp bài &amp; xem kết quả
            </button>
          </div>
        </>
      ) : (
        <>
          <p className={styles.restoreDraftKicker}>Bài làm dở</p>

          <h2 className={styles.restoreDraftTitle}>
            Bạn đang có một bài Reading làm dở
          </h2>

          <p className={styles.restoreDraftText}>
            Hệ thống tìm thấy bản lưu tạm của bài này. Bạn muốn tiếp tục bài
            đang làm hay bắt đầu lại từ đầu?
          </p>

          {pendingDraftSavedAtText && (
            <p className={styles.restoreDraftMeta}>
              Lưu lần cuối: <strong>{pendingDraftSavedAtText}</strong>
            </p>
          )}

          {pendingDraft.scopeConfig?.scopeLabel && (
            <p className={styles.restoreDraftMeta}>
              Phạm vi: <strong>{pendingDraft.scopeConfig.scopeLabel}</strong>
            </p>
          )}

          <div className={styles.restoreDraftActions}>
            <button
              type="button"
              className={`${styles.button} ${styles.secondaryButton}`}
              onClick={handleStartFreshFromDraft}
            >
              Bắt đầu lại
            </button>

            <button
              type="button"
              className={styles.primaryButton}
              onClick={handleContinueDraft}
            >
              Tiếp tục bài đang làm
            </button>
          </div>
        </>
      )}
    </section>
  </div>
)}

      <div className={styles.examUtilityBar}>
        <div className={styles.examUtilityLabel}>
          {submitted ? "Review tools" : "Exam tools"}
        </div>

        {attemptMode === "PRACTICE" && !submitted && assistUsage ? (
          <div
            className={styles.hintCostGuide}
            title={`Hint costs — Paragraph Gist ${PARAGRAPH_GIST_COST}, Vocabulary ${TEACHER_LEXICON_HINT_COST}, Sentence Help ${SENTENCE_HELP_COST} credit(s)`}
          >
            <span className={styles.hintCostGuideFull}>
              <span className={styles.hintCostGuideFullLabel}>
                Hint costs
              </span>
              <span className={styles.hintCostGuideItem}>
                💡 Gist {PARAGRAPH_GIST_COST}
              </span>
              <span className={styles.hintCostGuideItem}>
                Aa Vocabulary {TEACHER_LEXICON_HINT_COST}
              </span>
              <span className={styles.hintCostGuideItem}>
                💬 Sentence {SENTENCE_HELP_COST}
              </span>
            </span>
            <span className={styles.hintCostGuideCompact}>Hint costs ⓘ</span>
          </div>
        ) : null}

        <div className={styles.examUtilityActions}>
          <button
            type="button"
            className={`${styles.reviewToolToggleButton} ${styles.iconToolButton}`}
            onClick={handleToggleReviewTheme}
            title={
              reviewTheme === "midnight"
                ? "Switch to paper mode"
                : "Switch to midnight mode"
            }
            aria-label={
              reviewTheme === "midnight"
                ? "Switch to paper mode"
                : "Switch to midnight mode"
            }
          >
            {reviewTheme === "midnight" ? "☀️" : "🌙"}
            <span>{reviewTheme === "midnight" ? "Paper" : "Dark"}</span>
          </button>

          <button
            type="button"
            className={`${styles.reviewToolToggleButton} ${styles.iconToolButton}`}
            onClick={handleDecreaseReadingFontScale}
            title="Decrease text size"
            aria-label="Decrease text size"
          >
            A−
          </button>

          <button
            type="button"
            className={`${styles.reviewToolToggleButton} ${styles.iconToolButton}`}
            onClick={handleIncreaseReadingFontScale}
            title="Increase text size"
            aria-label="Increase text size"
          >
            A+
          </button>


        {attemptMode === "PRACTICE" && !submitted && assistUsage ? (
          <PracticeAssistRail
            pointsRemaining={getPointsRemaining(assistUsage)}
            unlockedHintCount={unlockedHintCount}
            hasAnyHintLocations={hasAnyHintLocations}
            isAssistModeActive={isAssistModeActive}
            onToggleAssistMode={handleToggleAssistMode}
            onPauseAndStudy={handlePauseAndStudy}
          />
        ) : isStudyAssistUnlocked ? (
          <button
            type="button"
            className={`${styles.reviewToolToggleButton} ${styles.iconToolButton}`}
            onClick={() => setIsStudyAssistVisible(true)}
            title="Open Study Assist"
            aria-label="Open Study Assist"
          >
            🧠
            <span>Assist</span>
          </button>
        ) : null}

          

          {submitted && (
            <>
              <button
                type="button"
                className={`${styles.reviewToolToggleButton} ${styles.iconToolButton}`}
                onClick={handleStudyThisLesson}
                title="Open this lesson in Study Mode"
                aria-label="Study this lesson"
              >
                📘
                <span>Study this lesson</span>
              </button>

              <button
                type="button"
                className={`${styles.reviewToolToggleButton} ${styles.iconToolButton}`}
                onClick={handleToggleAttemptHistory}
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
                🕘
                <span>{isAttemptHistoryVisible ? "History" : "History"}</span>
              </button>

              <button
                type="button"
                className={`${styles.reviewToolToggleButton} ${styles.iconToolButton}`}
                onClick={handleToggleReviewSummary}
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
                📊
                <span>{isReviewSummaryVisible ? "Summary" : "Summary"}</span>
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
                isOn={hasSavedAnnotations && showSavedAnnotations}
                onToggle={() =>
                  setShowSavedAnnotations((currentValue) => !currentValue)
                }
                disabled={!hasSavedAnnotations}
                switchAriaLabel={
                  hasSavedAnnotations
                    ? showSavedAnnotations
                      ? "Hide passage highlights and notes"
                      : "Show passage highlights and notes"
                    : "This attempt has no highlights or notes yet"
                }
                switchTitle={
                  hasSavedAnnotations
                    ? showSavedAnnotations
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
            </>
          )}
        </div>
      </div>

      <section
        id="exam-reading-root"
        ref={layoutRef}
        className={styles.layout}
        style={layoutStyle}
      >
<PassagePanel
  paragraphs={activePassageParagraphs}
  activeEvidence={activeEvidence}
  readOnly={submitted}
  savedAnnotations={annotations}
  showSavedAnnotations={submitted ? showSavedAnnotations : true}
  selectedAnnotationId={selectedAnnotationId}
  onSelectAnnotation={submitted ? undefined : handleSelectAnnotation}
  onClearSelectedAnnotation={clearSelectedAnnotation}
  isAssistModeActive={isAssistModeActive}
  pendingHintId={pendingHintId}
  paragraphGistHints={activeParagraphGistHints}
  onSelectParagraphGist={handleSelectParagraphGist}
  onConfirmParagraphGist={handleConfirmParagraphGist}
  sentenceHelpHints={activeSentenceHelpHints}
  onSelectSentenceHelp={handleSelectSentenceHelp}
  onConfirmSentenceHelp={handleConfirmSentenceHelp}
  teacherLexiconHints={activeTeacherLexiconHints}
  onSelectTeacherLexiconHint={handleSelectTeacherLexiconHint}
  onConfirmTeacherLexiconHint={handleConfirmTeacherLexiconHint}
  onCancelPendingHint={handleCancelPendingHint}
  // RD-06 correction pass — attempt integrity (merge blocker fix): Manual
  // Lexicon selections come from a lesson-wide localStorage pool
  // (previous attempts, Study Mode) and must never surface while a
  // learner is actively answering — a Manual Lexicon note is the
  // learner's own vocabulary meaning, not a Teacher hint, and must not be
  // conflated with "Show hint locations" (isAssistModeActive) either.
  // Gating the prop itself to empty pre-submit is the correct boundary:
  // PassagePanel/computeManualLexiconDecorations already do nothing with
  // an empty array, so this fully starves the decoration/click pipeline
  // rather than hiding already-rendered content with CSS.
  //
  // RD-06 UX polish: also requires My Lexicon to be ON — the consolidated
  // control means "OFF" now hides previously-saved marks too, not just
  // new-capture. Evidence's range-ownership priority is untouched either
  // way: when this is empty, Manual Lexicon simply doesn't participate in
  // computeAnnotationDecorations' split at all.
  manualLexiconSelections={
    submitted && isMyLexiconOn ? manualLexicon.selections : []
  }
  onSelectManualLexiconSelection={
    submitted && isMyLexiconOn
      ? ({ selectionId, rect }) => {
          const selection = manualLexicon.selections.find(
            (item) => item.id === selectionId,
          );

          if (selection) manualLexicon.openSelectionPopover(selection, rect);
        }
      : undefined
  }
/>

        <button
          type="button"
          className={styles.resizeDivider}
          onMouseDown={handleDividerMouseDown}
          aria-label="Resize passage and question panels"
        >
          <span />
        </button>


        <div id="question-column-scroll" className={styles.questionColumn}>
  {submitted && isAttemptHistoryVisible && (
    <AttemptHistoryPanel
      attempts={submittedAttempts}
      latestAttemptId={submittedAttempts[0]?.id}
      onClose={() => setIsAttemptHistoryVisible(false)}
      openFromLiveAttempt
    />
  )}

  {submitted && isReviewSummaryVisible && (
    <ReviewSummaryBar
      questions={activeQuestions}
      answers={answers}
      onJumpToQuestion={handleJumpToQuestionFromSummary}
      onClose={() => setIsReviewSummaryVisible(false)}
    />
  )}

  <QuestionPanel
    questions={activePassageQuestions}
    questionGroups={activePassageQuestionGroups}
    answers={answers}
    submitted={submitted}
    activeQuestionId={activeQuestionId}
    activeEvidence={activeEvidence}
    onAnswerChange={handleAnswerChange}
    onToggleEvidence={handleToggleEvidence}
    onJumpToQuestionFromSummary={handleJumpToQuestionFromSummary}
    annotations={annotations}
    selectedAnnotationId={selectedAnnotationId}
    onSelectAnnotation={submitted ? undefined : handleSelectAnnotation}
    showQuestionTypeGuidance={showQuestionTypeGuidance}
    languageHelp={questionLanguageHelpContext}
  />
</div>
      </section>

      <StudyAssistDrawer
        lessonId={lesson.testId}
        isOpen={isStudyAssistVisible}
        onClose={() => setIsStudyAssistVisible(false)}
        submitted={submitted}
        attemptMode={attemptMode}
        scopeLabel={scopeConfig.scopeLabel}
        activePassageNumber={studyAssistActivePassageNumber}
        passageMapItems={activeStudyAssistPassageMapItems}
        lexiconEntries={activeStudyAssistLexiconEntries}
        sentenceBreakdowns={activeStudyAssistSentenceBreakdowns}
        mistakeLinkedLexiconEntries={
          resolvedStudyAssist.mistakeLinkedLexiconEntries
        }
        answerCriticalLexiconEntries={
          resolvedStudyAssist.answerCriticalLexiconEntries
        }
        onStudyParagraph={handleStudyParagraph}
      />

<SelectionToolbar
  lessonId={lesson.testId}
  disabled={submitted}
  onCreateAnnotation={(annotation) => {
    setAnnotations((current) =>
      addAnnotationWithOverlapResolution(
        current,
        annotation,
        activeParagraphs,
      ),
    );
  }}
/>

{submitted && (
  <ReviewVocabularySelection
    lessonId={lesson.testId}
    rootId="exam-reading-root"
    paragraphs={activePassageParagraphs}
    isCaptureModeOn={isMyLexiconOn}
    manualLexicon={manualLexicon}
  />
)}


{!submitted && selectedAnnotation && annotationToolbarPosition && (
  <div
    className={styles.annotationEditBubble}
    style={annotationToolbarStyle}
    role="dialog"
    aria-label="Annotation controls"
  >
    <div className={styles.annotationEditColorGroup}>
      {(["yellow", "green", "blue", "pink"] as const).map((color) => (
        <button
          key={color}
          type="button"
          className={`${styles.annotationEditColorButton} ${
            selectedAnnotation.color === color
              ? styles.annotationEditColorButtonActive
              : ""
          } ${styles[`annotationEditColorButton${color[0].toUpperCase()}${color.slice(1)}`]}`}
          onClick={() => handleChangeSelectedAnnotationColor(color)}
          aria-label={`Change annotation color to ${color}`}
          title={`Change color to ${color}`}
        />
      ))}
    </div>

    <button
      type="button"
      className={styles.annotationEditActionButton}
      onClick={handleOpenEditSelectedNote}
    >
      {selectedAnnotation.type === "NOTE" ? "Edit note" : "Add note"}
    </button>

{selectedAnnotation.type === "NOTE" && (
  <button
    type="button"
    className={styles.annotationEditActionButton}
    onClick={() => {
      setAnnotations((current) =>
        removeNoteFromAnnotation(current, selectedAnnotation.id),
      );

      clearSelectedAnnotation();
    }}
  >
    Remove note
  </button>
)}

    <button
      type="button"
      className={styles.annotationEditDeleteButton}
      onClick={handleDeleteSelectedAnnotation}
    >
      Delete
    </button>

    <button
      type="button"
      className={styles.annotationEditCloseButton}
      onClick={clearSelectedAnnotation}
      aria-label="Close annotation controls"
      title="Close"
    >
      ×
    </button>
  </div>
)}

      <QuestionNavigator
        items={submitted ? activeNavigatorItems : activePassageNavigatorItems}
        passageGroups={navigatorPassageGroups}
        activePassageNumber={activePassageNumber}
        onSelectPassage={handleSelectPassage}
        answers={answers}
        submitted={submitted}
        activeQuestionId={activeQuestionId}
        correctAnswers={correctAnswers}
        onJumpToQuestion={handleJumpToQuestion}
      />

      <NoteDrawer
  isOpen={Boolean(editingAnnotation)}
  selectedText={editingAnnotation?.selectedText ?? ""}
  noteValue={editingNoteValue}
  canRemoveNote={editingAnnotation?.type === "NOTE"}
  onNoteChange={setEditingNoteValue}
  onSave={handleSaveEditedNote}
  onRemoveNote={handleRemoveEditedNote}
  onClose={handleCloseEditNote}
/>

      <ScoreRevealOverlay
        isOpen={isScoreRevealOpen}
        correct={reviewSummary.correct}
        total={reviewSummary.total}
        onClose={() => setIsScoreRevealOpen(false)}
      />
    </main>
  );
}
