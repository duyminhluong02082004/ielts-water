import type { ReadingScopeConfig } from "../../types/reading.types";
import type { ReadingAttemptMode } from "../../storage/reading-exam/attemptDraftStorage";

export type ReadingExamUrlMode = "study" | "practice" | "exam" | "timed";

export type CreateReadingExamUrlParams = {
  lessonId: string;
  mode: ReadingExamUrlMode;
  scope: string;
  minutes?: number | string | null;
};

export function createReadingExamUrl({
  lessonId,
  mode,
  scope,
  minutes,
}: CreateReadingExamUrlParams) {
  const params = new URLSearchParams();

  params.set("mode", mode === "timed" ? "exam" : mode);
  params.set("scope", scope || "full");

  if (minutes !== null && minutes !== undefined && minutes !== "") {
    params.set("minutes", String(minutes));
  }

  return `/reading/${lessonId}/exam?${params.toString()}`;
}

export function getExamModeParamFromAttemptMode(
  attemptMode?: ReadingAttemptMode,
): ReadingExamUrlMode {
  if (attemptMode === "STUDY") return "study";
  if (attemptMode === "EXAM") return "exam";

  return "practice";
}

export function getScopeParamFromScopeConfig(
  scopeConfig?: ReadingScopeConfig,
) {
  if (!scopeConfig || scopeConfig.scopeKind === "full") {
    return "full";
  }

  if (scopeConfig.scopeKind === "passage") {
    return `passage:${scopeConfig.passageNumbers[0] ?? 1}`;
  }

  if (scopeConfig.scopeKind === "group") {
    const groupId = scopeConfig.groupIds[0];

    return groupId ? `group:${groupId}` : "full";
  }

  if (scopeConfig.scopeKind === "mixed") {
    return scopeConfig.groupIds.length > 0
      ? `mixed:${scopeConfig.groupIds.join(",")}`
      : "full";
  }

  if (scopeConfig.scopeKind === "type") {
    return `type:${scopeConfig.scopeId.replace(/^type-/, "").toUpperCase()}`;
  }

  if (scopeConfig.scopeKind === "range") {
    const firstQuestionId = scopeConfig.questionIds[0];
    const lastQuestionId =
      scopeConfig.questionIds[scopeConfig.questionIds.length - 1];

    if (
      typeof firstQuestionId === "number" &&
      typeof lastQuestionId === "number"
    ) {
      return `range:${firstQuestionId}-${lastQuestionId}`;
    }
  }

  return "full";
}

export function getPracticeMinutesFromDraftTimer(timerConfig?: {
  mode: "STRICT_EXAM" | "CUSTOM_PRACTICE" | "UNTIMED";
  durationSeconds: number;
  autoSubmitOnExpire: boolean;
}) {
  if (timerConfig?.mode !== "CUSTOM_PRACTICE") return null;

  const minutes = Math.round(timerConfig.durationSeconds / 60);

  return Number.isFinite(minutes) && minutes > 0 ? minutes : null;
}