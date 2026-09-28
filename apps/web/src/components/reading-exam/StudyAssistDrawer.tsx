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
  if (submitted) return "Đã mở khoá Review";
  if (attemptMode === "PRACTICE") return "Hỗ trợ Luyện tập";
  if (attemptMode === "STUDY") return "Hỗ trợ Học";

  return "Đã khoá trong bài thi tính giờ";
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
            title="Đóng"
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
      setSaveFeedback("Chưa có từ vựng nào để lưu.");
      return;
    }

    const existingPack = findMatchingUserVocabPack({
      lessonId,
      packLevel: "essential",
      entryIds: essentialPackPreview.entryIds,
    });

    if (existingPack) {
      setSavedPackId(existingPack.id);
      setSaveFeedback("Gói từ vựng cốt lõi này đã được lưu rồi.");
      return;
    }

    const pack = createUserVocabPackFromPreview({
      lessonId,
      sourceAttemptId,
      title: `${scopeLabel} · Từ vựng cốt lõi`,
      source:
        vocabPackSource ?? (submitted ? "post_attempt" : "study_mode"),
      preview: essentialPackPreview,
    });

    const savedPack = saveUserVocabPackWithLexiconItems(pack);

    setSavedPackId(savedPack.id);
    setSaveFeedback(
      `Đã lưu ${savedPack.stats.totalItems} mục vào từ vựng của bạn.`,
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
        Xem trước gói từ vựng dựng sẵn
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
            mục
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
            đáp án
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
            chuyển dịch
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
            lỗi sai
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
          {hasSavedEssentialPack ? "Đã lưu gói ✓" : "Lưu gói từ vựng cốt lõi"}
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
        Thao tác này sẽ lưu một gói từ vựng gắn với bài học và tạo các mục từ
        vựng đã lưu để ôn tập trên di động sau này.
      </p>
    </div>
  );

  return (
    <DrawerShell
      title="Từ vựng"
      kicker="IELTS Water · Từ vựng"
      subtitle={`${getModeLabel({ submitted, attemptMode })} · ${passageLabel} · ${scopeLabel}`}
      onClose={onClose}
      closeLabel="Đóng Từ vựng"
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
            từ vựng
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
            đã lưu vào Từ vựng của tôi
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
            Đã mở khoá Review: {mistakeLinkedLexiconEntries.length}{" "}
            từ vựng liên quan đến lỗi sai · {answerCriticalLexiconEntries.length}{" "}
            từ vựng quyết định đáp án.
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
            Gói từ vựng cốt lõi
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
            Từ vựng của tôi ({myLexiconCount})
          </h3>

          {myLexiconCount === 0 ? (
            <EmptyState>
              Chưa có gì được lưu. Hãy bật Hỗ trợ Học và dùng &ldquo;Lưu
              vào Từ vựng của tôi&rdquo; trên một từ trong Từ vựng giáo
              viên, phần giải thích Sentence Help, hoặc nghĩa từ Question
              Language Help — hoặc lưu Gói từ vựng cốt lõi ở trên.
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
                  sourceLabel="Ngôn ngữ đã lưu"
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
