// Authoring shape for a seeded Writing task — one TS file per task under
// this directory, each exporting a single `SeedWritingTask`. Mirrors
// apps/web/src/types/writing.types.ts's WritingPrompt field-for-field (this
// is the seed-side counterpart of that type, not a competing shape), since
// apps/api cannot import from apps/web across the workspace boundary.
//
// Chart shapes (Task 1 only, opaque JSON in the database — the typed union
// lives on the web adapter):
//
//   LINE_GRAPH  { unit, xAxisLabel, yAxisLabel, xLabels: string[], series: {label, values:number[]}[] }
//   BAR_CHART   { unit, categoryAxisLabel, valueAxisLabel, categories: string[], series: {label, values:number[]}[] }
//   TABLE       { columns: string[], rows: {label, cells:(string|number)[]}[] }
//   PIE_CHART   { unit, slices: {label, value:number}[] }
//   PROCESS     { steps: {label, description}[] }
//   MAP         { beforeLabel, afterLabel, changes: {label, description}[] } -- structured
//               before/after comparison, not a rendered map image (WRT-01's
//               "chart is data, not an image" reasoning applies here too)
//   MIXED       { charts: (one of LINE_GRAPH/BAR_CHART/TABLE/PIE_CHART above)[] }

export type SeedWritingChart = Record<string, unknown> & { kind: string };

export type SeedWritingTask = {
  slug: string;
  title: string;
  task: 1 | 2;
  category: string;
  variant?: "OUTWEIGH" | "BOTH";
  topic: string;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  estimatedBand: string;

  promptText: string;
  instruction: string;
  minimumWords: number;
  recommendedMinutes: number;

  chart?: SeedWritingChart;
  requirements: string[];
  outline: string[];
  keyIdeas: string[];
  keyFeatures?: string[];

  // CNT-01 provenance — mirrors apps/web/src/data/contentProvenance.ts's
  // ContentProvenance exactly.
  origin: "ORIGINAL" | "ADAPTED" | "PUBLIC_DOMAIN" | "LICENSED" | "UNVERIFIED";
  author: string;
  sourceTitle?: string;
  sourceUrl?: string;
  licence?: string;
};
