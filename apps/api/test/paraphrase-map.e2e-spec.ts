import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AiError } from "../src/ai/ai.types";
import { teacherEvidenceParagraph, type ReadingQuestionContext } from "../src/reading/explanations/reading-explanation.rules";
import {
  buildParaphraseMapPrompt,
  findParagraph,
  questionSide,
  validateParaphraseMap,
  type ParaphraseMapOutput,
} from "../src/reading/paraphrase/paraphrase-map.rules";
import { findReadingLesson, passageFor } from "../src/reading/reading-content";
import { entitlementsFor } from "./support/entitlements";

// Real content: kakapo-demo Q1 — "There are other parrots that share the
// kākāpō's inability to fly." (FALSE: "It is the world's only flightless parrot").
const lesson = findReadingLesson("kakapo-demo")!;
const q1 = lesson.questions.find((question) => question.id === 1)!;
const context: ReadingQuestionContext = { lessonTitle: lesson.title, question: q1, passage: passageFor(lesson, q1) };
const evidence = teacherEvidenceParagraph(context)!;

function output(overrides: Partial<ParaphraseMapOutput> = {}): ParaphraseMapOutput {
  return {
    paragraph: evidence.id,
    pairs: [
      { question: "inability to fly", passage: "flightless", relation: "same_meaning", note: "“Không thể bay” chính là “flightless”." },
      { question: "There are other parrots", passage: "the world's only", relation: "opposite", note: "Bài nói là loài vẹt duy nhất, nên không có loài khác." },
    ],
    takeaway: "Câu hỏi nói có loài khác, bài đọc nói là duy nhất → FALSE.",
    ...overrides,
  };
}

describe("paraphrase map rules (RD-23)", () => {
  it("reads the question's own words, adding the option that is the answer", () => {
    expect(questionSide(q1)).toEqual([q1.questionText]);
    const heading = lesson.questions.find((question) => question.questionType === "MATCHING_HEADINGS")!;
    expect(questionSide(heading)).toHaveLength(2);
    expect(questionSide(heading)[1]).toBe(heading.groupOptions.find((option) => option.value === heading.correctAnswer)!.label);
  });

  it("accepts pairs that quote the question and the paragraph", () => {
    const map = validateParaphraseMap(output(), context);
    expect(map.paragraphId).toBe(evidence.id);
    expect(map.pairs.map((pair) => pair.relation)).toEqual(["same_meaning", "opposite"]);
    expect(map.pairs[0].passage).toBe("flightless");
  });

  it("drops a pair whose words are not in the question or the paragraph", () => {
    const map = validateParaphraseMap(
      output({ pairs: [...output().pairs, { question: "penguins", passage: "flightless", relation: "synonym", note: "Không có trong câu hỏi." }, { question: "parrots", passage: "eagles", relation: "synonym", note: "Không có trong bài." }] }),
      context,
    );
    expect(map.pairs).toHaveLength(2);
  });

  it("refuses a map in another paragraph than the teacher's, or with nothing grounded", () => {
    const other = context.passage.find((paragraph) => paragraph.id !== evidence.id)!;
    expect(() => validateParaphraseMap(output({ paragraph: other.id }), context)).toThrowError(/teacher marked/);
    expect(() => validateParaphraseMap(output({ pairs: [{ question: "penguins", passage: "x", relation: "synonym", note: "Sai." }] }), context)).toThrowError(AiError);
  });

  it("finds a paragraph named by the short form of a prefixed id, only when unambiguous (RD-24)", () => {
    const passage = [
      { id: "expertise-p2", label: "2", passageNumber: 1, text: "" },
      { id: "expertise-p3", label: "3", passageNumber: 1, text: "" },
    ];
    expect(findParagraph("p3", passage)?.id).toBe("expertise-p3");
    expect(findParagraph("Paragraph 2", passage)?.id).toBe("expertise-p2");
    expect(findParagraph("p3", [...passage, { id: "other-p3", label: "9", passageNumber: 2, text: "" }])).toBeNull();
  });

  it("does not let 'opposite' explain an answer that is not FALSE/NO", () => {
    const trueQuestion = lesson.questions.find((question) => question.questionType === "TRUE_FALSE_NOT_GIVEN" && question.correctAnswer === "TRUE");
    if (!trueQuestion) return;
    const trueContext = { ...context, question: trueQuestion, passage: passageFor(lesson, trueQuestion) };
    const paragraph = teacherEvidenceParagraph(trueContext) ?? trueContext.passage[0];
    const word = trueQuestion.questionText.split(" ")[0];
    const passageWord = paragraph.text.split(" ")[0];
    expect(() =>
      validateParaphraseMap({ paragraph: paragraph.id, pairs: [{ question: word, passage: passageWord, relation: "opposite", note: "Ngược nghĩa." }], takeaway: "Kết luận." }, trueContext),
    ).toThrowError(AiError);
  });

  it("gives the model the question words, the key and the passage", () => {
    const prompt = buildParaphraseMapPrompt(context);
    expect(prompt).toContain(q1.questionText);
    expect(prompt).toContain("ANSWER KEY: FALSE");
    expect(prompt).toContain(`[${evidence.id}]`);
  });
});

