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

/** 100 for a right answer, plus up to 50 for answering quickly. A wrong or late answer scores 0. */
export function pointsFor(correct: boolean, ms: number, roundMs: number = ARENA.roundMs): number {
  if (!correct || ms < 0 || ms > roundMs) return 0;
  return 100 + Math.round((50 * (roundMs - ms)) / roundMs);
}

export function resultOf(mine: number, theirs: number): "WIN" | "LOSS" | "DRAW" {
  return mine > theirs ? "WIN" : mine < theirs ? "LOSS" : "DRAW";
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
