"use client";

import { useMemo, useState } from "react";

import type {
  LexiconEntry,
  ManualLexiconSelection,
  UserVocabPackSource,
} from "../../types/readingStudy.types";
import {
  buildVocabPackPreview,
  createUserVocabPackFromPreview,
} from "../../lib/reading-study/vocabPackBuilder";
import {
  findMatchingUserVocabPack,
  saveUserVocabPackWithLexiconItems,
} from "../../storage/reading-study/vocabPackStorage";
import {
  LexiconEntryCard,
  ManualSelectionCard,
  getManualSelectionLocationLabel,
} from "../reading-study/LexiconCards";
import { getLessonSavedVocabularyEntries } from "./review.utils";

// RD-09 introduced this as the reframed Lexicon workspace — Essential Pack +
// My Lexicon (every save source: Teacher Lexicon, Manual Selections,
// Sentence Help, Question Language Help) — used only by the submitted
// Review page. RD-12 retired this component's other rendering path (the
// original 3-tab Gist/Vocab/Sentence "Quick learning layer" drawer, reached
// only through the legacy attemptMode === "STUDY" / ?mode=study path on
// ReadingExamPage.tsx, which had no live creation flow in the current
// product — see the RD-12 audit). This is now the component's only path.
type StudyAssistDrawerProps = {
  isOpen: boolean;
  onClose: () => void;

  submitted: boolean;
  attemptMode: "STUDY" | "PRACTICE" | "EXAM";

  scopeLabel: string;
  activePassageNumber: number | null;

  lessonId: string;
  sourceAttemptId?: string;
  // Distinguishes an Essential Pack saved from historical Attempt Review
  // (attempt_history) from one saved right after submitting in the same
  // session (post_attempt) or from Study Mode (study_mode) — purely a
  // provenance label on the saved UserVocabPack, doesn't change what gets
  // saved or where. Defaults to the existing submitted/Study behavior when
  // omitted, so current callers are unaffected.
  vocabPackSource?: UserVocabPackSource;

  // Passage/attempt-scoped — feeds the Essential Pack preview.
  lexiconEntries: LexiconEntry[];

  mistakeLinkedLexiconEntries: LexiconEntry[];
  answerCriticalLexiconEntries: LexiconEntry[];

  reviewLexicon: {
    // Lesson-wide, unlike lexiconEntries above — My Lexicon must show a
    // saved word regardless of which passage is currently on screen, the
    // same reason LexiconOverviewModal's own "my" tab deliberately reads
    // allLessonLexiconEntries instead of its passage-scoped `entries` prop.
    allLexiconEntries: LexiconEntry[];
    // Covers LexiconEntry-referencing saves (Teacher Lexicon, Essential
    // Pack) — both write straight to SavedLexiconItem.
    savedLexiconEntryIds: Set<string>;
    onToggleSaveLexiconEntry: (entryId: string) => void;
    // Covers the ManualLexiconSelection family — free-text Manual
    // Selections, Sentence Help saves, Question Language Help saves — all
    // created already-saved in Review, so "Remove" here means delete the
    // record outright, not un-save-while-keeping-a-source-copy the way
    // Study Mode's separate Manual Selections tab does.
    manualSelections: ManualLexiconSelection[];
    onDeleteManualSelection: (selection: ManualLexiconSelection) => void;
    onUpdateManualSelectionNote?: (
      selection: ManualLexiconSelection,
      note: string,
    ) => void;
    getParagraphLabel: (paragraphId: string) => string;
    // Called after the bulk Essential Pack save so the caller's own
    // savedLexiconEntryIds (the single source of truth passed in above)
    // refreshes too — Essential Pack's save is the one action in this
    // component that doesn't already go through onToggleSaveLexiconEntry.
    onLexiconChanged?: () => void;
  };
};

function getModeLabel({
  submitted,
  attemptMode,
}: {
  submitted: boolean;
  attemptMode: "STUDY" | "PRACTICE" | "EXAM";
}) {
  if (submitted) return "Review unlocked";
  if (attemptMode === "PRACTICE") return "Practice support";
  if (attemptMode === "STUDY") return "Study support";

  return "Locked in timed test";
}

function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        border: "1px dashed #cbd5e1",
        borderRadius: 18,
        padding: 18,
        color: "#64748b",
        background: "#f8fafc",
        lineHeight: 1.55,
        fontSize: 14,
      }}
    >
      {children}
    </div>
  );
}

