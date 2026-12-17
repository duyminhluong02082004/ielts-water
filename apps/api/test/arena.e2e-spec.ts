import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { io, type Socket } from "socket.io-client";
import { HttpExceptionFilter } from "../src/common/filters/http-exception.filter";
import { EMAIL_PROVIDER, type EmailProvider } from "../src/messaging/email-provider";
import {
  ARENA,
  blankOut,
  buildQuestions,
  decideResult,
  expectedScore,
  kFactor,
  pairQueue,
  pointsFor,
  publicQuestion,
  ratingWindow,
  updateRatings,
  type Seeker,
  type VocabEntry,
} from "../src/arena/arena.rules";

const POOL: VocabEntry[] = [
  { word: "cooperate", meaning: "to work together", partOfSpeech: "verb", example: "The two companies agreed to cooperate on the research." },
  { word: "colleague", meaning: "a person you work with", partOfSpeech: "noun", example: "I often have lunch with my colleagues." },
  { word: "commute", meaning: "to travel to work", partOfSpeech: "verb", example: "Many people commute by train." },
  { word: "negotiate", meaning: "to discuss to reach agreement", partOfSpeech: "verb", example: "They negotiated a new contract." },
  { word: "postpone", meaning: "to delay until later", partOfSpeech: "verb", example: "We had to postpone the trip." },
  { word: "landmark", meaning: "a famous building or place", partOfSpeech: "noun", example: "The tower is a city landmark." },
  { word: "suburb", meaning: "an area outside a city centre", partOfSpeech: "noun", example: "They live in a quiet suburb." },
  { word: "skyline", meaning: "the outline of buildings against the sky", partOfSpeech: "noun", example: "The skyline glows at night." },
];

