import { Controller, Get, NotFoundException, Param, ParseUUIDPipe, Query, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { AuthenticatedUserGuard, CurrentUser, type AuthenticatedUser } from "../auth/current-user";
import { ZodBodyPipe } from "../common/validation/zod-body.pipe";
import { toAuthor } from "../community/community.service";
import { PrismaService } from "../prisma/prisma.service";
import { START_RATING, type ArenaQuestion } from "./arena.rules";
import { ArenaService } from "./arena.service";

const LeaderboardQuerySchema = z.object({ page: z.coerce.number().int().min(1).max(1000).default(1) }).strict();
const PAGE_SIZE = 50;
const authorSelect = { id: true, displayName: true, avatarKey: true, avatarUpdatedAt: true, createdAt: true } as const;

/**
 * LDR-01 — the global leaderboard and a player's own record. Ratings are only
 * ever written by the match engine; there is no route that sets one.
 */
@Controller("arena")
export class ArenaController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly arena: ArenaService,
  ) {}

  /** Public: how many people are looking for a match right now, and how many are playing. Counts only, no names. */
  @Get("live")
  live() {
    return this.arena.liveCounts();
  }

  /** Public: everyone who has played a rated game, by rating. */
  @Get("leaderboard")
  async leaderboard(@Query(new ZodBodyPipe(LeaderboardQuerySchema)) query: { page: number }) {
    const where = { gamesPlayed: { gt: 0 } };
    const [rows, total] = await Promise.all([
      this.prisma.playerRating.findMany({
        where,
        orderBy: [{ rating: "desc" }, { gamesPlayed: "desc" }, { userId: "asc" }],
        skip: (query.page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        select: { rating: true, peakRating: true, gamesPlayed: true, wins: true, losses: true, draws: true, user: { select: authorSelect } },
      }),
      this.prisma.playerRating.count({ where }),
    ]);
    return {
      page: query.page,
      pageSize: PAGE_SIZE,
      total,
      items: rows.map((row, index) => ({
        rank: (query.page - 1) * PAGE_SIZE + index + 1,
        player: toAuthor(row.user),
        rating: row.rating,
        peakRating: row.peakRating,
        gamesPlayed: row.gamesPlayed,
        wins: row.wins,
        losses: row.losses,
        draws: row.draws,
      })),
    };
  }

  /** The signed-in player's rating, rank and recent matches. */
  @Get("me")
  @UseGuards(AuthenticatedUserGuard)
  async me(@CurrentUser() user: AuthenticatedUser) {
    const rating = await this.prisma.playerRating.findUnique({ where: { userId: user.id } });
    const rank = rating && rating.gamesPlayed > 0 ? (await this.prisma.playerRating.count({ where: { gamesPlayed: { gt: 0 }, rating: { gt: rating.rating } } })) + 1 : null;
    const recent = await this.prisma.arenaParticipant.findMany({
      where: { userId: user.id, match: { status: "FINISHED" } },
      orderBy: { match: { endedAt: "desc" } },
      take: 10,
      select: {
        score: true,
        correct: true,
        correctMs: true,
        result: true,
        ratingBefore: true,
        ratingAfter: true,
        match: {
          select: {
            id: true,
            mode: true,
            rated: true,
            endedAt: true,
            endReason: true,
            participants: { where: { userId: { not: user.id } }, select: { score: true, correct: true, correctMs: true, user: { select: authorSelect } } },
          },
        },
      },
    });
    return {
      rating: rating?.rating ?? START_RATING,
      peakRating: rating?.peakRating ?? START_RATING,
      gamesPlayed: rating?.gamesPlayed ?? 0,
      wins: rating?.wins ?? 0,
      losses: rating?.losses ?? 0,
      draws: rating?.draws ?? 0,
      provisional: (rating?.gamesPlayed ?? 0) < 10,
      rank,
      recent: recent.map((entry) => ({
        matchId: entry.match.id,
        mode: entry.match.mode,
        rated: entry.match.rated,
        endedAt: entry.match.endedAt?.toISOString() ?? null,
        endReason: entry.match.endReason,
        score: entry.score,
        correct: entry.correct,
        correctMs: entry.correctMs,
        result: entry.result,
        delta: entry.ratingBefore !== null && entry.ratingAfter !== null ? entry.ratingAfter - entry.ratingBefore : null,
        opponent: entry.match.participants[0]
          ? { ...toAuthor(entry.match.participants[0].user), score: entry.match.participants[0].score, correct: entry.match.participants[0].correct, correctMs: entry.match.participants[0].correctMs }
          : null,
      })),
    };
  }

  /**
   * After the match: every question with its answer, the player's own choice
   * and the explanation — the learning half of the game. Participants only.
   */
  @Get("matches/:id")
  @UseGuards(AuthenticatedUserGuard)
  async review(@CurrentUser() user: AuthenticatedUser, @Param("id", new ParseUUIDPipe()) id: string) {
    const match = await this.prisma.arenaMatch.findUnique({
      where: { id },
      select: {
        id: true,
        mode: true,
        rated: true,
        status: true,
        endedAt: true,
        endReason: true,
        questions: true,
        participants: { select: { userId: true, score: true, correct: true, correctMs: true, result: true, ratingBefore: true, ratingAfter: true, user: { select: authorSelect } } },
        answers: { where: { userId: user.id }, select: { index: true, choice: true, correct: true, points: true } },
      },
    });
    // Not a participant, or still being played: nothing to show (and no answers leak).
    if (!match || match.status === "ACTIVE" || !match.participants.some((entry) => entry.userId === user.id)) {
      throw new NotFoundException({ code: "MATCH_NOT_FOUND", message: "Match not found." });
    }
    const mine = new Map(match.answers.map((answer) => [answer.index, answer]));
    return {
      id: match.id,
      mode: match.mode,
      rated: match.rated,
      status: match.status,
      endedAt: match.endedAt?.toISOString() ?? null,
      endReason: match.endReason,
      players: match.participants.map((entry) => ({
        ...toAuthor(entry.user),
        isMe: entry.userId === user.id,
        score: entry.score,
        correct: entry.correct,
        correctMs: entry.correctMs,
        result: entry.result,
        delta: entry.ratingBefore !== null && entry.ratingAfter !== null ? entry.ratingAfter - entry.ratingBefore : null,
      })),
      questions: (match.questions as unknown as ArenaQuestion[]).map((question, index) => ({
        index,
        prompt: question.prompt,
        options: question.options,
        answer: question.answer,
        explanation: question.explanation,
        myChoice: mine.get(index)?.choice ?? null,
        correct: mine.get(index)?.correct ?? false,
        points: mine.get(index)?.points ?? 0,
      })),
    };
  }
}
