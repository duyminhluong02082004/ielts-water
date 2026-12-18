import { describe, expect, it } from "vitest";
import { HttpException } from "@nestjs/common";
import { AiError } from "../src/ai/ai.types";
import { CoachService } from "../src/study-plan/coach.service";
import { COACH_SYSTEM, buildCoachFacts, buildCoachPrompt, fallbackCoachNote, guardCoachReply, inputHashOf, type CoachFacts } from "../src/study-plan/coach.rules";
import type { BandProgressResource, StudyPlanResource } from "../src/study-plan/study-plan.schema";
import { entitlementsFor } from "./support/entitlements";

// PREM-01 — the AI Coach: the facts it may see, the guard on its reply, and the service rules (tier, cap, cache, errors).

const plan = (over: Partial<StudyPlanResource> = {}): StudyPlanResource => ({
  status: "READY",
  timeZone: "UTC",
  weekStart: "2026-12-07",
  weekEnd: "2026-12-13",
  goal: { targetBand: 7, examDate: null, weeklyHours: 6 },
  baseline: { source: "PLACEMENT", overallBand: 6, readingBand: 5.5, listeningBand: 6, takenAt: "2026-11-01T00:00:00.000Z" },
  gapToGoal: 1,
  pace: { phase: "BUILD", weeksLeft: null, suggestedWeeklyHours: null, enoughTime: null },
  milestone: null,
  minutesPlanned: 120,
  items: [
    { key: "k1", kind: "QUESTION_TYPE", skill: "READING", questionType: "TRUE_FALSE_NOT_GIVEN", source: "INSIGHTS", evidence: { correct: 2, answered: 10, accuracy: 0.2 }, target: 3, done: 1, completed: false, minutes: 60, href: "/reading/x/start", lessonTitle: "Kakapo Demo", targetAccuracy: null, targetBand: null, bestAccuracy: null, metTarget: null },
    { key: "k2", kind: "SKILL", skill: "LISTENING", questionType: null, source: "BALANCE", evidence: null, target: 2, done: 2, completed: true, minutes: 40, href: "/listening", lessonTitle: null, targetAccuracy: null, targetBand: null, bestAccuracy: null, metTarget: null },
  ],
  completedItems: 1,
  totalItems: 2,
  ...over,
});

const progress = (over: Partial<BandProgressResource> = {}): BandProgressResource => ({
  status: "ESTIMATE",
  timeZone: "UTC",
  goal: { targetBand: 7, examDate: null, weeklyHours: 6 },
  baseline: { date: "2026-11-01", overallBand: 6, readingBand: 5.5, listeningBand: 6 },
  current: { date: "2026-12-05", overallBand: 6.5, readingBand: 6, listeningBand: 6.5 },
  points: [],
  eta: { gap: 0.5, hoursNeeded: 30, weeksAtCurrentHours: 5, beyondHorizon: false, estimatedReachDate: "2027-01-10", weeksLeft: null, examPassed: false, onTrack: null, suggestedWeeklyHours: null, exceedsMaxHours: null, maxWeeklyHours: 40 },
  trend: { sittings: 3, spanWeeks: 5, direction: "UP", bandsPerMonth: 0.4, weeksToTarget: 5 },
  milestones: [],
  daily: [],
  dailyTarget: { reading: null, listening: null },
  projection: null,
  retake: { availableNow: true, nextAvailableAt: null, cooldownDays: 7 },
  ...over,
});

const facts = (): CoachFacts => buildCoachFacts(plan(), progress())!;

