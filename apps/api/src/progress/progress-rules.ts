/**
 * The pure rules behind Progress — no database access, so they are tested in
 * isolation. Progress only reads what each skill already stored; the one
 * thing it has to decide itself is which content item an Attempt belongs to,
 * and that is always resolved against the real content catalogue, never by
 * trusting a string pattern alone.
 */

import { mockSlugForLesson } from "../speaking/speaking.schema";

export type ProgressSkill = "READING" | "LISTENING" | "WRITING" | "SPEAKING";

export type Catalog = {
  listening: Map<string, { title: string }>;
  writing: Map<string, { title: string; task: number }>;
  speakingTopics: Map<string, { title: string; part: number }>;
  speakingMockTests: Map<string, { title: string }>;
  /** RD-01: Reading lessons exported from apps/web (reading-content.json). */
  reading: Map<string, { title: string; questions: number }>;
  /**
   * ADM-02: the maps above hold every released item, hidden ones included, so a learner's own completions
   * keep their titles and counts. Keys here (`READING|slug`, `LISTENING|slug`, `WRITING|slug`,
   * `SPEAKING_TOPIC|slug`, `SPEAKING_MOCK|slug`) are the ones an admin has taken down: they are left out of
   * catalogue-wide totals unless the learner completed them (then they count on both sides, never above 100%).
   */
  hidden: Set<string>;
};

export type ResolvedLesson =
  | { skill: "LISTENING"; kind: "FULL_TEST"; title: string; contentSlug: string }
  | { skill: "LISTENING"; kind: "SECTION"; title: string; contentSlug: string; section: number }
  | { skill: "WRITING"; kind: "TASK"; title: string; task: number }
  | { skill: "SPEAKING"; kind: "PART"; title: string; part: number }
  | { skill: "SPEAKING"; kind: "MOCK_TEST"; title: string }
  | { skill: "READING"; kind: "LESSON"; title: string };

// Listening's own content reference for single-section practice
// (ListeningExamPage: `${slug}:section-${n}`).
const LISTENING_SECTION = /^(.+):section-(\d+)$/;

/**
 * Which content item an attempt was for, or null when its lessonId matches
 * nothing that exists (retired content, or test data) — such attempts are
 * never counted as completing anything.
 */
export function resolveLesson(skill: ProgressSkill, lessonId: string, catalog: Catalog): ResolvedLesson | null {
  switch (skill) {
    case "LISTENING": {
      const full = catalog.listening.get(lessonId);
      if (full) return { skill, kind: "FULL_TEST", title: full.title, contentSlug: lessonId };
      const match = LISTENING_SECTION.exec(lessonId);
      const test = match ? catalog.listening.get(match[1]) : undefined;
      return match && test
        ? { skill, kind: "SECTION", title: test.title, contentSlug: match[1], section: Number(match[2]) }
        : null;
    }
    case "WRITING": {
      const task = catalog.writing.get(lessonId);
      return task ? { skill, kind: "TASK", title: task.title, task: task.task } : null;
    }
    case "SPEAKING": {
      const topic = catalog.speakingTopics.get(lessonId);
      if (topic) return { skill, kind: "PART", title: topic.title, part: topic.part };
      // spk-live-* is a mock test taken with the AI examiner (AI-05).
      const mock = catalog.speakingMockTests.get(mockSlugForLesson(lessonId));
      return mock ? { skill, kind: "MOCK_TEST", title: mock.title } : null;
    }
    case "READING": {
      const lesson = catalog.reading.get(lessonId);
      return lesson ? { skill, kind: "LESSON", title: lesson.title } : null;
    }
  }
}

