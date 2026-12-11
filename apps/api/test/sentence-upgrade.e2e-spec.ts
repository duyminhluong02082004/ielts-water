import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AiError } from "../src/ai/ai.types";
import {
  buildSentenceUpgradePrompt,
  splitEssaySentences,
  targetBandsFor,
  validateSentenceUpgrade,
  type SentenceUpgradeOutput,
} from "../src/writing/upgrade/sentence-upgrade.rules";
import { entitlementsFor } from "./support/entitlements";

const ORIGINAL = "Many people thinks that gap year is very good for students.";

function output(overrides: Partial<SentenceUpgradeOutput["versions"][number]>[] = []): SentenceUpgradeOutput {
  const base: SentenceUpgradeOutput["versions"] = [
    {
      sentence: "Many people think that a gap year is highly beneficial for students.",
      changes: [
        { kind: "correction", from: "thinks", to: "think", why: "Chủ ngữ số nhiều cần động từ không có -s." },
        { kind: "vocabulary", from: "very good", to: "highly beneficial", why: "Cụm từ chính xác và học thuật hơn." },
      ],
    },
    {
      sentence: "It is widely held that taking a gap year can be of considerable benefit to school leavers.",
      changes: [{ kind: "grammar", from: "Many people thinks", to: "It is widely held", why: "Cấu trúc bị động khách quan, đúng văn phong học thuật." }],
    },
  ];
  return { versions: base.map((version, index) => ({ ...version, ...overrides[index] })), tip: "Hãy thay tính từ chung chung bằng cụm từ chính xác hơn." };
}

describe("splitting an essay into sentences (WRT-10)", () => {
  it("splits on sentence ends within paragraphs, and keeps abbreviations together", () => {
    const essay = "Some argue a gap year helps, e.g. Vietnam has many programmes. Others disagree!\n\nIn conclusion, it depends. 2020 was different.";
    expect(splitEssaySentences(essay).map((sentence) => [sentence.paragraph, sentence.text])).toEqual([
      [0, "Some argue a gap year helps, e.g. Vietnam has many programmes."],
      [0, "Others disagree!"],
      [1, "In conclusion, it depends."],
      [1, "2020 was different."],
    ]);
  });

  it("aims above the essay's estimated band, never past 9", () => {
    expect(targetBandsFor(null)).toEqual([7, 8]);
    expect(targetBandsFor(5.5)).toEqual([7, 8]);
    expect(targetBandsFor(7)).toEqual([7.5, 8.5]);
    expect(targetBandsFor(8)).toEqual([8.5, 9]);
  });
});

describe("sentence rewrite checks (WRT-10)", () => {
  it("accepts rewrites whose changes quote the original and the new sentence", () => {
    const result = validateSentenceUpgrade(output(), ORIGINAL, [7, 8]);
    expect(result.versions.map((version) => version.targetBand)).toEqual([7, 8]);
    expect(result.versions[0].changes).toHaveLength(2);
  });

  it("drops a change that does not quote the original", () => {
    const result = validateSentenceUpgrade(
      output([{ changes: [...output().versions[0].changes, { kind: "vocabulary", from: "invented words", to: "highly", why: "Không có trong câu gốc." }] }]),
      ORIGINAL,
      [7, 8],
    );
    expect(result.versions[0].changes.map((change) => change.from)).toEqual(["thinks", "very good"]);
  });

  it("refuses a version with no grounded change, a copy of the original, or a paragraph", () => {
    const ungrounded = output([{ changes: [{ kind: "vocabulary", from: "nothing like it", to: "think", why: "Sai." }] }]);
    expect(() => validateSentenceUpgrade(ungrounded, ORIGINAL, [7, 8])).toThrowError(AiError);
    expect(() => validateSentenceUpgrade(output([{ sentence: ORIGINAL }]), ORIGINAL, [7, 8])).toThrowError(/repeats/);
    const padded = output([{ sentence: `Many people think that a gap year is highly beneficial for students. ${"They also travel widely and learn a great deal. ".repeat(3)}` }]);
    expect(() => validateSentenceUpgrade(padded, ORIGINAL, [7, 8])).toThrowError(/not a rewrite/);
  });

  it("refuses explanations that are not in Vietnamese", () => {
    const english = output().versions.map((version) => ({ ...version, changes: version.changes.map((change) => ({ ...change, why: "More academic." })) }));
    expect(() => validateSentenceUpgrade({ versions: english, tip: "Use precise words." }, ORIGINAL, [7, 8])).toThrowError(/Vietnamese/);
  });

  it("gives the model the paragraph for context and the sentence to rewrite", () => {
    const prompt = buildSentenceUpgradePrompt({ task: 2, promptText: "Discuss gap years.", paragraph: "P", sentence: ORIGINAL, targets: [7, 8] });
    expect(prompt).toContain(ORIGINAL);
    expect(prompt).toContain("version 1 → band 7, version 2 → band 8");
  });
});

const CONCLUSION_OUTPUT: SentenceUpgradeOutput = {
  versions: [
    { sentence: "In conclusion, gap years benefit many young people.", changes: [{ kind: "vocabulary", from: "help", to: "benefit", why: "Động từ chính xác hơn." }] },
    { sentence: "In conclusion, a gap year can be of real value to many young people.", changes: [{ kind: "precision", from: "gap years help", to: "a gap year can be of real value", why: "Diễn đạt có mức độ, học thuật hơn." }] },
  ],
  tip: "Chọn động từ chính xác thay vì động từ chung chung.",
};

