import { createHash } from "node:crypto";
import { z } from "zod";
import { AiError } from "../../ai/ai.types";
import { normalizeForMatch } from "../assessment/writing-assessment.rules";

/**
 * WRT-10 — pure rules for rewriting one sentence of a learner's essay at two
 * higher bands. No database, no provider.
 *
 *   the essay → the backend's own sentence split → one sentence (+ its
 *   paragraph and the prompt, for context) → two AI rewrites → every change
 *   must quote the original sentence and appear in the rewrite
 *
 * The learner's meaning is kept: a rewrite may say it better, not say
 * something else. Bands are targets the rewrite aims at, not a score.
 */

/** Bump when the prompt or output contract changes — earlier results are not reused. */
export const SENTENCE_UPGRADE_PROMPT_VERSION = "writing-sentence-upgrade-v1";

/** Shorter than this, a "sentence" is a heading or fragment: nothing to upgrade. */
export const MIN_WORDS_TO_UPGRADE = 5;

// ---- Sentences ----

export type EssaySentence = { index: number; paragraph: number; text: string; words: number };

// "e.g. Vietnam" is not two sentences.
const ABBREVIATIONS = new Set(["e.g", "i.e", "etc", "mr", "mrs", "ms", "dr", "prof", "vs", "approx", "no", "st"]);

/**
 * The essay as the review page shows it — paragraphs split on blank lines —
 * cut into sentences at ., ! or ? followed by a space and a capital, a digit
 * or an opening quote. Deterministic, so an index always means the same sentence.
 */