describe("coach facts and prompt", () => {
  it("has no facts without a goal", () => {
    expect(buildCoachFacts(plan({ goal: null, status: "NO_GOAL" }), progress())).toBeNull();
  });

  it("gives the model numbers and titles only: no id, email, name or link", () => {
    const text = `${COACH_SYSTEM}\n${buildCoachPrompt(facts())}`;
    expect(text).toContain("Kakapo Demo");
    expect(text).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/);
    expect(text).not.toMatch(/@[a-z]+\.[a-z]+/i);
    expect(text).not.toContain("/reading/x/start"); // links are not facts
    expect(text).not.toContain('"key"');
    expect(JSON.stringify(facts())).not.toContain("k1");
  });

  it("hashes the same facts the same way, whatever the key order, and different facts differently", () => {
    const a = facts();
    const reordered = JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(a).reverse()))) as CoachFacts;
    expect(inputHashOf(reordered)).toBe(inputHashOf(a));
    expect(inputHashOf({ ...a, currentBand: 7 })).not.toBe(inputHashOf(a));
    expect(inputHashOf(a)).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("coach reply guard", () => {
  const ok = { headline: "Tuần này bạn tiến bộ đều", points: ["Band hiện tại của bạn là 6.5, cách mục tiêu 7 một chút.", "Hãy luyện bài “Kakapo Demo” để cải thiện True/False/Not Given."], focusSkill: "READING" as const };

  it("accepts a reply that only uses the given numbers and titles", () => {
    const verdict = guardCoachReply(ok, facts());
    expect(verdict.ok).toBe(true);
  });

  it("removes Markdown from what it accepts", () => {
    const verdict = guardCoachReply({ ...ok, points: ["**Band 6.5** là mức hiện tại."] }, facts());
    expect(verdict).toMatchObject({ ok: true, note: { points: ["Band 6.5 là mức hiện tại."] } });
  });

  it.each([
    ["a malformed shape", { headline: "x", points: [], focusSkill: "READING" }, "SHAPE"],
    ["too many points", { ...ok, points: ["a", "b", "c", "d", "e"] }, "SHAPE"],
    ["an unknown skill", { ...ok, focusSkill: "MATHS" }, "SHAPE"],
    ["a band that is not in the facts", { ...ok, points: ["Bạn sẽ đạt band 8.5 sớm."] }, "NUMBER"],
    ["an invented decimal band", { ...ok, points: ["Mức 7.5 nằm trong tầm tay."] }, "NUMBER"],
    ["an official claim about a band", { ...ok, points: ["Band 6.5 là điểm chính thức của bạn."] }, "OFFICIAL"],
    ["an English official claim", { ...ok, points: ["Your band is official."] }, "OFFICIAL"],
    ["a link", { ...ok, points: ["Xem thêm tại https://example.com/luyen-thi"] }, "CONTACT"],
    ["a bare domain", { ...ok, points: ["Vào ielts-free.com để luyện."] }, "CONTACT"],
    ["an email", { ...ok, points: ["Gửi bài về thay@example.com nhé."] }, "CONTACT"],
    ["a phone number", { ...ok, points: ["Gọi 0912 345 678 để được tư vấn."] }, "CONTACT"],
    ["a lesson that is not in the plan", { ...ok, points: ["Hãy làm bài “Cambridge 18 Test 4”."] }, "LESSON"],
  ])("refuses %s", (_name, reply, reason) => {
    expect(guardCoachReply(reply, facts())).toEqual({ ok: false, reason });
  });

  it("builds a true fallback from the facts alone", () => {
    const note = fallbackCoachNote(facts());
    expect(note.points.length).toBeGreaterThan(0);
    expect(note.points.length).toBeLessThanOrEqual(4);
    // The fallback is itself something the guard would accept.
    expect(guardCoachReply(note, facts()).ok).toBe(true);
  });
});