function DrawerShell({
  title,
  kicker,
  subtitle,
  onClose,
  closeLabel,
  children,
}: {
  title: string;
  kicker: string;
  subtitle: string;
  onClose: () => void;
  closeLabel: string;
  children: React.ReactNode;
}) {
  return (
    <aside
      role="dialog"
      aria-modal="false"
      aria-label={title}
      style={{
        position: "fixed",
        right: 18,
        top: 94,
        bottom: 18,
        zIndex: 90,
        width: "min(520px, calc(100vw - 28px))",
        borderRadius: 28,
        border: "1px solid #c7d2fe",
        background:
          "linear-gradient(180deg, rgba(255,255,255,0.98), rgba(248,250,252,0.98))",
        boxShadow: "0 30px 90px rgba(15,23,42,0.28)",
        overflow: "hidden",
        display: "grid",
        gridTemplateRows: "auto auto 1fr",
      }}
    >
      <div
        style={{
          padding: 20,
          borderBottom: "1px solid #e2e8f0",
          background:
            "radial-gradient(circle at top left, rgba(99,102,241,0.16), transparent 34%), #ffffff",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 12,
            alignItems: "flex-start",
          }}
        >
          <div>
            <p
              style={{
                margin: "0 0 8px",
                fontSize: 12,
                fontWeight: 950,
                letterSpacing: "0.14em",
                textTransform: "uppercase",
                color: "#4f46e5",
              }}
            >
              {kicker}
            </p>

            <h2
              style={{
                margin: 0,
                fontSize: 26,
                lineHeight: 1.1,
                color: "#0f172a",
              }}
            >
              {title}
            </h2>

            <p
              style={{
                margin: "8px 0 0",
                color: "#64748b",
                fontSize: 14,
                lineHeight: 1.5,
              }}
            >
              {subtitle}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            title="Close"
            style={{
              width: 38,
              height: 38,
              borderRadius: 999,
              border: "1px solid #cbd5e1",
              background: "#ffffff",
              color: "#334155",
              fontSize: 22,
              fontWeight: 900,
              cursor: "pointer",
            }}
          >
            ×
          </button>
        </div>
      </div>

      {children}
    </aside>
  );
}

