import { describe, expect, it } from "vitest";
import { AiError } from "../src/ai/ai.types";
import {
  buildListeningExplanationPrompt,
  editDistance,
  isListeningAnswerCorrect,
  validateListeningExplanation,
  type ListeningExplanationOutput,
  type ListeningQuestionContext,
} from "../src/listening/explanations/listening-explanation.rules";

const context: ListeningQuestionContext = {
  testTitle: "Community Centre Enrolment",
  sectionNumber: 1,
  questionNumber: 1,
  questionType: "MULTIPLE_CHOICE",
  questionText: "Which evening is the beginner course?",
  payload: { options: ["Monday", "Tuesday", "Saturday"] },
  correctAnswer: "Tuesday",
  acceptedAnswers: [],
  authoredExplanation: "a beginner course on Tuesday evenings",
  transcript: [
    { order: 1, speaker: "Staff", text: "Good morning, how can I help you?", startTime: 0, endTime: 4 },
    { order: 2, speaker: "Caller", text: "Is the beginner class on Monday?", startTime: 4, endTime: 8 },
    { order: 3, speaker: "Staff", text: "No — the beginner course is on Tuesday evenings, and an intermediate one on Saturday mornings.", startTime: 8, endTime: 16 },
  ],
};

const output = (over: Partial<ListeningExplanationOutput> = {}): ListeningExplanationOutput => ({
  evidenceFound: true,
  confirmsAnswerKey: true,
  evidence: [{ segment: 3, quote: "the beginner course is on Tuesday evenings" }],
  whyCorrect: "Nhân viên nói lớp cơ bản học tối thứ Ba.",
  whyLearnerWrong: "Monday do người gọi hỏi, rồi bị phủ nhận.",
  distractor: { segment: 2, quote: "Is the beginner class on Monday?", note: "Monday được nhắc đến nhưng bị phủ nhận." },
  errorType: "DISTRACTOR_CONFUSION",
  errorReason: "Chọn phương án được nhắc đến trước rồi bị bác bỏ.",
  howToAvoid: "Nghe tiếp sau từ phủ định 'No'.",
  vocabulary: [{ term: "intermediate", meaningVi: "trung cấp", note: "" }],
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

describe("listening explanation grounding", () => {
  it("accepts a grounded explanation and attaches the real segment timing", () => {
    const validated = validateListeningExplanation(output(), context, "Monday");
    expect(validated.kind).toBe("COMPLETED");
    if (validated.kind !== "COMPLETED") return;
    expect(validated.result.evidence[0]).toMatchObject({ segmentOrder: 3, speaker: "Staff", startTime: 8, endTime: 16 });
    expect(validated.result.distractor?.segmentOrder).toBe(2);
    expect(validated.result.errorType).toBe("DISTRACTOR_CONFUSION");
  });

  it("tolerates punctuation and case differences, not wording differences", () => {
    expect(validateListeningExplanation(output({ evidence: [{ segment: 3, quote: "The Beginner Course is on TUESDAY evenings." }] }), context, "Monday").kind).toBe("COMPLETED");
    expect(codeOf(() => validateListeningExplanation(output({ evidence: [{ segment: 3, quote: "the basic course is on Tuesday" }] }), context, "Monday"))).toBe(
      "UNGROUNDED_OUTPUT",
    );
  });

  it("rejects a quote attributed to the wrong segment or a segment that does not exist", () => {
    expect(codeOf(() => validateListeningExplanation(output({ evidence: [{ segment: 1, quote: "beginner course is on Tuesday" }] }), context, "Monday"))).toBe(
      "UNGROUNDED_OUTPUT",
    );
    expect(codeOf(() => validateListeningExplanation(output({ evidence: [{ segment: 9, quote: "Tuesday" }] }), context, "Monday"))).toBe("UNGROUNDED_OUTPUT");
  });

  it("rejects evidence that misses the answer when the answer is said verbatim", () => {
    expect(codeOf(() => validateListeningExplanation(output({ evidence: [{ segment: 3, quote: "an intermediate one on Saturday mornings" }] }), context, "Monday"))).toBe(
      "UNGROUNDED_OUTPUT",
    );
  });

  it("accepts evidence with a spoken form when the key is written differently", () => {
    const fee = {
      ...context,
      questionType: "FORM_COMPLETION",
      correctAnswer: "45",
      acceptedAnswers: ["forty-five"],
      transcript: [{ order: 1, speaker: "Staff", text: "It's forty-five pounds for the six weeks.", startTime: 0, endTime: 5 }],
    };
    const result = validateListeningExplanation(output({ evidence: [{ segment: 1, quote: "forty-five pounds" }], distractor: null }), fee, "40");
    expect(result.kind).toBe("COMPLETED");
  });

  it("never stores an explanation that disputes the answer key", () => {
    expect(codeOf(() => validateListeningExplanation(output({ confirmsAnswerKey: false }), context, "Monday"))).toBe("CONTRADICTS_ANSWER_KEY");
  });

  it("reports insufficient evidence honestly instead of inventing it", () => {
    expect(validateListeningExplanation(output({ evidenceFound: false, evidence: [] }), context, "Monday")).toEqual({ kind: "INSUFFICIENT_EVIDENCE" });
  });

  it("drops an ungrounded distractor but keeps a good explanation", () => {
    const validated = validateListeningExplanation(output({ distractor: { segment: 2, quote: "something never said", note: "x" } }), context, "Monday");
    expect(validated.kind === "COMPLETED" && validated.result.distractor).toBe(null);
  });

  it("does not keep a reason for an UNKNOWN error type", () => {
    const validated = validateListeningExplanation(output({ errorType: "UNKNOWN", errorReason: "a guess" }), context, "Monday");
    expect(validated.kind === "COMPLETED" && validated.result.errorReason).toBe(null);
  });
});

describe("listening explanation checks on content and language", () => {
  const surname = {
    ...context,
    questionType: "FORM_COMPLETION",
    correctAnswer: "Fenwick",
    transcript: [
      { order: 10, speaker: "Caller", text: "It's Oliver Fenwick.", startTime: 0, endTime: 2 },
      { order: 12, speaker: "Caller", text: "Yes, it's F-E-N-W-I-C-K.", startTime: 4, endTime: 7 },
    ],
  };
  const spelled = (over: Partial<ListeningExplanationOutput> = {}) =>
    output({ evidence: [{ segment: 12, quote: "F-E-N-W-I-C-K" }], distractor: null, errorType: "SPELLING_ERROR", errorReason: "Thiếu chữ c.", ...over });

  it("accepts an answer spelled out letter by letter as evidence", () => {
    expect(validateListeningExplanation(spelled(), surname, "Fenwik").kind).toBe("COMPLETED");
  });

  it("keeps SPELLING_ERROR only for a real near miss of the key", () => {
    const near = validateListeningExplanation(spelled(), surname, "Fenwik");
    expect(near.kind === "COMPLETED" && near.result.errorType).toBe("SPELLING_ERROR");
    const far = validateListeningExplanation(spelled(), surname, "Smith");
    expect(far.kind === "COMPLETED" && far.result.errorType).toBe("UNKNOWN");
    expect(far.kind === "COMPLETED" && far.result.errorReason).toBe(null);
  });

  it("retries an explanation written in English instead of Vietnamese", () => {
    expect(codeOf(() => validateListeningExplanation(spelled({ whyCorrect: "The caller spells the name." }), surname, "Fenwik"))).toBe("MALFORMED_OUTPUT");
  });

  it("retries an English error reason shown under the error type", () => {
    const english = spelled({ errorReason: "Learner wrote a completely different name." });
    expect(codeOf(() => validateListeningExplanation(english, surname, "Fenwik"))).toBe("MALFORMED_OUTPUT");
  });
});

describe("listening explanation inputs", () => {
  it("double-checks answers with the same normalisation as the web scorer", () => {
    expect(isListeningAnswerCorrect("  TUESDAY ", context)).toBe(true);
    expect(isListeningAnswerCorrect("forty-five", { correctAnswer: "45", acceptedAnswers: ["forty-five"] })).toBe(true);
    expect(isListeningAnswerCorrect("", context)).toBe(false);
  });

  it("flags a near-miss spelling from the real edit distance", () => {
    expect(editDistance("harington", "harrington")).toBe(1);
    const prompt = buildListeningExplanationPrompt({ ...context, correctAnswer: "Harrington" }, "Harington");
    expect(prompt).toContain("possible spelling error");
    expect(buildListeningExplanationPrompt(context, "Monday")).not.toContain("possible spelling error");
  });

  it("gives the key, the learner's answer and the numbered transcript, and nothing about the learner", () => {
    const prompt = buildListeningExplanationPrompt(context, "Monday");
    expect(prompt).toContain("ANSWER KEY: Tuesday");
    expect(prompt).toContain('Learner\'s answer: "monday"');
    expect(prompt).toContain("[3] Staff: No — the beginner course is on Tuesday evenings");
    expect(buildListeningExplanationPrompt(context, "")).toContain("(left blank)");
  });
});