describe("CoachService", () => {
  type Stored = { userId: string; weekStart: Date; inputHash: string; result: unknown; createdAt: Date };

  function harness(options: { tier?: "FREE" | "PREMIUM" | "STAFF"; reply?: unknown; error?: Error; goal?: boolean; configured?: boolean } = {}) {
    const stored: Stored[] = [];
    const calls: { prompt: string }[] = [];
    const reads = { findUnique: 0, count: 0 };
    const prisma = {
      $transaction: async (callback: (tx: unknown) => unknown) => callback(prisma),
      $queryRaw: async () => [],
      aiCoachNote: {
        count: async ({ where }: { where: { userId: string; createdAt: { gte: Date } } }) => (reads.count += 1) && stored.filter((row) => row.userId === where.userId && row.createdAt >= where.createdAt.gte).length,
        findUnique: async ({ where }: { where: { userId_weekStart_inputHash: { userId: string; weekStart: Date; inputHash: string } } }) => {
          reads.findUnique += 1;
          const key = where.userId_weekStart_inputHash;
          return stored.find((row) => row.userId === key.userId && row.weekStart.getTime() === key.weekStart.getTime() && row.inputHash === key.inputHash) ?? null;
        },
        findUniqueOrThrow: async () => stored[stored.length - 1],
        findFirst: async () => stored[stored.length - 1] ?? null,
        delete: async ({ where }: { where: { id: string } }) => {
          const index = stored.findIndex((row) => (row as { id?: string }).id === where.id);
          if (index >= 0) stored.splice(index, 1);
        },
        create: async ({ data }: { data: Omit<Stored, "createdAt"> }) => {
          const row = { id: `n${stored.length + 1}`, ...data, createdAt: new Date() };
          stored.push(row);
          return row;
        },
      },
    };
    const goal = options.goal ?? true;
    const ai = {
      isConfigured: options.configured ?? true,
      generate: async (task: { prompt: string }) => {
        calls.push({ prompt: task.prompt });
        if (options.error) throw options.error;
        return { data: options.reply ?? { headline: "Tuần này bạn tiến bộ", points: ["Band hiện tại là 6.5, mục tiêu là 7."], focusSkill: "READING" }, provider: "test", model: "m" };
      },
    };
    const tier = options.tier ?? "PREMIUM";
    const service = new CoachService(
      prisma as never,
      ai as never,
      entitlementsFor(tier, tier === "STAFF" ? "TEACHER" : undefined),
      { getPlan: async () => (goal ? plan() : plan({ goal: null, status: "NO_GOAL" })) } as never,
      { getBandProgress: async () => progress() } as never,
    );
    return { service, stored, calls, reads };
  }
  const query = { tz: "UTC" };

  it("never calls the AI for a Free learner: GET is LOCKED, POST is 403 with the upgrade address", async () => {
    const { service, calls } = harness({ tier: "FREE" });
    expect(await service.get("u1", "LEARNER", query)).toEqual({ status: "LOCKED", note: null, remainingToday: 0, aiAvailable: true });
    const refused = (await service.generate("u1", "LEARNER", query).catch((error: unknown) => error)) as HttpException;
    expect(refused.getStatus()).toBe(403);
    expect(refused.getResponse()).toMatchObject({ code: "PREMIUM_REQUIRED", details: { upgradeUrl: "/premium" } });
    expect(calls).toHaveLength(0);
  });

  it("writes a note for a Premium learner, keeps it, and returns it on GET", async () => {
    const { service, stored, calls } = harness();
    expect(await service.get("u1", "LEARNER", query)).toMatchObject({ status: "NOT_GENERATED", note: null, remainingToday: 3 });
    const made = await service.generate("u1", "LEARNER", query);
    expect(made).toMatchObject({ status: "READY", remainingToday: 2, note: { focusSkill: "READING", generatedAt: expect.any(String) } });
    expect(calls[0].prompt).not.toMatch(/@/);
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ userId: "u1" });
    expect(await service.get("u1", "LEARNER", query)).toMatchObject({ status: "READY", note: { headline: "Tuần này bạn tiến bộ" } });
  });

  it("returns the cached note for the same facts without calling the AI or using a daily call", async () => {
    const { service, calls, stored } = harness();
    await service.generate("u1", "LEARNER", query);
    const again = await service.generate("u1", "LEARNER", query);
    expect(calls).toHaveLength(1);
    expect(stored).toHaveLength(1);
    expect(again.remainingToday).toBe(2);
  });

  it("refuses a 4th new generation in 24 hours with the cap's details", async () => {
    const { service, stored } = harness();
    const now = new Date();
    for (let index = 0; index < 3; index += 1) stored.push({ userId: "u1", weekStart: new Date("2026-11-30T00:00:00Z"), inputHash: `old-${index}`, result: {}, createdAt: now });
    const refused = (await service.generate("u1", "LEARNER", query).catch((error: unknown) => error)) as HttpException;
    expect(refused.getStatus()).toBe(429);
    expect(refused.getResponse()).toMatchObject({ code: "AI_DAILY_LIMIT", details: { feature: "AI_COACH", limit: 3, tier: "PREMIUM", upgradable: false } });
  });

  it("gives staff (TEACHER) the same 3 notes a day without buying anything", async () => {
    const { service } = harness({ tier: "STAFF" });
    expect(await service.get("t1", "TEACHER", query)).toMatchObject({ status: "NOT_GENERATED", remainingToday: 3 });
    expect(await service.generate("t1", "TEACHER", query)).toMatchObject({ status: "READY" });
  });

  it("stores the deterministic fallback, marked guarded, when the guard refuses the model's reply", async () => {
    const { service, stored } = harness({ reply: { headline: "Chúc mừng", points: ["Bạn sẽ đạt band 9 chính thức."], focusSkill: "GENERAL" } });
    const made = await service.generate("u1", "LEARNER", query);
    expect(made.status).toBe("READY");
    expect(JSON.stringify(made.note)).not.toContain("band 9");
    expect(made.note?.headline).toBe("Nhận xét nhanh cho tuần này");
    expect(stored).toHaveLength(1);
  });

  it("says NO_GOAL on GET and 409 on POST when there is no goal", async () => {
    const { service } = harness({ goal: false });
    expect(await service.get("u1", "LEARNER", query)).toMatchObject({ status: "NO_GOAL", note: null });
    const refused = (await service.generate("u1", "LEARNER", query).catch((error: unknown) => error)) as HttpException;
    expect(refused.getStatus()).toBe(409);
  });

  it("maps AI failures to 503 AI_BUSY and 502 AI_FAILED, and AI off to 503 AI_NOT_CONFIGURED", async () => {
    for (const code of ["TIMEOUT", "RATE_LIMITED", "PROVIDER_ERROR"] as const) {
      const error = (await harness({ error: new AiError(code, "busy") }).service.generate("u1", "LEARNER", query).catch((e: unknown) => e)) as HttpException;
      expect(error.getStatus()).toBe(503);
      expect(error.getResponse()).toMatchObject({ code: "AI_BUSY" });
    }
    const failed = (await harness({ error: new AiError("MALFORMED_OUTPUT", "bad") }).service.generate("u1", "LEARNER", query).catch((e: unknown) => e)) as HttpException;
    expect(failed.getStatus()).toBe(502);
    expect(failed.getResponse()).toMatchObject({ code: "AI_FAILED" });
    const off = (await harness({ configured: false }).service.generate("u1", "LEARNER", query).catch((e: unknown) => e)) as HttpException;
    expect(off.getStatus()).toBe(503);
    expect(off.getResponse()).toMatchObject({ code: "AI_NOT_CONFIGURED" });
  });

  it("lets only one paid call per learner run at a time: a parallel POST gets 409 and the model is called once", async () => {
    const { service, calls, stored } = harness();
    const results = await Promise.allSettled([service.generate("u1", "LEARNER", query), service.generate("u1", "LEARNER", query)]);
    const refused = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(refused).toHaveLength(1);
    expect((refused[0].reason as HttpException).getStatus()).toBe(409);
    expect((refused[0].reason as HttpException).getResponse()).toMatchObject({ code: "COACH_IN_PROGRESS" });
    expect(calls).toHaveLength(1);
    expect(stored).toHaveLength(1);
    // The guard is released afterwards (and after a failure too).
    expect(await service.generate("u1", "LEARNER", query)).toMatchObject({ status: "READY" });
  });

  it("takes the guard before the cache read and the cap check: a refused parallel request reads neither the cache nor the count", async () => {
    const { service, calls, reads } = harness();
    // A learner whose paid call is running right now (the guard is held).
    (service as unknown as { inFlight: Set<string> }).inFlight.add("u1");
    const refused = (await service.generate("u1", "LEARNER", query).catch((e: unknown) => e)) as HttpException;
    expect(refused.getStatus()).toBe(409);
    expect(refused.getResponse()).toMatchObject({ code: "COACH_IN_PROGRESS", message: expect.stringMatching(/^[\x00-\x7f]+$/) });
    expect(reads).toEqual({ findUnique: 0, count: 0 });
    expect(calls).toHaveLength(0);
  });

  it("releases the guard after a cached-note return", async () => {
    const { service, calls } = harness();
    await service.generate("u1", "LEARNER", query);
    await service.generate("u1", "LEARNER", query); // cached
    expect(await service.generate("u1", "LEARNER", query)).toMatchObject({ status: "READY" });
    expect(calls).toHaveLength(1);
  });

  it("releases the guard after a NO_GOAL rejection and after an AI_DAILY_LIMIT rejection", async () => {
    const noGoal = harness({ goal: false });
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const refused = (await noGoal.service.generate("u1", "LEARNER", query).catch((e: unknown) => e)) as HttpException;
      expect(refused.getResponse()).toMatchObject({ code: "NO_GOAL" });
    }
    const capped = harness();
    for (let index = 0; index < 3; index += 1) capped.stored.push({ userId: "u1", weekStart: new Date("2026-11-30T00:00:00Z"), inputHash: `old-${index}`, result: {}, createdAt: new Date() });
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const refused = (await capped.service.generate("u1", "LEARNER", query).catch((e: unknown) => e)) as HttpException;
      expect(refused.getResponse()).toMatchObject({ code: "AI_DAILY_LIMIT" });
    }
  });

  it("releases the in-flight guard when the model fails", async () => {
    const { service } = harness({ error: new AiError("TIMEOUT", "slow") });
    await service.generate("u1", "LEARNER", query).catch(() => undefined);
    const again = (await service.generate("u1", "LEARNER", query).catch((e: unknown) => e)) as HttpException;
    expect(again.getStatus()).toBe(503);
  });

  it("does not use up a daily call when the model fails", async () => {
    const { service, stored } = harness({ error: new AiError("TIMEOUT", "slow") });
    await service.generate("u1", "LEARNER", query).catch(() => undefined);
    expect(stored).toHaveLength(0);
  });
});

