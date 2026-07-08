import type { ReadingLesson } from "../../types/reading.types";
import type { ReadingAttemptMode } from "../../storage/reading-exam/attemptDraftStorage";

export type ReadingRouteTimerMode =
  | "STRICT_EXAM"
  | "CUSTOM_PRACTICE"
  | "UNTIMED";

export type ReadingRouteTimerConfig = {
  mode: ReadingRouteTimerMode;
  durationSeconds: number;
  autoSubmitOnExpire: boolean;
};

export type ReadingRouteConfig = {
  attemptMode: ReadingAttemptMode;
  timerConfig: ReadingRouteTimerConfig;
  canUseTimedTest: boolean;
  safePracticeMinutes: number;
};

type SearchParamsLike = {
  get(name: string): string | null;
};

const PRACTICE_MIN_MINUTES = 10;
const PRACTICE_MAX_MINUTES = 180;
const DEFAULT_PRACTICE_MINUTES = 30;
const OFFICIAL_READING_TEST_MINUTES = 60;

function clampPracticeMinutes(minutes: number) {
  if (!Number.isFinite(minutes)) return DEFAULT_PRACTICE_MINUTES;

  return Math.min(
    PRACTICE_MAX_MINUTES,
    Math.max(PRACTICE_MIN_MINUTES, Math.round(minutes)),
  );
}

function getLessonQuestionCount(lesson: ReadingLesson) {
  return lesson.questions.length;
}

function getLessonPassageCount(lesson: ReadingLesson) {
  const passageNumbers = new Set<number>();

  lesson.questions.forEach((question) => {
    if (typeof question.passageNumber === "number") {
      passageNumbers.add(question.passageNumber);
    }
  });

  if (passageNumbers.size > 0) {
    return passageNumbers.size;
  }

  if (typeof lesson.passageNumber === "number") {
    return lesson.passageNumber;
  }

  return 1;
}

function getFallbackPracticeMinutes(lesson: ReadingLesson) {
  if (
    typeof lesson.estimatedTimeMinutes === "number" &&
    lesson.estimatedTimeMinutes > 0
  ) {
    return clampPracticeMinutes(
      Math.max(DEFAULT_PRACTICE_MINUTES, lesson.estimatedTimeMinutes),
    );
  }

  return DEFAULT_PRACTICE_MINUTES;
}

function getCanUseTimedTest(lesson: ReadingLesson) {
  const passageCount = getLessonPassageCount(lesson);
  const questionCount = getLessonQuestionCount(lesson);

  return passageCount === 3 && questionCount >= 36 && questionCount <= 42;
}

function getSafePracticeMinutes(
  rawMinutes: string | null,
  fallbackPracticeMinutes: number,
) {
  const parsedMinutes = Number(rawMinutes);

  if (!Number.isFinite(parsedMinutes)) {
    return fallbackPracticeMinutes;
  }

  return clampPracticeMinutes(parsedMinutes);
}

function getSafeAttemptMode(
  rawMode: string | null,
  canUseTimedTest: boolean,
): ReadingAttemptMode {
  if (rawMode === "study") return "STUDY";
  if (rawMode === "practice") return "PRACTICE";

  if ((rawMode === "exam" || rawMode === "timed") && canUseTimedTest) {
    return "EXAM";
  }

  return "PRACTICE";
}

function getTimerConfigForMode({
  attemptMode,
  safePracticeMinutes,
}: {
  attemptMode: ReadingAttemptMode;
  safePracticeMinutes: number;
}): ReadingRouteTimerConfig {
  if (attemptMode === "STUDY") {
    return {
      mode: "UNTIMED",
      durationSeconds: 0,
      autoSubmitOnExpire: false,
    };
  }

  if (attemptMode === "EXAM") {
    return {
      mode: "STRICT_EXAM",
      durationSeconds: OFFICIAL_READING_TEST_MINUTES * 60,
      autoSubmitOnExpire: true,
    };
  }

  return {
    mode: "CUSTOM_PRACTICE",
    durationSeconds: safePracticeMinutes * 60,
    autoSubmitOnExpire: false,
  };
}

export function getReadingRouteConfig({
  lesson,
  searchParams,
}: {
  lesson: ReadingLesson;
  searchParams: SearchParamsLike;
}): ReadingRouteConfig {
  const canUseTimedTest = getCanUseTimedTest(lesson);
  const fallbackPracticeMinutes = getFallbackPracticeMinutes(lesson);

  const safePracticeMinutes = getSafePracticeMinutes(
    searchParams.get("minutes"),
    fallbackPracticeMinutes,
  );

  const attemptMode = getSafeAttemptMode(
    searchParams.get("mode"),
    canUseTimedTest,
  );

  const timerConfig = getTimerConfigForMode({
    attemptMode,
    safePracticeMinutes,
  });

  return {
    attemptMode,
    timerConfig,
    canUseTimedTest,
    safePracticeMinutes,
  };
}