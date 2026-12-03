"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { BrandHomeLink } from "../layout/BrandHomeLink";
import type { CSSProperties, ReactNode } from "react";
import { useEffect, useMemo, useRef, useState } from "react";

import type { ReadingLesson } from "../../types/reading.types";
import {
  isPassageManualLexiconSelection,
  type LexiconEntry,
  type ManualLexiconSelection,
  type PassageManualLexiconSelection,
  type PassageMapItemV2,
  type SentenceBreakdownV2,
} from "../../types/readingStudy.types";

import {
  resolveSentenceBreakdownTarget,
  splitParagraphSentences,
} from "../../lib/reading/sentenceBreakdownIntegrity";
import { formatParagraphLabel } from "../../lib/reading/paragraphLabel";
import { resolveReadingScopeFromSearchParams } from "../../lib/reading-exam/readingScopeConfig";
import {
  createReadingExamUrl,
  getExamModeParamFromAttemptMode,
  getPracticeMinutesFromDraftTimer,
  getScopeParamFromScopeConfig,
} from "../../lib/reading-exam/readingExamUrl";
import {
  READING_DRAFTS_CHANGED_EVENT,
  listReadingAttemptDrafts,
  type ReadingAttemptDraft,
} from "../../storage/reading-exam/attemptDraftStorage";
import { resolveReadingStudyScope } from "../../lib/reading-study/readingStudyResolver";
import {
  cleanPartialWordSelection,
  resolveEditedSelectionRange,
} from "../../lib/reading-study/manualSelectionOffsets";
import {
  buildVocabPackPreview,
  createUserVocabPackFromPreview,
} from "../../lib/reading-study/vocabPackBuilder";
import { speakEntryText } from "../../lib/reading-study/speech";
import {
  listSessionLexiconEntryIdsByLesson,
  recordSessionLexiconView,
} from "../../storage/reading-study/sessionLexiconStorage";
import {
  dismissLexiconPromptForLesson,
  hasLexiconPromptBeenDismissed,
  listSavedLexiconItemsByLesson,
  listUserVocabPacksByLesson,
  removeSavedLexiconItem,
  saveUserVocabPackWithLexiconItems,
  upsertSavedLexiconItem,
} from "../../storage/reading-study/vocabPackStorage";
import {
  addManualLexiconSelection,
  listManualLexiconSelectionsByLesson,
  removeManualLexiconSelection,
  updateManualLexiconSelectionNote,
} from "../../storage/reading-study/manualLexiconStorage";
import {
  buildLessonLexiconQuizPool,
  canStartVocabQuiz,
  type VocabQuizPoolItem,
} from "../../lib/reading-study/vocabQuizBuilder";

import { LexiconOverviewModal, type LexiconTab } from "./LexiconOverviewModal";
import { ReadingLessonReadinessPanel } from "./ReadingLessonReadinessPanel";
import { StudyModeGuideSteps } from "./StudyModeGuideSteps";
import {
  PassageSelectionPopover,
  type PendingManualSelection,
} from "./PassageSelectionPopover";
import {
  SavedManualNotePopover,
  type PendingManualNotePopover,
} from "./SavedManualNotePopover";
import { StudyVocabularyDock } from "./StudyVocabularyDock";
import { VocabBattleFloatingButton } from "./VocabBattleFloatingButton";
import { VocabQuizModal } from "./VocabQuizModal";

import styles from "../../styles/readingStudy.module.css";


type ReadingStudyPageProps = {
  lesson: ReadingLesson;
  searchParams?: Record<string, string | string[] | undefined>;
};

type StudyToolTab = "map" | "breakdown" | "vocab";

type SupportLevel = "english" | "hint" | "bilingual";

const SUPPORT_LEVEL_OPTIONS: { id: SupportLevel; label: string; title: string }[] = [
  { id: "english", label: "Tiếng Anh", title: "Chỉ tiếng Anh — chỉ hiển thị bài đọc" },
  {
    id: "hint",
    label: "Gợi ý",
    title: "Chế độ gợi ý — một dòng Tóm tắt nhanh ngắn gọn dưới mỗi đoạn",
  },
  {
    id: "bilingual",
    label: "Song ngữ",
    title: "Song ngữ đầy đủ — ý chính, cách triển khai và câu chuyển ý dưới mỗi đoạn",
  },
];

function getSearchParamValue(
  searchParams: ReadingStudyPageProps["searchParams"],
  key: string,
) {
  const value = searchParams?.[key];

  if (Array.isArray(value)) return value[0];

  return value;
}

function createUrlSearchParams(
  searchParams: ReadingStudyPageProps["searchParams"],
) {
  const params = new URLSearchParams();

  Object.entries(searchParams ?? {}).forEach(([key, value]) => {
    if (typeof value === "string") {
      params.set(key, value);
      return;
    }

    if (Array.isArray(value) && value[0]) {
      params.set(key, value[0]);
    }
  });

  return params;
}

function uniqueNumbers(values: number[]) {
  return Array.from(new Set(values)).sort((a, b) => a - b);
}

function getParagraphPassageNumber(paragraph: { passageNumber?: number }) {
  return paragraph.passageNumber ?? 1;
}

function createParagraphLabelLookup(
  paragraphs: { id: string; label: string }[],
) {
  return paragraphs.reduce<Record<string, string>>((lookup, paragraph) => {
    lookup[paragraph.id] = formatParagraphLabel(paragraph.label);

    return lookup;
  }, {});
}

function getParagraphDisplayLabel({
  paragraphId,
  labelLookup,
}: {
  paragraphId: string;
  labelLookup?: Record<string, string>;
}) {
  return labelLookup?.[paragraphId] ?? "Đoạn văn";
}

function getParagraphAnchorId(paragraphId: string) {
  return `study-${paragraphId
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")}`;
}

function focusStudyParagraph(paragraphId: string) {
  if (typeof document === "undefined") return;

  const targetElement = document.getElementById(
    getParagraphAnchorId(paragraphId),
  );

  if (!targetElement) return;

  targetElement.scrollIntoView({
    behavior: "smooth",
    block: "center",
  });

  targetElement.classList.remove("studyParagraphFocus");

  // Restart animation when clicking the same paragraph repeatedly.
  void targetElement.offsetWidth;

  targetElement.classList.add("studyParagraphFocus");

  window.setTimeout(() => {
    targetElement.classList.remove("studyParagraphFocus");
  }, 2400);
}

function getPracticeHref({
  lessonId,
  scope,
  minutes,
}: {
  lessonId: string;
  scope?: string;
  minutes?: number | null;
}) {
  const params = new URLSearchParams();

  params.set("mode", "practice");

  if (scope && scope !== "full") {
    params.set("scope", scope);
  }

  if (minutes) {
    params.set("minutes", String(clampPracticeMinutes(minutes)));
  }

  return `/reading/${lessonId}/exam?${params.toString()}`;
}

// Builds the exact URL that hands a paused Practice draft back to
// ReadingExamPage so its own draft-detection picks it up — same pattern
// already proven by ReadingDraftPanel's getDraftContinueHref.
function getDraftContinueHref(draft: ReadingAttemptDraft) {
  return createReadingExamUrl({
    lessonId: draft.lessonId,
    mode: getExamModeParamFromAttemptMode(draft.attemptMode),
    scope: getScopeParamFromScopeConfig(draft.scopeConfig),
    minutes: getPracticeMinutesFromDraftTimer(draft.timerConfig),
  });
}

// Study Mode always leads to Practice (never Exam), and Practice always
// carries a duration — there is no Untimed option here.
const PRACTICE_MINUTE_PRESETS = [60, 120, 180];
const DEFAULT_PRACTICE_MINUTES = 60;
const MIN_PRACTICE_MINUTES = 10;
const MAX_PRACTICE_MINUTES = 180;

// The exit-prompt's save options. "teacherPack" is the lesson-pack save
// (creates a real UserVocabPack, covering every Teacher Lexicon entry);
// "lookedUpWords"/"manualSelections" are personal-source saves (entry-id
// upsert only) — see saveLessonPack / savePersonalSource below for why
// that distinction matters. There used to be a 4th "everything" option,
// but once Teacher Pack saves the full lexicon and Manual Selections
// auto-save on creation, it produced the same result as Teacher Pack in
// the common case — removed rather than kept as a confusing near-duplicate.
type LessonSaveOptionKind =
  | "teacherPack"
  | "lookedUpWords"
  | "manualSelections";

const LESSON_SAVE_OPTIONS: {
  kind: LessonSaveOptionKind;
  title: string;
  description: string;
  variantClassName: string;
  isRecommended?: boolean;
}[] = [
  {
    kind: "teacherPack",
    title: "Lưu Gói từ vựng giáo viên",
    description: "Từ vựng trọng tâm được chuẩn bị cho bài học này.",
    variantClassName: styles.vocabSaveOptionCardTeacherPack,
    isRecommended: true,
  },
  {
    kind: "lookedUpWords",
    title: "Lưu từ đã tra",
    description: "Những từ bạn đã mở khi đọc bài này.",
    variantClassName: styles.vocabSaveOptionCardLookedUpWords,
  },
  {
    kind: "manualSelections",
    title: "Lưu từ tự chọn",
    description: "Từ hoặc cụm từ bạn tự chọn.",
    variantClassName: styles.vocabSaveOptionCardManualSelections,
  },
];

function clampPracticeMinutes(minutes: number) {
  if (!Number.isFinite(minutes)) return DEFAULT_PRACTICE_MINUTES;

  return Math.min(
    MAX_PRACTICE_MINUTES,
    Math.max(MIN_PRACTICE_MINUTES, Math.round(minutes)),
  );
}

// Matches the min/max/step used by the reading-exam font-scale control
// (ReadingExamPage.tsx) so the two feel like the same product.
const MIN_FONT_SCALE = 0.9;
const MAX_FONT_SCALE = 1.3;
const FONT_SCALE_STEP = 0.1;
const DEFAULT_FONT_SCALE = 1;

function roundFontScale(scale: number) {
  return Math.round(scale * 10) / 10;
}

const LEXICON_SOURCE_LABELS: Record<string, string> = {
  PASSAGE_TEXT: "Văn bản bài đọc",
  QUESTION_TEXT: "Văn bản câu hỏi",
  QUESTION_LANGUAGE: "Văn bản câu hỏi",
  TEACHER_CURATED: "Giáo viên tuyển chọn",
  AI_DRAFT: "Bản nháp AI",
  ANSWER_CRITICAL: "Quan trọng cho đáp án",
  ACADEMIC_TRANSFER: "Từ vựng học thuật",
  CUSTOM: "Tự thêm",
  passage: "Văn bản bài đọc",
};

function formatLexiconSourceLabel(source: string) {
  const knownLabel = LEXICON_SOURCE_LABELS[source];

  if (knownLabel) return knownLabel;

  return source
    .toLowerCase()
    .split(/[_\s]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function getGoogleTranslateUrl(text: string) {
  return `https://translate.google.com/?sl=en&tl=vi&text=${encodeURIComponent(
    text,
  )}&op=translate`;
}

function VoiceButton({
  text,
  region,
}: {
  text: string;
  region: "UK" | "US";
}) {
  const [isUnsupported, setIsUnsupported] = useState(false);

  function handleClick() {
    const spoke = speakEntryText(text, region === "UK" ? "en-GB" : "en-US");

    if (!spoke) setIsUnsupported(true);
  }

  return (
    <button
      type="button"
      className={styles.voiceButton}
      onClick={handleClick}
      disabled={isUnsupported}
      title={
        isUnsupported
          ? "Trình duyệt này không hỗ trợ phát âm thanh"
          : `Nghe phát âm giọng ${region}`
      }
    >
      🔊 Giọng {region}
    </button>
  );
}

function EmptyStudyState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className={styles.emptyState}>
      <h3 className={styles.emptyStateTitle}>{title}</h3>
      <p className={styles.emptyStateDescription}>{description}</p>
    </div>
  );
}

function StudyStatusChip({
  label,
  isReady,
}: {
  label: string;
  isReady: boolean;
}) {
  return (
    <span
      style={{
        border: isReady ? "1px solid #bbf7d0" : "1px solid #fed7aa",
        background: isReady ? "#f0fdf4" : "#fff7ed",
        color: isReady ? "#166534" : "#c2410c",
        borderRadius: 999,
        padding: "5px 9px",
        fontSize: 11,
        fontWeight: 900,
        whiteSpace: "nowrap",
      }}
    >
      {isReady ? "✅" : "⚠️"} {label}
    </span>
  );
}

type PassageTextHotspot = {
  start: number;
  end: number;
  entry: LexiconEntry;
};

type SentenceChoice = {
  id: string;
  /** Neutral, position-based — always "Sentence N". Never replaced by a role. */
  sentenceNumber: number;
  /** Optional secondary tag (e.g. "Evidence sentence"). Shown beside the
   * sentence number only, never as the primary control text. */
  roleLabel: string;
  original: string;
  breakdown?: SentenceBreakdownV2;
};

// Conservative word-count threshold for the "Dense sentence" heuristic —
// deliberately on the high side so short/medium sentences never get
// mislabelled ("neutral is better than wrong").
const DENSE_SENTENCE_WORD_THRESHOLD = 26;

const TRANSITION_SENTENCE_STARTERS = [
  "however",
  "nevertheless",
  "nonetheless",
  "meanwhile",
  "furthermore",
  "moreover",
  "in addition",
  "as a result",
  "consequently",
  "therefore",
  "because of this",
  "despite this",
  "although",
  "this changed when",
  "since then",
  "in contrast",
  "on the other hand",
  "thanks to",
  "by contrast",
];

function countWords(text: string) {
  return text.split(/\s+/).filter(Boolean).length;
}

function isLikelyTransitionSentence(text: string) {
  const normalized = text.trim().toLowerCase();

  return TRANSITION_SENTENCE_STARTERS.some((starter) =>
    normalized.startsWith(starter),
  );
}

function isLikelyDenseSentence(text: string) {
  return countWords(text) >= DENSE_SENTENCE_WORD_THRESHOLD;
}

/**
 * Infers a short, honest role label for a sentence. A teacher/AI-authored
 * `sentenceRole` always wins (future upload compatibility). Otherwise a
 * handful of conservative heuristics run in priority order. Returns "" when
 * nothing applies so the caller can fall back to a neutral "Sentence N".
 */
