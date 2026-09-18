import type {
  WritingPrompt,
  WritingTask1Category,
  WritingTask2Category,
  WritingTableChart,
} from "../../types/writing.types";
import { WRITING_TASK_LIMITS } from "./prompts/shared";
import {
  formatProvenance,
  mayPublish,
  validateContentProvenance,
} from "../contentProvenance";

// Same contract as validateReadingLesson: errors are things that make the
// prompt wrong to ship, warnings are things a human should look at. Nothing
// here judges the English or the Vietnamese — that is a teacher's job (WRT-01
// §6 is explicit that the product does not assess prose). This checks that
// the authored data is internally consistent and complete enough for WRT-03
// and WRT-04 to render it.

export type WritingPromptValidationResult = {
  errors: string[];
  warnings: string[];
};

// WRT-01 §5.2 — the Task 1 categories that render from authored data.
export const MVP_TASK_1_CATEGORIES: readonly WritingTask1Category[] = [
  "LINE_GRAPH",
  "BAR_CHART",
  "TABLE",
];

export const ALL_TASK_2_CATEGORIES: readonly WritingTask2Category[] = [
  "OPINION",
  "DISCUSSION",
  "PROBLEM_SOLUTION",
  "ADVANTAGE_DISADVANTAGE",
  "TWO_PART",
];

const ID_PATTERN = /^wrt-t([12])-[a-z0-9]+(?:-[a-z0-9]+)*$/;

function validateTable(
  chart: WritingTableChart,
  errors: string[],
  warnings: string[],
) {
  const expectedCells = chart.columns.length - 1;

  chart.rows.forEach((row) => {
    if (row.cells.length !== expectedCells) {
      errors.push(
        `Table row "${row.label}" has ${row.cells.length} cell(s); the header declares ${expectedCells}.`,
      );
    }
  });

  // A "Change (%)" column is derived from two count columns. Recompute it so
  // the three can never disagree — a learner quoting a wrong percentage
  // because the author mistyped it is a content bug, not a learner error.
  // `columns` includes the row-label column; `cells` does not — so a column
  // index maps to a cell index one lower.
  const changeColumn = chart.columns.findIndex((column) => /%/.test(column));
  const changeIndex = changeColumn - 1;
  if (changeIndex >= 2) {
    chart.rows.forEach((row) => {
      const from = row.cells[changeIndex - 2];
      const to = row.cells[changeIndex - 1];
      const stated = row.cells[changeIndex];
      if (typeof from !== "number" || typeof to !== "number") return;
      const computed = Math.round(((to - from) / from) * 100);
      const parsed = Number.parseInt(String(stated).replace("+", ""), 10);
      if (Number.isNaN(parsed)) {
        warnings.push(
          `Table row "${row.label}": change column "${stated}" is not a number.`,
        );
      } else if (parsed !== computed) {
        errors.push(
          `Table row "${row.label}": stated change ${stated}% but ${from} → ${to} is ${computed}%.`,
        );
      }
    });
  }
}