export function splitEssaySentences(essay: string): EssaySentence[] {
  const sentences: EssaySentence[] = [];
  essay
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .forEach((paragraph, paragraphIndex) => {
      let start = 0;
      const boundary = /([.!?]+["')\]]?)\s+(?=["'“‘(]?[A-Z0-9])/g;
      let match: RegExpExecArray | null;
      while ((match = boundary.exec(paragraph))) {
        const end = match.index + match[1].length;
        const lastWord = paragraph.slice(start, match.index).split(/\s+/).pop()?.toLowerCase().replace(/^[("'“‘]+/, "") ?? "";
        if (match[1] === "." && ABBREVIATIONS.has(lastWord)) continue;
        push(paragraph.slice(start, end), paragraphIndex);
        start = match.index + match[0].length;
      }
      push(paragraph.slice(start), paragraphIndex);
    });
  return sentences;

  function push(raw: string, paragraph: number) {
    const text = raw.replace(/\s+/g, " ").trim();
    if (!text) return;
    sentences.push({ index: sentences.length, paragraph, text, words: text.split(" ").length });
  }
}

export function sentenceHash(text: string): string {
  return createHash("sha256").update(normalizeForMatch(text)).digest("hex").slice(0, 32);
}

/**
 * The two bands to aim at, from the essay's AI-estimated band when there is
 * one: always above where the learner is, never above 9.
 */
export function targetBandsFor(estimatedBand: number | null): [number, number] {
  if (estimatedBand === null || estimatedBand < 6.5) return [7, 8];
  if (estimatedBand < 7.5) return [7.5, 8.5];
  return [8.5, 9];
}

// ---- Model output contract ----

export const CHANGE_KINDS = ["vocabulary", "grammar", "cohesion", "precision", "correction"] as const;

const ChangeOutput = z.object({
  kind: z.enum(CHANGE_KINDS),
  from: z.string().min(1).max(300),
  to: z.string().min(1).max(300),
  why: z.string().min(1).max(400),
});

const VersionOutput = z.object({
  sentence: z.string().min(1).max(1200),
  changes: z.array(ChangeOutput).min(1).max(6),
});

export const SentenceUpgradeOutputSchema = z.object({
  versions: z.array(VersionOutput).length(2),
  tip: z.string().min(1).max(500),
});
export type SentenceUpgradeOutput = z.infer<typeof SentenceUpgradeOutputSchema>;

export type SentenceChange = z.infer<typeof ChangeOutput>;

export type SentenceUpgradeResult = {
  original: string;
  versions: { targetBand: number; sentence: string; changes: SentenceChange[] }[];
  tip: string;
};

// ---- Checks ----

const VIETNAMESE_LETTER = /[ăâđêôơưàáạảãằắặẳẵầấậẩẫèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i;

const wordCount = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

/**
 * Accept a rewrite only if it is a rewrite of THIS sentence: different from
 * it, of a comparable length (said better, not padded into a paragraph), and
 * with changes that quote the original and appear in the new sentence.
 * Changes that do not are dropped; a version left with none is retried.
 */
export function validateSentenceUpgrade(output: SentenceUpgradeOutput, original: string, targets: [number, number]): SentenceUpgradeResult {
  const source = normalizeForMatch(original);
  const originalWords = wordCount(original);

  const versions = output.versions.map((version, index) => {
    const sentence = version.sentence.replace(/\s+/g, " ").trim();
    const rewritten = normalizeForMatch(sentence);
    if (rewritten === source) throw new AiError("MALFORMED_OUTPUT", `version ${index + 1} repeats the original sentence`);
    const words = wordCount(sentence);
    if (words > Math.max(originalWords * 2.2, originalWords + 14) || words < Math.ceil(originalWords * 0.5)) {
      throw new AiError("MALFORMED_OUTPUT", `version ${index + 1} is not a rewrite of the same sentence (${words} vs ${originalWords} words)`);
    }
    const changes = version.changes
      .map((change) => ({ ...change, from: change.from.trim(), to: change.to.trim(), why: change.why.trim() }))
      .filter((change) => {
        const from = normalizeForMatch(change.from);
        const to = normalizeForMatch(change.to);
        return from !== to && source.includes(from) && rewritten.includes(to);
      });
    if (changes.length === 0) throw new AiError("UNGROUNDED_OUTPUT", `version ${index + 1} has no change that quotes the original`);
    return { targetBand: targets[index], sentence, changes };
  });

  const explanations = [output.tip, ...versions.flatMap((version) => version.changes.map((change) => change.why))];
  const notVietnamese = explanations.filter((text) => !VIETNAMESE_LETTER.test(text)).length;
  if (notVietnamese * 3 > explanations.length) throw new AiError("MALFORMED_OUTPUT", "Explanations are not in Vietnamese");

  return { original, versions, tip: output.tip.trim() };
}

// ---- Prompt ----

export const SENTENCE_UPGRADE_SYSTEM = `You are an experienced IELTS Writing teacher helping a Vietnamese learner improve ONE sentence from their own essay.

Rewrite the sentence twice, aiming at the two target bands you are given (the first lower, the second higher), judged by the public IELTS Writing band descriptors for Lexical Resource and Grammatical Range & Accuracy, and Coherence & Cohesion where the sentence links ideas.

Rules:
- Keep the learner's meaning and position. Say it better; do not add new ideas, facts, figures or examples, and do not change what the sentence claims.
- Each version is ONE sentence that could replace the original in the same paragraph. Keep it a natural length — longer only where precision needs it.
- Fix every error in the original first. Then improve precision, collocation, and sentence structure. Prefer accurate, natural academic English over rare or showy words; a higher band is not more complicated for its own sake.
- The second version must be clearly stronger than the first, not just longer.
- "changes": the specific edits in that version. "from" must be copied EXACTLY from the original sentence (a word or phrase, character for character); "to" must be copied EXACTLY from your new sentence. "kind" is one of vocabulary, grammar, cohesion, precision, correction (correction = fixing an error). "why" explains in Vietnamese, briefly, why the change raises the band.
- "tip": one short, reusable lesson in Vietnamese that the learner can apply to other sentences.
- Write "why" and "tip" in Vietnamese; keep the English sentences and quotes in English.`;

export function buildSentenceUpgradePrompt(input: {
  task: 1 | 2;
  promptText: string;
  paragraph: string;
  sentence: string;
  targets: [number, number];
}): string {
  return [
    `IELTS Writing Task ${input.task}.`,
    "",
    "PROMPT the essay answers:",
    input.promptText,
    "",
    "The PARAGRAPH the sentence is in (context only — do not rewrite it):",
    input.paragraph,
    "",
    "The SENTENCE to rewrite:",
    input.sentence,
    "",
    `Target bands: version 1 → band ${input.targets[0]}, version 2 → band ${input.targets[1]}.`,
  ].join("\n");
}
