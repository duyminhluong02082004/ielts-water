import { z } from "zod";
import { AiError } from "../../ai/ai.types";

/**
 * Pure rules for AI explanations of wrong Listening answers — no database, no
 * provider, so they are tested in isolation. The flow they enforce:
 *
 *   stored answer key (source of truth) → the learner's wrong answer →
 *   the real section transcript → AI explanation → grounding checks → store
 *
 * The AI never decides what the right answer is. It is told the key, and its
 * output is rejected unless every quote it cites is really in the transcript.
 */

/** Bump when the prompt or output contract changes — old rows are then not reused. */
export const LISTENING_EXPLANATION_PROMPT_VERSION = "listening-explanation-v2";

export const LISTENING_ERROR_TYPES = [
  "MISHEARD_INFORMATION",
  "PARAPHRASE_MISUNDERSTANDING",
  "DISTRACTOR_CONFUSION",
  "KEYWORD_MISUNDERSTANDING",
  "DETAIL_MISREAD",
  "VOCABULARY_MISUNDERSTANDING",
  "SPELLING_ERROR",
  "NUMBER_OR_NAME_ERROR",
  "QUESTION_REQUIREMENT_MISUNDERSTANDING",
  "UNKNOWN",
] as const;
export type ListeningErrorType = (typeof LISTENING_ERROR_TYPES)[number];

// ---- Answer checking: a mirror of apps/web's lib/listening-exam scoring ----
// apps/api cannot import apps/web, so this is a deliberate, small duplication
// (the same call word-count.ts makes). Used only to double-check that an
// answer really is wrong before spending an AI call on it.

export function normalizeListeningAnswer(answer: string): string {
  return answer.trim().replace(/\s+/g, " ").toLowerCase();
}

export function isListeningAnswerCorrect(userAnswer: string, key: { correctAnswer: string; acceptedAnswers: string[] }): boolean {
  const normalized = normalizeListeningAnswer(userAnswer);
  if (!normalized) return false;
  return [key.correctAnswer, ...key.acceptedAnswers].some((candidate) => normalizeListeningAnswer(candidate) === normalized);
}

// ---- Context ----

export type TranscriptSegment = { order: number; speaker: string | null; text: string; startTime: number; endTime: number };

export type ListeningQuestionContext = {
  testTitle: string;
  sectionNumber: number;
  questionNumber: number;
  questionType: string;
  questionText: string;
  payload: unknown;
  correctAnswer: string;
  acceptedAnswers: string[];
  authoredExplanation: string;
  transcript: TranscriptSegment[];
};

/** The answer-affecting content an explanation depends on (CNT-02). */
export function answerAffectingContent(context: ListeningQuestionContext): unknown {
  return {
    questionType: context.questionType,
    questionText: context.questionText,
    payload: context.payload,
    correctAnswer: context.correctAnswer,
    acceptedAnswers: context.acceptedAnswers,
    transcript: context.transcript.map((segment) => [segment.order, segment.speaker, segment.text]),
  };
}

// ---- Model output contract ----

const Quote = z.object({
  segment: z.number().int().positive(),
  quote: z.string().min(2).max(400),
});

export const ListeningExplanationOutputSchema = z.object({
  evidenceFound: z.boolean(),
  confirmsAnswerKey: z.boolean(),
  evidence: z.array(Quote).max(3),
  whyCorrect: z.string().max(1200),
  whyLearnerWrong: z.string().max(1200).nullable(),
  distractor: Quote.extend({ note: z.string().max(600) }).nullable(),
  errorType: z.enum(LISTENING_ERROR_TYPES),
  errorReason: z.string().max(600).nullable(),
  howToAvoid: z.string().max(800),
  vocabulary: z
    .array(z.object({ term: z.string().min(1).max(80), meaningVi: z.string().min(1).max(200), note: z.string().max(300) }))
    .max(3),
});
export type ListeningExplanationOutput = z.infer<typeof ListeningExplanationOutputSchema>;

// ---- Stored result (what the API returns) ----

export type EvidenceQuote = {
  segmentOrder: number;
  speaker: string | null;
  quote: string;
  /** Authored segment timing. Only meaningful to learners when the section has real audio. */
  startTime: number;
  endTime: number;
};

export type ListeningExplanationResult = {
  questionType: string;
  whyCorrect: string;
  whyLearnerWrong: string | null;
  evidence: EvidenceQuote[];
  distractor: (EvidenceQuote & { note: string }) | null;
  errorType: ListeningErrorType;
  errorReason: string | null;
  howToAvoid: string;
  vocabulary: { term: string; meaningVi: string; note: string }[];
};

export type ValidatedExplanation = { kind: "COMPLETED"; result: ListeningExplanationResult } | { kind: "INSUFFICIENT_EVIDENCE" };

// ---- Grounding ----

