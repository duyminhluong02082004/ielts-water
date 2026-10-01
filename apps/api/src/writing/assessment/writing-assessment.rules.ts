import { z } from "zod";
import { AiError } from "../../ai/ai.types";

/**
 * Pure rules for AI assessment of a Writing essay — no database, no provider.
 *
 *   learner's essay + the real prompt (and Task 1 data) → AI criterion bands
 *   and feedback → checks against the essay → backend-computed task band
 *
 * The model scores the four criteria; it never picks the task band, never
 * counts words, and every correction it makes must quote the essay itself.
 */

/** Bump when the prompt or output contract changes — earlier results are not reused. */
export const WRITING_ASSESSMENT_PROMPT_VERSION = "writing-assessment-v1";

/** Below this many words there is not enough writing to assess against the criteria. */
export const MIN_WORDS_TO_ASSESS = 40;

// ---- Scoring (deterministic, never delegated to the model) ----

/** A criterion band on the IELTS scale: 0-9 in half bands. Snaps the model's number to the nearest half. */
export function toHalfBand(value: number): number {
  return Math.min(9, Math.max(0, Math.round(value * 2) / 2));
}

/**
 * Task band from the four criterion bands: their mean, rounded DOWN to the
 * half band (6.75 → 6.5). Rounding down is the conservative reading of how a
 * Writing task band is derived; this is an estimate, not an official score.
 */
export function taskBandFromCriteria(bands: [number, number, number, number]): number {
  const mean = bands.reduce((sum, band) => sum + band, 0) / bands.length;
  return Math.floor(mean * 2 + 1e-9) / 2;
}

/**
 * Overall Writing band from one Task 1 and one Task 2 band: Task 2 counts
 * twice as much as Task 1, rounded to the nearest half band (.25 and .75 go
 * up, as IELTS rounds band averages). Only meaningful for a pair of tasks
 * sat together; nothing in the product pairs tasks yet, so nothing shows it.
 */
export function overallWritingBand(task1Band: number, task2Band: number): number {
  const weighted = (task1Band + 2 * task2Band) / 3;
  return Math.floor(weighted * 2 + 0.5 + 1e-9) / 2;
}

// ---- Context ----

export type WritingTaskContext = {
  task: 1 | 2;
  category: string;
  variant: string | null;
  title: string;
  promptText: string;
  instruction: string;
  minimumWords: number;
  chart: unknown;
  requirements: string[];
  keyFeatures: string[];
};

/** The answer-affecting content of a prompt (CNT-02): what the essay is judged against. */
export function promptAffectingContent(context: WritingTaskContext): unknown {
  return {
    task: context.task,
    category: context.category,
    variant: context.variant,
    promptText: context.promptText,
    instruction: context.instruction,
    minimumWords: context.minimumWords,
    chart: context.chart ?? null,
  };
}

// ---- Model output contract ----

const CRITERION_KEYS = ["task", "coherence", "lexical", "grammar"] as const;
type CriterionKey = (typeof CRITERION_KEYS)[number];

const Text = z.string().min(1).max(600);

const CriterionOutput = z.object({
  band: z.number().min(0).max(9),
  strengths: z.array(Text).max(3),
  weaknesses: z.array(Text).max(4),
  improvements: z.array(Text).max(3),
});

export const CORRECTION_TYPES = ["grammar", "vocabulary", "spelling", "punctuation", "cohesion", "task"] as const;

export const WritingAssessmentOutputSchema = z.object({
  criteria: z.object({
    task: CriterionOutput,
    coherence: CriterionOutput,
    lexical: CriterionOutput,
    grammar: CriterionOutput,
  }),
  corrections: z
    .array(
      z.object({
        criterion: z.enum(CRITERION_KEYS),
        type: z.enum(CORRECTION_TYPES),
        original: z.string().min(2).max(400),
        correction: z.string().min(1).max(400),
        issue: z.string().min(1).max(200),
        explanation: z.string().min(1).max(500),
      }),
    )
    .max(15),
  priorityImprovements: z.array(Text).min(1).max(3),
  summary: z.string().min(1).max(800),
});
export type WritingAssessmentOutput = z.infer<typeof WritingAssessmentOutputSchema>;

// ---- Stored result (what the API returns) ----

export type CriterionResult = {
  band: number;
  strengths: string[];
  weaknesses: string[];
  improvements: string[];
};

export type LanguageCorrection = WritingAssessmentOutput["corrections"][number];

