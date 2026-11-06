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
