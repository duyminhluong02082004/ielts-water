export type ReadingTimerSnapshot = {
  startedAt: string;
  durationSeconds: number;
  pausedAt?: string;
  accumulatedPausedSeconds?: number;
};

export function getElapsedSecondsFromStart(startedAt: string, now = new Date()) {
  const startedTime = new Date(startedAt).getTime();
  const nowTime = now.getTime();

  if (Number.isNaN(startedTime)) return 0;

  return Math.max(0, Math.floor((nowTime - startedTime) / 1000));
}

export function getRemainingSeconds(params: {
  startedAt: string;
  durationSeconds: number;
  accumulatedPausedSeconds?: number;
  now?: Date;
}) {
  const elapsedSeconds = getElapsedSecondsFromStart(
    params.startedAt,
    params.now ?? new Date(),
  );

  const effectiveElapsed = Math.max(
    0,
    elapsedSeconds - (params.accumulatedPausedSeconds ?? 0),
  );

  return Math.max(0, params.durationSeconds - effectiveElapsed);
}

export function formatTimer(seconds: number) {
  const safeSeconds = Math.max(0, seconds);
  const minutes = Math.floor(safeSeconds / 60);
  const remainingSeconds = safeSeconds % 60;

  return `${minutes}:${remainingSeconds.toString().padStart(2, "0")}`;
}

export function isTimerExpired(seconds: number) {
  return seconds <= 0;
}