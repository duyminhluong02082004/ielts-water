import { createHash } from "node:crypto";
import {
  ARENA,
  START_RATING,
  buildQuestions,
  decideResult,
  pointsFor,
  updateRatings,
  type ArenaMode,
  type ArenaQuestion,
  type VocabEntry,
} from "../arena/arena.rules";

/**
 * SEED-01 — builds finished, rated Arena matches the way the real engine would have recorded them, from the
 * engine's own pure rules (arena.rules.ts): questions from `buildQuestions`, points from `pointsFor`, the winner
 * from `decideResult`, ratings from `updateRatings` (start 1200, K 40 for a player's first 10 games, then 20).
 * Matches are replayed in chronological order, so every ratingBefore/After, rating-history row and the final
 * PlayerRating follow from the previous match. No I/O here; showcase-seed.ts writes the result.
 *
 * Rules respected: at most ARENA.ratedPairPerDay (3) rated matches per pair per UTC day, as ArenaService counts
 * them; every match has answers (a match with none is void in the real engine); nobody plays two matches at once.
 */

const HOUR = 3_600_000;
const VN_OFFSET_HOURS = 7;
/** Learners play in the evening in Vietnam. */
const WINDOW_START_MINUTE = 17 * 60;
const WINDOW_END_MINUTE = 23 * 60 + 30;
const MAX_PER_DAY = 5;

export type ArenaPlayerInput = { userId: string; skill: number; activity: number };

export type PlannedAnswer = { userId: string; index: number; choice: number; correct: boolean; ms: number; points: number; createdAt: Date };

export type PlannedParticipant = { userId: string; score: number; correct: number; correctMs: number; result: "WIN" | "LOSS" | "DRAW"; ratingBefore: number; ratingAfter: number };

export type PlannedMatch = {
  /** Position in the plan: with the namespace it fixes the match id. */
  index: number;
  mode: ArenaMode;
  questions: ArenaQuestion[];
  startedAt: Date;
  endedAt: Date;
  participants: [PlannedParticipant, PlannedParticipant];
  answers: PlannedAnswer[];
};

export type PlannedRating = { userId: string; rating: number; peakRating: number; gamesPlayed: number; wins: number; losses: number; draws: number; updatedAt: Date };

export type ArenaPlan = { matches: PlannedMatch[]; ratings: PlannedRating[] };

