function isSafeIdSegment(value: string) {
  return /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(value);
}

export function getReadingLessonStartPath(testId: string) {
  return `/reading/${testId}/start`;
}

export function getAttemptReviewPath(testId: string, attemptId: string) {
  return `/reading/${testId}/attempts/${attemptId}`;
}

// The single place that decides where Attempt Review's explicit Back
// control (and the history-safe navigation that opens Review in the
// first place) is allowed to send the learner. A candidate is never
// trusted merely because it starts with "/" — every candidate is
// checked against a small allowlist scoped to THIS lesson, and anything
// that doesn't match — an /exam route (this lesson's or another's),
// another lesson's data entirely, an external URL, a "javascript:" URI,
// or a malformed value — falls back to the lesson's own safe start page.
// This is the only thing standing between an attacker-crafted
// `?returnTo=` value and an open redirect / an implicit re-entry into an
// active timed attempt, so keep it conservative rather than clever.
export function resolveAttemptReviewReturnTarget({
  testId,
  candidate,
}: {
  testId: string;
  candidate?: string | null;
}): string {
  const fallback = getReadingLessonStartPath(testId);

  if (!testId || !isSafeIdSegment(testId)) return fallback;
  if (!candidate) return fallback;

  // Must be a same-origin, absolute-path candidate: exactly one leading
  // "/" (never "//host/..." — a protocol-relative URL the browser treats
  // as a different origin), and never carrying a URL scheme before the
  // first path segment (rules out "javascript:", "https://...", etc.).
  if (!candidate.startsWith("/") || candidate.startsWith("//")) {
    return fallback;
  }

  if (/^[a-z][a-z0-9+.-]*:/i.test(candidate)) {
    return fallback;
  }

  if (candidate === fallback) {
    return fallback;
  }

  const attemptsPrefix = `/reading/${testId}/attempts/`;

  if (candidate.startsWith(attemptsPrefix)) {
    const attemptId = candidate.slice(attemptsPrefix.length);

    if (isSafeIdSegment(attemptId)) {
      return getAttemptReviewPath(testId, attemptId);
    }
  }

  return fallback;
}
