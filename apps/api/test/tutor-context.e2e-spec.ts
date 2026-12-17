import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { HttpExceptionFilter } from "../src/common/filters/http-exception.filter";
import { EMAIL_PROVIDER, type EmailProvider } from "../src/messaging/email-provider";
import { AI_PROVIDER, type AiProvider, type AiRequest } from "../src/ai/ai.types";
import { capContext, listeningContext, readingContext, TutorPageContextSchema } from "../src/tutor/tutor-context.rules";
import { buildTutorPrompt } from "../src/tutor/tutor.rules";
import { findReadingLesson, isReadingAnswerCorrect } from "../src/reading/reading-content";
import { TutorContextService } from "../src/tutor/tutor-context.service";
import { ContentVisibilityService } from "../src/content-visibility/content-visibility.service";
import type { PrismaService as Prisma } from "../src/prisma/prisma.service";

// AI-06 — the lesson or attempt the learner has open, given to the tutor.

describe("AI tutor page context (rules)", () => {
  const lesson = findReadingLesson("kakapo-demo")!;
  const first = lesson.questions[0];

  it("gives the passage and questions but never the answers before the learner submits", () => {
    const text = readingContext(lesson, null, isReadingAnswerCorrect);
    expect(text).toContain(lesson.title);
    expect(text).toContain(lesson.paragraphs[0].text.slice(0, 40));
    expect(text).toContain(`Q${first.questionNumber}`);
    expect(text).toContain("NOT submitted");
    expect(text).not.toContain("correct answer:");
    expect(text).not.toContain("teacher note:");
  });

  it("marks the learner’s answers and lists what to review once submitted", () => {
    const wrong = first.correctAnswer === "TRUE" ? "FALSE" : "TRUE";
    const text = readingContext(lesson, new Map([[first.id, wrong]]), isReadingAnswerCorrect);
    expect(text).toContain(`learner answered: ${wrong} → WRONG; correct answer: ${first.correctAnswer}`);
    expect(text).toMatch(/Questions to review \(wrong or unanswered\): 1(,|\.)/);
  });

  it("keeps the Listening transcript and answers out until the test is submitted", () => {
    const test = {
      title: "T",
      sections: [
        {
          sectionNumber: 1,
          title: null,
          questions: [{ questionNumber: 1, questionType: "FORM", questionText: "Name?", correctAnswer: "Smith", acceptedAnswers: [], explanation: "spelled out" }],
          transcript: [{ speaker: "A", text: "My name is Smith" }],
        },
      ],
    };
    expect(listeningContext(test, null)).not.toContain("Smith");
    const reviewed = listeningContext(test, new Map([[1, { answer: "Smyth", isCorrect: false }]]));
    expect(reviewed).toContain("correct answer: Smith");
    expect(reviewed).toContain("A: My name is Smith");
  });

  it("caps a long context and accepts only a lesson or an attempt", () => {
    expect(capContext("x".repeat(30), 10)).toBe(`${"x".repeat(10)}\n[…the rest is cut for length]`);
    expect(TutorPageContextSchema.safeParse({ skill: "READING" }).success).toBe(false);
    expect(TutorPageContextSchema.safeParse({ skill: "READING", lessonSlug: "kakapo-demo" }).success).toBe(true);
    expect(TutorPageContextSchema.safeParse({ skill: "READING", lessonSlug: "x", extra: 1 }).success).toBe(false);
  });

  it("puts the page context in the prompt, before the conversation", () => {
    const prompt = buildTutorPrompt([{ role: "USER", content: "earlier" }], "Why is Q1 wrong?", "READING", { label: "Kakapo", text: "CONTEXT-BODY" });
    expect(prompt.indexOf("CONTEXT-BODY")).toBeLessThan(prompt.indexOf("earlier"));
    expect(prompt).toContain('Page context — "Kakapo"');
  });

  it("restates, after an old conversation, that the learner has now submitted (QA8-011)", () => {
    const history = [
      { role: "USER" as const, content: "Đáp án câu 9 là gì?" },
      { role: "ASSISTANT" as const, content: "Mình không thể cho bạn biết đáp án khi chưa nộp bài." },
    ];
    const submitted = buildTutorPrompt(history, "Đáp án câu 9 là gì và vì sao?", "READING", { label: "Urban", text: "CTX", withAttempt: true, skill: "READING" });
    expect(submitted).toContain("HAS SUBMITTED");
    expect(submitted.indexOf("HAS SUBMITTED")).toBeGreaterThan(submitted.indexOf("Mình không thể"));
    expect(submitted.indexOf("HAS SUBMITTED")).toBeLessThan(submitted.indexOf("Learner: Đáp án câu 9 là gì và vì sao?"));
    expect(buildTutorPrompt(history, "x", "READING", { label: "Urban", text: "CTX", withAttempt: false, skill: "READING" })).not.toContain("HAS SUBMITTED");
    expect(buildTutorPrompt(history, "x", "WRITING", { label: "Essay", text: "CTX", withAttempt: true, skill: "WRITING" })).not.toContain("HAS SUBMITTED");
  });
});

