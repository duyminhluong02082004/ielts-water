// Verifies the Writing prompt library (WRT-02) end to end.
//
//   cd apps/web && npx tsx scripts/verify-writing-library.ts
//
// Not wired into CI yet, on purpose: CI changes are held until BE-01's
// workspace-root work lands, to avoid two people editing ci.yml at once.
// Until then this is the evidence behind the WRT-02 backlog entry, runnable
// by anyone. When CI is widened, add it as a step after Typecheck.
//
// Five groups. The fourth is the one that matters most: it feeds the
// validator deliberately broken prompts and asserts that each break is
// caught by the intended check. A validator that is only ever run on correct
// data has never been shown to catch anything — the first run of this group
// found an off-by-one that had silently disabled the table recompute.
//
// What this cannot do, and does not claim to: judge the English prompts or
// the Vietnamese guidance. Two factual errors in Task 1 key features shipped
// past every check here and were caught by a human reading the data
// against the prose. That read is part of the definition of done. Group 5
// was added afterwards: it pins the specific numeric claims the key features
// make to the chart data, so those two cannot regress silently — but it only
// knows about the claims someone already thought to encode.

import { writingPrompts } from "../src/data/writing/writing-prompts";
import {
  validateWritingPrompt,
  validateWritingPromptLibrary,
} from "../src/data/writing/validateWritingPrompt";
import {
  TASK_1_RUBRIC,
  TASK_2_RUBRIC,
} from "../src/data/writing/writingRubricFramework";
import type {
  WritingBarChart,
  WritingLineGraphChart,
  WritingPrompt,
  WritingTableChart,
  WritingTask1Prompt,
  WritingTask2Prompt,
} from "../src/types/writing.types";

let pass = 0;
let fail = 0;