function inferSentenceRoleLabel({
  isFirstInParagraph,
  original,
  breakdown,
}: {
  isFirstInParagraph: boolean;
  original: string;
  breakdown?: SentenceBreakdownV2;
}): string {
  if (breakdown?.sentenceRole) return breakdown.sentenceRole;
  if (breakdown?.isEvidenceSentence) return "Câu bằng chứng";
  if (isFirstInParagraph) return "Câu quan trọng";
  if (isLikelyTransitionSentence(original)) return "Câu chuyển ý";
  if (isLikelyDenseSentence(original)) return "Câu dài, nhiều ý";

  return "";
}

function getEntriesForParagraph({
  entries,
  paragraphId,
  passageNumber,
}: {
  entries: LexiconEntry[];
  paragraphId: string;
  passageNumber: number;
}) {
  return entries.filter((entry) =>
    entry.occurrences.some(
      (occurrence) =>
        occurrence.paragraphId === paragraphId &&
        occurrence.passageNumber === passageNumber,
    ),
  );
}

function getParagraphBreakdowns({
  items,
  paragraphId,
}: {
  items: SentenceBreakdownV2[];
  paragraphId: string;
}) {
  return items.filter((item) => item.paragraphId === paragraphId);
}

function findHotspots({
  text,
  entries,
}: {
  text: string;
  entries: LexiconEntry[];
}) {
  const candidates: PassageTextHotspot[] = [];
  const lowerText = text.toLowerCase();

  entries.forEach((entry) => {
    const phrase = entry.text.trim();
    const lowerPhrase = phrase.toLowerCase();

    if (!lowerPhrase) return;

    let searchIndex = 0;

    while (searchIndex < lowerText.length) {
      const start = lowerText.indexOf(lowerPhrase, searchIndex);

      if (start === -1) break;

      candidates.push({
        start,
        end: start + phrase.length,
        entry,
      });

      searchIndex = start + Math.max(phrase.length, 1);
    }
  });

  const accepted: PassageTextHotspot[] = [];

  candidates
    .sort((first, second) => {
      if (first.start !== second.start) return first.start - second.start;

      return second.end - second.start - (first.end - first.start);
    })
    .forEach((candidate) => {
      const overlaps = accepted.some(
        (item) => candidate.start < item.end && candidate.end > item.start,
      );

      if (!overlaps) {
        accepted.push(candidate);
      }
    });

  return accepted.sort((first, second) => first.start - second.start);
}

type ManualNoteSpan = {
  start: number;
  end: number;
  // Batch 4: narrowed to the passage variant — this whole span-resolution
  // pipeline only ever renders marks inside one paragraph's text, which a
  // question-sourced selection (no paragraphId/startOffset) can never
  // participate in. See renderPassageTextWithHotspotsAndNotes's own
  // manualSelections param for where the narrowing actually happens.
  selection: PassageManualLexiconSelection;
};

/**
 * Resolves where a manual selection's text actually sits in the current
 * paragraph text. Prefers the offsets captured at save time (re-checked
 * against a slice of the current text, in case content drifted since);
 * falls back to a first-occurrence text match for legacy selections saved
 * before offsets existed — a best-effort limitation, not a guarantee, for
 * paragraphs where the same phrase appears more than once.
 */
function resolveManualSelectionRange({
  text,
  selection,
}: {
  text: string;
  selection: PassageManualLexiconSelection;
}) {
  if (
    selection.startOffset != null &&
    selection.endOffset != null &&
    text.slice(selection.startOffset, selection.endOffset) ===
      selection.selectedText
  ) {
    return { start: selection.startOffset, end: selection.endOffset };
  }

  const phrase = selection.selectedText.trim();

  if (!phrase) return null;

  const start = text.toLowerCase().indexOf(phrase.toLowerCase());

  if (start === -1) return null;

  return { start, end: start + phrase.length };
}

/** Same shape as findHotspots's own dedup pass — two manual selections
 * that resolve to overlapping ranges in the same paragraph shouldn't
 * double-render either. */
function findManualNoteSpans({
  text,
  manualSelections,
}: {
  text: string;
  manualSelections: PassageManualLexiconSelection[];
}): ManualNoteSpan[] {
  const candidates: ManualNoteSpan[] = [];

  manualSelections.forEach((selection) => {
    const range = resolveManualSelectionRange({ text, selection });

    if (!range) return;

    candidates.push({ start: range.start, end: range.end, selection });
  });

  const accepted: ManualNoteSpan[] = [];

  candidates
    .sort((first, second) => {
      if (first.start !== second.start) return first.start - second.start;

      return second.end - second.start - (first.end - first.start);
    })
    .forEach((candidate) => {
      const overlaps = accepted.some(
        (item) => candidate.start < item.end && candidate.end > item.start,
      );

      if (!overlaps) {
        accepted.push(candidate);
      }
    });

  return accepted.sort((first, second) => first.start - second.start);
}

type PassageRenderable =
  | { kind: "teacher"; start: number; end: number; entry: LexiconEntry }
  | {
      kind: "manualHighlight";
      start: number;
      end: number;
      selection: PassageManualLexiconSelection;
    }
  | { kind: "manualBadge"; at: number; selection: PassageManualLexiconSelection };

/**
 * Interleaves teacher-authored lexicon hotspots (unchanged from before)
 * with manual-selection note markers for one paragraph. A manual note
 * marker is never silently dropped:
 * - if it doesn't overlap any teacher hotspot, it renders as a full
 *   highlight (matching the selected span) with a "NOTE" pill inside it.
 * - if it overlaps a teacher hotspot, the hotspot is left completely
 *   untouched (never split/wrapped) and a small standalone "NOTE" badge
 *   is inserted instead, nudged forward to the nearest safe boundary at
 *   or after the selection's end so it never lands inside — and splits —
 *   a teacher hotspot's button.
 * Badges and hotspot buttons are always siblings in the interleaved node
 * sequence, never nested inside one another, so this can't produce an
 * invalid <button> inside a <button>.
 */
function renderPassageTextWithHotspotsAndNotes({
  text,
  entries,
  manualSelections,
  selectedEntryId,
  onSelectEntry,
  onSelectManualNote,
}: {
  text: string;
  entries: LexiconEntry[];
  manualSelections: PassageManualLexiconSelection[];
  selectedEntryId: string | null;
  onSelectEntry: (entryId: string) => void;
  onSelectManualNote: (
    selection: ManualLexiconSelection,
    anchorRect: DOMRect,
  ) => void;
}) {
  const teacherSpans = findHotspots({ text, entries });
  const manualSpans = findManualNoteSpans({ text, manualSelections });

  if (teacherSpans.length === 0 && manualSpans.length === 0) return text;

  const renderables: PassageRenderable[] = teacherSpans.map((hotspot) => ({
    kind: "teacher" as const,
    start: hotspot.start,
    end: hotspot.end,
    entry: hotspot.entry,
  }));

  manualSpans.forEach((manualSpan) => {
    const overlappingTeacherSpan = teacherSpans.find(
      (hotspot) =>
        manualSpan.start < hotspot.end && manualSpan.end > hotspot.start,
    );

    if (!overlappingTeacherSpan) {
      renderables.push({
        kind: "manualHighlight",
        start: manualSpan.start,
        end: manualSpan.end,
        selection: manualSpan.selection,
      });

      return;
    }

    let insertionPoint = manualSpan.end;
    let boundingHotspot = teacherSpans.find(
      (hotspot) =>
        insertionPoint > hotspot.start && insertionPoint < hotspot.end,
    );

    while (boundingHotspot) {
      insertionPoint = boundingHotspot.end;
      boundingHotspot = teacherSpans.find(
        (hotspot) =>
          insertionPoint > hotspot.start && insertionPoint < hotspot.end,
      );
    }

    renderables.push({
      kind: "manualBadge",
      at: insertionPoint,
      selection: manualSpan.selection,
    });
  });

  renderables.sort((first, second) => {
    const firstPos = first.kind === "manualBadge" ? first.at : first.start;
    const secondPos = second.kind === "manualBadge" ? second.at : second.start;

    if (firstPos !== secondPos) return firstPos - secondPos;

    // A zero-width badge landing exactly where another span ends should
    // render after that span, not before it.
    if (first.kind === "manualBadge" && second.kind !== "manualBadge") {
      return 1;
    }

    if (second.kind === "manualBadge" && first.kind !== "manualBadge") {
      return -1;
    }

    return 0;
  });

  const nodes: ReactNode[] = [];
  let cursor = 0;

  renderables.forEach((renderable, index) => {
    if (renderable.kind === "manualBadge") {
      if (renderable.at > cursor) {
        nodes.push(text.slice(cursor, renderable.at));
        cursor = renderable.at;
      }

      nodes.push(
        <button
          key={`manual-badge-${renderable.selection.id}-${index}`}
          type="button"
          className={styles.manualNoteHotspotBadge}
          data-annotation-ui="true"
          onClick={(event) =>
            onSelectManualNote(
              renderable.selection,
              event.currentTarget.getBoundingClientRect(),
            )
          }
        >
          GHI CHÚ
        </button>,
      );

      return;
    }

    if (renderable.start > cursor) {
      nodes.push(text.slice(cursor, renderable.start));
    }

    if (renderable.kind === "teacher") {
      const isSelected = selectedEntryId === renderable.entry.id;

      nodes.push(
        <button
          key={`${renderable.entry.id}-${renderable.start}`}
          type="button"
          className={`${styles.vocabHotspot} ${
            isSelected ? styles.vocabHotspotActive : ""
          }`}
          onClick={() => onSelectEntry(renderable.entry.id)}
        >
          {text.slice(renderable.start, renderable.end)}
        </button>,
      );
    } else {
      nodes.push(
        <button
          key={`manual-${renderable.selection.id}`}
          type="button"
          className={styles.manualNoteHotspot}
          onClick={(event) =>
            onSelectManualNote(
              renderable.selection,
              event.currentTarget.getBoundingClientRect(),
            )
          }
        >
          {text.slice(renderable.start, renderable.end)}
          <span className={styles.manualNoteHotspotBadge} data-annotation-ui="true">
            GHI CHÚ
          </span>
        </button>,
      );
    }

    cursor = renderable.end;
  });

  if (cursor < text.length) {
    nodes.push(text.slice(cursor));
  }

  return nodes;
}

// --- Manual Selection: DOM selection -> passage-text offsets -----------

/** Walks up from a selection endpoint to the paragraph container it lives
 * in. Returns null for anything outside a paragraph's passage text (e.g.
 * the Study Tools aside), which the caller treats as "reject, no popover". */
function findClosestParagraphElement(node: Node | null): HTMLElement | null {
  const element =
    node instanceof Element ? node : (node?.parentElement ?? null);

  if (!element) return null;

  return element.closest<HTMLElement>("[data-paragraph-id]");
}

// Manual Selection integrity hardening — synthetic UI that
// renderPassageTextWithHotspotsAndNotes inserts inline (the "NOTE" badge
// on an existing manual highlight, or a standalone NOTE marker) is real
// DOM text but does NOT exist in paragraph.text, the raw string every
// saved offset must index into. Mirrors SelectionToolbar.tsx's own
// shouldIgnoreTextNode/data-annotation-ui="true" convention for the exact
// same class of problem, rather than inventing a second one. Only the
// synthetic label itself is ever marked this way — the real, learner-
// visible highlighted text it sits beside is never excluded (see the two
// call sites below).
function shouldIgnorePassageTextNode(textNode: Text): boolean {
  const parent = textNode.parentElement;
  if (!parent) return false;
  return Boolean(parent.closest('[data-annotation-ui="true"]'));
}

/**
 * How many of the first `rawOffset` characters of `root`'s FULL
 * (unfiltered, decoration-included) rendered text come from an ignored
 * synthetic node — the exact delta `getTextOffsetWithinElement` must
 * subtract so its result indexes into `paragraph.text`, never into
 * decorated DOM text. Deliberately a separate helper rather than a single
 * combined walk: `getTextOffsetWithinElement`'s own Range.toString()-based
 * measurement already correctly resolves BOTH boundary shapes a Range can
 * produce (a (Text, charOffset) pair, or an (Element, childIndex) pair —
 * see that function's own doc comment) — a plain TreeWalker offset lookup
 * does not have that property. Re-deriving boundary resolution here would
 * either duplicate or regress it; computing a pure "how much synthetic
 * text preceded this point" correction instead lets the two mechanisms
 * compose safely.
 */
function getIgnoredCharCountBefore(root: HTMLElement, rawOffset: number): number {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let cursor = 0;
  let ignoredBefore = 0;
  let currentNode = walker.nextNode() as Text | null;

  while (currentNode && cursor < rawOffset) {
    const length = currentNode.textContent?.length ?? 0;

    if (shouldIgnorePassageTextNode(currentNode)) {
      const overlapEnd = Math.min(cursor + length, rawOffset);
      ignoredBefore += Math.max(0, overlapEnd - cursor);
    }

    cursor += length;
    currentNode = walker.nextNode() as Text | null;
  }

  return ignoredBefore;
}

/**
 * Character offset of a Range boundary point (container, offset) relative
 * to the start of `element`, in `paragraph.text`'s own coordinate space —
 * never the rendered-DOM coordinate space, which can include synthetic
 * annotation text `paragraph.text` doesn't have (see
 * getIgnoredCharCountBefore's own doc comment). A boundary that lands
 * mid-text is a (Text, charOffset) pair; a boundary that lands exactly on
 * an element edge (e.g. right at the start/end of a hotspot `<button>`) is
 * instead a (Element, childIndex) pair — a plain text-node walk only
 * handles the first case and silently rejects the second. Measuring via a
 * throwaway Range's `toString()` still handles both uniformly (the browser
 * itself resolves either boundary form to the same underlying text); the
 * synthetic-text correction is then subtracted from that raw measurement
 * rather than folded into a from-scratch walk.
 */
function getTextOffsetWithinElement({
  element,
  container,
  offset,
}: {
  element: HTMLElement;
  container: Node;
  offset: number;
}): number | null {
  try {
    const measuringRange = document.createRange();

    measuringRange.setStart(element, 0);
    measuringRange.setEnd(container, offset);

    const rawOffset = measuringRange.toString().length;

    return rawOffset - getIgnoredCharCountBefore(element, rawOffset);
  } catch {
    return null;
  }
}