describe("AI tutor answer-guard keys (AI-08, fake database)", () => {
  const listening = {
    title: "T",
    status: "PUBLISHED",
    sections: [
      {
        sectionNumber: 1,
        title: null,
        questions: [{ questionNumber: 1, questionType: "FORM", questionText: "Name?", correctAnswer: "Smith", acceptedAnswers: ["Smyth"], explanation: "spelled out" }],
        transcript: [{ speaker: "A", text: "My name is Smith" }],
      },
    ],
  };
  const submitted = { id: "00000000-0000-4000-8000-000000000001", lessonId: "kakapo-demo", responses: [] };
  const fakePrisma = (attempt: unknown) =>
    ({ attempt: { findFirst: async () => attempt }, listeningTest: { findUnique: async () => listening }, contentVisibility: { findUnique: async () => null } }) as unknown as Prisma;
  const contextService = (attempt: unknown) => {
    const prisma = fakePrisma(attempt);
    return new TutorContextService(prisma, new ContentVisibilityService(prisma));
  };

  it("holds the keys of an unsubmitted Reading lesson for the guard, but not in the prompt text", async () => {
    const resolved = (await contextService(null).resolve("u", { skill: "READING", lessonSlug: "kakapo-demo" }))!;
    const lesson = findReadingLesson("kakapo-demo")!;
    expect(resolved.guard).toHaveLength(lesson.questions.length);
    expect(resolved.guard[0].keys).toEqual([lesson.questions[0].correctAnswer]);
    expect(resolved.text).not.toContain("correct answer:");
  });

  it("holds Listening keys including accepted answers, never in the prompt text", async () => {
    const resolved = (await contextService(null).resolve("u", { skill: "LISTENING", lessonSlug: "t" }))!;
    expect(resolved.guard).toEqual([{ questionNumber: 1, keys: ["Smith", "Smyth"], completion: false, stem: "Name?", source: "My name is Smith", title: "T" }]);
    expect(resolved.text).not.toContain("Smith");
    expect(resolved.text).not.toContain("Smyth");
  });

  it("holds no keys once the learner's own attempt is submitted (explaining is allowed)", async () => {
    const reading = (await contextService(submitted).resolve("u", { skill: "READING", lessonSlug: "kakapo-demo", attemptRef: "ref" }))!;
    expect(reading.withAttempt).toBe(true);
    expect(reading.guard).toEqual([]);
    const heard = (await contextService({ ...submitted, lessonId: "t" }).resolve("u", { skill: "LISTENING", lessonSlug: "t", attemptRef: "00000000-0000-4000-8000-000000000001" }))!;
    expect(heard.guard).toEqual([]);
  });
});

const DATABASE_URL = process.env.TEST_DATABASE_URL;

