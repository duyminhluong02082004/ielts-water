import { describe, expect, it } from "vitest";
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
