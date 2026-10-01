import { z } from "zod";
import { AiError } from "../../ai/ai.types";

/**
 * Pure rules for AI assessment of a Speaking session — no database, no
 * provider.
 *
 *   the learner's own recordings → Azure transcript + word timings and
 *   pronunciation results → speech facts computed here → AI feedback on
 *   Fluency & Coherence, Lexical Resource, Grammar → checks against the
 *   transcripts
 *
 * Sample answers are never used: the model only sees what the learner said.
 * Pronunciation gets no band — it cannot be judged from text, and Azure's
 * scores are not IELTS bands; the model may only advise on the words Azure
 * actually flagged.
 */

export const SPEAKING_AI_PROMPT_VERSION = "speaking-ai-v1";

/** Fewer words than this across all answers is not enough speech to assess. */
export const MIN_SPOKEN_WORDS = 20;

/** A silence between words longer than this counts as a long pause. */
const LONG_PAUSE_SECONDS = 1.2;

export type SpokenWord = { word: string; status: "CORRECT" | "NEEDS_IMPROVEMENT" | "INCORRECT"; startTime: number; endTime: number };

export type SpokenAnswer = {
  questionKey: string;
  part: number;
  questionText: string;
  cueCardPoints: string[];
  transcript: string;
  durationSeconds: number;
  words: SpokenWord[];
  accuracyScore: number | null;
  fluencyScore: number | null;
  prosodyScore: number | null;
};

export type SpeechFacts = {
  wordCount: number;
  wordsPerMinute: number | null;
  longPauses: number;
  flaggedWords: string[];
};

/** Measured, not judged: speech rate, long pauses, and the words Azure flagged. */
export function speechFacts(answer: SpokenAnswer): SpeechFacts {
  const words = answer.words;
  const wordCount = words.length || answer.transcript.split(/\s+/).filter(Boolean).length;
  const spoken = words.length ? words[words.length - 1].endTime - words[0].startTime : answer.durationSeconds;
  let longPauses = 0;
  for (let index = 1; index < words.length; index++) {
    if (words[index].startTime - words[index - 1].endTime > LONG_PAUSE_SECONDS) longPauses += 1;
  }
  const flagged = [...new Set(words.filter((word) => word.status !== "CORRECT").map((word) => word.word.toLowerCase()))];
  return {
    wordCount,
    wordsPerMinute: spoken > 1 ? Math.round((wordCount / spoken) * 60) : null,
    longPauses,
    flaggedWords: flagged.slice(0, 12),
  };
}

// ---- model output contract ----

const Text = z.string().min(1).max(600);

const CriterionOutput = z.object({
  band: z.number().min(0).max(9),
  strengths: z.array(Text).max(3),
  weaknesses: z.array(Text).max(4),
  improvements: z.array(Text).max(3),
});

export const SpeakingAiOutputSchema = z.object({
  criteria: z.object({
    fluencyCoherence: CriterionOutput,
    lexicalResource: CriterionOutput,
    grammaticalRange: CriterionOutput,
  }),
  answers: z
    .array(
      z.object({
        questionKey: z.string().min(1),
        relevance: z.enum(["ON_TOPIC", "PARTLY", "OFF_TOPIC"]),
        comment: Text,
        corrections: z
          .array(z.object({ original: z.string().min(2).max(300), correction: z.string().min(1).max(300), explanation: Text }))
          .max(5),
        betterVersion: z.string().max(1200),
      }),
    )
    .max(40),
  pronunciationAdvice: z.array(Text).max(4),
  priorityImprovements: z.array(Text).min(1).max(3),
  summary: z.string().min(1).max(800),
});
export type SpeakingAiOutput = z.infer<typeof SpeakingAiOutputSchema>;

// ---- stored result ----

export type SpeakingCriterionResult = { band: number; strengths: string[]; weaknesses: string[]; improvements: string[] };

export type SpeakingAnswerFeedback = {
  questionKey: string;
  relevance: "ON_TOPIC" | "PARTLY" | "OFF_TOPIC";
  comment: string;
  corrections: { original: string; correction: string; explanation: string }[];
  betterVersion: string;
  facts: SpeechFacts;
};

export type SpeakingAiResult = {
  criteria: {
    fluencyCoherence: SpeakingCriterionResult;
    lexicalResource: SpeakingCriterionResult;
    grammaticalRange: SpeakingCriterionResult;
  };
  /** Always null: pronunciation is not banded from text or from Azure scores. */
  pronunciationBand: null;
  pronunciationAdvice: string[];
  answers: SpeakingAnswerFeedback[];
  priorityImprovements: string[];
  summary: string;
};

