import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hashPassword } from "../src/auth/password";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { ARENA, START_RATING, decideResult, pointsFor, updateRatings, type VocabEntry } from "../src/arena/arena.rules";
import { assertNoContactInfo } from "../src/tutors/contact-guard";
import { planArena, seededRandom, stableUuid } from "../src/scripts/showcase-arena";
import { PEOPLE } from "../src/scripts/demo-content";
import { SHOWCASE_LEARNERS, SHOWCASE_POSTS, SHOWCASE_TUTORS, showcaseEmail } from "../src/scripts/showcase-content";
import { SHOWCASE_DATABASE_NAMES, ShowcaseGuardError, resolveShowcaseTarget } from "../src/scripts/showcase-guards";
import { DEFAULT_MATCH_COUNT, assertContentIsClean, matchId, seedShowcase, type ShowcaseSummary } from "../src/scripts/showcase-seed";
import type { StorageService } from "../src/storage/storage.service";

// A throwaway value for the tests only.
const PASSWORD = "throwaway-test-password";
const URL_BASE = "postgresql://u:p@localhost:15432";

describe("SEED-01 showcase target guards", () => {
  it("accepts a local shared or demo database when a password is set", () => {
    for (const name of SHOWCASE_DATABASE_NAMES) {
      const target = resolveShowcaseTarget({ SHOWCASE_DATABASE_URL: `${URL_BASE}/${name}`, DEMO_PASSWORD: PASSWORD });
      expect(target).toMatchObject({ databaseName: name, host: "localhost:15432", password: PASSWORD });
    }
    expect(resolveShowcaseTarget({ SHOWCASE_DATABASE_URL: "postgres://u:p@127.0.0.1/ielts_water_shared", DEMO_PASSWORD: PASSWORD }).host).toBe("127.0.0.1");
  });

  it("requires the URL (there is no default) and the password", () => {
    expect(() => resolveShowcaseTarget({ DEMO_PASSWORD: PASSWORD })).toThrow(/SHOWCASE_DATABASE_URL is not set/);
    expect(() => resolveShowcaseTarget({ SHOWCASE_DATABASE_URL: `${URL_BASE}/ielts_water_shared` })).toThrow(/DEMO_PASSWORD is not set/);
    expect(() => resolveShowcaseTarget({ SHOWCASE_DATABASE_URL: `${URL_BASE}/ielts_water_shared`, DEMO_PASSWORD: "short" })).toThrow(/DEMO_PASSWORD must be/);
  });

  it("refuses production", () => {
    expect(() => resolveShowcaseTarget({ NODE_ENV: "production", SHOWCASE_DATABASE_URL: `${URL_BASE}/ielts_water_shared`, DEMO_PASSWORD: PASSWORD })).toThrow(/production/);
  });

  it("refuses a remote host, any other database name and any disguised path", () => {
    const env = (url: string) => ({ SHOWCASE_DATABASE_URL: url, DEMO_PASSWORD: PASSWORD });
    expect(() => resolveShowcaseTarget(env("postgresql://u:p@db.example.com:5432/ielts_water_shared"))).toThrow(/localhost or 127.0.0.1/);
    for (const name of ["ielts_water", "ielts_water_shared2", "ielts_water_prod", "postgres", "IELTS_WATER_SHARED", "ielts_water_demo2"]) {
      expect(() => resolveShowcaseTarget(env(`${URL_BASE}/${name}`)), name).toThrow(ShowcaseGuardError);
    }
    for (const url of [
      `${URL_BASE}/ielts_water_shared?host=db.example.com`,
      `${URL_BASE}/ielts_water_shared?`,
      `${URL_BASE}/ielts_water_shared#x`,
      `${URL_BASE}/ielts_water_%73hared`,
      `${URL_BASE}/ielts_water_shared/`,
      `${URL_BASE}/ielts_water/../ielts_water_shared`,
      "postgresql://u:p@evil.com@localhost:15432/ielts_water_shared",
      "postgresql://u:p@LOCALHOST:15432/ielts_water_shared",
      "postgresql://u:p@[::1]:15432/ielts_water_shared",
    ]) {
      expect(() => resolveShowcaseTarget(env(url)), url).toThrow(ShowcaseGuardError);
    }
  });

  it("never puts the password or the connection string in an error", () => {
    try {
      resolveShowcaseTarget({ SHOWCASE_DATABASE_URL: "postgresql://someone:hunter2hunter2@localhost:15432/ielts_water", DEMO_PASSWORD: PASSWORD });
      expect.unreachable();
    } catch (error) {
      expect((error as Error).message).not.toContain("hunter2");
      expect((error as Error).message).not.toContain(PASSWORD);
    }
  });
});

