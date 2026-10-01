import { describe, expect, it } from "vitest";
import { AiError } from "../src/ai/ai.types";
import { resolveLesson, type Catalog } from "../src/progress/progress-rules";
import { findReadingLesson, isReadingAnswerCorrect, passageFor, readingLessons } from "../src/reading/reading-content";
import {
  buildReadingExplanationPrompt,
  teacherEvidenceParagraph,
  validateReadingExplanation,
  withParagraphLabels,
  type ReadingExplanationOutput,
  type ReadingQuestionContext,
} from "../src/reading/explanations/reading-explanation.rules";

const context: ReadingQuestionContext = {
  lessonTitle: "Urban Farming",
  question: {
    id: 3,
    questionNumber: 3,
    passageNumber: 1,
    questionType: "TRUE_FALSE_NOT_GIVEN",
    questionText: "Urban farms only supply supermarkets.",
    options: [],
    groupInstruction: "Do the statements agree with the information?",
    groupOptions: [],
    correctAnswer: "FALSE",
    evidenceParagraphId: "p2",
    evidenceText: "supply local shops and restaurants",
    explanationVi: "Bài nói cửa hàng địa phương và nhà hàng.",
  },
  passage: [
    { id: "p1", label: "A", passageNumber: 1, text: "Cities are growing fast." },
    { id: "p2", label: "B", passageNumber: 1, text: "Some are large commercial operations that supply local shops and restaurants." },
  ],
};