const VIETNAMESE_LETTER = /[ăâđêôơưàáạảãằắặẳẵầấậẩẫèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i;

export function toHalfBand(value: number): number {
  return Math.min(9, Math.max(0, Math.round(value * 2) / 2));
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[^\p{L}\p{N}']+/gu, " ")
    .trim();
}

/**
 * Keep only feedback grounded in what was said: answers for questions the
 * learner really recorded, corrections that quote their transcript, and
 * pronunciation advice only when Azure flagged words. Mostly-invented output
 * and feedback not in Vietnamese are retried.
 */
export function validateSpeakingAi(output: SpeakingAiOutput, answers: SpokenAnswer[]): SpeakingAiResult {
  const byKey = new Map(answers.map((answer) => [answer.questionKey, answer]));
  let corrections = 0;
  let grounded = 0;

  const feedback: SpeakingAnswerFeedback[] = [];
  for (const entry of output.answers) {
    const answer = byKey.get(entry.questionKey);
    if (!answer || feedback.some((existing) => existing.questionKey === entry.questionKey)) continue;
    const transcript = normalize(answer.transcript);
    const kept = entry.corrections.filter((correction) => {
      corrections += 1;
      const original = normalize(correction.original);
      const ok = original.length > 1 && transcript.includes(original) && original !== normalize(correction.correction);
      if (ok) grounded += 1;
      return ok;
    });
    feedback.push({
      questionKey: entry.questionKey,
      relevance: entry.relevance,
      comment: entry.comment.trim(),
      corrections: kept.map((correction) => ({
        original: correction.original.trim(),
        correction: correction.correction.trim(),
        explanation: correction.explanation.trim(),
      })),
      betterVersion: entry.betterVersion.trim(),
      facts: speechFacts(answer),
    });
  }

  if (corrections >= 2 && grounded * 2 < corrections) {
    throw new AiError("UNGROUNDED_OUTPUT", `${corrections - grounded} of ${corrections} corrections do not quote the transcript`);
  }

  const texts = [
    output.summary,
    ...output.priorityImprovements,
    ...feedback.map((entry) => entry.comment),
    ...Object.values(output.criteria).flatMap((criterion) => [...criterion.weaknesses, ...criterion.improvements]),
  ];
  const notVietnamese = texts.filter((text) => !VIETNAMESE_LETTER.test(text)).length;
  if (!VIETNAMESE_LETTER.test(output.summary) || notVietnamese * 3 > texts.length) {
    throw new AiError("MALFORMED_OUTPUT", "Feedback is not in Vietnamese");
  }

  const anyFlagged = answers.some((answer) => speechFacts(answer).flaggedWords.length > 0);
  const criterion = (value: SpeakingAiOutput["criteria"]["fluencyCoherence"]): SpeakingCriterionResult => ({
    band: toHalfBand(value.band),
    strengths: value.strengths.map((text) => text.trim()),
    weaknesses: value.weaknesses.map((text) => text.trim()),
    improvements: value.improvements.map((text) => text.trim()),
  });

  return {
    criteria: {
      fluencyCoherence: criterion(output.criteria.fluencyCoherence),
      lexicalResource: criterion(output.criteria.lexicalResource),
      grammaticalRange: criterion(output.criteria.grammaticalRange),
    },
    pronunciationBand: null,
    pronunciationAdvice: anyFlagged ? output.pronunciationAdvice.map((text) => text.trim()) : [],
    answers: feedback,
    priorityImprovements: output.priorityImprovements.map((text) => text.trim()),
    summary: output.summary.trim(),
  };
}

// ---- prompt ----

const PART_GUIDANCE: Record<number, string> = {
  1: "Part 1: short, direct answers to familiar questions, ideally extended with a reason or example.",
  2: "Part 2: a long turn of up to 2 minutes on the cue card, covering its points with a clear sequence.",
  3: "Part 3: discussion — opinions explained and justified, with comparisons, causes or examples.",
};

export const SPEAKING_AI_SYSTEM = `You are an experienced IELTS Speaking examiner giving feedback to a Vietnamese learner. You are given the TRANSCRIPTS of what the learner actually said (automatic speech recognition), with measured speech facts. Assess only what they said — never what a model answer would say.

Give a band from 0 to 9 in half bands for:
- "fluencyCoherence": Fluency & Coherence — length and flow of answers, hesitation, self-correction, logical connection, use of discourse markers. Use the measured speech rate and long pauses as evidence; a transcript has no punctuation of its own, so do not judge punctuation.
- "lexicalResource": Lexical Resource — range, precision, collocation, idiomatic language, paraphrase.
- "grammaticalRange": Grammatical Range & Accuracy — variety of structures and how many errors there are.
Do NOT give a pronunciation band and do NOT give an overall band.

Rules:
- "answers": one entry per question you were given (use its questionKey). "relevance": whether the answer addresses the question. "comment": specific to that answer.
- "corrections": up to 5 per answer; "original" must be copied EXACTLY from that answer's transcript; "correction" is the corrected wording. Recognition errors are possible: only correct clear grammar or word-choice errors.
- "betterVersion": a more natural version of THE LEARNER'S OWN answer, keeping their ideas, about the same length, at roughly one band higher. Do not invent new content.
- "pronunciationAdvice": only about the words listed as flagged by the pronunciation checker; empty if none were flagged.
- Write all comments, explanations, strengths, weaknesses, improvements, advice and summary in Vietnamese; keep quoted English in English.
- Be specific; never write generic advice like "practise more" or "improve your grammar".`;

export function buildSpeakingAiPrompt(answers: SpokenAnswer[]): string {
  return answers
    .map((answer, index) => {
      const facts = speechFacts(answer);
      return [
        `--- Answer ${index + 1} | questionKey: ${answer.questionKey} | Part ${answer.part}`,
        PART_GUIDANCE[answer.part] ?? "",
        `Question: ${answer.questionText}`,
        answer.cueCardPoints.length ? `Cue card points: ${answer.cueCardPoints.join("; ")}` : "",
        `Speaking time: ${Math.round(answer.durationSeconds)}s · words: ${facts.wordCount} · rate: ${facts.wordsPerMinute ?? "?"} words/min · long pauses (>${LONG_PAUSE_SECONDS}s): ${facts.longPauses}`,
        facts.flaggedWords.length ? `Words flagged by the pronunciation checker: ${facts.flaggedWords.join(", ")}` : "No words flagged by the pronunciation checker.",
        `TRANSCRIPT: ${answer.transcript}`,
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n\n");
}
