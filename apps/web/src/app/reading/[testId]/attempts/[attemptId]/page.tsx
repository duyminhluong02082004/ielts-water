"use client";

import { AccountSaveBanner } from "../../../../../components/content/AccountSaveBanner";
import { syncReadingAttempt } from "../../../../../lib/reading/syncReadingAttempt";
import { ReadingAiExplanation, useReadingAiExplanations } from "../../../../../components/reading-exam/ReadingAiExplanation";
import { ParaphraseMapCard, useParaphraseMaps } from "../../../../../components/reading-exam/ParaphraseMap";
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
import {
  PassagePanel,
  type ParagraphGistHint,
  type SentenceHelpHint,
} from "../../../../../components/reading-exam/PassagePanel";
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
  getReadingBandEstimate,
  isFullReadingBandEligible,
} from "../../../../../lib/reading-exam/scoring";
import { buildHistoricalAnswerResultsByQuestionId } from "../../../../../lib/reading/answerHistoricalResolution";
import { areReadingAnswersEquivalent } from "../../../../../lib/reading/answerScoring";
import {
  canonicalizeReadingMultiSelectAnswers,
  getMultiSelectQuestionIds,
} from "../../../../../lib/reading/multiSelectScoring";
import { getAttemptReviewPath } from "../../../../../lib/reading-exam/attemptReviewReturnTarget";
import { resolveReadingStudyScope } from "../../../../../lib/reading-study/readingStudyResolver";
import { StudyAssistDrawer } from "../../../../../components/reading-exam/StudyAssistDrawer";
import { ReviewVocabularySelection } from "../../../../../components/reading-exam/ReviewVocabularySelection";
import { PassageLayerControl } from "../../../../../components/reading-exam/PassageLayerControl";
import { useReviewManualLexiconSelections } from "../../../../../lib/reading-exam/useReviewManualLexiconSelections";
import { getQuestionLanguageHelpHintId } from "../../../../../lib/reading/questionLanguageHelp";
import {
  getParagraphGistHintId,
  getSentenceHelpHintId,
  getTeacherLexiconHintId,
  getTeacherLexiconStaticCandidates,
  type TeacherLexiconHint,
} from "../../../../../lib/reading-exam/practiceAssistEconomy";
import { resolveSentenceBreakdownTarget } from "../../../../../lib/reading/sentenceBreakdownIntegrity";
import { getSentenceHelpReadiness } from "../../../../../lib/reading/sentenceHelpReadiness";
import { formatParagraphLabel } from "../../../../../lib/reading/paragraphLabel";
import type {
  QuestionLanguageHelpContext,
  QuestionLanguageHelpRenderUnit,
  QuestionManualLexiconRenderContext,
} from "../../../../../components/reading-exam/QuestionAnnotationText";
import {
  isQuestionManualLexiconSelection,
  type QuestionLexiconTarget,
} from "../../../../../types/readingStudy.types";
import {
  listSavedLexiconItemsByLesson,
  removeSavedLexiconItem,
  upsertSavedLexiconItem,
} from "../../../../../storage/reading-study/vocabPackStorage";
import type { SavedLexiconItem } from "../../../../../types/readingStudy.types";
import type { QuestionLanguageHelpTarget } from "../../../../../types/reading.types";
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
  if (!submittedAt) return "Chưa nộp bài";

  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(submittedAt));
}

