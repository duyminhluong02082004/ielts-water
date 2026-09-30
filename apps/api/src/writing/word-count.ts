// Mirrors apps/web/src/lib/writing/wordCount.ts's countWords exactly — apps/api
// cannot import from apps/web, so this is a deliberate, small, pure-function
// duplication rather than a cross-app dependency. Counts whitespace-separated
// tokens that contain at least one letter or digit. Shared by Writing's own
// progress and the cross-skill Progress module, so the API has one count.
const TOKEN_HAS_CONTENT = /[\p{L}\p{N}]/u;

export function countWords(text: string): number {
  if (!text) return 0;

  let count = 0;
  for (const token of text.split(/\s+/)) {
    if (TOKEN_HAS_CONTENT.test(token)) count += 1;
  }
  return count;
}
