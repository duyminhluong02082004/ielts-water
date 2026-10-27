/**
 * ARN-01 / LDR-01 — the Arena's pure rules: the Elo update, how an answer
 * scores, how questions are built from authored vocabulary, and what a client
 * may see of a question. No I/O here, so every rule is unit-tested.
 */

// ---- timing -----------------------------------------------------------------

export const ARENA = {
  questions: 10,
  /** Time to answer one question. */
  roundMs: 15_000,
  /** "3, 2, 1" before the first question. */
  countdownMs: 3_000,
  /** The correct answer stays on screen before the next question. */
  revealMs: 2_500,
  /** A ranked player away longer than this forfeits. */
  disconnectForfeitMs: 20_000,
  /** Ranked games between the same two players that count toward rating each day. */
  ratedPairPerDay: 3,
  /** How often the server looks through the queue for pairs. */
  matchTickMs: 2_000,
} as const;

// ---- Elo ------------------------------------------------------------------------

export const START_RATING = 1200;
export const RATING_FLOOR = 100;

/** Probability that a player rated `a` beats one rated `b`. */
export function expectedScore(a: number, b: number): number {
  return 1 / (1 + 10 ** ((b - a) / 400));
}

/** Larger steps while a rating is still finding its level, smaller at the top. */
export function kFactor(rating: number, gamesPlayed: number): number {
  if (gamesPlayed < 10) return 40;
  if (rating >= 2400) return 10;
  return 20;
}

export type EloPlayer = { rating: number; gamesPlayed: number };

/** New ratings after one game. `scoreA` is 1 (A won), 0.5 (draw) or 0 (A lost). */
export function updateRatings(a: EloPlayer, b: EloPlayer, scoreA: 0 | 0.5 | 1): { a: number; b: number } {
  const expectedA = expectedScore(a.rating, b.rating);
  const nextA = Math.round(a.rating + kFactor(a.rating, a.gamesPlayed) * (scoreA - expectedA));
  const nextB = Math.round(b.rating + kFactor(b.rating, b.gamesPlayed) * (1 - scoreA - (1 - expectedA)));
  return { a: Math.max(RATING_FLOOR, nextA), b: Math.max(RATING_FLOOR, nextB) };
}

// ---- scoring ----------------------------------------------------------------------

/**
 * 100 for a right answer, plus up to 9 for answering quickly; a wrong or late
 * answer scores 0. The bonus stays under 10 so that over 10 questions it can
 * never outweigh one more right answer: the score orders players the same
 * way decideResult does.
 */
export const SPEED_BONUS_MAX = 9;

export function pointsFor(correct: boolean, ms: number, roundMs: number = ARENA.roundMs): number {
  if (!correct || ms < 0 || ms > roundMs) return 0;
  return 100 + Math.round((SPEED_BONUS_MAX * (roundMs - ms)) / roundMs);
}

/** What decides a match, per player: right answers, and the time spent on them. */
export type Tally = { correct: number; correctMs: number };

/**
 * The winner is (1) whoever has more right answers; (2) with as many, whoever
 * spent less time on their right answers, measured by the server in
 * milliseconds, so the one who answered sooner wins; (3) a draw only when both
 * are equal to the millisecond. Time on wrong answers does not count, so
 * guessing fast earns nothing.
 */
export function decideResult(mine: Tally, theirs: Tally): "WIN" | "LOSS" | "DRAW" {
  if (mine.correct !== theirs.correct) return mine.correct > theirs.correct ? "WIN" : "LOSS";
  if (mine.correctMs !== theirs.correctMs) return mine.correctMs < theirs.correctMs ? "WIN" : "LOSS";
  return "DRAW";
}

// ---- matchmaking --------------------------------------------------------------

/**
 * How far apart two ratings may be for a pairing, by how long someone has
 * waited: within 100 at once, 50 wider every 5 s, anyone after a minute.
 * Close games first, but nobody waits forever.
 */
export function ratingWindow(waitedMs: number): number {
  if (waitedMs >= 60_000) return Number.POSITIVE_INFINITY;
  return 100 + 50 * Math.floor(waitedMs / 5_000);
}

export type Seeker = { userId: string; mode: "VOCAB_DUEL" | "GAP_FILL"; rating: number; since: number };

/**
 * Pairs from a queue. The longest-waiting person goes first and is matched to
 * the closest rating within the wider of the two windows (a long wait helps
 * both sides); equal gaps go to whoever has waited longer. Nobody is used
 * twice, nobody meets themselves, and `blocked(a, b)` keeps apart people who
 * blocked each other.
 */
