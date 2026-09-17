import { readingLessonBundles } from "../../../data/reading/reading-lessons";
import type {
  LexiconEntry,
  ManualLexiconSelection,
} from "../../../types/readingStudy.types";
import type { VocabularySourceKind } from "../../../types/vocabularyIdentity.types";

/**
 * VOC-08 Foundation A — source classification, extracted as its own
 * neutral module rather than imported from (or duplicated inline into)
 * `vocabularyData.ts`.
 *
 * Foundation A must not touch any live read/write path — `vocabularyData
 * .ts`'s `loadAllSavedVocabularyItems`/`buildTeacherLexiconMap` are left
 * completely unchanged in this phase, so the live app's behavior carries
 * zero regression risk from this work. That leaves two ways to give the
 * new migration core the SAME classification decision `vocabularyData.ts`
 * already makes, without re-implementing it a second time:
 *
 *   (a) have the migration core import from `vocabularyData.ts` directly,
 *       or
 *   (b) extract the decision into a small neutral module both can import
 *       from, with neither importing the other.
 *
 * (a) risks a future cycle the moment Foundation B repoints
 * `vocabularyData.ts` to read from the new identity storage — at that
 * point `vocabularyData.ts` would import from the identity layer while
 * the identity layer's migration core still imported from
 * `vocabularyData.ts`. (b) has no such risk under any future direction,
 * so it's the one used here. The tradeoff, accepted deliberately: this
 * module's classification logic is a faithful copy of what
 * `loadAllSavedVocabularyItems` already does inline today, so for the
 * short remainder of Foundation A the decision exists in two places. That
 * duplication is temporary by construction — Foundation B repoints
 * `vocabularyData.ts` to import this same module instead of its own inline
 * copy, at which point the duplication disappears in one step rather than
 * needing its own cleanup task.
 */

export type TeacherLexiconMap = Map<
  string,
  { entry: LexiconEntry; lessonId: string; lessonTitle: string }
>;

/** A faithful copy of vocabularyData.ts's buildTeacherLexiconMap — same
 * first-bundle-wins behavior on a duplicate authored id, unchanged. */
export function buildTeacherLexiconMapForClassification(): TeacherLexiconMap {
  const map: TeacherLexiconMap = new Map();

  for (const bundle of readingLessonBundles) {
    const lesson = bundle.lesson;
    const lexiconEntries = lesson.study?.lexicon || [];
    for (const entry of lexiconEntries) {
      if (!map.has(entry.id)) {
        map.set(entry.id, {
          entry,
          lessonId: lesson.testId,
          lessonTitle: lesson.title,
        });
      }
    }
  }

  return map;
}

export type ManualLexiconSelectionMap = Map<string, ManualLexiconSelection>;

export function buildManualLexiconSelectionMapForClassification(
  manualSelections: ManualLexiconSelection[],
): ManualLexiconSelectionMap {
  const map: ManualLexiconSelectionMap = new Map();
  for (const manual of manualSelections) {
    map.set(manual.id, manual);
  }
  return map;
}

export type VocabularySourceClassification = {
  sourceKind: VocabularySourceKind;
  authoredContentRef?: string;
  occurrenceRef?: string;
  /** Same normalization vocabularyData.ts already applies: lower-cased,
   * trimmed. Recorded for a future duplicate-candidate feature to read —
   * nothing in Foundation A acts on it. */
  normalizedTerm: string;
};

function normalizeString(value: string): string {
  return value.trim().toLowerCase();
}

/**
 * Given a legacy `SavedLexiconItem.entryId`, decides sourceKind, the right
 * provenance reference, and the normalized term — the exact same
 * three-branch precedence `loadAllSavedVocabularyItems` already applies
 * today: Teacher Lexicon first, then a manual selection (Quick Translate
 * is a manual selection with `source === "QUICK_TRANSLATE"`), then a
 * defensive fallback for an entryId that resolves to neither (an
 * unlinked/legacy row). The fallback classifies as "teacher" with no ref
 * and normalizes the entryId itself, matching today's exact behavior —
 * this is preserved faithfully, not "fixed", since Foundation A's job is
 * fidelity, not improvement.
 */
export function classifySavedEntrySource({
  entryId,
  teacherMap,
  manualMap,
}: {
  entryId: string;
  teacherMap: TeacherLexiconMap;
  manualMap: ManualLexiconSelectionMap;
}): VocabularySourceClassification {
  const teacherData = teacherMap.get(entryId);
  if (teacherData) {
    return {
      sourceKind: "teacher",
      authoredContentRef: teacherData.entry.id,
      normalizedTerm:
        teacherData.entry.normalizedText ||
        normalizeString(teacherData.entry.text),
    };
  }

  const manual = manualMap.get(entryId);
  if (manual) {
    const isQuickTranslate =
      "source" in manual && manual.source === "QUICK_TRANSLATE";
    return {
      sourceKind: isQuickTranslate ? "quick_translate" : "manual",
      occurrenceRef: manual.id,
      normalizedTerm: normalizeString(manual.selectedText),
    };
  }

  return { sourceKind: "teacher", normalizedTerm: normalizeString(entryId) };
}
