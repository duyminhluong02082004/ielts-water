/**
 * PLAN-01 — the pure part of the entry test: raw score to band, scoring, and
 * the per-question-type breakdown. No database, no Nest.
 *
 * The test is short (13 Reading and 10 Listening questions), so the score is
 * scaled to the 40 questions of a full paper and read off the published IELTS
 * conversion tables. That makes every band here an estimate with wide error
 * bars. Everything shown to a learner must say "ước tính".
 */

// Minimum raw score (out of 40) for each band, highest first. IELTS Academic
// Reading and Listening are converted with different tables.
type BandTable = readonly (readonly [minRaw: number, band: number])[];

export const LISTENING_BAND_TABLE: BandTable = [
  [39, 9], [37, 8.5], [35, 8], [32, 7.5], [30, 7], [26, 6.5], [23, 6], [18, 5.5],
  [16, 5], [13, 4.5], [10, 4], [8, 3.5], [6, 3], [4, 2.5],
];

export const ACADEMIC_READING_BAND_TABLE: BandTable = [
  [39, 9], [37, 8.5], [35, 8], [33, 7.5], [30, 7], [27, 6.5], [23, 6], [19, 5.5],
  [15, 5], [13, 4.5], [10, 4], [8, 3.5], [6, 3], [4, 2.5],
];

/** Below the lowest row of the table. */
export const FLOOR_BAND = 2;

export function scaleToForty(correct: number, total: number): number {
  if (total <= 0) return 0;
  const clamped = Math.min(Math.max(correct, 0), total);
  return Math.round((clamped / total) * 40);
}

function bandFor(table: BandTable, correct: number, total: number): number {
  const raw = scaleToForty(correct, total);
  return table.find(([minRaw]) => raw >= minRaw)?.[1] ?? FLOOR_BAND;
}

export const estimateReadingBand = (correct: number, total: number): number => bandFor(ACADEMIC_READING_BAND_TABLE, correct, total);
export const estimateListeningBand = (correct: number, total: number): number => bandFor(LISTENING_BAND_TABLE, correct, total);

/** Round to the nearest half band (ties go up, as IELTS rounds the overall band). */
export function roundToHalfBand(value: number): number {
  return Math.floor(value * 2 + 0.5 + 1e-9) / 2;
}

export function overallBand(readingBand: number, listeningBand: number): number {
  return roundToHalfBand((readingBand + listeningBand) / 2);
}

// --- answers ----------------------------------------------------------------

export function normalizeAnswer(answer: string): string {
  return answer.trim().replace(/\s+/g, " ").toLowerCase();
}

/** Same whitespace-and-case rule Reading and Listening already score with; `accepted` adds authored alternatives. */
export function isAnswerCorrect(answer: string | undefined, correct: string, accepted: readonly string[] = []): boolean {
  if (!answer) return false;
  const given = normalizeAnswer(answer);
  if (!given) return false;
  return [correct, ...accepted].some((candidate) => normalizeAnswer(candidate) === given);
}

export type ScoredQuestion = {
  questionNumber: number;
  questionType: string;
  answer: string;
  correct: boolean;
};

export type KeyedQuestion = {
  questionNumber: number;
  questionType: string;
  correctAnswer: string;
  acceptedAnswers?: readonly string[];
};

/** Scores a set of answers (question number to text) against the keys. Unanswered questions count as wrong. */
export function scoreAnswers(questions: readonly KeyedQuestion[], answers: Readonly<Record<string, string>>): { correct: number; total: number; questions: ScoredQuestion[] } {
  const scored = questions.map((question) => {
    const answer = answers[String(question.questionNumber)] ?? "";
    return {
      questionNumber: question.questionNumber,
      questionType: question.questionType,
      answer,
      correct: isAnswerCorrect(answer, question.correctAnswer, question.acceptedAnswers),
    };
  });
  return { correct: scored.filter((question) => question.correct).length, total: scored.length, questions: scored };
}

export type TypeBreakdownRow = { skill: "READING" | "LISTENING"; questionType: string; correct: number; total: number };

/** Correct/total per skill and question type, in a stable order (skill, then type). */
export function breakdownByType(reading: readonly ScoredQuestion[], listening: readonly ScoredQuestion[]): TypeBreakdownRow[] {
  const rows = new Map<string, TypeBreakdownRow>();
  const add = (skill: TypeBreakdownRow["skill"], questions: readonly ScoredQuestion[]) => {
    for (const question of questions) {
      const key = `${skill}|${question.questionType}`;
      const row = rows.get(key) ?? { skill, questionType: question.questionType, correct: 0, total: 0 };
      row.total += 1;
      if (question.correct) row.correct += 1;
      rows.set(key, row);
    }
  };
  add("READING", reading);
  add("LISTENING", listening);
  return [...rows.values()].sort((a, b) => a.skill.localeCompare(b.skill) || a.questionType.localeCompare(b.questionType));
}

/** Band points still to cover to reach the target; negative when already above it. */
export function gapToTarget(targetBand: number, currentBand: number): number {
  return Math.round((targetBand - currentBand) * 2) / 2;
}

export const TARGET_BANDS: readonly number[] = Array.from({ length: 11 }, (_, index) => 4 + index * 0.5);
export const isValidTargetBand = (value: number): boolean => TARGET_BANDS.includes(value);

// --- retakes (PLAN-03) -------------------------------------------------------------

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

export type Sitting = { start: Date; last: Date; count: number };

/**
 * Groups result times (any order) into sittings. A result belongs to the current sitting while it is less than
 * `redoWindowHours` after the START of that sitting; otherwise it opens a new one. The sitting's representative
 * result is its last one (`last`).
 */
export function groupSittings(takenAts: readonly Date[], redoWindowHours: number): Sitting[] {
  const sorted = [...takenAts].sort((a, b) => a.getTime() - b.getTime());
  const sittings: Sitting[] = [];
  for (const takenAt of sorted) {
    const current = sittings[sittings.length - 1];
    if (current && takenAt.getTime() - current.start.getTime() < redoWindowHours * HOUR_MS) {
      current.last = takenAt;
      current.count += 1;
    } else {
      sittings.push({ start: takenAt, last: takenAt, count: 1 });
    }
  }
  return sittings;
}

export type RetakeStatus = { availableNow: boolean; nextAvailableAt: string | null };

/** Whether a learner may submit the entry test now: always the first time, a redo inside the sitting window, or once the cooldown has passed. */
export function retakeStatus(takenAts: readonly Date[], now: Date, cooldownDays: number, redoWindowHours: number): RetakeStatus {
  const sittings = groupSittings(takenAts, redoWindowHours);
  const latest = sittings[sittings.length - 1];
  if (!latest) return { availableNow: true, nextAvailableAt: null };
  if (now.getTime() - latest.start.getTime() < redoWindowHours * HOUR_MS) return { availableNow: true, nextAvailableAt: null };
  const nextAvailableAt = new Date(latest.last.getTime() + cooldownDays * DAY_MS);
  if (now.getTime() >= nextAvailableAt.getTime()) return { availableNow: true, nextAvailableAt: null };
  return { availableNow: false, nextAvailableAt: nextAvailableAt.toISOString() };
}

/** Staff accounts (demos, teachers checking the flow) are not held to the cooldown; the per-day cap still applies to everyone. */
export const isCooldownExempt = (role: string): boolean => role === "ADMIN" || role === "TEACHER" || role === "MODERATOR";