describe("arena rules (ARN-01 / LDR-01)", () => {
  it("moves ratings by Elo, zero-sum between equals", () => {
    expect(expectedScore(1200, 1200)).toBeCloseTo(0.5);
    expect(expectedScore(1400, 1200)).toBeCloseTo(0.76, 2);
    expect(kFactor(1200, 3)).toBe(40);
    expect(kFactor(1500, 30)).toBe(20);
    expect(kFactor(2450, 30)).toBe(10);
    expect(updateRatings({ rating: 1200, gamesPlayed: 0 }, { rating: 1200, gamesPlayed: 0 }, 1)).toEqual({ a: 1220, b: 1180 });
    expect(updateRatings({ rating: 1200, gamesPlayed: 20 }, { rating: 1200, gamesPlayed: 20 }, 0.5)).toEqual({ a: 1200, b: 1200 });
    // An upset moves more than an expected win.
    const upset = updateRatings({ rating: 1000, gamesPlayed: 20 }, { rating: 1400, gamesPlayed: 20 }, 1);
    expect(upset.a - 1000).toBeGreaterThan(15);
    expect(updateRatings({ rating: 110, gamesPlayed: 20 }, { rating: 110, gamesPlayed: 20 }, 0).a).toBe(100);
  });

  it("scores right and fast answers, never late or wrong ones", () => {
    expect(pointsFor(true, 0)).toBe(109);
    expect(pointsFor(true, ARENA.roundMs)).toBe(100);
    expect(pointsFor(true, ARENA.roundMs + 1)).toBe(0);
    expect(pointsFor(false, 100)).toBe(0);
    // Ten instant answers can never outscore one more right answer.
    expect(9 * pointsFor(true, 0)).toBeLessThan(10 * pointsFor(true, ARENA.roundMs));
  });

  it("wins on right answers first, then on less time spent on them", () => {
    expect(decideResult({ correct: 10, correctMs: 60_000 }, { correct: 9, correctMs: 9_000 })).toBe("WIN");
    expect(decideResult({ correct: 10, correctMs: 21_400 }, { correct: 10, correctMs: 21_401 })).toBe("WIN");
    expect(decideResult({ correct: 10, correctMs: 30_000 }, { correct: 10, correctMs: 12_000 })).toBe("LOSS");
    expect(decideResult({ correct: 7, correctMs: 30_000 }, { correct: 7, correctMs: 30_000 })).toBe("DRAW");
  });

  it("pairs the longest wait first, the closest rating within a widening window, nobody twice", () => {
    expect(ratingWindow(0)).toBe(100);
    expect(ratingWindow(12_000)).toBe(200);
    expect(ratingWindow(60_000)).toBe(Number.POSITIVE_INFINITY);
    const now = 100_000;
    const seeker = (userId: string, rating: number, waitedMs: number, mode: Seeker["mode"] = "VOCAB_DUEL"): Seeker => ({ userId, rating, mode, since: now - waitedMs });
    const none = () => false;

    // Closest rating wins; equal gaps go to the longer wait.
    expect(pairQueue([seeker("a", 1200, 9_000), seeker("b", 1260, 1_000), seeker("c", 1230, 2_000), seeker("d", 1170, 3_000)], now, none).map(([x, y]) => [x.userId, y.userId])).toEqual([
      ["a", "d"],
      ["c", "b"],
    ]);
    // Too far apart at first, paired once the window has widened.
    expect(pairQueue([seeker("a", 1200, 0), seeker("b", 1500, 0)], now, none)).toEqual([]);
    expect(pairQueue([seeker("a", 1200, 30_000), seeker("b", 1500, 0)], now, none)).toHaveLength(1);
    expect(pairQueue([seeker("a", 1200, 0), seeker("b", 2400, 61_000)], now, none)).toHaveLength(1);
    // Never across modes, never with yourself, never between people who blocked each other.
    expect(pairQueue([seeker("a", 1200, 0), seeker("b", 1200, 0, "GAP_FILL")], now, none)).toEqual([]);
    expect(pairQueue([seeker("a", 1200, 0), seeker("a", 1200, 0)], now, none)).toEqual([]);
    expect(pairQueue([seeker("a", 1200, 0), seeker("b", 1200, 0)], now, (x, y) => [x, y].sort().join() === "a,b")).toEqual([]);
    // Five people: two pairs, everyone at most once.
    const five = pairQueue(["a", "b", "c", "d", "e"].map((id, index) => seeker(id, 1200, index * 1000)), now, none).flat().map((entry) => entry.userId);
    expect(five).toHaveLength(4);
    expect(new Set(five).size).toBe(4);
  });

  it("builds fair questions and hides the answer from players", () => {
    let seed = 7;
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const duel = buildQuestions(POOL, "VOCAB_DUEL", 5, random);
    expect(duel).toHaveLength(5);
    for (const question of duel) {
      expect(question.options).toHaveLength(4);
      expect(new Set(question.options).size).toBe(4);
      expect(POOL.find((entry) => entry.word === question.options[question.answer])?.meaning).toBe(question.prompt);
    }
    const gap = buildQuestions(POOL, "GAP_FILL", 3, random);
    for (const question of gap) expect(question.prompt).toContain("_____");
    expect(publicQuestion(duel[0], 0, 5)).not.toHaveProperty("answer");
    expect(publicQuestion(duel[0], 0, 5)).not.toHaveProperty("explanation");
    expect(blankOut("I often have lunch with my colleagues.", "colleague")).toBe("I often have lunch with my _____.");
    expect(blankOut("Nothing here.", "colleague")).toBeNull();
  });
});

/**
 * A real match over socket.io against a real database: two players are
 * paired, answer, and the server scores them and moves their ratings.
 *   TEST_DATABASE_URL=postgresql://… npx vitest run test/arena.e2e-spec.ts
 */
const DATABASE_URL = process.env.TEST_DATABASE_URL;

