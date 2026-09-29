import type { ExamType } from "./learning.types";
import type { ContentProvenance } from "../data/contentProvenance";

// Writing prompts are authored data, exactly as Reading lessons are — one
// object per prompt, flowing through a validator into reusable UI. The shape
// follows docs/product/wrt-01-writing-mvp-specification.md §7. Nothing here is
// a database schema: a prompt's `id` is a content reference (PLAT-02 §3.2),
// never a key, and a learner's submission is a LearningAttempt with
// skill "WRITING" and one ESSAY response — both already in learning.types.ts.

export type WritingTask = 1 | 2;

export type WritingPromptStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";

// The IELTS staples. Filters, not categories — see WRT-01 §5.3. Extended
// (WRT-10) with three more topics the wider question bank spans.
export type WritingTopic =
  | "Education"
  | "Environment"
  | "Technology"
  | "Health"
  | "Society"
  | "Work"
  | "Cities"
  | "Tourism"
  | "Government"
  | "Family";

// WRT-01 §5.1. Every Task 2 prompt carries exactly one. The category is not
// decoration: it selects which self-check questions the Review shows and
// which structure outline the prompt ships with.
export type WritingTask2Category =
  | "OPINION"
  | "DISCUSSION"
  | "PROBLEM_SOLUTION"
  | "ADVANTAGE_DISADVANTAGE"
  | "TWO_PART";

// WRT-01 §5.2. Only LINE_GRAPH, BAR_CHART and TABLE are in the MVP — the
// three that render from authored data. The rest exist in the type so a
// later batch adds prompts, not categories.
export type WritingTask1Category =
  | "LINE_GRAPH"
  | "BAR_CHART"
  | "TABLE"
  | "PIE_CHART"
  | "PROCESS"
  | "MAP"
  | "MIXED";

// "Do the advantages outweigh the disadvantages?" demands a verdict;
// "What are the advantages and disadvantages?" does not. Same category,
// different full answer — so the prompt says which (WRT-01 §5.1).
export type WritingAdvantageDisadvantageVariant = "OUTWEIGH" | "BOTH";

// The four public IELTS criteria. Task 1 uses TASK_ACHIEVEMENT, Task 2 uses
// TASK_RESPONSE; the other three are shared.
export type WritingCriterionId =
  | "TASK_ACHIEVEMENT"
  | "TASK_RESPONSE"
  | "COHERENCE_COHESION"
  | "LEXICAL_RESOURCE"
  | "GRAMMATICAL_RANGE_ACCURACY";

// ---------------------------------------------------------------------------
// Charts are data, not images (WRT-01 §5.2). A Task 1 prompt declares its
// series and the workspace renders the chart, so the chart can never drift
// from the prompt text and there is no image to license.
// ---------------------------------------------------------------------------

export type WritingChartSeries = {
  label: string;
  values: number[];
};

export type WritingLineGraphChart = {
  kind: "LINE_GRAPH";
  unit: string;
  xAxisLabel: string;
  yAxisLabel: string;
  xLabels: string[];
  series: WritingChartSeries[];
};

export type WritingBarChart = {
  kind: "BAR_CHART";
  unit: string;
  categoryAxisLabel: string;
  valueAxisLabel: string;
  categories: string[];
  series: WritingChartSeries[];
};

export type WritingTableRow = {
  label: string;
  cells: (string | number)[];
};

export type WritingTableChart = {
  kind: "TABLE";
  columns: string[];
  rows: WritingTableRow[];
};

export type WritingPieSlice = {
  label: string;
  value: number;
};

export type WritingPieChart = {
  kind: "PIE_CHART";
  unit: string;
  slices: WritingPieSlice[];
};

export type WritingProcessStep = {
  label: string;
  description: string;
};

export type WritingProcessChart = {
  kind: "PROCESS";
  steps: WritingProcessStep[];
};

// No real cartographic rendering — a "map" prompt is authored as a
// structured before/after comparison instead (WRT-01's own reasoning for
// charts-as-data applies here too: the description must never drift from
// what the learner is asked to summarise).
export type WritingMapChange = {
  label: string;
  description: string;
};

