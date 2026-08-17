import type { ReadingAttemptDraft } from "../../storage/reading-exam/attemptDraftStorage";
import { getReadingLessonById } from "../../data/reading/reading-lessons";
import {
  createReadingExamUrl,
  getExamModeParamFromAttemptMode,
  getPracticeMinutesFromDraftTimer,
  getScopeParamFromScopeConfig,
} from "../reading-exam/readingExamUrl";

export type ReadingDraftCard = {
  draft: ReadingAttemptDraft;
  title: string;
  source: string;
  topic: string;
  modeLabel: string;
  scopeLabel: string;
  continueHref: string;
  answeredCount: number;
  annotationCount: number;
  savedAtText: string;
};

function countAnsweredQuestions(draft: ReadingAttemptDraft) {
  return Object.values(draft.answers ?? {}).filter(
    (answer) => typeof answer === "string" && answer.trim(),
  ).length;
}

function formatSavedAt(savedAt: string) {
  const savedDate = new Date(savedAt);

  if (Number.isNaN(savedDate.getTime())) {
    return "Unknown time";
  }

  return savedDate.toLocaleString("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

function getModeLabel(draft: ReadingAttemptDraft) {
  if (draft.attemptMode === "STUDY") return "Study Mode";
  if (draft.attemptMode === "PRACTICE") return "Practice Mode";
  if (draft.attemptMode === "EXAM") return "Timed Test";
  return "Reading Mode";
}

function getDraftContinueHref(draft: ReadingAttemptDraft) {
  return createReadingExamUrl({
    lessonId: draft.lessonId,
    mode: getExamModeParamFromAttemptMode(draft.attemptMode),
    scope: getScopeParamFromScopeConfig(draft.scopeConfig),
    minutes: getPracticeMinutesFromDraftTimer(draft.timerConfig),
  });
}

// Pure read-side mapping from a stored draft to what a "resume this"
// card needs to render. Extracted out of ReadingDraftPanel so the
// Reading discovery drafts panel and Home's Continue Learning card
// share exactly one idea of what a draft card shows instead of two
// copies that can silently drift apart.
export function buildReadingDraftCard(draft: ReadingAttemptDraft): ReadingDraftCard {
  const matchingLesson = getReadingLessonById(draft.lessonId)?.lesson;

  return {
    draft,
    title: matchingLesson?.title ?? draft.lessonId,
    source: matchingLesson?.source ?? "Reading draft",
    topic: matchingLesson?.topic ?? "In progress",
    modeLabel: getModeLabel(draft),
    scopeLabel: draft.scopeConfig?.scopeLabel ?? "Full lesson",
    continueHref: getDraftContinueHref(draft),
    answeredCount: countAnsweredQuestions(draft),
    annotationCount: draft.annotations.length,
    savedAtText: formatSavedAt(draft.savedAt),
  };
}
