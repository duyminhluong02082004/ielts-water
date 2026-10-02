import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildMistakeProfile, type AssessedEssay, type ObjectiveAnswer, type SpokenSession } from "../src/progress/insights.rules";

const answers = (skill: "READING" | "LISTENING", type: string, correct: number, wrong: number, extra: Partial<ObjectiveAnswer> = {}): ObjectiveAnswer[] => [
  ...Array.from({ length: correct }, () => ({ skill, type, correct: true, ...extra })),
  ...Array.from({ length: wrong }, () => ({ skill, type, correct: false, ...extra })),
];

const essay = (bands: AssessedEssay["bands"], corrections: AssessedEssay["corrections"] = []): AssessedEssay => ({ bands, corrections });
const fix = (issue: string, type = "grammar") => ({ type, issue, original: "he go", correction: "he goes" });

describe("mistake profile (PROG-03)", () => {
  it("never calls a question type weak without enough answers", () => {
    const profile = buildMistakeProfile({ answers: answers("READING", "MATCHING_HEADINGS", 0, 4), essays: [], sessions: [] });
    expect(profile.reading.byType[0]).toMatchObject({ type: "MATCHING_HEADINGS", answered: 4, accuracy: 0, judged: false, weak: false });
    expect(profile.recommendations).toEqual([]);
  });

  it("finds the weakest judged type and recommends it, weakest skill first", () => {
    const profile = buildMistakeProfile({
      answers: [
        ...answers("READING", "TRUE_FALSE_NOT_GIVEN", 8, 2),
        ...answers("READING", "MATCHING_HEADINGS", 2, 4),
        ...answers("LISTENING", "MAP_LABELLING", 1, 5),
        ...answers("LISTENING", "FORM_COMPLETION", 9, 1),
      ],
      essays: [],
      sessions: [],
    });
    expect(profile.reading.byType.map((type) => type.type)).toEqual(["MATCHING_HEADINGS", "TRUE_FALSE_NOT_GIVEN"]);
    expect(profile.reading.accuracy).toBe(0.625);
    expect(profile.recommendations.slice(0, 2)).toEqual([
      { kind: "question-type", skill: "LISTENING", type: "MAP_LABELLING", accuracy: 0.167, answered: 6 },
      { kind: "question-type", skill: "READING", type: "MATCHING_HEADINGS", accuracy: 0.333, answered: 6 },
    ]);
  });

  it("counts True/False/Not Given confusions, normalising the learner's spelling", () => {
    const tfng = (expected: string, chosen: string): ObjectiveAnswer => ({ skill: "READING", type: "TRUE_FALSE_NOT_GIVEN", correct: false, expected, chosen });
    const profile = buildMistakeProfile({
      answers: [tfng("FALSE", "NOT GIVEN"), tfng("FALSE", "ng"), tfng("false", "Not Given"), tfng("TRUE", "FALSE"), { ...tfng("TRUE", "TRUE"), correct: true }],
      essays: [],
      sessions: [],
    });
    expect(profile.reading.confusions).toEqual([
      { expected: "FALSE", chosen: "NOT GIVEN", count: 3 },
      { expected: "TRUE", chosen: "FALSE", count: 1 },
    ]);
    expect(profile.recommendations).toContainEqual({ kind: "confusion", expected: "FALSE", chosen: "NOT GIVEN", count: 3 });
  });

  it("finds writing issues that come back across essays, and the weakest criterion", () => {
    const profile = buildMistakeProfile({
      answers: [],
      essays: [
        essay({ task: 6, coherence: 6.5, lexical: 6, grammar: 5 }, [fix("Subject-verb agreement"), fix("Article use", "vocabulary")]),
        essay({ task: 6.5, coherence: 6, lexical: 6, grammar: 5.5 }, [fix("subject verb agreement."), fix("Comma splice", "punctuation")]),
      ],
      sessions: [],
    });
    expect(profile.writing.averages).toEqual({ task: 6.3, coherence: 6.3, lexical: 6, grammar: 5.3 });
    expect(profile.writing.weakest).toBe("grammar");
    expect(profile.writing.recurringIssues).toEqual([
      { issue: "Subject-verb agreement", type: "grammar", count: 2, essays: 2, example: { original: "he go", correction: "he goes" } },
    ]);
    expect(profile.writing.correctionTypes[0]).toEqual({ type: "grammar", count: 2 });
    expect(profile.recommendations).toEqual([{ kind: "writing-issue", issue: "Subject-verb agreement", count: 2, essays: 2 }]);
  });

  it("does not judge a writing criterion from a single essay", () => {
    const profile = buildMistakeProfile({ answers: [], essays: [essay({ task: 5, coherence: 7, lexical: 7, grammar: 7 })], sessions: [] });
    expect(profile.writing.weakest).toBeNull();
    expect(profile.recommendations).toEqual([]);
  });

  it("lists words mispronounced more than once, ignoring very short ones", () => {
    const words = (list: [string, SpokenSession["words"][number]["status"]][]) => list.map(([word, status]) => ({ word, status }));
    const profile = buildMistakeProfile({
      answers: [],
      essays: [],
      sessions: [
        { bands: null, words: words([["Environment", "INCORRECT"], ["a", "INCORRECT"], ["through", "NEEDS_IMPROVEMENT"], ["comfortable", "INCORRECT"], ["the", "CORRECT"]]) },
        { bands: null, words: words([["environment", "NEEDS_IMPROVEMENT"], ["a", "INCORRECT"], ["through", "INCORRECT"], ["comfortable", "INCORRECT"], ["vegetable", "INCORRECT"]]) },
      ],
    });
    expect(profile.speaking.mispronounced).toEqual([
      { word: "comfortable", count: 2 },
      { word: "environment", count: 2 },
      { word: "through", count: 2 },
    ]);
    expect(profile.speaking.wordsScored).toBe(10);
    expect(profile.recommendations).toEqual([{ kind: "pronunciation", words: ["comfortable", "environment", "through"] }]);
  });

  it("gives at most three recommendations", () => {
    const profile = buildMistakeProfile({
      answers: [
        ...answers("READING", "MATCHING_HEADINGS", 1, 5),
        ...answers("LISTENING", "MAP_LABELLING", 1, 5),
        ...Array.from({ length: 3 }, (): ObjectiveAnswer => ({ skill: "READING", type: "TRUE_FALSE_NOT_GIVEN", correct: false, expected: "FALSE", chosen: "NOT GIVEN" })),
      ],
      essays: [essay({ task: 6, coherence: 6, lexical: 6, grammar: 5 }, [fix("Tense"), fix("Tense"), fix("Tense")])],
      sessions: [],
    });
    expect(profile.recommendations).toHaveLength(3);
  });
});