describe("SEED-01 showcase content", () => {
  it("has demo-labelled accounts, a sensible amount of community content, and nothing the contact guard refuses", () => {
    expect(SHOWCASE_LEARNERS.length).toBe(10);
    expect(SHOWCASE_TUTORS.length).toBe(3);
    for (const learner of SHOWCASE_LEARNERS) expect(learner.displayName.endsWith("(demo)")).toBe(true);
    for (const tutor of SHOWCASE_TUTORS) expect(tutor.person.displayName.endsWith("(demo)")).toBe(true);
    expect(showcaseEmail("showcase", "hoangnam")).toMatch(/@example\.test$/);
    expect(SHOWCASE_POSTS.length).toBeGreaterThanOrEqual(15);
    const keys = SHOWCASE_POSTS.map((post) => post.key);
    expect(new Set(keys).size).toBe(keys.length);
    const known = new Set([...SHOWCASE_LEARNERS.map((learner) => learner.key), ...SHOWCASE_TUTORS.map((tutor) => tutor.key)]);
    for (const post of SHOWCASE_POSTS) {
      expect(known.has(post.by), post.key).toBe(true);
      expect(post.daysAgo).toBeLessThanOrEqual(21);
      for (const comment of post.comments) expect(known.has(comment.by), post.key).toBe(true);
    }
    expect(() => assertContentIsClean(SHOWCASE_POSTS)).not.toThrow();
  });

  it("derives stable ids and a stable random source", () => {
    expect(stableUuid("a")).toBe(stableUuid("a"));
    expect(stableUuid("a")).not.toBe(stableUuid("b"));
    expect(stableUuid("a")).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    const first = seededRandom("x");
    const second = seededRandom("x");
    expect([first(), first(), first()]).toEqual([second(), second(), second()]);
  });
});

// ---- the plan (pure) -------------------------------------------------------------------

const POOL: VocabEntry[] = Array.from({ length: 40 }, (_, index) => ({
  word: `word${index}`,
  meaning: `the meaning of the word number ${index}`,
  partOfSpeech: index % 2 === 0 ? "noun" : "verb",
  example: `This is an example sentence that uses word${index} in the middle of it.`,
}));

describe("SEED-01 Arena plan", () => {
  const now = new Date("2026-12-05T08:00:00.000Z");
  const players = SHOWCASE_LEARNERS.map((learner, index) => ({ userId: stableUuid(`p${index}`), skill: learner.skill, activity: learner.activity }));
  const plan = planArena({ players, pool: POOL, now, count: DEFAULT_MATCH_COUNT, seed: "unit" });

  it("is deterministic and plays the requested number of matches over the last two weeks", () => {
    expect(planArena({ players, pool: POOL, now, count: DEFAULT_MATCH_COUNT, seed: "unit" })).toEqual(plan);
    expect(plan.matches.length).toBe(DEFAULT_MATCH_COUNT);
    for (const match of plan.matches) {
      expect(match.startedAt.getTime()).toBeGreaterThan(now.getTime() - 15 * 86_400_000);
      expect(match.endedAt.getTime()).toBeLessThan(now.getTime());
      expect(match.questions).toHaveLength(ARENA.questions);
      expect(match.answers.length).toBeGreaterThan(0);
    }
  });

  it("replays ratings from 1200 with the engine's Elo and keeps each player's games in order", () => {
    const state = new Map<string, { rating: number; games: number }>();
    for (const match of plan.matches) {
      const [a, b] = match.participants;
      const stateA = state.get(a.userId) ?? { rating: START_RATING, games: 0 };
      const stateB = state.get(b.userId) ?? { rating: START_RATING, games: 0 };
      expect(a.ratingBefore).toBe(stateA.rating);
      expect(b.ratingBefore).toBe(stateB.rating);
      const next = updateRatings({ rating: stateA.rating, gamesPlayed: stateA.games }, { rating: stateB.rating, gamesPlayed: stateB.games }, a.result === "WIN" ? 1 : a.result === "DRAW" ? 0.5 : 0);
      expect([a.ratingAfter, b.ratingAfter]).toEqual([next.a, next.b]);
      state.set(a.userId, { rating: next.a, games: stateA.games + 1 });
      state.set(b.userId, { rating: next.b, games: stateB.games + 1 });
    }
    for (const rating of plan.ratings) expect(rating.rating).toBe(state.get(rating.userId)?.rating);
  });

  it("decides the winner by right answers, then time on them, and scores answers like the engine", () => {
    for (const match of plan.matches) {
      const [a, b] = match.participants;
      const tally = (userId: string) => {
        const mine = match.answers.filter((answer) => answer.userId === userId);
        return { correct: mine.filter((answer) => answer.correct).length, correctMs: mine.filter((answer) => answer.correct).reduce((sum, answer) => sum + answer.ms, 0), score: mine.reduce((sum, answer) => sum + answer.points, 0) };
      };
      expect(tally(a.userId)).toMatchObject({ correct: a.correct, correctMs: a.correctMs, score: a.score });
      expect(a.result).toBe(decideResult(tally(a.userId), tally(b.userId)));
      for (const answer of match.answers) expect(answer.points).toBe(pointsFor(answer.correct, answer.ms));
    }
  });

  it("never plays a pair more than three times in a UTC day, nor two matches at once", () => {
    const perPairDay = new Map<string, number>();
    for (const match of plan.matches) {
      const pair = match.participants.map((participant) => participant.userId).sort().join("|");
      const key = `${pair}|${match.startedAt.toISOString().slice(0, 10)}`;
      perPairDay.set(key, (perPairDay.get(key) ?? 0) + 1);
    }
    expect(Math.max(...perPairDay.values())).toBeLessThanOrEqual(ARENA.ratedPairPerDay);
    const lastEnd = new Map<string, number>();
    for (const match of plan.matches) {
      for (const participant of match.participants) {
        expect(match.startedAt.getTime()).toBeGreaterThan(lastEnd.get(participant.userId) ?? 0);
        lastEnd.set(participant.userId, match.endedAt.getTime());
      }
    }
  });

  it("gives the leaderboard a believable spread, with better players on top", () => {
    const ratings = plan.ratings.map((rating) => rating.rating);
    expect(Math.max(...ratings) - Math.min(...ratings)).toBeGreaterThanOrEqual(80);
    expect(Math.min(...ratings)).toBeGreaterThan(900);
    expect(Math.max(...ratings)).toBeLessThan(1500);
  });

  it("refuses a pool too small for questions, instead of writing a broken match", () => {
    expect(() => planArena({ players, pool: POOL.slice(0, 5), now, count: 3, seed: "small" })).toThrow(/pool is too small/);
  });
});

