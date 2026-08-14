"use client";

import { useEffect, useMemo, useState } from "react";

import type {
  LexiconEntry,
  PassageMapItemV2,
  SentenceBreakdownV2,
  UserVocabPackSource,
} from "../../types/readingStudy.types";
import {
  buildVocabPackPreview,
  createUserVocabPackFromPreview,
} from "../../lib/reading-study/vocabPackBuilder";
import {
  findMatchingUserVocabPack,
  listSavedLexiconItemsByLesson,
  saveUserVocabPackWithLexiconItems,
  upsertSavedLexiconItem,
} from "../../storage/reading-study/vocabPackStorage";

type StudyAssistTab = "gist" | "vocab" | "sentence";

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

  passageMapItems: PassageMapItemV2[];
  lexiconEntries: LexiconEntry[];
  sentenceBreakdowns: SentenceBreakdownV2[];

  mistakeLinkedLexiconEntries: LexiconEntry[];
  answerCriticalLexiconEntries: LexiconEntry[];

  // Optional contextual deep link. When provided, each Paragraph Gist card
  // offers a "Study this paragraph" action; when omitted, the action is
  // simply not rendered (e.g. for callers with no Study route to send to).
  onStudyParagraph?: (paragraphId: string) => void;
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

function getTabLabel(tab: StudyAssistTab) {
  if (tab === "gist") return "Paragraph Gist";
  if (tab === "vocab") return "Vocab";

  return "Sentence Help";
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
  passageMapItems,
  lexiconEntries,
  sentenceBreakdowns,
  mistakeLinkedLexiconEntries,
  answerCriticalLexiconEntries,
  onStudyParagraph,
}: StudyAssistDrawerProps) {
    const [activeTab, setActiveTab] = useState<StudyAssistTab>("gist");
  const [savedPackId, setSavedPackId] = useState<string | null>(null);
  const [saveFeedback, setSaveFeedback] = useState("");
  // Bumped on every individual entry save to force savedEntryIds below to
  // re-read storage — localStorage writes don't trigger re-renders on
  // their own. Reading directly from storage (rather than useState-ing the
  // set) matches the existing matchingSavedPack pattern just below, and is
  // safe here for the same reason: this whole component only ever mounts
  // once isOpen is true (a post-hydration user action), so there's no
  // SSR/hydration mismatch risk from reading localStorage during render.
  const [savedEntryVersion, setSavedEntryVersion] = useState(0);

  const savedEntryIds = useMemo(() => {
    return new Set(
      listSavedLexiconItemsByLesson(lessonId).map((item) => item.entryId),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonId, savedEntryVersion]);

  function handleSaveEntry(entryId: string) {
    upsertSavedLexiconItem({ entryId, lessonId });
    setSavedEntryVersion((version) => version + 1);
  }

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

  const showVocabTab = attemptMode !== "PRACTICE" || submitted;

  useEffect(() => {
    if (!showVocabTab && activeTab === "vocab") {
      setActiveTab("gist");
    }
  }, [showVocabTab, activeTab]);

  if (!isOpen) return null;

  const passageLabel =
    typeof activePassageNumber === "number"
      ? `Passage ${activePassageNumber}`
      : "Current scope";

  const visibleTabs: StudyAssistTab[] = showVocabTab
    ? ["gist", "vocab", "sentence"]
    : ["gist", "sentence"];

      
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
  }

  return (
    <aside
      role="dialog"
      aria-modal="false"
      aria-label="Study Assist"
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
              IELTS Water · Study Assist
            </p>

            <h2
              style={{
                margin: 0,
                fontSize: 26,
                lineHeight: 1.1,
                color: "#0f172a",
              }}
            >
              Quick learning layer
            </h2>

            <p
              style={{
                margin: "8px 0 0",
                color: "#64748b",
                fontSize: 14,
                lineHeight: 1.5,
              }}
            >
              {getModeLabel({ submitted, attemptMode })} · {passageLabel} ·{" "}
              {scopeLabel}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Study Assist"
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

        <div
          style={{
            display: "grid",
            gridTemplateColumns: `repeat(${visibleTabs.length}, minmax(0, 1fr))`,
            gap: 8,
            marginTop: 16,
          }}
        >
          {visibleTabs.map((tab) => {
            const isActive = tab === activeTab;

            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                style={{
                  border: isActive ? "1px solid #4f46e5" : "1px solid #e2e8f0",
                  background: isActive ? "#4f46e5" : "#ffffff",
                  color: isActive ? "#ffffff" : "#475569",
                  borderRadius: 16,
                  padding: "10px 8px",
                  fontSize: 12,
                  fontWeight: 950,
                  cursor: "pointer",
                }}
              >
                {getTabLabel(tab)}
              </button>
            );
          })}
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: `repeat(${showVocabTab ? 3 : 2}, minmax(0, 1fr))`,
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
          <strong>{passageMapItems.length}</strong>
          <p style={{ margin: "3px 0 0", fontSize: 12, color: "#64748b" }}>
            gist items
          </p>
        </div>

        {showVocabTab ? (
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
        ) : null}

        <div
          style={{
            borderRadius: 16,
            background: "#ffffff",
            border: "1px solid #e2e8f0",
            padding: 12,
          }}
        >
          <strong>{sentenceBreakdowns.length}</strong>
          <p style={{ margin: "3px 0 0", fontSize: 12, color: "#64748b" }}>
            breakdowns
          </p>
        </div>
      </div>

      <div
        style={{
          padding: 18,
          overflow: "auto",
        }}
      >
        {submitted ? (
          <div
            style={{
              marginBottom: 14,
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
            Review unlocked: {mistakeLinkedLexiconEntries.length} mistake-linked
            vocab items · {answerCriticalLexiconEntries.length} answer-critical
            items.
          </div>
        ) : null}

        {activeTab === "gist" ? (
          <div style={{ display: "grid", gap: 12 }}>
            {passageMapItems.length === 0 ? (
              <EmptyState>
                No paragraph gist data yet. Later, AI-generated lesson files
                should fill <strong>study.passageMaps</strong> so this tab can
                explain paragraph flow automatically.
              </EmptyState>
            ) : (
              passageMapItems.map((item) => (
                <article
                  key={item.id}
                  style={{
                    borderRadius: 18,
                    border: "1px solid #e2e8f0",
                    background: "#ffffff",
                    padding: 15,
                  }}
                >
                  <p
                    style={{
                      margin: "0 0 5px",
                      fontSize: 12,
                      fontWeight: 950,
                      color: "#4f46e5",
                    }}
                  >
                    {item.paragraphId}
                  </p>

                  <h3
                    style={{
                      margin: "0 0 8px",
                      color: "#0f172a",
                      fontSize: 18,
                    }}
                  >
                    {item.titleEn}
                  </h3>

                  <p
                    style={{
                      margin: "0 0 8px",
                      color: "#334155",
                      lineHeight: 1.55,
                      fontSize: 14,
                    }}
                  >
                    {item.mainIdeaVi || item.mainIdeaEn}
                  </p>

                  {item.writerMoveVi || item.writerMove ? (
                    <p
                      style={{
                        margin: "0 0 8px",
                        color: "#64748b",
                        lineHeight: 1.5,
                        fontSize: 13,
                      }}
                    >
                      <strong>Writer move:</strong>{" "}
                      {item.writerMoveVi || item.writerMove}
                    </p>
                  ) : null}

                  {onStudyParagraph ? (
                    <button
                      type="button"
                      onClick={() => onStudyParagraph(item.paragraphId)}
                      style={{
                        border: "none",
                        background: "none",
                        color: "#4f46e5",
                        fontSize: 12,
                        fontWeight: 850,
                        cursor: "pointer",
                        padding: 0,
                      }}
                    >
                      Study this paragraph →
                    </button>
                  ) : null}
                </article>
              ))
            )}
          </div>
        ) : null}

                {showVocabTab && activeTab === "vocab" ? (
          <div style={{ display: "grid", gap: 12 }}>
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
                  <p
                    style={{
                      margin: "2px 0 0",
                      fontSize: 11,
                      color: "#64748b",
                    }}
                  >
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
                  <strong>
                    {essentialPackPreview.stats.answerCriticalCount}
                  </strong>
                  <p
                    style={{
                      margin: "2px 0 0",
                      fontSize: 11,
                      color: "#64748b",
                    }}
                  >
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
                  <p
                    style={{
                      margin: "2px 0 0",
                      fontSize: 11,
                      color: "#64748b",
                    }}
                  >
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
                  <strong>
                    {essentialPackPreview.stats.mistakeLinkedCount}
                  </strong>
                  <p
                    style={{
                      margin: "2px 0 0",
                      fontSize: 11,
                      color: "#64748b",
                    }}
                  >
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
                    essentialPackPreview.entryIds.length === 0 ||
                    hasSavedEssentialPack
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
                  <span
                    style={{
                      color: "#475569",
                      fontSize: 12,
                      fontWeight: 750,
                    }}
                  >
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
                This saves a lesson-linked vocabulary pack and creates saved
                lexicon items for future mobile review.
              </p>
            </div>

            {lexiconEntries.length === 0 ? (
              <EmptyState>
                No vocab data yet. Later, AI-generated lesson files should fill{" "}
                <strong>study.lexicon</strong> with passage occurrences,
                priority, transfer value, and question links.
              </EmptyState>
            ) : (
              lexiconEntries.slice(0, 24).map((entry) => {
                const isEntrySaved = savedEntryIds.has(entry.id);

                return (
                  <article
                    key={entry.id}
                    style={{
                      borderRadius: 18,
                      border: "1px solid #e2e8f0",
                      background: "#ffffff",
                      padding: 15,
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
                        <h3
                          style={{
                            margin: 0,
                            color: "#0f172a",
                            fontSize: 19,
                          }}
                        >
                          {entry.text}
                        </h3>

                        <p
                          style={{
                            margin: "5px 0 0",
                            color: "#64748b",
                            fontSize: 12,
                            fontWeight: 850,
                          }}
                        >
                          {entry.type} · {entry.level ?? "level pending"}
                        </p>
                      </div>

                      <span
                        style={{
                          borderRadius: 999,
                          background: entry.isAnswerCritical
                            ? "#fee2e2"
                            : "#ede9fe",
                          color: entry.isAnswerCritical ? "#991b1b" : "#5b21b6",
                          padding: "4px 8px",
                          fontSize: 11,
                          fontWeight: 950,
                          whiteSpace: "nowrap",
                        }}
                      >
                        {entry.learningPriority}
                      </span>
                    </div>

                    <p
                      style={{
                        margin: "10px 0 0",
                        color: "#334155",
                        lineHeight: 1.55,
                        fontSize: 14,
                      }}
                    >
                      {entry.meaningVi}
                    </p>

                    {entry.simpleMeaningEn ? (
                      <p
                        style={{
                          margin: "6px 0 0",
                          color: "#64748b",
                          lineHeight: 1.5,
                          fontSize: 13,
                        }}
                      >
                        {entry.simpleMeaningEn}
                      </p>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => handleSaveEntry(entry.id)}
                      disabled={isEntrySaved}
                      style={{
                        marginTop: 10,
                        border: "1px solid #4f46e5",
                        background: isEntrySaved ? "#e2e8f0" : "#ffffff",
                        color: isEntrySaved ? "#475569" : "#4f46e5",
                        borderColor: isEntrySaved ? "#cbd5e1" : "#4f46e5",
                        borderRadius: 14,
                        padding: "6px 12px",
                        fontSize: 12,
                        fontWeight: 850,
                        cursor: isEntrySaved ? "not-allowed" : "pointer",
                      }}
                    >
                      {isEntrySaved ? "Saved to My Lexicon ✓" : "Save to My Lexicon"}
                    </button>
                  </article>
                );
              })
            )}
          </div>
        ) : null}

        {activeTab === "sentence" ? (
          <div style={{ display: "grid", gap: 12 }}>
            {sentenceBreakdowns.length === 0 ? (
              <EmptyState>
                No sentence breakdowns yet. Later, AI-generated lesson files
                should fill <strong>study.sentenceBreakdowns</strong> with
                original sentence, simple English, Vietnamese, chunks, and
                grammar skeleton.
              </EmptyState>
            ) : (
              sentenceBreakdowns.slice(0, 16).map((item) => (
                <article
                  key={item.id}
                  style={{
                    borderRadius: 18,
                    border: "1px solid #e2e8f0",
                    background: "#ffffff",
                    padding: 15,
                  }}
                >
                  <p
                    style={{
                      margin: "0 0 8px",
                      color: "#0f172a",
                      fontWeight: 850,
                      lineHeight: 1.55,
                      fontSize: 14,
                    }}
                  >
                    {item.original}
                  </p>

                  <p
                    style={{
                      margin: "0 0 8px",
                      color: "#475569",
                      lineHeight: 1.55,
                      fontSize: 14,
                    }}
                  >
                    {item.vietnamese}
                  </p>

                  {item.simpleEnglish ? (
                    <p
                      style={{
                        margin: 0,
                        color: "#64748b",
                        lineHeight: 1.5,
                        fontSize: 13,
                      }}
                    >
                      <strong>Simple English:</strong> {item.simpleEnglish}
                    </p>
                  ) : null}
                </article>
              ))
            )}
          </div>
        ) : null}
      </div>
    </aside>
  );
}