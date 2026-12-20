import type {
  ManualLexiconSelection,
  QuestionLexiconTarget,
} from "../../types/readingStudy.types";

const MANUAL_LEXICON_SELECTIONS_STORAGE_KEY =
  "ielts-water:reading-study:manual-lexicon-selections";

function canUseLocalStorage() {
  return typeof window !== "undefined" && Boolean(window.localStorage);
}

function readManualLexiconSelections(): ManualLexiconSelection[] {
  if (!canUseLocalStorage()) return [];

  try {
    const rawValue = window.localStorage.getItem(
      MANUAL_LEXICON_SELECTIONS_STORAGE_KEY,
    );

    if (!rawValue) return [];

    const parsedValue = JSON.parse(rawValue);

    return Array.isArray(parsedValue) ? parsedValue : [];
  } catch {
    return [];
  }
}

function writeManualLexiconSelections(selections: ManualLexiconSelection[]) {
  if (!canUseLocalStorage()) return;

  window.localStorage.setItem(
    MANUAL_LEXICON_SELECTIONS_STORAGE_KEY,
    JSON.stringify(selections),
  );
}

function createManualLexiconSelectionId() {
  return `manual-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

export function listAllManualLexiconSelections(): ManualLexiconSelection[] {
  return readManualLexiconSelections().sort(
    (first, second) =>
      new Date(second.createdAt).getTime() -
      new Date(first.createdAt).getTime(),
  );
}

export function listManualLexiconSelectionsByLesson(lessonId: string) {
  return readManualLexiconSelections()
    .filter((selection) => selection.lessonId === lessonId)
    .sort(
      (first, second) =>
        new Date(second.createdAt).getTime() -
        new Date(first.createdAt).getTime(),
    );
}

export type AddManualLexiconSelectionInput =
  | {
      source?: "PASSAGE" | "QUICK_TRANSLATE";
      passageNumber: number;
      paragraphId: string;
      sentenceId?: string;
      selectedText: string;
      contextSentence: string;
      note?: string;
      translatedText?: string;
      startOffset?: number;
      endOffset?: number;
    }
  | {
      source: "QUESTION";
      questionTarget: QuestionLexiconTarget;
      selectedText: string;
      contextSentence: string;
      note?: string;
    };

export function addManualLexiconSelection(
  input: { lessonId: string } & AddManualLexiconSelectionInput,
): ManualLexiconSelection {
  const id = createManualLexiconSelectionId();
  const createdAt = new Date().toISOString();

  const selection: ManualLexiconSelection =
    input.source === "QUESTION"
      ? {
          id,
          createdAt,
          lessonId: input.lessonId,
          source: "QUESTION",
          questionTarget: input.questionTarget,
          selectedText: input.selectedText,
          contextSentence: input.contextSentence,
          note: input.note,
        }
      : {
          id,
          createdAt,
          lessonId: input.lessonId,
          source: input.source ?? "PASSAGE",
          passageNumber: input.passageNumber,
          paragraphId: input.paragraphId,
          sentenceId: input.sentenceId,
          selectedText: input.selectedText,
          contextSentence: input.contextSentence,
          note: input.note,
          translatedText: input.translatedText,
          startOffset: input.startOffset,
          endOffset: input.endOffset,
        };

  writeManualLexiconSelections([...readManualLexiconSelections(), selection]);

  return selection;
}

// Batch 4: exact-occurrence equality for a question-side target — mirrors
// questionLanguageHelp.ts's doesTargetMatch (same scope-then-ids shape) but
// also compares startOffset/endOffset, since a Manual Lexicon occurrence
// identifies one exact sub-span within a region, not the whole unit the
// way a Language Help target does. "Same semantic target + same offsets"
// is the full definition of "same exact question occurrence" — never
// selectedText, which is deliberately not part of this comparison so two
// different occurrences of the same word are never conflated.
export function doesQuestionLexiconTargetMatch(
  a: QuestionLexiconTarget,
  b: QuestionLexiconTarget,
): boolean {
  if (a.scope !== b.scope) return false;
  if (a.startOffset !== b.startOffset || a.endOffset !== b.endOffset) {
    return false;
  }

  if (a.scope === "QUESTION_STEM" && b.scope === "QUESTION_STEM") {
    return a.questionId === b.questionId;
  }

  if (a.scope === "ANSWER_OPTION" && b.scope === "ANSWER_OPTION") {
    return a.questionId === b.questionId && a.optionKey === b.optionKey;
  }

  if (a.scope === "GROUP_OPTION" && b.scope === "GROUP_OPTION") {
    return a.groupId === b.groupId && a.optionKey === b.optionKey;
  }

  // Batch 7: reactivated/new scopes, same "same semantic target" rule.
  if (a.scope === "GROUP_INSTRUCTION" && b.scope === "GROUP_INSTRUCTION") {
    return a.groupId === b.groupId;
  }

  if (a.scope === "QUESTION_EVIDENCE" && b.scope === "QUESTION_EVIDENCE") {
    return a.questionId === b.questionId;
  }

  if (a.scope === "QUESTION_GUIDANCE" && b.scope === "QUESTION_GUIDANCE") {
    return a.groupId === b.groupId && a.lang === b.lang;
  }

  // Batch 9: Summary Completion + Analysis scopes, same "same semantic
  // target" rule as every scope above.
  if (a.scope === "SUMMARY_TEXT_BEFORE" && b.scope === "SUMMARY_TEXT_BEFORE") {
    return a.groupId === b.groupId;
  }

  if (
    a.scope === "SUMMARY_BLANK_TEXT_AFTER" &&
    b.scope === "SUMMARY_BLANK_TEXT_AFTER"
  ) {
    return a.questionId === b.questionId;
  }

  if (a.scope === "QUESTION_ANALYSIS" && b.scope === "QUESTION_ANALYSIS") {
    return a.questionId === b.questionId && a.field === b.field;
  }

  if (
    a.scope === "QUESTION_ANALYSIS_OPTION_CHECK" &&
    b.scope === "QUESTION_ANALYSIS_OPTION_CHECK"
  ) {
    return (
      a.questionId === b.questionId &&
      a.optionKey === b.optionKey &&
      a.field === b.field
    );
  }

  if (
    a.scope === "QUESTION_ANALYSIS_KEYWORD_BRIDGE" &&
    b.scope === "QUESTION_ANALYSIS_KEYWORD_BRIDGE"
  ) {
    return (
      a.questionId === b.questionId &&
      a.itemKey === b.itemKey &&
      a.side === b.side
    );
  }

  return false;
}

/**
 * Deletes the manual selection source only. This does not touch any
 * SavedLexiconItem created for it — callers that need to cascade a saved
 * state cleanup (e.g. deleting from the Manual Selections tab) must also
 * call removeSavedLexiconItem separately.
 */
export function removeManualLexiconSelection(id: string) {
  writeManualLexiconSelections(
    readManualLexiconSelections().filter((selection) => selection.id !== id),
  );
}

/**
 * The note/meaning lives here, on the manual selection itself — never on
 * SavedLexiconItem — so editing it is automatically reflected everywhere
 * the selection is shown (Manual Selections tab and My Lexicon alike),
 * with no separate sync step. Returns false, writing nothing, when the
 * selection no longer exists.
 */
export function updateManualLexiconSelectionNote(
  id: string,
  note: string,
): boolean {
  const selections = readManualLexiconSelections();
  if (!selections.some((selection) => selection.id === id)) return false;

  writeManualLexiconSelections(
    selections.map((selection) =>
      selection.id === id
        ? { ...selection, note: note || undefined }
        : selection,
    ),
  );
  return true;
}
