// Live word count for the Writing workspace. Pure — no React, no DOM — so
// WRT-05's objective signals can reuse it unchanged.
//
// Counts whitespace-separated tokens that contain at least one letter or
// digit. That matches how IELTS examiners count closely enough for a
// practice tool: "well-known" is one word, "2023" is one word, "don't" is
// one word, and a stray "—" or "..." on its own is not a word. It is shown
// to the learner as a fact ("Bạn viết 231 từ"), never as a verdict
// (WRT-01 §6.4).

const TOKEN_HAS_CONTENT = /[\p{L}\p{N}]/u;

export function countWords(text: string): number {
  if (!text) return 0;

  let count = 0;
  for (const token of text.split(/\s+/)) {
    if (TOKEN_HAS_CONTENT.test(token)) count += 1;
  }
  return count;
}

// Paragraphs are runs of text separated by one or more blank lines — the
// only structural signal a plain textarea gives. Also a WRT-05 signal.
export function countParagraphs(text: string): number {
  return text
    .split(/\n\s*\n/)
    .filter((block) => block.trim().length > 0).length;
}