function check(name: string, ok: boolean, detail = "") {
  if (ok) {
    pass += 1;
    console.log(`  ok    ${name}`);
  } else {
    fail += 1;
    console.log(`  FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function find<T extends WritingPrompt>(
  predicate: (p: WritingPrompt) => boolean,
): T {
  const found = writingPrompts.find(predicate);
  if (!found) throw new Error("fixture prompt missing");
  return found as T;
}

// --- 1. every real prompt validates clean ----------------------------------

console.log("1. Every published prompt: 0 errors");
for (const prompt of writingPrompts) {
  const result = validateWritingPrompt(prompt);
  check(prompt.id, result.errors.length === 0, result.errors.join(" | "));
  for (const warning of result.warnings) console.log(`        warn: ${warning}`);
}

// --- 2. the library as a whole ----------------------------------------------

console.log("\n2. Library: 0 errors, 0 warnings");
const library = validateWritingPromptLibrary(writingPrompts);
check("no errors", library.errors.length === 0, library.errors.join(" | "));
check("no warnings", library.warnings.length === 0, library.warnings.join(" | "));
console.log(
  `        ${writingPrompts.filter((p) => p.task === 2).length} Task 2, ${writingPrompts.filter((p) => p.task === 1).length} Task 1`,
);

// --- 3. rubric framework shape and tone --------------------------------------

console.log("\n3. Rubric framework");
check("Task 2 has 4 criteria", TASK_2_RUBRIC.criteria.length === 4);
check("Task 2 leads with TASK_RESPONSE", TASK_2_RUBRIC.criteria[0].id === "TASK_RESPONSE");
check("Task 1 has 4 criteria", TASK_1_RUBRIC.criteria.length === 4);
check("Task 1 leads with TASK_ACHIEVEMENT", TASK_1_RUBRIC.criteria[0].id === "TASK_ACHIEVEMENT");

// WRT-01 §6.4: questions ask, they do not judge. A lexical guard, not a
// substitute for reading them.
const VERDICT_WORDS = /thất bại|kém|sai rồi|yếu/;
for (const rubric of [TASK_1_RUBRIC, TASK_2_RUBRIC]) {
  for (const criterion of rubric.criteria) {
    const count = criterion.selfCheckQuestions.length;
    check(`T${rubric.task} ${criterion.id}: ${count} self-check questions (3–5)`, count >= 3 && count <= 5);
    const prose = [criterion.examinerLooksFor, ...criterion.selfCheckQuestions].join(" ");
    check(`T${rubric.task} ${criterion.id}: no verdict language`, !VERDICT_WORDS.test(prose));
  }
}

// --- 4. the validator catches what it is for ---------------------------------

console.log("\n4. Mutation cases: each break is caught by the intended check");

const advDis = find<WritingTask2Prompt>(
  (p) => p.task === 2 && p.category === "ADVANTAGE_DISADVANTAGE",
);
const opinion = find<WritingTask2Prompt>((p) => p.task === 2 && p.category === "OPINION");
const table = find<WritingTask1Prompt>((p) => p.task === 1 && p.category === "TABLE");
const line = find<WritingTask1Prompt>((p) => p.task === 1 && p.category === "LINE_GRAPH");

// Narrow the chart union once, so mutation fixtures below can spread a
// concrete chart type instead of the union (which tsc rightly rejects).
function tableChartOf(p: WritingTask1Prompt): WritingTableChart {
  if (p.chart.kind !== "TABLE") throw new Error(`${p.id} is not a TABLE prompt`);
  return p.chart;
}
function lineChartOf(p: WritingTask1Prompt): WritingLineGraphChart {
  if (p.chart.kind !== "LINE_GRAPH") throw new Error(`${p.id} is not a LINE_GRAPH prompt`);
  return p.chart;
}
function barChartOf(p: WritingTask1Prompt): WritingBarChart {
  if (p.chart.kind !== "BAR_CHART") throw new Error(`${p.id} is not a BAR_CHART prompt`);
  return p.chart;
}
const tableChart = tableChartOf(table);
const lineChart = lineChartOf(line);

const errorsOf = (p: WritingPrompt) => validateWritingPrompt(p).errors;
const warningsOf = (p: WritingPrompt) => validateWritingPrompt(p).warnings;

check(
  "A/D prompt without variant → error",
  errorsOf({ ...advDis, variant: undefined }).some((e) => /variant/.test(e)),
);
check(
  "Task 2 with minWords 150 → error",
  errorsOf({ ...advDis, prompt: { ...advDis.prompt, minWords: 150 } }).some((e) => /minWords/.test(e)),
);
check(
  "id says t1 but task is 2 → error",
  errorsOf({ ...advDis, id: "wrt-t1-wrong" }).some((e) => /says Task 1/.test(e)),
);
check(
  "OPINION carrying a variant → error",
  errorsOf({ ...opinion, variant: "BOTH" }).some((e) => /only meaningful/.test(e)),
);
check(
  "A/D text says outweigh but variant BOTH → warning",
  warningsOf({ ...advDis, variant: "BOTH", prompt: { ...advDis.prompt, text: "Do the advantages outweigh the disadvantages?" } })
    .some((w) => /outweigh/.test(w)),
);
check(
  "table % column wrong (100→150 stated +99) → error",
  errorsOf({ ...table, chart: { ...tableChart, rows: [{ label: "X", cells: [100, 150, "+99"] }] } })
    .some((e) => /stated change/.test(e)),
);
check(
  "table row with wrong cell count → error",
  errorsOf({ ...table, chart: { ...tableChart, rows: [{ label: "X", cells: [1, 2] }] } })
    .some((e) => /cell\(s\)/.test(e)),
);
check(
  "line series with 2 values for 4 labels → error",
  errorsOf({ ...line, chart: { ...lineChart, series: [{ label: "X", values: [1, 2] }] } })
    .some((e) => /x-label/.test(e)),
);
check(
  "Task 1 without keyFeatures → error",
  errorsOf({ ...line, guidance: { ...line.guidance, keyFeatures: [] } }).some((e) => /keyFeatures/.test(e)),
);
check(
  "category BAR_CHART with a LINE_GRAPH chart → error",
  errorsOf({ ...line, category: "BAR_CHART" }).some((e) => /chart is a/.test(e)),
);
check(
  "outline with 2 steps → error",
  errorsOf({ ...opinion, guidance: { ...opinion.guidance, outline: ["a", "b"] } }).some((e) => /outline/.test(e)),
);
check(
  "duplicate id in library → error",
  validateWritingPromptLibrary([...writingPrompts, writingPrompts[0]]).errors.some((e) => /Duplicate/.test(e)),
);
check(
  "library missing TWO_PART → warning",
  validateWritingPromptLibrary(writingPrompts.filter((p) => p.category !== "TWO_PART")).warnings.some((w) => /TWO_PART/.test(w)),
);
check(
  "library missing A/D BOTH variant → warning",
  validateWritingPromptLibrary(writingPrompts.filter((p) => !(p.task === 2 && p.variant === "BOTH"))).warnings.some((w) => /variant BOTH/.test(w)),
);

// --- 5. Task 1 key features against the data they describe ------------------
// Added after two factual errors shipped. These are the specific numeric
// claims the key features make, recomputed from the chart. If a prompt's
// data changes, this fails until the prose is re-read.

console.log("\n5. Task 1 key features agree with the chart data");
{
  const bar = find<WritingTask1Prompt>((p) => p.task === 1 && p.category === "BAR_CHART");
  const barChart = barChartOf(bar);
  {
    const [young, older] = barChart.series.map((s) => s.values);
    const gaps = young.map((v, i) => Math.abs(v - older[i]));
    const cats = barChart.categories;
    const smallestGap = cats[gaps.indexOf(Math.min(...gaps))];
    const lowestYoung = cats[young.indexOf(Math.min(...young))];
    const lowestOlder = cats[older.indexOf(Math.min(...older))];
    check("bar: sport has the smallest gap", /Sport/.test(smallestGap));
    check("bar: lowest activity differs by group (reading vs sport)", /Reading/.test(lowestYoung) && /Sport/.test(lowestOlder));
    check("bar: key features do not claim sport is lowest for both", !bar.guidance.keyFeatures?.some((f) => /ít thời gian nhất và gần bằng nhau/.test(f)));
  }
}
{
  {
    const rows = tableChart.rows.map((r) => ({ label: r.label, from: Number(r.cells[0]), to: Number(r.cells[1]) }));
    const byAbs = [...rows].sort((a, b) => (b.to - b.from) - (a.to - a.from));
    const byTotal = [...rows].sort((a, b) => b.to - a.to);
    check("table: Canada has the largest absolute increase", byAbs[0].label === "Canada");
    check("table: Australia has the highest 2023 total", byTotal[0].label === "Australia");
    check("table: key features name Canada for absolute increase", table.guidance.keyFeatures?.some((f) => /Canada cũng tăng nhiều nhất về số tuyệt đối/.test(f)) ?? false);
    check("table: key features no longer credit Australia with the largest increase", !table.guidance.keyFeatures?.some((f) => /Australia tăng nhiều nhất/.test(f)));
  }
}
{
  {
    const series = lineChart.series;
    const first = series.map((s) => s.values[0]);
    const last = series.map((s) => s.values.at(-1) ?? 0);
    check("line: every series rises monotonically", series.every((s) => s.values.every((v, i) => i === 0 || v > s.values[i - 1])));
    check("line: gap narrows from 60 to 22", Math.max(...first) - Math.min(...first) === 60 && Math.max(...last) - Math.min(...last) === 22);
    const oldest = series.find((s) => /65/.test(s.label));
    check("line: 65+ more than quadruples and stays lowest", !!oldest && oldest.values[3] / oldest.values[0] > 4 && oldest.values.every((v, i) => v === Math.min(...series.map((s) => s.values[i]))));
  }
}

console.log(`\n${pass} pass, ${fail} fail`);
if (fail > 0) process.exit(1);