function getRangeOffsetsWithinElement({
  element,
  range,
}: {
  element: HTMLElement;
  range: Range;
}) {
  const start = getTextOffsetWithinElement({
    element,
    container: range.startContainer,
    offset: range.startOffset,
  });

  const end = getTextOffsetWithinElement({
    element,
    container: range.endContainer,
    offset: range.endOffset,
  });

  if (start === null || end === null || end <= start) return null;

  return { start, end };
}

/** Sentence boundaries with offsets, reusing the exact same splitter
 * createSentenceChoices uses, so a manual selection's sentenceId lines up
 * with the Breakdown tab's `${paragraphId}-sentence-${n}` scheme. */
function getParagraphSentenceSpans(paragraphText: string) {
  const sentences = splitParagraphSentences(paragraphText);
  const spans: { start: number; end: number; text: string }[] = [];
  let cursor = 0;

  sentences.forEach((sentence) => {
    const start = paragraphText.indexOf(sentence, cursor);

    if (start === -1) return;

    const end = start + sentence.length;

    spans.push({ start, end, text: sentence });
    cursor = end;
  });

  return spans;
}

function findContextSentenceForRange({
  paragraphId,
  paragraphText,
  start,
  end,
}: {
  paragraphId: string;
  paragraphText: string;
  start: number;
  end: number;
}) {
  const spans = getParagraphSentenceSpans(paragraphText);

  const overlapping = spans.filter(
    (span) => start < span.end && end > span.start,
  );

  if (overlapping.length === 0) {
    return { contextSentence: paragraphText, sentenceId: undefined };
  }

  // A sentenceId is only assigned when the cleaned selection sits inside
  // exactly one sentence — spanning a sentence boundary leaves it
  // undefined rather than guessing which sentence "owns" it.
  const sentenceId =
    overlapping.length === 1
      ? `${paragraphId}-sentence-${spans.indexOf(overlapping[0]) + 1}`
      : undefined;

  return {
    contextSentence: overlapping.map((span) => span.text).join(" "),
    sentenceId,
  };
}

// --- Manual Selection: viewport-aware popover placement ----------------

// The context-sentence block inside the popover is itself capped
// (max-height: 64px, scrollable) by CSS, so the popover's overall height
// is fairly predictable despite variable content — this estimate plus the
// .selectionPopover max-height/overflow-y safety net together keep the
// note field reachable even if the estimate runs a little short.
const SELECTION_POPOVER_WIDTH_ESTIMATE = 300;
const SELECTION_POPOVER_HEIGHT_ESTIMATE = 300;
const SELECTION_POPOVER_VIEWPORT_MARGIN = 16;
// Matches this stylesheet's existing mobile breakpoint, so the JS-side
// "narrow viewport" check and the CSS media query agree.
const NARROW_VIEWPORT_WIDTH = 640;

/**
 * Decides where the Manual Selection popover should appear relative to a
 * raw text selection: below by default, flipped above when there isn't
 * enough room below (and above has more room to offer), clamped
 * horizontally so it never overflows the viewport, and swapped for a
 * docked bottom-centered layout entirely on narrow/mobile viewports where
 * an anchored popover risks hiding the note field.
 */
function computeSelectionPopoverPlacement(anchorRect: DOMRect) {
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;

  if (viewportWidth <= NARROW_VIEWPORT_WIDTH) {
    return { top: 0, left: 0, isDocked: true };
  }

  const spaceBelow = viewportHeight - anchorRect.bottom;
  const spaceAbove = anchorRect.top;
  const fitsBelow =
    spaceBelow >=
    SELECTION_POPOVER_HEIGHT_ESTIMATE + SELECTION_POPOVER_VIEWPORT_MARGIN;

  // Prefer below; only flip above when below doesn't fit AND above
  // actually has more room to offer (never flip into an even tighter spot).
  const placeAbove = !fitsBelow && spaceAbove > spaceBelow;

  const rawTop = placeAbove
    ? anchorRect.top - SELECTION_POPOVER_HEIGHT_ESTIMATE - 8
    : anchorRect.bottom + 8;

  const maxTop = Math.max(
    SELECTION_POPOVER_VIEWPORT_MARGIN,
    viewportHeight -
      SELECTION_POPOVER_HEIGHT_ESTIMATE -
      SELECTION_POPOVER_VIEWPORT_MARGIN,
  );

  const top = Math.min(
    Math.max(rawTop, SELECTION_POPOVER_VIEWPORT_MARGIN),
    maxTop,
  );

  const left = Math.min(
    Math.max(anchorRect.left, SELECTION_POPOVER_VIEWPORT_MARGIN),
    viewportWidth -
      SELECTION_POPOVER_WIDTH_ESTIMATE -
      SELECTION_POPOVER_VIEWPORT_MARGIN,
  );

  return { top, left, isDocked: false };
}

/**
 * Paragraph sentences (split from the actual passage text) are the source
 * of truth for sentence count — a paragraph with 3 sentences must always
 * produce 3 choices. Authored SentenceBreakdownV2 items only enrich a
 * matching sentence when their `original` text matches; sentences with no
 * authored breakdown are still returned (with `breakdown: undefined`) so
 * the UI can show a "not ready yet" state instead of silently hiding them.
 */
function createSentenceChoices({
  paragraphId,
  paragraphText,
  breakdowns,
}: {
  paragraphId: string;
  paragraphText: string;
  breakdowns: SentenceBreakdownV2[];
}): SentenceChoice[] {
  const sentences = splitParagraphSentences(paragraphText);

  // Resolve every breakdown through the shared canonical resolver before
  // attaching anything — never substring matching, never fuzzy. A
  // breakdown whose original matches more than one real sentence
  // (ambiguous) attaches to none of them, same as an unmatched one. A
  // sentence hit by more than one breakdown (a duplicate target) ALSO
  // attaches none — picking one of two conflicting records, even
  // deterministically, would let authoring order decide what the learner
  // sees. The real sentence still gets a SentenceChoice (breakdown:
  // undefined, "Breakdown not ready yet") until the conflict is fixed.
  const matchesBySentenceIndex = new Map<number, SentenceBreakdownV2[]>();

  for (const breakdown of breakdowns) {
    const resolution = resolveSentenceBreakdownTarget({
      paragraphText,
      breakdownOriginal: breakdown.original,
    });

    if (resolution.status !== "matched") continue;

    const matches = matchesBySentenceIndex.get(resolution.sentenceIndex) ?? [];
    matches.push(breakdown);
    matchesBySentenceIndex.set(resolution.sentenceIndex, matches);
  }

  return sentences.map((sentence, index) => {
    const matches = matchesBySentenceIndex.get(index);
    const matchedBreakdown = matches?.length === 1 ? matches[0] : undefined;

    const roleLabel = inferSentenceRoleLabel({
      isFirstInParagraph: index === 0,
      original: sentence,
      breakdown: matchedBreakdown,
    });

    return {
      id: matchedBreakdown?.id ?? `${paragraphId}-sentence-${index + 1}`,
      sentenceNumber: index + 1,
      roleLabel,
      original: sentence,
      breakdown: matchedBreakdown,
    };
  });
}

function DetailRow({
  label,
  children,
}: {
  label: string;
  children?: ReactNode;
}) {
  if (!children) return null;

  return (
    <div className={styles.detailRow}>
      <strong>{label}</strong>
      <div>{children}</div>
    </div>
  );
}

function TagList({ items }: { items: string[] }) {
  if (items.length === 0) return null;

  return (
    <div className={styles.detailTagList}>
      {items.map((item) => (
        <span key={item} className={styles.detailTag}>
          {item}
        </span>
      ))}
    </div>
  );
}

