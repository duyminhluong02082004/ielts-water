import { describe, expect, it } from "vitest";
import { ReadingLessonsController } from "../src/reading/lessons/reading-lessons.controller";

describe("Reading lessons for the app (MOB-04)", () => {
  const controller = new ReadingLessonsController();

  it("lists the lessons with what each contains", () => {
    const kakapo = controller.list().find((lesson) => lesson.slug === "kakapo-demo");
    expect(kakapo).toMatchObject({ title: "The Kākāpō", passageCount: 1 });
    expect(kakapo?.questionCount).toBeGreaterThan(10);
    expect(kakapo?.questionTypes).toContain("TRUE_FALSE_NOT_GIVEN");
  });

  it("serves a lesson without its answers, evidence or explanations", () => {
    const lesson = controller.get("kakapo-demo");
    expect(lesson.paragraphs.length).toBeGreaterThan(0);
    const keys = new Set(lesson.questions.flatMap((question) => Object.keys(question)));
    for (const hidden of ["correctAnswer", "evidenceText", "evidenceParagraphId", "explanationVi"]) expect(keys.has(hidden)).toBe(false);
    expect(() => controller.get("no-such-lesson")).toThrowError();
  });

  it("marks answers with the website's rule and returns the keys", () => {
    // Q1 is FALSE; Q7 (sentence completion) is "bulbs"; anything unanswered is wrong.
    const result = controller.check("kakapo-demo", { answers: { "1": "  false ", "7": "Bulbs", "2": "TRUE" } });
    const byId = new Map(result.results.map((entry) => [entry.questionId, entry]));
    expect(byId.get(1)).toMatchObject({ isCorrect: true, correctAnswer: "FALSE" });
    expect(byId.get(7)?.isCorrect).toBe(true);
    expect(byId.get(2)?.isCorrect).toBe(false);
    expect(byId.get(3)).toMatchObject({ userAnswer: "", isCorrect: false });
    expect(result.score).toBe(2);
    expect(result.maxScore).toBe(result.results.length);
    expect(byId.get(1)?.explanationVi.length).toBeGreaterThan(0);
  });
});
