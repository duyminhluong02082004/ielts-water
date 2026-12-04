"use client";

import { resumeStartTimes } from "../../lib/reading-exam/resumeStartTimes";
import { syncReadingAttemptOutcome } from "../../lib/reading/syncReadingAttempt";
import { markAccountSaveFailed } from "../../lib/content/accountSaveNotice";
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
  findContainingTeacherLexiconCandidate,
  getParagraphGistHintId,
  getPointsRemaining,
  getQuestionLanguageHelpBundleCeiling,
  getQuestionLanguageHelpBundleCost,
  getQuestionLanguageHelpUnitCost,
  getQuickTranslateHintId,
  getSentenceHelpHintId,
  getTeacherLexiconHintId,
  getTeacherLexiconStaticCandidates,
  hasRevealedHint,
  isParagraphGistHintId,
  isSentenceHelpHintId,
  isTeacherLexiconHintId,
  PARAGRAPH_GIST_COST,
  QUICK_TRANSLATE_COST,
  SENTENCE_HELP_COST,
  spendPoints,
  spendPointsForPool,
  TEACHER_LEXICON_HINT_COST,
  type TeacherLexiconHint,
} from "../../lib/reading-exam/practiceAssistEconomy";
import { requestQuickTranslate } from "../../lib/reading-exam/quickTranslateClient";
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
import { SelectionToolbar, type SelectionMeta } from "./SelectionToolbar";
import { PassageLayerControl } from "./PassageLayerControl";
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

import { NoteDrawer } from "./NoteDrawer";
import { PracticeAssistRail } from "./PracticeAssistRail";
import {
  getReadingStudyData,
  resolveReadingStudyScope,
} from "../../lib/reading-study/readingStudyResolver";

import {
  buildReadingAttemptResponses,
  calculateReadingScore,
  getReadingBandEstimate,
} from "../../lib/reading-exam/scoring";
import {
  resolveSentenceBreakdownTarget,
  splitParagraphSentences,
  normalizeSentenceAnchor,
} from "../../lib/reading/sentenceBreakdownIntegrity";
import { areReadingAnswersEquivalent } from "../../lib/reading/answerScoring";
import { canonicalizeReadingMultiSelectAnswers } from "../../lib/reading/multiSelectScoring";
import {
  listSavedLexiconItemsByLesson,
  removeSavedLexiconItem,
  upsertSavedLexiconItem,
} from "../../storage/reading-study/vocabPackStorage";
import {
  addManualLexiconSelection,
  listManualLexiconSelectionsByLesson,
} from "../../storage/reading-study/manualLexiconStorage";
import {
  isPassageManualLexiconSelection,
  type PassageManualLexiconSelection,
} from "../../types/readingStudy.types";
import {
  PracticeVocabularyAssist,
  type QuickTranslateViewState,
} from "./PracticeVocabularyAssist";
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

// RD-21A: the resolved passage selection SelectionToolbar's own mouseup
// listener already captured (see onSelectionResolved below) — the ONE
// listener for passage text selection; this is read-only state derived
// from it, never a second competing listener. Only PASSAGE-scope
// selections are kept; question-side selections are out of RD-21A's scope
// and clear this to null.
type PracticeVocabSelection = {
  paragraphId: string;
  selectedText: string;
  startOffset: number;
  endOffset: number;
  rect: DOMRect;
};

const [practiceVocabSelection, setPracticeVocabSelection] =
  useState<PracticeVocabSelection | null>(null);

// RD-21A: entryIds already saved to My Lexicon for this lesson, mirroring
// attempts/[attemptId]/page.tsx's savedLexiconEntryIds exactly (same
// listSavedLexiconItemsByLesson/upsertSavedLexiconItem/
// removeSavedLexiconItem canonical storage) so Practice's save affordance
// reads/writes the identical destination Review and /vocabulary already
// use — no second, Practice-specific vocabulary store.
const [savedLexiconEntryIds, setSavedLexiconEntryIds] = useState<
  Set<string>
>(() => new Set(listSavedLexiconItemsByLesson(lesson.testId).map((item) => item.entryId)));

function refreshSavedLexiconEntryIds() {
  setSavedLexiconEntryIds(
    new Set(
      listSavedLexiconItemsByLesson(lesson.testId).map((item) => item.entryId),
    ),
  );
}

// RD-22B: this lesson's already-saved Quick Translate occurrences —
// PassageManualLexiconSelection records with source "QUICK_TRANSLATE",
// same canonical storage as Manual Selections (no new store). Read
// separately from savedLexiconEntryIds because "is this exact occurrence
// already saved" must be looked up by LOCATION (paragraphId/offsets)
// before a save has happened and an id even exists — savedLexiconEntryIds
// alone can't answer that.
function loadQuickTranslateSelections(): PassageManualLexiconSelection[] {
  return listManualLexiconSelectionsByLesson(lesson.testId).filter(
    (selection): selection is PassageManualLexiconSelection =>
      isPassageManualLexiconSelection(selection) &&
      selection.source === "QUICK_TRANSLATE",
  );
}

const [quickTranslateSelections, setQuickTranslateSelections] = useState<
  PassageManualLexiconSelection[]
