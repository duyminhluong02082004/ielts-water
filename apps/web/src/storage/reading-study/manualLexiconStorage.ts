import type { ManualLexiconSelection } from "../../types/readingStudy.types";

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

export function addManualLexiconSelection(input: {
  lessonId: string;
  passageNumber: number;
  paragraphId: string;
  sentenceId?: string;
  selectedText: string;
  contextSentence: string;
  note?: string;
  startOffset?: number;
  endOffset?: number;
}): ManualLexiconSelection {
  const selection: ManualLexiconSelection = {
    ...input,
    id: createManualLexiconSelectionId(),
    createdAt: new Date().toISOString(),
  };

  writeManualLexiconSelections([...readManualLexiconSelections(), selection]);

  return selection;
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
 * with no separate sync step.
 */
export function updateManualLexiconSelectionNote(id: string, note: string) {
  writeManualLexiconSelections(
    readManualLexiconSelections().map((selection) =>
      selection.id === id
        ? { ...selection, note: note || undefined }
        : selection,
    ),
  );
}
