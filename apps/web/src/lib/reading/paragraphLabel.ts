// Canonical paragraph display label formatting — the single place that
// turns an authored ReadingParagraph.label ("1", "A", ...) into the string
// shown to the learner. The raw label is opaque here: never derive it from
// array position (index + 1), never parse it out of `id`, and never parse
// it out of `titleEn`/`titleVi`. A future passage may use non-sequential
// letters ("A, B, D") and this function must still just print what was
// authored, not recompute it.
export function formatParagraphLabel(label: string): string {
  return `Paragraph ${label}`;
}
