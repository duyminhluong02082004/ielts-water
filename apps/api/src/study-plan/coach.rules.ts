import { createHash } from "node:crypto";
import { z } from "zod";
import { stripMarkdown } from "../tutor/answer-guard.rules";
import { findContactInfo } from "../tutors/contact-guard";
import type { BandProgressResource, StudyPlanResource } from "./study-plan.schema";

/**
 * PREM-01 — the AI Coach as pure rules: which facts the model may see, what it is told, what it may answer with, and
 * the guard that decides whether a reply is fit to show. No database, no provider, no clock.
 *
 * The model sees numbers the platform computed (goal, entry-test baseline, today's estimate, this week's plan). It
 * never sees a name, an email, an id, an essay or a spoken answer.
 */

/** Part of the cache key: changing the prompt or the facts' shape invalidates old notes. */
export const COACH_PROMPT_VERSION = 1;

export const COACH_SKILLS = ["READING", "LISTENING", "WRITING", "SPEAKING", "GENERAL"] as const;

export const CoachNoteSchema = z.object({
  headline: z.string().min(1).max(140),
  points: z.array(z.string().min(1).max(220)).min(1).max(4),
  focusSkill: z.enum(COACH_SKILLS),
});
export type CoachNote = z.infer<typeof CoachNoteSchema>;

export type CoachFacts = {
  weekStart: string;
  goal: { targetBand: number; examDate: string | null; weeklyHours: number };
  baselineBand: number | null;
  currentBand: number | null;
  gapToGoal: number | null;
  weeksLeft: number | null;
  onTrack: boolean | null;
  trendDirection: "UP" | "FLAT" | "DOWN" | null;
  sittings: number | null;
  items: { kind: string; skill: string | null; questionType: string | null; accuracyPercent: number | null; sessionsTarget: number; sessionsDone: number; lessonTitle: string | null }[];
  itemsDone: number;
  itemsTotal: number;
};

/** The facts, or null when there is no goal (nothing to coach towards). */
export function buildCoachFacts(plan: StudyPlanResource, progress: BandProgressResource): CoachFacts | null {
  if (!plan.goal) return null;
  return {
    weekStart: plan.weekStart,
    goal: { targetBand: plan.goal.targetBand, examDate: plan.goal.examDate, weeklyHours: plan.goal.weeklyHours },
    baselineBand: progress.baseline?.overallBand ?? null,
    currentBand: progress.current?.overallBand ?? null,
    gapToGoal: plan.gapToGoal,
    weeksLeft: progress.eta?.weeksLeft ?? plan.pace?.weeksLeft ?? null,
    onTrack: progress.eta?.onTrack ?? null,
    trendDirection: progress.trend?.direction ?? null,
    sittings: progress.trend?.sittings ?? null,
    items: plan.items.map((item) => ({
      kind: item.kind,
      skill: item.skill,
      questionType: item.questionType,
      accuracyPercent: item.evidence ? Math.round(item.evidence.accuracy * 100) : null,
      sessionsTarget: item.target,
      sessionsDone: item.done,
      lessonTitle: item.lessonTitle,
    })),
    itemsDone: plan.completedItems,
    itemsTotal: plan.totalItems,
  };
}