export function validateWritingPrompt(
  prompt: WritingPrompt,
): WritingPromptValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // --- identity -----------------------------------------------------------

  const idMatch = ID_PATTERN.exec(prompt.id);
  if (!idMatch) {
    errors.push(
      `Prompt id "${prompt.id}" must look like wrt-t1-slug or wrt-t2-slug.`,
    );
  } else if (Number(idMatch[1]) !== prompt.task) {
    errors.push(
      `Prompt id "${prompt.id}" says Task ${idMatch[1]} but task is ${prompt.task}.`,
    );
  }

  if (!prompt.title.trim()) errors.push("Prompt title is missing.");
  if (prompt.examType !== "IELTS") errors.push("examType must be IELTS.");
  if (prompt.skill !== "WRITING") errors.push('skill must be "WRITING".');
  if (!prompt.source.trim()) {
    errors.push("source is missing — CNT-01 requires provenance per item.");
  }

  // CNT-01: the structured claim, and the two ways it can be wrong without
  // being empty.
  for (const problem of validateContentProvenance(prompt.provenance, "provenance")) {
    errors.push(`${problem.field}: ${problem.problem}`);
  }

  if (prompt.provenance) {
    // `source` is the displayed line and `provenance` is the claim behind it.
    // If they disagree, the credit shown to a learner is not the claim anyone
    // reviewed — so they must be derived, not typed twice.
    const derived = formatProvenance(prompt.provenance);
    if (prompt.source !== derived) {
      errors.push(
        `source does not match provenance: shown "${prompt.source}", claim reads "${derived}". Derive it with formatProvenance.`,
      );
    }

    // A PUBLISHED prompt whose origin nobody has established is the thing
    // CNT-01 exists to prevent. UNVERIFIED is allowed to exist; it is not
    // allowed to ship.
    if (prompt.status === "PUBLISHED" && !mayPublish(prompt.provenance)) {
      errors.push(
        "status is PUBLISHED but provenance is UNVERIFIED — establish the origin or unpublish it.",
      );
    }
  }

  // --- the prompt body ------------------------------------------------------

  if (!prompt.prompt.text.trim()) errors.push("Prompt text is missing.");
  if (!prompt.prompt.instruction.trim()) {
    errors.push("Prompt instruction line is missing.");
  }

  const limits = WRITING_TASK_LIMITS[prompt.task];
  if (prompt.prompt.minWords !== limits.minWords) {
    errors.push(
      `Task ${prompt.task} minWords must be ${limits.minWords}, got ${prompt.prompt.minWords}.`,
    );
  }
  if (prompt.prompt.recommendedMinutes !== limits.recommendedMinutes) {
    errors.push(
      `Task ${prompt.task} recommendedMinutes must be ${limits.recommendedMinutes}, got ${prompt.prompt.recommendedMinutes}.`,
    );
  }

  // --- guidance (WRT-01 §6.3) --------------------------------------------

  const { requirements, outline, keyIdeas, keyFeatures } = prompt.guidance;
  if (requirements.length === 0) {
    errors.push("guidance.requirements is empty — the task checklist is required.");
  }
  if (outline.length < 3) {
    errors.push(
      `guidance.outline has ${outline.length} step(s); an essay plan needs at least 3.`,
    );
  }
  if (keyIdeas.length < 2) {
    warnings.push(
      `guidance.keyIdeas has ${keyIdeas.length} item(s); two or more give a learner something to think with.`,
    );
  }

  // --- task-specific --------------------------------------------------------

  if (prompt.task === 1) {
    if (!keyFeatures || keyFeatures.length === 0) {
      errors.push(
        "Task 1 prompt has no guidance.keyFeatures — the Task 1 equivalent of the requirement checklist.",
      );
    }

    if (prompt.chart.kind !== prompt.category) {
      errors.push(
        `Task 1 category is ${prompt.category} but the chart is a ${prompt.chart.kind}.`,
      );
    }

    if (
      prompt.status === "PUBLISHED" &&
      !MVP_TASK_1_CATEGORIES.includes(prompt.category)
    ) {
      warnings.push(
        `Task 1 category ${prompt.category} is outside the MVP set (${MVP_TASK_1_CATEGORIES.join(", ")}) — WRT-03 will not render it yet.`,
      );
    }

    const chart = prompt.chart;
    if (chart.kind === "LINE_GRAPH") {
      chart.series.forEach((series) => {
        if (series.values.length !== chart.xLabels.length) {
          errors.push(
            `Line series "${series.label}" has ${series.values.length} value(s) for ${chart.xLabels.length} x-label(s).`,
          );
        }
      });
    } else if (chart.kind === "BAR_CHART") {
      chart.series.forEach((series) => {
        if (series.values.length !== chart.categories.length) {
          errors.push(
            `Bar series "${series.label}" has ${series.values.length} value(s) for ${chart.categories.length} categor(ies).`,
          );
        }
      });
    } else if (chart.kind === "TABLE") {
      validateTable(chart, errors, warnings);
    }
  } else {
    if (keyFeatures && keyFeatures.length > 0) {
      warnings.push(
        "Task 2 prompt carries guidance.keyFeatures; that field is for Task 1 data features.",
      );
    }

    const isAdvDis = prompt.category === "ADVANTAGE_DISADVANTAGE";
    if (isAdvDis && !prompt.variant) {
      errors.push(
        "ADVANTAGE_DISADVANTAGE prompt must declare variant OUTWEIGH or BOTH — the two wordings demand different answers (WRT-01 §5.1).",
      );
    }
    if (!isAdvDis && prompt.variant) {
      errors.push(
        `variant is only meaningful for ADVANTAGE_DISADVANTAGE, not ${prompt.category}.`,
      );
    }

    // The question text and the declared variant should agree. Lexical, so
    // a warning — but a mismatch here means the guidance will tell the
    // learner the wrong thing about whether a verdict is required.
    if (isAdvDis) {
      const asksOutweigh = /outweigh/i.test(prompt.prompt.text);
      if (asksOutweigh && prompt.variant !== "OUTWEIGH") {
        warnings.push(
          'Prompt text asks "outweigh" but variant is BOTH — the learner must give a verdict.',
        );
      }
      if (!asksOutweigh && prompt.variant === "OUTWEIGH") {
        warnings.push(
          'variant is OUTWEIGH but the prompt text never says "outweigh".',
        );
      }
    }
  }

  return { errors, warnings };
}

// Library-level checks — things no single prompt can know about itself.
export function validateWritingPromptLibrary(
  prompts: readonly WritingPrompt[],
): WritingPromptValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const seen = new Map<string, number>();
  prompts.forEach((prompt) => {
    seen.set(prompt.id, (seen.get(prompt.id) ?? 0) + 1);
  });
  seen.forEach((count, id) => {
    if (count > 1) errors.push(`Duplicate prompt id "${id}" (${count} times).`);
  });

  const published = prompts.filter((p) => p.status === "PUBLISHED");
  const task2 = published.filter((p) => p.task === 2);
  const task1 = published.filter((p) => p.task === 1);

  // WRT-01 §5.1: the MVP library covers every Task 2 category at least once.
  ALL_TASK_2_CATEGORIES.forEach((category) => {
    if (!task2.some((p) => p.category === category)) {
      warnings.push(`No published Task 2 prompt covers ${category}.`);
    }
  });

  // Both ADVANTAGE_DISADVANTAGE wordings should be met before the real test.
  (["OUTWEIGH", "BOTH"] as const).forEach((variant) => {
    if (
      !task2.some(
        (p) => p.category === "ADVANTAGE_DISADVANTAGE" && p.variant === variant,
      )
    ) {
      warnings.push(
        `No published ADVANTAGE_DISADVANTAGE prompt with variant ${variant}.`,
      );
    }
  });

  MVP_TASK_1_CATEGORIES.forEach((category) => {
    if (!task1.some((p) => p.category === category)) {
      warnings.push(`No published Task 1 prompt covers ${category}.`);
    }
  });

  // WRT-02's own sizing: ~4–6 Task 2, ~2–3 Task 1.
  if (task2.length < 4 || task2.length > 6) {
    warnings.push(
      `${task2.length} published Task 2 prompt(s); WRT-02 targets 4–6.`,
    );
  }
  if (task1.length < 2 || task1.length > 3) {
    warnings.push(
      `${task1.length} published Task 1 prompt(s); WRT-02 targets 2–3.`,
    );
  }

  return { errors, warnings };
}
