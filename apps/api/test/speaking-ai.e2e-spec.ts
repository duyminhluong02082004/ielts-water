import { describe, expect, it } from "vitest";
import { AiError } from "../src/ai/ai.types";
import {
  buildSpeakingAiPrompt,
  speechFacts,
  validateSpeakingAi,
  type SpeakingAiOutput,
  type SpokenAnswer,
} from "../src/speaking/assessment/speaking-ai.rules";

const word = (text: string, start: number, end: number, status: "CORRECT" | "NEEDS_IMPROVEMENT" | "INCORRECT" = "CORRECT") => ({
  word: text,
  status,
  startTime: start,
  endTime: end,
});

const answer: SpokenAnswer = {
  questionKey: "spk-p1-family#1",
  part: 1,
  questionText: "Do you live with your family?",
  cueCardPoints: [],
  transcript: "Yes I live with my parents. We lives in a small apartment.",
  durationSeconds: 8,
  words: [
    word("Yes", 0, 0.3),
    word("I", 0.4, 0.5),
    word("live", 0.5, 0.8),
    word("with", 0.8, 1),
    word("my", 1, 1.1),
    word("parents", 1.1, 1.6, "NEEDS_IMPROVEMENT"),
    word("We", 3.2, 3.4),
    word("lives", 3.4, 3.8),
    word("in", 3.8, 3.9),
    word("a", 3.9, 4),
    word("small", 4, 4.3),
    word("apartment", 4.3, 5, "INCORRECT"),
  ],
  accuracyScore: 80,
  fluencyScore: 70,
  prosodyScore: 65,
};

const criterion = (band: number) => ({
  band,
  strengths: ["Trả lời đúng trọng tâm câu hỏi."],
  weaknesses: ["Câu trả lời còn ngắn."],
  improvements: ["Thêm lý do vì sao bạn thích sống cùng gia đình."],
});

const output = (over: Partial<SpeakingAiOutput> = {}): SpeakingAiOutput => ({
  criteria: { fluencyCoherence: criterion(5.7), lexicalResource: criterion(6), grammaticalRange: criterion(5) },
  answers: [
    {
      questionKey: "spk-p1-family#1",
      relevance: "ON_TOPIC",
      comment: "Bạn trả lời đúng câu hỏi nhưng chưa mở rộng.",
      corrections: [{ original: "We lives", correction: "We live", explanation: "'We' đi với động từ nguyên mẫu 'live'." }],
      betterVersion: "Yes, I live with my parents in a small flat in Hanoi.",
    },
  ],
  pronunciationAdvice: ["Từ 'apartment' cần nhấn trọng âm ở âm tiết thứ hai."],
  priorityImprovements: ["Mở rộng câu trả lời bằng một lý do."],
  summary: "Bạn nói rõ ràng nhưng câu trả lời còn ngắn và có lỗi chia động từ.",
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

describe("speech facts (measured, not judged)", () => {
  it("counts words, speaking rate, long pauses and flagged words", () => {
    expect(speechFacts(answer)).toEqual({ wordCount: 12, wordsPerMinute: 144, longPauses: 1, flaggedWords: ["parents", "apartment"] });
  });
});

describe("speaking AI checks", () => {
  it("keeps grounded feedback, snaps bands, never bands pronunciation", () => {
    const result = validateSpeakingAi(output(), [answer]);
    expect(result.criteria.fluencyCoherence.band).toBe(5.5);
    expect(result.pronunciationBand).toBeNull();
    expect(result.answers[0].corrections).toHaveLength(1);
    expect(result.answers[0].facts.longPauses).toBe(1);
    expect(result.pronunciationAdvice).toHaveLength(1);
  });

  it("drops feedback for questions the learner did not record", () => {
    const extra = { ...output().answers[0], questionKey: "spk-p1-family#9" };
    expect(validateSpeakingAi(output({ answers: [...output().answers, extra] }), [answer]).answers).toHaveLength(1);
  });

  it("drops a correction that is not in the transcript, retries when most are invented", () => {
    const mixed = output({
      answers: [
        {
          ...output().answers[0],
          corrections: [
            output().answers[0].corrections[0],
            { original: "I very like", correction: "I really like", explanation: "Trạng từ." },
            { original: "We lives", correction: "We live", explanation: "Chia động từ." },
          ],
        },
      ],
    });
    expect(validateSpeakingAi(mixed, [answer]).answers[0].corrections).toHaveLength(2);
    const invented = output({
      answers: [{ ...output().answers[0], corrections: [{ original: "I very like", correction: "I really like", explanation: "x" }, { original: "he go", correction: "he goes", explanation: "y" }] }],
    });
    expect(codeOf(() => validateSpeakingAi(invented, [answer]))).toBe("UNGROUNDED_OUTPUT");
  });

  it("gives no pronunciation advice when the checker flagged nothing", () => {
    const clean = { ...answer, words: answer.words.map((entry) => ({ ...entry, status: "CORRECT" as const })) };
    expect(validateSpeakingAi(output(), [clean]).pronunciationAdvice).toEqual([]);
  });

  it("retries feedback written in English", () => {
    expect(codeOf(() => validateSpeakingAi(output({ summary: "Clear but short answers.", priorityImprovements: ["Extend answers."] }), [answer]))).toBe(
      "MALFORMED_OUTPUT",
    );
  });

  it("prompts with the transcript and measured facts, never a sample answer", () => {
    const prompt = buildSpeakingAiPrompt([answer]);
    expect(prompt).toContain("TRANSCRIPT: Yes I live with my parents. We lives in a small apartment.");
    expect(prompt).toContain("rate: 144 words/min · long pauses (>1.2s): 1");
    expect(prompt).toContain("Words flagged by the pronunciation checker: parents, apartment");
    expect(prompt).not.toMatch(/sample answer:/i);
  });
});
