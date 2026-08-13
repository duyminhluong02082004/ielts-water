import { getRemainingSeconds } from "./timerUtils";
import type {
  ReadingAttemptDraft,
  ReadingDraftTimerConfig,
  ReadingDraftTimerMode,
} from "../../storage/reading-exam/attemptDraftStorage";

const VALID_TIMER_MODES: ReadingDraftTimerMode[] = [
  "STRICT_EXAM",
  "CUSTOM_PRACTICE",
  "UNTIMED",
];

function isValidTimerMode(value: unknown): value is ReadingDraftTimerMode {
  return (
    typeof value === "string" &&
    (VALID_TIMER_MODES as string[]).includes(value)
  );
}

function isFiniteNonNegativeNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isValidTimerConfig(
  value: ReadingAttemptDraft["timerConfig"],
): value is ReadingDraftTimerConfig {
  return (
    !!value &&
    isValidTimerMode(value.mode) &&
    isFiniteNonNegativeNumber(value.durationSeconds) &&
    typeof value.autoSubmitOnExpire === "boolean"
  );
}

function isValidStartedAt(value: unknown): value is string {
  return typeof value === "string" && !Number.isNaN(new Date(value).getTime());
}

// The one place that decides what a draft's timer actually is. Reads the
// canonical nested `timerConfig` first; only falls back to the legacy
// flattened fields (timerMode/timerDurationSeconds/autoSubmitOnExpire) for
// drafts saved before `timerConfig` existed. Never invents a timer config
// from anything outside the draft itself (no current-URL/route defaults
// here) — a draft with genuinely insufficient timer data must resolve to
// `null`, not a guess, so the caller can treat it as unsupported legacy
// data instead of silently combining an old startedAt with an unrelated
// current-route duration.
export function normalizeDraftTimerConfig(
  draft: ReadingAttemptDraft,
): ReadingDraftTimerConfig | null {
  if (isValidTimerConfig(draft.timerConfig)) {
    return draft.timerConfig;
  }

  if (
    isValidTimerMode(draft.timerMode) &&
    isFiniteNonNegativeNumber(draft.timerDurationSeconds)
  ) {
    return {
      mode: draft.timerMode,
      durationSeconds: draft.timerDurationSeconds,
      autoSubmitOnExpire:
        typeof draft.autoSubmitOnExpire === "boolean"
          ? draft.autoSubmitOnExpire
          : draft.timerMode === "STRICT_EXAM",
    };
  }

  return null;
}

export type ReadingDraftResumeResolution =
  | { kind: "untimed"; timerConfig: ReadingDraftTimerConfig }
  | {
      kind: "practice";
      timerConfig: ReadingDraftTimerConfig;
      remainingSeconds: number;
    }
  | {
      kind: "strict-exam-active";
      timerConfig: ReadingDraftTimerConfig;
      startedAt: string;
      remainingSeconds: number;
    }
  | {
      kind: "strict-exam-expired";
      timerConfig: ReadingDraftTimerConfig;
      startedAt: string;
    }
  | { kind: "unsupported" };

// Classifies a saved draft into exactly one resumable shape, independent
// of the current route/URL. This is the single place that decides
// "expired Strict Exam" vs. "still-active Strict Exam" vs. "Practice
// (always resumable, absence never penalizes it)" vs. "we don't have
// enough to safely resume this." The ordinary in-attempt auto-submit
// effect must not be the thing deciding what an already-abandoned draft
// means — this function is.
export function classifyReadingDraftResume(
  draft: ReadingAttemptDraft,
  nowMs: number,
): ReadingDraftResumeResolution {
  const timerConfig = normalizeDraftTimerConfig(draft);

  if (!timerConfig) {
    return { kind: "unsupported" };
  }

  if (timerConfig.mode === "UNTIMED") {
    return { kind: "untimed", timerConfig };
  }

  if (timerConfig.mode === "CUSTOM_PRACTICE") {
    // Practice pauses while the learner is away: resume from whatever was
    // saved, never from real elapsed absence time. A missing/invalid save
    // falls back to the full duration rather than 0, so a draft that was
    // never actually ticked down doesn't look pre-expired.
    const savedRemaining = draft.remainingSecondsAtSave;

    const remainingSeconds = isFiniteNonNegativeNumber(savedRemaining)
      ? Math.min(timerConfig.durationSeconds, savedRemaining)
      : timerConfig.durationSeconds;

    return { kind: "practice", timerConfig, remainingSeconds };
  }

  // STRICT_EXAM: real wall-clock time, so we need a valid startedAt to
  // measure absence against.
  if (!isValidStartedAt(draft.startedAt)) {
    return { kind: "unsupported" };
  }

  const remainingSeconds = getRemainingSeconds({
    startedAt: draft.startedAt,
    durationSeconds: timerConfig.durationSeconds,
    now: new Date(nowMs),
  });

  if (remainingSeconds <= 0) {
    return {
      kind: "strict-exam-expired",
      timerConfig,
      startedAt: draft.startedAt,
    };
  }

  return {
    kind: "strict-exam-active",
    timerConfig,
    startedAt: draft.startedAt,
    remainingSeconds,
  };
}