export function pairQueue(queue: Seeker[], now: number, blocked: (a: string, b: string) => boolean): [Seeker, Seeker][] {
  const pairs: [Seeker, Seeker][] = [];
  const taken = new Set<string>();
  const byWait = [...queue].sort((a, b) => a.since - b.since);
  for (const seeker of byWait) {
    if (taken.has(seeker.userId)) continue;
    let best: Seeker | null = null;
    let bestGap = Number.POSITIVE_INFINITY;
    for (const other of byWait) {
      if (other.userId === seeker.userId || taken.has(other.userId) || other.mode !== seeker.mode || blocked(seeker.userId, other.userId)) continue;
      const gap = Math.abs(other.rating - seeker.rating);
      if (gap > Math.max(ratingWindow(now - seeker.since), ratingWindow(now - other.since))) continue;
      // byWait is oldest first, so a strict "<" keeps the longer wait on a tie.
      if (gap < bestGap) {
        best = other;
        bestGap = gap;
      }
    }
    if (best) {
      taken.add(seeker.userId);
      taken.add(best.userId);
      pairs.push([seeker, best]);
    }
  }
  return pairs;
}

// ---- questions ----------------------------------------------------------------------

export type ArenaMode = "VOCAB_DUEL" | "GAP_FILL";

/** An authored vocabulary entry (Speaking and Listening vocabulary lists). */
export type VocabEntry = { word: string; meaning: string; partOfSpeech: string | null; example: string | null };

export type ArenaQuestion = {
  prompt: string;
  options: string[];
  /** Index into `options`. Server only. */
  answer: number;
  /** Shown with the answer after the round: the word, its meaning, the example. */
  explanation: string;
};

/** What a player sees while a question is open: never the answer. */
export type PublicQuestion = { index: number; total: number; prompt: string; options: string[] };

export function publicQuestion(question: ArenaQuestion, index: number, total: number): PublicQuestion {
  return { index, total, prompt: question.prompt, options: [...question.options] };
}

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * The example with the word blanked out, or null when the word does not
 * appear in it as a whole word (an inflected ending is blanked with it:
 * "colleagues" for "colleague").
 */
export function blankOut(example: string, word: string): string | null {
  const pattern = new RegExp(`\\b${escapeRegExp(word)}[a-z]{0,3}\\b`, "i");
  if (!pattern.test(example)) return null;
  return example.replace(pattern, "_____");
}

/** Deterministic shuffle for a given random source, so tests can pin it. */
export function shuffle<T>(items: T[], random: () => number): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [copy[index], copy[swap]] = [copy[swap], copy[index]];
  }
  return copy;
}

/**
 * `count` questions from the pool: each with three distractors, preferring
 * words of the same part of speech so the right answer cannot be guessed from
 * its form. Entries that cannot make a fair question are skipped.
 */
export function buildQuestions(pool: VocabEntry[], mode: ArenaMode, count: number, random: () => number = Math.random): ArenaQuestion[] {
  const unique = new Map<string, VocabEntry>();
  for (const entry of pool) {
    const key = entry.word.trim().toLowerCase();
    if (key && entry.meaning.trim() && !unique.has(key)) unique.set(key, entry);
  }
  const entries = [...unique.values()];
  const questions: ArenaQuestion[] = [];

  for (const entry of shuffle(entries, random)) {
    if (questions.length >= count) break;
    const prompt = mode === "VOCAB_DUEL" ? entry.meaning.trim() : entry.example ? blankOut(entry.example, entry.word) : null;
    if (!prompt) continue;

    const others = entries.filter((other) => other.word.toLowerCase() !== entry.word.toLowerCase() && !prompt.toLowerCase().includes(other.word.toLowerCase()));
    const samePart = others.filter((other) => other.partOfSpeech && other.partOfSpeech === entry.partOfSpeech);
    const distractors = shuffle(samePart.length >= 3 ? samePart : others, random).slice(0, 3);
    if (distractors.length < 3) continue;

    const options = shuffle([entry.word, ...distractors.map((other) => other.word)], random);
    questions.push({
      prompt,
      options,
      answer: options.indexOf(entry.word),
      explanation: entry.example ? `${entry.word} — ${entry.meaning}. “${entry.example}”` : `${entry.word} — ${entry.meaning}.`,
    });
  }
  return questions;
}