describe("CoachService parallel requests", () => {
  it("refuses, under the user lock, a note that would go over the 3 a day cap when parallel requests all passed the first check", async () => {
    const stored: { id: string; userId: string; createdAt: Date; weekStart: Date; inputHash: string; result: unknown }[] = [];
    let seq = 0;
    let counts = 0;
    const prisma = {
      $transaction: async (callback: (tx: unknown) => unknown) => callback(prisma),
      $queryRaw: async () => [],
      aiCoachNote: {
        // The first check (before the AI call) sees 2, as every parallel request does; under the lock the real count is 3.
        count: async () => ((counts += 1) === 1 ? 2 : stored.length),
        findUnique: async () => null,
        findFirst: async () => null,
        findUniqueOrThrow: async () => stored[0],
        create: async ({ data }: { data: Record<string, unknown> }) => {
          seq += 1;
          const row = { id: `n${seq}`, createdAt: new Date(), ...(data as object) } as (typeof stored)[number];
          stored.push(row);
          return row;
        },
        delete: async ({ where }: { where: { id: string } }) => {
          stored.splice(stored.findIndex((row) => row.id === where.id), 1);
        },
      },
    };
    const ai = { isConfigured: true, generate: async () => ({ data: { headline: "Ổn", points: ["Band hiện tại là 6.5."], focusSkill: "GENERAL" }, provider: "t", model: "m" }) };
    const service = new CoachService(prisma as never, ai as never, entitlementsFor("PREMIUM"), { getPlan: async () => plan() } as never, { getBandProgress: async () => progress() } as never);
    // Three notes already exist by the time this one is written (the others raced in): this is the 4th.
    stored.push(...[1, 2, 3].map((n) => ({ id: `x${n}`, userId: "u1", createdAt: new Date(), weekStart: new Date(0), inputHash: `h${n}`, result: {} })));
    const refused = (await service.generate("u1", "LEARNER", { tz: "UTC" }).catch((e: unknown) => e)) as HttpException;
    expect(refused.getStatus()).toBe(429);
    expect(stored).toHaveLength(3);
  });
});
