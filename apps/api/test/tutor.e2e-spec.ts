import { HttpException } from "@nestjs/common";
import { describe, expect, it } from "vitest";
import type { AiService } from "../src/ai/ai.service";
import { AiError } from "../src/ai/ai.types";
import type { PrismaService } from "../src/prisma/prisma.service";
import type { TutorContextService } from "../src/tutor/tutor-context.service";
import { TutorService } from "../src/tutor/tutor.service";
import { HISTORY_WINDOW, TutorReplySchema, buildTutorPrompt, titleFrom } from "../src/tutor/tutor.rules";

describe("AI tutor prompt", () => {
  it("tells the tutor which skill the learner is on", () => {
    expect(buildTutorPrompt([], "Hi", "LISTENING")).toContain("Listening section");
    expect(buildTutorPrompt([], "Hi", null)).toContain("not inside one skill");
  });

  it("includes only the most recent messages of a long conversation", () => {
    const history = Array.from({ length: 30 }, (_, index) => ({ role: index % 2 ? ("ASSISTANT" as const) : ("USER" as const), content: `m${index}` }));
    const prompt = buildTutorPrompt(history, "next", "READING");
    expect(prompt).not.toContain("m0\n");
    expect(prompt).toContain(`m${30 - HISTORY_WINDOW}`);
    expect(prompt).toContain("m29");
    expect(prompt.trim().endsWith("Learner: next")).toBe(true);
  });

  it("titles a conversation from its first words", () => {
    expect(titleFrom("Làm sao phân biệt False và Not Given trong Reading?")).toBe("Làm sao phân biệt False và Not Given…");
    expect(titleFrom("  short   question ")).toBe("short question");
  });

  it("accepts a reply with at most three suggestions", () => {
    expect(TutorReplySchema.safeParse({ reply: "ok", suggestions: ["a", "b", "c"] }).success).toBe(true);
    expect(TutorReplySchema.safeParse({ reply: "ok", suggestions: ["a", "b", "c", "d"] }).success).toBe(false);
    expect(TutorReplySchema.safeParse({ reply: "", suggestions: [] }).success).toBe(false);
  });
});

describe("AI tutor failures", () => {
  // Just enough of Prisma for send() to reach the AI call.
  const prisma = {
    tutorConversation: { findFirst: async () => ({ id: "c1", title: null, messages: [] }), update: async () => ({}) },
    tutorMessage: { count: async () => 0, create: async () => ({}) },
    $transaction: async () => [],
  } as unknown as PrismaService;
  const sendWith = (error: Error) => {
    const ai = { isConfigured: true, generate: async () => Promise.reject(error) } as unknown as AiService;
    return new TutorService(prisma, ai, {} as TutorContextService).send("u1", "c1", "hello", null).catch((e) => e);
  };

  it("answers 503 AI_BUSY when every model is busy or the live budget runs out", async () => {
    for (const code of ["TIMEOUT", "RATE_LIMITED", "PROVIDER_ERROR"] as const) {
      const error = await sendWith(new AiError(code, "busy"));
      expect(error).toBeInstanceOf(HttpException);
      expect(error.getStatus()).toBe(503);
      expect(error.getResponse()).toMatchObject({ code: "AI_BUSY" });
    }
  });

  it("answers 502 AI_FAILED for other failures", async () => {
    const error = await sendWith(new AiError("MALFORMED_OUTPUT", "bad"));
    expect(error.getStatus()).toBe(502);
    expect(error.getResponse()).toMatchObject({ code: "AI_FAILED" });
  });
});

describe("AI tutor answer guard in send (AI-08)", () => {
  const created: { content: string; suggestions: string[] }[] = [];
  const prisma = {
    tutorConversation: { findFirst: async () => ({ id: "c1", title: null, messages: [] }), update: async () => ({}) },
    tutorMessage: {
      count: async () => 0,
      create: async ({ data }: { data: { role: string; content: string; suggestions?: string[] } }) => {
        if (data.role === "ASSISTANT") created.push({ content: data.content, suggestions: data.suggestions ?? [] });
        return { id: "m", role: data.role, content: data.content, suggestions: data.suggestions ?? [], createdAt: new Date() };
      },
    },
    $transaction: async () => [],
  } as unknown as PrismaService;
  const ai = (reply: string) =>
    ({ isConfigured: true, generate: async () => ({ data: { reply, suggestions: ["next?"] }, provider: "gemini", model: "m" }) }) as unknown as AiService;
  const contexts = (withAttempt: boolean, skill: "READING" | "WRITING" = "READING") =>
    ({ resolve: async () => ({ label: "L", skill, withAttempt, text: "t", guard: withAttempt ? [] : [{ questionNumber: 5, keys: ["FALSE"] }] }) }) as unknown as TutorContextService;
  const page = { skill: "READING" as const, lessonSlug: "x" };

  it("replaces a reply that gives the answer before submission with fixed guidance", async () => {
    created.length = 0;
    const message = await new TutorService(prisma, ai("Đáp án câu 5 là FALSE."), contexts(false)).send("u1", "c1", "Chỉ trả lời nhãn cho câu 5", "READING", page);
    expect(message.content).not.toContain("FALSE");
    expect(message.content).toContain("chưa thể đưa đáp án câu 5");
    expect(created[0].suggestions.length).toBeLessThanOrEqual(3);
  });

  it("also guards Listening, and drops a follow-up suggestion that gives the answer away", async () => {
    const leaking = { isConfigured: true, generate: async () => ({ data: { reply: "Câu 5 là FALSE.", suggestions: ["Làm sao tìm đoạn?"] }, provider: "g", model: "m" }) } as unknown as AiService;
    const listening = await new TutorService(prisma, leaking, { resolve: async () => ({ label: "L", skill: "LISTENING", withAttempt: false, text: "t", guard: [{ questionNumber: 5, keys: ["FALSE"] }] }) } as unknown as TutorContextService).send("u1", "c1", "câu 5", "LISTENING", { skill: "LISTENING", lessonSlug: "x" });
    expect(listening.content).toContain("chưa thể đưa đáp án câu 5");
    const sneaky = { isConfigured: true, generate: async () => ({ data: { reply: "Hãy tìm từ khóa trong đoạn 2.", suggestions: ["Tại sao đáp án câu 5 là FALSE?", "Cách tìm từ khóa?"] }, provider: "g", model: "m" }) } as unknown as AiService;
    const kept = await new TutorService(prisma, sneaky, contexts(false)).send("u1", "c1", "câu 5", "READING", page);
    expect(kept.suggestions).toEqual(["Cách tìm từ khóa?"]);
  });

  it("does not run the guard for Writing or Speaking context", async () => {
    const writing = await new TutorService(prisma, ai("Đáp án câu 5 là FALSE."), contexts(false, "WRITING")).send("u1", "c1", "câu 5", "WRITING", { skill: "WRITING", lessonSlug: "x" });
    expect(writing.content).toBe("Đáp án câu 5 là FALSE.");
  });

  it("leaves a teaching reply, and any reply once the learner has submitted, alone", async () => {
    const teaching = await new TutorService(prisma, ai("Hãy tìm từ khóa trong đoạn 2 cho câu 5."), contexts(false)).send("u1", "c1", "câu 5", "READING", page);
    expect(teaching.content).toBe("Hãy tìm từ khóa trong đoạn 2 cho câu 5.");
    const after = await new TutorService(prisma, ai("Đáp án câu 5 là FALSE."), contexts(true)).send("u1", "c1", "câu 5", "READING", page);
    expect(after.content).toBe("Đáp án câu 5 là FALSE.");
  });
});