>(() => loadQuickTranslateSelections());

function refreshQuickTranslateSelections() {
  setQuickTranslateSelections(loadQuickTranslateSelections());
}

// RD-22B: per-hint-id Quick Translate result/status. In-memory only
// (component state, never persisted to the attempt draft) — reopening the
// SAME contextual reveal within this session reuses the cached
// translatedText below with no second provider call; a hard reload loses
// this cache and would re-call the provider on reopen, but never
// re-charges a credit (spendPoints is idempotent by hintId — see
// performQuickTranslateReveal). ReadingAttemptDraft has no existing field
// for transient per-hint results, and adding one would be new persisted
// state for what is, by design, disposable — so this stays local state,
// not a new storage key.
const [quickTranslateByHintId, setQuickTranslateByHintId] = useState<
  Record<string, QuickTranslateViewState>
>({});

// Guards against a hint id being revealed twice in flight at once (e.g. a
// double click before the first request's loading state has rendered).
const quickTranslateInFlightRef = useRef<Set<string>>(new Set());

// RD-21A: a selection that resolves to an authored Teacher Lexicon entry
// is saved through this SAME canonical path Review's
// handleToggleSaveLexiconEntry already uses (LexiconEntry ->
// SavedLexiconItem, keyed by entryId) — never manufactured as a
// ManualLexiconSelection just because the learner discovered the entry via
// selection rather than clicking its decorated span.
function handleToggleSavePracticeTeacherLexiconHint(hint: TeacherLexiconHint) {
  if (savedLexiconEntryIds.has(hint.entryId)) {
    removeSavedLexiconItem({ entryId: hint.entryId, lessonId: lesson.testId });
  } else {
    upsertSavedLexiconItem({ entryId: hint.entryId, lessonId: lesson.testId });
  }

  refreshSavedLexiconEntryIds();
}

function handlePracticeSelectionResolved(meta: SelectionMeta) {
  if (meta.target.scope !== "PASSAGE") {
    setPracticeVocabSelection(null);
    return;
  }

  setPracticeVocabSelection({
    paragraphId: meta.target.paragraphId,
    selectedText: meta.selectedText,
    startOffset: meta.startOffset,
    endOffset: meta.endOffset,
    rect: meta.rect,
  });
}

function handlePracticeSelectionCleared() {
  setPracticeVocabSelection(null);
}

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
// The learner's REAL first start. `attemptStartedAtRef` is also what the countdown is computed from, and a resumed
// Practice run rewrites it to a synthetic "now minus time used"; the server (and a hide's 24 h window) must only
// ever see this one.
const originalStartedAtRef = useRef(attemptStartedAtRef.current);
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
  setIsTimerChipCollapsed(false);
  // Cleared (not set true) here — the draft-discovery effect below
  // re-runs against the new scope/mode (its currentDraftKeyParams
  // dependency changes) and decides for itself whether this is fresh.
  setIsFreshAttemptEntry(false);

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

  attemptStartedAtRef.current = new Date().toISOString();

  originalStartedAtRef.current = attemptStartedAtRef.current;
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
      originalStartedAt: originalStartedAtRef.current,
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
// Still needed by saveSubmittedAttempt below — this route's own inline
// Review UI (which used to also read the array back via
// loadSubmittedAttempts/submittedAttempts) is gone; the canonical Review
// route (attempts/[attemptId]) is the only place that reads this array
// back for display now.
const attemptsStorageKey = `ielts-water-reading-attempts-${lesson.testId}`;

const [reviewTheme, setReviewTheme] = useState<"paper" | "midnight">("paper");
const [readingFontScale, setReadingFontScale] = useState(1);

// Contextual timer rail chip (Batch 2 toolbar-integration correction):
// purely a display preference for THIS attempt — never persisted (a new
// attempt always starts expanded) and never a second source of timer
// truth. The chip itself reads the same `timerText`/`shouldUseTimer`
// already computed below and passed to ExamTopBar; this only toggles how
// much of that same text is shown.
const [isTimerChipCollapsed, setIsTimerChipCollapsed] = useState(false);

// Whether ExamTopBar's own #exam-original-timer is currently intersecting
// the viewport — the rail chip exists only while this is false. Starts
// true (matches real initial layout: the header is on-screen at mount)
// so the chip never flashes in before the observer's first callback
// confirms otherwise.
const [isOriginalTimerVisible, setIsOriginalTimerVisible] = useState(true);

// Fresh-attempt entry transition (Batch 2 correction): sets to true only
// from the specific lifecycle branches that mean "genuinely fresh, no
// resume prompt involved" — see the draft-discovery effect and
// handleStartFreshFromDraft below. Never set from handleContinueDraft or
// handleFinalizeExpiredDraft. Purely in-memory, reset per mount/route
// change — no localStorage/sessionStorage "have I shown this" flag.
const [isFreshAttemptEntry, setIsFreshAttemptEntry] = useState(false);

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

