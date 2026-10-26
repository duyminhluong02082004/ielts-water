/**
 * SOC-02 — achievements and study-journal drafts, as pure rules.
 *
 * An achievement is never stored as "earned": it is recomputed from what the
 * learner actually did (submitted attempts, the streak, AI estimates, saved
 * words) every time it is read or shared. So there is nothing a client can
 * claim, and an achievement disappears if the data behind it does (an
 * account's attempts are deleted with it).
 */

export type AchievementFacts = {
  longestStreak: number;
  completedActivities: number;
  /** Highest band each skill stored or estimated, with the attempt it came from. */
  bestBand: Record<"READING" | "LISTENING" | "WRITING" | "SPEAKING", { band: number; attemptId: string } | null>;
  savedWords: number;
};

type Metric =
  | { kind: "streak" }
  | { kind: "activities" }
  | { kind: "band"; skill: keyof AchievementFacts["bestBand"] }
  | { kind: "words" };

export type AchievementDefinition = {
  key: string;
  title: string;
  description: string;
  icon: string;
  metric: Metric;
  target: number;
};

const SKILL_NAMES = { READING: "Reading", LISTENING: "Listening", WRITING: "Writing", SPEAKING: "Speaking" } as const;

function band(skill: keyof typeof SKILL_NAMES, target: number, estimated: boolean): AchievementDefinition {
  return {
    key: `${skill.toLowerCase()}-band-${String(target).replace(".", "-")}`,
    title: `${SKILL_NAMES[skill]} band ${target}`,
    description: estimated
      ? `Đạt band ước tính ${target} trở lên ở một bài ${SKILL_NAMES[skill]} được AI chấm.`
      : `Đạt band ${target} trở lên ở một bài ${SKILL_NAMES[skill]} đầy đủ.`,
    icon: { READING: "📖", LISTENING: "🎧", WRITING: "✍️", SPEAKING: "🗣️" }[skill],
    metric: { kind: "band", skill },
    target,
  };
}

export const ACHIEVEMENTS: AchievementDefinition[] = [
  { key: "first-activity", title: "Bài đầu tiên", description: "Hoàn thành bài luyện đầu tiên.", icon: "🌱", metric: { kind: "activities" }, target: 1 },
  { key: "activities-10", title: "10 bài luyện", description: "Hoàn thành 10 bài luyện khác nhau.", icon: "📚", metric: { kind: "activities" }, target: 10 },
  { key: "activities-50", title: "50 bài luyện", description: "Hoàn thành 50 bài luyện khác nhau.", icon: "🏅", metric: { kind: "activities" }, target: 50 },
  { key: "streak-3", title: "Chuỗi 3 ngày", description: "Học 3 ngày liên tiếp.", icon: "🔥", metric: { kind: "streak" }, target: 3 },
  { key: "streak-7", title: "Chuỗi 7 ngày", description: "Học 7 ngày liên tiếp.", icon: "🔥", metric: { kind: "streak" }, target: 7 },
  { key: "streak-30", title: "Chuỗi 30 ngày", description: "Học 30 ngày liên tiếp.", icon: "🌟", metric: { kind: "streak" }, target: 30 },
  band("LISTENING", 6, false),
  band("LISTENING", 7, false),
  band("LISTENING", 8, false),
  band("READING", 6, false),
  band("READING", 7, false),
  band("READING", 8, false),
  band("WRITING", 6, true),
  band("WRITING", 7, true),
  band("SPEAKING", 6, true),
  band("SPEAKING", 7, true),
  { key: "words-50", title: "50 từ vựng", description: "Lưu 50 từ vựng vào sổ từ.", icon: "🔤", metric: { kind: "words" }, target: 50 },
  { key: "words-200", title: "200 từ vựng", description: "Lưu 200 từ vựng vào sổ từ.", icon: "📒", metric: { kind: "words" }, target: 200 },
];

export type AchievementStatus = {
  key: string;
  title: string;
  description: string;
  icon: string;
  earned: boolean;
  /** Where the learner stands: e.g. 4 of 7 days, or band 6.5 of 7. */
  progress: { value: number; target: number };
  /** The attempt that earned a band achievement (owner-only links). */
  attemptId: string | null;
};

export function evaluateAchievements(facts: AchievementFacts): AchievementStatus[] {
  return ACHIEVEMENTS.map((definition) => {
    let value = 0;
    let attemptId: string | null = null;
    switch (definition.metric.kind) {
      case "streak":
        value = facts.longestStreak;
        break;
      case "activities":
        value = facts.completedActivities;
        break;
      case "words":
        value = facts.savedWords;
        break;
      case "band": {
        const best = facts.bestBand[definition.metric.skill];
        value = best?.band ?? 0;
        attemptId = best && best.band >= definition.target ? best.attemptId : null;
        break;
      }
    }
    const earned = value >= definition.target;
    return {
      key: definition.key,
      title: definition.title,
      description: definition.description,
      icon: definition.icon,
      earned,
      progress: { value: Math.min(value, definition.target), target: definition.target },
      attemptId,
    };
  });
}

// ---- study journal ----------------------------------------------------------

export type JournalItem = {
  skill: "READING" | "LISTENING" | "WRITING" | "SPEAKING";
  title: string | null;
  kind: string | null;
  section: number | null;
  task: number | null;
  part: number | null;
  score: number | null;
  maxScore: number | null;
  accuracy: number | null;
  bandEstimate: number | null;
  wordCount: number | null;
  speakingSeconds: number | null;
  timeSpentSeconds: number | null;
};

export type JournalSummary = {
  date: string;
  timeZone: string;
  activities: number;
  studySeconds: number;
  items: JournalItem[];
};

/** How many days back a journal entry may be about (today counts as 0). */
export const JOURNAL_DAYS_BACK = 7;

export function describeItem(item: JournalItem): string {
  const name = SKILL_NAMES[item.skill];
  const where = item.task ? `Task ${item.task}` : item.part ? `Part ${item.part}` : item.section ? `Section ${item.section}` : null;
  const label = [name, item.title ?? where].filter(Boolean).join(" · ");
  const facts: string[] = [];
  if (item.score !== null && item.maxScore) facts.push(`${item.score}/${item.maxScore} câu đúng`);
  if (item.bandEstimate !== null) facts.push(`band ${item.bandEstimate}`);
  if (item.wordCount) facts.push(`${item.wordCount} từ`);
  if (item.speakingSeconds) facts.push(`nói ${formatDuration(item.speakingSeconds)}`);
  return facts.length ? `${label}: ${facts.join(", ")}` : label;
}

export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds} giây`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} phút`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} giờ ${rest} phút` : `${hours} giờ`;
}

/** A first draft the learner edits — the facts come from the summary, the reflection is theirs. */
export function draftJournal(summary: JournalSummary): string {
  const [year, month, day] = summary.date.split("-");
  const lines = [`Nhật ký học ngày ${day}/${month}/${year}`, "", "Hôm nay mình đã:"];
  for (const item of summary.items) lines.push(`- ${describeItem(item)}`);
  if (summary.studySeconds > 0) lines.push("", `Tổng thời gian học: ${formatDuration(summary.studySeconds)}.`);
  lines.push("", "Điều mình rút ra: ");
  return lines.join("\n");
}
