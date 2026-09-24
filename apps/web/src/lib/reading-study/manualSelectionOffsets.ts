// Manual Selection integrity hardening — pure, DOM-free offset/text-range
// logic for the Study Mode passage capture flow, extracted out of
// ReadingStudyPage.tsx into its own dependency-light module specifically
// so the dedicated verifier can import the REAL functions directly rather
// than duplicating their logic (ReadingStudyPage.tsx itself cannot be
// imported outside a bundler — it transitively pulls in a `.module.css`
// file via one of its own component dependencies, which a plain Node/tsx
// script cannot parse). Neither function here touches `document`,
// `window`, or React — both are unchanged in behavior from their original
// ReadingStudyPage.tsx bodies, just relocated.

// Unicode-aware (not just A-Z) so accented passage words (e.g. "kākāpō")
// and hyphenated/contraction forms ("owl-like", "learner's") clean up
// correctly at both ends, not just plain ASCII ones.
const WORD_CHAR_PATTERN = /[\p{L}\p{N}'’-]/u;

function isWordChar(char: string | undefined) {
  return Boolean(char) && WORD_CHAR_PATTERN.test(char as string);
}

/**
 * Cleans a raw character range so it never starts/ends mid-word — e.g. a
 * drag that grabbed "ritically endangere" snaps out to the full
 * "critically endangered". Only fixes an edge that is *already* sitting
 * inside a word; it never grows onto a whole neighboring word that wasn't
 * part of the original drag (no phrase-boundary expansion).
 */
export function cleanPartialWordSelection({
  text,
  start,
  end,
}: {
  text: string;
  start: number;
  end: number;
}) {
  let cleanedStart = start;
  let cleanedEnd = end;

  while (
    cleanedStart > 0 &&
    isWordChar(text[cleanedStart - 1]) &&
    isWordChar(text[cleanedStart])
  ) {
    cleanedStart -= 1;
  }

  while (
    cleanedEnd < text.length &&
    isWordChar(text[cleanedEnd - 1]) &&
    isWordChar(text[cleanedEnd])
  ) {
    cleanedEnd += 1;
  }

  while (cleanedStart < cleanedEnd && /\s/.test(text[cleanedStart])) {
    cleanedStart += 1;
  }

  while (cleanedEnd > cleanedStart && /\s/.test(text[cleanedEnd - 1])) {
    cleanedEnd -= 1;
  }

  if (cleanedEnd <= cleanedStart) return null;

  return {
    start: cleanedStart,
    end: cleanedEnd,
    text: text.slice(cleanedStart, cleanedEnd),
  };
}

export type ResolvedSelectionRange = { startOffset: number; endOffset: number };

/**
 * Manual Selection integrity hardening — re-anchors a learner-edited
 * `selectedText` back onto `paragraphText` when it no longer matches the
 * originally captured span exactly. The selected-text field in the
 * capture popover stays editable (see PassageSelectionPopover's own doc
 * comment) — but the SAVED offsets must never silently describe a
 * different substring than the saved text. Exact substring matching only,
 * after the same outer-whitespace trim the save path already applies —
 * never spelling normalization, stemming, lemmatization, or a
 * normalizedTerm comparison; this is a provenance-integrity concern, not
 * a vocabulary-matching one, and it never searches any paragraph but this
 * exact one.
 *
 * Candidate rule, in order:
 * 1. Unchanged: the trimmed edited text is byte-identical to
 *    `paragraphText.slice(originalStartOffset, originalEndOffset)` — keep
 *    the original offsets untouched, no search needed.
 * 2. Prefer the single exact occurrence overlapping the original captured
 *    range. More than one such overlap is a genuine ambiguity, not a
 *    "pick the first" case — returns `null`.
 * 3. Otherwise prefer the occurrence nearest `originalStartOffset`. A tie
 *    is a genuine ambiguity — returns `null`, never an arbitrary
 *    same-spelling pick.
 * 4. No exact occurrence anywhere in `paragraphText` — returns `null`.
 *
 * `null` means "do not save" to every caller — never a fabricated offset,
 * never a stale one.
 */
export function resolveEditedSelectionRange({
  paragraphText,
  editedText,
  originalStartOffset,
  originalEndOffset,
}: {
  paragraphText: string;
  editedText: string;
  originalStartOffset: number;
  originalEndOffset: number;
}): ResolvedSelectionRange | null {
  const trimmedEdited = editedText.trim();
  if (!trimmedEdited) return null;

  if (
    paragraphText.slice(originalStartOffset, originalEndOffset) === trimmedEdited
  ) {
    return { startOffset: originalStartOffset, endOffset: originalEndOffset };
  }

  const occurrences: ResolvedSelectionRange[] = [];
  let searchFrom = 0;
  while (searchFrom <= paragraphText.length) {
    const index = paragraphText.indexOf(trimmedEdited, searchFrom);
    if (index === -1) break;
    occurrences.push({ startOffset: index, endOffset: index + trimmedEdited.length });
    searchFrom = index + 1;
  }

  if (occurrences.length === 0) return null;

  const overlapping = occurrences.filter(
    (occurrence) =>
      occurrence.startOffset < originalEndOffset &&
      occurrence.endOffset > originalStartOffset,
  );

  if (overlapping.length === 1) return overlapping[0];
  if (overlapping.length > 1) return null;

  let nearest: ResolvedSelectionRange | null = null;
  let nearestDistance = Infinity;
  let isTied = false;

  for (const occurrence of occurrences) {
    const distance = Math.abs(occurrence.startOffset - originalStartOffset);

    if (distance < nearestDistance) {
      nearest = occurrence;
      nearestDistance = distance;
      isTied = false;
    } else if (distance === nearestDistance) {
      isTied = true;
    }
  }

  if (!nearest || isTied) return null;

  return nearest;
}