export const ACTIVITY_RANGES = ["7d", "30d", "90d", "all"] as const;
export type ActivityRange = (typeof ACTIVITY_RANGES)[number];
const RANGE_DAYS: Record<Exclude<ActivityRange, "all">, number> = { "7d": 7, "30d": 30, "90d": 90 };
const DAY_MS = 86_400_000;
// "All time" stays daily up to this span, then switches to months so a long
// history is still a readable chart.
const MAX_DAILY_BUCKETS = 90;

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** YYYY-MM-DD of `date` as seen in `timeZone`. */
export function dayKey(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

export type Buckets = { granularity: "day" | "month"; keys: string[]; since: Date | null };

/**
 * The buckets a chart shows, oldest first, in the learner's time zone.
 * `firstActivity` only matters for "all": the chart starts where their
 * history starts.
 */
export function buildBuckets(range: ActivityRange, timeZone: string, now: Date, firstActivity: Date | null): Buckets {
  if (range !== "all") {
    const days = RANGE_DAYS[range];
    const keys = Array.from({ length: days }, (_, index) => dayKey(new Date(now.getTime() - (days - 1 - index) * DAY_MS), timeZone));
    // One extra day of margin: the bucket keys, not this bound, decide what counts.
    return { granularity: "day", keys, since: new Date(now.getTime() - (days + 1) * DAY_MS) };
  }

  if (!firstActivity) return { granularity: "day", keys: [], since: null };

  const spanDays = Math.floor((now.getTime() - firstActivity.getTime()) / DAY_MS) + 1;
  if (spanDays <= MAX_DAILY_BUCKETS) {
    const keys: string[] = [];
    for (let time = firstActivity.getTime(); ; time += DAY_MS) {
      const key = dayKey(new Date(time), timeZone);
      if (keys[keys.length - 1] !== key) keys.push(key);
      if (key === dayKey(now, timeZone) || time > now.getTime()) break;
    }
    return { granularity: "day", keys, since: null };
  }

  const keys: string[] = [];
  const last = dayKey(now, timeZone).slice(0, 7);
  let [year, month] = dayKey(firstActivity, timeZone).slice(0, 7).split("-").map(Number);
  for (;;) {
    const key = `${year}-${String(month).padStart(2, "0")}`;
    keys.push(key);
    if (key === last) break;
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return { granularity: "month", keys, since: null };
}

export function bucketKeyFor(date: Date, timeZone: string, granularity: "day" | "month"): string {
  const key = dayKey(date, timeZone);
  return granularity === "day" ? key : key.slice(0, 7);
}

/** The YYYY-MM-DD day `offset` days away from `day` (calendar arithmetic, zone-free). */
export function shiftDay(day: string, offset: number): string {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, date + offset)).toISOString().slice(0, 10);
}

export type Streak = { current: number; longest: number; activeToday: boolean };

/**
 * A study day is any day with at least one completed activity. The current
 * streak runs back from today — or from yesterday while today is still open,
 * so a learner who has not studied *yet* today has not lost their streak.
 * Missing a whole day resets it.
 */
export function computeStreak(activeDays: Set<string>, today: string): Streak {
  const activeToday = activeDays.has(today);
  let current = 0;
  let cursor = activeToday ? today : shiftDay(today, -1);
  while (activeDays.has(cursor)) {
    current += 1;
    cursor = shiftDay(cursor, -1);
  }

  let longest = 0;
  let run = 0;
  let previous: string | null = null;
  for (const day of [...activeDays].sort()) {
    run = previous !== null && shiftDay(previous, 1) === day ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = day;
  }

  return { current, longest, activeToday };
}

export function percentage(part: number, whole: number): number {
  return whole === 0 ? 0 : Math.round((part / whole) * 1000) / 10;
}

/**
 * What finishing a content item takes, read from the content tables — the
 * study streak only counts attempts that actually did the work, not ones that
 * were opened and submitted straight away.
 */
export type CompletionTarget =
  | { skill: "LISTENING"; questions: number }
  | { skill: "READING"; questions: number }
  | { skill: "WRITING"; minimumWords: number }
  | { skill: "SPEAKING"; questions: { key: string; part: number }[] };

/** What a submitted attempt actually contains. */
export type AttemptEffort = {
  /** Distinct questions with a non-blank answer. */
  answered: number;
  /** Words in the longest essay response. */
  words: number;
  /** questionKey → recorded duration in ms. */
  recordings: Map<string, number>;
};

export const REAL_COMPLETION = {
  /** Listening and Reading: at least half of the questions answered. */
  listeningAnsweredShare: 0.5,
  /** Writing: at least half of the task's minimum word count. */
  writingWordShare: 0.5,
  /** Speaking Part 2: the cue-card answer must run at least this long. */
  cueCardMinMs: 30_000,
} as const;

export function isRealCompletion(target: CompletionTarget, effort: AttemptEffort): boolean {
  switch (target.skill) {
    case "LISTENING":
    case "READING":
      return target.questions > 0 && effort.answered >= target.questions * REAL_COMPLETION.listeningAnsweredShare;
    case "WRITING":
      return target.minimumWords > 0 && effort.words >= target.minimumWords * REAL_COMPLETION.writingWordShare;
    case "SPEAKING":
      return (
        target.questions.length > 0 &&
        target.questions.every(({ key, part }) => {
          const durationMs = effort.recordings.get(key);
          return durationMs !== undefined && (part !== 2 || durationMs >= REAL_COMPLETION.cueCardMinMs);
        })
      );
  }
}
