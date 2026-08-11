import type { ManualLexiconSelection } from "../types/readingStudy.types";

const STORAGE_KEY = "ielts-water:manual-selections";

function isClient(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function generateUUID(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `sel-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

function readStorage(): ManualLexiconSelection[] {
  if (!isClient()) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error("[manualSelection.storage] Error reading from localStorage:", err);
    return [];
  }
}

function writeStorage(items: ManualLexiconSelection[]): void {
  if (!isClient()) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch (err) {
    console.error("[manualSelection.storage] Error writing to localStorage:", err);
  }
}

export function getManualSelections(lessonId: string): ManualLexiconSelection[] {
  const items = readStorage();
  return items.filter((selection) => selection.lessonId === lessonId);
}

export function createManualSelection(
  input: Omit<ManualLexiconSelection, "id" | "createdAt">
): ManualLexiconSelection {
  const now = new Date().toISOString();

  const newSelection: ManualLexiconSelection = {
    ...input,
    id: generateUUID(),
    createdAt: now,
  };

  const items = readStorage();
  items.push(newSelection);
  writeStorage(items);

  return newSelection;
}

export function deleteManualSelection(id: string): void {
  const items = readStorage();
  const filtered = items.filter((selection) => selection.id !== id);
  writeStorage(filtered);
}

/*
 * ============================================================================
 * MANUAL BROWSER CONSOLE VERIFICATION EXAMPLE
 * ============================================================================
 * Run the following snippet in browser dev tools console to verify:
 *
 * import { getManualSelections, createManualSelection, deleteManualSelection } from "./manualSelection.storage";
 *
 * const selection = createManualSelection({
 *   lessonId: "kakapo-demo",
 *   passageNumber: 1,
 *   paragraphId: "p1",
 *   selectedText: "endangered parrot",
 *   contextSentence: "The kakapo is a critically endangered parrot endemic to New Zealand.",
 *   note: "Loài vẹt có nguy cơ tuyệt chủng",
 * });
 * console.log("Created Selection:", selection);
 *
 * console.log("Selections for Kakapo:", getManualSelections("kakapo-demo"));
 *
 * deleteManualSelection(selection.id);
 * console.log("After Delete:", getManualSelections("kakapo-demo"));
 */
