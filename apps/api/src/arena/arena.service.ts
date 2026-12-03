import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import type { InputJsonValue } from "../generated/prisma/internal/prismaNamespace";
import { PrismaService } from "../prisma/prisma.service";
import { toAuthor } from "../community/community.service";
import {
  ARENA,
  buildQuestions,
  decideResult,
  pairQueue,
  pointsFor,
  publicQuestion,
  START_RATING,
  updateRatings,
  type ArenaMode,
  type ArenaQuestion,
  type VocabEntry,
} from "./arena.rules";

/** How the engine talks to sockets; the gateway provides it. */
export type ArenaEmitter = {
  toUser(userId: string, event: string, payload: unknown): void;
  toMatch(matchId: string, event: string, payload: unknown): void;
  joinMatch(userId: string, matchId: string): void;
};

type PlayerView = { id: string; displayName: string; avatarUrl: string | null; rating: number };

type Runtime = {
  id: string;
  mode: ArenaMode;
  rated: boolean;
  players: PlayerView[];
  questions: ArenaQuestion[];
  index: number;
  phase: "countdown" | "question" | "reveal" | "finished";
  phaseEndsAt: number;
  openedAt: number;
  scores: Map<string, number>;
  correct: Map<string, number>;
  /** Milliseconds spent on right answers: the tie-break between equal scores. */
  correctMs: Map<string, number>;
  answered: Map<string, { choice: number; correct: boolean; points: number }>;
  /** Answers given by anyone in the whole match: a rated match with none is void. */
  answerCount: number;
  timer: ReturnType<typeof setTimeout> | null;
  forfeitTimers: Map<string, ReturnType<typeof setTimeout>>;
};

/** Someone in the queue, with the people they must not meet (blocked either way). */
type Waiting = { userId: string; mode: ArenaMode; rating: number; since: number; avoid: Set<string> };

export class ArenaError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const POOL_TTL_MS = 10 * 60 * 1000;
const authorSelect = { id: true, displayName: true, avatarKey: true, avatarUpdatedAt: true, createdAt: true } as const;

/**
 * ARN-01 — matchmaking and the match engine. One process holds the queue and
 * the live matches (enough until there is more than one API instance; then
 * the queue moves to a shared store). Everything a player can affect —
 * answers, timing, scores, ratings — is decided here from the server's clock,
 * and recorded as it happens.
 */
