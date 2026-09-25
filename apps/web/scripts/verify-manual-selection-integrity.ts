// Verifies Manual Selection → Lexicon: Capture / Provenance Integrity
// Hardening —
//
//   - cleanPartialWordSelection (lib/reading-study/manualSelectionOffsets.ts)
//     — word-boundary expansion, re-verified unchanged from the prior
//     audit's own hand-trace: partial-word (both ends), full-word,
//     multi-word, punctuation boundaries, Unicode/hyphen/apostrophe forms.
//   - resolveEditedSelectionRange (same module) — the new pure re-anchoring
//     helper: unchanged-text fast path, exact re-anchor to a nearby
//     occurrence, ambiguous/ tied/no-match all fail closed to `null`
//     (never a fabricated or stale offset).
//   - addManualLexiconSelection + upsertSavedLexiconItem (the real save
//     chain) — every manual save still mints a genuinely fresh
//     SavedVocabularyItem, normalizedTerm never merges two occurrences of
//     the same spelling, manual provenance carries occurrenceRef (never
//     authoredContentRef), and the saved item surfaces through
//     loadAllSavedVocabularyItems exactly like before this hardening pass.
//   - Pre-PR review found a second, previously-unhardened caller of
//     PassageSelectionPopover (ReviewVocabularySelection.tsx, the
//     canonical Review surface) with the identical stale-offset gap —
//     fixed by reusing resolveEditedSelectionRange there too (never a
//     second reimplementation). Group D2 below exercises the one thing
//     that's genuinely different about that caller's usage: its raw
//     "source" string is a short question-region string, not a
//     multi-sentence paragraph.
//
//   cd apps/web && npm run verify:manual-selection-integrity
//
// Both extracted functions were moved out of ReadingStudyPage.tsx
// (unchanged in behavior) into their own dependency-light module
// specifically so this verifier can import the REAL functions rather than
// a duplicated reimplementation — ReadingStudyPage.tsx itself cannot be
// imported outside a bundler (it transitively pulls in a `.module.css`
// file via one of its own component dependencies).
//
// Deliberately does NOT attempt to cover the DOM-offset-measurement fix
// (getTextOffsetWithinElement/getIgnoredCharCountBefore), keyboard/IME
// handling, or the double-submit guard here — all three are DOM/React
// component behavior with no pure, dependency-light entry point to import
// (PassageSelectionPopover.tsx uses React hooks/refs; the offset
// measurement needs a real Element/TreeWalker). Those are covered by
// runtime QA instead — see this hardening's own implementation report for
// exactly what was exercised live and why forcing them into a Node script
// via DOM mocking was rejected (risks testing a reimplementation, not the
// real code, the same trade-off this codebase's other verifiers already
// avoid).

import type { UnifiedVocabularyItem } from "../src/lib/vocabulary/vocabularyData";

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

class MemoryLocalStorage {
  private store = new Map<string, string>();
  getItem(key: string): string | null {
    return this.store.has(key) ? (this.store.get(key) as string) : null;
  }
  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
}

const memoryLocalStorage = new MemoryLocalStorage();
(globalThis as unknown as { window: { localStorage: MemoryLocalStorage } }).window = {
  localStorage: memoryLocalStorage,
};