export type WritingMapChart = {
  kind: "MAP";
  beforeLabel: string;
  afterLabel: string;
  changes: WritingMapChange[];
};

export type WritingMixedSubChart =
  | WritingLineGraphChart
  | WritingBarChart
  | WritingTableChart
  | WritingPieChart;

export type WritingMixedChart = {
  kind: "MIXED";
  charts: WritingMixedSubChart[];
};

export type WritingChart =
  | WritingLineGraphChart
  | WritingBarChart
  | WritingTableChart
  | WritingPieChart
  | WritingProcessChart
  | WritingMapChart
  | WritingMixedChart;

// ---------------------------------------------------------------------------
// The prompt itself
// ---------------------------------------------------------------------------

export type WritingPromptBody = {
  // The question, verbatim, in English — what the learner sees.
  text: string;
  // The standard IELTS instruction line for that task.
  instruction: string;
  minWords: number;
  recommendedMinutes: number;
};

// WRT-01 §6.3 — the prompt-specific layer of the rubric framework. All
// learner-facing, all Vietnamese. This is guidance for reading one's own
// essay against, never a scoring key.
export type WritingPromptGuidance = {
  // What this specific prompt demands, derived from its category. A TWO_PART
  // prompt lists both questions; a DISCUSSION prompt lists view A, view B,
  // your view; an ADVANTAGE_DISADVANTAGE prompt says whether a verdict is
  // required.
  requirements: string[];
  // A paragraph plan by *function*, not content — replaces the model essay.
  outline: string[];
  // Angles a strong answer might take. Deliberately incomplete, so the
  // learner still has to think.
  keyIdeas: string[];
  // Task 1 only — the two or three things in the data an examiner expects
  // to be mentioned. The Task 1 equivalent of "did you answer both parts".
  keyFeatures?: string[];
};

type WritingPromptBase = {
  id: string;
  title: string;
  examType: ExamType;
  skill: "WRITING";
  status: WritingPromptStatus;
  topic: WritingTopic;
  // Expressed as a band range, exactly as Reading lessons do.
  difficulty: string;
  /**
   * Human-readable attribution, shown wherever a prompt is credited.
   * Derived from `provenance` by `formatProvenance` rather than typed by
   * hand, so the displayed line and the structured claim cannot disagree.
   */
  source: string;
  /**
   * CNT-01's structured provenance claim. `source` says it in a sentence;
   * this says it in a form a validator can check and a release gate can
   * refuse. Writing is the first content type to carry it — see
   * docs/product/cnt-01-content-authoring-and-provenance.md §5 for the
   * Reading and Listening handoff.
   */
  provenance: ContentProvenance;
  prompt: WritingPromptBody;
  guidance: WritingPromptGuidance;
};

export type WritingTask1Prompt = WritingPromptBase & {
  task: 1;
  category: WritingTask1Category;
  chart: WritingChart;
};

export type WritingTask2Prompt = WritingPromptBase & {
  task: 2;
  category: WritingTask2Category;
  variant?: WritingAdvantageDisadvantageVariant;
};

export type WritingPrompt = WritingTask1Prompt | WritingTask2Prompt;

// ---------------------------------------------------------------------------
// WRT-01 §6.2 — the generic layer of the rubric framework, shipped once per
// task type and shared by every prompt of that task. A lens the learner reads
// their own essay through; never a scale. See §6.4 for what it never does.
// ---------------------------------------------------------------------------

export type WritingCriterionFramework = {
  id: WritingCriterionId;
  name: string;
  nameVi: string;
  // What examiners look for, in plain Vietnamese a Band 6 learner can act
  // on — not the official descriptor text.
  examinerLooksFor: string;
  // 3–5 questions answerable yes/no by re-reading one's own essay. The
  // working core of the framework.
  selfCheckQuestions: string[];
  // What separates a 5 from a 6 from a 7, as observable features of the
  // essay. Tells the learner what "higher" looks like; never where they are.
  bandDistinctions: string;
};

export type WritingRubricFramework = {
  task: WritingTask;
  criteria: WritingCriterionFramework[];
};
