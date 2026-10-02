/**
 * VOC-11 — did the learner use a word they are learning? Pure: the
 * learner's own text (an essay, or the transcripts of their spoken answers)
 * and their saved terms in, the terms they used out.
 *
 * Forms are matched loosely enough to count real use — "decline" is used in
 * "declined", "declines", "declining"; "study" in "studies", "studied" — and
 * strictly enough not to count a different word: whole words only, so
 * "rapid" is not found in "rapidity". A multi-word term inflects on its
 * last word only ("high income" → "high incomes"), so "carry out" is not
 * found in "carrying out" — a known, accepted gap.
 *
 * apps/web/src/lib/vocabulary/wordUse.ts copies the matching to tick words
 * off live in the editor; change both together.
 */

export type UsedTerm = { term: string; excerpt: string };

const EXCERPT_RADIUS = 48;

export function findUsedTerms(text: string, terms: string[]): UsedTerm[] {
  const used: UsedTerm[] = [];
  const seen = new Set<string>();
  for (const term of terms) {
    const key = term.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const match = patternFor(key).exec(text);
    if (match) used.push({ term, excerpt: excerptAround(text, match.index, match[0].length) });
  }
  return used;
}

function patternFor(term: string): RegExp {
  const words = term.split(/\s+/);
  const last = words.pop() as string;
  const head = words.map(escape).join("\\s+");
  const forms = [...new Set(inflections(last))].map(escape).join("|");
  return new RegExp(`(?<![\\p{L}\\p{N}])${head ? `${head}\\s+` : ""}(?:${forms})(?![\\p{L}\\p{N}])`, "iu");
}

/** The common regular English forms of one word. */
export function inflections(word: string): string[] {
  const forms = [word, `${word}s`, `${word}es`, `${word}ed`, `${word}d`, `${word}ing`, `${word}er`, `${word}est`, `${word}ly`];
  if (/[^aeiou]y$/.test(word)) {
    const stem = word.slice(0, -1);
    forms.push(`${stem}ies`, `${stem}ied`, `${stem}ier`, `${stem}iest`, `${stem}ily`);
  }
  if (word.endsWith("e")) {
    const stem = word.slice(0, -1);
    forms.push(`${stem}ing`, `${stem}ed`, `${stem}er`, `${stem}est`);
  }
  // stop → stopped, plan → planning: a short word ending consonant-vowel-consonant.
  if (/^[^aeiou]*[aeiou][^aeiouwxy]$/.test(word)) {
    const doubled = word + word.slice(-1);
    forms.push(`${doubled}ed`, `${doubled}ing`, `${doubled}er`, `${doubled}est`);
  }
  if (word.endsWith("le")) forms.push(`${word.slice(0, -1)}y`); // simple → simply
  return forms;
}

function excerptAround(text: string, index: number, length: number): string {
  const start = Math.max(0, index - EXCERPT_RADIUS);
  const end = Math.min(text.length, index + length + EXCERPT_RADIUS);
  return `${start > 0 ? "…" : ""}${text.slice(start, end).replace(/\s+/g, " ").trim()}${end < text.length ? "…" : ""}`;
}

function escape(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