/** Against a real database, with a stand-in for the AI. */
const DATABASE_URL = process.env.TEST_DATABASE_URL;

async function waitFor(check: () => Promise<boolean>, timeoutMs = 5000): Promise<void> {
  const until = Date.now() + timeoutMs;
  while (!(await check())) {
    if (Date.now() > until) throw new Error("timed out waiting");
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

describe.skipIf(!DATABASE_URL)("paraphrase maps (RD-23, real database)", () => {
  let prisma: import("../src/prisma/prisma.service").PrismaService;
  let service: import("../src/reading/paraphrase/paraphrase-maps.service").ParaphraseMapsService;
  const original = process.env.DATABASE_URL;
  let userId = "";
  let calls = 0;

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    const { PrismaService } = await import("../src/prisma/prisma.service");
    const { ParaphraseMapsService } = await import("../src/reading/paraphrase/paraphrase-maps.service");
    prisma = new PrismaService({ get: () => DATABASE_URL } as unknown as ConstructorParameters<typeof PrismaService>[0]);
    await prisma.$connect();
    const ai = {
      isConfigured: true,
      generate: async () => {
        calls += 1;
        return { data: output(), provider: "fake", model: "fake-1", inputTokens: null, outputTokens: null };
      },
    };
    service = new ParaphraseMapsService(prisma, ai as never, entitlementsFor());
    // A clean slate for this question, so the test does not read a map made earlier.
    await prisma.readingParaphraseMap.deleteMany({ where: { contentSlug: "kakapo-demo", questionId: 1, provider: "fake" } });
    userId = (await prisma.user.create({ data: { email: `rd23-${Date.now()}@example.com` } })).id;
  });

  afterAll(async () => {
    await prisma?.readingParaphraseMap.deleteMany({ where: { contentSlug: "kakapo-demo", questionId: 1, provider: "fake" } });
    await prisma?.user.deleteMany({ where: { id: userId } });
    await prisma?.$disconnect();
    process.env.DATABASE_URL = original;
  });

  it("makes a question's map once in the background, then everyone reads it", async () => {
    const existing = await prisma.readingParaphraseMap.count({ where: { contentSlug: "kakapo-demo", questionId: 1 } });
    if (existing) return; // a real map already exists on this database: nothing to make
    expect(await service.request(userId, "kakapo-demo", 1)).toEqual({ questionId: 1, status: "processing", map: null });
    await waitFor(async () => (await service.list("kakapo-demo")).items.some((item) => item.questionId === 1 && item.status === "completed"));
    const again = await service.request(userId, "kakapo-demo", 1);
    expect(again.status).toBe("completed");
    expect(again.map?.pairs[0].passage).toBe("flightless");
    expect(calls).toBe(1);
  });

  it("pre-makes a map without a learner, and skips one that exists (RD-24)", async () => {
    // A question of a throwaway content version would need fake content; use Q1 again,
    // cleaning the fake row first so this test makes it itself.
    await prisma.readingParaphraseMap.deleteMany({ where: { contentSlug: "kakapo-demo", questionId: 1, provider: "fake" } });
    if (await prisma.readingParaphraseMap.count({ where: { contentSlug: "kakapo-demo", questionId: 1 } })) {
      expect(await service.pregenerate("kakapo-demo", 1)).toBe("existing");
      return;
    }
    expect(await service.pregenerate("kakapo-demo", 1)).toBe("made");
    const row = await prisma.readingParaphraseMap.findFirstOrThrow({ where: { contentSlug: "kakapo-demo", questionId: 1 }, select: { requestedById: true, status: true } });
    expect(row).toEqual({ requestedById: null, status: "COMPLETED" });
    expect(await service.pregenerate("kakapo-demo", 1)).toBe("existing");
  });

  it("refuses a lesson or question that does not exist", async () => {
    await expect(service.list("no-such-lesson")).rejects.toMatchObject({ response: { code: "LESSON_NOT_FOUND" } });
    await expect(service.request(userId, "kakapo-demo", 999)).rejects.toMatchObject({ response: { code: "QUESTION_NOT_FOUND" } });
  });
});