describe.skipIf(!DATABASE_URL)("arena match (ARN-01, real database)", () => {
  const provider: EmailProvider = { send: async () => undefined };
  let app: INestApplication;
  let prisma: import("../src/prisma/prisma.service").PrismaService;
  let baseUrl = "";
  const original = { DATABASE_URL: process.env.DATABASE_URL, AUTH_EMAIL_VERIFICATION: process.env.AUTH_EMAIL_VERIFICATION };
  const timing = { ...ARENA };
  const stamp = Date.now();
  const emails = { a: `arena-a-${stamp}@example.test`, b: `arena-b-${stamp}@example.test`, c: `arena-c-${stamp}@example.test`, d: `arena-d-${stamp}@example.test` };
  const cookies = { a: "", b: "", c: "", d: "" };
  const ids = { a: "", b: "", c: "", d: "" };
  const sockets: Socket[] = [];
  let matchId = "";

  const connect = (cookie: string, origin = "http://localhost:3000") =>
    new Promise<Socket>((resolve, reject) => {
      const socket = io(baseUrl, { path: "/api/v1/arena/socket", addTrailingSlash: false, transports: ["websocket"], extraHeaders: { Cookie: cookie, Origin: origin }, forceNew: true });
      sockets.push(socket);
      socket.on("connect", () => resolve(socket));
      socket.on("connect_error", reject);
    });
  const nextEvent = <T>(socket: Socket, event: string, timeoutMs = 8000) =>
    new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`no ${event}`)), timeoutMs);
      socket.once(event, (payload: T) => {
        clearTimeout(timer);
        resolve(payload);
      });
    });
  const emit = <T>(socket: Socket, event: string, payload?: unknown) => socket.timeout(5000).emitWithAck(event, payload) as Promise<T>;

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.AUTH_EMAIL_VERIFICATION = "optional";
    // Short pauses so a whole match runs in a few seconds; the round length is unchanged.
    Object.assign(ARENA, { countdownMs: 50, revealMs: 50 });
    const { AppModule } = await import("../src/app.module");
    const { PrismaService } = await import("../src/prisma/prisma.service");
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EMAIL_PROVIDER).useValue(provider).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("/api/v1");
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.listen(0);
    baseUrl = (await app.getUrl()).replace("[::1]", "localhost");
    prisma = app.get(PrismaService);
    for (const key of ["a", "b", "c", "d"] as const) {
      const response = await request(app.getHttpServer()).post("/api/v1/auth/register").send({ email: emails[key], password: `arena-test-password-${key}`, acceptTerms: true }).expect(201);
      cookies[key] = String(response.headers["set-cookie"]).split(";")[0];
      ids[key] = response.body.id;
    }
  }, 60_000);

  afterAll(async () => {
    for (const socket of sockets) socket.disconnect();
    Object.assign(ARENA, timing);
    if (prisma) {
      await prisma.arenaMatch.deleteMany({ where: { participants: { some: { userId: { in: Object.values(ids) } } } } });
      await prisma.user.deleteMany({ where: { email: { in: Object.values(emails) } } });
    }
    await app?.close();
    process.env.DATABASE_URL = original.DATABASE_URL;
    if (original.AUTH_EMAIL_VERIFICATION === undefined) delete process.env.AUTH_EMAIL_VERIFICATION;
    else process.env.AUTH_EMAIL_VERIFICATION = original.AUTH_EMAIL_VERIFICATION;
  });

  it("refuses a socket without a session or from another site", async () => {
    const anonymous = io(baseUrl, { path: "/api/v1/arena/socket", addTrailingSlash: false, transports: ["websocket"], forceNew: true });
    sockets.push(anonymous);
    expect(await nextEvent<{ code: string }>(anonymous, "arena:error")).toMatchObject({ code: "UNAUTHENTICATED" });
    const foreign = io(baseUrl, { path: "/api/v1/arena/socket", addTrailingSlash: false, transports: ["websocket"], extraHeaders: { Cookie: cookies.a, Origin: "https://evil.example" }, forceNew: true });
    sockets.push(foreign);
    expect(await nextEvent<{ code: string }>(foreign, "arena:error")).toMatchObject({ code: "ORIGIN_NOT_ALLOWED" });
  });

  it("lets a native app in: no Origin header, session cookie, long-polling or WebSocket (MOB-11)", async () => {
    // A phone's HTTP and WebSocket clients send no Origin (only browsers do); the cookie alone says who it is.
    for (const transport of ["polling", "websocket"] as const) {
      const native = io(baseUrl, { path: "/api/v1/arena/socket", addTrailingSlash: false, transports: [transport], extraHeaders: { Cookie: cookies.c }, forceNew: true });
      sockets.push(native);
      expect(await nextEvent<{ userId: string }>(native, "arena:ready")).toEqual({ userId: ids.c });
      native.disconnect();
    }
  });

  it("pairs two players and plays a match the server scores", async () => {
    const a = await connect(cookies.a);
    const b = await connect(cookies.b);
    expect(await emit(a, "queue:join", { mode: "VOCAB_DUEL" })).toMatchObject({ ok: true, status: "queued" });
    // The lobby counts people waiting, by mode, without naming anyone.
    const live = await request(app.getHttpServer()).get("/api/v1/arena/live").expect(200);
    expect(live.body).toEqual({ waiting: { VOCAB_DUEL: 1, GAP_FILL: 0 }, playing: 0 });
    expect(await emit(a, "queue:join", { mode: "NOT_A_MODE" })).toMatchObject({ ok: false, code: "VALIDATION_FAILED" });
    await emit(a, "queue:join", { mode: "VOCAB_DUEL" });

    const foundA = nextEvent<{ matchId: string; rated: boolean; players: { id: string }[] }>(a, "match:found");
    const joined = await emit<{ ok: boolean; status: string; matchId: string }>(b, "queue:join", { mode: "VOCAB_DUEL" });
    expect(joined).toMatchObject({ ok: true, status: "matched" });
    const found = await foundA;
    matchId = found.matchId;
    expect(found.rated).toBe(true);
    expect(found.players.map((player) => player.id).sort()).toEqual([ids.a, ids.b].sort());
    expect(JSON.stringify(found)).not.toContain('"answer"');

    // The answers are only on the server; the test reads them from the database.
    const stored = await prisma.arenaMatch.findUniqueOrThrow({ where: { id: matchId }, select: { questions: true } });
    const answers = (stored.questions as { answer: number }[]).map((question) => question.answer);

    const end = nextEvent<{ players: { id: string; result: string; ratingBefore: number; ratingAfter: number; correct: number }[] }>(a, "match:end", 30_000);
    for (let index = 0; index < answers.length; index += 1) {
      const question = await nextEvent<{ index: number; options: string[] }>(a, "match:question");
      expect(question).not.toHaveProperty("answer");
      expect(question.index).toBe(index);
      expect(await emit(a, "match:answer", { matchId, index, choice: answers[index] })).toMatchObject({ ok: true, accepted: true });
      // A second answer to the same question is ignored.
      expect(await emit(a, "match:answer", { matchId, index, choice: (answers[index] + 1) % 4 })).toMatchObject({ ok: true, accepted: false });
      const reveal = nextEvent<{ answer: number }>(a, "match:reveal");
      await emit(b, "match:answer", { matchId, index, choice: (answers[index] + 1) % 4 });
      expect((await reveal).answer).toBe(answers[index]);
    }
    const result = await end;
    const byId = new Map(result.players.map((player) => [player.id, player]));
    expect(byId.get(ids.a)).toMatchObject({ result: "WIN", correct: 10, ratingBefore: 1200, ratingAfter: 1220 });
    expect(byId.get(ids.b)).toMatchObject({ result: "LOSS", correct: 0, ratingBefore: 1200, ratingAfter: 1180 });
  }, 60_000);

  it("records ratings, the leaderboard and the review", async () => {
    const history = await prisma.ratingHistory.findMany({ where: { matchId } });
    expect(history.map((row) => row.delta).sort()).toEqual([-20, 20]);

    const board = await request(app.getHttpServer()).get("/api/v1/arena/leaderboard").expect(200);
    const mine = board.body.items.find((item: { player: { id: string } }) => item.player.id === ids.a);
    expect(mine).toMatchObject({ rating: 1220, gamesPlayed: 1, wins: 1 });
    expect(JSON.stringify(board.body)).not.toContain("@example.test");

    const me = await request(app.getHttpServer()).get("/api/v1/arena/me").set("Cookie", cookies.b).expect(200);
    expect(me.body).toMatchObject({ rating: 1180, losses: 1, provisional: true, recent: [{ matchId, result: "LOSS", delta: -20 }] });

    const review = await request(app.getHttpServer()).get(`/api/v1/arena/matches/${matchId}`).set("Cookie", cookies.b).expect(200);
    expect(review.body.questions).toHaveLength(10);
    expect(review.body.questions[0]).toMatchObject({ correct: false, points: 0 });
    expect(review.body.questions[0].answer).toBeTypeOf("number");
    await request(app.getHttpServer()).get(`/api/v1/arena/matches/${matchId}`).expect(401);
  });

  it("practice runs alone and is never rated; leaving ends it", async () => {
    const a = sockets.find((socket) => socket.connected && socket.io.opts.extraHeaders?.Cookie === cookies.a) ?? (await connect(cookies.a));
    const found = nextEvent<{ matchId: string; rated: boolean }>(a, "match:found");
    const started = await emit<{ ok: boolean; matchId: string }>(a, "practice:start", { mode: "GAP_FILL" });
    expect(started.ok).toBe(true);
    expect((await found).rated).toBe(false);
    const closed = nextEvent(a, "match:closed");
    await emit(a, "match:forfeit", { matchId: started.matchId });
    await closed;
    const row = await prisma.arenaMatch.findUniqueOrThrow({ where: { id: started.matchId } });
    expect(row).toMatchObject({ status: "ABANDONED", rated: false });
    expect(await prisma.ratingHistory.count({ where: { matchId: started.matchId } })).toBe(0);
  });
  it("a rated match that ends with nobody answering is void; leaving is not", async () => {
    const c = await connect(cookies.c);
    const d = await connect(cookies.d);
    type End = { rated: boolean; voided: boolean; players: { id: string; result: string | null; ratingBefore: number | null; ratingAfter: number | null }[] };
    // Short rounds so a match nobody answers runs out in a couple of seconds.
    Object.assign(ARENA, { roundMs: 100 });
    try {

      // Two natural zero-answer matches: void, no Elo, and neither uses the pair's limit of 3 rated matches a day.
      for (let round = 0; round < 2; round += 1) {
        await emit(c, "queue:join", { mode: "VOCAB_DUEL" });
        const foundC = nextEvent<{ matchId: string; rated: boolean }>(c, "match:found");
        const end = nextEvent<End>(c, "match:end", 30_000);
        await emit(d, "queue:join", { mode: "VOCAB_DUEL" });
        const found = await foundC;
        expect(found.rated).toBe(true);
        const result = await end;
        expect(result).toMatchObject({ rated: false, voided: true });
        for (const player of result.players) expect(player).toMatchObject({ result: null, ratingBefore: null, ratingAfter: null });
        expect(await prisma.arenaMatch.findUniqueOrThrow({ where: { id: found.matchId }, select: { rated: true, endReason: true } })).toEqual({ rated: false, endReason: "no_answers" });
        expect(await prisma.ratingHistory.count({ where: { matchId: found.matchId } })).toBe(0);
      }
      expect(await prisma.playerRating.count({ where: { userId: { in: [ids.c, ids.d] } } })).toBe(0);

      // Leaving at once with zero answers is NOT void: rated, the leaver loses, and it uses up one of the pair's matches.
      await emit(c, "queue:join", { mode: "VOCAB_DUEL" });
      const foundC = nextEvent<{ matchId: string; rated: boolean }>(c, "match:found");
      await emit(d, "queue:join", { mode: "VOCAB_DUEL" });
      const found = await foundC;
      expect(found.rated).toBe(true);
      const end = nextEvent<End>(c, "match:end");
      await emit(c, "match:forfeit", { matchId: found.matchId });
      const result = await end;
      expect(result).toMatchObject({ rated: true, voided: false });
      const byId = new Map(result.players.map((player) => [player.id, player]));
      expect(byId.get(ids.d)).toMatchObject({ result: "WIN", ratingAfter: 1220 });
      expect(byId.get(ids.c)).toMatchObject({ result: "LOSS", ratingAfter: 1180 });
      expect(await prisma.arenaMatch.findUniqueOrThrow({ where: { id: found.matchId }, select: { rated: true } })).toEqual({ rated: true });
      const ratedToday = await prisma.arenaMatch.count({
        where: { rated: true, status: "FINISHED", AND: [{ participants: { some: { userId: ids.c } } }, { participants: { some: { userId: ids.d } } }] },
      });
      expect(ratedToday).toBe(1);

      // One answer then a forfeit: rated as before.
      Object.assign(ARENA, { roundMs: timing.roundMs });
      await emit(c, "queue:join", { mode: "VOCAB_DUEL" });
      const foundC2 = nextEvent<{ matchId: string; rated: boolean }>(c, "match:found");
      const firstQuestion = nextEvent(d, "match:question");
      await emit(d, "queue:join", { mode: "VOCAB_DUEL" });
      const second = await foundC2;
      expect(second.rated).toBe(true);
      const stored = await prisma.arenaMatch.findUniqueOrThrow({ where: { id: second.matchId }, select: { questions: true } });
      const answers = (stored.questions as { answer: number }[]).map((question) => question.answer);
      await firstQuestion;
      await emit(d, "match:answer", { matchId: second.matchId, index: 0, choice: answers[0] });
      const end2 = nextEvent<End>(d, "match:end");
      await emit(c, "match:forfeit", { matchId: second.matchId });
      const result2 = await end2;
      expect(result2).toMatchObject({ rated: true, voided: false });
      expect(new Map(result2.players.map((player) => [player.id, player])).get(ids.d)).toMatchObject({ result: "WIN" });
    } finally {
      Object.assign(ARENA, { roundMs: timing.roundMs });
    }
  }, 90_000);

  it("with as many right answers, the one who answered sooner wins", async () => {
    const a = await connect(cookies.a);
    const b = await connect(cookies.b);
    await emit(a, "queue:join", { mode: "GAP_FILL" });
    const found = nextEvent<{ matchId: string }>(a, "match:found");
    await emit(b, "queue:join", { mode: "GAP_FILL" });
    const id = (await found).matchId;
    const stored = await prisma.arenaMatch.findUniqueOrThrow({ where: { id }, select: { questions: true } });
    const answers = (stored.questions as { answer: number }[]).map((question) => question.answer);

    const end = nextEvent<{ players: { id: string; result: string; correct: number; correctMs: number }[] }>(a, "match:end", 40_000);
    for (let index = 0; index < answers.length; index += 1) {
      await nextEvent(a, "match:question");
      // Both right every time; A at once, B a little later.
      await emit(a, "match:answer", { matchId: id, index, choice: answers[index] });
      await new Promise((resolve) => setTimeout(resolve, 120));
      await emit(b, "match:answer", { matchId: id, index, choice: answers[index] });
    }
    const result = new Map((await end).players.map((player) => [player.id, player]));
    expect(result.get(ids.a)).toMatchObject({ correct: 10, result: "WIN" });
    expect(result.get(ids.b)).toMatchObject({ correct: 10, result: "LOSS" });
    expect(result.get(ids.a)!.correctMs).toBeLessThan(result.get(ids.b)!.correctMs);
    const rows = await prisma.arenaParticipant.findMany({ where: { matchId: id }, select: { userId: true, correctMs: true, result: true } });
    expect(rows.find((row) => row.userId === ids.a)!.correctMs).toBeLessThan(rows.find((row) => row.userId === ids.b)!.correctMs);
  }, 60_000);

  it("keeps everyone in one place: a double click queues once, a crowd never shares a player", async () => {
    const c = await connect(cookies.c);
    // Two requests from the same person at the same moment: one place in the queue.
    const double = await Promise.all([emit<{ ok: boolean; code?: string }>(c, "queue:join", { mode: "VOCAB_DUEL" }), emit<{ ok: boolean; code?: string }>(c, "queue:join", { mode: "VOCAB_DUEL" })]);
    expect(double.some((ack) => ack.ok)).toBe(true);
    for (const ack of double) if (!ack.ok) expect(ack.code).toBe("BUSY");
    expect((await request(app.getHttpServer()).get("/api/v1/arena/live").expect(200)).body.waiting.VOCAB_DUEL).toBe(1);
    await emit(c, "queue:leave");

    // Three people at once, each clicking twice: one match, one person left waiting.
    const players = await Promise.all([cookies.b, cookies.c, cookies.d].map((cookie) => connect(cookie)));
    await Promise.all(players.flatMap((socket) => [emit(socket, "queue:join", { mode: "VOCAB_DUEL" }), emit(socket, "queue:join", { mode: "VOCAB_DUEL" })]));
    await new Promise((resolve) => setTimeout(resolve, 300));
    const active = await prisma.arenaParticipant.findMany({ where: { userId: { in: [ids.b, ids.c, ids.d] }, match: { status: "ACTIVE" } }, select: { userId: true, matchId: true } });
    expect(new Set(active.map((row) => row.matchId)).size).toBe(1);
    expect(active).toHaveLength(2);
    expect(new Set(active.map((row) => row.userId)).size).toBe(2);
    expect((await request(app.getHttpServer()).get("/api/v1/arena/live").expect(200)).body).toMatchObject({ waiting: { VOCAB_DUEL: 1 }, playing: 2 });

    for (const socket of players) await emit(socket, "queue:leave");
    const matchSocket = players[[ids.b, ids.c, ids.d].indexOf(active[0].userId)];
    await emit(matchSocket, "match:forfeit", { matchId: active[0].matchId });
  }, 60_000);
});
