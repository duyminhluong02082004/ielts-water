import { z } from "zod";
import { AiError } from "../../ai/ai.types";
import { normalizeReadingAnswer, type ReadingParagraph, type ReadingQuestion } from "../reading-content";

/**
 * Pure rules for AI explanations of wrong Reading answers.
 *
 *   stored answer key (source of truth) → the learner's wrong answer →
 *   the real passage → AI explanation → grounding checks → store
 *
 * The AI is told the key and never decides it. Its quotes must be found word
 * for word in the paragraph it names, and must come from the paragraph the
 * teacher marked as evidence when there is one.
 */

export const READING_EXPLANATION_PROMPT_VERSION = "reading-explanation-v2";

export const READING_ERROR_TYPES = [
  "NOT_GIVEN_CONFUSION",
  "KEYWORD_MATCHING",
  "PARAPHRASE_MISUNDERSTANDING",
  "DETAIL_MISREAD",
  "INFERENCE_ERROR",
  "VOCABULARY_MISUNDERSTANDING",
  "QUESTION_REQUIREMENT_MISUNDERSTANDING",
  "UNKNOWN",
] as const;
export type ReadingErrorType = (typeof READING_ERROR_TYPES)[number];

export type ReadingQuestionContext = {
  lessonTitle: string;
  question: ReadingQuestion;
  passage: ReadingParagraph[];
};

/** CNT-02: what an explanation depends on — the question, its key and its passage. */
export function answerAffectingContent(context: ReadingQuestionContext): unknown {
  const { question } = context;
  return {
    questionType: question.questionType,
    questionText: question.questionText,
    options: question.options,
    groupInstruction: question.groupInstruction,
    groupOptions: question.groupOptions,
    correctAnswer: question.correctAnswer,
    passage: context.passage.map((paragraph) => [paragraph.id, paragraph.label, paragraph.text]),
  };
}

// ---- model output ----

const Quote = z.object({ paragraph: z.string().min(1).max(40), quote: z.string().min(2).max(500) });

export const ReadingExplanationOutputSchema = z.object({
  evidenceFound: z.boolean(),
  confirmsAnswerKey: z.boolean(),
  evidence: z.array(Quote).max(3),
  whyCorrect: z.string().max(1500),
  whyLearnerWrong: z.string().max(1200).nullable(),
  errorType: z.enum(READING_ERROR_TYPES),
  errorReason: z.string().max(600).nullable(),
  optionAnalysis: z.array(z.object({ option: z.string().min(1).max(200), whyNot: z.string().min(1).max(500) })).max(5),
  howToAvoid: z.string().max(800),
  vocabulary: z
    .array(
      z.object({
        term: z.string().min(1).max(80),
        meaningInContext: z.string().min(1).max(200),
        paraphraseOf: z.string().max(200),
        whyItMatters: z.string().max(300),
      }),
    )
    .max(3),
});
export type ReadingExplanationOutput = z.infer<typeof ReadingExplanationOutputSchema>;

export type ReadingEvidenceQuote = { paragraphId: string; paragraphLabel: string; quote: string };

export type ReadingExplanationResult = {
  questionType: string;
  whyCorrect: string;
  whyLearnerWrong: string | null;
  evidence: ReadingEvidenceQuote[];
  errorType: ReadingErrorType;
  errorReason: string | null;
  optionAnalysis: { option: string; whyNot: string }[];
  howToAvoid: string;
  vocabulary: { term: string; meaningInContext: string; paraphraseOf: string; whyItMatters: string }[];
};

export type ValidatedReadingExplanation = { kind: "COMPLETED"; result: ReadingExplanationResult } | { kind: "INSUFFICIENT_EVIDENCE" };