/** Lowercase, straight quotes, letters/digits only — so a quote survives punctuation differences, never wording ones. */
export function normalizeForQuote(text: string): string {
  return text
    .toLowerCase()
    .replace(/[‘’“”]/g, "'")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function ground(quote: { segment: number; quote: string }, transcript: TranscriptSegment[]): EvidenceQuote | null {
  const segment = transcript.find((candidate) => candidate.order === quote.segment);
  const needle = normalizeForQuote(quote.quote);
  if (!segment || needle.length < 2 || !normalizeForQuote(segment.text).includes(needle)) return null;
  return { segmentOrder: segment.order, speaker: segment.speaker, quote: quote.quote.trim(), startTime: segment.startTime, endTime: segment.endTime };
}

/**
 * Accept the model's output only if it is grounded in the real transcript and
 * consistent with the answer key. Anything else throws a transient AiError, so
 * the job retries and, if the model keeps failing, ends FAILED — never shown.
 */
export function validateListeningExplanation(
  output: ListeningExplanationOutput,
  context: ListeningQuestionContext,
  learnerAnswer: string,
): ValidatedExplanation {
  if (!output.confirmsAnswerKey) {
    throw new AiError("CONTRADICTS_ANSWER_KEY", "The model disputed the stored answer key");
  }
  if (!output.evidenceFound) return { kind: "INSUFFICIENT_EVIDENCE" };

  const evidence = output.evidence.map((quote) => ground(quote, context.transcript));
  if (evidence.length === 0 || evidence.some((quote) => quote === null)) {
    throw new AiError("UNGROUNDED_OUTPUT", "An evidence quote is not in the transcript segment it cites");
  }
  const grounded = evidence as EvidenceQuote[];

  // Where the answer is said word for word somewhere in the section, the
  // evidence must include it — otherwise the model is pointing at the wrong part.
  const forms = [context.correctAnswer, ...context.acceptedAnswers].map(normalizeForQuote).filter((form) => form.length > 0);
  const transcriptText = normalizeForQuote(context.transcript.map((segment) => segment.text).join(" "));
  const saidVerbatim = forms.some((form) => containsWord(transcriptText, form));
  if (saidVerbatim && !grounded.some((quote) => forms.some((form) => containsAnswer(quote.quote, form)))) {
    throw new AiError("UNGROUNDED_OUTPUT", "The evidence does not contain the answer, although the transcript does");
  }

  let distractor: ListeningExplanationResult["distractor"] = null;
  if (output.distractor) {
    const quote = ground(output.distractor, context.transcript);
    // An ungrounded distractor is dropped rather than failing a good explanation.
    distractor = quote ? { ...quote, note: output.distractor.note.trim() } : null;
  }

  if (!output.whyCorrect.trim() || !output.howToAvoid.trim()) {
    throw new AiError("MALFORMED_OUTPUT", "Required explanation text is empty");
  }
  // Learners read Vietnamese; an English explanation is retried, not shown.
  for (const text of [output.whyCorrect, output.howToAvoid, output.whyLearnerWrong ?? "đ"]) {
    if (!VIETNAMESE_LETTER.test(text)) throw new AiError("MALFORMED_OUTPUT", "Explanation text is not in Vietnamese");
  }

  // errorReason is shown under "Loại lỗi" unless the type is UNKNOWN (then it
  // is dropped), so it gets the same Vietnamese check when it will be shown.
  if (output.errorType !== "UNKNOWN" && output.errorReason?.trim() && !VIETNAMESE_LETTER.test(output.errorReason)) {
    throw new AiError("MALFORMED_OUTPUT", "Error reason is not in Vietnamese");
  }

  // "Spelling error" is checkable, so it is checked: only a real near miss
  // of the key earns it. Anything else claimed as spelling is not shown.
  const errorType = output.errorType === "SPELLING_ERROR" && !isNearMiss(learnerAnswer, context) ? "UNKNOWN" : output.errorType;

  return {
    kind: "COMPLETED",
    result: {
      questionType: context.questionType,
      whyCorrect: output.whyCorrect.trim(),
      whyLearnerWrong: output.whyLearnerWrong?.trim() || null,
      evidence: grounded,
      distractor,
      errorType,
      errorReason: errorType === "UNKNOWN" ? null : output.errorReason?.trim() || null,
      howToAvoid: output.howToAvoid.trim(),
      vocabulary: output.vocabulary.map((entry) => ({ term: entry.term.trim(), meaningVi: entry.meaningVi.trim(), note: entry.note.trim() })),
    },
  };
}

function containsWord(haystack: string, needle: string): boolean {
  return ` ${haystack} `.includes(` ${needle} `);
}

/**
 * Whether a quote gives this answer: word for word, or spelled out letter by
 * letter ("F-E-N-W-I-C-K" gives "Fenwick", "o dot fenwick" stays a word match).
 */
function containsAnswer(quote: string, form: string): boolean {
  const normalized = normalizeForQuote(quote);
  if (containsWord(normalized, form)) return true;
  const letters = normalized.split(" ").filter((token) => token.length === 1).join("");
  return letters.includes(form.replace(/ /g, ""));
}

// Vietnamese-only letters: any one of them means the text is Vietnamese.
const VIETNAMESE_LETTER = /[ăâđêôơưàáạảãằắặẳẵầấậẩẫèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i;

function isNearMiss(learnerAnswer: string, context: ListeningQuestionContext): boolean {
  const answer = normalizeListeningAnswer(learnerAnswer);
  if (!answer) return false;
  return [context.correctAnswer, ...context.acceptedAnswers].some((form) => {
    const distance = editDistance(answer, normalizeListeningAnswer(form));
    return distance > 0 && distance <= 2;
  });
}

// ---- Prompt ----

/** Edit distance, to tell the model (not guess) when an answer is a near-miss spelling. */
export function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const current = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
      previous = current;
    }
  }
  return row[b.length];
}