@Injectable()
export class ArenaService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger("Arena");
  private emitter: ArenaEmitter | null = null;
  private readonly queue: Waiting[] = [];
  private readonly matches = new Map<string, Runtime>();
  private readonly activeMatchOf = new Map<string, string>();
  /**
   * People whose request is being handled or whose match is being created.
   * Together with the queue and activeMatchOf this keeps every person in
   * exactly one place: a second click, a second tab or a pairing that is
   * still being written cannot put them in the queue twice or in two matches.
   */
  private readonly busy = new Set<string>();
  private matchTimer: ReturnType<typeof setInterval> | null = null;
  private pool: { entries: VocabEntry[]; at: number } | null = null;

  constructor(private readonly prisma: PrismaService) {}

  setEmitter(emitter: ArenaEmitter) {
    this.emitter = emitter;
  }

  /** A live match cannot survive a restart: close any left behind, unrated. */
  async onModuleInit() {
    await this.prisma.arenaMatch
      .updateMany({ where: { status: "ACTIVE" }, data: { status: "ABANDONED", endedAt: new Date(), endReason: "server-restart" } })
      .catch((error: unknown) => this.log.warn(`Could not close stale matches: ${String(error)}`));
    // People waiting are paired as their rating windows widen, not only when someone new arrives.
    this.matchTimer = setInterval(() => void this.matchmake(), ARENA.matchTickMs);
    this.matchTimer.unref?.();
  }

  onModuleDestroy() {
    if (this.matchTimer) clearInterval(this.matchTimer);
    for (const match of this.matches.values()) {
      if (match.timer) clearTimeout(match.timer);
      for (const timer of match.forfeitTimers.values()) clearTimeout(timer);
    }
  }

  // ---- queue -------------------------------------------------------------------

  async joinQueue(userId: string, mode: ArenaMode): Promise<{ status: "queued" | "matched"; matchId?: string }> {
    if (this.activeMatchOf.has(userId)) throw new ArenaError("IN_MATCH", "You are already in a match.");
    if (this.busy.has(userId)) throw new ArenaError("BUSY", "Your previous request is still being handled.");
    // Asking again for the same mode keeps your place (and how long you have waited).
    const waiting = this.queue.find((entry) => entry.userId === userId);
    if (waiting && waiting.mode === mode) return { status: "queued" };

    this.busy.add(userId);
    try {
      const [rating, avoid] = await Promise.all([this.ratingOf(userId), this.blockedEitherWay(userId)]);
      this.leaveQueue(userId);
      this.queue.push({ userId, mode, rating, since: Date.now(), avoid });
    } finally {
      this.busy.delete(userId);
    }

    const started = this.matchmake().get(userId);
    if (!started) return { status: "queued" };
    const matchId = await started;
    return matchId ? { status: "matched", matchId } : { status: "queued" };
  }

  /**
   * Pairs whoever can be paired now (pairQueue: longest wait first, closest
   * rating within a window that widens with the wait). Runs on every join and
   * on a timer. The pair leaves the queue and is marked busy in the same
   * synchronous step, so nobody can be picked twice; the returned promises
   * resolve to the new match id (or null if it could not be created).
   */
  private matchmake(): Map<string, Promise<string | null>> {
    const started = new Map<string, Promise<string | null>>();
    const byId = new Map(this.queue.map((entry) => [entry.userId, entry]));
    const pairs = pairQueue(this.queue, Date.now(), (a, b) => Boolean(byId.get(a)?.avoid.has(b) || byId.get(b)?.avoid.has(a)));
    for (const [first, second] of pairs) {
      this.leaveQueue(first.userId);
      this.leaveQueue(second.userId);
      this.busy.add(first.userId);
      this.busy.add(second.userId);
      const creating = this.start([first.userId, second.userId], first.mode, true)
        .then((id) => id as string | null)
        .catch((error: unknown) => {
          const message = error instanceof ArenaError ? error.message : "The match could not be started.";
          for (const userId of [first.userId, second.userId]) this.emitter?.toUser(userId, "arena:error", { code: "MATCH_FAILED", message });
          this.log.error(`Could not start a match: ${String(error)}`);
          return null;
        })
        .finally(() => {
          this.busy.delete(first.userId);
          this.busy.delete(second.userId);
        });
      started.set(first.userId, creating);
      started.set(second.userId, creating);
    }
    return started;
  }

  leaveQueue(userId: string): boolean {
    const index = this.queue.findIndex((entry) => entry.userId === userId);
    if (index === -1) return false;
    this.queue.splice(index, 1);
    return true;
  }

  queueSize(mode: ArenaMode): number {
    return this.queue.filter((entry) => entry.mode === mode).length;
  }

  /** What the lobby shows: people waiting per mode, and people in a live ranked match. */
  liveCounts(): { waiting: Record<ArenaMode, number>; playing: number } {
    let playing = 0;
    for (const match of this.matches.values()) if (match.players.length > 1 && match.phase !== "finished") playing += match.players.length;
    return { waiting: { VOCAB_DUEL: this.queueSize("VOCAB_DUEL"), GAP_FILL: this.queueSize("GAP_FILL") }, playing };
  }

  /** Practice: the same questions alone, for when nobody is waiting. Never rated. */
  async practice(userId: string, mode: ArenaMode): Promise<string> {
    if (this.activeMatchOf.has(userId)) throw new ArenaError("IN_MATCH", "You are already in a match.");
    if (this.busy.has(userId)) throw new ArenaError("BUSY", "Your previous request is still being handled.");
    this.leaveQueue(userId);
    this.busy.add(userId);
    try {
      return await this.start([userId], mode, false);
    } finally {
      this.busy.delete(userId);
    }
  }

  // ---- match lifecycle ------------------------------------------------------------

  private async start(userIds: string[], mode: ArenaMode, ranked: boolean): Promise<string> {
    const questions = buildQuestions(await this.vocabulary(), mode, ARENA.questions);
    if (questions.length < ARENA.questions) throw new ArenaError("NO_QUESTIONS", "Not enough questions are available for this mode.");

    const rated = ranked && userIds.length === 2 && (await this.pairGamesToday(userIds[0], userIds[1])) < ARENA.ratedPairPerDay;
    const users = await this.prisma.user.findMany({ where: { id: { in: userIds } }, select: { ...authorSelect, playerRating: { select: { rating: true } } } });
    const players: PlayerView[] = userIds.map((id) => {
      const user = users.find((row) => row.id === id);
      if (!user) throw new ArenaError("NO_USER", "A player no longer exists.");
      return { ...toAuthor(user), rating: user.playerRating?.rating ?? START_RATING };
    });

    const startedAt = new Date();
    const match = await this.prisma.arenaMatch.create({
      data: {
        mode,
        rated,
        questions: questions as unknown as InputJsonValue,
        startedAt,
        participants: { create: userIds.map((userId) => ({ userId })) },
      },
      select: { id: true },
    });

    const runtime: Runtime = {
      id: match.id,
      mode,
      rated,
      players,
      questions,
      index: -1,
      phase: "countdown",
      phaseEndsAt: Date.now() + ARENA.countdownMs,
      openedAt: 0,
      scores: new Map(userIds.map((id) => [id, 0])),
      correct: new Map(userIds.map((id) => [id, 0])),
      correctMs: new Map(userIds.map((id) => [id, 0])),
      answered: new Map(),
      answerCount: 0,
      timer: null,
      forfeitTimers: new Map(),
    };
    this.matches.set(match.id, runtime);
    for (const userId of userIds) {
      this.activeMatchOf.set(userId, match.id);
      this.emitter?.joinMatch(userId, match.id);
      this.emitter?.toUser(userId, "match:found", this.snapshot(runtime, userId));
    }
    runtime.timer = setTimeout(() => this.openQuestion(runtime, 0), ARENA.countdownMs);
    return match.id;
  }

  private openQuestion(match: Runtime, index: number) {
    if (match.phase === "finished") return;
    match.index = index;
    match.phase = "question";
    match.openedAt = Date.now();
    match.phaseEndsAt = match.openedAt + ARENA.roundMs;
    match.answered = new Map();
    this.emitter?.toMatch(match.id, "match:question", { ...publicQuestion(match.questions[index], index, match.questions.length), closesAt: match.phaseEndsAt });
    match.timer = setTimeout(() => void this.reveal(match), ARENA.roundMs);
  }

  async answer(userId: string, matchId: string, index: number, choice: number): Promise<{ accepted: boolean }> {
    const match = this.matches.get(matchId);
    if (!match || !match.players.some((player) => player.id === userId)) throw new ArenaError("NOT_IN_MATCH", "You are not in this match.");
    // Late, early, repeated or for another question: ignored, never scored.
    if (match.phase !== "question" || index !== match.index || match.answered.has(userId)) return { accepted: false };
    const question = match.questions[index];
    if (!Number.isInteger(choice) || choice < 0 || choice >= question.options.length) return { accepted: false };

    const ms = Date.now() - match.openedAt;
    const correct = choice === question.answer;
    const points = pointsFor(correct, ms);
    match.answered.set(userId, { choice, correct, points });
    match.answerCount += 1;
    match.scores.set(userId, (match.scores.get(userId) ?? 0) + points);
    if (correct) {
      match.correct.set(userId, (match.correct.get(userId) ?? 0) + 1);
      match.correctMs.set(userId, (match.correctMs.get(userId) ?? 0) + ms);
    }
    await this.prisma.arenaAnswer.create({ data: { matchId, userId, index, choice, correct, ms, points } });

    this.emitter?.toMatch(matchId, "match:answered", { index, userId });
    if (match.answered.size === match.players.length && match.phase === "question") {
      if (match.timer) clearTimeout(match.timer);
      void this.reveal(match);
    }
    return { accepted: true };
  }

  private async reveal(match: Runtime) {
    if (match.phase !== "question") return;
    match.phase = "reveal";
    match.phaseEndsAt = Date.now() + ARENA.revealMs;
    const question = match.questions[match.index];
    this.emitter?.toMatch(match.id, "match:reveal", {
      index: match.index,
      answer: question.answer,
      explanation: question.explanation,
      players: match.players.map((player) => ({
        id: player.id,
        choice: match.answered.get(player.id)?.choice ?? null,
        correct: match.answered.get(player.id)?.correct ?? false,
        points: match.answered.get(player.id)?.points ?? 0,
        score: match.scores.get(player.id) ?? 0,
      })),
    });
    const next = match.index + 1;
    match.timer = setTimeout(() => (next < match.questions.length ? this.openQuestion(match, next) : void this.finish(match, null)), ARENA.revealMs);
  }

  /** Ends a match: `forfeitedBy` loses whatever the score. Ratings move only for a rated, two-player match. */
  private async finish(match: Runtime, forfeitedBy: string | null) {
    if (match.phase === "finished") return;
    match.phase = "finished";
    if (match.timer) clearTimeout(match.timer);
    for (const timer of match.forfeitTimers.values()) clearTimeout(timer);

    const [first, second] = match.players;
    // A rated match that ran to its natural end with nobody answering anything says nothing about skill: no
    // result, no Elo, and it does not use up the pair's daily rated matches (pairGamesToday counts rated matches
    // only, so it is made unrated). Leaving, or being dropped for being away, is never void: otherwise leaving
    // at once would be a free way to dodge a loss.
    const voided = match.rated && Boolean(second) && forfeitedBy === null && match.answerCount === 0;
    if (voided) match.rated = false;
    const results = new Map<string, "WIN" | "LOSS" | "DRAW">();
    if (second && !voided) {
      const tally = (id: string) => ({ correct: match.correct.get(id) ?? 0, correctMs: match.correctMs.get(id) ?? 0 });
      // More right answers wins; with as many, less time on them wins (decideResult).
      const firstResult = forfeitedBy ? (forfeitedBy === first.id ? "LOSS" : "WIN") : decideResult(tally(first.id), tally(second.id));
      results.set(first.id, firstResult);
      results.set(second.id, firstResult === "WIN" ? "LOSS" : firstResult === "LOSS" ? "WIN" : "DRAW");
    }

    const ratings = new Map<string, { before: number; after: number }>();
    try {
      await this.prisma.$transaction(async (tx) => {
        if (match.rated && second) {
          const rows = await Promise.all(
            [first.id, second.id].map((userId) => tx.playerRating.upsert({ where: { userId }, create: { userId }, update: {} })),
          );
          const scoreA = results.get(first.id) === "WIN" ? 1 : results.get(first.id) === "DRAW" ? 0.5 : 0;
          const next = updateRatings(rows[0], rows[1], scoreA);
          for (const [row, after] of [
            [rows[0], next.a],
            [rows[1], next.b],
          ] as const) {
            const result = results.get(row.userId);
            ratings.set(row.userId, { before: row.rating, after });
            await tx.playerRating.update({
              where: { userId: row.userId },
              data: {
                rating: after,
                peakRating: Math.max(row.peakRating, after),
                gamesPlayed: { increment: 1 },
                ...(result === "WIN" ? { wins: { increment: 1 } } : result === "LOSS" ? { losses: { increment: 1 } } : { draws: { increment: 1 } }),
              },
            });
            await tx.ratingHistory.create({ data: { userId: row.userId, matchId: match.id, before: row.rating, after, delta: after - row.rating } });
          }
        }
        for (const player of match.players) {
          await tx.arenaParticipant.update({
            where: { matchId_userId: { matchId: match.id, userId: player.id } },
            data: {
              score: match.scores.get(player.id) ?? 0,
              correct: match.correct.get(player.id) ?? 0,
        correctMs: match.correctMs.get(player.id) ?? 0,
              result: results.get(player.id) ?? null,
              ratingBefore: ratings.get(player.id)?.before ?? null,
              ratingAfter: ratings.get(player.id)?.after ?? null,
            },
          });
        }
        await tx.arenaMatch.update({ where: { id: match.id }, data: { status: "FINISHED", endedAt: new Date(), endReason: voided ? "no_answers" : forfeitedBy ? "forfeit" : null, ...(voided ? { rated: false } : {}) } });
      });
    } catch (error) {
      this.log.error(`Could not record match ${match.id}: ${String(error)}`);
    }

    this.emitter?.toMatch(match.id, "match:end", {
      matchId: match.id,
      rated: match.rated,
      voided,
      reason: forfeitedBy ? "forfeit" : "complete",
      forfeitedBy,
      players: match.players.map((player) => ({
        id: player.id,
        score: match.scores.get(player.id) ?? 0,
        correct: match.correct.get(player.id) ?? 0,
        correctMs: match.correctMs.get(player.id) ?? 0,
        result: results.get(player.id) ?? null,
        ratingBefore: ratings.get(player.id)?.before ?? null,
        ratingAfter: ratings.get(player.id)?.after ?? null,
      })),
      total: match.questions.length,
    });
    for (const player of match.players) this.activeMatchOf.delete(player.id);
    this.matches.delete(match.id);
  }

  /** Leaving a ranked match loses it; leaving practice just ends it. */
  async forfeit(userId: string, matchId: string) {
    const match = this.matches.get(matchId);
    if (!match || !match.players.some((player) => player.id === userId)) throw new ArenaError("NOT_IN_MATCH", "You are not in this match.");
    if (match.players.length === 1) {
      match.phase = "finished";
      if (match.timer) clearTimeout(match.timer);
      await this.prisma.arenaMatch.update({ where: { id: matchId }, data: { status: "ABANDONED", endedAt: new Date(), endReason: "left" } });
      this.activeMatchOf.delete(userId);
      this.matches.delete(matchId);
      this.emitter?.toUser(userId, "match:closed", { matchId });
      return;
    }
    await this.finish(match, userId);
  }

  // ---- connections ---------------------------------------------------------------

  /** The last socket of a player in a match went away: they have a grace period to come back. */
  disconnected(userId: string) {
    this.leaveQueue(userId);
    const matchId = this.activeMatchOf.get(userId);
    const match = matchId ? this.matches.get(matchId) : undefined;
    if (!match || match.forfeitTimers.has(userId)) return;
    match.forfeitTimers.set(
      userId,
      setTimeout(() => void this.forfeit(userId, match.id).catch(() => undefined), ARENA.disconnectForfeitMs),
    );
    this.emitter?.toMatch(match.id, "match:opponent-away", { userId, forfeitAt: Date.now() + ARENA.disconnectForfeitMs });
  }

  /** A player (re)connected: cancel a pending forfeit and hand back the match as it stands. */
  resume(userId: string): unknown {
    const matchId = this.activeMatchOf.get(userId);
    const match = matchId ? this.matches.get(matchId) : undefined;
    if (!match) return null;
    const timer = match.forfeitTimers.get(userId);
    if (timer) {
      clearTimeout(timer);
      match.forfeitTimers.delete(userId);
      this.emitter?.toMatch(match.id, "match:opponent-back", { userId });
    }
    this.emitter?.joinMatch(userId, match.id);
    return this.snapshot(match, userId);
  }

  private snapshot(match: Runtime, userId: string) {
    return {
      matchId: match.id,
      mode: match.mode,
      rated: match.rated,
      total: match.questions.length,
      phase: match.phase,
      phaseEndsAt: match.phaseEndsAt,
      me: userId,
      players: match.players.map((player) => ({ ...player, score: match.scores.get(player.id) ?? 0 })),
      question: match.phase === "question" ? { ...publicQuestion(match.questions[match.index], match.index, match.questions.length), closesAt: match.phaseEndsAt } : null,
      answeredIndex: match.answered.has(userId) ? match.index : null,
    };
  }

  // ---- data ------------------------------------------------------------------------

  private async ratingOf(userId: string): Promise<number> {
    return (await this.prisma.playerRating.findUnique({ where: { userId }, select: { rating: true } }))?.rating ?? START_RATING;
  }

  private async blockedEitherWay(userId: string): Promise<Set<string>> {
    const rows = await this.prisma.userBlock.findMany({ where: { OR: [{ blockerId: userId }, { blockedId: userId }] }, select: { blockerId: true, blockedId: true } });
    return new Set(rows.map((row) => (row.blockerId === userId ? row.blockedId : row.blockerId)));
  }

  /** Rated games these two finished against each other since midnight UTC. */
  private async pairGamesToday(a: string, b: string): Promise<number> {
    const since = new Date();
    since.setUTCHours(0, 0, 0, 0);
    return this.prisma.arenaMatch.count({
      where: { rated: true, status: "FINISHED", createdAt: { gte: since }, AND: [{ participants: { some: { userId: a } } }, { participants: { some: { userId: b } } }] },
    });
  }

  /** Authored vocabulary from published Speaking and Listening content. */
  private async vocabulary(): Promise<VocabEntry[]> {
    if (this.pool && Date.now() - this.pool.at < POOL_TTL_MS) return this.pool.entries;
    const [speaking, listening] = await Promise.all([
      this.prisma.speakingVocabulary.findMany({
        where: { question: { topic: { status: "PUBLISHED" } } },
        select: { word: true, meaning: true, partOfSpeech: true, example: true },
      }),
      this.prisma.listeningVocabularyEntry.findMany({
        where: { test: { status: "PUBLISHED" } },
        select: { term: true, meaning: true, example: true },
      }),
    ]);
    const entries: VocabEntry[] = [
      ...speaking.map((row) => ({ word: row.word, meaning: row.meaning, partOfSpeech: row.partOfSpeech, example: row.example })),
      ...listening.map((row) => ({ word: row.term, meaning: row.meaning, partOfSpeech: null, example: row.example })),
    ];
    this.pool = { entries, at: Date.now() };
    return entries;
  }
}