useEffect(() => {
  const parsedDraft = loadReadingAttemptDraft(currentDraftKeyParams);

  if (!parsedDraft) {
    // Genuinely fresh: no draft ever existed for this lesson/mode/scope.
    hasLoadedDraftRef.current = true;
    setIsFreshAttemptEntry(true);
    return;
  }

  if (!hasDraftProgressFromDraft(parsedDraft)) {
    // A draft file exists but carries no real progress (e.g. only a
    // timer ever started) — equally fresh from the learner's
    // perspective; nothing to resume, no prompt will ever show.
    clearReadingAttemptDraft(currentDraftKeyParams);
    hasLoadedDraftRef.current = true;
    setIsFreshAttemptEntry(true);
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

// Tracks whether ExamTopBar's #exam-original-timer is on-screen — the
// floating timer bubble's only visibility signal (see its render
// condition above). No second timing source: this observer never reads
// or computes a countdown, only whether the existing element with the
// existing timerText is currently in view. Re-observes whenever the
// timer stops being relevant (submitted, or an untimed attempt) so the
// bubble correctly disappears rather than being left stuck.
useEffect(() => {
  if (!shouldUseTimer || submitted) {
    // Deferred, same pattern used elsewhere in this file, to avoid
    // calling setState synchronously within the effect body.
    const timeoutId = window.setTimeout(() => {
      setIsOriginalTimerVisible(true);
    }, 0);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }

  const target = document.getElementById("exam-original-timer");

  if (!target || typeof IntersectionObserver === "undefined") return;

  const observer = new IntersectionObserver(
    ([entry]) => setIsOriginalTimerVisible(entry.isIntersecting),
    { threshold: 0 },
  );

  observer.observe(target);

  return () => {
    observer.disconnect();
  };
}, [shouldUseTimer, submitted]);

// Fresh-attempt entry transition (Batch 2 correction): render at the
// natural top of the page, give the learner a brief orientation window,
// then smoothly bring the working area (passage + questions) into view.
// Only ever runs when isFreshAttemptEntry was set true by a genuinely
// fresh-start code path (see its declaration above) — never on resume.
// Desktop/laptop only: a corresponding mobile scroll cue was explicitly
// deferred (owner wants to see the corrected navigator layout on mobile
// first), so this checks the same 980px breakpoint the rest of the
// mobile layout already switches on rather than introducing a new one.
useEffect(() => {
  if (!isFreshAttemptEntry) return;

  const prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  const isDesktopViewport = window.matchMedia("(min-width: 981px)").matches;

  if (prefersReducedMotion || !isDesktopViewport) {
    // Reduced motion: skip the automatic viewport move entirely rather
    // than substitute an instant jump — an unrequested viewport change
    // is still a viewport change. The working area is already reachable
    // through ordinary scrolling and the fixed navigator regardless.
    // Mobile: deferred, not yet in scope (see comment above).
    setIsFreshAttemptEntry(false);
    return;
  }

  let cancelled = false;
  let rafId = 0;

  const timeoutId = window.setTimeout(() => {
    function waitForLayoutStable(attemptsLeft: number) {
      if (cancelled) return;

      const target = document.getElementById("exam-reading-root");

      // Real readiness check, not just "the timer fired": confirms the
      // target has actually taken up layout space before scrolling to
      // it, rather than assuming ~850ms was always enough.
      if (target && target.getBoundingClientRect().height > 0) {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
        setIsFreshAttemptEntry(false);
        return;
      }

      if (attemptsLeft <= 0) {
        setIsFreshAttemptEntry(false);
        return;
      }

      rafId = window.requestAnimationFrame(() =>
        waitForLayoutStable(attemptsLeft - 1),
      );
    }

    waitForLayoutStable(10);
  }, 850);

  return () => {
    cancelled = true;
    window.clearTimeout(timeoutId);

    if (rafId) {
      window.cancelAnimationFrame(rafId);
    }
  };
}, [isFreshAttemptEntry]);

const correctAnswers = Object.fromEntries(
  activeQuestions.map((question) => [
    question.id,
    question.correctAnswer,
  ]),
);


const studyAssistAttempt = useMemo(() => {
  if (!submitted) return null;

  const judgedAnswers = canonicalizeReadingMultiSelectAnswers(
    activeQuestions,
    activeQuestionGroups,
    answers,
  );

  return {
    id: `study-assist-${lesson.testId}`,
    responses: activeQuestions.map((question) => ({
      questionId: question.id,
      isCorrect: isStudyAssistAnswerCorrect({
        userAnswer: judgedAnswers[question.id],
        correctAnswer: question.correctAnswer,
      }),
    })),
  };
}, [activeQuestions, activeQuestionGroups, answers, lesson.testId, submitted]);

const resolvedStudyAssist = useMemo(
  () =>
    resolveReadingStudyScope({
      lesson,
      scopeConfig,
      attempt: studyAssistAttempt,
    }),
  [lesson, scopeConfig, studyAssistAttempt],
);

// Question-Type Guidance (Task 09, Layer 1) mode policy: hidden only in
// pre-submit Strict Exam, for exam realism — free everywhere else
// (Practice, Study, and any submitted state, including a submitted EXAM
// attempt). A standalone policy — Question-Type Guidance is never charged
// and has its own, simpler gate than the Practice Assist Credits hints
// (see the Task 09 final report's mode-policy matrix).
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
// PRACTICE), so both are free by the same wallet-absence logic Practice
// Assist Credits hints already use; Language Help follows the same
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
        // RD-21A: populated for Practice now too (previously undefined at
        // every Practice call site — see this field's own doc comment in
        // practiceAssistEconomy.ts) so PassagePanel's existing, previously
        // dormant Save button activates for the decorated-span path, and
        // PracticeVocabularyAssist's selection-driven path below can show
        // the same saved state.
        isSavedToMyLexicon: savedLexiconEntryIds.has(candidate.entryId),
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
  savedLexiconEntryIds,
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

// RD-21A: resolves the current selection against Teacher Lexicon, purely
// as a read (no spend, no revealedHintIds write — that only ever happens
// inside handleConfirmTeacherLexiconHint above, triggered by the
// learner's explicit "Reveal" click in PracticeVocabularyAssist, never by
// selecting). Two questions, in order:
//
// 1. Is this selection "vocabulary-sized"? Reuses splitParagraphSentences
//    — the one canonical definition of "what sentences exist in this
//    paragraph" already shared with Sentence Help/Sentence Breakdown —
//    rather than an arbitrary word-count threshold: a selection that
//    spans more than one sentence, or that exactly equals one whole
//    sentence, is left alone (conceptually Sentence Help's/Paragraph
//    Gist's territory); only a genuine sub-sentence span is eligible.
// 2. Does it match an authored Teacher Lexicon entry? Occurrence-aware
//    first — is the selection CONTAINED inside (not merely overlapping)
//    one of this paragraph's already validated, character-anchored
//    TeacherLexiconStaticCandidate.spans (see
//    findContainingTeacherLexiconCandidate) — falling back to a
//    same-paragraph normalizedText equality check only when no span
//    contains it, so an inflected/variant occurrence authored elsewhere is
//    never confused with a different one. A selection extending past a
//    span's boundary (extra words, or only partial overlap) must fall
//    through to Quick Translate instead — see that function's own comment
//    for why plain overlap is the wrong test and how ties between several
//    containing entries are broken.
const practiceVocabMatch = useMemo(():
  | { eligible: false }
  | { eligible: true; hint: TeacherLexiconHint | null; contextSentence: string }
  | null => {
  if (
    !isAssistModeActive ||
    !practiceVocabSelection ||
    attemptMode !== "PRACTICE" ||
    submitted ||
    !assistUsage
  ) {
    return null;
  }

  const { paragraphId, startOffset, endOffset, selectedText } =
    practiceVocabSelection;
  const paragraph = activePassageParagraphs.find(
    (item) => item.id === paragraphId,
  );

  if (!paragraph) return null;

  const sentences = splitParagraphSentences(paragraph.text);
  const sentenceSpans: { start: number; end: number; text: string }[] = [];
  let cursor = 0;

  for (const sentence of sentences) {
    const start = paragraph.text.indexOf(sentence, cursor);

    if (start === -1) continue;

    const end = start + sentence.length;

    sentenceSpans.push({ start, end, text: sentence });
    cursor = end;
  }

  const overlappingSentences = sentenceSpans.filter(
    (span) => startOffset < span.end && endOffset > span.start,
  );

  if (overlappingSentences.length !== 1) {
    // Selection spans more than one sentence (or resolved to none) —
    // never vocabulary-sized.
    return { eligible: false };
  }

  const [containingSentence] = overlappingSentences;
  const isWholeSentenceSelection =
    normalizeSentenceAnchor(selectedText) ===
    normalizeSentenceAnchor(containingSentence.text);

  if (isWholeSentenceSelection) {
    // A whole-sentence selection routes conceptually to Sentence Help,
    // never hijacked here.
    return { eligible: false };
  }

  const paragraphCandidates = activePassageTeacherLexiconCandidates.filter(
    (candidate) => candidate.paragraphId === paragraphId,
  );

  const spanMatch = findContainingTeacherLexiconCandidate(paragraphCandidates, {
    startOffset,
    endOffset,
    paragraphText: paragraph.text,
  });

  const normalizedSelection = normalizeSentenceAnchor(selectedText);
  const fallbackMatch = spanMatch
    ? undefined
    : paragraphCandidates.find((candidate) => {
        const entry = teacherLexiconEntryById.get(candidate.entryId);

        if (!entry) return false;

        return (
          normalizeSentenceAnchor(entry.normalizedText || entry.text) ===
          normalizedSelection
        );
      });

  const matchedEntryId = spanMatch?.entryId ?? fallbackMatch?.entryId ?? null;

  if (!matchedEntryId) {
    // RD-22B: no Teacher Lexicon match — containingSentence.text is the
    // context Quick Translate needs (RD-21A already computed it above for
    // eligibility; this is the one place it gets surfaced past this
    // useMemo, since it was previously discarded).
    return { eligible: true, hint: null, contextSentence: containingSentence.text };
  }

  const hintId = getTeacherLexiconHintId(matchedEntryId);
  const hint =
    activeTeacherLexiconHints?.find((item) => item.id === hintId) ?? null;

  return { eligible: true, hint, contextSentence: containingSentence.text };
}, [
  isAssistModeActive,
  practiceVocabSelection,
  attemptMode,
  submitted,
  assistUsage,
  activePassageParagraphs,
  activePassageTeacherLexiconCandidates,
  teacherLexiconEntryById,
  activeTeacherLexiconHints,
]);

// RD-21A: undefined => don't render PracticeVocabularyAssist at all (not
// eligible — whole/multi-sentence selection, or nothing selected); null
// => render it in the honest "no match" state; a hint => render it
// revealed-or-not per hint.isRevealed. Kept as a plain narrowed value
// (not read via practiceVocabMatch?.eligible directly in JSX) so the
// discriminated union narrows cleanly for TypeScript at the render site.
const practiceVocabPopoverHint =
  practiceVocabMatch?.eligible === true
    ? practiceVocabMatch.hint
    : undefined;

// RD-22B: only meaningful when there is no Teacher Lexicon match
// (practiceVocabPopoverHint === null) — undefined otherwise, which is what
// gates every one of the derived values below to "Quick Translate is not
// in play right now".
const practiceVocabQuickTranslateContextSentence =
  practiceVocabMatch?.eligible === true && practiceVocabMatch.hint === null
    ? practiceVocabMatch.contextSentence
    : undefined;

const practiceVocabQuickTranslateHintId =
  practiceVocabSelection && practiceVocabQuickTranslateContextSentence !== undefined
    ? getQuickTranslateHintId({
        paragraphId: practiceVocabSelection.paragraphId,
        startOffset: practiceVocabSelection.startOffset,
        endOffset: practiceVocabSelection.endOffset,
      })
    : null;

const practiceVocabQuickTranslateSavedSelection =
  practiceVocabSelection && practiceVocabQuickTranslateContextSentence !== undefined
    ? quickTranslateSelections.find(
        (selection) =>
          selection.paragraphId === practiceVocabSelection.paragraphId &&
          selection.startOffset === practiceVocabSelection.startOffset &&
          selection.endOffset === practiceVocabSelection.endOffset,
      )
    : undefined;

const practiceVocabQuickTranslateState: QuickTranslateViewState =
  (practiceVocabQuickTranslateHintId &&
    quickTranslateByHintId[practiceVocabQuickTranslateHintId]) || { status: "idle" };

// Already-revealed hints must never show as "insufficient credits" just
// because the wallet has since been spent elsewhere — reopening a reveal
// is always free (see performQuickTranslateReveal's own idempotent-spend
// guard), so affordability only actually gates a NEW reveal.
const practiceVocabQuickTranslateCanAfford =
  practiceVocabQuickTranslateHintId && assistUsage
    ? hasRevealedHint(assistUsage, practiceVocabQuickTranslateHintId) ||
      canAffordHint(assistUsage, QUICK_TRANSLATE_COST)
    : false;

// The actual reveal: check-affordability-then-call-provider, exactly once
// per hint id per in-flight request. Takes explicit params (not "the
// current selection") since its async provider call may resolve after the
// learner has selected something else or closed the popover — writes are
// always keyed by hintId, never by "what's currently open".
async function performQuickTranslateReveal({
  hintId,
  text,
  context,
}: {
  hintId: string;
  text: string;
  context: string;
}) {
  if (quickTranslateInFlightRef.current.has(hintId)) return;

  const cached = quickTranslateByHintId[hintId];
  if (cached?.status === "success") return;

  if (!assistUsage) return;

  const alreadyRevealed = hasRevealedHint(assistUsage, hintId);
  if (!alreadyRevealed && !canAffordHint(assistUsage, QUICK_TRANSLATE_COST)) {
    // Insufficient credits — never call the provider.
    return;
  }

  quickTranslateInFlightRef.current.add(hintId);
  setQuickTranslateByHintId((previous) => ({
    ...previous,
    [hintId]: { status: "loading" },
  }));

  const result = await requestQuickTranslate({ text, context });

  quickTranslateInFlightRef.current.delete(hintId);

  if (!result.ok) {
    // Failure: no reveal record, no credit spend, no Save action — the
    // hint id is never added to revealedHintIds and spendPoints is never
    // called.
    setQuickTranslateByHintId((previous) => ({
      ...previous,
      [hintId]: { status: "error" },
    }));
    return;
  }

  setQuickTranslateByHintId((previous) => ({
    ...previous,
    [hintId]: { status: "success", translatedText: result.translatedText },
  }));

  setAssistUsage((previous) => {
    if (!previous) return previous;
    if (!hasRevealedHint(previous, hintId) && !canAffordHint(previous, QUICK_TRANSLATE_COST)) {
      return previous;
    }

    return spendPoints(previous, hintId, QUICK_TRANSLATE_COST);
  });
}

function handleQuickTranslateReveal() {
  if (
    !practiceVocabSelection ||
    !practiceVocabQuickTranslateHintId ||
    practiceVocabQuickTranslateContextSentence === undefined
  ) {
    return;
  }

  void performQuickTranslateReveal({
    hintId: practiceVocabQuickTranslateHintId,
    text: practiceVocabSelection.selectedText,
    context: practiceVocabQuickTranslateContextSentence,
  });
}

// RD-22B: one-click Save to My Lexicon for a successful Quick Translate
// result — reuses the exact canonical path (addManualLexiconSelection +
// upsertSavedLexiconItem) RD-06's Manual Selections already established,
// with source "QUICK_TRANSLATE" as the only difference. Checks for an
// existing selection at this exact occurrence first (same paragraphId +
// offsets) so reopening an already-saved reveal never creates a duplicate.
function handleSaveQuickTranslateResult() {
  if (
    !practiceVocabSelection ||
    !practiceVocabQuickTranslateHintId ||
    practiceVocabQuickTranslateContextSentence === undefined
  ) {
    return;
  }

  const state = quickTranslateByHintId[practiceVocabQuickTranslateHintId];
  if (!state || state.status !== "success") return;

  if (practiceVocabQuickTranslateSavedSelection) return;

  const paragraphIndex = activePassageParagraphs.findIndex(
    (item) => item.id === practiceVocabSelection.paragraphId,
  );
  const paragraph = activePassageParagraphs[paragraphIndex];
  if (!paragraph) return;

  const selection = addManualLexiconSelection({
    lessonId: lesson.testId,
    source: "QUICK_TRANSLATE",
    passageNumber: getParagraphPassageNumber(paragraph, paragraphIndex),
    paragraphId: practiceVocabSelection.paragraphId,
    selectedText: practiceVocabSelection.selectedText,
    contextSentence: practiceVocabQuickTranslateContextSentence,
    translatedText: state.translatedText,
    startOffset: practiceVocabSelection.startOffset,
    endOffset: practiceVocabSelection.endOffset,
  });

  upsertSavedLexiconItem({ entryId: selection.id, lessonId: lesson.testId });

  refreshQuickTranslateSelections();
  refreshSavedLexiconEntryIds();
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

// RD-16: Hide -> Show no longer preserves exactly what was expanded before
// Hide. OFF -> ON rebuilds all three expanded Sets from scratch out of the
// currently persisted revealedHintIds, so every already-unlocked hint
// (including one the learner manually collapsed before Hide, or one
// unlocked in a resumed draft) comes back expanded. ON -> OFF is untouched
// — it only flips the visibility gate; nothing needs clearing since Show
// always rebuilds the Sets from entitlement rather than trusting whatever
// they still contain. assistUsage itself (the entitlement/credits) is never
// read here for anything but enumeration — this never charges or revokes.
function handleToggleAssistMode() {
  setIsAssistModeActive((previous) => {
    const next = !previous;

    if (next && assistUsage) {
      const revealedIds = assistUsage.revealedHintIds;

      setExpandedGistIds(new Set(revealedIds.filter(isParagraphGistHintId)));
      setExpandedSentenceHelpIds(
        new Set(revealedIds.filter(isSentenceHelpHintId)),
      );
      setExpandedTeacherLexiconIds(
        new Set(revealedIds.filter(isTeacherLexiconHintId)),
      );
    }

    return next;
  });
}

// RD-16: paragraph-scoped "Collapse help". Collapses every currently
// expanded Gist/Sentence Help/Teacher Lexicon item belonging to ONE
// paragraph, using each hint's own paragraphId — never touches
// assistUsage/revealedHintIds (entitlement/credits), pendingHintId, or
// isAssistModeActive, and never reaches into any other paragraph's ids.
// Paragraph Gist has at most one entry per paragraph (getParagraphGistHintId
// is keyed 1:1 on paragraphId), so it's removed directly rather than
// filtered from a list.
function handleCollapseParagraphHelp(paragraphId: string) {
  const gistHintId = getParagraphGistHintId(paragraphId);

  setExpandedGistIds((previous) => {
    if (!previous.has(gistHintId)) return previous;

    const next = new Set(previous);
    next.delete(gistHintId);
    return next;
  });

  const sentenceHintIdsInParagraph = new Set(
    (activeSentenceHelpHints ?? [])
      .filter((hint) => hint.paragraphId === paragraphId)
      .map((hint) => hint.id),
  );

  setExpandedSentenceHelpIds((previous) => {
    if (![...sentenceHintIdsInParagraph].some((id) => previous.has(id))) {
      return previous;
    }

    const next = new Set(previous);
    sentenceHintIdsInParagraph.forEach((id) => next.delete(id));
    return next;
  });

  const teacherLexiconHintIdsInParagraph = new Set(
    (activeTeacherLexiconHints ?? [])
      .filter((hint) => hint.paragraphId === paragraphId)
      .map((hint) => hint.id),
  );

  setExpandedTeacherLexiconIds((previous) => {
    if (![...teacherLexiconHintIdsInParagraph].some((id) => previous.has(id))) {
      return previous;
    }

    const next = new Set(previous);
    teacherLexiconHintIdsInParagraph.forEach((id) => next.delete(id));
    return next;
  });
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
  originalStartedAt: originalStartedAtRef.current,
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
  originalStartedAtRef.current = resumeStartTimes(
    { startedAt: resolution.startedAt, originalStartedAt: draft.originalStartedAt },
    null,
    Date.now(),
  ).originalStartedAt;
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

    const resumed = resumeStartTimes(
      pendingDraft,
      { durationSeconds: timerConfig.durationSeconds, remainingSeconds },
      Date.now(),
    );

    attemptStartedAtRef.current = resumed.timerStartedAt;
    originalStartedAtRef.current = resumed.originalStartedAt;
    setTimerConfig(timerConfig);
  } else {
    // strict-exam-active or untimed: keep the real original start time —
    // an active Strict Exam keeps counting on true wall-clock time.
    const resumed = resumeStartTimes(pendingDraft, null, Date.now());

    attemptStartedAtRef.current = resumed.timerStartedAt;
    originalStartedAtRef.current = resumed.originalStartedAt;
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

  attemptStartedAtRef.current = new Date().toISOString();

  originalStartedAtRef.current = attemptStartedAtRef.current;
  hasRestoredDraftScopeRef.current = false;
  hasLoadedDraftRef.current = true;
  setIsFreshAttemptEntry(true);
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

// Same leave-guard as Home — one step back is still leaving an unsubmitted
// attempt — but returns to wherever the learner actually came from (the
// lesson start page, most of the time) rather than always jumping to /.
function handleGoBack() {
  if (!confirmLeaveCurrentAttempt()) return;

  router.back();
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
    groups: activeQuestionGroups,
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
    startedAt: originalStartedAtRef.current,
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
  // RD-01: also copy it to the learner's account (Progress, streak, AI
  // explanations). Fire-and-forget and idempotent — the browser copy above
  // is still what Review renders, so a failure here changes nothing.
  void syncReadingAttemptOutcome(submittedAttempt).then((outcome) => {
    if (outcome === "failed") markAccountSaveFailed("READING", submittedAttempt.id);
  });

  // Annotations freeze at submit (Task 09): any in-flight annotation edit
  // UI must not carry across the submitted boundary, since every edit
  // handler above now no-ops once `submitted` is true anyway.
  clearSelectedAnnotation();
  setEditingAnnotationId(null);
  setEditingNoteValue("");

  setSubmitted(true);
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

  // Only the countdown restarts here; the learner's real first start (originalStartedAtRef) is not touched.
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
  setAnnotations([]);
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

  originalStartedAtRef.current = attemptStartedAtRef.current;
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

  window.requestAnimationFrame(() => {
    // RD-10: resolve by DOM presence, not by `submitted` — the exact
    // question-{id} anchor exists pre-submit for some group types (owned by
    // the inline blank) and post-submit for others (owned by the review
    // card), so trying it first and falling back to the group's targetId
    // only when it's actually absent stays correct across both phases and
    // every group type, without the caller needing to know which owns it.
    const exactTargetElement = item.highlightQuestionId
      ? document.getElementById(`question-${item.highlightQuestionId}`)
      : null;

    const targetQuestionElement =
      exactTargetElement ?? document.getElementById(item.targetId);
    const resolvedTargetId = exactTargetElement
      ? exactTargetElement.id
      : item.targetId;

    if (!questionsScrollArea || !targetQuestionElement) {
      console.warn("Cannot find target:", {
        ...item,
        resolvedTargetId,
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

  return `Exam Mode · 60 minutes · ${scopeLabel}`;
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
  "--reading-font-scale": String(readingFontScale),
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
      onGoBack={handleGoBack}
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
          {submitted
            ? "Công cụ xem lại"
            : attemptMode === "PRACTICE"
              ? "Công cụ luyện tập"
              : attemptMode === "STUDY"
                ? "Công cụ học tập"
                : "Công cụ làm bài thi"}
        </div>

        {attemptMode === "PRACTICE" && !submitted && assistUsage ? (
          <div
            className={styles.hintCostGuide}
            title={`Chi phí gợi ý — Tóm tắt đoạn ${PARAGRAPH_GIST_COST}, Từ vựng ${TEACHER_LEXICON_HINT_COST}, Phân tích câu ${SENTENCE_HELP_COST} lượt trợ giúp`}
          >
            <span className={styles.hintCostGuideFull}>
              <span className={styles.hintCostGuideFullLabel}>
                Chi phí gợi ý
              </span>
              <span className={styles.hintCostGuideItem}>
                💡 Tóm tắt {PARAGRAPH_GIST_COST}
              </span>
              <span className={styles.hintCostGuideItem}>
                Aa Từ vựng {TEACHER_LEXICON_HINT_COST}
              </span>
              <span className={styles.hintCostGuideItem}>
                💬 Phân tích câu {SENTENCE_HELP_COST}
              </span>
            </span>
            <span className={styles.hintCostGuideCompact}>Chi phí gợi ý ⓘ</span>
          </div>
        ) : null}

        <div className={styles.examUtilityActions}>
          {shouldUseTimer && !submitted && !isOriginalTimerVisible && (
            // Contextual continuation of ExamTopBar's own
            // #exam-original-timer: exists only while that element is
            // NOT intersecting the viewport (see the IntersectionObserver
            // effect below) — never while it's on-screen, at any
            // viewport width. Mounting/unmounting via this condition
            // (rather than a CSS display toggle) is what lets the CSS
            // "enter" animation replay via a plain mount-time keyframe,
            // no JS animation library. Lives inline in the tools rail
            // (not a fixed overlay), so it never covers Passage/Question
            // content and wraps for free wherever the rail already
            // wraps. Deliberately just the timer: no Submit/Reset here —
            // those stay in their one stable, deliberate location in
            // ExamTopBar.
            <button
              type="button"
              className={styles.railTimerChip}
              onClick={() =>
                setIsTimerChipCollapsed((current) => !current)
              }
              aria-expanded={!isTimerChipCollapsed}
              aria-label={
                isTimerChipCollapsed
                  ? `Hiện đồng hồ, hiện tại ${timerText}`
                  : `Ẩn đồng hồ, hiện tại ${timerText}`
              }
            >
              <span aria-hidden="true">⏱</span>
              {!isTimerChipCollapsed && <span>{timerText}</span>}
            </button>
          )}

          <PassageLayerControl
            icon="🌙"
            label="Tối"
            isOn={reviewTheme === "midnight"}
            onToggle={handleToggleReviewTheme}
            switchAriaLabel="Chế độ tối"
            switchTitle={
              reviewTheme === "midnight"
                ? "Đang bật Chế độ tối — tắt để dùng Chế độ giấy"
                : "Đang bật Chế độ giấy — bật để dùng Chế độ tối"
            }
          />

          <button
            type="button"
            className={`${styles.reviewToolToggleButton} ${styles.iconToolButton}`}
            onClick={handleDecreaseReadingFontScale}
            title="Giảm cỡ chữ"
            aria-label="Giảm cỡ chữ"
          >
            A−
          </button>

          <button
            type="button"
            className={`${styles.reviewToolToggleButton} ${styles.iconToolButton}`}
            onClick={handleIncreaseReadingFontScale}
            title="Tăng cỡ chữ"
            aria-label="Tăng cỡ chữ"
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
        ) : null}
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
  showSavedAnnotations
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
  onToggleSaveTeacherLexiconHint={handleToggleSavePracticeTeacherLexiconHint}
  onCancelPendingHint={handleCancelPendingHint}
  onCollapseParagraphHelp={handleCollapseParagraphHelp}
  // Manual Lexicon vocabulary capture/display now lives solely on the
  // canonical attempts/[attemptId] Review route — this route only ever
  // shows an active, in-progress attempt, and a Manual Lexicon note is a
  // post-submit Review feature, not something that surfaces while a
  // learner is actively answering. PassagePanel/
  // computeManualLexiconDecorations already no-op on an empty array, so
  // this fully starves the decoration/click pipeline rather than hiding
  // already-rendered content with CSS.
  manualLexiconSelections={[]}
  onSelectManualLexiconSelection={undefined}
/>

        <button
          type="button"
          className={styles.resizeDivider}
          onMouseDown={handleDividerMouseDown}
          aria-label="Thay đổi kích thước khung bài đọc và câu hỏi"
        >
          <span />
        </button>


        <div id="question-column-scroll" className={styles.questionColumn}>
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
    isPassageAssistModeActive={isAssistModeActive}
  />
</div>
      </section>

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
  onSelectionResolved={handlePracticeSelectionResolved}
  onSelectionCleared={handlePracticeSelectionCleared}
  ignoreOutsideClickSelector={`.${styles.practiceVocabAssist}`}
/>

{isAssistModeActive &&
practiceVocabSelection &&
practiceVocabPopoverHint !== undefined ? (
  <PracticeVocabularyAssist
    position={{
      top: practiceVocabSelection.rect.bottom + 12,
      left:
        practiceVocabSelection.rect.left +
        practiceVocabSelection.rect.width / 2,
    }}
    hint={practiceVocabPopoverHint}
    onReveal={handleConfirmTeacherLexiconHint}
    onToggleSave={handleToggleSavePracticeTeacherLexiconHint}
    onClose={() => setPracticeVocabSelection(null)}
    quickTranslate={
      practiceVocabPopoverHint === null
        ? {
            state: practiceVocabQuickTranslateState,
            cost: QUICK_TRANSLATE_COST,
            canAfford: practiceVocabQuickTranslateCanAfford,
            isSaved: Boolean(practiceVocabQuickTranslateSavedSelection),
            onReveal: handleQuickTranslateReveal,
            onRetry: handleQuickTranslateReveal,
            onSave: handleSaveQuickTranslateResult,
          }
        : undefined
    }
  />
) : null}

{!submitted && selectedAnnotation && annotationToolbarPosition && (
  <div
    className={styles.annotationEditBubble}
    style={annotationToolbarStyle}
    role="dialog"
    aria-label="Công cụ đánh dấu"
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
          aria-label={`Đổi màu đánh dấu sang ${color}`}
          title={`Đổi màu sang ${color}`}
        />
      ))}
    </div>

    <button
      type="button"
      className={styles.annotationEditActionButton}
      onClick={handleOpenEditSelectedNote}
    >
      {selectedAnnotation.type === "NOTE" ? "Sửa ghi chú" : "Thêm ghi chú"}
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
    Xoá ghi chú
  </button>
)}

    <button
      type="button"
      className={styles.annotationEditDeleteButton}
      onClick={handleDeleteSelectedAnnotation}
    >
      Xoá
    </button>

    <button
      type="button"
      className={styles.annotationEditCloseButton}
      onClick={clearSelectedAnnotation}
      aria-label="Đóng công cụ đánh dấu"
      title="Đóng"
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

    </main>
  );
}