async function waitFor(check: () => Promise<boolean>, timeoutMs = 5000): Promise<void> {
  const until = Date.now() + timeoutMs;
  while (!(await check())) {
    if (Date.now() > until) throw new Error("timed out waiting");
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

/** Against a real database, with a stand-in for the AI. Uses its own throwaway rows. */
const DATABASE_URL = process.env.TEST_DATABASE_URL;

describe.skipIf(!DATABASE_URL)("sentence upgrades (WRT-10, real database)", () => {
  let prisma: import("../src/prisma/prisma.service").PrismaService;
  let service: import("../src/writing/upgrade/sentence-upgrade.service").SentenceUpgradeService;
  const original = process.env.DATABASE_URL;
  const stamp = Date.now();
  let userId = "";
  let attemptId = "";
  let calls = 0;
  let failNext = false;

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    const { PrismaService } = await import("../src/prisma/prisma.service");
    const { SentenceUpgradeService } = await import("../src/writing/upgrade/sentence-upgrade.service");
    prisma = new PrismaService({ get: () => DATABASE_URL } as unknown as ConstructorParameters<typeof PrismaService>[0]);
    await prisma.$connect();
    const ai = {
      isConfigured: true,
      generate: async (task: { prompt: string }) => {
        if (failNext) {
          failNext = false;
          throw new AiError("NOT_CONFIGURED", "simulated permanent failure");
        }
        calls += 1;
        const data = task.prompt.endsWith("version 2 → band 8.") && task.prompt.includes("rewrite:\nIn conclusion") ? CONCLUSION_OUTPUT : output();
        return { data, provider: "fake", model: "fake-1", inputTokens: null, outputTokens: null };
      },
    };
    service = new SentenceUpgradeService(prisma, ai as never, entitlementsFor());
    const task = await prisma.writingTask.findFirstOrThrow({ select: { slug: true } });
    userId = (await prisma.user.create({ data: { email: `wrt12-${stamp}@example.com` } })).id;
    attemptId = (
      await prisma.attempt.create({
        data: {
          userId,
          skill: "WRITING",
          mode: "PRACTICE",
          lessonId: task.slug,
          status: "SUBMITTED",
          startedAt: new Date(),
          submittedAt: new Date(),
          responses: { create: [{ responseType: "ESSAY", userAnswer: `${ORIGINAL} Short one.\n\nIn conclusion, gap years help many young people.` }] },
        },
      })
    ).id;
  });

  afterAll(async () => {
    await prisma?.user.deleteMany({ where: { id: userId } });
    await prisma?.$disconnect();
    process.env.DATABASE_URL = original;
  });

  it("lists the essay's sentences, marking the ones too short to upgrade", async () => {
    const listed = await service.list(userId, attemptId);
    expect(listed.targetBands).toEqual([7, 8]);
    expect(listed.sentences.map((sentence) => [sentence.text, sentence.upgradable])).toEqual([
      [ORIGINAL, true],
      ["Short one.", false],
      ["In conclusion, gap years help many young people.", true],
    ]);
  });

  it("makes a sentence's rewrite in the background once, then reads the stored one", async () => {
    expect(await service.upgrade(userId, attemptId, 0)).toEqual({ status: "processing", upgrade: null });
    // Asking again while it is being made does not start a second one.
    expect((await service.upgrade(userId, attemptId, 0)).status).toMatch(/processing|completed/);
    await waitFor(async () => (await service.list(userId, attemptId)).sentences[0].status === "completed");
    const done = await service.upgrade(userId, attemptId, 0);
    expect(done.status).toBe("completed");
    expect(done.upgrade?.versions[1].sentence).toContain("widely held");
    expect(calls).toBe(1);
    expect((await service.list(userId, attemptId)).remainingToday).toBe(29);
  });

  it("records a rewrite the AI could not make as failed, without using up a turn", async () => {
    failNext = true;
    await service.upgrade(userId, attemptId, 2);
    await waitFor(async () => (await service.list(userId, attemptId)).sentences[2].status === "failed");
    expect((await service.list(userId, attemptId)).remainingToday).toBe(29);
    // Asking again starts it again.
    expect((await service.upgrade(userId, attemptId, 2)).status).toBe("processing");
    await waitFor(async () => (await service.list(userId, attemptId)).sentences[2].status === "completed");
  });

  it("refuses a sentence too short, one that does not exist, and someone else's essay", async () => {
    await expect(service.upgrade(userId, attemptId, 1)).rejects.toMatchObject({ response: { code: "SENTENCE_TOO_SHORT" } });
    await expect(service.upgrade(userId, attemptId, 9)).rejects.toMatchObject({ response: { code: "SENTENCE_NOT_FOUND" } });
    const stranger = await prisma.user.create({ data: { email: `wrt12-other-${stamp}@example.com` } });
    await expect(service.list(stranger.id, attemptId)).rejects.toMatchObject({ response: { code: "ATTEMPT_NOT_FOUND" } });
    await prisma.user.delete({ where: { id: stranger.id } });
  });
});
