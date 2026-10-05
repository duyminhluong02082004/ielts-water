import { z } from "zod";
import { AiError } from "../../ai/ai.types";
import type { ReadingParagraph, ReadingQuestion } from "../reading-content";
import { normalizeForQuote, teacherEvidenceParagraph, withParagraphLabels, type ReadingQuestionContext } from "../explanations/reading-explanation.rules";

/**
 * RD-23 — pure rules for a Reading question's paraphrase map: which words of
 * the question say, in other words, what which words of the passage say.
 *
 *   question (+ the option text that is the answer) + its passage + the
 *   answer key → AI pairs → each pair must quote the question side and the
 *   passage, and stay consistent with the key
 *
 * It is the skill IELTS Reading tests most: finding the passage's version of
 * the question. Shared by every learner — it depends on the content only.
 */

/** Bump when the prompt or output contract changes — earlier maps are not reused. */
export const PARAPHRASE_MAP_PROMPT_VERSION = "reading-paraphrase-map-v1";

export const RELATIONS = ["same_meaning", "synonym", "opposite", "broader_narrower", "not_stated"] as const;
export type ParaphraseRelation = (typeof RELATIONS)[number];

// ---- The question's own words ----

const VERDICT_TYPES = new Set(["TRUE_FALSE_NOT_GIVEN", "YES_NO_NOT_GIVEN"]);

/**
 * What the learner reads as "the question": its text, plus — where the answer
 * is an option — that option's words (a heading, a feature, an MCQ choice).
 * TRUE/FALSE/NOT GIVEN options are verdicts, not wording, so they are left out.
 */
export function questionSide(question: ReadingQuestion): string[] {
  const sides = [question.questionText];
  if (VERDICT_TYPES.has(question.questionType)) return sides;
  const key = question.correctAnswer.trim().toLowerCase();
  const group = question.groupOptions.find((option) => option.value.trim().toLowerCase() === key);
  if (group) sides.push(group.label);
  const option = question.options.find((text) => {
    const lower = text.trim().toLowerCase();
    return lower === key || lower.startsWith(`${key} `) || lower.startsWith(`${key}.`) || lower.startsWith(`${key})`);
  });
  if (option && option.trim().toLowerCase() !== key) sides.push(option);
  return sides;
}

// ---- Model output contract ----

const PairOutput = z.object({
  question: z.string().min(1).max(200),
  passage: z.string().min(1).max(300),
  relation: z.enum(RELATIONS),
  note: z.string().min(1).max(300),
});

export const ParaphraseMapOutputSchema = z.object({
  paragraph: z.string().min(1).max(40),
  pairs: z.array(PairOutput).min(1).max(5),
  takeaway: z.string().min(1).max(400),
});
export type ParaphraseMapOutput = z.infer<typeof ParaphraseMapOutputSchema>;

export type ParaphraseMapResult = {
  paragraphId: string;
  paragraphLabel: string;
  pairs: { question: string; passage: string; relation: ParaphraseRelation; note: string }[];
  takeaway: string;
};

// ---- Checks ----