describe.skipIf(!DATABASE_URL)("AI tutor page context (real database)", () => {
  const prompts: AiRequest[] = [];
  const ai: AiProvider = {
    name: "fake",
    model: "fake-model",
    requestsPerMinute: 10_000,
    generate: async (input) => {
      prompts.push(input);
      return { text: JSON.stringify({ reply: "ok", suggestions: [] }), model: "fake-model", inputTokens: null, outputTokens: null };
    },
  };
  const email: EmailProvider = { send: async () => undefined };
  let app: INestApplication;
  let prisma: import("../src/prisma/prisma.service").PrismaService;
  const original = { DATABASE_URL: process.env.DATABASE_URL, AUTH_EMAIL_VERIFICATION: process.env.AUTH_EMAIL_VERIFICATION };
  const http = () => request(app.getHttpServer());
  const stamp = Date.now();
  const emails = { a: `tctx-a-${stamp}@example.test`, b: `tctx-b-${stamp}@example.test` };
  const cookies = { a: "", b: "" };
  const ids = { a: "", b: "" };
  const lesson = findReadingLesson("kakapo-demo")!;
  const first = lesson.questions[0];
  const wrong = first.correctAnswer === "TRUE" ? "FALSE" : "TRUE";
  const refs = { submitted: `tctx-sub-${stamp}`, draft: `tctx-draft-${stamp}` };

  const as = (who: "a" | "b") => ({
    get: (path: string) => http().get(path).set("Cookie", cookies[who]),
    post: (path: string) => http().post(path).set("Cookie", cookies[who]).set("Origin", "http://localhost:3000"),
  });
  const ask = async (who: "a" | "b", context: unknown) => {
    const conversation = await as(who).post("/api/v1/tutor/conversations").expect(201);
    prompts.length = 0;
    await as(who).post(`/api/v1/tutor/conversations/${conversation.body.id}/messages`).send({ content: "Giải thích câu 1", skill: "READING", context }).expect(201);
    return prompts[0].prompt;
  };

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.AUTH_EMAIL_VERIFICATION = "optional";
    const { AppModule } = await import("../src/app.module");
    const { PrismaService } = await import("../src/prisma/prisma.service");
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EMAIL_PROVIDER).useValue(email).overrideProvider(AI_PROVIDER).useValue(ai).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("/api/v1");
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
    prisma = app.get(PrismaService);
    for (const key of ["a", "b"] as const) {
      const response = await http().post("/api/v1/auth/register").send({ email: emails[key], password: `tutor-context-password-${key}`, acceptTerms: true }).expect(201);
      cookies[key] = String(response.headers["set-cookie"]).split(";")[0];
      ids[key] = response.body.id;
    }
    const base = { skill: "READING" as const, mode: "PRACTICE" as const, lessonId: "kakapo-demo", startedAt: new Date(), userId: ids.a };
    const answer = { responseType: "SELECT" as const, questionId: first.id, questionNumber: first.questionNumber, userAnswer: wrong };
    await prisma.attempt.create({ data: { ...base, clientRef: refs.submitted, status: "SUBMITTED", submittedAt: new Date(), responses: { create: [answer] } } });
    await prisma.attempt.create({ data: { ...base, clientRef: refs.draft, status: "IN_PROGRESS", responses: { create: [answer] } } });
  }, 60_000);

  afterAll(async () => {
    if (prisma) await prisma.user.deleteMany({ where: { email: { in: Object.values(emails) } } });
    await app?.close();
    process.env.DATABASE_URL = original.DATABASE_URL;
    if (original.AUTH_EMAIL_VERIFICATION === undefined) delete process.env.AUTH_EMAIL_VERIFICATION;
    else process.env.AUTH_EMAIL_VERIFICATION = original.AUTH_EMAIL_VERIFICATION;
  });

  it("gives the tutor the learner’s own submitted attempt, answers included", async () => {
    const prompt = await ask("a", { skill: "READING", lessonSlug: "kakapo-demo", attemptRef: refs.submitted });
    expect(prompt).toContain(`Page context — "${lesson.title}"`);
    expect(prompt).toContain(`learner answered: ${wrong} → WRONG; correct answer: ${first.correctAnswer}`);
    const preview = await as("a").get(`/api/v1/tutor/context?skill=READING&lessonSlug=kakapo-demo&attemptRef=${refs.submitted}`).expect(200);
    expect(preview.body).toEqual({ context: { label: lesson.title, skill: "READING", withAttempt: true } });
  });

  it("never shows answers from a draft or from someone else’s attempt: only the lesson itself", async () => {
    for (const [who, ref] of [
      ["a", refs.draft],
      ["b", refs.submitted],
    ] as const) {
      const prompt = await ask(who, { skill: "READING", lessonSlug: "kakapo-demo", attemptRef: ref });
      expect(prompt).toContain("NOT submitted");
      expect(prompt).not.toContain("correct answer:");
    }
    // An attempt for a different lesson than the page names is ignored too.
    expect(await ask("a", { skill: "READING", lessonSlug: "urban-noise-demo", attemptRef: refs.submitted })).not.toContain("correct answer:");
  });

  it("answers as before when the page has no known lesson", async () => {
    expect(await ask("a", { skill: "READING", lessonSlug: "no-such-lesson" })).not.toContain("Page context");
    expect((await as("a").get("/api/v1/tutor/context?skill=READING&lessonSlug=no-such-lesson").expect(200)).body).toEqual({ context: null });
    await as("a").get("/api/v1/tutor/context?skill=READING").expect(400);
    await http().get("/api/v1/tutor/context?skill=READING&lessonSlug=kakapo-demo").expect(401);
  });
});
