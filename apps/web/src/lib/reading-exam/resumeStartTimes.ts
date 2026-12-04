/**
 * The two start times of a resumed Reading draft.
 *
 *  - `timerStartedAt` is what the countdown is computed from. For a paused Practice run it is SYNTHETIC
 *    ("now minus the time already used") so the clock continues from the saved remaining seconds.
 *  - `originalStartedAt` is when the learner really began. It is the only one saved to the account: the API
 *    accepts a lesson hidden after that moment for 24 h, and a synthetic "now" would look like a new start.
 *
 * A draft saved before `originalStartedAt` existed falls back to its `startedAt` — and a Practice draft that was
 * resumed (and re-saved) before that field existed may already carry a synthetic start; nothing can recover the
 * real one, so such a draft is submitted with what it has. A stored `originalStartedAt` is only trusted when it is a
 * valid time that is not in the future; otherwise it is ignored.
 */
export function resumeStartTimes(
  draft: { startedAt: string; originalStartedAt?: string },
  practice: { durationSeconds: number; remainingSeconds: number } | null,
  now: number,
): { timerStartedAt: string; originalStartedAt: string } {
  const stored = draft.originalStartedAt ? Date.parse(draft.originalStartedAt) : NaN;
  const originalStartedAt = !Number.isNaN(stored) && stored <= now ? (draft.originalStartedAt as string) : draft.startedAt;
  if (!practice) return { timerStartedAt: draft.startedAt, originalStartedAt };
  const used = Math.max(0, practice.durationSeconds - practice.remainingSeconds);
  return { timerStartedAt: new Date(now - used * 1000).toISOString(), originalStartedAt };
}