const TYPE_GUIDANCE: Record<string, string> = {
  MULTIPLE_CHOICE:
    "Multiple choice: show the words in the transcript that support the correct option, and explain why the option the learner chose is wrong — often it is mentioned but then rejected, corrected, or refers to something else (a distractor).",
  MATCHING:
    "Matching: the transcript usually paraphrases the option. Show the paraphrase that links the item to the correct option, and why the learner's choice does not match.",
  MAP_LABELLING:
    "Map/plan labelling: explain the directions or location language (next to, opposite, at the end of…) that identifies the correct label.",
  FORM_COMPLETION: "Form completion: the exact words are spoken; check spelling, numbers, word limits and whether the learner wrote the right piece of information.",
  NOTE_COMPLETION: "Note completion: the exact words are spoken; check spelling, word form and the word limit.",
  TABLE_COMPLETION: "Table completion: use the row/column to explain which piece of information fits; check spelling and word form.",
  SUMMARY_COMPLETION: "Summary completion: the summary paraphrases the talk; show which words fill the gap grammatically and in meaning.",
  SENTENCE_COMPLETION: "Sentence completion: the answer must fit the sentence grammatically and match the spoken words; check the word limit.",
};

export const LISTENING_EXPLANATION_SYSTEM = `You are an IELTS Listening tutor explaining one wrong answer to a Vietnamese learner.

Rules:
- The ANSWER KEY is correct. Never dispute it or suggest another answer. Set "confirmsAnswerKey" to true; set it to false only if the transcript clearly makes the key impossible.
- Use ONLY the numbered transcript you are given. Every "quote" must be copied word for word from the one segment whose number you give. Never invent or paraphrase inside a quote.
- If the transcript does not contain enough information to explain the answer, set "evidenceFound" to false and leave "evidence" empty.
- Give 1-3 evidence quotes: the words that give the answer.
- "distractor": a quote the learner was probably misled by (a mentioned-then-rejected option, a similar number or name), or null.
- "errorType": choose from the list only when the learner's answer and the transcript show it; otherwise "UNKNOWN" with "errorReason" null. SPELLING_ERROR only for a near-miss of the right word.
- Write whyCorrect, whyLearnerWrong, errorReason, howToAvoid, meaningVi and note in Vietnamese; keep quotes and terms in English.
- "whyLearnerWrong" is null when the learner left the answer blank.
- "vocabulary": up to 3 words or phrases from the evidence that matter for this question, only if useful.
- Be concise and specific to this question.`;

export function buildListeningExplanationPrompt(context: ListeningQuestionContext, learnerAnswer: string): string {
  const guidance = TYPE_GUIDANCE[context.questionType] ?? "";
  const accepted = context.acceptedAnswers.length ? `Also accepted: ${context.acceptedAnswers.join(" | ")}` : "";
  const answer = normalizeListeningAnswer(learnerAnswer);
  const distance = answer ? editDistance(answer, normalizeListeningAnswer(context.correctAnswer)) : null;
  const nearMiss = distance !== null && distance > 0 && distance <= 2 ? "Note: the learner's answer is within 2 letters of the key (a possible spelling error)." : "";

  return [
    `Test: ${context.testTitle} — Section ${context.sectionNumber}, Question ${context.questionNumber}`,
    `Question type: ${context.questionType}`,
    guidance,
    `Question: ${context.questionText}`,
    `Question details (JSON): ${JSON.stringify(context.payload ?? {})}`,
    `ANSWER KEY: ${context.correctAnswer}`,
    accepted,
    `Learner's answer: ${answer ? `"${answer}"` : "(left blank)"}`,
    nearMiss,
    `Teacher's short note (may help): ${context.authoredExplanation}`,
    "",
    "Transcript (segment number, speaker: text):",
    ...context.transcript.map((segment) => `[${segment.order}] ${segment.speaker ?? "Speaker"}: ${segment.text}`),
  ]
    .filter((line) => line !== "")
    .join("\n");
}