export function StudyAssistDrawer({
  isOpen,
  onClose,
  lessonId,
  sourceAttemptId,
  vocabPackSource,
  submitted,
  attemptMode,
  scopeLabel,
  activePassageNumber,
  lexiconEntries,
  mistakeLinkedLexiconEntries,
  answerCriticalLexiconEntries,
  reviewLexicon,
}: StudyAssistDrawerProps) {
  const [savedPackId, setSavedPackId] = useState<string | null>(null);
  const [saveFeedback, setSaveFeedback] = useState("");

  const essentialPackPreview = useMemo(
    () =>
      buildVocabPackPreview({
        entries: lexiconEntries,
        mistakeLinkedEntries: mistakeLinkedLexiconEntries,
        packLevel: "essential",
      }),
    [lexiconEntries, mistakeLinkedLexiconEntries],
  );

  const matchingSavedPack = findMatchingUserVocabPack({
    lessonId,
    packLevel: "essential",
    entryIds: essentialPackPreview.entryIds,
  });

  const hasSavedEssentialPack = Boolean(matchingSavedPack || savedPackId);

  // RD-21B: shared with the Review → Vocabulary bridge in ReviewSummaryBar
  // (see getLessonSavedVocabularyEntries in review.utils.ts) so both
  // surfaces count "saved to My Lexicon" identically off the same inputs.
  const myLexiconAuthoredEntries = useMemo(
    () =>
      getLessonSavedVocabularyEntries({
        allLexiconEntries: reviewLexicon.allLexiconEntries,
        savedLexiconEntryIds: reviewLexicon.savedLexiconEntryIds,
      }),
    [reviewLexicon.allLexiconEntries, reviewLexicon.savedLexiconEntryIds],
  );

  const myLexiconCount =
    myLexiconAuthoredEntries.length + reviewLexicon.manualSelections.length;

  if (!isOpen) return null;

  const passageLabel =
    typeof activePassageNumber === "number"
      ? `Passage ${activePassageNumber}`
      : "Current scope";

  function handleSaveEssentialPack() {
    if (essentialPackPreview.entryIds.length === 0) {
      setSaveFeedback("No vocabulary items available to save yet.");
      return;
    }

    const existingPack = findMatchingUserVocabPack({
      lessonId,
      packLevel: "essential",
      entryIds: essentialPackPreview.entryIds,
    });

    if (existingPack) {
      setSavedPackId(existingPack.id);
      setSaveFeedback("This Essential Pack has already been saved.");
      return;
    }

    const pack = createUserVocabPackFromPreview({
      lessonId,
      sourceAttemptId,
      title: `${scopeLabel} · Essential Vocabulary`,
      source:
        vocabPackSource ?? (submitted ? "post_attempt" : "study_mode"),
      preview: essentialPackPreview,
    });

    const savedPack = saveUserVocabPackWithLexiconItems(pack);

    setSavedPackId(savedPack.id);
    setSaveFeedback(
      `Saved ${savedPack.stats.totalItems} items to your vocabulary.`,
    );
    reviewLexicon.onLexiconChanged?.();
  }

  const essentialPackCard = (
    <div
      style={{
        borderRadius: 20,
        border: "1px solid #c7d2fe",
        background:
          "linear-gradient(135deg, rgba(238,242,255,0.95), rgba(255,255,255,0.95))",
        padding: 16,
      }}
    >
      <p
        style={{
          margin: "0 0 6px",
          fontSize: 12,
          fontWeight: 950,
          letterSpacing: "0.12em",
          textTransform: "uppercase",
          color: "#4f46e5",
        }}
      >
        Ready-made pack preview
      </p>

      <h3
        style={{
          margin: "0 0 8px",
          color: "#0f172a",
          fontSize: 20,
        }}
      >
        {essentialPackPreview.label}
      </h3>

      <p
        style={{
          margin: "0 0 12px",
          color: "#64748b",
          lineHeight: 1.5,
          fontSize: 13,
        }}
      >
        {essentialPackPreview.description}
      </p>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
          gap: 8,
        }}
      >
        <div
          style={{
            borderRadius: 14,
            background: "#ffffff",
            border: "1px solid #e2e8f0",
            padding: 10,
          }}
        >
          <strong>{essentialPackPreview.stats.totalItems}</strong>
          <p style={{ margin: "2px 0 0", fontSize: 11, color: "#64748b" }}>
            items
          </p>
        </div>

        <div
          style={{
            borderRadius: 14,
            background: "#ffffff",
            border: "1px solid #e2e8f0",
            padding: 10,
          }}
        >
          <strong>{essentialPackPreview.stats.answerCriticalCount}</strong>
          <p style={{ margin: "2px 0 0", fontSize: 11, color: "#64748b" }}>
            answer
          </p>
        </div>

        <div
          style={{
            borderRadius: 14,
            background: "#ffffff",
            border: "1px solid #e2e8f0",
            padding: 10,
          }}
        >
          <strong>{essentialPackPreview.stats.transferCount}</strong>
          <p style={{ margin: "2px 0 0", fontSize: 11, color: "#64748b" }}>
            transfer
          </p>
        </div>

        <div
          style={{
            borderRadius: 14,
            background: "#ffffff",
            border: "1px solid #e2e8f0",
            padding: 10,
          }}
        >
          <strong>{essentialPackPreview.stats.mistakeLinkedCount}</strong>
          <p style={{ margin: "2px 0 0", fontSize: 11, color: "#64748b" }}>
            mistakes
          </p>
        </div>
      </div>

      <div
        style={{
          display: "flex",
          gap: 10,
          alignItems: "center",
          marginTop: 14,
          flexWrap: "wrap",
        }}
      >
        <button
          type="button"
          onClick={handleSaveEssentialPack}
          disabled={
            essentialPackPreview.entryIds.length === 0 || hasSavedEssentialPack
          }
          style={{
            border: "1px solid #4f46e5",
            background: hasSavedEssentialPack ? "#e2e8f0" : "#4f46e5",
            color: hasSavedEssentialPack ? "#475569" : "#ffffff",
            borderRadius: 16,
            padding: "10px 14px",
            fontSize: 13,
            fontWeight: 950,
            cursor:
              essentialPackPreview.entryIds.length === 0 ||
              hasSavedEssentialPack
                ? "not-allowed"
                : "pointer",
          }}
        >
          {hasSavedEssentialPack ? "Pack Saved ✓" : "Save Essential Pack"}
        </button>

        {saveFeedback ? (
          <span style={{ color: "#475569", fontSize: 12, fontWeight: 750 }}>
            {saveFeedback}
          </span>
        ) : null}
      </div>

      <p
        style={{
          margin: "12px 0 0",
          color: "#64748b",
          fontSize: 12,
          lineHeight: 1.5,
          fontWeight: 700,
        }}
      >
        This saves a lesson-linked vocabulary pack and creates saved lexicon
        items for future mobile review.
      </p>
    </div>
  );

  return (
    <DrawerShell
      title="Lexicon"
      kicker="IELTS Water · Lexicon"
      subtitle={`${getModeLabel({ submitted, attemptMode })} · ${passageLabel} · ${scopeLabel}`}
      onClose={onClose}
      closeLabel="Close Lexicon"
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
          gap: 8,
          padding: 14,
          borderBottom: "1px solid #e2e8f0",
          background: "#f8fafc",
        }}
      >
        <div
          style={{
            borderRadius: 16,
            background: "#ffffff",
            border: "1px solid #e2e8f0",
            padding: 12,
          }}
        >
          <strong>{lexiconEntries.length}</strong>
          <p style={{ margin: "3px 0 0", fontSize: 12, color: "#64748b" }}>
            vocab items
          </p>
        </div>

        <div
          style={{
            borderRadius: 16,
            background: "#ffffff",
            border: "1px solid #e2e8f0",
            padding: 12,
          }}
        >
          <strong>{myLexiconCount}</strong>
          <p style={{ margin: "3px 0 0", fontSize: 12, color: "#64748b" }}>
            saved to My Lexicon
          </p>
        </div>
      </div>

      <div
        style={{
          padding: 18,
          overflow: "auto",
          display: "grid",
          gap: 22,
          alignContent: "start",
        }}
      >
        {submitted ? (
          <div
            style={{
              borderRadius: 18,
              border: "1px solid #bae6fd",
              background: "#ecfeff",
              padding: 14,
              color: "#155e75",
              fontSize: 13,
              lineHeight: 1.55,
              fontWeight: 750,
            }}
          >
            Review unlocked: {mistakeLinkedLexiconEntries.length}{" "}
            mistake-linked vocab items · {answerCriticalLexiconEntries.length}{" "}
            answer-critical items.
          </div>
        ) : null}

        <section style={{ display: "grid", gap: 12 }}>
          <h3
            style={{
              margin: 0,
              fontSize: 13,
              fontWeight: 950,
              letterSpacing: "0.1em",
              textTransform: "uppercase",
              color: "#4f46e5",
            }}
          >
            Essential Pack
          </h3>

          {essentialPackCard}
        </section>

        <section style={{ display: "grid", gap: 12 }}>
          <h3
            style={{
              margin: 0,
              fontSize: 13,
              fontWeight: 950,
              letterSpacing: "0.1em",
              textTransform: "uppercase",
              color: "#4f46e5",
            }}
          >
            My Lexicon ({myLexiconCount})
          </h3>

          {myLexiconCount === 0 ? (
            <EmptyState>
              Nothing saved yet. Turn on Study Help and use &ldquo;Save to
              My Lexicon&rdquo; on a Teacher Lexicon term, Sentence Help
              explanation, or Question Language Help meaning — or save the
              Essential Pack above.
            </EmptyState>
          ) : (
            <div style={{ display: "grid", gap: 12 }}>
              {myLexiconAuthoredEntries.map((entry) => {
                const paragraphId = entry.occurrences[0]?.paragraphId;

                return (
                  <LexiconEntryCard
                    key={entry.id}
                    entry={entry}
                    isSaved
                    paragraphLabel={
                      paragraphId
                        ? reviewLexicon.getParagraphLabel(paragraphId)
                        : null
                    }
                    passageNumber={entry.occurrences[0]?.passageNumber}
                    showRemoveAction
                    showSavedStatusBadge={false}
                    onToggleSave={(nextEntry) =>
                      reviewLexicon.onToggleSaveLexiconEntry(nextEntry.id)
                    }
                  />
                );
              })}

              {reviewLexicon.manualSelections.map((selection) => (
                <ManualSelectionCard
                  key={selection.id}
                  selection={selection}
                  isSaved
                  sourceLabel="Saved language"
                  paragraphLabel={getManualSelectionLocationLabel(
                    selection,
                    reviewLexicon.getParagraphLabel,
                  )}
                  showDeleteAction={false}
                  showEditNoteAction={Boolean(
                    reviewLexicon.onUpdateManualSelectionNote,
                  )}
                  onToggleSave={(nextSelection) =>
                    reviewLexicon.onDeleteManualSelection(nextSelection)
                  }
                  onUpdateNote={reviewLexicon.onUpdateManualSelectionNote}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </DrawerShell>
  );
}