// ---- the seed against a real database ------------------------------------------------------

class FakeStorage implements StorageService {
  readonly isConfigured = true;
  readonly objects = new Map<string, Buffer>();
  async put(key: string, body: Buffer) {
    this.objects.set(key, body);
  }
  async get(key: string) {
    const body = this.objects.get(key);
    if (!body) throw new Error("missing");
    return body;
  }
  async getSignedReadUrl(key: string) {
    return `https://fake-storage.test/${key}`;
  }
  async delete(key: string) {
    this.objects.delete(key);
  }
}

/**
 * Runs the seed core against a migrated development database with an injected client and a fake storage (the CLI's
 * database-name guard is not involved: it is covered above). Everything it creates is under a throwaway namespace
 * and removed afterwards.
 *   TEST_DATABASE_URL=postgresql://ielts_water:ielts_water_dev@localhost:15432/ielts_water npx vitest run test/showcase-seed.e2e-spec.ts
 */
const DATABASE_URL = process.env.TEST_DATABASE_URL;

describe.skipIf(!DATABASE_URL)("SEED-01 showcase seed (real database)", () => {
  const namespace = `showcasetest${Date.now().toString(36)}`;
  const now = new Date();
  let prisma: PrismaClient;
  const storage = new FakeStorage();
  let first: ShowcaseSummary;
  let second: ShowcaseSummary;
  let before: Awaited<ReturnType<typeof fingerprint>>;

  const counts = async () => ({
    users: await prisma.user.count({ where: { email: { startsWith: `${namespace}.` } } }),
    posts: await prisma.post.count({ where: { author: { email: { startsWith: `${namespace}.` } } } }),
    comments: await prisma.comment.count({ where: { author: { email: { startsWith: `${namespace}.` } } } }),
    postVotes: await prisma.postVote.count({ where: { user: { email: { startsWith: `${namespace}.` } } } }),
    commentVotes: await prisma.commentVote.count({ where: { user: { email: { startsWith: `${namespace}.` } } } }),
    matches: await prisma.arenaMatch.count({ where: { id: { in: Array.from({ length: DEFAULT_MATCH_COUNT }, (_, index) => matchId(namespace, index)) } } }),
    answers: await prisma.arenaAnswer.count({ where: { user: { email: { startsWith: `${namespace}.` } } } }),
    history: await prisma.ratingHistory.count({ where: { user: { email: { startsWith: `${namespace}.` } } } }),
    ratings: await prisma.playerRating.count({ where: { user: { email: { startsWith: `${namespace}.` } } } }),
    tutors: await prisma.tutorProfile.count({ where: { user: { email: { startsWith: `${namespace}.` } } } }),
    availability: await prisma.tutorAvailability.count({ where: { profile: { user: { email: { startsWith: `${namespace}.` } } } } }),
  });

  /**
   * A fingerprint of the settled rows that exist before the seed and are not the seed's (untouched for five minutes, so
   * nothing another test suite is writing to right now): it must be identical afterwards, row for row.
   */
  const fingerprint = async (exclude: string, ids?: Record<string, string[]>) => {
    const old = new Date(now.getTime() - 5 * 60_000);
    const only = (key: string) => (ids ? { id: { in: ids[key] } } : { updatedAt: { lt: old } });
    const users = await prisma.user.findMany({ where: { email: { not: { startsWith: exclude } }, ...only("users") }, orderBy: { id: "asc" }, select: { id: true, email: true, displayName: true, role: true, passwordHash: true, avatarKey: true, updatedAt: true } });
    const posts = await prisma.post.findMany({ where: { author: { email: { not: { startsWith: exclude } } }, ...only("posts") }, orderBy: { id: "asc" }, select: { id: true, score: true, commentCount: true, updatedAt: true } });
    const tutors = await prisma.tutorProfile.findMany({ where: { user: { email: { not: { startsWith: exclude } } }, ...only("tutors") }, orderBy: { id: "asc" }, select: { id: true, status: true, updatedAt: true } });
    const ratings = await prisma.playerRating.findMany({ where: { user: { email: { not: { startsWith: exclude } } }, ...(ids ? { userId: { in: ids.ratings } } : { updatedAt: { lt: old } }) }, orderBy: { userId: "asc" } });
    const matches = await prisma.arenaMatch.findMany({ where: { participants: { none: { user: { email: { startsWith: exclude } } } }, ...(ids ? { id: { in: ids.matches } } : { status: { not: "ACTIVE" }, endedAt: { lt: old } }) }, orderBy: { id: "asc" }, select: { id: true, status: true, rated: true, endedAt: true } });
    return {
      ids: { users: users.map((row) => row.id), posts: posts.map((row) => row.id), tutors: tutors.map((row) => row.id), ratings: ratings.map((row) => row.userId), matches: matches.map((row) => row.id) },
      users: JSON.stringify(users),
      posts: JSON.stringify(posts),
      tutors: JSON.stringify(tutors),
      ratings: JSON.stringify(ratings),
      matches: JSON.stringify(matches),
    };
  };

  beforeAll(async () => {
    prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: DATABASE_URL }) });
    // Rows that already exist are taken as they are; only rows created during this run could differ, and they are ours.
    before = await fingerprint(`${namespace}.`);
    first = await seedShowcase({ prisma, storage, password: PASSWORD, now, namespace });
    second = await seedShowcase({ prisma, storage, password: PASSWORD, now, namespace });
  }, 120_000);

  afterAll(async () => {
    if (!prisma) return;
    const profiles = await prisma.tutorProfile.findMany({ where: { user: { email: { startsWith: `${namespace}.` } } }, select: { id: true } });
    await prisma.auditLog.deleteMany({ where: { targetType: "TUTOR_PROFILE", targetId: { in: profiles.map((profile) => profile.id) } } });
    await prisma.arenaMatch.deleteMany({ where: { id: { in: Array.from({ length: DEFAULT_MATCH_COUNT }, (_, index) => matchId(namespace, index)) } } });
    await prisma.user.deleteMany({ where: { email: { startsWith: `${namespace}.` } } }); // posts, comments, votes, ratings, tutors cascade
    await prisma.$disconnect();
  }, 60_000);

  it("creates the accounts, tutors, posts and Arena matches on the first run", () => {
    expect(first.users).toEqual({ created: 13, present: 0 });
    expect(first.tutors).toEqual({ created: 3, present: 0 });
    expect(first.avatars.created).toBe(13);
    expect(first.posts).toEqual({ created: SHOWCASE_POSTS.length, present: 0 });
    expect(first.comments.created).toBe(SHOWCASE_POSTS.reduce((sum, post) => sum + post.comments.length, 0));
    expect(first.matches.created).toBe(DEFAULT_MATCH_COUNT);
    expect(storageSize()).toBe(13);
  });

  const storageSize = () => storage.objects.size;

  it("is idempotent: the second run creates nothing and the data is unchanged", async () => {
    for (const [name, counter] of Object.entries(second)) expect(counter.created, name).toBe(0);
    expect(second.users.present).toBe(13);
    expect(second.posts.present).toBe(SHOWCASE_POSTS.length);
    expect(second.matches.present).toBe(DEFAULT_MATCH_COUNT);
    const after = await counts();
    expect(after).toMatchObject({ users: 13, posts: SHOWCASE_POSTS.length, matches: DEFAULT_MATCH_COUNT, tutors: 3, ratings: expect.any(Number) });
    expect(storageSize()).toBe(13);
  });

  it("changes no row that is not its own", async () => {
    expect(before.ids.users.length).toBeGreaterThan(0);
    expect(await fingerprint(`${namespace}.`, before.ids)).toEqual(before);
  });

  it("labels everything as demo, and creates no attempts, assessments, bookings or payments", async () => {
    const users = await prisma.user.findMany({ where: { email: { startsWith: `${namespace}.` } }, select: { id: true, email: true, displayName: true, emailVerified: true, role: true } });
    expect(users).toHaveLength(13);
    for (const user of users) {
      expect(user.email).toMatch(/@example\.test$/);
      expect(user.displayName).toMatch(/\(demo\)$/);
      expect(user.emailVerified).toBe(true);
      expect(user.role).toBe("LEARNER");
    }
    const ids = users.map((user) => user.id);
    expect(await prisma.attempt.count({ where: { userId: { in: ids } } })).toBe(0);
    expect(await prisma.booking.count({ where: { learnerId: { in: ids } } })).toBe(0);
    expect(await prisma.order.count({ where: { learnerId: { in: ids } } })).toBe(0);
  });

  it("makes the three tutors approved and listed (picture) but not bookable by default, with an approval audit entry", async () => {
    const profiles = await prisma.tutorProfile.findMany({ where: { user: { email: { startsWith: `${namespace}.` } } }, include: { user: { select: { avatarKey: true } }, availability: true } });
    expect(profiles).toHaveLength(3);
    for (const profile of profiles) {
      expect(profile.status).toBe("APPROVED");
      expect(profile.identityStatus).toBe("VERIFIED");
      expect(profile.identityTestData).toBe(true);
      expect(profile.user.avatarKey).toBeTruthy();
      expect(storage.objects.has(profile.user.avatarKey as string)).toBe(true);
      // Real payOS is on in the shared database: no weekly slots, so nobody can book (and pay) a demo tutor, unless asked.
      expect(profile.availability).toHaveLength(0);
      expect(profile.hourlyRateVnd).toBeGreaterThan(0);
      const audit = await prisma.auditLog.findMany({ where: { targetType: "TUTOR_PROFILE", targetId: profile.id, action: "tutor.approve" } });
      expect(audit).toHaveLength(1);
    }
  });

  it("adds weekly availability only when bookable tutors are asked for, and only once", async () => {
    const where = { profile: { user: { email: { startsWith: `${namespace}.` } } } };
    expect(await prisma.tutorAvailability.count({ where })).toBe(0);
    for (let run = 0; run < 2; run += 1) {
      const summary = await seedShowcase({ prisma, storage, password: PASSWORD, now, namespace, bookableTutors: true });
      expect(summary.tutors).toEqual({ created: 0, present: 3 });
    }
    expect(await prisma.tutorAvailability.count({ where })).toBe(SHOWCASE_TUTORS.reduce((sum, tutor) => sum + tutor.profile.availability.length, 0));
  });

  it("has no post, comment, vote or match before the account of the person who made it", async () => {
    const users = new Map((await prisma.user.findMany({ where: { email: { startsWith: `${namespace}.` } }, select: { id: true, createdAt: true } })).map((user) => [user.id, user.createdAt.getTime()]));
    const early = (userId: string, at: Date) => at.getTime() < (users.get(userId) as number);
    const mine = { in: [...users.keys()] };
    expect((await prisma.post.findMany({ where: { authorId: mine }, select: { authorId: true, createdAt: true } })).filter((row) => early(row.authorId, row.createdAt))).toEqual([]);
    expect((await prisma.comment.findMany({ where: { authorId: mine }, select: { authorId: true, createdAt: true } })).filter((row) => early(row.authorId, row.createdAt))).toEqual([]);
    expect((await prisma.postVote.findMany({ where: { userId: mine }, select: { userId: true, createdAt: true } })).filter((row) => early(row.userId, row.createdAt))).toEqual([]);
    expect((await prisma.commentVote.findMany({ where: { userId: mine }, select: { userId: true, createdAt: true } })).filter((row) => early(row.userId, row.createdAt))).toEqual([]);
    expect((await prisma.arenaParticipant.findMany({ where: { userId: mine }, select: { userId: true, match: { select: { startedAt: true } } } })).filter((row) => early(row.userId, row.match.startedAt))).toEqual([]);
  });

  it("writes posts and comments over the last three weeks that pass the community contact rules, with consistent counts", async () => {
    const posts = await prisma.post.findMany({ where: { author: { email: { startsWith: `${namespace}.` } } }, include: { comments: true, votes: true, tags: true } });
    expect(posts).toHaveLength(SHOWCASE_POSTS.length);
    for (const post of posts) {
      assertNoContactInfo({ title: post.title, body: post.body }, "community");
      expect(post.visibility).toBe("PUBLIC");
      expect(post.moderationStatus).toBe("VISIBLE");
      expect(post.createdAt.getTime()).toBeLessThanOrEqual(now.getTime());
      expect(post.createdAt.getTime()).toBeGreaterThan(now.getTime() - 23 * 86_400_000);
      expect(post.tags.length).toBeGreaterThan(0);
      expect(post.commentCount).toBe(post.comments.length);
      expect(post.upvotes).toBe(post.votes.filter((vote) => vote.value === 1).length);
      expect(post.downvotes).toBe(post.votes.filter((vote) => vote.value === -1).length);
      expect(post.score).toBe(post.upvotes - post.downvotes);
      expect(post.votes.some((vote) => vote.userId === post.authorId)).toBe(false);
      for (const comment of post.comments) {
        assertNoContactInfo({ body: comment.body }, "community");
        expect(comment.createdAt.getTime()).toBeGreaterThanOrEqual(post.createdAt.getTime());
        expect(comment.createdAt.getTime()).toBeLessThanOrEqual(now.getTime());
        if (comment.parentId) expect(post.comments.find((candidate) => candidate.id === comment.parentId)?.parentId ?? null).toBeNull();
      }
    }
    const times = posts.map((post) => post.createdAt.getTime());
    expect(Math.max(...times) - Math.min(...times)).toBeGreaterThan(14 * 86_400_000);
  });

  it("records Arena matches whose results, ratings and history are consistent with a chronological Elo replay", async () => {
    const ids = Array.from({ length: DEFAULT_MATCH_COUNT }, (_, index) => matchId(namespace, index));
    const matches = await prisma.arenaMatch.findMany({ where: { id: { in: ids } }, orderBy: [{ startedAt: "asc" }, { id: "asc" }], include: { participants: true, answers: true, ratingEvents: true } });
    expect(matches).toHaveLength(DEFAULT_MATCH_COUNT);

    const state = new Map<string, { rating: number; peak: number; games: number; wins: number; losses: number; draws: number }>();
    const perPairDay = new Map<string, number>();
    for (const match of matches) {
      expect(match.status).toBe("FINISHED");
      expect(match.rated).toBe(true);
      expect(match.endReason).toBeNull();
      expect(match.endedAt).not.toBeNull();
      expect(match.answers.length).toBeGreaterThan(0);
      expect(match.participants).toHaveLength(2);
      expect(match.startedAt.getTime()).toBeGreaterThan(now.getTime() - 15 * 86_400_000);
      expect(match.endedAt!.getTime()).toBeLessThanOrEqual(now.getTime());
      const [a, b] = match.participants;

      const tally = (userId: string) => {
        const mine = match.answers.filter((answer) => answer.userId === userId);
        const right = mine.filter((answer) => answer.correct);
        return { correct: right.length, correctMs: right.reduce((sum, answer) => sum + answer.ms, 0), score: mine.reduce((sum, answer) => sum + answer.points, 0) };
      };
      for (const participant of match.participants) expect(tally(participant.userId)).toEqual({ correct: participant.correct, correctMs: participant.correctMs, score: participant.score });
      const resultA = decideResult(tally(a.userId), tally(b.userId));
      expect(a.result).toBe(resultA);
      expect(b.result).toBe(resultA === "WIN" ? "LOSS" : resultA === "LOSS" ? "WIN" : "DRAW");

      const questions = match.questions as { options: string[]; answer: number }[];
      expect(questions).toHaveLength(ARENA.questions);
      for (const answer of match.answers) {
        expect(answer.index).toBeGreaterThanOrEqual(0);
        expect(answer.index).toBeLessThan(questions.length);
        expect(answer.correct).toBe(answer.choice === questions[answer.index].answer);
        expect(answer.points).toBe(pointsFor(answer.correct, answer.ms));
      }

      const mine = (userId: string) => state.get(userId) ?? { rating: START_RATING, peak: START_RATING, games: 0, wins: 0, losses: 0, draws: 0 };
      const stateA = mine(a.userId);
      const stateB = mine(b.userId);
      expect([a.ratingBefore, b.ratingBefore]).toEqual([stateA.rating, stateB.rating]);
      const next = updateRatings({ rating: stateA.rating, gamesPlayed: stateA.games }, { rating: stateB.rating, gamesPlayed: stateB.games }, a.result === "WIN" ? 1 : a.result === "DRAW" ? 0.5 : 0);
      expect([a.ratingAfter, b.ratingAfter]).toEqual([next.a, next.b]);
      for (const [participant, previous, after] of [[a, stateA, next.a], [b, stateB, next.b]] as const) {
        state.set(participant.userId, {
          rating: after,
          peak: Math.max(previous.peak, after),
          games: previous.games + 1,
          wins: previous.wins + (participant.result === "WIN" ? 1 : 0),
          losses: previous.losses + (participant.result === "LOSS" ? 1 : 0),
          draws: previous.draws + (participant.result === "DRAW" ? 1 : 0),
        });
        const event = match.ratingEvents.find((row) => row.userId === participant.userId);
        expect(event).toMatchObject({ before: participant.ratingBefore, after, delta: after - (participant.ratingBefore as number) });
      }
      expect(match.ratingEvents).toHaveLength(2);

      // The engine counts rated matches per pair since midnight UTC.
      const key = `${[a.userId, b.userId].sort().join("|")}|${match.createdAt.toISOString().slice(0, 10)}`;
      perPairDay.set(key, (perPairDay.get(key) ?? 0) + 1);
    }
    expect(Math.max(...perPairDay.values())).toBeLessThanOrEqual(ARENA.ratedPairPerDay);

    const ratings = await prisma.playerRating.findMany({ where: { user: { email: { startsWith: `${namespace}.` } } } });
    expect(ratings.length).toBe(state.size);
    for (const row of ratings) {
      const expected = state.get(row.userId);
      expect(expected, row.userId).toBeDefined();
      expect(row).toMatchObject({ rating: expected!.rating, peakRating: expected!.peak, gamesPlayed: expected!.games, wins: expected!.wins, losses: expected!.losses, draws: expected!.draws });
    }
    const spread = ratings.map((row) => row.rating);
    expect(Math.max(...spread) - Math.min(...spread)).toBeGreaterThanOrEqual(60);
    // A rating history row for each player in each match, and none for anything else.
    expect(await prisma.ratingHistory.count({ where: { user: { email: { startsWith: `${namespace}.` } } } })).toBe(DEFAULT_MATCH_COUNT * 2);
  });
});