const VIETNAMESE_LETTER = /[ăâđêôơưàáạảãằắặẳẵầấậẩẫèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i;

export function normalizeForQuote(text: string): string {
  return text
    .toLowerCase()
    .replace(/[‘’“”]/g, "'")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Replaces internal paragraph ids ("urban-p2", "p2") with learner labels ("đoạn B"). */
export function withParagraphLabels(text: string, passage: ReadingParagraph[]): string {
  let result = text;
  // Longest ids first, so "urban-p12" is replaced before "p1" could match inside it.
  for (const paragraph of [...passage].sort((a, b) => b.id.length - a.id.length)) {
    const id = paragraph.id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    result = result.replace(new RegExp(`(?:(?:đoạn|paragraph)\\s+)?(?<![\\w-])${id}(?![\\w-])`, "giu"), `đoạn ${paragraph.label}`);
  }
  return result;
}

function containsWords(haystack: string, needle: string): boolean {
  return ` ${haystack} `.includes(` ${needle} `);
}

/**
 * The quote as it appears in the paragraph (case and punctuation included),
 * so the Review page can highlight it by plain text search. Falls back to the
 * model's wording when only a punctuation-insensitive match exists.
 */
function exactSlice(text: string, quote: string): string {
  const start = text.toLowerCase().indexOf(quote.toLowerCase());
  return start >= 0 ? text.slice(start, start + quote.length) : quote;
}

/** The paragraph a quote names: by id or by its label ("A", "3", "Paragraph B"). */
function findParagraph(reference: string, passage: ReadingParagraph[]): ReadingParagraph | null {
  const ref = reference.trim().replace(/^(paragraph|đoạn)\s+/i, "");
  return passage.find((paragraph) => paragraph.id === ref) ?? passage.find((paragraph) => paragraph.label.toLowerCase() === ref.toLowerCase()) ?? null;
}

/** Where the teacher's evidence sits: its paragraph id, or the paragraph containing its quote. */
export function teacherEvidenceParagraph(context: ReadingQuestionContext): ReadingParagraph | null {
  const { question, passage } = context;
  if (question.evidenceParagraphId) return passage.find((paragraph) => paragraph.id === question.evidenceParagraphId) ?? null;
  if (!question.evidenceText) return null;
  const needle = normalizeForQuote(question.evidenceText);
  return needle ? (passage.find((paragraph) => normalizeForQuote(paragraph.text).includes(needle)) ?? null) : null;
}

const NOT_GIVEN = /^not given$/i;

/** Completion-style answers are words from the passage; those keys can be checked against the evidence. */
const WORDS_FROM_PASSAGE = new Set([
  "SENTENCE_COMPLETION",
  "NOTE_COMPLETION",
  "SUMMARY_COMPLETION",
  "TABLE_COMPLETION",
  "FLOW_CHART_COMPLETION",
  "DIAGRAM_LABELING",
  "SHORT_ANSWER",
]);

export function validateReadingExplanation(output: ReadingExplanationOutput, context: ReadingQuestionContext): ValidatedReadingExplanation {
  if (!output.confirmsAnswerKey) throw new AiError("CONTRADICTS_ANSWER_KEY", "The model disputed the stored answer key");
  if (!output.evidenceFound) return { kind: "INSUFFICIENT_EVIDENCE" };

  const grounded: ReadingEvidenceQuote[] = [];
  for (const entry of output.evidence) {
    const paragraph = findParagraph(entry.paragraph, context.passage);
    const needle = normalizeForQuote(entry.quote);
    if (!paragraph || needle.length < 2 || !normalizeForQuote(paragraph.text).includes(needle)) {
      throw new AiError("UNGROUNDED_OUTPUT", "An evidence quote is not in the paragraph it cites");
    }
    grounded.push({ paragraphId: paragraph.id, paragraphLabel: paragraph.label, quote: exactSlice(paragraph.text, entry.quote.trim()) });
  }
  if (grounded.length === 0) throw new AiError("UNGROUNDED_OUTPUT", "No evidence given");

  // The teacher marked where the answer is: the AI must point there too.
  const teacherParagraph = teacherEvidenceParagraph(context);
  if (teacherParagraph && !grounded.some((quote) => quote.paragraphId === teacherParagraph.id)) {
    throw new AiError("UNGROUNDED_OUTPUT", "The evidence is not in the paragraph the teacher marked");
  }

  // For answers copied from the passage, the evidence must contain the answer.
  const key = normalizeForQuote(context.question.correctAnswer);
  if (WORDS_FROM_PASSAGE.has(context.question.questionType) && key && !NOT_GIVEN.test(context.question.correctAnswer)) {
    const passageText = normalizeForQuote(context.passage.map((paragraph) => paragraph.text).join(" "));
    if (containsWords(passageText, key) && !grounded.some((quote) => containsWords(normalizeForQuote(quote.quote), key))) {
      throw new AiError("UNGROUNDED_OUTPUT", "The evidence does not contain the answer, although the passage does");
    }
  }

  if (!output.whyCorrect.trim() || !output.howToAvoid.trim()) throw new AiError("MALFORMED_OUTPUT", "Required explanation text is empty");
  for (const text of [output.whyCorrect, output.howToAvoid, output.whyLearnerWrong ?? "đ"]) {
    if (!VIETNAMESE_LETTER.test(text)) throw new AiError("MALFORMED_OUTPUT", "Explanation text is not in Vietnamese");
  }

  // Learners see "đoạn B", never an internal id such as "urban-p2".
  const learnerText = (text: string) => withParagraphLabels(text.trim(), context.passage);

  return {
    kind: "COMPLETED",
    result: {
      questionType: context.question.questionType,
      whyCorrect: learnerText(output.whyCorrect),
      whyLearnerWrong: output.whyLearnerWrong ? learnerText(output.whyLearnerWrong) || null : null,
      evidence: grounded,
      errorType: output.errorType,
      errorReason: output.errorType === "UNKNOWN" || !output.errorReason ? null : learnerText(output.errorReason) || null,
      optionAnalysis: output.optionAnalysis.map((entry) => ({ option: entry.option.trim(), whyNot: learnerText(entry.whyNot) })),
      howToAvoid: learnerText(output.howToAvoid),
      vocabulary: output.vocabulary.map((entry) => ({
        term: entry.term.trim(),
        meaningInContext: entry.meaningInContext.trim(),
        paraphraseOf: entry.paraphraseOf.trim(),
        whyItMatters: entry.whyItMatters.trim(),
      })),
    },
  };
}

// ---- prompt ----

const TYPE_GUIDANCE: Record<string, string> = {
  TRUE_FALSE_NOT_GIVEN:
    "True/False/Not Given: TRUE = the passage supports the statement; FALSE = the passage contradicts it; NOT GIVEN = the passage does not give enough information. Explain using exactly this logic, and say which part of the statement makes the difference.",
  YES_NO_NOT_GIVEN:
    "Yes/No/Not Given: about the WRITER's views or claims. YES = the writer agrees; NO = the writer disagrees; NOT GIVEN = the writer's view is not stated.",
  MATCHING_HEADINGS:
    "Matching headings: explain the paragraph's MAIN idea (not a detail), its supporting ideas, why the correct heading summarises it, and why the learner's heading does not (often it matches only a detail or another paragraph).",
  MATCHING_INFORMATION: "Matching information: show where the specific information is located and why the learner's paragraph does not contain it.",
  MATCHING_FEATURES: "Matching features: show which person/thing the passage links to the statement, through paraphrase.",
  MATCHING_SENTENCE_ENDINGS: "Matching sentence endings: the ending must complete the sentence in meaning AND grammar according to the passage.",
  MULTIPLE_CHOICE:
    "Multiple choice: give the evidence for the correct option, explain why the learner's option is wrong (distractor, paraphrase trap, true but not answering the question), and add short optionAnalysis for the wrong options.",
  MULTIPLE_SELECTION: "Multiple selection: explain each required option with evidence and why the learner's choices are not supported.",
  SENTENCE_COMPLETION: "Sentence completion: the answer is copied from the passage; check the word limit, word form and grammar fit.",
  SUMMARY_COMPLETION: "Summary completion: the summary paraphrases the passage; show which words fill the gap in meaning and grammar.",
  NOTE_COMPLETION: "Note completion: copy the exact words from the passage within the word limit.",
  TABLE_COMPLETION: "Table completion: use the row and column to locate the information; copy exact words within the limit.",
  FLOW_CHART_COMPLETION: "Flow-chart completion: follow the sequence of steps in the passage; copy exact words.",
  DIAGRAM_LABELING: "Diagram labelling: locate the described part in the passage; copy exact words.",
  SHORT_ANSWER: "Short answer: the answer is words from the passage within the word limit.",
};

export const READING_EXPLANATION_SYSTEM = `You are an IELTS Reading tutor explaining one wrong answer to a Vietnamese learner.

Rules:
- The ANSWER KEY is correct. Never dispute it or suggest another answer. Set "confirmsAnswerKey" to true; false only if the passage clearly makes the key impossible.
- Use ONLY the passage given. Every "quote" must be copied word for word from the paragraph you name in "paragraph" (use its id from the list, e.g. "p3"). Never invent or paraphrase inside a quote.
- In your explanations, refer to paragraphs by their label ("đoạn A", "đoạn 2"), never by id.
- If the answer key is NOT GIVEN, quote the closest related sentence(s) and explain what information is missing.
- If the passage is not enough to explain the answer, set "evidenceFound" to false and leave "evidence" empty.
- "errorType": choose only when the learner's answer and the passage show it; otherwise "UNKNOWN" with "errorReason" null. Use NOT_GIVEN_CONFUSION for mixing up FALSE/NO and NOT GIVEN.
- "optionAnalysis": for multiple choice and matching, up to 5 short notes on why other options are wrong; otherwise empty.
- "vocabulary": up to 3 words or phrases from the evidence that matter for this question: meaning in context, the question word it paraphrases (or empty), and why it matters.
- Write whyCorrect, whyLearnerWrong, errorReason, whyNot, howToAvoid, meaningInContext and whyItMatters in Vietnamese; keep quotes and English terms in English.
- "whyLearnerWrong" is null when the learner left the answer blank.
- Follow the question-type logic you are given. Be concise and specific.`;

export function buildReadingExplanationPrompt(context: ReadingQuestionContext, learnerAnswer: string): string {
  const { question } = context;
  const answer = normalizeReadingAnswer(learnerAnswer);
  const options = question.options.length
    ? `Options: ${question.options.join(" | ")}`
    : question.groupOptions.length
      ? `Options: ${question.groupOptions.map((option) => `${option.value} = ${option.label}`).join(" | ")}`
      : "";
  const teacher = teacherEvidenceParagraph(context);
  return [
    `Lesson: ${context.lessonTitle} — Question ${question.questionNumber}`,
    `Question type: ${question.questionType}`,
    TYPE_GUIDANCE[question.questionType] ?? "",
    question.groupInstruction ? `Instructions: ${question.groupInstruction}` : "",
    `Question: ${question.questionText}`,
    options,
    `ANSWER KEY: ${question.correctAnswer}`,
    `Learner's answer: ${answer ? `"${answer}"` : "(left blank)"}`,
    teacher ? `The teacher marked the evidence in paragraph ${teacher.id}.` : "",
    `Teacher's note (Vietnamese, may help): ${question.explanationVi}`,
    "",
    "PASSAGE (paragraph id, label: text):",
    ...context.passage.map((paragraph) => `[${paragraph.id}] (${paragraph.label}) ${paragraph.text}`),
  ]
    .filter((line, index, lines) => line !== "" || lines[index - 1] !== "")
    .join("\n");
}
