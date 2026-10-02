import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { findUsedTerms, inflections } from "../src/vocabulary/vocabulary-use.rules";

describe("finding learned words in the learner's own text (VOC-11)", () => {
  it("knows the regular forms of a word", () => {
    expect(inflections("decline")).toEqual(expect.arrayContaining(["declines", "declined", "declining"]));
    expect(inflections("study")).toEqual(expect.arrayContaining(["studies", "studied"]));
    expect(inflections("stop")).toEqual(expect.arrayContaining(["stopped", "stopping"]));
    expect(inflections("simple")).toEqual(expect.arrayContaining(["simply"]));
  });

  it("finds a used word in any of its forms, with an excerpt around it", () => {
    const essay = "In many cities the population has declined steadily, and governments studied why. Rapidity is not the point.";
    const used = findUsedTerms(essay, ["decline", "study", "rapid", "Population", "decline"]);
    expect(used.map((entry) => entry.term)).toEqual(["decline", "study", "Population"]);
    expect(used[0].excerpt).toContain("declined steadily");
  });

  it("matches whole words only, and multi-word terms on their last word", () => {
    expect(findUsedTerms("The rapidity of change", ["rapid"])).toEqual([]);
    expect(findUsedTerms("Families with high incomes travel more.", ["high income"]).map((entry) => entry.term)).toEqual(["high income"]);
    expect(findUsedTerms("They are carrying out research.", ["carry out"])).toEqual([]);
    expect(findUsedTerms("Ceci est déjà vu — DÉJÀ VU again", ["déjà vu"]).map((entry) => entry.term)).toEqual(["déjà vu"]);
  });
});

/**
 * Against a real database: words from a wrong answer's explanation, and a
 * word used in an essay credited once. Uses its own throwaway rows.
 */
const DATABASE_URL = process.env.TEST_DATABASE_URL;

describe.skipIf(!DATABASE_URL)("vocabulary in use (VOC-11, real database)", () => {
  let prisma: import("../src/prisma/prisma.service").PrismaService;
  let use: import("../src/vocabulary/vocabulary-use.service").VocabularyUseService;
  let vocabulary: import("../src/vocabulary/vocabulary.service").VocabularyService;
  const original = process.env.DATABASE_URL;
  const stamp = Date.now();
  const lessonSlug = `voc11-test-${stamp}`;
  let userId = "";

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    const { PrismaService } = await import("../src/prisma/prisma.service");
    const { VocabularyUseService } = await import("../src/vocabulary/vocabulary-use.service");
    const { VocabularyService } = await import("../src/vocabulary/vocabulary.service");
    prisma = new PrismaService({ get: () => DATABASE_URL } as unknown as ConstructorParameters<typeof PrismaService>[0]);
    await prisma.$connect();
    use = new VocabularyUseService(prisma);
    vocabulary = new VocabularyService(prisma);
    userId = (await prisma.user.create({ data: { email: `voc11-${stamp}@example.com` } })).id;
  });

  afterAll(async () => {
    await prisma?.user.deleteMany({ where: { id: userId } });
    await prisma?.answerExplanation.deleteMany({ where: { contentSlug: lessonSlug } });
    await prisma?.vocabularyItem.deleteMany({ where: { normalizedTerm: { in: ["dwindle", "notable"] }, savedBy: { none: {} } } });
    await prisma?.$disconnect();
    process.env.DATABASE_URL = original;
  });

  it("lists the words behind a wrong answer, marking the ones already saved", async () => {
    await prisma.attempt.create({
      data: {
        userId,
        skill: "READING",
        mode: "PRACTICE",
        lessonId: lessonSlug,
        status: "SUBMITTED",
        startedAt: new Date(), submittedAt: new Date(),
        responses: { create: [{ responseType: "TEXT", questionId: 3, userAnswer: "Not Given", correctAnswerSnapshot: "FALSE", isCorrect: false }] },
      },
    });
    await prisma.answerExplanation.create({
      data: {
        skill: "READING",
        contentSlug: lessonSlug,
        questionNumber: 3,
        answerKey: "not given",
        contentVersion: "sha256:test",
        promptVersion: "test",
        status: "COMPLETED",
        result: { vocabulary: [{ term: "dwindle", meaningInContext: "giảm dần", paraphraseOf: "fell steadily", whyItMatters: "" }] },
      },
    });

    const before = await use.fromMistakes(userId);
    expect(before).toEqual([expect.objectContaining({ term: "dwindle", meaning: "giảm dần", context: "fell steadily", skill: "READING", questionNumber: 3, savedItemId: null })]);

    const saved = await vocabulary.save(userId, { term: "dwindle", provenance: { skill: "READING", sourceKind: "MISTAKE_EXPLANATION", contentRef: { lessonId: lessonSlug, entryId: "q3" } } });
    const after = await use.fromMistakes(userId);
    expect(after[0].savedItemId).toBe(saved.id);
    expect((await use.targets(userId))[0]).toMatchObject({ term: "dwindle", fromMistake: true });
  });

  it("finds a saved word used in an essay, and credits that use only once", async () => {
    const essay = await prisma.attempt.create({
      data: {
        userId,
        skill: "WRITING",
        mode: "PRACTICE",
        lessonId: "voc11-task",
        status: "SUBMITTED",
        startedAt: new Date(), submittedAt: new Date(),
        responses: { create: [{ responseType: "ESSAY", userAnswer: "Bird numbers have dwindled over the last decade, which is notable." }] },
      },
    });
    await vocabulary.save(userId, { term: "notable", provenance: { skill: "WRITING", sourceKind: "MANUAL_SELECTION", contentRef: { lessonId: "voc11-task" } } });

    const usage = await use.usage(userId, essay.id);
    expect(usage.state).toBe("ready");
    expect(usage.used.map((entry) => [entry.term, entry.counted])).toEqual([
      ["dwindle", false],
      ["notable", false],
    ]);

    const word = usage.used[0];
    const review = {
      mode: "PRODUCTION" as const,
      result: "CORRECT" as const,
      reviewedAt: new Date().toISOString(),
      contextRef: essay.id,
      schedule: { status: "LEARNING" as const, difficulty: 3, nextReviewAt: new Date(Date.now() + 86_400_000).toISOString(), reviewIntervalDays: 1 },
    };
    await vocabulary.recordReview(userId, word.id, review);
    await expect(vocabulary.recordReview(userId, word.id, review)).rejects.toMatchObject({ response: { code: "ALREADY_COUNTED" } });
    expect((await use.usage(userId, essay.id)).used.find((entry) => entry.id === word.id)?.counted).toBe(true);
  });

  it("does not read someone else's attempt", async () => {
    const stranger = await prisma.user.create({ data: { email: `voc11-other-${stamp}@example.com` } });
    const theirs = await prisma.attempt.create({ data: { userId: stranger.id, skill: "WRITING", mode: "PRACTICE", lessonId: "x", status: "SUBMITTED", startedAt: new Date(), submittedAt: new Date() } });
    await expect(use.usage(userId, theirs.id)).rejects.toMatchObject({ response: { code: "ATTEMPT_NOT_FOUND" } });
    await prisma.user.delete({ where: { id: stranger.id } });
  });
});