function formatTimeSpent(seconds?: number) {
  if (seconds === undefined) return "Không rõ thời gian";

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

// The key each question had when the attempt was taken (its stored
// snapshot), falling back to the live key — same precedence as
// resolveHistoricalAnswerResult.
function getKeysAsAttempted(
  attempt: LearningAttempt,
  questions: { id: number; correctAnswer: string }[],
) {
  const snapshots = new Map<number, string>();

  for (const response of attempt.responses) {
    const snapshot: unknown = response.correctAnswerSnapshot;

    if (
      typeof response.questionId === "number" &&
      typeof snapshot === "string" &&
      snapshot.trim()
    ) {
      snapshots.set(response.questionId, snapshot);
    }
  }

  return questions.map((question) => ({
    id: question.id,
    correctAnswer: snapshots.get(question.id) ?? question.correctAnswer,
  }));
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

  const readingLessonBundle = useMemo(() => {
    if (!testId) return null;

    return getReadingLessonById(testId);
  }, [testId]);

  const lesson = readingLessonBundle?.lesson ?? null;

  const [attempt, setAttempt] = useState<LearningAttempt | null>(null);
  // RD-01 / AI: explanations of this attempt's wrong answers (read only;
  // generated per question when the learner asks).
  const aiExplanations = useReadingAiExplanations(attempt);
  const paraphraseMaps = useParaphraseMaps(testId || null);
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
  // Task #2 (contextual Review Assist): Study Help is a pure visibility
  // toggle over PassagePanel's existing Practice inline surfaces — no
  // wallet, no PracticeAssistUsage, nothing persisted. Mirrors Practice's
  // isAssistModeActive exactly (see ReadingExamPage.tsx), just owned here
  // instead of read from a shared economy state.
  const [isStudyHelpActive, setIsStudyHelpActive] = useState(false);
  // Local expand/collapse state for the three free hint types, matching
  // Practice's expandedGistIds/expandedSentenceHelpIds/
  // expandedTeacherLexiconIds — the only piece of Practice's per-hint state
  // that still applies once "isRevealed" is unconditionally true (there is
  // no locked/unlock branch left to reach).
  const [reviewExpandedGistIds, setReviewExpandedGistIds] = useState<
    Set<string>
  >(new Set());
  const [reviewExpandedSentenceHelpIds, setReviewExpandedSentenceHelpIds] =
    useState<Set<string>>(new Set());
  const [reviewExpandedTeacherLexiconIds, setReviewExpandedTeacherLexiconIds] =
    useState<Set<string>>(new Set());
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

  // RD-09: the one small refresh path for everything that isn't a
  // ManualLexiconSelection — manualLexicon.selections (above) is already
  // reactive for Manual/Sentence-Help/Question-Language-Help saves via its
  // own refresh(); this covers the other saved-item family, entries
  // referenced directly by a canonical LexiconEntry.id (Teacher Lexicon,
  // and the bulk Essential Pack save) — both write straight to
  // SavedLexiconItem via upsertSavedLexiconItem/removeSavedLexiconItem, so
  // re-reading it here after either is all "refresh" ever means.
  //
  // RD-21B: kept as the full SavedLexiconItem[] (not just entryIds) so the
  // Review -> Vocabulary bridge's due-count can read each item's own
  // status/nextReviewAt without a second, independent storage read —
  // savedLexiconEntryIds below is now a derived view of this same state,
  // not a separate one, so every existing consumer is unaffected.
  const [savedLexiconItems, setSavedLexiconItems] = useState<
    SavedLexiconItem[]
  >(() => listSavedLexiconItemsByLesson(testId));

  const savedLexiconEntryIds = useMemo(
    () => new Set(savedLexiconItems.map((item) => item.entryId)),
    [savedLexiconItems],
  );

  function refreshSavedLexiconEntryIds() {
    setSavedLexiconItems(listSavedLexiconItemsByLesson(testId));
  }

  function handleToggleSaveLexiconEntry(entryId: string) {
    if (savedLexiconEntryIds.has(entryId)) {
      removeSavedLexiconItem({ entryId, lessonId: testId });
    } else {
      upsertSavedLexiconItem({ entryId, lessonId: testId });
    }

    refreshSavedLexiconEntryIds();
  }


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

// Original Task #2 (Review Learning Flow Cleanup): the set of real
// paragraph ids in this attempt's scope — the same technique Batch 8's
// validator used (paragraphIdSet.has(...)) to tell a genuine paragraph
// locator apart from prose, reused here for the opposite purpose: a
// question's raw `evidence` field is only ever treated as "the paragraph
// this question is about" when it exactly matches one of these ids, never
// inferred from displayed evidence text. See QuestionGroupRenderer.tsx's
// "Study this paragraph" link. Not useMemo'd: activeParagraphs is itself
// an unmemoized `resolvedScope?.visibleParagraphs ?? []` expression, so
// memoizing on it would just add a hook without a stable dependency to
// anchor to — a lesson's paragraph count is small enough (well under 20)
// that rebuilding this Set every render is not worth that tradeoff.
const evidenceParagraphIds = new Set(
  activeParagraphs.map((paragraph) => paragraph.id),
);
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

    // "Choose N letters" groups: old attempts were saved in click order, so
    // judge them order-independently here (stored data is not rewritten).
    return canonicalizeReadingMultiSelectAnswers(
      getKeysAsAttempted(attempt, resolvedScope?.visibleQuestions ?? []),
      resolvedScope?.visibleQuestionGroups ?? [],
      getAttemptAnswers(attempt),
    );
  }, [attempt, resolvedScope]);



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

  const results = buildHistoricalAnswerResultsByQuestionId({
    responses: attempt.responses,
    liveCorrectAnswerById: correctAnswers,
  });

  // The stored isCorrect of a multi-select question was judged slot by slot
  // in click order; re-judge it from the canonicalised answers.
  for (const questionId of getMultiSelectQuestionIds(
    resolvedScope?.visibleQuestionGroups ?? [],
  )) {
    const stored = results[questionId];

    if (!stored || correctAnswers[questionId] === undefined) continue;

    const snapshot: unknown = attempt.responses.find(
      (response) => response.questionId === questionId,
    )?.correctAnswerSnapshot;

    results[questionId] = {
      ...stored,
      isCorrect: areReadingAnswersEquivalent(
        answers[questionId],
        typeof snapshot === "string" && snapshot.trim()
          ? snapshot
          : correctAnswers[questionId],
      ),
    };
  }

  return results;
}, [attempt, correctAnswers, answers, resolvedScope]);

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

  // RD-09: reuses the existing QUESTION ManualLexiconSelection pipeline
  // and its exact-question duplicate semantics (doesQuestionLexiconTargetMatch,
  // via findExactQuestionMatch) unmodified. QuestionLexiconTarget's offset
  // fields are required (unlike PassageManualLexiconSelection's, which are
  // optional) — 0/resolvedText.length is the deterministic "the whole
  // resolved unit" encoding, the same values a genuine select-all drag over
  // that exact text would itself produce, not a fabricated placeholder.
  function buildFullTarget(
    target: QuestionLanguageHelpTarget,
    resolvedText: string,
  ): QuestionLexiconTarget {
    return { ...target, startOffset: 0, endOffset: resolvedText.length };
  }

  return {
    unitsByHintId,
    isUnitSaved: (target, resolvedText) =>
      Boolean(
        manualLexicon.findExactQuestionMatch(
          buildFullTarget(target, resolvedText),
        ),
      ),
    onToggleSaveUnit: ({ target, resolvedText, meaningVi }) => {
      const fullTarget = buildFullTarget(target, resolvedText);
      const existing = manualLexicon.findExactQuestionMatch(fullTarget);

      if (existing) {
        manualLexicon.deleteSelection(existing);
        return;
      }

      manualLexicon.addSelection({
        source: "QUESTION",
        questionTarget: fullTarget,
        selectedText: resolvedText,
        contextSentence: resolvedText,
        note: meaningVi,
      });
    },
  };
}, [activeQuestionLanguageHelpEntries, manualLexicon]);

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

  // Task #2 (contextual Review Assist): Paragraph Gist, always free/
  // revealed. Content deliberately uses the FULLER Study/Review fields
  // (titleEn/mainIdeaEn/mainIdeaVi/writerMove) already consumed by
  // StudyAssistDrawer's Gist tab below — not Practice's spoiler-safe
  // practiceGistEn/Vi, since spoiler protection has no purpose once the
  // attempt is submitted and scored.
  const reviewParagraphGistHints = useMemo((): ParagraphGistHint[] => {
    return activeStudyAssistPassageMapItems.map((item) => {
      const hintId = getParagraphGistHintId(item.paragraphId);
      const writerMoveVi = item.writerMoveVi || item.writerMove;

      const gistVi = [
        item.mainIdeaVi || item.mainIdeaEn,
        writerMoveVi ? `Writer move: ${writerMoveVi}` : null,
      ]
        .filter(Boolean)
        .join(" ");

      const gistEn = [
        item.titleEn,
        item.mainIdeaEn,
        item.writerMove ? `Writer move: ${item.writerMove}` : null,
      ]
        .filter(Boolean)
        .join(" — ");

      return {
        id: hintId,
        paragraphId: item.paragraphId,
        gistEn,
        gistVi,
        cost: 0,
        isRevealed: true,
        isExpanded: reviewExpandedGistIds.has(hintId),
        canAfford: true,
      };
    });
  }, [activeStudyAssistPassageMapItems, reviewExpandedGistIds]);

  function handleSelectReviewParagraphGist(paragraphId: string) {
    const hintId = getParagraphGistHintId(paragraphId);

    setReviewExpandedGistIds((previous) => {
      const next = new Set(previous);

      if (next.has(hintId)) {
        next.delete(hintId);
      } else {
        next.add(hintId);
      }

      return next;
    });
  }

  // RD-09: same canonical sentence-position source Practice's
  // activeSentenceHelpHints already reads (ReadingExamPage.tsx) — computed
  // fresh here since this page never shared that memo with Practice. Only
  // sentenceOrdinalsById is consumed below; isReady is deliberately NOT
  // used as a gate (that "coverage-complete-or-nothing" rule exists solely
  // to stop Practice's mere presence/absence of a hint from leaking which
  // sentences matter — a Practice-only concern, same reasoning as the
  // risk-filtering already dropped below). A paragraph that isn't fully
  // covered just has no entry in the map, and getSentenceLabel already
  // fails safe to the generic "Sentence" text for that case.
  const reviewSentenceHelpReadiness = useMemo(
    () =>
      getSentenceHelpReadiness({
        passageMaps: activeStudyAssistPassageMapItems,
        sentenceBreakdowns: activeStudyAssistSentenceBreakdowns,
        paragraphs: activeReviewParagraphs,
      }),
    [
      activeStudyAssistPassageMapItems,
      activeStudyAssistSentenceBreakdowns,
      activeReviewParagraphs,
    ],
  );

  // Task #2 (contextual Review Assist): Sentence Help, always free/
  // revealed, anchored to the exact authored sentence via the same
  // resolveSentenceBreakdownTarget lookup Practice uses — no risk-filtering
  // (isSentenceRiskyInScope) or lesson-wide readiness gate, since those
  // exist solely to prevent Practice's free content from leaking a Practice
  // answer, which cannot happen post-submit.
  const reviewSentenceHelpHints = useMemo((): SentenceHelpHint[] => {
    const paragraphTextById = new Map(
      activeReviewParagraphs.map((paragraph) => [paragraph.id, paragraph.text]),
    );

    return activeStudyAssistSentenceBreakdowns.reduce<SentenceHelpHint[]>(
      (hints, breakdown) => {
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

        hints.push({
          id: hintId,
          paragraphId: breakdown.paragraphId,
          text: resolution.sentenceText,
          contentEn: breakdown.simpleEnglish,
          contentVi: breakdown.vietnamese,
          cost: 0,
          isRevealed: true,
          isExpanded: reviewExpandedSentenceHelpIds.has(hintId),
          canAfford: true,
          sentenceOrdinal:
            reviewSentenceHelpReadiness.sentenceOrdinalsById.get(breakdown.id),
          breakdownId: breakdown.id,
          isSavedToMyLexicon: Boolean(
            manualLexicon.findExactSentenceMatch(
              breakdown.paragraphId,
              breakdown.id,
            ),
          ),
        });

        return hints;
      },
      [],
    );
  }, [
    activeReviewParagraphs,
    activeStudyAssistSentenceBreakdowns,
    reviewExpandedSentenceHelpIds,
    reviewSentenceHelpReadiness,
    manualLexicon,
  ]);

  function handleSelectReviewSentenceHelp(hintId: string) {
    setReviewExpandedSentenceHelpIds((previous) => {
      const next = new Set(previous);

      if (next.has(hintId)) {
        next.delete(hintId);
      } else {
        next.add(hintId);
      }

      return next;
    });
  }

  // RD-09: reuses the same PASSAGE ManualLexiconSelection pipeline every
  // free-text Manual Selection already goes through (addSelection already
  // upserts the matching SavedLexiconItem and refreshes selections) —
  // startOffset/endOffset are deliberately omitted (see
  // PassageManualLexiconSelection's own doc comment: they're optional, and
  // a whole-sentence selectedText has no meaningful sub-span to
  // disambiguate) rather than derived, since resolveSentenceBreakdownTarget
  // only exposes a sentence INDEX, never a character offset, and re-
  // deriving one via a fresh paragraphText.indexOf search is exactly the
  // "re-derived by re-searching paragraph text" pattern this same file's
  // Manual Lexicon rendering (computeManualLexiconDecorations) was built to
  // avoid. sentenceId + paragraphId is the exact-occurrence identity
  // instead — see findExactSentenceMatch.
  function handleToggleSaveSentenceHelpHint(hint: SentenceHelpHint) {
    if (!hint.breakdownId) return;

    const existing = manualLexicon.findExactSentenceMatch(
      hint.paragraphId,
      hint.breakdownId,
    );

    if (existing) {
      manualLexicon.deleteSelection(existing);
      return;
    }

    const paragraphIndex = activeParagraphs.findIndex(
      (candidate) => candidate.id === hint.paragraphId,
    );
    const passageNumber =
      paragraphIndex !== -1
        ? getParagraphPassageNumber(
            activeParagraphs[paragraphIndex],
            paragraphIndex,
          )
        : 1;

    manualLexicon.addSelection({
      source: "PASSAGE",
      passageNumber,
      paragraphId: hint.paragraphId,
      sentenceId: hint.breakdownId,
      selectedText: hint.text,
      contextSentence: hint.text,
      note: [hint.contentVi, hint.contentEn].filter(Boolean).join(" — "),
    });
  }

  // Task #2 (contextual Review Assist): Teacher Lexicon, always free/
  // revealed, reusing Practice's own static candidate/span resolution
  // (getTeacherLexiconStaticCandidates) unmodified — same in-text
  // decoration + fallback-row rendering PassagePanel already has, fed from
  // the same visibleLexiconEntries data StudyAssistDrawer's Vocab tab
  // already shows freely in Review today.
  const reviewTeacherLexiconCandidates = useMemo(
    () =>
      getTeacherLexiconStaticCandidates({
        lexiconEntries: activeStudyAssistLexiconEntries,
        paragraphs: activeReviewParagraphs,
      }),
    [activeStudyAssistLexiconEntries, activeReviewParagraphs],
  );

  const reviewTeacherLexiconEntryById = useMemo(
    () => new Map(activeStudyAssistLexiconEntries.map((entry) => [entry.id, entry])),
    [activeStudyAssistLexiconEntries],
  );

  const reviewTeacherLexiconHints = useMemo((): TeacherLexiconHint[] => {
    return reviewTeacherLexiconCandidates.candidates.flatMap((candidate) => {
      const entry = reviewTeacherLexiconEntryById.get(candidate.entryId);

      if (!entry) return [];

      const hintId = getTeacherLexiconHintId(candidate.entryId);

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
          cost: 0,
          isRevealed: true,
          isExpanded: reviewExpandedTeacherLexiconIds.has(hintId),
          canAfford: true,
          isSavedToMyLexicon: savedLexiconEntryIds.has(candidate.entryId),
        },
      ];
    });
  }, [
    reviewTeacherLexiconCandidates,
    reviewTeacherLexiconEntryById,
    reviewExpandedTeacherLexiconIds,
    savedLexiconEntryIds,
  ]);

  function handleSelectReviewTeacherLexiconHint(hintId: string) {
    setReviewExpandedTeacherLexiconIds((previous) => {
      const next = new Set(previous);

      if (next.has(hintId)) {
        next.delete(hintId);
      } else {
        next.add(hintId);
      }

      return next;
    });
  }

  // RD-16: paragraph-scoped "Collapse help", Review's counterpart to
  // Practice's handleCollapseParagraphHelp (ReadingExamPage.tsx) — same
  // paragraphId-filtered removal from the three local expanded Sets, no
  // entitlement to preserve since Review's isRevealed is unconditionally
  // true already. Deliberately does NOT touch isStudyHelpActive — this is
  // the quick-collapse action, not the separate (Practice-only) Show/Hide
  // reset semantics, which intentionally do not apply to Review at all.
  function handleCollapseReviewParagraphHelp(paragraphId: string) {
    const gistHintId = getParagraphGistHintId(paragraphId);

    setReviewExpandedGistIds((previous) => {
      if (!previous.has(gistHintId)) return previous;

      const next = new Set(previous);
      next.delete(gistHintId);
      return next;
    });

    const sentenceHintIdsInParagraph = new Set(
      reviewSentenceHelpHints
        .filter((hint) => hint.paragraphId === paragraphId)
        .map((hint) => hint.id),
    );

    setReviewExpandedSentenceHelpIds((previous) => {
      if (![...sentenceHintIdsInParagraph].some((id) => previous.has(id))) {
        return previous;
      }

      const next = new Set(previous);
      sentenceHintIdsInParagraph.forEach((id) => next.delete(id));
      return next;
    });

    const teacherLexiconHintIdsInParagraph = new Set(
      reviewTeacherLexiconHints
        .filter((hint) => hint.paragraphId === paragraphId)
        .map((hint) => hint.id),
    );

    setReviewExpandedTeacherLexiconIds((previous) => {
      if (
        ![...teacherLexiconHintIdsInParagraph].some((id) => previous.has(id))
      ) {
        return previous;
      }

      const next = new Set(previous);
      teacherLexiconHintIdsInParagraph.forEach((id) => next.delete(id));
      return next;
    });
  }

  // RD-09: reuses the exact same entryId-only reference SavedLexiconItem
  // already establishes for Teacher Lexicon (see handleToggleSaveLexiconEntry
  // above, the same function the reframed Lexicon workspace's LexiconEntry
  // cards call) — a LexiconEntry is already fully self-contained canonical
  // content, so saving it is just an id reference, never a captured-text
  // record like Sentence Help/Question Language Help need.
  function handleToggleSaveTeacherLexiconHint(hint: TeacherLexiconHint) {
    handleToggleSaveLexiconEntry(hint.entryId);
  }

  // Owner UI preference: opening Study Help (OFF -> ON) turns Marks off
  // ONCE as a decluttering default — Marks is never disabled and the
  // learner can flip it back on immediately via its own toggle without
  // affecting Study Help. Runs directly in the click handler (not an
  // effect) so it fires exactly on the OFF->ON transition, including a
  // repeat OFF->ON after the learner already turned Marks back on. My
  // Lexicon is a separate, independent toggle and is intentionally left
  // alone here.
  function handleToggleStudyHelp() {
    setIsStudyHelpActive((current) => {
      const next = !current;

      if (next) {
        setShowSavedHighlights(false);
      }

      return next;
    });
  }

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

  // RD-09: the Lexicon workspace's My Lexicon section needs a paragraph
  // label for both saved LexiconEntry occurrences and saved passage-side
  // Manual/Sentence-Help selections — looked up against the full,
  // unfiltered activeParagraphs (not the current-passage-only
  // activeReviewParagraphs) since a saved item can belong to any passage
  // in the lesson, same reasoning as allLexiconEntries above.
  function getReviewParagraphLabel(paragraphId: string): string {
    const paragraph = activeParagraphs.find(
      (candidate) => candidate.id === paragraphId,
    );

    return paragraph ? formatParagraphLabel(paragraph.label) : paragraphId;
  }

  // Old attempts judged "choose N letters" groups in click order. Review
  // re-judges them (historicalResults), so the score shown follows: stored
  // score adjusted by how many multi-select answers changed verdict. Nothing
  // is written back; attempts without such a group show the stored values.
  const multiSelectIds = getMultiSelectQuestionIds(
    resolvedScope?.visibleQuestionGroups ?? [],
  );
  let multiSelectScoreDelta = 0;

  if (attempt) {
    for (const response of attempt.responses) {
      if (
        typeof response.questionId !== "number" ||
        !multiSelectIds.has(response.questionId)
      ) {
        continue;
      }

      const rejudged = historicalResults[response.questionId]?.isCorrect;

      if (typeof rejudged !== "boolean") continue;

      multiSelectScoreDelta +=
        Number(rejudged) - Number(response.isCorrect === true);
    }
  }

  const score = (attempt?.score ?? 0) + multiSelectScoreDelta;
  // const maxScore = attempt?.maxScore ?? lesson?.questions.length ?? 0;
  const maxScore = attempt?.maxScore ?? activeQuestions.length;
  const hasAnnotations = Boolean(attempt?.annotations.length);

  const canShowBandEstimate = isFullReadingBandEligible(maxScore);
  const accuracyPercent = getReadingAccuracyPercent(score, maxScore);
  const displayedBandEstimate =
    multiSelectScoreDelta === 0
      ? attempt?.bandEstimate
      : getReadingBandEstimate(score, maxScore);

  const reviewThemeClass =
    reviewTheme === "midnight" ? styles.attemptReviewDark : "";

  const attemptStatusLabel =
    attemptIndex !== null && attemptCount > 0
      ? `Đang xem lần làm ${attemptIndex}/${attemptCount}`
      : "Đang xem bài làm";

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
          <p className={styles.attemptReviewLoading}>Đang tải bài làm...</p>
        </section>
      </main>
    );
  }

  if (!lesson) {
  return (
    <main className={`${styles.attemptReviewPage} ${reviewThemeClass}`}>
      <section className={styles.attemptReviewShell}>
        <p className={styles.attemptReviewKicker}>Xem lại bài làm</p>
        <h1 className={styles.attemptReviewTitle}>Không tìm thấy bài đọc</h1>
        <p className={styles.attemptReviewSubtitle}>
          Bài đọc này không tồn tại hoặc chưa được đăng ký trong nguồn dữ liệu
          bài đọc.
        </p>
      </section>
    </main>
  );
}

  if (!attempt) {
    return (
      <main className={`${styles.attemptReviewPage} ${reviewThemeClass}`}>
        <section className={styles.attemptReviewShell}>
          <p className={styles.attemptReviewKicker}>Xem lại bài làm</p>
          <h1 className={styles.attemptReviewTitle}>Không tìm thấy bài làm</h1>
          <p className={styles.attemptReviewSubtitle}>
            Bài làm này có thể đã bị xoá khỏi bộ nhớ trình duyệt (localStorage),
            hoặc thuộc về một trình duyệt/thiết bị khác.
          </p>
        </section>
      </main>
    );
  }

  const reviewSubtitle = (
    <div className={styles.reviewTopbarSubtitleStack}>
      <span>
        Lần làm trước
        {attemptIndex !== null && attemptCount > 0
          ? ` · Lần ${attemptIndex}/${attemptCount}`
          : ""}{" "}
        · {scopeLabel}
      </span>

      <span className={styles.reviewTopbarSubtitleMuted}>
        Đã nộp lúc {formatSubmittedTime(attempt.submittedAt)} · Thời gian làm bài:{" "}
        {formatTimeSpent(attempt.timeSpentSeconds)}
      </span>
    </div>
  );

  return (
    <main className={`${styles.attemptReviewPage} ${reviewThemeClass}`}>
      <AccountSaveBanner skill="READING" attemptId={attemptId} retry={attempt ? () => syncReadingAttempt(attempt) : undefined} />
      <ExamTopBar
        title={lesson.title}
        subtitle={reviewSubtitle}
        timerText="Đang xem lại"
        submitted={true}
        attemptMode="EXAM"
        onGoBack={() => router.back()}
        onGoHome={() => router.push("/")}
        onSubmit={() => {}}
        onReset={() => router.push(`/reading/${testId}/start`)}
        rightSlot={
          <>
            {/* Task #2 (Review toolbar layout): "Practice again" moves out
                of the toolbar into the header, beside the score card — a
                compact, visually secondary retake action (icon above,
                label below) rather than a full toolbar button. Same
                destination/behavior as before, just relocated. */}
            <Link
              href={`/reading/${testId}/start`}
              className={styles.attemptReviewRetakeAction}
              title="Luyện tập lại bài này"
            >
              <span className={styles.attemptReviewRetakeIcon} aria-hidden>
                ↺
              </span>
              <span className={styles.attemptReviewRetakeLabel}>
                Luyện tập lại
              </span>
            </Link>

            <div className={styles.attemptReviewScoreCard}>
              <span className={styles.attemptReviewScore}>
                {score}/{maxScore}
              </span>

              <span className={styles.attemptReviewBand}>
                {canShowBandEstimate
                  ? `Band ước tính: ${displayedBandEstimate ?? "N/A"}/9`
                  : `Độ chính xác luyện tập: ${accuracyPercent}%`}
              </span>
            </div>
          </>
        }
      />

      {/* Task #2 (Review toolbar layout): three whitespace-separated
          clusters via CSS Grid (1fr auto 1fr) — LEFT (passage layers:
          Marks/My Lexicon), CENTER (learning: Study Help/Vocabulary pack,
          kept visually centered regardless of how wide LEFT/RIGHT are),
          RIGHT (view tools: Dark/A-/A+/History/Summary). No control here
          changes label or behavior — only which cluster it sits in. */}
      <div className={styles.attemptReviewActionBar}>
        <div className={styles.attemptReviewActionLeft}>
          {/* Marks and My Lexicon are both learner-controlled passage
              layers (Highlight/Note visibility vs. Manual Lexicon
              visibility+capture) — placed adjacently as one consistent
              switch pair rather than differently-shaped buttons. */}
          <PassageLayerControl
            icon="🖍️"
            label="Đánh dấu"
            // Never show ON when there's nothing to show — an empty
            // attempt must not fake an active state just because the
            // internal preference defaults true.
            isOn={hasAnnotations && showSavedHighlights}
            onToggle={() => setShowSavedHighlights((current) => !current)}
            disabled={!hasAnnotations}
            switchAriaLabel={
              hasAnnotations
                ? showSavedHighlights
                  ? "Ẩn phần đánh dấu và ghi chú trong bài đọc"
                  : "Hiện phần đánh dấu và ghi chú trong bài đọc"
                : "Bài làm này chưa có đánh dấu hoặc ghi chú nào"
            }
            switchTitle={
              hasAnnotations
                ? showSavedHighlights
                  ? "Ẩn phần đánh dấu và ghi chú trong bài đọc"
                  : "Hiện phần đánh dấu và ghi chú trong bài đọc"
                : "Bài làm này chưa có đánh dấu hoặc ghi chú nào."
            }
          />

          <PassageLayerControl
            icon="🔖"
            label="Từ vựng của tôi"
            isOn={isMyLexiconOn}
            onToggle={() => setIsMyLexiconOn((value) => !value)}
            switchAriaLabel={
              isMyLexiconOn ? "Tắt Từ vựng của tôi" : "Bật Từ vựng của tôi"
            }
            switchTitle={
              isMyLexiconOn
                ? "Ẩn từ vựng đã lưu và tắt lưu nhanh khi chọn văn bản"
                : "Hiện từ vựng đã lưu và bật lưu nhanh khi chọn văn bản"
            }
            infoText="Khi bật, từ vựng bạn đã lưu sẽ hiện trong bài đọc, và chọn một từ hoặc cụm từ mới cho phép bạn nhanh chóng sao chép và lưu vào Từ vựng của tôi. Tắt đi để đọc/chọn văn bản như bình thường."
          />
        </div>

        <div className={styles.attemptReviewActionCenter}>
          {/* Original Task #2 (Review Learning Flow Cleanup): the global
              "Study this lesson" action is removed — it duplicated this
              drawer's own Gist/Vocab/Sentence content (both read the same
              resolvedStudyAssist data) while costing a full navigation away
              from Review. Its one genuinely differentiated capability
              (paragraph-anchored study) survives as the contextual "Study
              this paragraph →" link on each question's Evidence block — see
              QuestionGroupRenderer.tsx — rather than a generic top-bar
              button with no link back to the question that prompted it. */}

          {/* Task #2 (contextual Review Assist): "Quick study" (drawer
              launcher) is replaced by this ON/OFF toggle — the same
              PassageLayerControl atom as Marks/My Lexicon — which
              activates the contextual, always-free Gist/Sentence
              Help/Teacher Lexicon surfaces directly inside PassagePanel
              (same inline pattern as Practice's "Show hint locations",
              just permanently unlocked). See handleToggleStudyHelp for the
              Marks-off-once interaction. */}
          <PassageLayerControl
            icon="🧠"
            label="Trợ giúp học tập"
            isOn={isStudyHelpActive}
            onToggle={handleToggleStudyHelp}
            switchAriaLabel={
              isStudyHelpActive ? "Tắt Trợ giúp học tập" : "Bật Trợ giúp học tập"
            }
            switchTitle={
              isStudyHelpActive
                ? "Ẩn Tóm tắt đoạn, Phân tích câu và Từ vựng giáo viên theo ngữ cảnh"
                : "Hiện Tóm tắt đoạn, Phân tích câu và Từ vựng giáo viên theo ngữ cảnh trong bài đọc — miễn phí sau khi nộp bài"
            }
            infoText="Tóm tắt đoạn, Phân tích câu và Từ vựng giáo viên miễn phí sẽ hiện ngay tại chỗ bạn đang đọc. Bật tính năng này sẽ ẩn phần Đánh dấu đã lưu một lần — bạn có thể bật lại Đánh dấu bất cứ lúc nào."
          />

          {/* RD-09: reframed from "Vocabulary pack" into the Lexicon
              workspace — everything Study Help's inline surfaces
              structurally can't offer: the bulk Essential Pack save, and a
              browsable "everything saved so far" view spanning every save
              source (Teacher Lexicon, Manual Selections, Sentence Help,
              Question Language Help). Inline saving itself now lives on
              Study Help's own hints (see PassagePanel/QuestionAnnotationText),
              so this drawer is revisit-only, not a second save surface. */}
          <button
            type="button"
            className={styles.reviewToolToggleButton}
            onClick={() => setIsStudyAssistVisible(true)}
            title="Mở kho Từ vựng đã lưu — Từ vựng giáo viên, Phân tích câu, Giải thích câu hỏi và Lựa chọn thủ công, cùng với lưu nhanh Gói từ vựng cốt lõi"
          >
            <span aria-hidden>🔖</span>
            <span className={styles.reviewToolButtonText}>Từ vựng</span>
          </button>
        </div>

        <div className={styles.attemptReviewActionButtons}>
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
            className={styles.reviewToolToggleButton}
            onClick={handleDecreaseFontScale}
            title="Giảm cỡ chữ"
            aria-label="Giảm cỡ chữ"
          >
            A−
          </button>

          <button
            type="button"
            className={styles.reviewToolToggleButton}
            onClick={handleIncreaseFontScale}
            title="Tăng cỡ chữ"
            aria-label="Tăng cỡ chữ"
          >
            A+
          </button>

          <button
            type="button"
            className={styles.reviewToolToggleButton}
            onClick={() => {
              if (isAttemptHistoryVisible) {
                setIsAttemptHistoryVisible(false);
                return;
              }

              handleShowAttemptHistory();
            }}
            title={
              isAttemptHistoryVisible
                ? "Ẩn lịch sử làm bài"
                : "Hiện lịch sử làm bài"
            }
            aria-label={
              isAttemptHistoryVisible
                ? "Ẩn lịch sử làm bài"
                : "Hiện lịch sử làm bài"
            }
          >
            <span aria-hidden>🕘</span>
            <span className={styles.reviewToolButtonText}>
              {isAttemptHistoryVisible ? "Ẩn lịch sử" : "Lịch sử"}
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
                ? "Ẩn tổng kết bài làm"
                : "Hiện tổng kết bài làm"
            }
            aria-label={
              isReviewSummaryVisible
                ? "Ẩn tổng kết bài làm"
                : "Hiện tổng kết bài làm"
            }
          >
            <span aria-hidden>📊</span>
            <span className={styles.reviewToolButtonText}>
              {isReviewSummaryVisible ? "Ẩn tổng kết" : "Tổng kết"}
            </span>
          </button>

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
            // Task #2 (contextual Review Assist): the same inline surfaces
            // Practice uses, always revealed/free — no pendingHintId ever
            // gets set for these hint ids, so PassagePanel's unlock-confirm
            // branch is simply never reached and onConfirm*/
            // onCancelPendingHint are intentionally left unwired.
            isAssistModeActive={isStudyHelpActive}
            paragraphGistHints={reviewParagraphGistHints}
            onSelectParagraphGist={handleSelectReviewParagraphGist}
            sentenceHelpHints={reviewSentenceHelpHints}
            onSelectSentenceHelp={handleSelectReviewSentenceHelp}
            onToggleSaveSentenceHelpHint={handleToggleSaveSentenceHelpHint}
            teacherLexiconHints={reviewTeacherLexiconHints}
            onSelectTeacherLexiconHint={handleSelectReviewTeacherLexiconHint}
            onToggleSaveTeacherLexiconHint={handleToggleSaveTeacherLexiconHint}
            onCollapseParagraphHelp={handleCollapseReviewParagraphHelp}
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
          aria-label="Thay đổi kích thước khung bài đọc và câu hỏi"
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
                attemptMode={attempt.mode}
                assistUsage={attempt.assistUsage}
                lessonId={testId}
                lessonTitle={lesson?.title}
                vocabularyBridge={{
                  allLexiconEntries:
                    resolvedStudyAssist?.visibleLexiconEntries ?? [],
                  savedLexiconEntryIds,
                  savedLexiconItems,
                  manualSelections: manualLexicon.selections,
                }}
                isMyLexiconOn={isMyLexiconOn}
                onEnableMyLexicon={() => setIsMyLexiconOn(true)}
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
                    Ghi chú & Đánh dấu
                  </p>
                  <h2 className={styles.attemptNotesTitle}>
                    Đã lưu từ bài làm này
                  </h2>
                </div>

                <button
                  type="button"
                  className={styles.reviewToolCloseButton}
                  onClick={() => setIsNotesVisible(false)}
                  aria-label="Ẩn ghi chú và đánh dấu"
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
                        {annotation.type === "NOTE" ? "Ghi chú" : "Đánh dấu"}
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
            paragraphIds={evidenceParagraphIds}
            onStudyParagraph={handleStudyParagraph}
            renderReviewExtra={(question) => {
              const explanation = aiExplanations.items[question.id];
              const showExplanation = aiExplanations.aiAvailable && explanation;
              // RD-23: shown for every question, right or wrong, once a map exists
              // (or can be asked for).
              const mapState = paraphraseMaps.items[question.id];
              const showMap = mapState?.status === "completed" || (paraphraseMaps.aiAvailable && paraphraseMaps.signedIn);
              if (!showExplanation && !showMap) return null;
              return (
                <>
                  {showMap ? (
                    <ParaphraseMapCard
                      state={mapState}
                      signedIn={paraphraseMaps.signedIn}
                      asking={Boolean(paraphraseMaps.asking[question.id])}
                      failure={paraphraseMaps.failures[question.id]}
                      onRequest={() => void paraphraseMaps.request(question.id)}
                      onShowInPassage={(phrase) => handleToggleEvidence(phrase, question.id)}
                    />
                  ) : null}
                  {showExplanation ? (
                    <ReadingAiExplanation
                      explanation={explanation}
                      requesting={Boolean(aiExplanations.requesting[question.id])}
                      failure={aiExplanations.failures[question.id] ?? null}
                      onRequest={() => void aiExplanations.request(question.id)}
                      onShowInPassage={(quote) => handleToggleEvidence(quote, question.id)}
                    />
                  ) : null}
                </>
              );
            }}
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
        lexiconEntries={activeStudyAssistLexiconEntries}
        mistakeLinkedLexiconEntries={
          resolvedStudyAssist?.mistakeLinkedLexiconEntries ?? []
        }
        answerCriticalLexiconEntries={
          resolvedStudyAssist?.answerCriticalLexiconEntries ?? []
        }
        reviewLexicon={{
          allLexiconEntries: resolvedStudyAssist?.visibleLexiconEntries ?? [],
          savedLexiconEntryIds,
          onToggleSaveLexiconEntry: handleToggleSaveLexiconEntry,
          manualSelections: manualLexicon.selections,
          onDeleteManualSelection: manualLexicon.deleteSelection,
          onUpdateManualSelectionNote: manualLexicon.updateSelectionNote,
          getParagraphLabel: getReviewParagraphLabel,
          onLexiconChanged: refreshSavedLexiconEntryIds,
        }}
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