describe.skipIf(!DATABASE_URL)("SEED-01 showcase seed refusals and failures (real database)", () => {
  const base = `showcasefail${Date.now().toString(36)}`;
  const namespaces: string[] = [];
  let prisma: PrismaClient;
  const fresh = (label: string) => {
    const namespace = `${base}${label}`;
    namespaces.push(namespace);
    return namespace;
  };
  const now = new Date();

  beforeAll(() => {
    prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: DATABASE_URL }) });
  });

  afterAll(async () => {
    for (const namespace of namespaces) {
      const profiles = await prisma.tutorProfile.findMany({ where: { user: { email: { startsWith: `${namespace}.` } } }, select: { id: true } });
      await prisma.auditLog.deleteMany({ where: { targetType: "TUTOR_PROFILE", targetId: { in: profiles.map((profile) => profile.id) } } });
      await prisma.arenaMatch.deleteMany({ where: { id: { in: Array.from({ length: 12 }, (_, index) => matchId(namespace, index)) } } });
      await prisma.user.deleteMany({ where: { email: { startsWith: `${namespace}.` } } });
    }
    await prisma.user.deleteMany({ where: { email: PEOPLE[0].email, displayName: "Showcase test (demo)" } });
    await prisma.$disconnect();
  }, 60_000);

  const existing = async (namespace: string, data: { displayName: string | null; emailVerified: boolean; password: string | null }) =>
    prisma.user.create({ data: { email: showcaseEmail(namespace, "hoangnam"), displayName: data.displayName, emailVerified: data.emailVerified, passwordHash: data.password ? await hashPassword(data.password) : null } });

  it("refuses an existing showcase email that is not a verified demo account with DEMO_PASSWORD, and changes nothing", async () => {
    const cases: [string, { displayName: string | null; emailVerified: boolean; password: string | null }][] = [
      ["a", { displayName: "Someone Real", emailVerified: true, password: PASSWORD }],
      ["b", { displayName: "Someone (demo)", emailVerified: false, password: PASSWORD }],
      ["c", { displayName: "Someone (demo)", emailVerified: true, password: "another-throwaway-password" }],
      ["d", { displayName: "Someone (demo)", emailVerified: true, password: null }],
    ];
    for (const [label, data] of cases) {
      const namespace = fresh(label);
      const row = await existing(namespace, data);
      await expect(seedShowcase({ prisma, storage: new FakeStorage(), password: PASSWORD, now, namespace }), label).rejects.toThrow(/not a demo account created by this seed/);
      expect(await prisma.user.count({ where: { email: { startsWith: `${namespace}.` } } })).toBe(1);
      expect(await prisma.user.findUniqueOrThrow({ where: { id: row.id } })).toEqual(row);
      expect(await prisma.post.count({ where: { author: { email: { startsWith: `${namespace}.` } } } })).toBe(0);
    }
  });

  it("accepts an existing showcase account that matches (demo name, verified, DEMO_PASSWORD)", async () => {
    const namespace = fresh("ok");
    await existing(namespace, { displayName: "Hoàng Nam (demo)", emailVerified: true, password: PASSWORD });
    const summary = await seedShowcase({ prisma, storage: new FakeStorage(), password: PASSWORD, now, namespace, matchCount: 0 });
    expect(summary.users).toEqual({ created: 12, present: 1 });
  }, 60_000);

  it("refuses a database that already holds the demo:setup accounts", async () => {
    const namespace = fresh("setup");
    const taken = await prisma.user.findUnique({ where: { email: PEOPLE[0].email } });
    if (taken) return; // never touch a real account: nothing to prove here
    await prisma.user.create({ data: { email: PEOPLE[0].email, displayName: "Showcase test (demo)" } });
    try {
      await expect(seedShowcase({ prisma, storage: new FakeStorage(), password: PASSWORD, now, namespace })).rejects.toThrow(/demo:setup/);
      expect(await prisma.user.count({ where: { email: { startsWith: `${namespace}.` } } })).toBe(0);
    } finally {
      await prisma.user.deleteMany({ where: { email: PEOPLE[0].email, displayName: "Showcase test (demo)" } });
    }
  });

  it("leaves a partly present Arena alone, with a warning", async () => {
    const namespace = fresh("partial");
    await seedShowcase({ prisma, storage: new FakeStorage(), password: PASSWORD, now, namespace, matchCount: 5, pool: POOL });
    const before = await prisma.arenaMatch.count({ where: { id: { in: Array.from({ length: 12 }, (_, index) => matchId(namespace, index)) } } });
    const ratingsBefore = JSON.stringify(await prisma.playerRating.findMany({ where: { user: { email: { startsWith: `${namespace}.` } } }, orderBy: { userId: "asc" } }));
    const messages: string[] = [];
    const summary = await seedShowcase({ prisma, storage: new FakeStorage(), password: PASSWORD, now, namespace, matchCount: 8, pool: POOL, log: (message) => messages.push(message) });
    expect(before).toBe(5);
    expect(summary.matches).toEqual({ created: 0, present: 5 });
    expect(messages.join("\n")).toMatch(/only 5 of 8/);
    expect(await prisma.arenaMatch.count({ where: { id: { in: Array.from({ length: 12 }, (_, index) => matchId(namespace, index)) } } })).toBe(5);
    expect(JSON.stringify(await prisma.playerRating.findMany({ where: { user: { email: { startsWith: `${namespace}.` } } }, orderBy: { userId: "asc" } }))).toBe(ratingsBefore);
  }, 60_000);

  it("refuses to overwrite ratings of a learner who already has Arena games from elsewhere", async () => {
    const namespace = fresh("rated");
    await seedShowcase({ prisma, storage: new FakeStorage(), password: PASSWORD, now, namespace, matchCount: 0 });
    const user = await prisma.user.findUniqueOrThrow({ where: { email: showcaseEmail(namespace, "hoangnam") } });
    await prisma.playerRating.create({ data: { userId: user.id, rating: 1337, peakRating: 1337, gamesPlayed: 4, wins: 3, losses: 1 } });
    await expect(seedShowcase({ prisma, storage: new FakeStorage(), password: PASSWORD, now, namespace, matchCount: 5, pool: POOL })).rejects.toThrow(/Refusing to overwrite/);
    expect(await prisma.playerRating.findUniqueOrThrow({ where: { userId: user.id } })).toMatchObject({ rating: 1337, gamesPlayed: 4 });
    expect(await prisma.arenaMatch.count({ where: { id: { in: Array.from({ length: 12 }, (_, index) => matchId(namespace, index)) } } })).toBe(0);
  }, 60_000);

  it("warns and goes on when a learner's picture cannot be stored, but fails when a tutor's cannot", async () => {
    class FlakyStorage extends FakeStorage {
      puts = 0;
      constructor(private readonly failures: number) {
        super();
      }
      async put(key: string, body: Buffer) {
        this.puts += 1;
        if (this.puts <= this.failures) throw new Error("storage down");
        await super.put(key, body);
      }
    }
    const learnersOnly = fresh("pica");
    const messages: string[] = [];
    const summary = await seedShowcase({ prisma, storage: new FlakyStorage(SHOWCASE_LEARNERS.length), password: PASSWORD, now, namespace: learnersOnly, matchCount: 0, log: (message) => messages.push(message) });
    expect(summary.avatars.created).toBe(3);
    expect(messages.filter((message) => message.includes("warning: no profile picture"))).toHaveLength(SHOWCASE_LEARNERS.length);

    const tutorsFail = fresh("picb");
    await expect(seedShowcase({ prisma, storage: new FlakyStorage(1000), password: PASSWORD, now, namespace: tutorsFail, matchCount: 0 })).rejects.toThrow(/Could not store the profile picture/);
    expect(await prisma.tutorProfile.count({ where: { user: { email: { startsWith: `${tutorsFail}.` } } } })).toBe(0);
  }, 60_000);
});