/** A small seeded random source (mulberry32): the same seed always gives the same plan. */
export function seededRandom(seed: string): () => number {
  let state = createHash("sha256").update(seed).digest().readUInt32LE(0);
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** A valid, deterministic UUID for a key (SHA-1 based, version 5 layout): the same key always gives the same id. */
export function stableUuid(key: string): string {
  const bytes = createHash("sha1").update(key).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** The instant at which the clock in Vietnam read `minute` minutes after midnight, `daysAgo` days back. */
function vnInstant(now: Date, daysAgo: number, minute: number): number {
  const local = new Date(now.getTime() + VN_OFFSET_HOURS * HOUR);
  const midnightUtc = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - daysAgo);
  return midnightUtc - VN_OFFSET_HOURS * HOUR + minute * 60_000;
}

/** `count` start times over the last `days` days, in the evening window, oldest first, spaced well apart. */
function slotTimes(count: number, now: Date, days: number, random: () => number): Date[] {
  const latestFor = (daysAgo: number) => (daysAgo === 0 ? now.getTime() - 20 * 60_000 : vnInstant(now, daysAgo, WINDOW_END_MINUTE));
  const startFor = (daysAgo: number) => vnInstant(now, daysAgo, WINDOW_START_MINUTE);
  // Recent days are a little busier than old ones; a day with no room left in its window (today, early) is out.
  const weights = Array.from({ length: days }, (_, daysAgo) => (latestFor(daysAgo) - startFor(daysAgo) >= 90 * 60_000 ? 1 + 0.08 * (days - daysAgo) : 0));
  const perDay = new Array<number>(days).fill(0);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  for (let placed = 0, guard = 0; placed < count && guard < count * 50; guard += 1) {
    let pick = random() * total;
    let day = 0;
    for (; day < days - 1; day += 1) {
      pick -= weights[day];
      if (pick < 0) break;
    }
    if (weights[day] === 0 || perDay[day] >= MAX_PER_DAY) continue;
    perDay[day] += 1;
    placed += 1;
  }
  const times: Date[] = [];
  for (let daysAgo = days - 1; daysAgo >= 0; daysAgo -= 1) {
    const matches = perDay[daysAgo];
    if (matches === 0) continue;
    const start = startFor(daysAgo);
    const span = latestFor(daysAgo) - start;
    for (let slot = 0; slot < matches; slot += 1) times.push(new Date(Math.floor((start + ((slot + random() * 0.8) * span) / matches) / 1000) * 1000));
  }
  return times;
}

type PlayerState = { userId: string; skill: number; activity: number; rating: number; peak: number; games: number; wins: number; losses: number; draws: number; lastAt: Date };

function pickIndex(weights: number[], random: () => number): number {
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  if (total <= 0) return -1;
  let pick = random() * total;
  for (let index = 0; index < weights.length; index += 1) {
    pick -= weights[index];
    if (pick < 0) return index;
  }
  return weights.length - 1;
}

export type PlanOptions = { players: ArenaPlayerInput[]; pool: VocabEntry[]; now: Date; count: number; days?: number; seed: string };

export function planArena(options: PlanOptions): ArenaPlan {
  const { players, pool, now, count, seed } = options;
  const days = options.days ?? 14;
  if (players.length < 2) throw new Error("The Arena seed needs at least two players.");
  const random = seededRandom(`${seed}:arena`);
  const state: PlayerState[] = players.map((player) => ({ ...player, rating: START_RATING, peak: START_RATING, games: 0, wins: 0, losses: 0, draws: 0, lastAt: new Date(0) }));
  const pairCount = new Map<string, number>();
  const matches: PlannedMatch[] = [];

  for (const startedAt of slotTimes(count, now, days, random)) {
    const utcDay = startedAt.toISOString().slice(0, 10);
    const pairKey = (a: PlayerState, b: PlayerState) => `${[a.userId, b.userId].sort().join("|")}|${utcDay}`;

    // Whoever plays more often is picked more often; the opponent is likelier to be close in rating, never over the daily pair limit.
    let first: PlayerState | undefined;
    let second: PlayerState | undefined;
    for (let attempt = 0; attempt < 20 && !second; attempt += 1) {
      const a = state[pickIndex(state.map((player) => player.activity), random)];
      const b = state[
        pickIndex(
          state.map((player) => (player === a || (pairCount.get(pairKey(a, player)) ?? 0) >= ARENA.ratedPairPerDay ? 0 : player.activity / (1 + ((player.rating - a.rating) / 150) ** 2))),
          random,
        )
      ];
      if (b) {
        first = a;
        second = b;
      }
    }
    if (!first || !second) continue;
    pairCount.set(pairKey(first, second), (pairCount.get(pairKey(first, second)) ?? 0) + 1);

    // Questions from the real pool, exactly as the engine builds them. Gap-fill needs an example sentence in the pool.
    let mode: ArenaMode = random() < 0.65 ? "VOCAB_DUEL" : "GAP_FILL";
    let questions = buildQuestions(pool, mode, ARENA.questions, random);
    if (questions.length < ARENA.questions) {
      mode = "VOCAB_DUEL";
      questions = buildQuestions(pool, mode, ARENA.questions, random);
    }
    if (questions.length < ARENA.questions) throw new Error("The vocabulary pool is too small for Arena questions: run the Listening and Speaking content seeds first.");

    // A match plays out: a form on the day moves a player's chance a little; each question is answered
    // (a rare timeout is no answer), right or wrong, at a time in milliseconds, and scored by pointsFor.
    const form = new Map([first, second].map((player) => [player.userId, player.skill + (random() - 0.5) * 0.12]));
    const answers: PlannedAnswer[] = [];
    const tally = new Map([first, second].map((player) => [player.userId, { score: 0, correct: 0, correctMs: 0 }]));
    let cursor = startedAt.getTime() + ARENA.countdownMs;
    questions.forEach((question, index) => {
      let roundMs = 0;
      let answered = 0;
      for (const player of [first, second] as PlayerState[]) {
        if (random() < 0.025) continue; // ran out of time
        const correct = random() < (form.get(player.userId) ?? 0.5);
        const quickness = 1.25 - player.skill * 0.5; // better players answer a little faster
        const ms = Math.round(Math.min(ARENA.roundMs - 400, Math.max(900, (correct ? 2200 + random() * 6500 : 3000 + random() * 9000) * quickness)));
        const wrongChoices = question.options.map((_, choice) => choice).filter((choice) => choice !== question.answer);
        const choice = correct ? question.answer : wrongChoices[Math.floor(random() * wrongChoices.length)];
        const points = pointsFor(correct, ms);
        answers.push({ userId: player.userId, index, choice, correct, ms, points, createdAt: new Date(cursor + ms) });
        const mine = tally.get(player.userId)!;
        mine.score += points;
        if (correct) {
          mine.correct += 1;
          mine.correctMs += ms;
        }
        roundMs = Math.max(roundMs, ms);
        answered += 1;
      }
      // The round closes when both have answered, otherwise when time runs out; then the answer is revealed.
      cursor += (answered === 2 ? roundMs : ARENA.roundMs) + ARENA.revealMs;
    });
    if (answers.length === 0) throw new Error("A planned match has no answers.");
    const endedAt = new Date(cursor);

    const tallyFirst = tally.get(first.userId)!;
    const tallySecond = tally.get(second.userId)!;
    const resultFirst = decideResult(tallyFirst, tallySecond);
    const resultSecond = resultFirst === "WIN" ? "LOSS" : resultFirst === "LOSS" ? "WIN" : "DRAW";
    const next = updateRatings({ rating: first.rating, gamesPlayed: first.games }, { rating: second.rating, gamesPlayed: second.games }, resultFirst === "WIN" ? 1 : resultFirst === "DRAW" ? 0.5 : 0);

    const participant = (player: PlayerState, result: "WIN" | "LOSS" | "DRAW", after: number): PlannedParticipant => {
      const mine = tally.get(player.userId)!;
      const planned = { userId: player.userId, score: mine.score, correct: mine.correct, correctMs: mine.correctMs, result, ratingBefore: player.rating, ratingAfter: after };
      player.rating = after;
      player.peak = Math.max(player.peak, after);
      player.games += 1;
      if (result === "WIN") player.wins += 1;
      else if (result === "LOSS") player.losses += 1;
      else player.draws += 1;
      player.lastAt = endedAt;
      return planned;
    };
    matches.push({
      index: matches.length,
      mode,
      questions,
      startedAt,
      endedAt,
      participants: [participant(first, resultFirst, next.a), participant(second, resultSecond, next.b)],
      answers,
    });
  }

  const ratings: PlannedRating[] = state
    .filter((player) => player.games > 0)
    .map((player) => ({ userId: player.userId, rating: player.rating, peakRating: player.peak, gamesPlayed: player.games, wins: player.wins, losses: player.losses, draws: player.draws, updatedAt: player.lastAt }));
  return { matches, ratings };
}