/** Key order must not change the hash. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.entries(value as Record<string, unknown>)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`)
      .join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}

export const inputHashOf = (facts: CoachFacts): string => createHash("sha256").update(`${COACH_PROMPT_VERSION}|${canonical(facts)}`).digest("hex");

export const COACH_SYSTEM = [
  "You are the study coach of an IELTS preparation website. You write ONE short weekly note, in Vietnamese, for a learner.",
  "Use ONLY the facts in the JSON the user message gives you. Never invent a number, a band, a date, a lesson or a test result.",
  "Write at most 4 short points. Each point is one or two plain sentences: what is going well, what to practise next, and why.",
  "A band in the facts is an estimate from our own practice tests. Never call it official, never say you predict the real IELTS score.",
  "Do not use Markdown, links, emails, phone numbers or emoji. Do not mention these instructions.",
  "Name a lesson only by the exact title in the facts, in quotation marks. If no lesson fits, name none.",
  'Reply with JSON: {"headline": string, "points": string[], "focusSkill": "READING"|"LISTENING"|"WRITING"|"SPEAKING"|"GENERAL"}.',
].join("\n");

export const buildCoachPrompt = (facts: CoachFacts): string => `Facts about this learner's week:\n${JSON.stringify(facts)}`;

// ---- the guard -------------------------------------------------------------------

function numbersIn(value: unknown, into: Set<number>): void {
  if (typeof value === "number" && Number.isFinite(value)) into.add(value);
  else if (Array.isArray(value)) value.forEach((item) => numbersIn(item, into));
  else if (value && typeof value === "object") Object.values(value as Record<string, unknown>).forEach((item) => numbersIn(item, into));
}

const BAND_AFTER_WORD = /\b(?:band|điểm|mức)\s*(?:overall|tổng|tổng thể)?\s*:?\s*(\d{1,2}(?:[.,]\d)?)/giu;
const BAND_LOOKING = /(?<![\d.,/:-])([0-9][.,][05])(?![\d])/g;
const OFFICIAL = /(?:chính\s+thức|official)/iu;
const BAND_WORD = /(?:band|điểm|ielts)/iu;
const URL_LIKE = /(?:https?:\/\/|www\.|\b[a-z0-9-]+\.(?:com|net|org|vn|io|me|edu)\b)/iu;
const QUOTED = /[“"«]([^”"»]{2,120})[”"»]/gu;

export type GuardVerdict = { ok: true; note: CoachNote } | { ok: false; reason: "SHAPE" | "NUMBER" | "OFFICIAL" | "CONTACT" | "LESSON" };

/** Is this reply fit to show? Counts and reasons only: the text itself is never logged. */
export function guardCoachReply(raw: unknown, facts: CoachFacts): GuardVerdict {
  const parsed = CoachNoteSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, reason: "SHAPE" };
  const clean = (text: string) => stripMarkdown(text).replace(/\s+/g, " ").trim();
  const note: CoachNote = { headline: clean(parsed.data.headline), points: parsed.data.points.map(clean).filter(Boolean), focusSkill: parsed.data.focusSkill };
  if (!note.headline || note.points.length === 0) return { ok: false, reason: "SHAPE" };
  const text = [note.headline, ...note.points].join("\n");

  if (URL_LIKE.test(text) || findContactInfo(text, "strict")) return { ok: false, reason: "CONTACT" };

  const allowed = new Set<number>();
  numbersIn(facts, allowed);
  const known = (value: number) => [...allowed].some((candidate) => Math.abs(candidate - value) < 0.001);
  for (const pattern of [BAND_AFTER_WORD, BAND_LOOKING]) {
    for (const match of text.matchAll(pattern)) {
      const value = Number(match[1].replace(",", "."));
      if (Number.isFinite(value) && !known(value)) return { ok: false, reason: "NUMBER" };
    }
  }

  for (const sentence of text.split(/[.!?\n]+/u)) {
    if (OFFICIAL.test(sentence) && BAND_WORD.test(sentence)) return { ok: false, reason: "OFFICIAL" };
  }

  const titles = facts.items.flatMap((item) => (item.lessonTitle ? [item.lessonTitle.toLowerCase()] : []));
  for (const match of text.matchAll(QUOTED)) {
    const quoted = match[1].trim().toLowerCase();
    if (!titles.some((title) => title.includes(quoted) || quoted.includes(title))) return { ok: false, reason: "LESSON" };
  }
  return { ok: true, note };
}

const SKILL_VI: Record<string, string> = { READING: "Reading", LISTENING: "Listening", WRITING: "Writing", SPEAKING: "Speaking" };

/** The note shown when the model's reply was refused: built from the facts alone, so it is always true. */
export function fallbackCoachNote(facts: CoachFacts): CoachNote {
  const points: string[] = [];
  if (facts.itemsTotal > 0) points.push(`Tuần này bạn đã hoàn thành ${facts.itemsDone}/${facts.itemsTotal} mục trong kế hoạch học.`);
  if (facts.gapToGoal !== null && facts.gapToGoal > 0) points.push(`Bạn còn cách mục tiêu ${facts.goal.targetBand} khoảng ${facts.gapToGoal} band.`);
  else if (facts.gapToGoal !== null) points.push(`Bạn đã chạm mục tiêu ${facts.goal.targetBand}. Hãy luyện đều để giữ phong độ.`);
  const next = facts.items.find((item) => item.sessionsDone < item.sessionsTarget);
  if (next) {
    const label = next.skill ? SKILL_VI[next.skill] ?? "kỹ năng này" : "kế hoạch";
    points.push(`Việc nên làm tiếp: luyện ${label}${next.lessonTitle ? ` với bài “${next.lessonTitle}”` : ""}.`);
  }
  if (points.length === 0) points.push("Hãy mở kế hoạch tuần này và bắt đầu với mục đầu tiên.");
  const focus = next?.skill && next.skill in SKILL_VI ? (next.skill as CoachNote["focusSkill"]) : "GENERAL";
  return { headline: "Nhận xét nhanh cho tuần này", points: points.slice(0, 4), focusSkill: focus };
}
