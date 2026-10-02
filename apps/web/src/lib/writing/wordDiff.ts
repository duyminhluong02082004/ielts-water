/**
 * WRT-10 — which words of a rewritten sentence are new, compared with the
 * learner's original. A word-level longest-common-subsequence: small inputs
 * (one sentence each), so the quadratic table is fine.
 */

export type DiffSegment = { text: string; added: boolean };

const tokenize = (text: string) => text.split(/(\s+)/).filter(Boolean);
const comparable = (token: string) => token.toLowerCase().replace(/[^\p{L}\p{N}']/gu, "");

/** The rewritten sentence as segments, with words not in the original marked as added. */
export function diffAgainstOriginal(original: string, rewritten: string): DiffSegment[] {
  const before = tokenize(original).filter((token) => token.trim()).map(comparable);
  const after = tokenize(rewritten);
  const words = after.filter((token) => token.trim());
  const keys = words.map(comparable);

  // lcs[i][j] = longest common run of before[i..] and keys[j..]
  const lcs = Array.from({ length: before.length + 1 }, () => new Array<number>(keys.length + 1).fill(0));
  for (let i = before.length - 1; i >= 0; i -= 1) {
    for (let j = keys.length - 1; j >= 0; j -= 1) {
      lcs[i][j] = before[i] === keys[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const kept = new Set<number>();
  for (let i = 0, j = 0; i < before.length && j < keys.length; ) {
    if (before[i] === keys[j]) {
      kept.add(j);
      i += 1;
      j += 1;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) i += 1;
    else j += 1;
  }

  // Per token: a word is added when it is not in the common run; a space is
  // added only between two added words, so a highlight never ends in a space.
  const wordAdded = keys.map((key, index) => !kept.has(index) && key !== "");
  const flags: boolean[] = [];
  let wordIndex = 0;
  for (const token of after) {
    if (token.trim()) {
      flags.push(wordAdded[wordIndex]);
      wordIndex += 1;
    } else {
      flags.push(Boolean(wordAdded[wordIndex - 1] && wordAdded[wordIndex]));
    }
  }

  const segments: DiffSegment[] = [];
  after.forEach((token, index) => {
    const last = segments.at(-1);
    if (last && last.added === flags[index]) last.text += token;
    else segments.push({ text: token, added: flags[index] });
  });
  return segments;
}
