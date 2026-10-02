/**
 * VOC-11 — is a word the learner is learning in the text they are writing?
 * The same matching as the API's `vocabulary-use.rules.ts` (which decides
 * what is credited); this copy only ticks words off live in the editor, so
 * the two must agree — change both together.
 *
 * Whole words only ("rapid" is not in "rapidity"); the common regular forms
 * count ("decline" is in "declined"); a multi-word term inflects on its last
 * word only.
 */

export function containsTerm(text: string, term: string): boolean {
  const key = term.trim().toLowerCase();
  if (!key) return false;
  return patternFor(key).test(text);
}

function patternFor(term: string): RegExp {
  const words = term.split(/\s+/);
  const last = words.pop() as string;
  const head = words.map(escape).join("\\s+");
  const forms = [...new Set(inflections(last))].map(escape).join("|");
  return new RegExp(`(?<![\\p{L}\\p{N}])${head ? `${head}\\s+` : ""}(?:${forms})(?![\\p{L}\\p{N}])`, "iu");
}

function inflections(word: string): string[] {
  const forms = [word, `${word}s`, `${word}es`, `${word}ed`, `${word}d`, `${word}ing`, `${word}er`, `${word}est`, `${word}ly`];
  if (/[^aeiou]y$/.test(word)) {
    const stem = word.slice(0, -1);
    forms.push(`${stem}ies`, `${stem}ied`, `${stem}ier`, `${stem}iest`, `${stem}ily`);
  }
  if (word.endsWith("e")) {
    const stem = word.slice(0, -1);
    forms.push(`${stem}ing`, `${stem}ed`, `${stem}er`, `${stem}est`);
  }
  if (/^[^aeiou]*[aeiou][^aeiouwxy]$/.test(word)) {
    const doubled = word + word.slice(-1);
    forms.push(`${doubled}ed`, `${doubled}ing`, `${doubled}er`, `${doubled}est`);
  }
  if (word.endsWith("le")) forms.push(`${word.slice(0, -1)}y`);
  return forms;
}

function escape(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