async function main() {
  const { cleanPartialWordSelection, resolveEditedSelectionRange } = await import(
    "../src/lib/reading-study/manualSelectionOffsets"
  );
  const { addManualLexiconSelection } = await import(
    "../src/storage/reading-study/manualLexiconStorage"
  );
  const { upsertSavedLexiconItem } = await import(
    "../src/storage/reading-study/vocabPackStorage"
  );
  const {
    listSavedVocabularyItems,
    listVocabularyProvenanceRecords,
  } = await import("../src/storage/reading-study/vocabularyIdentityStorage");
  const { loadAllSavedVocabularyItems } = await import(
    "../src/lib/vocabulary/vocabularyData"
  );

  // -----------------------------------------------------------------
  // Group A — word cleaning (cleanPartialWordSelection)
  // -----------------------------------------------------------------
  console.log("Group A — word cleaning");

  const paragraph = "Alpha environment beta gamma.";
  // "environment" sits at [6, 17).

  const partialLeft = cleanPartialWordSelection({ text: paragraph, start: 6, end: 11 }); // "Alpha environment..." "envir"
  check(
    "1: partial-word LEFT boundary only ('envir' -> 'environment')",
    partialLeft?.text === "environment" && partialLeft.start === 6 && partialLeft.end === 17,
  );

  const partialRight = cleanPartialWordSelection({ text: paragraph, start: 10, end: 17 }); // "ronment" -> full word
  check(
    "2: partial-word RIGHT boundary only ('ronment' -> 'environment')",
    partialRight?.text === "environment" && partialRight.start === 6 && partialRight.end === 17,
  );

  const partialBoth = cleanPartialWordSelection({ text: paragraph, start: 8, end: 13 }); // "viron" -> full word (the audit's own example)
  check(
    "3: partial BOTH ends ('viron' -> 'environment', the audit's own example)",
    partialBoth?.text === "environment" && partialBoth.start === 6 && partialBoth.end === 17,
  );

  const fullWord = cleanPartialWordSelection({ text: paragraph, start: 6, end: 17 });
  check("4: already-full word is unchanged", fullWord?.text === "environment" && fullWord.start === 6 && fullWord.end === 17);

  const multiWord = cleanPartialWordSelection({ text: paragraph, start: 0, end: 30 });
  check(
    "5: multi-word selection cleans trailing whitespace/punctuation edges only",
    multiWord?.text === "Alpha environment beta gamma.",
  );

  const punctuationBoundary = cleanPartialWordSelection({
    text: "Say, hello world!",
    start: 5,
    end: 10,
  }); // "hello" exact, bounded by comma-space and space
  check(
    "6: punctuation boundaries never absorbed into the word",
    punctuationBoundary?.text === "hello",
  );

  const unicodeWord = cleanPartialWordSelection({ text: "The kākāpō is rare.", start: 5, end: 8 }); // partial "kāk" of "kākāpō"
  check("7: Unicode letters (kākāpō) expand correctly", unicodeWord?.text === "kākāpō");

  const apostropheWord = cleanPartialWordSelection({
    text: "This is the learner's book.",
    start: 13,
    end: 18,
  }); // partial "learn" of "learner's"
  check("8: apostrophe form (learner's) expands correctly", apostropheWord?.text === "learner's");

  const hyphenWord = cleanPartialWordSelection({
    text: "An owl-like creature appeared.",
    start: 3,
    end: 7,
  }); // partial "owl-" of "owl-like"
  check("9: hyphenated form (owl-like) expands correctly", hyphenWord?.text === "owl-like");

  const crossSentence = "First sentence here. Second sentence follows.";
  const crossSentenceClean = cleanPartialWordSelection({
    text: crossSentence,
    start: 6,
    end: 35,
  });
  check(
    "10: a selection spanning two sentences (same paragraph) is not rejected by word cleaning",
    crossSentenceClean !== null && crossSentenceClean.text.includes("sentence here. Second"),
  );

  // -----------------------------------------------------------------
  // Group B — DOM offset regression (documented, not Node-testable — see
  // file header). Covered by runtime QA instead.
  // -----------------------------------------------------------------
  console.log("\nGroup B — DOM offset regression: covered by runtime QA (see report), not this Node verifier");

  // -----------------------------------------------------------------
  // Group C — edited-text re-anchoring (resolveEditedSelectionRange)
  // -----------------------------------------------------------------
  console.log("\nGroup C — edited-text re-anchoring");

  const reAnchorParagraph = "The old bank stood beside the river bank for decades.";
  // First "bank" at [8, 12); second "bank" at [36, 40).

  const unchanged = resolveEditedSelectionRange({
    paragraphText: reAnchorParagraph,
    editedText: "bank",
    originalStartOffset: 8,
    originalEndOffset: 12,
  });
  check(
    "11: unchanged text preserves the ORIGINAL offsets exactly",
    unchanged?.startOffset === 8 && unchanged.endOffset === 12,
  );

  const editedExactSameSpan = resolveEditedSelectionRange({
    paragraphText: reAnchorParagraph,
    editedText: "old bank",
    originalStartOffset: 8,
    originalEndOffset: 12,
  });
  check(
    "12: edited to an exact source substring overlapping the original span re-anchors correctly",
    editedExactSameSpan?.startOffset === 4 && editedExactSameSpan.endOffset === 12,
  );

  const movedSlightlyRight = resolveEditedSelectionRange({
    paragraphText: "The quick brown fox jumps.",
    editedText: "brown",
    originalStartOffset: 4,
    originalEndOffset: 9, // originally captured "quick" — a genuinely different span from "brown"'s real [10,15)
  });
  check(
    "13: edited text moved to a nearby (non-overlapping) source span re-anchors to that real span",
    movedSlightlyRight?.startOffset === 10 && movedSlightlyRight.endOffset === 15,
  );

  const repeatedSpellingNearest = resolveEditedSelectionRange({
    paragraphText: reAnchorParagraph,
    editedText: "bank",
    originalStartOffset: 5, // near the FIRST "bank" (offset 8), not the second (37)
    originalEndOffset: 5,
  });
  check(
    "14: repeated same spelling — no overlap with original point, resolves to the NEAREST occurrence (first 'bank')",
    repeatedSpellingNearest?.startOffset === 8 && repeatedSpellingNearest.endOffset === 12,
  );

  const tieFixtureParagraph = `cat${" ".repeat(11)}cat`; // "cat" at [0,3) and [14,17) — starts 0 and 14, midpoint 7
  const ambiguousTie = resolveEditedSelectionRange({
    paragraphText: tieFixtureParagraph,
    editedText: "cat",
    originalStartOffset: 7, // exactly equidistant (7) from both occurrences' start offsets
    originalEndOffset: 7,
  });
  check(
    "15: genuinely ambiguous (tied-distance) nearest match returns null, never an arbitrary pick",
    ambiguousTie === null,
  );

  const noSourceMatch = resolveEditedSelectionRange({
    paragraphText: reAnchorParagraph,
    editedText: "completely unrelated phrase",
    originalStartOffset: 8,
    originalEndOffset: 12,
  });
  check("16: no exact occurrence anywhere in the paragraph returns null", noSourceMatch === null);

  const emptyEdit = resolveEditedSelectionRange({
    paragraphText: reAnchorParagraph,
    editedText: "   ",
    originalStartOffset: 8,
    originalEndOffset: 12,
  });
  check("17: whitespace-only edited text returns null (never saves an empty span)", emptyEdit === null);

  const ambiguousOverlap = resolveEditedSelectionRange({
    paragraphText: "aa aa aa",
    editedText: "aa a",
    originalStartOffset: 0,
    originalEndOffset: 8,
  });
  check(
    "17b: fixture sanity — multiple occurrences overlapping the original range is a real, reachable ambiguity case",
    ambiguousOverlap === null,
  );

  // -----------------------------------------------------------------
  // Group D — validation (via resolveEditedSelectionRange's own guard,
  // the deepest layer reachable without a mounted React component)
  // -----------------------------------------------------------------
  console.log("\nGroup D — validation (re-anchoring layer)");

  check(
    "18: empty (post-trim) edited selected text is blocked (returns null) at the re-anchoring layer",
    resolveEditedSelectionRange({
      paragraphText: reAnchorParagraph,
      editedText: "",
      originalStartOffset: 8,
      originalEndOffset: 12,
    }) === null,
  );

  // -----------------------------------------------------------------
  // Group D2 — canonical Review surface's own call shape. Pre-PR review
  // found ReviewVocabularySelection.tsx (a second, previously-unhardened
  // caller reusing the same PassageSelectionPopover) had the identical
  // stale-offset gap and was fixed by reusing resolveEditedSelectionRange
  // — the SAME function Group C already exhaustively proves, never a
  // second reimplementation. What's genuinely new about Review's usage is
  // the SHAPE of its "raw source" argument: for a QUESTION-sourced
  // selection, that argument is `pending.contextSentence` — a short,
  // single-region string (a question stem/option), never a multi-sentence
  // passage paragraph the way Study Mode's calls always are. These checks
  // exercise exactly that shape, closing the loop on the integration
  // without re-testing logic Group C already covers.
  // -----------------------------------------------------------------
  console.log("\nGroup D2 — Review surface's own call shape (short question-region text)");

  const questionRegionText = "Which animal is described as flightless?";
  // "flightless" sits at [29, 39) in this exact string.
  check(
    "18b: unchanged text on a short question-region string preserves original offsets",
    (() => {
      const r = resolveEditedSelectionRange({
        paragraphText: questionRegionText,
        editedText: "flightless",
        originalStartOffset: 29,
        originalEndOffset: 39,
      });
      return r?.startOffset === 29 && r.endOffset === 39;
    })(),
  );
  check(
    "18c: edited text on a short question-region string re-anchors to the real span",
    (() => {
      const r = resolveEditedSelectionRange({
        paragraphText: questionRegionText,
        editedText: "animal",
        originalStartOffset: 29, // originally captured "flightless" — genuinely different span
        originalEndOffset: 39,
      });
      return r?.startOffset === 6 && r.endOffset === 12; // "animal" at [6,12)
    })(),
  );
  check(
    "18d: edited text absent from the short region string returns null (never a dangling save)",
    resolveEditedSelectionRange({
      paragraphText: questionRegionText,
      editedText: "nonexistent phrase",
      originalStartOffset: 29,
      originalEndOffset: 39,
    }) === null,
  );

  // -----------------------------------------------------------------
  // Group E — keyboard / submission: documented, not Node-testable — see
  // file header. Covered by runtime QA + code-construction reasoning.
  // -----------------------------------------------------------------
  console.log("\nGroup E — keyboard/IME/double-submit: covered by runtime QA + code review (see report)");

  // -----------------------------------------------------------------
  // Group F — identity regression (the REAL save chain, end to end)
  // -----------------------------------------------------------------
  console.log("\nGroup F — identity regression (real save chain)");

  const lessonId = "verify-manual-selection-integrity-lesson";

  const bankFinancial = addManualLexiconSelection({
    lessonId,
    passageNumber: 1,
    paragraphId: "p1",
    selectedText: "bank",
    contextSentence: "The old bank stood beside the river.",
    note: "financial institution",
  });
  upsertSavedLexiconItem({ entryId: bankFinancial.id, lessonId });

  const bankRiver = addManualLexiconSelection({
    lessonId,
    passageNumber: 1,
    paragraphId: "p1",
    selectedText: "bank",
    contextSentence: "...beside the river bank for decades.",
    note: "side of a river",
  });
  upsertSavedLexiconItem({ entryId: bankRiver.id, lessonId });

  const savedItemsAfter = listSavedVocabularyItems();
  const provenanceAfter = listVocabularyProvenanceRecords();

  const financialItem = savedItemsAfter.find((item) =>
    provenanceAfter.some(
      (p) => p.savedVocabularyItemId === item.id && p.occurrenceRef === bankFinancial.id,
    ),
  );
  const riverItem = savedItemsAfter.find((item) =>
    provenanceAfter.some(
      (p) => p.savedVocabularyItemId === item.id && p.occurrenceRef === bankRiver.id,
    ),
  );

  check(
    "19: two manual occurrences of the same spelling produce two DISTINCT SavedVocabularyItem ids",
    Boolean(financialItem) && Boolean(riverItem) && financialItem!.id !== riverItem!.id,
  );
  check(
    "20: normalizedTerm does not merge them — both share the same normalizedTerm but remain separate rows",
    financialItem!.normalizedTerm === riverItem!.normalizedTerm &&
      savedItemsAfter.filter((item) => item.normalizedTerm === "bank").length === 2,
  );

  const financialProvenance = provenanceAfter.find(
    (p) => p.occurrenceRef === bankFinancial.id,
  );
  check(
    "21: manual provenance occurrenceRef is correct",
    financialProvenance?.occurrenceRef === bankFinancial.id,
  );
  check(
    "22: manual provenance has NO authoredContentRef (never conflated with Teacher Lexicon)",
    financialProvenance?.authoredContentRef === undefined,
  );
  check(
    "23: manual provenance sourceKind is 'manual'",
    financialProvenance?.sourceKind === "manual",
  );

  const libraryItems: UnifiedVocabularyItem[] = loadAllSavedVocabularyItems();
  const financialInLibrary = libraryItems.find(
    (item) => item.savedVocabularyItemId === financialItem!.id,
  );
  const riverInLibrary = libraryItems.find(
    (item) => item.savedVocabularyItemId === riverItem!.id,
  );
  check(
    "24: both manual items appear through loadAllSavedVocabularyItems with sourceKind 'manual'",
    financialInLibrary?.sourceKind === "manual" && riverInLibrary?.sourceKind === "manual",
  );
  check(
    "25: each Library item's meaning reflects its OWN distinct note (financial vs. river sense)",
    financialInLibrary?.meaningVi === "financial institution" &&
      riverInLibrary?.meaningVi === "side of a river",
  );

  // A second, independent re-save of the SAME source occurrence id (as
  // upsertSavedLexiconItem's own repointed contract requires) must resolve
  // to the SAME existing item, never mint a third one.
  const bankFinancialResavedCountBefore = listSavedVocabularyItems().length;
  upsertSavedLexiconItem({ entryId: bankFinancial.id, lessonId });
  check(
    "26: re-resolving the SAME occurrence id is idempotent (no third item minted)",
    listSavedVocabularyItems().length === bankFinancialResavedCountBefore,
  );

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail === 0 ? 0 : 1);
}

main();