/** Against the demo database: the profile of whoever has the most answers loads and is coherent. */
const DATABASE_URL = process.env.TEST_DATABASE_URL;

describe.skipIf(!DATABASE_URL)("mistake profile from real data (PROG-03)", () => {
  let service: import("../src/progress/insights.service").InsightsService;
  let prisma: import("../src/prisma/prisma.service").PrismaService;
  const original = process.env.DATABASE_URL;

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    const { PrismaService } = await import("../src/prisma/prisma.service");
    const { InsightsService } = await import("../src/progress/insights.service");
    // Only DATABASE_URL is read from the config.
    prisma = new PrismaService({ get: () => DATABASE_URL } as unknown as ConstructorParameters<typeof PrismaService>[0]);
    await prisma.$connect();
    service = new InsightsService(prisma);
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    process.env.DATABASE_URL = original;
  });

  it("builds a profile whose counts match the stored answers", async () => {
    const busiest = await prisma.attempt.groupBy({ by: ["userId"], where: { status: "SUBMITTED", skill: "LISTENING" }, _count: { _all: true }, orderBy: { _count: { userId: "desc" } }, take: 1 });
    if (!busiest[0]) return;
    const profile = await service.getMistakeProfile(busiest[0].userId);
    const typed = profile.listening.byType.reduce((sum, type) => sum + type.answered, 0);
    expect(typed).toBe(profile.listening.answered);
    for (const type of profile.listening.byType) expect(type.correct).toBeLessThanOrEqual(type.answered);
    expect(profile.recommendations.length).toBeLessThanOrEqual(3);
  });
});
