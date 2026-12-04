import { describe, expect, it } from "vitest";
import { canonicalizeMultiSelectAnswers, findReadingLesson, isReadingAnswerCorrect, readingLessons } from "../src/reading/reading-content";
import { ReadingLessonsController } from "../src/reading/lessons/reading-lessons.controller";
import type { ContentVisibilityService } from "../src/content-visibility/content-visibility.service";

describe("Reading lessons for the app (MOB-04)", () => {
  const controller = new ReadingLessonsController({ hiddenReadingSlugs: async () => [], assertReadable: async () => undefined } as unknown as ContentVisibilityService);

  it("lists the lessons with what each contains", async () => {
    const kakapo = (await controller.list()).find((lesson) => lesson.slug === "kakapo-demo");
    expect(kakapo).toMatchObject({ title: "The Kākāpō", passageCount: 1 });
    expect(kakapo?.questionCount).toBeGreaterThan(10);
    expect(kakapo?.questionTypes).toContain("TRUE_FALSE_NOT_GIVEN");
  });

  it("serves a lesson without its answers, evidence or explanations", async () => {
    const lesson = await controller.get("kakapo-demo", null);
    expect(lesson.paragraphs.length).toBeGreaterThan(0);
    const keys = new Set(lesson.questions.flatMap((question) => Object.keys(question)));
    for (const hidden of ["correctAnswer", "evidenceText", "evidenceParagraphId", "explanationVi"]) expect(keys.has(hidden)).toBe(false);
    await expect(controller.get("no-such-lesson", null)).rejects.toThrowError();
  });

  it("marks answers with the website's rule and returns the keys", async () => {
    // Q1 is FALSE; Q7 (sentence completion) is "bulbs"; anything unanswered is wrong.
    const result = await controller.check("kakapo-demo", { answers: { "1": "  false ", "7": "Bulbs", "2": "TRUE" } }, null);
    const byId = new Map(result.results.map((entry) => [entry.questionId, entry]));
    expect(byId.get(1)).toMatchObject({ isCorrect: true, correctAnswer: "FALSE" });
    expect(byId.get(7)?.isCorrect).toBe(true);
    expect(byId.get(2)?.isCorrect).toBe(false);
    expect(byId.get(3)).toMatchObject({ userAnswer: "", isCorrect: false });
    expect(result.score).toBe(2);
    expect(result.maxScore).toBe(result.results.length);
    expect(byId.get(1)?.explanationVi.length).toBeGreaterThan(0);
  });

  describe("choose-N-letters questions (Q17-19 keys A, C, F) score in any order", () => {
    const pick = (a: string, b: string, c: string) => controller.check("kakapo-demo", { answers: { "17": a, "18": b, "19": c } }, null);
    const slice = (result: Awaited<ReturnType<typeof pick>>) => result.results.filter((entry) => [17, 18, 19].includes(entry.questionId));

    it("gives 3/3 for every order of A, C, F and keeps each letter on its own question", async () => {
      for (const [a, b, c] of [["A", "C", "F"], ["A", "F", "C"], ["C", "A", "F"], ["C", "F", "A"], ["F", "A", "C"], ["F", "C", "A"]]) {
        const marked = slice(await pick(a, b, c));
        expect(marked.map((entry) => entry.isCorrect)).toEqual([true, true, true]);
        expect(marked.map((entry) => entry.userAnswer)).toEqual(["A", "C", "F"]);
      }
    });

    it("marks two right and one wrong letter on the right questions", async () => {
      const marked = slice(await pick("F", "B", "A"));
      expect(marked.map((entry) => entry.isCorrect)).toEqual([true, false, true]);
      expect(marked[1].userAnswer).toBe("B");
    });

    it("counts duplicates once and leaves blanks blank and wrong", async () => {
      expect(slice(await pick("A", "A", "A")).filter((entry) => entry.isCorrect)).toHaveLength(1);
      const marked = slice(await pick("", "C", ""));
      expect(marked.map((entry) => [entry.userAnswer, entry.isCorrect])).toEqual([["", false], ["C", true], ["", false]]);
    });

    it("only uses the questions the attempt has (partial group: Q18 and Q19 only)", () => {
      const lesson = findReadingLesson("kakapo-demo")!;
      const judged = canonicalizeMultiSelectAnswers(lesson, new Map([[18, "C"], [19, "A"]]));
      expect(judged.has(17)).toBe(false);
      expect([...judged.entries()].sort()).toEqual([[18, "C"], [19, "A"]]);
      const both = canonicalizeMultiSelectAnswers(lesson, new Map([[18, "F"], [19, "C"]]));
      expect(both.get(18)).toBe("C");
      expect(both.get(19)).toBe("F");
    });

    it("adds nothing for an attempt without the group", () => {
      const lesson = findReadingLesson("kakapo-demo")!;
      const judged = canonicalizeMultiSelectAnswers(lesson, new Map([[1, "FALSE"]]));
      expect([...judged.entries()]).toEqual([[1, "FALSE"]]);
    });

    it("keeps two multi-select groups of a lesson distinguishable by passage and instruction", () => {
      for (const lesson of readingLessons()) {
        const groups = new Map<string, number[]>();
        for (const question of lesson.questions.filter((candidate) => candidate.questionType === "MULTIPLE_SELECTION")) {
          const key = `${question.passageNumber}|${question.groupInstruction}`;
          groups.set(key, [...(groups.get(key) ?? []), question.id]);
        }
        // Questions of one group are consecutive; a gap means two groups share the key.
        for (const ids of groups.values()) {
          const sorted = [...ids].sort((a, b) => a - b);
          const numbers = sorted.map((id) => lesson.questions.find((question) => question.id === id)!.questionNumber);
          expect(numbers[numbers.length - 1] - numbers[0]).toBe(numbers.length - 1);
        }
      }
    });

    it("canonicalises a synced click-order attempt for the AI explanation re-check", () => {
      const lesson = findReadingLesson("kakapo-demo")!;
      const judged = canonicalizeMultiSelectAnswers(lesson, new Map([[17, "F"], [18, "A"], [19, "C"], [1, "FALSE"]]));
      for (const id of [17, 18, 19]) expect(isReadingAnswerCorrect(judged.get(id) ?? "", lesson.questions.find((question) => question.id === id)!.correctAnswer)).toBe(true);
      expect(judged.get(1)).toBe("FALSE");
    });
  });
});
