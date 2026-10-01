import { describe, expect, it } from "vitest";
import { AiError } from "../src/ai/ai.types";
import {
  buildWritingAssessmentPrompt,
  overallWritingBand,
  taskBandFromCriteria,
  toHalfBand,
  validateWritingAssessment,
  type WritingAssessmentOutput,
  type WritingTaskContext,
} from "../src/writing/assessment/writing-assessment.rules";

const task2: WritingTaskContext = {
  task: 2,
  category: "OPINION",
  variant: null,
  title: "Technology and dependence",
  promptText: "Some people think people are becoming too dependent on technology. To what extent do you agree?",
  instruction: "Write at least 250 words.",
  minimumWords: 250,
  chart: null,
  requirements: ["Give your opinion"],
  keyFeatures: [],
};

const essay = "People is becoming more dependent on technology. In my opinion this trend have both good and bad sides.";

const criterion = (band: number) => ({
  band,
  strengths: ["Bạn nêu rõ quan điểm ở mở bài."],
  weaknesses: ["Ý thứ hai chưa có ví dụ cụ thể."],
  improvements: ["Thêm một ví dụ cho đoạn thân bài thứ hai."],
});

const output = (over: Partial<WritingAssessmentOutput> = {}): WritingAssessmentOutput => ({
  criteria: { task: criterion(6), coherence: criterion(6.5), lexical: criterion(6), grammar: criterion(5.5) },
  corrections: [
    {
      criterion: "grammar",
      type: "grammar",
      original: "People is becoming",
      correction: "People are becoming",
      issue: "Subject-verb agreement",
      explanation: "'People' là danh từ số nhiều nên động từ phải là 'are'.",
    },
    {
      criterion: "grammar",
      type: "grammar",
      original: "this trend have",
      correction: "this trend has",
      issue: "Subject-verb agreement",
      explanation: "'Trend' là số ít nên dùng 'has'.",
    },
  ],
  priorityImprovements: ["Kiểm tra sự hoà hợp chủ ngữ – động từ."],
  summary: "Bài có quan điểm rõ nhưng còn lỗi ngữ pháp cơ bản.",
  ...over,
});

const codeOf = (fn: () => unknown) => {
  try {
    fn();
    return "OK";
  } catch (error) {
    return error instanceof AiError ? error.code : "OTHER";
  }
};

describe("writing band arithmetic (never the model's)", () => {
  it("snaps criterion bands to half bands within 0-9", () => {
    expect(toHalfBand(6.3)).toBe(6.5);
    expect(toHalfBand(6.2)).toBe(6);
    expect(toHalfBand(9.4)).toBe(9);
    expect(toHalfBand(-1)).toBe(0);
  });

  it("averages the four criteria and rounds the task band down to the half band", () => {
    expect(taskBandFromCriteria([6, 6.5, 6, 5.5])).toBe(6);
    expect(taskBandFromCriteria([7, 7, 6.5, 6.5])).toBe(6.5);
    expect(taskBandFromCriteria([7, 7, 7, 6.5])).toBe(6.5);
    expect(taskBandFromCriteria([7, 7, 7, 7])).toBe(7);
  });

  it("weights Task 2 twice as much as Task 1 for an overall band", () => {
    expect(overallWritingBand(6, 7)).toBe(6.5);
    expect(overallWritingBand(5, 7)).toBe(6.5);
    expect(overallWritingBand(7, 6)).toBe(6.5);
    expect(overallWritingBand(6, 6)).toBe(6);
  });
});

describe("writing assessment checks", () => {
  it("accepts grounded feedback and computes the task band itself", () => {
    const validated = validateWritingAssessment(output(), task2, essay, 18);
    expect(validated.bands).toEqual({ task: 6, coherence: 6.5, lexical: 6, grammar: 5.5, estimated: 6 });
    expect(validated.result.estimatedTaskBand).toBe(6);
    expect(validated.result.criteria.taskResponse?.band).toBe(6);
    expect(validated.result.criteria.taskAchievement).toBeUndefined();
    expect(validated.result.wordCount).toBe(18);
    expect(validated.result.languageCorrections).toHaveLength(2);
  });

  it("names the task criterion Task Achievement for Task 1", () => {
    const validated = validateWritingAssessment(output(), { ...task2, task: 1, category: "BAR_CHART" }, essay, 18);
    expect(validated.result.taskType).toBe("TASK_1");
    expect(validated.result.criteria.taskAchievement?.band).toBe(6);
  });

  it("drops a correction that does not quote the essay", () => {
    const extra = { ...output().corrections[0], original: "Technology are bad", correction: "Technology is bad" };
    const validated = validateWritingAssessment(output({ corrections: [...output().corrections, extra] }), task2, essay, 18);
    expect(validated.result.languageCorrections.map((c) => c.original)).toEqual(["People is becoming", "this trend have"]);
  });

  it("matches quotes regardless of case, spacing and quote style", () => {
    const loose = output({ corrections: [{ ...output().corrections[0], original: "people   IS becoming" }] });
    expect(validateWritingAssessment(loose, task2, essay, 18).result.languageCorrections).toHaveLength(1);
  });

  it("retries when most corrections are invented", () => {
    const invented = output().corrections.map((c) => ({ ...c, original: `${c.original} xyz` }));
    expect(codeOf(() => validateWritingAssessment(output({ corrections: invented }), task2, essay, 18))).toBe("UNGROUNDED_OUTPUT");
  });

  it("drops a 'correction' identical to the original", () => {
    const same = output({ corrections: [{ ...output().corrections[0], correction: "people is becoming" }] });
    expect(validateWritingAssessment(same, task2, essay, 18).result.languageCorrections).toHaveLength(0);
  });

  it("retries feedback written in English", () => {
    const english = output({
      summary: "Clear position but basic grammar errors.",
      priorityImprovements: ["Check subject-verb agreement."],
    });
    expect(codeOf(() => validateWritingAssessment(english, task2, essay, 18))).toBe("MALFORMED_OUTPUT");
  });
});

describe("writing assessment prompt", () => {
  it("states the backend word count and flags an essay under the minimum", () => {
    const prompt = buildWritingAssessmentPrompt(task2, essay, 18);
    expect(prompt).toContain("Word count (counted by the system): 18. Minimum: 250. The essay is UNDER the minimum.");
    expect(prompt).toContain("ESSAY:\nPeople is becoming");
    expect(prompt).toContain("Opinion essay");
  });

  it("gives Task 1 the real data to check figures against", () => {
    const chart = { kind: "BAR_CHART", series: [{ label: "A", values: [68, 54] }] };
    const prompt = buildWritingAssessmentPrompt({ ...task2, task: 1, category: "BAR_CHART", chart, minimumWords: 150 }, essay, 160);
    expect(prompt).toContain('DATA (the exact figures shown to the learner, JSON):\n{"kind":"BAR_CHART"');
    expect(prompt).not.toContain("UNDER the minimum");
  });

  it("asks for a clear answer on an 'outweigh' prompt", () => {
    const prompt = buildWritingAssessmentPrompt({ ...task2, category: "ADVANTAGE_DISADVANTAGE", variant: "OUTWEIGH" }, essay, 260);
    expect(prompt).toContain("outweigh disadvantages: a clear answer is required");
  });
});