function VocabDetailCard({
  entry,
  onClose,
}: {
  entry: LexiconEntry | null;
  onClose: () => void;
}) {
  if (!entry) {
    return (
      <EmptyStudyState
        title="Bấm vào một từ được đánh dấu"
        description="Những từ và cụm từ quan trọng trong bài đọc sẽ trở thành điểm học từ vựng khi có dữ liệu từ vựng."
      />
    );
  }

  const translateHref = getGoogleTranslateUrl(entry.text);

  return (
    <section className={styles.learningDetailCard}>
      <div className={styles.detailHeader}>
        <div>
          <p className={styles.detailKicker}>Chi tiết từ vựng</p>
          <h3 className={styles.detailTitle}>{entry.text}</h3>
          <p className={styles.detailMeta}>
            {entry.level ?? "Chưa có cấp độ"} · {entry.type} ·{" "}
            {formatLexiconSourceLabel(entry.source)}
          </p>
        </div>

        <button type="button" className={styles.detailCloseButton} onClick={onClose}>
          Đóng
        </button>
      </div>

      {entry.ipaUK || entry.ipaUS ? (
        <div className={styles.ipaRow}>
          {entry.ipaUK ? (
            <span className={styles.ipaBadge}>UK {entry.ipaUK}</span>
          ) : null}
          {entry.ipaUS ? (
            <span className={styles.ipaBadge}>US {entry.ipaUS}</span>
          ) : null}
        </div>
      ) : null}

      <div className={styles.voiceActionRow}>
        <VoiceButton text={entry.text} region="UK" />
        <VoiceButton text={entry.text} region="US" />
        <a
          href={translateHref}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.translateLink}
        >
          🌐 Google Translate
        </a>
      </div>

      <div className={styles.detailGrid}>
        <DetailRow label="Tiếng Việt">{entry.meaningVi}</DetailRow>
        <DetailRow label="Tiếng Anh đơn giản">{entry.simpleMeaningEn}</DetailRow>
        <DetailRow label="Ngữ cảnh">
          {entry.contextMeaningVi ?? entry.contextMeaningEn}
        </DetailRow>
        <DetailRow label="Cụm từ đi kèm">
          <TagList items={entry.collocations} />
        </DetailRow>
        <DetailRow label="Từ đồng nghĩa / thay thế">
          <TagList items={entry.synonyms} />
        </DetailRow>
        <DetailRow label="Từ trái nghĩa">
          <TagList items={entry.antonyms ?? []} />
        </DetailRow>
        <DetailRow label="Ghi chú cách dùng">{entry.usageNote}</DetailRow>
        <DetailRow label="Lỗi thường gặp">
          <TagList items={entry.commonMistakes ?? []} />
        </DetailRow>
      </div>

      {entry.exampleBank.length > 0 ? (
        <div className={styles.exampleBank}>
          <strong>Ví dụ mở rộng</strong>
          {entry.exampleBank.map((example) => (
            <div key={`${example.en}-${example.vi}`} className={styles.exampleItem}>
              <p>{example.en}</p>
              <p>{example.vi}</p>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}

function SentenceHeading({ sentence }: { sentence: SentenceChoice }) {
  return (
    <h3 className={styles.detailTitle}>
      Câu {sentence.sentenceNumber}
      {sentence.roleLabel ? (
        <span className={styles.sentenceRoleTag}>{sentence.roleLabel}</span>
      ) : null}
    </h3>
  );
}

function BreakdownDetailCard({
  sentence,
}: {
  sentence: SentenceChoice | null;
}) {
  if (!sentence) {
    return (
      <EmptyStudyState
        title="Chọn một câu"
        description="Chọn một câu ở trên để xem phân tích đầy đủ."
      />
    );
  }

  if (!sentence.breakdown) {
    return (
      <div className={styles.breakdownPendingNote}>
        <SentenceHeading sentence={sentence} />
        <p className={styles.breakdownPendingText}>
          Câu này chưa có phân tích.
        </p>
      </div>
    );
  }

  const breakdown = sentence.breakdown;

  return (
    <section className={styles.learningDetailCard}>
      <div>
        <p className={styles.detailKicker}>Phân tích câu</p>
        <SentenceHeading sentence={sentence} />
      </div>

      <div className={styles.detailGrid}>
        <DetailRow label="Nguyên văn">{breakdown.original}</DetailRow>
        <DetailRow label="Tiếng Anh đơn giản">{breakdown.simpleEnglish}</DetailRow>
        <DetailRow label="Tiếng Việt">{breakdown.vietnamese}</DetailRow>
      </div>

      {breakdown.chunks.length > 0 ? (
        <div className={styles.chunkList}>
          <strong>Tách theo cụm từ</strong>
          {breakdown.chunks.map((chunk) => (
            <div key={`${chunk.text}-${chunk.meaningVi}`} className={styles.chunkItem}>
              <span>{chunk.text}</span>
              <span>{chunk.meaningVi}</span>
              {chunk.note ? <span>{chunk.note}</span> : null}
            </div>
          ))}
        </div>
      ) : null}

      <div className={styles.detailGrid}>
        <DetailRow label="Cấu trúc ngữ pháp">{breakdown.grammarSkeleton}</DetailRow>
        <DetailRow label="Chức năng của câu">
          {breakdown.readingFunctionVi ?? breakdown.readingFunction}
        </DetailRow>
      </div>
    </section>
  );
}
function renderMapItems({
  items,
  getParagraphLabel,
  onFocusParagraph,
}: {
  items: PassageMapItemV2[];
  getParagraphLabel: (paragraphId: string) => string;
  onFocusParagraph: (paragraphId: string) => void;
}) {
  if (items.length === 0) {
    return (
      <EmptyStudyState
        title="Bản đồ đoạn văn chưa sẵn sàng"
        description="Khi bài học có dữ liệu bản đồ đoạn văn, khu vực này sẽ tự động hiện ý chính từng đoạn, cách triển khai của tác giả và hướng đọc."
      />
    );
  }

  return (
    <div className={styles.mapList}>
      {items.map((item) => (
        <article key={item.id} className={styles.mapCard}>
          <div className={styles.mapCardHeader}>
            <span className={styles.mapParagraphLabel}>
              {getParagraphLabel(item.paragraphId)}
            </span>

            <div>
              <h3 className={styles.mapTitleEn}>{item.titleEn}</h3>
              {item.titleVi ? (
                <p className={styles.mapTitleVi}>{item.titleVi}</p>
              ) : null}
            </div>
          </div>

          <div className={styles.mapSection}>
            <p className={styles.mapSectionLabel}>Main idea · Ý chính</p>
            {item.mainIdeaEn ? (
              <p className={styles.mapTextEn}>{item.mainIdeaEn}</p>
            ) : null}
            {item.mainIdeaVi ? (
              <p className={styles.mapTextVi}>{item.mainIdeaVi}</p>
            ) : null}
          </div>

          {item.writerMove || item.writerMoveVi ? (
            <div className={styles.mapSection}>
              <p className={styles.mapSectionLabel}>Cách triển khai của tác giả</p>
              {item.writerMove ? (
                <p className={styles.mapTextEn}>{item.writerMove}</p>
              ) : null}
              {item.writerMoveVi ? (
                <p className={styles.mapTextVi}>{item.writerMoveVi}</p>
              ) : null}
            </div>
          ) : null}

          {item.transitionFromPrevious || item.transitionFromPreviousVi ? (
            <div className={styles.mapSection}>
              <p className={styles.mapSectionLabel}>
                Transition from previous · Cách chuyển ý
              </p>
              {item.transitionFromPrevious ? (
                <p className={styles.mapTextEn}>{item.transitionFromPrevious}</p>
              ) : null}
              {item.transitionFromPreviousVi ? (
                <p className={styles.mapTextVi}>
                  {item.transitionFromPreviousVi}
                </p>
              ) : null}
            </div>
          ) : null}

          {item.transitionToNext || item.transitionToNextVi ? (
            <div className={styles.mapSection}>
              <p className={styles.mapSectionLabel}>
                Transition to next · Chuyển sang đoạn sau
              </p>
              {item.transitionToNext ? (
                <p className={styles.mapTextEn}>{item.transitionToNext}</p>
              ) : null}
              {item.transitionToNextVi ? (
                <p className={styles.mapTextVi}>{item.transitionToNextVi}</p>
              ) : null}
            </div>
          ) : null}

          {item.beginnerTip || item.beginnerTipVi ? (
            <div className={`${styles.mapSection} ${styles.mapTipSection}`}>
              <p className={styles.mapSectionLabel}>Mẹo cho người mới bắt đầu</p>
              {item.beginnerTip ? (
                <p className={styles.mapTextEn}>{item.beginnerTip}</p>
              ) : null}
              {item.beginnerTipVi ? (
                <p className={styles.mapTextVi}>{item.beginnerTipVi}</p>
              ) : null}
            </div>
          ) : null}

          <button
            type="button"
            className={styles.mapJumpButton}
            onClick={() => onFocusParagraph(item.paragraphId)}
          >
            Đến {getParagraphLabel(item.paragraphId)}
          </button>
        </article>
      ))}
    </div>
  );
}

/**
 * Readiness summary for one paragraph's sentence breakdowns, used by the
 * Breakdown-tab paragraph picker. Reuses createSentenceChoices so the
 * picker's counts always agree with what the chooser itself will show.
 */
function summarizeParagraphBreakdownReadiness({
  paragraph,
  breakdowns,
}: {
  paragraph: { id: string; text: string };
  breakdowns: SentenceBreakdownV2[];
}) {
  const choices = createSentenceChoices({
    paragraphId: paragraph.id,
    paragraphText: paragraph.text,
    breakdowns: getParagraphBreakdowns({
      items: breakdowns,
      paragraphId: paragraph.id,
    }),
  });

  return {
    totalSentences: choices.length,
    readySentences: choices.filter((choice) => Boolean(choice.breakdown))
      .length,
  };
}

/**
 * Breakdown-tab entry point: a paragraph picker, not a flat sentence list.
 * Opening a paragraph here calls the exact same onOpenParagraph handler as
 * the per-paragraph Breakdown button, so there is only one chooser/detail
 * interaction pattern in the whole page.
 */
function renderBreakdownParagraphPicker({
  paragraphs,
  breakdowns,
  getParagraphLabel,
  onOpenParagraph,
}: {
  paragraphs: { id: string; text: string }[];
  breakdowns: SentenceBreakdownV2[];
  getParagraphLabel: (paragraphId: string) => string;
  onOpenParagraph: (paragraphId: string) => void;
}) {
  if (breakdowns.length === 0) {
    return (
      <EmptyStudyState
        title="Phân tích câu chưa sẵn sàng"
        description="Khi bài học có dữ liệu phân tích câu, những câu khó sẽ tự động được tách thành tiếng Anh đơn giản, nghĩa tiếng Việt, cụm từ và cấu trúc ngữ pháp."
      />
    );
  }

  return (
    <div className={styles.mapList}>
      <div className={styles.sentenceChooserIntro}>
        <h5 className={styles.sentenceChooserIntroTitle}>
          Chọn một đoạn văn
        </h5>
        <p className={styles.sentenceChooserIntroText}>
          Chọn một đoạn văn để xem Phân tích câu của đoạn đó.
        </p>
      </div>

      {paragraphs.map((paragraph) => {
        const { totalSentences, readySentences } =
          summarizeParagraphBreakdownReadiness({ paragraph, breakdowns });

        return (
          <article key={paragraph.id} className={styles.mapCard}>
            <p className={styles.detailKicker}>
              {getParagraphLabel(paragraph.id)}
            </p>

            <p className={styles.detailMeta}>
              {totalSentences} câu · {readySentences} đã sẵn sàng
            </p>

            <button
              type="button"
              className={styles.mapJumpButton}
              onClick={() => onOpenParagraph(paragraph.id)}
            >
              Chọn một câu
            </button>
          </article>
        );
      })}
    </div>
  );
}

function renderVocab({
  entries,
  activePassageNumber,
  getParagraphLabel,
  onFocusParagraph,
  onOpenLexiconOverview,
}: {
  entries: LexiconEntry[];
  activePassageNumber: number;
  getParagraphLabel: (paragraphId: string) => string;
  onFocusParagraph: (paragraphId: string) => void;
  onOpenLexiconOverview: () => void;
}) {
  if (entries.length === 0) {
    return (
      <EmptyStudyState
        title="Gói từ vựng chưa sẵn sàng"
        description="Khi có dữ liệu từ vựng, Chế độ Học sẽ tự động hiện từ cốt lõi, cụm từ đi kèm, nghĩa theo ngữ cảnh và các lựa chọn lưu vào gói từ vựng."
      />
    );
  }

  return (
    <div className={styles.mapList}>
      <button
        type="button"
        className={styles.lexiconOverviewTrigger}
        onClick={onOpenLexiconOverview}
      >
        Xem toàn bộ Từ vựng ({entries.length} từ)
      </button>

      {entries.slice(0, 14).map((entry) => {
        const preferredOccurrence =
          entry.occurrences.find(
            (occurrence) => occurrence.passageNumber === activePassageNumber,
          ) ?? entry.occurrences[0];

        return (
          <article key={entry.id} className={styles.mapCard}>
            <div className={styles.listCardTitleRow}>
              <div>
                <h3 className={styles.detailTitle}>{entry.text}</h3>
                <p className={styles.detailMeta}>
                  {entry.type} · {entry.level ?? "Chưa có cấp độ"} ·{" "}
                  {entry.learningPriority}
                </p>
              </div>

              {entry.isAnswerCritical ? (
                <span className={styles.answerCriticalBadge}>
                  quan trọng cho đáp án
                </span>
              ) : null}
            </div>

            <div className={styles.detailGrid}>
              <DetailRow label="Tiếng Việt">{entry.meaningVi}</DetailRow>
              <DetailRow label="Tiếng Anh đơn giản">
                {entry.simpleMeaningEn}
              </DetailRow>
              <DetailRow label="Cụm từ đi kèm">
                <TagList items={entry.collocations.slice(0, 4)} />
              </DetailRow>
            </div>

            {preferredOccurrence?.paragraphId ? (
              <button
                type="button"
                className={styles.mapJumpButton}
                onClick={() => onFocusParagraph(preferredOccurrence.paragraphId)}
              >
                Xem trong {getParagraphLabel(preferredOccurrence.paragraphId)}
              </button>
            ) : null}
          </article>
        );
      })}

      {entries.length > 14 ? (
        <p className={styles.listCardNote}>
          Đang hiện 14/{entries.length} từ đầu tiên. Mở toàn bộ Từ vựng để
          tìm kiếm, lọc và xem Từ vựng của tôi.
        </p>
      ) : null}
    </div>
  );
}

/**
 * Renders the under-heading support content for a paragraph, driven purely
 * by `supportLevel` and generic study data (never lesson-specific text):
 * - english: nothing.
 * - hint: a short one-line Quick Map (paragraph.quickMapVi, falling back to
 *   the matching passage-map item's mainIdeaVi so lessons without an
 *   explicit quickMapVi still get a hint).
 * - bilingual: a compact, collapsible block sourced from study.passageMaps.
 */
function renderParagraphSupport({
  supportLevel,
  quickMapText,
  mapItem,
}: {
  supportLevel: SupportLevel;
  quickMapText: string | undefined;
  mapItem: PassageMapItemV2 | undefined;
}) {
  if (supportLevel === "english") return null;

  if (supportLevel === "hint") {
    if (!quickMapText) return null;

    return (
      <div className={styles.quickMapBox}>
        <strong className={styles.quickMapLabel}>Tóm tắt nhanh</strong>
        <p className={styles.quickMapText}>{quickMapText}</p>
      </div>
    );
  }

  if (!mapItem) return null;

  const hasMainIdea = Boolean(mapItem.mainIdeaEn || mapItem.mainIdeaVi);
  const hasWriterMove = Boolean(mapItem.writerMove || mapItem.writerMoveVi);
  const hasTransition = Boolean(
    mapItem.transitionToNext || mapItem.transitionToNextVi,
  );

  if (!hasMainIdea && !hasWriterMove && !hasTransition) return null;

  return (
    <details className={styles.fullSupportDetails} open>
      <summary className={styles.fullSupportSummary}>
        Full support · Hỗ trợ đầy đủ
      </summary>

      <div className={styles.fullSupportBody}>
        {hasMainIdea ? (
          <div className={styles.fullSupportRow}>
            <span className={styles.fullSupportRowLabel}>
              Main idea · Ý chính
            </span>
            {mapItem.mainIdeaEn ? (
              <p className={styles.fullSupportTextEn}>{mapItem.mainIdeaEn}</p>
            ) : null}
            {mapItem.mainIdeaVi ? (
              <p className={styles.fullSupportTextVi}>{mapItem.mainIdeaVi}</p>
            ) : null}
          </div>
        ) : null}

        {hasWriterMove ? (
          <div className={styles.fullSupportRow}>
            <span className={styles.fullSupportRowLabel}>
              Cách triển khai của tác giả
            </span>
            {mapItem.writerMove ? (
              <p className={styles.fullSupportTextEn}>{mapItem.writerMove}</p>
            ) : null}
            {mapItem.writerMoveVi ? (
              <p className={styles.fullSupportTextVi}>
                {mapItem.writerMoveVi}
              </p>
            ) : null}
          </div>
        ) : null}

        {hasTransition ? (
          <div className={styles.fullSupportRow}>
            <span className={styles.fullSupportRowLabel}>
              Transition · Chuyển ý
            </span>
            {mapItem.transitionToNext ? (
              <p className={styles.fullSupportTextEn}>
                {mapItem.transitionToNext}
              </p>
            ) : null}
            {mapItem.transitionToNextVi ? (
              <p className={styles.fullSupportTextVi}>
                {mapItem.transitionToNextVi}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </details>
  );
}

/** "Phạm vi đang học: Bài đọc 2 · Câu 14–26", in learner wording (the config's own label is English). */
function describeCurrentScope(scopeConfig: { scopeKind: string; passageNumbers: number[]; questionIds: number[] }): string {
  const numbers = [...new Set(scopeConfig.questionIds.filter((id) => typeof id === "number"))].sort((a, b) => a - b);
  // Consecutive numbers share one range ("14–26"); a gap starts another ("1–5, 14–20").
  const ranges: string[] = [];
  for (let index = 0; index < numbers.length; ) {
    let end = index;
    while (end + 1 < numbers.length && numbers[end + 1] === numbers[end] + 1) end += 1;
    ranges.push(end > index ? `${numbers[index]}–${numbers[end]}` : String(numbers[index]));
    index = end + 1;
  }
  const questions = ranges.length ? `Câu ${ranges.join(", ")}` : "";
  const where = scopeConfig.scopeKind === "passage" && scopeConfig.passageNumbers.length === 1 ? `Bài đọc ${scopeConfig.passageNumbers[0]}` : "Nhóm câu hỏi đã chọn";
  return `Phạm vi đang học: ${[where, questions].filter(Boolean).join(" · ")}`;
}

function PracticeLauncherModal({
  isOpen,
  onClose,
  lessonId,
  passageNumbers,
  currentScope,
  currentScopeLabel,
  onRequestStart,
}: {
  isOpen: boolean;
  onClose: () => void;
  lessonId: string;
  passageNumbers: number[];
  /** Scope param the learner is currently studying ("full", "passage:2", ...). */
  currentScope: string;
  currentScopeLabel: string;
  /** Return true to intercept navigation (e.g. to show a prompt first). */
  onRequestStart: (href: string) => boolean;
}) {
  const [scope, setScope] = useState(currentScope);
  const [minutes, setMinutes] = useState<number>(DEFAULT_PRACTICE_MINUTES);

  useEffect(() => {
    if (isOpen) {
      setScope(currentScope);
      setMinutes(DEFAULT_PRACTICE_MINUTES);
    }
  }, [isOpen, currentScope]);

  const passageScopeParams = passageNumbers.map((n) => `passage:${n}`);
  const showCurrentScopeOption =
    currentScope !== "full" &&
    !(passageNumbers.length > 1 && passageScopeParams.includes(currentScope));

  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const startHref = getPracticeHref({
    lessonId,
    scope,
    minutes,
  });

  return (
    <div className={styles.modalOverlay} onClick={onClose}>
      <div
        className={styles.modalCard}
        role="dialog"
        aria-modal="true"
        aria-label="Bắt đầu luyện tập"
        onClick={(event) => event.stopPropagation()}
      >
        <div className={styles.modalHeader}>
          <div>
            <p className={styles.detailKicker}>Học → Luyện tập</p>
            <h3 className={styles.modalTitle}>Bắt đầu luyện tập</h3>
          </div>

          <button
            type="button"
            className={styles.detailCloseButton}
            onClick={onClose}
          >
            Đóng
          </button>
        </div>

        <div className={styles.modalSection}>
          <p className={styles.modalSectionLabel}>Phạm vi</p>

          <div className={styles.modalOptionRow}>
            <button
              type="button"
              className={`${styles.modalOptionButton} ${
                scope === "full" ? styles.modalOptionButtonActive : ""
              }`}
              onClick={() => setScope("full")}
            >
              Toàn bộ nội dung
            </button>

            {showCurrentScopeOption ? (
              <button
                type="button"
                className={`${styles.modalOptionButton} ${
                  scope === currentScope ? styles.modalOptionButtonActive : ""
                }`}
                onClick={() => setScope(currentScope)}
              >
                {currentScopeLabel}
              </button>
            ) : null}

            {passageNumbers.length > 1
              ? passageNumbers.map((passageNumber) => (
                  <button
                    key={passageNumber}
                    type="button"
                    className={`${styles.modalOptionButton} ${
                      scope === `passage:${passageNumber}`
                        ? styles.modalOptionButtonActive
                        : ""
                    }`}
                    onClick={() => setScope(`passage:${passageNumber}`)}
                  >
                    Bài đọc {passageNumber}
                  </button>
                ))
              : null}
          </div>
        </div>

        <div className={styles.modalSection}>
          <p className={styles.modalSectionLabel}>
            Thời gian <span className={styles.modalSectionHint}>(10–180 phút)</span>
          </p>

          <div className={styles.modalOptionRow}>
            {PRACTICE_MINUTE_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                className={`${styles.modalOptionButton} ${
                  minutes === preset ? styles.modalOptionButtonActive : ""
                }`}
                onClick={() => setMinutes(preset)}
              >
                {preset} phút
              </button>
            ))}
          </div>
        </div>

        <Link
          href={startHref}
          className={styles.modalPrimaryAction}
          onClick={(event) => {
            if (onRequestStart(startHref)) {
              event.preventDefault();
              return;
            }

            onClose();
          }}
        >
          Bắt đầu luyện tập
        </Link>
      </div>
    </div>
  );
}

function LessonVocabSavePrompt({
  isOpen,
  showTierOptions,
  unsavedLookedUpCount,
  unsavedManualCount,
  onSelectOption,
  onReviewFirst,
  onNotNow,
  onDismiss,
}: {
  isOpen: boolean;
  showTierOptions: boolean;
  unsavedLookedUpCount: number;
  unsavedManualCount: number;
  onSelectOption: (kind: LessonSaveOptionKind) => void;
  onReviewFirst: () => void;
  onNotNow: () => void;
  onDismiss: () => void;
}) {
  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onDismiss();
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onDismiss]);

  if (!isOpen) return null;

  function isOptionVisible(kind: LessonSaveOptionKind) {
    if (kind === "lookedUpWords") return unsavedLookedUpCount > 0;
    if (kind === "manualSelections") return unsavedManualCount > 0;

    return showTierOptions;
  }

  function getOptionTitle(kind: LessonSaveOptionKind, fallbackTitle: string) {
    if (kind === "lookedUpWords") {
      return `Lưu ${unsavedLookedUpCount} từ đã tra`;
    }

    if (kind === "manualSelections") {
      return `Lưu ${unsavedManualCount} từ tự chọn`;
    }

    return fallbackTitle;
  }

  const visibleOptions = LESSON_SAVE_OPTIONS.filter((option) =>
    isOptionVisible(option.kind),
  );

  return (
    <div className={styles.modalOverlay} onClick={onDismiss}>
      <div
        className={styles.modalCard}
        role="dialog"
        aria-modal="true"
        aria-label="Lưu từ vựng từ bài học này"
        onClick={(event) => event.stopPropagation()}
      >
        <div className={styles.modalHeader}>
          <div>
            <p className={styles.detailKicker}>Học → Luyện tập</p>
            <h3 className={styles.modalTitle}>
              Lưu từ vựng từ bài học này?
            </h3>
          </div>

          <button
            type="button"
            className={styles.detailCloseButton}
            onClick={onDismiss}
          >
            Đóng
          </button>
        </div>

        <div className={styles.vocabSaveOptionList}>
          {visibleOptions.map((option) => (
            <button
              key={option.kind}
              type="button"
              className={`${styles.vocabSaveOptionCard} ${option.variantClassName}`}
              onClick={() => onSelectOption(option.kind)}
            >
              <span className={styles.vocabSaveOptionCardTitle}>
                {getOptionTitle(option.kind, option.title)}
                {option.isRecommended ? (
                  <span className={styles.vocabSaveOptionCardBadge}>
                    Khuyên dùng
                  </span>
                ) : null}
              </span>
              <span className={styles.vocabSaveOptionCardDescription}>
                {option.description}
              </span>
            </button>
          ))}
        </div>

        <div className={styles.modalOptionRow}>
          <button
            type="button"
            className={styles.modalOptionButton}
            onClick={onReviewFirst}
          >
            Xem lại trước
          </button>

          <button
            type="button"
            className={styles.modalTextAction}
            onClick={onNotNow}
          >
            Để sau
          </button>
        </div>
      </div>
    </div>
  );
}

export function ReadingStudyPage({
  lesson,
  searchParams,
}: ReadingStudyPageProps) {
  const [activeTab, setActiveTab] = useState<StudyToolTab | null>(null);
  const [selectedPassageNumber, setSelectedPassageNumber] = useState<
    number | null
  >(null);
  const [selectedVocabEntryId, setSelectedVocabEntryId] = useState<string | null>(
    null,
  );
  const [breakdownParagraphId, setBreakdownParagraphId] = useState<string | null>(
    null,
  );
  const [selectedSentenceId, setSelectedSentenceId] = useState<string | null>(
    null,
  );
  const [isPracticeModalOpen, setIsPracticeModalOpen] = useState(false);
  const [resumablePracticeDraft, setResumablePracticeDraft] =
    useState<ReadingAttemptDraft | null>(null);
  const [isLexiconModalOpen, setIsLexiconModalOpen] = useState(false);
  const [lexiconModalInitialTab, setLexiconModalInitialTab] =
    useState<LexiconTab>("teacher");
  // Backs both the floating "Battle Vocabulary" button and its own quiz
  // modal — refreshed independently of the Lexicon modal (see the effect
  // below) so the button is accurate even if the learner never opens the
  // Lexicon modal at all this session.
  const [lessonQuizPool, setLessonQuizPool] = useState<VocabQuizPoolItem[]>(
    [],
  );
  const [isBattleQuizOpen, setIsBattleQuizOpen] = useState(false);
  // Pool size at the moment a battle quiz was last completed this page
  // session; null until the first completion. Comparing it against the
  // current pool size (not a separate boolean) is what lets the button
  // become prominent again once new words are saved, without any extra
  // "did the pool change" tracking.
  const [battleQuizCompletedAtCount, setBattleQuizCompletedAtCount] = useState<
    number | null
  >(null);
  const [fontScale, setFontScale] = useState(DEFAULT_FONT_SCALE);
  const [theme, setTheme] = useState<"paper" | "midnight">("paper");
  const [supportLevel, setSupportLevel] = useState<SupportLevel>("hint");

  const [isExitPromptOpen, setIsExitPromptOpen] = useState(false);
  const [pendingPracticeHref, setPendingPracticeHref] = useState<
    string | null
  >(null);
  const [showTierOptionsInPrompt, setShowTierOptionsInPrompt] =
    useState(true);
  const [pendingUnsavedLookedUpEntryIds, setPendingUnsavedLookedUpEntryIds] =
    useState<string[]>([]);
  const [pendingUnsavedManualEntryIds, setPendingUnsavedManualEntryIds] =
    useState<string[]>([]);
  const [pendingLexiconSaveCount, setPendingLexiconSaveCount] = useState(0);
  const [canSaveVocabulary, setCanSaveVocabulary] = useState(false);

  const [pendingManualSelection, setPendingManualSelection] =
    useState<PendingManualSelection | null>(null);

  // This page's own copy of the learner's manual selections, needed to
  // render passage note markers — the Lexicon modal keeps its own
  // separate copy (loaded fresh each time it opens); the two aren't
  // unified into a shared store, each just re-syncs from storage at its
  // own natural boundary (see the load/refresh effects below).
  const [manualSelections, setManualSelections] = useState<
    ManualLexiconSelection[]
  >([]);
  // Which existing manual selection's saved-note popover is open, if any
  // (distinct from pendingManualSelection, which is for a brand-new,
  // not-yet-saved selection). Only one of the two popovers is ever shown.
  const [activeManualNotePopover, setActiveManualNotePopover] =
    useState<PendingManualNotePopover | null>(null);

  const router = useRouter();

  // Practice Assist Credits Phase 1: surface a "Resume Practice" affordance
  // when the learner paused an unfinished Practice attempt for this lesson
  // (e.g. via the Pause & Study link in ReadingExamPage). Lesson-wide, not
  // exact-scope — the learner may reach Study Mode by a different path than
  // the one that saved the draft, and the draft should still surface.
  useEffect(() => {
    function refreshResumablePracticeDraft() {
      const matchingDraft = listReadingAttemptDrafts().find(
        (draft) =>
          draft.lessonId === lesson.testId && draft.attemptMode === "PRACTICE",
      );

      setResumablePracticeDraft(matchingDraft ?? null);
    }

    const timeoutId = window.setTimeout(refreshResumablePracticeDraft, 0);

    window.addEventListener(
      READING_DRAFTS_CHANGED_EVENT,
      refreshResumablePracticeDraft,
    );
    window.addEventListener("storage", refreshResumablePracticeDraft);
    window.addEventListener("focus", refreshResumablePracticeDraft);

    return () => {
      window.clearTimeout(timeoutId);
      window.removeEventListener(
        READING_DRAFTS_CHANGED_EVENT,
        refreshResumablePracticeDraft,
      );
      window.removeEventListener("storage", refreshResumablePracticeDraft);
      window.removeEventListener("focus", refreshResumablePracticeDraft);
    };
  }, [lesson.testId]);

  const searchParamsLike = useMemo(
    () => createUrlSearchParams(searchParams),
    [searchParams],
  );

  const scopeResolution = useMemo(
    () =>
      resolveReadingScopeFromSearchParams({
        lesson,
        searchParams: searchParamsLike,
      }),
    [lesson, searchParamsLike],
  );

  // "Study this paragraph" deep link (Task 08, Review → Study). MVP
  // precision is paragraphId only — validated against this lesson's own
  // paragraphs, so a malformed/unknown id (a stale link, a typo, another
  // lesson's id) is silently ignored rather than crashing or scrolling
  // somewhere wrong. Runs once per incoming paragraph param; deliberately
  // does not fight the learner's own subsequent navigation (no repeat-focus
  // on unrelated re-renders).
  const requestedStudyParagraphId = getSearchParamValue(
    searchParams,
    "paragraph",
  );

  // Original Task #2 follow-up: the paragraph the deep link resolves to, and
  // the passage it belongs to — computed here (render time), not inside the
  // effect below, so activePassageNumber further down can derive the
  // correct starting passage directly instead of the effect calling
  // setSelectedPassageNumber. Previously this effect only scrolled, which
  // silently no-op'd for any multi-passage lesson (the composed 3-passage
  // exam) whenever the requested paragraph wasn't already in the
  // default-active first passage — focusStudyParagraph's getElementById can
  // only find an element that's actually rendered, and paragraphs outside
  // the active passage aren't.
  const requestedStudyParagraph = lesson.paragraphs.find(
    (paragraph) => paragraph.id === requestedStudyParagraphId,
  );
  const requestedStudyPassageNumber = requestedStudyParagraph
    ? getParagraphPassageNumber(requestedStudyParagraph)
    : null;

  useEffect(() => {
    if (!requestedStudyParagraphId) return;

    const isKnownParagraph = lesson.paragraphs.some(
      (paragraph) => paragraph.id === requestedStudyParagraphId,
    );

    if (!isKnownParagraph) return;

    const timeoutId = window.setTimeout(() => {
      focusStudyParagraph(requestedStudyParagraphId);
    }, 120);

    return () => window.clearTimeout(timeoutId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedStudyParagraphId, lesson.testId]);

  const studyScope = useMemo(
    () =>
      resolveReadingStudyScope({
        lesson,
        scopeConfig: scopeResolution.scopeConfig,
      }),
    [lesson, scopeResolution.scopeConfig],
  );

  const visibleParagraphs =
    scopeResolution.visibleParagraphs.length > 0
      ? scopeResolution.visibleParagraphs
      : lesson.paragraphs;

  const passageNumbers = uniqueNumbers(
    visibleParagraphs.map((paragraph) =>
      getParagraphPassageNumber(paragraph),
    ),
  );

  // Original Task #2 follow-up: a pending "Study this paragraph" deep link
  // determines the starting passage whenever the learner hasn't manually
  // picked one yet (selectedPassageNumber is still null) — see
  // requestedStudyPassageNumber above. A manual passage-chip click always
  // wins once it happens, same as before this change.
  const activePassageNumber =
    selectedPassageNumber && passageNumbers.includes(selectedPassageNumber)
      ? selectedPassageNumber
      : requestedStudyPassageNumber &&
          passageNumbers.includes(requestedStudyPassageNumber)
        ? requestedStudyPassageNumber
        : passageNumbers[0] ?? 1;

  const activeParagraphs = visibleParagraphs.filter(
    (paragraph) => getParagraphPassageNumber(paragraph) === activePassageNumber,
  );

  const activeParagraphLabelLookup = createParagraphLabelLookup(activeParagraphs);

const getActiveParagraphLabel = (paragraphId: string) =>
  getParagraphDisplayLabel({
    paragraphId,
    labelLookup: activeParagraphLabelLookup,
  });

  const activeMapItems = studyScope.visiblePassageMaps.filter(
    (item) => item.passageNumber === activePassageNumber,
  );

  const activeBreakdowns = studyScope.visibleSentenceBreakdowns.filter(
    (item) => item.passageNumber === activePassageNumber,
  );

  const activeLexiconEntries = studyScope.visibleLexiconEntries.filter((entry) =>
    entry.occurrences.some(
      (occurrence) => occurrence.passageNumber === activePassageNumber,
    ),
  );

  const activeRecommendedLexiconEntries =
    studyScope.recommendedLexiconEntries.filter((entry) =>
      entry.occurrences.some(
        (occurrence) => occurrence.passageNumber === activePassageNumber,
      ),
    );

  const selectedVocabEntry =
    activeLexiconEntries.find((entry) => entry.id === selectedVocabEntryId) ??
    null;

  const breakdownParagraph =
    activeParagraphs.find((paragraph) => paragraph.id === breakdownParagraphId) ??
    null;

  const breakdownSentenceChoices = breakdownParagraph
    ? createSentenceChoices({
        paragraphId: breakdownParagraph.id,
        paragraphText: breakdownParagraph.text,
        breakdowns: getParagraphBreakdowns({
          items: activeBreakdowns,
          paragraphId: breakdownParagraph.id,
        }),
      })
    : [];

  // Deliberately does NOT fall back to the first sentence — `null` here
  // means "show the chooser", a non-null value means "show the detail
  // screen". This is the switch between the two Breakdown panel views.
  const selectedBreakdownSentence = selectedSentenceId
    ? breakdownSentenceChoices.find(
        (sentence) => sentence.id === selectedSentenceId,
      ) ?? null
    : null;

  const studyToolsScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (selectedSentenceId) {
      studyToolsScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [selectedSentenceId]);

  function handleOpenParagraphBreakdown(paragraphId: string) {
    setBreakdownParagraphId(paragraphId);
    setSelectedSentenceId(null);
    setSelectedVocabEntryId(null);
    setActiveTab("breakdown");
  }

  function handleSelectVocabEntry(entryId: string) {
    setSelectedVocabEntryId(entryId);
    setBreakdownParagraphId(null);
    setSelectedSentenceId(null);
    setActiveTab("vocab");

    recordSessionLexiconView({ lessonId: lesson.testId, entryId });

    const { pendingCount, canSave } = computeVocabularyDockState();

    setPendingLexiconSaveCount(pendingCount);
    setCanSaveVocabulary(canSave);
  }

  function handleCloseVocabDetail() {
    setSelectedVocabEntryId(null);
  }

  function handleCloseBreakdown() {
    setBreakdownParagraphId(null);
    setSelectedSentenceId(null);
  }

  function handleSelectTab(tab: StudyToolTab) {
    setActiveTab(tab);
    setSelectedVocabEntryId(null);

    // Switching to Breakdown while a paragraph breakdown is already open
    // should keep that context (same chooser/detail flow), not silently
    // kick the learner out into a different view.
    if (tab !== "breakdown") {
      setBreakdownParagraphId(null);
      setSelectedSentenceId(null);
    }
  }

  function handleDecreaseFontScale() {
    setFontScale((scale) =>
      Math.max(MIN_FONT_SCALE, roundFontScale(scale - FONT_SCALE_STEP)),
    );
  }

  function handleIncreaseFontScale() {
    setFontScale((scale) =>
      Math.min(MAX_FONT_SCALE, roundFontScale(scale + FONT_SCALE_STEP)),
    );
  }

  function handleToggleTheme() {
    setTheme((currentTheme) =>
      currentTheme === "midnight" ? "paper" : "midnight",
    );
  }

  function clearPendingPracticeIntent() {
    setPendingPracticeHref(null);
    setPendingUnsavedLookedUpEntryIds([]);
    setPendingUnsavedManualEntryIds([]);
  }

  // Fresh, storage-backed check for whether there's anything worth
  // prompting about — shared by the in-app gate and the beforeunload net
  // below so the two conditions can never drift apart.
  //
  // respectDismissal defaults to true (the automatic "heading to Practice"
  // gate's behavior: an uninvited interruption the learner can permanently
  // decline). The Vocabulary Dock's explicit "Save vocabulary" ask passes
  // false — a deliberate request shouldn't stay blocked by an unrelated
  // earlier decline of a prompt the learner didn't ask to see.
  function getLessonVocabSaveState({
    respectDismissal = true,
  }: { respectDismissal?: boolean } = {}) {
    const hasLexicon = studyScope.visibleLexiconEntries.length > 0;
    const alreadyHasSavedPack =
      listUserVocabPacksByLesson(lesson.testId).length > 0;
    const dismissed = hasLexiconPromptBeenDismissed(lesson.testId);
    const showTierOptions =
      hasLexicon && !alreadyHasSavedPack && (!respectDismissal || !dismissed);

    const savedEntryIdSet = new Set(
      listSavedLexiconItemsByLesson(lesson.testId).map((item) => item.entryId),
    );
    const lookedUpEntryIds = listSessionLexiconEntryIdsByLesson(lesson.testId);
    const manualEntryIds = listManualLexiconSelectionsByLesson(
      lesson.testId,
    ).map((selection) => selection.id);

    return {
      showTierOptions,
      unsavedLookedUpEntryIds: lookedUpEntryIds.filter(
        (entryId) => !savedEntryIdSet.has(entryId),
      ),
      unsavedManualEntryIds: manualEntryIds.filter(
        (entryId) => !savedEntryIdSet.has(entryId),
      ),
      allLookedUpEntryIds: lookedUpEntryIds,
      allManualEntryIds: manualEntryIds,
    };
  }

  // Badge count + "is there anything to save" flag for the Study
  // Vocabulary Dock — built from the exact same unsaved looked-up/manual
  // ids and showTierOptions the exit prompt already gates on, not
  // separately-invented logic. Manual selections no longer inflate the
  // count once auto-saved (they're saved before anyone can read this), so
  // in practice the count now only ever reflects unsaved looked-up words
  // plus any legacy-unsaved manual selections from before that fix shipped.
  function computeVocabularyDockState() {
    const { showTierOptions, unsavedLookedUpEntryIds, unsavedManualEntryIds } =
      getLessonVocabSaveState({ respectDismissal: false });

    return {
      pendingCount: unsavedLookedUpEntryIds.length + unsavedManualEntryIds.length,
      canSave:
        showTierOptions ||
        unsavedLookedUpEntryIds.length > 0 ||
        unsavedManualEntryIds.length > 0,
    };
  }

  // Refreshes whenever the Lexicon modal or exit prompt settle back to
  // closed (covers every close path — Escape, backdrop click, an explicit
  // save/skip action — without needing to duplicate the recompute call
  // into each individual handler) and whenever the lesson itself changes.
  // Also reloads manualSelections here — the Lexicon modal keeps its own
  // separate copy and may have edited/deleted a note while open, and this
  // is the natural point for this page's copy to catch up.
  useEffect(() => {
    if (isLexiconModalOpen || isExitPromptOpen) return;

    const { pendingCount, canSave } = computeVocabularyDockState();

    setPendingLexiconSaveCount(pendingCount);
    setCanSaveVocabulary(canSave);
    setManualSelections(listManualLexiconSelectionsByLesson(lesson.testId));
  }, [isLexiconModalOpen, isExitPromptOpen, lesson.testId]);

  // Keeps the floating "Battle Vocabulary" button's pool accurate even if
  // the learner never opens the Lexicon modal this session (e.g.
  // returning to a lesson with words already saved from before). Kept
  // separate from the effect above rather than folded in since it reads
  // studyScope (memoized separately, see below) instead of that effect's
  // deps.
  //
  // Current MVP scope: this is a lesson-level "My Lexicon Battle" — the
  // pool draws on every saved word in the lesson, from any passage, not
  // just the one currently on screen. Deliberately does NOT filter by
  // activePassageNumber (studyScope.visibleLexiconEntries is already the
  // whole lesson's lexicon, and listManualLexiconSelectionsByLesson
  // already returns every passage's selections) — a future "Global My
  // Lexicon Battle" would go further still, across lessons, but that's out
  // of scope for this MVP.
  useEffect(() => {
    if (isLexiconModalOpen || isExitPromptOpen) return;

    const savedEntryIdSet = new Set(
      listSavedLexiconItemsByLesson(lesson.testId).map(
        (item) => item.entryId,
      ),
    );

    setLessonQuizPool(
      buildLessonLexiconQuizPool({
        lessonId: lesson.testId,
        lessonTitle: lesson.title,
        authoredEntries: studyScope.visibleLexiconEntries.filter((entry) =>
          savedEntryIdSet.has(entry.id),
        ),
        manualSelections: listManualLexiconSelectionsByLesson(
          lesson.testId,
        ).filter((selection) => savedEntryIdSet.has(selection.id)),
        sessionEntryIds: new Set(
          listSessionLexiconEntryIdsByLesson(lesson.testId),
        ),
      }),
    );
  }, [
    isLexiconModalOpen,
    isExitPromptOpen,
    lesson.testId,
    lesson.title,
    studyScope,
  ]);

  // Gate for the "Start Practice" link: offer to save lesson vocabulary
  // whenever the lesson actually has a lexicon and the learner hasn't
  // already saved a pack (or explicitly dismissed the offer) for it, OR
  // there are looked-up words/manual selections that aren't saved yet.
  // Deliberately NOT gated on click *count* — entering Study Mode is
  // itself the interest signal, and clicking is only ever a secondary,
  // independent trigger.
  function handleRequestStartPractice(href: string) {
    const { showTierOptions, unsavedLookedUpEntryIds, unsavedManualEntryIds } =
      getLessonVocabSaveState();

    if (
      !showTierOptions &&
      unsavedLookedUpEntryIds.length === 0 &&
      unsavedManualEntryIds.length === 0
    ) {
      return false;
    }

    setPendingPracticeHref(href);
    setShowTierOptionsInPrompt(showTierOptions);
    setPendingUnsavedLookedUpEntryIds(unsavedLookedUpEntryIds);
    setPendingUnsavedManualEntryIds(unsavedManualEntryIds);
    setIsPracticeModalOpen(false);
    setIsExitPromptOpen(true);

    return true;
  }

  // Study Vocabulary Dock's "Save vocabulary" menu action — the same
  // save prompt and gating as handleRequestStartPractice above, but
  // deliberately never sets pendingPracticeHref, so choosing an option
  // just closes the prompt without navigating anywhere (the existing
  // `if (pendingPracticeHref) router.push(...)` guards in
  // handleSelectLessonSaveOption/handleSkipSavingLexiconPack already
  // no-op safely when it's null).
  function handleOpenSaveVocabularyPrompt() {
    const { showTierOptions, unsavedLookedUpEntryIds, unsavedManualEntryIds } =
      getLessonVocabSaveState({ respectDismissal: false });

    if (
      !showTierOptions &&
      unsavedLookedUpEntryIds.length === 0 &&
      unsavedManualEntryIds.length === 0
    ) {
      return;
    }

    setShowTierOptionsInPrompt(showTierOptions);
    setPendingUnsavedLookedUpEntryIds(unsavedLookedUpEntryIds);
    setPendingUnsavedManualEntryIds(unsavedManualEntryIds);
    setIsExitPromptOpen(true);
  }

  // Lightweight, generic safety net for real tab-close/refresh — the one
  // exit path the in-app prompt above can't intercept. Modern browsers
  // replace any custom returnValue text with their own fixed wording, so
  // this can only trigger a native "Leave site?" dialog, never explain
  // what would be lost. Gated by the exact same storage-backed check as
  // the in-app prompt, read fresh at unload time.
  useEffect(() => {
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      const { showTierOptions, unsavedLookedUpEntryIds, unsavedManualEntryIds } =
        getLessonVocabSaveState();

      if (
        !showTierOptions &&
        unsavedLookedUpEntryIds.length === 0 &&
        unsavedManualEntryIds.length === 0
      ) {
        return;
      }

      event.preventDefault();
      event.returnValue = "";
    }

    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [lesson.testId, studyScope]);

  // Dismiss the selection popover on scroll or resize (its position is
  // viewport-relative and would otherwise visually detach from the
  // selection, or end up computed for a viewport size that no longer
  // applies). Click-away is handled inside PassageSelectionPopover itself
  // now (it autosaves when the draft is valid) — this effect only ever
  // discards, which is right for scroll/resize but not for a deliberate
  // click elsewhere, so that case moved out.
  useEffect(() => {
    if (!pendingManualSelection) return;

    function handleViewportChange() {
      setPendingManualSelection(null);
    }

    window.addEventListener("scroll", handleViewportChange, true);
    window.addEventListener("resize", handleViewportChange);

    return () => {
      window.removeEventListener("scroll", handleViewportChange, true);
      window.removeEventListener("resize", handleViewportChange);
    };
  }, [pendingManualSelection]);

  // Captures a raw text selection inside the passage into a pending Manual
  // Selection popover. Rejects (no popover) rather than guessing whenever
  // the selection isn't a clean single-paragraph text range — collapsed
  // selections, drags into the Study Tools aside, or drags that cross a
  // paragraph boundary. Kept in a ref (not a plain closure variable) so the
  // long-lived window listener below never reads a stale passage list.
  const activeParagraphsRef = useRef(activeParagraphs);

  useEffect(() => {
    activeParagraphsRef.current = activeParagraphs;
  }, [activeParagraphs]);

  // A window-level (not passage-column-scoped) mouseup listener, so a drag
  // that starts inside the passage but is released just outside it still
  // gets picked up — the paragraph-closest check inside is what actually
  // scopes this to the passage, not where the listener is attached.
  //
  // Reading window.getSelection() synchronously in the mouseup handler was
  // the cause of the "only works on the second try" bug: the browser
  // doesn't always finish updating Selection state in the same tick the
  // event fires. Deferring the read to the next animation frame reads it
  // once it's guaranteed to be settled.
  useEffect(() => {
    function processPassageSelection() {
      const selection = window.getSelection();

      if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
        return;
      }

      const rawText = selection.toString();

      if (!rawText.trim()) return;

      const range = selection.getRangeAt(0);

      const startParagraphElement = findClosestParagraphElement(
        range.startContainer,
      );
      const endParagraphElement = findClosestParagraphElement(
        range.endContainer,
      );

      if (
        !startParagraphElement ||
        !endParagraphElement ||
        startParagraphElement !== endParagraphElement
      ) {
        return;
      }

      const paragraphId = startParagraphElement.dataset.paragraphId;
      const passageNumberAttribute =
        startParagraphElement.dataset.passageNumber;

      if (!paragraphId || !passageNumberAttribute) return;

      const paragraph = activeParagraphsRef.current.find(
        (item) => item.id === paragraphId,
      );

      if (!paragraph) return;

      const offsets = getRangeOffsetsWithinElement({
        element: startParagraphElement,
        range,
      });

      if (!offsets) return;

      const cleaned = cleanPartialWordSelection({
        text: paragraph.text,
        start: offsets.start,
        end: offsets.end,
      });

      if (!cleaned) return;

      const { contextSentence, sentenceId } = findContextSentenceForRange({
        paragraphId,
        paragraphText: paragraph.text,
        start: cleaned.start,
        end: cleaned.end,
      });

      const rect = range.getBoundingClientRect();
      const placement = computeSelectionPopoverPlacement(rect);

      // Only one popover is ever shown — a fresh drag-selected popover
      // takes over from an existing note-marker popover if one was open.
      setActiveManualNotePopover(null);
      setPendingManualSelection({
        key: `${paragraphId}-${cleaned.start}-${cleaned.end}-${Date.now()}`,
        top: placement.top,
        left: placement.left,
        isDocked: placement.isDocked,
        selectedText: cleaned.text,
        contextSentence,
        passageNumber: Number(passageNumberAttribute),
        paragraphId,
        sentenceId,
        startOffset: cleaned.start,
        endOffset: cleaned.end,
      });
    }

    function handleGlobalMouseUp(event: MouseEvent) {
      const target = event.target;

      // Never treat a mouseup inside the popover or any other modal
      // (LexiconOverviewModal, LessonVocabSavePrompt, etc. all carry
      // role="dialog") as a new passage selection.
      if (target instanceof Element && target.closest('[role="dialog"]')) {
        return;
      }

      requestAnimationFrame(processPassageSelection);
    }

    window.addEventListener("mouseup", handleGlobalMouseUp);

    return () => window.removeEventListener("mouseup", handleGlobalMouseUp);
  }, []);

  // A manual selection only auto-saves to My Lexicon once it actually has
  // a note — a bare highlighted span with no meaning attached isn't yet a
  // useful vocabulary item. The popover already disables Save until a note
  // is typed; this guard is the hard rule, not just a UI nicety. Saving
  // only ever upserts a SavedLexiconItem (entryId/lessonId, no note) — it
  // never creates a UserVocabPack and never suppresses future Teacher Pack
  // prompts. The note itself lives solely on ManualLexiconSelection.note.
  //
  // Manual Selection integrity hardening — returns `boolean` (was `void`)
  // so PassageSelectionPopover can tell a real save apart from a refusal:
  // `selectedText` is editable in the popover, and an edit that no longer
  // matches the originally captured span must be re-anchored against the
  // SAME paragraph's raw text before it can be trusted (see
  // resolveEditedSelectionRange's own doc comment) — an edit that can't be
  // re-anchored unambiguously returns `false` rather than saving stale or
  // fabricated offsets. On a successful re-anchor to a genuinely different
  // span, contextSentence/sentenceId are recomputed from the FINAL offsets
  // (never the original capture's), so saved provenance never describes a
  // location its own offsets don't.
  function handleAddManualSelection({
    selectedText,
    note,
    startOffset,
    endOffset,
  }: {
    selectedText: string;
    note: string;
    startOffset: number;
    endOffset: number;
  }): boolean {
    // Batch 4: Study Mode has no question-side surface at all — its own
    // capture flow (above, in this same effect) only ever builds a
    // passage-shaped pending selection. This guard exists purely for
    // PendingManualSelection's type (now a union, since it's shared with
    // canonical Review's question capture) — it can never actually be hit
    // here.
    if (
      !pendingManualSelection ||
      pendingManualSelection.source === "QUESTION" ||
      !note.trim()
    ) {
      return false;
    }

    const paragraph = activeParagraphsRef.current.find(
      (item) => item.id === pendingManualSelection.paragraphId,
    );
    if (!paragraph) return false;

    const resolvedRange = resolveEditedSelectionRange({
      paragraphText: paragraph.text,
      editedText: selectedText,
      originalStartOffset: startOffset,
      originalEndOffset: endOffset,
    });
    if (!resolvedRange) return false;

    const finalSelectedText = paragraph.text.slice(
      resolvedRange.startOffset,
      resolvedRange.endOffset,
    );

    const { contextSentence, sentenceId } = findContextSentenceForRange({
      paragraphId: pendingManualSelection.paragraphId,
      paragraphText: paragraph.text,
      start: resolvedRange.startOffset,
      end: resolvedRange.endOffset,
    });

    const selection = addManualLexiconSelection({
      lessonId: lesson.testId,
      passageNumber: pendingManualSelection.passageNumber,
      paragraphId: pendingManualSelection.paragraphId,
      sentenceId,
      selectedText: finalSelectedText,
      contextSentence,
      note,
      startOffset: resolvedRange.startOffset,
      endOffset: resolvedRange.endOffset,
    });

    upsertSavedLexiconItem({ entryId: selection.id, lessonId: lesson.testId });

    // Appended immediately (newest-first, matching storage's own order) so
    // the passage note marker appears right away — no reopen, no toast.
    setManualSelections((previous) => [selection, ...previous]);

    setPendingManualSelection(null);
    window.getSelection()?.removeAllRanges();

    return true;
  }

  function handleCancelManualSelection() {
    setPendingManualSelection(null);
    window.getSelection()?.removeAllRanges();
  }

  // Clicking an existing manual note marker (full highlight or standalone
  // badge) in the passage — reuses the exact same viewport-aware placement
  // math the new-selection popover uses, just anchored to the clicked
  // button instead of a text-selection Range. Closes the new-selection
  // popover if one happened to be open, so only one is ever shown.
  function handleSelectManualNote(
    selection: ManualLexiconSelection,
    anchorRect: DOMRect,
  ) {
    const placement = computeSelectionPopoverPlacement(anchorRect);

    setPendingManualSelection(null);
    setActiveManualNotePopover({
      selection,
      top: placement.top,
      left: placement.left,
      isDocked: placement.isDocked,
    });
  }

  function handleCloseManualNotePopover() {
    setActiveManualNotePopover(null);
  }

  // Note lives only on ManualLexiconSelection — updating it here keeps the
  // Manual Selections tab and My Lexicon in sync automatically next time
  // they read from storage, exactly like editing it from the Manual
  // Selections tab already does.
  function handleUpdateManualNote(selection: ManualLexiconSelection, note: string) {
    updateManualLexiconSelectionNote(selection.id, note);

    setManualSelections((previous) =>
      previous.map((item) =>
        item.id === selection.id ? { ...item, note } : item,
      ),
    );

    setActiveManualNotePopover((previous) =>
      previous && previous.selection.id === selection.id
        ? { ...previous, selection: { ...previous.selection, note } }
        : previous,
    );
  }

  // Deletes the manual selection source and, if it was saved, cascades to
  // remove the SavedLexiconItem too — same cascade rule already used by
  // the Manual Selections tab's Delete action. Also recomputes the
  // Vocabulary Dock's badge/menu state, since a cascade delete can change
  // what's currently saved.
  function handleDeleteManualNote(selection: ManualLexiconSelection) {
    removeManualLexiconSelection(selection.id);
    removeSavedLexiconItem({ entryId: selection.id, lessonId: selection.lessonId });

    setManualSelections((previous) =>
      previous.filter((item) => item.id !== selection.id),
    );
    setActiveManualNotePopover(null);

    const { pendingCount, canSave } = computeVocabularyDockState();

    setPendingLexiconSaveCount(pendingCount);
    setCanSaveVocabulary(canSave);
  }

  // Teacher Pack: creates a real UserVocabPack covering EVERY Teacher
  // Lexicon entry (packLevel "custom" + every entry id, bypassing
  // vocabPackBuilder's tier scoring — see teacherPackPreview in
  // LexiconOverviewModal.tsx for the same fix applied to the in-modal CTA).
  // This makes `alreadyHasSavedPack` true above, which deliberately
  // suppresses future Teacher Pack prompts for this lesson. Never call
  // this for the personal-source options; see savePersonalSource below.
  function saveLessonPack() {
    const preview = buildVocabPackPreview({
      entries: studyScope.visibleLexiconEntries,
      packLevel: "custom",
      customEntryIds: studyScope.visibleLexiconEntries.map(
        (entry) => entry.id,
      ),
    });

    const pack = createUserVocabPackFromPreview({
      lessonId: lesson.testId,
      title: "Teacher Pack",
      source: "exit_popup",
      preview,
    });

    saveUserVocabPackWithLexiconItems(pack);
  }

  // Looked-up Words / Manual Selections: entry-id upsert only — these are
  // personal source saves, not "the learner accepted the lesson pack", so
  // they must never create a UserVocabPack or suppress future Teacher
  // Pack offers.
  function savePersonalSource(kind: "lookedUpWords" | "manualSelections") {
    const idsToSave =
      kind === "lookedUpWords"
        ? pendingUnsavedLookedUpEntryIds
        : pendingUnsavedManualEntryIds;

    idsToSave.forEach((entryId) => {
      upsertSavedLexiconItem({ entryId, lessonId: lesson.testId });
    });
  }

  function handleSelectLessonSaveOption(kind: LessonSaveOptionKind) {
    if (kind === "teacherPack") {
      saveLessonPack();
    } else {
      savePersonalSource(kind);
    }

    setIsExitPromptOpen(false);

    if (pendingPracticeHref) router.push(pendingPracticeHref);

    clearPendingPracticeIntent();
  }

  function handleReviewPendingLexiconEntries() {
    setIsExitPromptOpen(false);
    setLexiconModalInitialTab("teacher");
    setIsLexiconModalOpen(true);
    clearPendingPracticeIntent();
  }

  function handleSkipSavingLexiconPack() {
    // pendingPracticeHref is only ever set by the automatic "heading to
    // Practice" gate (handleRequestStartPractice) — the Vocabulary Dock's
    // explicit "Save vocabulary" ask never sets it. Only the automatic,
    // uninvited gate's decline should persist: it's the "stop nagging me
    // on this lesson" signal. Declining an explicit ask isn't an annoyance
    // to suppress, so it shouldn't permanently hide Teacher Pack from that
    // same explicit ask next time.
    if (pendingPracticeHref) {
      dismissLexiconPromptForLesson(lesson.testId);
    }

    setIsExitPromptOpen(false);

    if (pendingPracticeHref) router.push(pendingPracticeHref);

    clearPendingPracticeIntent();
  }

  function handleDismissExitPrompt() {
    setIsExitPromptOpen(false);
    clearPendingPracticeIntent();
  }

  const pageStyle = {
    "--study-font-scale": fontScale,
  } as CSSProperties;

  const isTeacherPreviewEnabled =
    getSearchParamValue(searchParams, "teacher") === "1" ||
    getSearchParamValue(searchParams, "debug") === "readiness";

  const isMapReady = activeMapItems.length > 0;
  const isBreakdownReady = activeBreakdowns.length > 0;
  const isVocabReady = activeLexiconEntries.length > 0;

  // Hidden entirely below the quiz's minimum (see VocabBattleFloatingButton
  // — a disabled floating icon with no room to explain itself would just
  // be a nag); dimmed once completed this session unless the pool has
  // grown past its size at completion time, which is what lets it become
  // prominent again after saving more words without any extra state.
  const battleQuizGate = canStartVocabQuiz(lessonQuizPool);
  const isBattleQuizDimmed =
    battleQuizCompletedAtCount !== null &&
    lessonQuizPool.length <= battleQuizCompletedAtCount;

  return (
    <main
      className={`${styles.pageShell} ${
        theme === "midnight" ? styles.studyDark : ""
      }`}
      style={pageStyle}
    >
      <div className={styles.pageContainer}>
        <section className={styles.heroCard}>
          <div className={styles.heroTop}>
            <div>
              <p className={styles.heroKicker}>
                <button
                  type="button"
                  className={styles.heroKickerLink}
                  onClick={() => router.back()}
                  title="Quay lại trang trước"
                >
                  ← Quay lại
                </button>{" "}
                · <BrandHomeLink className={styles.heroKickerLink} /> · Chế độ Học
              </p>

              <h1 className={styles.heroTitle}>{lesson.title}</h1>

              <p className={styles.heroSubtitle}>{lesson.subtitle}</p>

              <div className={styles.heroChipRow}>
                <span className={styles.heroScopeChip}>
                  Phạm vi: {scopeResolution.scopeConfig.scopeLabel} ·{" "}
                  {scopeResolution.scopeConfig.questionIds.length} câu hỏi
                </span>

                <StudyStatusChip label="Bản đồ" isReady={isMapReady} />
                <StudyStatusChip
                  label="Phân tích câu"
                  isReady={isBreakdownReady}
                />
                <StudyStatusChip label="Từ vựng" isReady={isVocabReady} />
              </div>
            </div>
          </div>
        </section>

        <StudyModeGuideSteps />

        {isTeacherPreviewEnabled ? (
          <ReadingLessonReadinessPanel lesson={lesson} />
        ) : null}

        <div className={styles.studyBar}>
          <div className={styles.studyBarPassageSection}>
            {passageNumbers.length > 1 ? (
              <div className={styles.studyBarPassageChips}>
                {passageNumbers.map((passageNumber) => {
                  const isActive = passageNumber === activePassageNumber;

                  return (
                    <button
                      key={passageNumber}
                      type="button"
                      className={`${styles.studyBarPassageChip} ${
                        isActive ? styles.studyBarPassageChipActive : ""
                      }`}
                      onClick={() => setSelectedPassageNumber(passageNumber)}
                    >
                      Bài đọc {passageNumber}
                    </button>
                  );
                })}
              </div>
            ) : (
              <span className={styles.studyBarLessonLabel}>{lesson.title}</span>
            )}
          </div>

          <div className={styles.studyBarControls}>
            <div className={styles.supportLevelControl} role="group" aria-label="Mức hỗ trợ đọc hiểu">
              {SUPPORT_LEVEL_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  className={`${styles.supportLevelButton} ${
                    supportLevel === option.id
                      ? styles.supportLevelButtonActive
                      : ""
                  }`}
                  onClick={() => setSupportLevel(option.id)}
                  title={option.title}
                  aria-pressed={supportLevel === option.id}
                >
                  {option.label}
                </button>
              ))}
            </div>

            <div className={styles.fontSizeControl}>
              <button
                type="button"
                className={styles.fontSizeButton}
                onClick={handleDecreaseFontScale}
                disabled={fontScale <= MIN_FONT_SCALE}
                aria-label="Giảm cỡ chữ"
              >
                A−
              </button>
              <button
                type="button"
                className={styles.fontSizeButton}
                onClick={handleIncreaseFontScale}
                disabled={fontScale >= MAX_FONT_SCALE}
                aria-label="Tăng cỡ chữ"
              >
                A+
              </button>
            </div>

            <button
              type="button"
              className={styles.themeToggleButton}
              onClick={handleToggleTheme}
              title={
                theme === "midnight"
                  ? "Chuyển sang chế độ giấy"
                  : "Chuyển sang chế độ tối"
              }
              aria-label={
                theme === "midnight"
                  ? "Chuyển sang chế độ giấy"
                  : "Chuyển sang chế độ tối"
              }
            >
              {theme === "midnight" ? "☀️" : "🌙"}
            </button>

            <button
              type="button"
              className={styles.lexiconOverviewTrigger}
              onClick={() => {
                setLexiconModalInitialTab("teacher");
                setIsLexiconModalOpen(true);
              }}
            >
              Từ vựng · {activeLexiconEntries.length}
            </button>

            {resumablePracticeDraft ? (
              <Link
                href={getDraftContinueHref(resumablePracticeDraft)}
                className={styles.resumePracticeCta}
                title="Quay lại bài Luyện tập chưa hoàn thành của bạn"
              >
                Tiếp tục Luyện tập
              </Link>
            ) : null}

            <button
              type="button"
              className={styles.studyBarPracticeCta}
              onClick={() => setIsPracticeModalOpen(true)}
            >
              Sẵn sàng luyện tập
            </button>
          </div>
        </div>

        <section className={styles.studyLayout}>
          <div className={styles.passageColumn}>
            <article className={styles.passageCard}>
              <div style={{ display: "grid", gap: 18 }}>
                {activeParagraphs.map((paragraph) => (
                  <section
                    key={paragraph.id}
                    id={getParagraphAnchorId(paragraph.id)}
                    style={{
                      scrollMarginTop: 24,
                      borderTop: "1px solid #e2e8f0",
                      paddingTop: 16,
                    }}
                  >
                    <div className={styles.paragraphHeaderRow}>
                      <div>
                        <p className={styles.paragraphLabel}>
                          {getActiveParagraphLabel(paragraph.id)}
                        </p>
                      </div>

                      <button
                        type="button"
                        className={`${styles.breakdownActionButton} ${
                          breakdownParagraphId === paragraph.id
                            ? styles.breakdownActionButtonActive
                            : ""
                        }`}
                        onClick={() => handleOpenParagraphBreakdown(paragraph.id)}
                      >
                        Phân tích câu
                      </button>
                    </div>

                    {renderParagraphSupport({
                      supportLevel,
                      quickMapText:
                        paragraph.quickMapVi ??
                        activeMapItems.find(
                          (item) => item.paragraphId === paragraph.id,
                        )?.mainIdeaVi,
                      mapItem: activeMapItems.find(
                        (item) => item.paragraphId === paragraph.id,
                      ),
                    })}

                    <p
                      className={styles.passageBodyText}
                      data-paragraph-id={paragraph.id}
                      data-passage-number={activePassageNumber}
                    >
                      {renderPassageTextWithHotspotsAndNotes({
                        text: paragraph.text,
                        entries: getEntriesForParagraph({
                          entries: activeLexiconEntries,
                          paragraphId: paragraph.id,
                          passageNumber: activePassageNumber,
                        }).filter((entry) => entry.isHighlighted !== false),
                        // Batch 4: manualSelections is lesson-scoped and can
                        // now include question-side selections saved from
                        // canonical Review (question-side capture never
                        // happens in Study Mode itself, but the storage is
                        // shared) — filtered out (via the type-narrowing
                        // isPassageManualLexiconSelection predicate, not a
                        // plain boolean expression, so the result is really
                        // typed PassageManualLexiconSelection[]) before
                        // comparing paragraph-only fields that don't exist
                        // on them.
                        manualSelections: manualSelections
                          .filter(isPassageManualLexiconSelection)
                          .filter(
                            (selection) =>
                              selection.paragraphId === paragraph.id &&
                              selection.passageNumber === activePassageNumber,
                          ),
                        selectedEntryId: selectedVocabEntryId,
                        onSelectEntry: handleSelectVocabEntry,
                        onSelectManualNote: handleSelectManualNote,
                      })}
                    </p>
                  </section>
                ))}
              </div>
            </article>
          </div>

          <aside className={styles.studyToolsAside}>
            <div className={styles.studyToolsHeader}>
              <div className={styles.studyToolsHeaderRow}>
                <h2 className={styles.studyToolsTitle}>
                  Công cụ học · Bài đọc {activePassageNumber}
                </h2>

                {activeParagraphs.length > 1 ? (
                  <div
                    className={styles.studyToolsParagraphChips}
                    aria-label="Đến đoạn văn"
                  >
                    {activeParagraphs.map((paragraph, index) => (
                      <button
                        key={paragraph.id}
                        type="button"
                        className={styles.studyToolsParagraphChip}
                        onClick={() => focusStudyParagraph(paragraph.id)}
                        title={`Đến ${getActiveParagraphLabel(paragraph.id)}`}
                      >
                        {index + 1}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>

              <div className={styles.studyToolsTabRow}>
                {(
                  [
                    { id: "map", label: "Bản đồ" },
                    { id: "breakdown", label: "Phân tích câu" },
                    { id: "vocab", label: "Từ vựng" },
                  ] as { id: StudyToolTab; label: string }[]
                ).map((tab) => {
                  const isActive = activeTab === tab.id;

                  return (
                    <button
                      key={tab.id}
                      type="button"
                      className={`${styles.studyToolsTabButton} ${
                        isActive ? styles.studyToolsTabButtonActive : ""
                      }`}
                      onClick={() => handleSelectTab(tab.id)}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              className={styles.studyToolsScrollArea}
              ref={studyToolsScrollRef}
            >
              {selectedVocabEntry ? (
                <VocabDetailCard
                  entry={selectedVocabEntry}
                  onClose={handleCloseVocabDetail}
                />
              ) : breakdownParagraph ? (
                <div className={styles.paragraphBreakdownPanel}>
                  <div className={styles.sentenceChooserHeader}>
                    <div>
                      <p className={styles.detailKicker}>Phân tích câu</p>
                      <h4 className={styles.sentenceChooserTitle}>
                        Các câu trong {getActiveParagraphLabel(breakdownParagraph.id)}
                      </h4>
                    </div>

                    <button
                      type="button"
                      className={styles.detailCloseButton}
                      onClick={handleCloseBreakdown}
                    >
                      Đóng
                    </button>
                  </div>

                  <div className={styles.paragraphBreakdownBody}>
                    {breakdownSentenceChoices.length === 0 ? (
                      <EmptyStudyState
                        title="Chưa tìm thấy câu nào"
                        description="Đoạn văn này đã có, nhưng Chế độ Học chưa thể tách thành các câu để chọn."
                      />
                    ) : selectedBreakdownSentence ? (
                      // Detail screen: replaces the chooser entirely so the
                      // learner never has to scroll past a long list to find
                      // the sentence they just picked.
                      <>
                        <button
                          type="button"
                          className={styles.breakdownBackButton}
                          onClick={() => setSelectedSentenceId(null)}
                        >
                          ← Chọn câu khác
                        </button>

                        {breakdownSentenceChoices.length > 1 ? (
                          <div className={styles.sentenceBubbleBar}>
                            {breakdownSentenceChoices.map((sentence) => {
                              const isSelected =
                                selectedBreakdownSentence?.id === sentence.id;
                              const isPending = !sentence.breakdown;

                              return (
                                <button
                                  key={sentence.id}
                                  type="button"
                                  className={`${styles.sentenceBubbleChip} ${
                                    isSelected
                                      ? styles.sentenceBubbleChipActive
                                      : ""
                                  } ${
                                    isPending
                                      ? styles.sentenceBubbleChipPending
                                      : ""
                                  }`}
                                  onClick={() =>
                                    setSelectedSentenceId(sentence.id)
                                  }
                                  title={
                                    isPending
                                      ? `Câu ${sentence.sentenceNumber} — chưa có phân tích`
                                      : `Câu ${sentence.sentenceNumber}`
                                  }
                                >
                                  C{sentence.sentenceNumber}
                                </button>
                              );
                            })}
                          </div>
                        ) : null}

                        <BreakdownDetailCard
                          sentence={selectedBreakdownSentence}
                        />
                      </>
                    ) : (
                      // Chooser screen: shown until the learner explicitly
                      // picks a sentence.
                      <>
                        <div className={styles.sentenceChooserIntro}>
                          <h5 className={styles.sentenceChooserIntroTitle}>
                            Chọn một câu để phân tích
                          </h5>
                          <p className={styles.sentenceChooserIntroText}>
                            Chọn câu bạn muốn tìm hiểu.
                          </p>
                        </div>

                        <div className={styles.sentenceChoiceList}>
                          {breakdownSentenceChoices.map((sentence) => {
                            const isPending = !sentence.breakdown;

                            return (
                              <button
                                key={sentence.id}
                                type="button"
                                className={`${styles.sentenceChoiceItem} ${
                                  isPending
                                    ? styles.sentenceChoiceItemPending
                                    : ""
                                }`}
                                onClick={() => setSelectedSentenceId(sentence.id)}
                              >
                                <span className={styles.sentenceChoiceNumber}>
                                  Câu {sentence.sentenceNumber}
                                  {sentence.roleLabel ? (
                                    <span
                                      className={styles.sentenceRoleTag}
                                    >
                                      {sentence.roleLabel}
                                    </span>
                                  ) : null}
                                  {isPending ? (
                                    <span
                                      className={styles.sentencePendingTag}
                                    >
                                      Chưa có phân tích
                                    </span>
                                  ) : null}
                                </span>
                                <span className={styles.sentenceChoiceText}>
                                  {sentence.original}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              ) : activeTab === "map" ? (
                renderMapItems({
                  items: activeMapItems,
                  getParagraphLabel: getActiveParagraphLabel,
                  onFocusParagraph: focusStudyParagraph,
                })
              ) : activeTab === "breakdown" ? (
                renderBreakdownParagraphPicker({
                  paragraphs: activeParagraphs,
                  breakdowns: activeBreakdowns,
                  getParagraphLabel: getActiveParagraphLabel,
                  onOpenParagraph: handleOpenParagraphBreakdown,
                })
              ) : activeTab === "vocab" ? (
                renderVocab({
                  entries: activeLexiconEntries,
                  activePassageNumber,
                  getParagraphLabel: getActiveParagraphLabel,
                  onFocusParagraph: focusStudyParagraph,
                  onOpenLexiconOverview: () => {
                    setLexiconModalInitialTab("teacher");
                    setIsLexiconModalOpen(true);
                  },
                })
              ) : (
                <EmptyStudyState
                  title="Bấm vào một từ được đánh dấu hoặc chọn phân tích một đoạn văn"
                  description="Công cụ học sẽ hiện chi tiết ở đây khi bạn thao tác với bài đọc. Bạn cũng có thể xem các tab Bản đồ, Phân tích câu và Từ vựng ở trên bất cứ lúc nào."
                />
              )}
            </div>
          </aside>
        </section>
      </div>

      <PracticeLauncherModal
        isOpen={isPracticeModalOpen}
        onClose={() => setIsPracticeModalOpen(false)}
        lessonId={lesson.testId}
        passageNumbers={passageNumbers}
        currentScope={scopeResolution.scopeConfig.questionIds.length >= lesson.questions.length ? "full" : getScopeParamFromScopeConfig(scopeResolution.scopeConfig)}
        currentScopeLabel={describeCurrentScope(scopeResolution.scopeConfig)}
        onRequestStart={handleRequestStartPractice}
      />

      <LessonVocabSavePrompt
        isOpen={isExitPromptOpen}
        showTierOptions={showTierOptionsInPrompt}
        unsavedLookedUpCount={pendingUnsavedLookedUpEntryIds.length}
        unsavedManualCount={pendingUnsavedManualEntryIds.length}
        onSelectOption={handleSelectLessonSaveOption}
        onReviewFirst={handleReviewPendingLexiconEntries}
        onNotNow={handleSkipSavingLexiconPack}
        onDismiss={handleDismissExitPrompt}
      />

      <LexiconOverviewModal
        isOpen={isLexiconModalOpen}
        onClose={() => setIsLexiconModalOpen(false)}
        lessonId={lesson.testId}
        lessonTitle={lesson.title}
        entries={activeLexiconEntries}
        recommendedEntries={activeRecommendedLexiconEntries}
        allLessonLexiconEntries={studyScope.visibleLexiconEntries}
        paragraphs={activeParagraphs}
        getParagraphLabel={getActiveParagraphLabel}
        initialTab={lexiconModalInitialTab}
        onActiveTabChange={setLexiconModalInitialTab}
      />

      {pendingManualSelection ? (
        <PassageSelectionPopover
          key={pendingManualSelection.key}
          pending={pendingManualSelection}
          onAdd={handleAddManualSelection}
          onCancel={handleCancelManualSelection}
        />
      ) : null}

      {activeManualNotePopover ? (
        <SavedManualNotePopover
          key={activeManualNotePopover.selection.id}
          pending={activeManualNotePopover}
          onUpdateNote={handleUpdateManualNote}
          onDelete={handleDeleteManualNote}
          onClose={handleCloseManualNotePopover}
        />
      ) : null}

      <StudyVocabularyDock
        pendingCount={pendingLexiconSaveCount}
        canSaveVocabulary={canSaveVocabulary}
        // Deliberately does not force a tab — lexiconModalInitialTab
        // already tracks whatever tab was last active (via
        // onActiveTabChange above), defaulting to "teacher" until the
        // modal has been opened at least once this session.
        onOpenVocabulary={() => setIsLexiconModalOpen(true)}
        onSaveVocabulary={handleOpenSaveVocabularyPrompt}
      />

      <VocabBattleFloatingButton
        isVisible={battleQuizGate.canStart}
        isDimmed={isBattleQuizDimmed}
        onOpen={() => setIsBattleQuizOpen(true)}
      />

      <VocabQuizModal
        isOpen={isBattleQuizOpen}
        quizTitle="Đấu trường từ vựng"
        scopeLabel={lesson.title}
        poolItems={lessonQuizPool}
        onClose={() => setIsBattleQuizOpen(false)}
        onSessionComplete={() =>
          setBattleQuizCompletedAtCount(lessonQuizPool.length)
        }
      />
    </main>
  );
}