const output = (over: Partial<ReadingExplanationOutput> = {}): ReadingExplanationOutput => ({
  evidenceFound: true,
  confirmsAnswerKey: true,
  evidence: [{ paragraph: "p2", quote: "large commercial operations that supply local shops and restaurants" }],
  whyCorrect: "Bài đọc nói nông trại cung cấp cho cửa hàng địa phương và nhà hàng, không chỉ siêu thị.",
  whyLearnerWrong: "Bạn chọn NOT GIVEN nhưng bài có thông tin trái ngược.",
  errorType: "NOT_GIVEN_CONFUSION",
  errorReason: "Nhầm giữa FALSE và NOT GIVEN.",
  optionAnalysis: [],
  howToAvoid: "Tìm thông tin mâu thuẫn trước khi chọn NOT GIVEN.",
  vocabulary: [],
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

describe("Reading content export (RD-01)", () => {
  it("has the published lessons with answer keys and locatable evidence", () => {
    const lessons = readingLessons();
    expect(lessons.length).toBeGreaterThanOrEqual(6);
    for (const lesson of lessons) {
      expect(lesson.questions.length).toBeGreaterThan(0);
      for (const question of lesson.questions) {
        expect(question.correctAnswer.trim()).not.toBe("");
        expect(question.evidenceParagraphId !== null || Boolean(question.evidenceText)).toBe(true);
        if (question.evidenceParagraphId) expect(lesson.paragraphs.some((paragraph) => paragraph.id === question.evidenceParagraphId)).toBe(true);
      }
    }
  });

  it("finds the teacher's evidence paragraph for most questions", () => {
    let located = 0;
    let total = 0;
    for (const lesson of readingLessons()) {
      for (const question of lesson.questions) {
        total += 1;
        if (teacherEvidenceParagraph({ lessonTitle: lesson.title, question, passage: passageFor(lesson, question) })) located += 1;
      }
    }
    expect(located / total).toBeGreaterThan(0.8);
  });

  it("checks answers like the web scorer", () => {
    expect(isReadingAnswerCorrect("  false ", "FALSE")).toBe(true);
    expect(isReadingAnswerCorrect("", "FALSE")).toBe(false);
    expect(isReadingAnswerCorrect("not given", "FALSE")).toBe(false);
  });

  it("lets Progress resolve Reading lessons by title, and drops unknown ones", () => {
    const lesson = findReadingLesson("kakapo-demo");
    const catalog = { listening: new Map(), writing: new Map(), speakingTopics: new Map(), speakingMockTests: new Map(), reading: new Map([["kakapo-demo", { title: lesson?.title ?? "", questions: 39 }]]) } as Catalog;
    expect(resolveLesson("READING", "kakapo-demo", catalog)).toEqual({ skill: "READING", kind: "LESSON", title: lesson?.title });
    expect(resolveLesson("READING", "no-such-lesson", catalog)).toBeNull();
  });
});

describe("Reading explanation grounding", () => {
  it("shows learners paragraph labels, never internal ids", () => {
    const passage = [
      { id: "urban-p1", label: "1", passageNumber: 1, text: "x" },
      { id: "urban-p12", label: "12", passageNumber: 1, text: "y" },
    ];
    expect(withParagraphLabels("Đoạn urban-p1 xác nhận, còn urban-p12 thì không; paragraph urban-p1.", passage)).toBe(
      "đoạn 1 xác nhận, còn đoạn 12 thì không; đoạn 1.",
    );
    const validated = validateReadingExplanation(output({ whyCorrect: "Đoạn p2 nói rõ điều này." }), context);
    expect(validated.kind === "COMPLETED" && validated.result.whyCorrect).toBe("đoạn B nói rõ điều này.");
  });

  it("accepts a quote from the teacher's paragraph, by id or by label", () => {
    expect(validateReadingExplanation(output(), context).kind).toBe("COMPLETED");
    expect(validateReadingExplanation(output({ evidence: [{ paragraph: "B", quote: "supply local shops and restaurants" }] }), context).kind).toBe("COMPLETED");
  });

  it("stores the quote exactly as written in the passage, for highlighting", () => {
    const validated = validateReadingExplanation(output({ evidence: [{ paragraph: "p2", quote: "LARGE commercial operations" }] }), context);
    expect(validated.kind === "COMPLETED" && validated.result.evidence[0].quote).toBe("large commercial operations");
  });

  it("rejects a quote not in the cited paragraph, or outside the teacher's paragraph", () => {
    expect(codeOf(() => validateReadingExplanation(output({ evidence: [{ paragraph: "p1", quote: "supply local shops" }] }), context))).toBe("UNGROUNDED_OUTPUT");
    expect(codeOf(() => validateReadingExplanation(output({ evidence: [{ paragraph: "p1", quote: "Cities are growing fast" }] }), context))).toBe("UNGROUNDED_OUTPUT");
    expect(codeOf(() => validateReadingExplanation(output({ evidence: [{ paragraph: "p9", quote: "anything" }] }), context))).toBe("UNGROUNDED_OUTPUT");
  });

  it("requires the answer in the evidence for completion questions", () => {
    const completion: ReadingQuestionContext = {
      ...context,
      question: { ...context.question, questionType: "SENTENCE_COMPLETION", correctAnswer: "restaurants", evidenceParagraphId: null, evidenceText: null },
    };
    expect(codeOf(() => validateReadingExplanation(output({ evidence: [{ paragraph: "p1", quote: "Cities are growing fast" }] }), completion))).toBe("UNGROUNDED_OUTPUT");
    expect(validateReadingExplanation(output(), completion).kind).toBe("COMPLETED");
  });

  it("never stores an explanation that disputes the key, and reports insufficient evidence", () => {
    expect(codeOf(() => validateReadingExplanation(output({ confirmsAnswerKey: false }), context))).toBe("CONTRADICTS_ANSWER_KEY");
    expect(validateReadingExplanation(output({ evidenceFound: false, evidence: [] }), context)).toEqual({ kind: "INSUFFICIENT_EVIDENCE" });
  });

  it("retries English explanations", () => {
    expect(codeOf(() => validateReadingExplanation(output({ whyCorrect: "The passage says local shops." }), context))).toBe("MALFORMED_OUTPUT");
  });

  it("prompts with the key, the learner's answer, type logic and the passage", () => {
    const prompt = buildReadingExplanationPrompt(context, "NOT GIVEN");
    expect(prompt).toContain("ANSWER KEY: FALSE");
    expect(prompt).toContain('Learner\'s answer: "not given"');
    expect(prompt).toContain("FALSE = the passage contradicts it");
    expect(prompt).toContain("The teacher marked the evidence in paragraph p2.");
    expect(prompt).toContain("[p2] (B) Some are large commercial operations");
  });
});