const VIETNAMESE_LETTER = /[ăâđêôơưàáạảãằắặẳẵầấậẩẫèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i;

const containsWords = (haystack: string, needle: string) => needle.length > 0 && ` ${haystack} `.includes(` ${needle} `);

/** The phrase as the paragraph prints it, so the page can highlight it by plain text search. */
function exactSlice(text: string, phrase: string): string {
  const start = text.toLowerCase().indexOf(phrase.toLowerCase());
  return start >= 0 ? text.slice(start, start + phrase.length) : phrase.trim();
}

/**
 * The paragraph a map names: by id, by label ("A", "3"), or by the short form
 * of a prefixed id ("p3" for "expertise-p3") when exactly one paragraph has it.
 */
export function findParagraph(reference: string, passage: ReadingParagraph[]): ReadingParagraph | null {
  const ref = reference.trim().replace(/^(paragraph|đoạn)\s+/i, "");
  const exact = passage.find((paragraph) => paragraph.id === ref) ?? passage.find((paragraph) => paragraph.label.toLowerCase() === ref.toLowerCase());
  if (exact) return exact;
  const suffixed = passage.filter((paragraph) => paragraph.id.endsWith(`-${ref}`));
  return suffixed.length === 1 ? suffixed[0] : null;
}

/**
 * Accept a map only if it is grounded: the paragraph exists (and is the one
 * the teacher marked, when there is one), every pair's question phrase is in
 * the question and its passage phrase is in that paragraph. Pairs that are
 * not are dropped; a map left with none is retried. "opposite" can only
 * explain a FALSE/NO; notes must be Vietnamese.
 */
export function validateParaphraseMap(output: ParaphraseMapOutput, context: ReadingQuestionContext): ParaphraseMapResult {
  const paragraph = findParagraph(output.paragraph, context.passage);
  if (!paragraph) throw new AiError("UNGROUNDED_OUTPUT", "The map names a paragraph that is not in the passage");
  const teacher = teacherEvidenceParagraph(context);
  if (teacher && teacher.id !== paragraph.id) throw new AiError("UNGROUNDED_OUTPUT", "The map is not in the paragraph the teacher marked");

  const questionText = normalizeForQuote(questionSide(context.question).join(" "));
  const paragraphText = normalizeForQuote(paragraph.text);
  const key = context.question.correctAnswer.trim().toUpperCase();
  const pairs = output.pairs
    .filter((pair) => containsWords(questionText, normalizeForQuote(pair.question)))
    .filter((pair) => pair.relation === "not_stated" || containsWords(paragraphText, normalizeForQuote(pair.passage)))
    .filter((pair) => pair.relation !== "opposite" || key === "FALSE" || key === "NO" || !VERDICT_TYPES.has(context.question.questionType))
    .map((pair) => ({
      question: pair.question.trim(),
      passage: pair.relation === "not_stated" && !containsWords(paragraphText, normalizeForQuote(pair.passage)) ? "" : exactSlice(paragraph.text, pair.passage.trim()),
      relation: pair.relation,
      note: withParagraphLabels(pair.note.trim(), context.passage),
    }));
  if (pairs.length === 0) throw new AiError("UNGROUNDED_OUTPUT", "No pair quotes both the question and the passage");

  const notes = [output.takeaway, ...pairs.map((pair) => pair.note)];
  if (notes.filter((note) => !VIETNAMESE_LETTER.test(note)).length * 3 > notes.length) {
    throw new AiError("MALFORMED_OUTPUT", "Notes are not in Vietnamese");
  }

  return {
    paragraphId: paragraph.id,
    paragraphLabel: paragraph.label,
    pairs,
    takeaway: withParagraphLabels(output.takeaway.trim(), context.passage),
  };
}

// ---- Prompt ----

export const PARAPHRASE_MAP_SYSTEM = `You are an experienced IELTS Reading teacher. For ONE question, show a Vietnamese learner how the question's words correspond to the passage's words — the paraphrase they must recognise to find and check the answer.

Rules:
- Use ONLY the passage given. "paragraph" is the id of the paragraph the answer is in (from the list, e.g. "p3").
- "pairs": 1 to 5 pairs, most important first. "question" must be copied EXACTLY from the QUESTION WORDS (a word or short phrase). "passage" must be copied EXACTLY from that paragraph (a word or short phrase). Never invent or reword inside a quote.
- "relation":
  - "same_meaning": a phrase said in other words;
  - "synonym": a single word replaced by a word of the same meaning;
  - "opposite": the passage says the opposite or contradicts it (this is what makes a statement FALSE / NO);
  - "broader_narrower": one side is more general or more specific than the other (often a trap);
  - "not_stated": the passage mentions the topic but not this detail (this is what makes a statement NOT GIVEN). For this relation, "passage" is the closest related words in the paragraph.
- Be consistent with the ANSWER KEY: never pair words in a way that suggests a different answer.
- "note": one short sentence in Vietnamese explaining the link. "takeaway": one sentence in Vietnamese on how this paraphrase leads to the answer.
- Write "note" and "takeaway" in Vietnamese; keep the quoted English as it is.`;

export function buildParaphraseMapPrompt(context: ReadingQuestionContext): string {
  const { question } = context;
  const teacher = teacherEvidenceParagraph(context);
  return [
    `Lesson: ${context.lessonTitle} — Question ${question.questionNumber}`,
    `Question type: ${question.questionType}`,
    question.groupInstruction ? `Instructions: ${question.groupInstruction}` : "",
    "QUESTION WORDS:",
    ...questionSide(question).map((side) => `- ${side}`),
    `ANSWER KEY: ${question.correctAnswer}`,
    teacher ? `The teacher marked the evidence in paragraph ${teacher.id}.` : "",
    question.evidenceText ? `Teacher's evidence: ${question.evidenceText}` : "",
    "",
    "PASSAGE (paragraph id, label: text):",
    ...context.passage.map((paragraph) => `[${paragraph.id}] (${paragraph.label}) ${paragraph.text}`),
  ]
    .filter((line, index, lines) => line !== "" || lines[index - 1] !== "")
    .join("\n");
}