export type WritingAssessmentResult = {
  taskType: "TASK_1" | "TASK_2";
  category: string;
  wordCount: number;
  minimumWords: number;
  estimatedTaskBand: number;
  criteria: {
    /** Task Achievement (Task 1) or Task Response (Task 2). */
    taskAchievement?: CriterionResult;
    taskResponse?: CriterionResult;
    coherenceCohesion: CriterionResult;
    lexicalResource: CriterionResult;
    grammaticalRangeAccuracy: CriterionResult;
  };
  languageCorrections: LanguageCorrection[];
  priorityImprovements: string[];
  summary: string;
};

export type ValidatedAssessment = {
  result: WritingAssessmentResult;
  bands: { task: number; coherence: number; lexical: number; grammar: number; estimated: number };
};

// ---- Checks ----

const VIETNAMESE_LETTER = /[ăâđêôơưàáạảãằắặẳẵầấậẩẫèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i;

/** Case, whitespace and quote style differences do not matter; wording does. */
export function normalizeForMatch(text: string): string {
  return text
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * Accept the model's output only if its corrections quote the essay and its
 * explanations are in Vietnamese. Corrections that do not quote the essay are
 * dropped; if most of them do not, the whole output is retried.
 */
export function validateWritingAssessment(
  output: WritingAssessmentOutput,
  context: WritingTaskContext,
  essay: string,
  wordCount: number,
): ValidatedAssessment {
  const haystack = normalizeForMatch(essay);
  const grounded = output.corrections.filter((correction) => {
    const original = normalizeForMatch(correction.original);
    return original.length > 0 && haystack.includes(original) && original !== normalizeForMatch(correction.correction);
  });
  const dropped = output.corrections.length - grounded.length;
  if (output.corrections.length >= 2 && dropped * 2 > output.corrections.length) {
    throw new AiError("UNGROUNDED_OUTPUT", `${dropped} of ${output.corrections.length} corrections do not quote the essay`);
  }

  const vietnameseTexts = [
    output.summary,
    ...output.priorityImprovements,
    ...CRITERION_KEYS.flatMap((key) => [...output.criteria[key].weaknesses, ...output.criteria[key].improvements]),
    ...grounded.map((correction) => correction.explanation),
  ];
  const notVietnamese = vietnameseTexts.filter((text) => !VIETNAMESE_LETTER.test(text)).length;
  // A stray English phrase is fine; feedback mostly in English is retried.
  if (!VIETNAMESE_LETTER.test(output.summary) || notVietnamese * 3 > vietnameseTexts.length) {
    throw new AiError("MALFORMED_OUTPUT", "Feedback is not in Vietnamese");
  }

  const criterion = (key: CriterionKey): CriterionResult => ({
    band: toHalfBand(output.criteria[key].band),
    strengths: output.criteria[key].strengths.map((text) => text.trim()),
    weaknesses: output.criteria[key].weaknesses.map((text) => text.trim()),
    improvements: output.criteria[key].improvements.map((text) => text.trim()),
  });
  const task = criterion("task");
  const coherence = criterion("coherence");
  const lexical = criterion("lexical");
  const grammar = criterion("grammar");
  const estimated = taskBandFromCriteria([task.band, coherence.band, lexical.band, grammar.band]);

  return {
    bands: { task: task.band, coherence: coherence.band, lexical: lexical.band, grammar: grammar.band, estimated },
    result: {
      taskType: context.task === 1 ? "TASK_1" : "TASK_2",
      category: context.category,
      wordCount,
      minimumWords: context.minimumWords,
      estimatedTaskBand: estimated,
      criteria: {
        ...(context.task === 1 ? { taskAchievement: task } : { taskResponse: task }),
        coherenceCohesion: coherence,
        lexicalResource: lexical,
        grammaticalRangeAccuracy: grammar,
      },
      languageCorrections: grounded.map((correction) => ({
        ...correction,
        original: correction.original.trim(),
        correction: correction.correction.trim(),
        issue: correction.issue.trim(),
        explanation: correction.explanation.trim(),
      })),
      priorityImprovements: output.priorityImprovements.map((text) => text.trim()),
      summary: output.summary.trim(),
    },
  };
}

// ---- Prompt ----

const TASK1_KIND_GUIDANCE: Record<string, string> = {
  LINE_GRAPH: "Line graph: an overview of the main trends over time, key rises/falls/peaks, and comparisons between lines.",
  BAR_CHART: "Bar chart: an overview of the largest/smallest categories and the clearest contrasts between groups.",
  PIE_CHART: "Pie chart(s): an overview of the dominant and minor shares, and comparisons of proportions (and between charts if more than one).",
  TABLE: "Table: an overview of the most significant figures and patterns; selecting and comparing, not listing every number.",
  PROCESS: "Process diagram: an overview of the number of stages and start/end points; each stage in sequence, usually with passive forms.",
  MAP: "Map(s): an overview of the main changes; locations and developments described with accurate spatial language.",
  MIXED: "Mixed charts: an overview linking both visuals, and key features selected from each.",
};

const TASK2_CATEGORY_GUIDANCE: Record<string, string> = {
  OPINION: "Opinion essay: a clear position stated and kept throughout, with developed reasons.",
  DISCUSSION: "Discussion essay: both views discussed in balance, plus the writer's own opinion if the prompt asks for it.",
  ADVANTAGE_DISADVANTAGE: "Advantages/disadvantages essay: both sides covered; if the prompt asks whether one outweighs the other, a clear answer is required.",
  PROBLEM_SOLUTION: "Problem/solution essay: causes or problems explained and solutions that match them.",
  TWO_PART: "Two-part question: BOTH questions answered fully; missing one limits Task Response.",
};

export const WRITING_ASSESSMENT_SYSTEM = `You are an experienced IELTS Writing examiner giving feedback to a Vietnamese learner. Assess ONLY the essay you are given, against the four IELTS Writing criteria for its task, using the public IELTS band descriptors.

Criteria:
- "task": Task 1 = Task Achievement (covers the requirements, a clear overview, key features selected and compared, accurate data, relevant). Task 2 = Task Response (answers every part of the prompt, a clear position throughout, ideas extended and supported with explanation and examples, relevant).
- "coherence": Coherence & Cohesion (organisation, paragraphing, logical progression, referencing, linking). Do not reward a high number of linking words; mechanical or faulty linking lowers this band.
- "lexical": Lexical Resource (range, precision, appropriacy, collocation, repetition, spelling, word formation). Rare words used wrongly are not better than common words used well.
- "grammar": Grammatical Range & Accuracy (sentence variety, complex structures, accuracy, sentence boundaries, how much errors affect meaning).

Rules:
- Give each criterion a band from 0 to 9 in half bands. Judge each criterion separately; do not give the task band — it is calculated from yours.
- Do not reward length or rare vocabulary for their own sake. An essay under the minimum word count is penalised in the task criterion only. A memorised or off-topic essay is penalised in the task criterion.
- For Task 1, check the essay's figures against the DATA you are given; inaccurate data is a Task Achievement weakness.
- "corrections": up to 15 of the most important errors. "original" must be copied EXACTLY from the essay (a word, phrase or sentence, character for character). "correction" is the corrected version. "issue" names the problem briefly (e.g. "Subject-verb agreement"), "explanation" says why in Vietnamese.
- strengths, weaknesses and improvements must be specific to THIS essay — refer to what the learner actually wrote. Never write generic advice such as "improve your grammar" or "use better vocabulary".
- Write strengths, weaknesses, improvements, explanation, priorityImprovements and summary in Vietnamese. Keep quoted English (original, correction) in English.
- priorityImprovements: the 1-3 changes that would raise the band most.`;

export function buildWritingAssessmentPrompt(context: WritingTaskContext, essay: string, wordCount: number): string {
  const guidance = context.task === 1 ? TASK1_KIND_GUIDANCE[context.category] : TASK2_CATEGORY_GUIDANCE[context.category];
  const variant =
    context.category === "ADVANTAGE_DISADVANTAGE" && context.variant
      ? context.variant === "OUTWEIGH"
        ? "This prompt asks whether advantages outweigh disadvantages: a clear answer is required."
        : "This prompt asks for both advantages and disadvantages."
      : "";

  return [
    `IELTS Writing Task ${context.task} — ${context.category}${context.variant ? ` (${context.variant})` : ""}`,
    guidance ?? "",
    variant,
    "",
    "PROMPT:",
    context.promptText,
    context.instruction,
    context.task === 1 && context.chart ? `\nDATA (the exact figures shown to the learner, JSON):\n${JSON.stringify(context.chart)}` : "",
    context.requirements.length ? `\nWhat this prompt requires:\n${context.requirements.map((line) => `- ${line}`).join("\n")}` : "",
    context.task === 1 && context.keyFeatures.length ? `\nKey features an examiner expects:\n${context.keyFeatures.map((line) => `- ${line}`).join("\n")}` : "",
    "",
    `Word count (counted by the system): ${wordCount}. Minimum: ${context.minimumWords}.${wordCount < context.minimumWords ? " The essay is UNDER the minimum." : ""}`,
    "",
    "ESSAY:",
    essay.trim(),
  ]
    .filter((line, index, lines) => line !== "" || lines[index - 1] !== "")
    .join("\n");
}
