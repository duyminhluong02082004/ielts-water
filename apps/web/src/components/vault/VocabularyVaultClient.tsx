"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import styles from "../../styles/vault.module.css";
import { AppHeader } from "../layout/AppHeader";
import { AppFooter } from "../layout/AppFooter";

import {
  deleteSavedLexicon,
  getSavedLexicon,
  updateLexiconStatus,
} from "../../storage/savedLexicon.storage";
import {
  deleteManualSelection,
  getManualSelections,
} from "../../storage/manualSelection.storage";
import { getAllReadingLessons } from "../../data/reading/reading-lessons";
import type { LexiconEntry } from "../../types/readingStudy.types";
import type {
  ManualLexiconSelection,
  SavedLexiconItem,
} from "../../types/readingStudy.types";

type VaultTab = "flashcard" | "list" | "quiz";

type UnifiedVaultItem = {
  id: string; // Namespaced ID e.g. "lexicon:lex-101" or "manual:uuid"
  rawId: string; // Original entryId or manual.id for deletion/update
  type: "lexicon" | "manual";
  text: string;
  meaningVi: string;
  meaningEn?: string;
  contextSentence?: string;
  ipa?: string;
  level?: string;
  status: "known" | "learning" | "new";
  lessonTitle: string;
  lessonId: string;
  savedAt: string;
  rawLexiconEntry?: LexiconEntry;
};

// Fisher-Yates Shuffle algorithm for unbiased random sampling
function fisherYatesShuffle<T>(array: T[]): T[] {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const temp = result[i];
    result[i] = result[j];
    result[j] = temp;
  }
  return result;
}

function speakEnglishText(text: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "en-US";
  utterance.rate = 0.9;
  window.speechSynthesis.speak(utterance);
}

function exportAnkiDeck(items: UnifiedVaultItem[]) {
  if (items.length === 0) return;
  const lines = items.map((item) => {
    const front = item.ipa ? `${item.text} ${item.ipa}` : item.text;
    const back = item.contextSentence
      ? `${item.meaningVi} <br><small><i>Context: ${item.contextSentence}</i></small>`
      : item.meaningVi;
    return `${front}\t${back}`;
  });

  const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `ielts-water-anki-deck-${new Date().toISOString().slice(0, 10)}.txt`;
  a.click();
  URL.revokeObjectURL(url);
}

export function VocabularyVaultClient() {
  const [activeTab, setActiveTab] = useState<VaultTab>("flashcard");
  const [savedLexiconItems, setSavedLexiconItems] = useState<SavedLexiconItem[]>([]);
  const [manualSelections, setManualSelections] = useState<ManualLexiconSelection[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedStatusFilter, setSelectedStatusFilter] = useState("all");
  const [selectedLessonFilter, setSelectedLessonFilter] = useState("all");

  // Flashcard State
  const [currentFlashcardIndex, setCurrentFlashcardIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);

  // Quick Quiz State
  const [quizScore, setQuizScore] = useState(0);
  const [quizCurrentIndex, setQuizCurrentIndex] = useState(0);
  const [quizSelectedOption, setQuizSelectedOption] = useState<string | null>(null);
  const [quizAnswerSubmitted, setQuizAnswerSubmitted] = useState(false);

  // Refresh data from storage
  const refreshStorageData = () => {
    const lexiconItems = getSavedLexicon();
    setSavedLexiconItems(lexiconItems);

    // Read ALL manual selections directly from storage
    if (typeof window !== "undefined" && window.localStorage) {
      try {
        const rawManuals = window.localStorage.getItem("ielts-water:manual-selections");
        if (rawManuals) {
          const parsed = JSON.parse(rawManuals);
          if (Array.isArray(parsed)) {
            setManualSelections(parsed);
          }
        }
      } catch (err) {
        console.error("Error reading manual selections:", err);
      }
    }
  };

  useEffect(() => {
    refreshStorageData();
    window.addEventListener("storage", refreshStorageData);
    window.addEventListener("ielts-water:storage-updated", refreshStorageData);
    window.addEventListener("focus", refreshStorageData);
    document.addEventListener("visibilitychange", refreshStorageData);
    return () => {
      window.removeEventListener("storage", refreshStorageData);
      window.removeEventListener("ielts-water:storage-updated", refreshStorageData);
      window.removeEventListener("focus", refreshStorageData);
      document.removeEventListener("visibilitychange", refreshStorageData);
    };
  }, []);

  // Build lesson dictionary lookup
  const lessons = useMemo(() => getAllReadingLessons(), []);
  const lessonTitleMap = useMemo(() => {
    const map = new Map<string, string>();
    lessons.forEach((bundle) => {
      map.set(bundle.lesson.testId, bundle.lesson.title);
    });
    return map;
  }, [lessons]);

  // Build full LexiconEntry lookup across all registered lessons
  const lexiconEntryMap = useMemo(() => {
    const map = new Map<string, LexiconEntry>();
    lessons.forEach((bundle) => {
      const studyData = bundle.lesson.study;
      if (studyData && Array.isArray(studyData.lexicon)) {
        studyData.lexicon.forEach((entry: LexiconEntry) => {
          map.set(entry.id, entry);
          map.set(entry.text.toLowerCase(), entry);
        });
      }
    });
    return map;
  }, [lessons]);

  // Combine SavedLexiconItem + ManualLexiconSelection with explicit namespaced IDs
  const unifiedItems = useMemo<UnifiedVaultItem[]>(() => {
    const items: UnifiedVaultItem[] = [];

    // 1. Teacher Lexicon Items (Filter out manual selection IDs starting with 'manual-' or 'sel-')
    savedLexiconItems.forEach((saved) => {
      if (saved.entryId.startsWith("manual-") || saved.entryId.startsWith("sel-")) {
        return;
      }

      const rawEntry = lexiconEntryMap.get(saved.entryId);
      const text = rawEntry?.text ?? saved.entryId;
      const meaningVi = rawEntry?.meaningVi ?? "Chưa có nghĩa tiếng Việt";
      const meaningEn = rawEntry?.simpleMeaningEn;
      const contextSentence = rawEntry?.originalSentence;
      const ipa = rawEntry?.ipaUK ? `/${rawEntry.ipaUK}/` : rawEntry?.ipaUS ? `/${rawEntry.ipaUS}/` : undefined;

      items.push({
        id: `lexicon:${saved.entryId}`,
        rawId: saved.entryId,
        type: "lexicon",
        text,
        meaningVi,
        meaningEn,
        contextSentence,
        ipa,
        level: rawEntry?.level ?? "B2",
        status: saved.status === "known" ? "known" : "learning",
        lessonTitle: lessonTitleMap.get(saved.lessonId) ?? saved.lessonId,
        lessonId: saved.lessonId,
        savedAt: saved.savedAt,
        rawLexiconEntry: rawEntry,
      });
    });

    // 2. Manual Selections (Namespaced ID "manual:<id>")
    manualSelections.forEach((manual) => {
      items.push({
        id: `manual:${manual.id}`,
        rawId: manual.id,
        type: "manual",
        text: manual.selectedText,
        meaningVi: manual.note || "Tự bôi đen trong bài đọc",
        contextSentence: manual.contextSentence,
        status: "learning",
        lessonTitle: lessonTitleMap.get(manual.lessonId) ?? manual.lessonId,
        lessonId: manual.lessonId,
        savedAt: manual.createdAt,
      });
    });

    return items;
  }, [savedLexiconItems, manualSelections, lexiconEntryMap, lessonTitleMap]);

  // Filtered List
  const filteredItems = useMemo(() => {
    return unifiedItems.filter((item) => {
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesText = item.text.toLowerCase().includes(query);
        const matchesMeaning = item.meaningVi.toLowerCase().includes(query);
        if (!matchesText && !matchesMeaning) return false;
      }

      if (selectedStatusFilter === "known" && item.status !== "known") return false;
      if (selectedStatusFilter === "learning" && item.status !== "learning") return false;
      if (selectedStatusFilter === "manual" && item.type !== "manual") return false;

      if (selectedLessonFilter !== "all" && item.lessonId !== selectedLessonFilter) return false;

      return true;
    });
  }, [unifiedItems, searchQuery, selectedStatusFilter, selectedLessonFilter]);

  // Reset indices on filter changes (Fix #2: Index Out of Bounds Safeguard)
  useEffect(() => {
    setCurrentFlashcardIndex(0);
    setQuizCurrentIndex(0);
    setIsFlipped(false);
  }, [selectedStatusFilter, selectedLessonFilter, searchQuery]);

  // Stats calculation
  const totalCount = unifiedItems.length;
  const knownCount = unifiedItems.filter((i) => i.status === "known").length;
  const learningCount = unifiedItems.filter((i) => i.status === "learning").length;
  const manualCount = unifiedItems.filter((i) => i.type === "manual").length;

  // Flashcard Handlers
  const safeFlashcardIndex = currentFlashcardIndex < filteredItems.length ? currentFlashcardIndex : 0;
  const currentFlashcard = filteredItems[safeFlashcardIndex] ?? null;

  const handleNextFlashcard = () => {
    setIsFlipped(false);
    setCurrentFlashcardIndex((prev) => (prev + 1) % Math.max(1, filteredItems.length));
  };

  const handlePrevFlashcard = () => {
    setIsFlipped(false);
    setCurrentFlashcardIndex((prev) => (prev - 1 + filteredItems.length) % Math.max(1, filteredItems.length));
  };

  const handleMarkStatus = (item: UnifiedVaultItem, status: "known" | "learning") => {
    if (item.type === "lexicon") {
      updateLexiconStatus(item.rawId, status);
      refreshStorageData();
    }
    handleNextFlashcard();
  };

  const handleDeleteItem = (item: UnifiedVaultItem) => {
    deleteSavedLexicon(item.rawId);
    deleteManualSelection(item.rawId);
    refreshStorageData();
  };

  // Quick Quiz Options Generator (Stable options state per question to prevent re-shuffling on storage refresh)
  const safeQuizIndex = quizCurrentIndex < filteredItems.length ? quizCurrentIndex : 0;
  const quizCurrentItem = filteredItems[safeQuizIndex] ?? null;
  const [currentQuizOptions, setCurrentQuizOptions] = useState<string[]>([]);

  useEffect(() => {
    if (!quizCurrentItem) {
      setCurrentQuizOptions([]);
      return;
    }

    // Prefer distractors from filtered items first
    let distractors = filteredItems
      .filter((i) => i.id !== quizCurrentItem.id)
      .map((i) => i.meaningVi);

    // Fallback to unifiedItems if not enough distractors in filtered pool
    if (distractors.length < 3) {
      const fallbackDistractors = unifiedItems
        .filter((i) => i.id !== quizCurrentItem.id && !distractors.includes(i.meaningVi))
        .map((i) => i.meaningVi);
      distractors = [...distractors, ...fallbackDistractors];
    }

    const uniqueDistractors = Array.from(new Set(distractors));
    const sampledDistractors = fisherYatesShuffle(uniqueDistractors).slice(0, 3);
    const choices = Array.from(new Set([quizCurrentItem.meaningVi, ...sampledDistractors]));
    setCurrentQuizOptions(fisherYatesShuffle(choices));
  }, [quizCurrentIndex, quizCurrentItem?.id]);

  const handleQuizAnswer = (option: string) => {
    if (quizAnswerSubmitted || !quizCurrentItem) return;
    setQuizSelectedOption(option);
    setQuizAnswerSubmitted(true);

    const isCorrect = option === quizCurrentItem.meaningVi;

    if (isCorrect) {
      setQuizScore((prev) => prev + 1);
    } else {
      // Auto downgrade status to 'learning' (Chưa thuộc / Cần ôn) when answered incorrectly
      if (quizCurrentItem.type === "lexicon") {
        updateLexiconStatus(quizCurrentItem.rawId, "learning");
        refreshStorageData();
      }
    }
  };

  const handleQuizNext = () => {
    setQuizSelectedOption(null);
    setQuizAnswerSubmitted(false);
    setQuizCurrentIndex((prev) => (prev + 1) % Math.max(1, filteredItems.length));
  };



  return (
    <div className={styles.pageShell}>
      <AppHeader />

      <main className={styles.pageContainer}>
        <div className={styles.heroHeader}>
          <p className={styles.kicker}>IELTS WATER · VOCABULARY VAULT</p>
          <h1 className={styles.title}>Kho Từ Vựng Cá Nhân</h1>
          <p className={styles.subtitle}>
            Ôn tập lại các từ vựng đã lưu từ bài đọc IELTS. Sử dụng Flashcards, danh sách tra cứu và bài trắc nghiệm nhanh để ghi nhớ dài hạn.
          </p>
        </div>

        {/* Stats Grid */}
        <section className={styles.statsGrid}>
          <div className={styles.statCard}>
            <div className={styles.statNumber}>{totalCount}</div>
            <div className={styles.statLabel}>Tổng từ vựng đã lưu</div>
          </div>

          <div className={styles.statCard}>
            <div className={styles.statNumber} style={{ color: "#16a34a" }}>
              {knownCount}
            </div>
            <div className={styles.statLabel}>Từ đã thuộc (Known)</div>
          </div>

          <div className={styles.statCard}>
            <div className={styles.statNumber} style={{ color: "#d97706" }}>
              {learningCount}
            </div>
            <div className={styles.statLabel}>Từ đang học (Learning)</div>
          </div>

          <div className={styles.statCard}>
            <div className={styles.statNumber} style={{ color: "#4338ca" }}>
              {manualCount}
            </div>
            <div className={styles.statLabel}>Cụm từ tự bôi đen</div>
          </div>
        </section>

        {/* Tab Navigation */}
        <div className={styles.tabNavigation}>
          <button
            type="button"
            className={`${styles.tabBtn} ${activeTab === "flashcard" ? styles.tabBtnActive : ""}`}
            onClick={() => {
              setActiveTab("flashcard");
              setIsFlipped(false);
            }}
          >
            🃏 Thẻ Flashcard ({filteredItems.length})
          </button>

          <button
            type="button"
            className={`${styles.tabBtn} ${activeTab === "list" ? styles.tabBtnActive : ""}`}
            onClick={() => setActiveTab("list")}
          >
            📚 Danh sách Từ vựng ({filteredItems.length})
          </button>

          <button
            type="button"
            className={`${styles.tabBtn} ${activeTab === "quiz" ? styles.tabBtnActive : ""}`}
            onClick={() => {
              setActiveTab("quiz");
              setQuizAnswerSubmitted(false);
              setQuizSelectedOption(null);
            }}
          >
            ⚡ Trắc nghiệm Nhanh
          </button>
        </div>

        {/* TAB 1: FLASHCARD VIEW */}
        {activeTab === "flashcard" && (
          <section className={styles.flashcardContainer}>
            {filteredItems.length === 0 ? (
              <div className={styles.emptyState}>
                <h3 className={styles.emptyTitle}>Chưa có từ vựng nào trong kho</h3>
                <p className={styles.emptyText}>
                  Hãy mở các bài học Reading, bôi đen cụm từ hoặc bấm "Lưu từ" để thêm từ vựng vào đây.
                </p>
                <Link
                  href="/reading"
                  className="mt-4 inline-flex items-center rounded-2xl bg-cyan-700 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-cyan-800"
                >
                  Mở bài học Reading →
                </Link>
              </div>
            ) : currentFlashcard ? (
              <div>
                <div className="mb-4 flex items-center justify-between text-xs font-bold text-slate-500">
                  <span>
                    Thẻ {safeFlashcardIndex + 1} / {filteredItems.length}
                  </span>
                  <span>Bài đọc: {currentFlashcard.lessonTitle}</span>
                </div>

                {/* 3D Flip Card */}
                <div
                  className={styles.flashcardWrapper}
                  onClick={() => setIsFlipped((prev) => !prev)}
                >
                  <div
                    className={`${styles.flashcardInner} ${
                      isFlipped ? styles.flashcardFlipped : ""
                    }`}
                  >
                    {/* FRONT FACE */}
                    <div className={styles.cardFace}>
                      <div className={styles.cardHeader}>
                        <div className={styles.badgeRow}>
                          {currentFlashcard.level && (
                            <span className={styles.levelBadge}>{currentFlashcard.level}</span>
                          )}
                          <span className={styles.sourceBadge}>
                            {currentFlashcard.type === "lexicon" ? "Từ vựng IELTS" : "Từ bôi đen"}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            speakEnglishText(currentFlashcard.text);
                          }}
                          className="rounded-full bg-cyan-50 p-2 text-cyan-700 hover:bg-cyan-100"
                          title="Phát âm tiếng Anh"
                        >
                          🔊
                        </button>
                      </div>

                      <div className="my-auto text-center">
                        <h2 className={styles.cardWordTitle}>{currentFlashcard.text}</h2>
                        {currentFlashcard.ipa && (
                          <p className={styles.ipaText}>{currentFlashcard.ipa}</p>
                        )}
                      </div>

                      {currentFlashcard.contextSentence && (
                        <div className={styles.contextBox}>
                          <strong>Ngữ cảnh câu:</strong> "{currentFlashcard.contextSentence}"
                        </div>
                      )}

                      <p className={styles.flipHint}>💡 Chạm vào thẻ để xem giải nghĩa tiếng Việt</p>
                    </div>

                    {/* BACK FACE */}
                    <div className={`${styles.cardFace} ${styles.cardFaceBack}`}>
                      <div className={styles.cardHeader}>
                        <span className="text-xs font-black uppercase text-cyan-800">
                          GIẢI NGHĨA & CÚ PHÁP
                        </span>
                        <span className="text-xs font-bold text-slate-500">
                          {currentFlashcard.text}
                        </span>
                      </div>

                      <div className="my-auto space-y-3">
                        <div>
                          <p className="text-xs font-bold text-slate-500 uppercase">Dịch nghĩa Tiếng Việt:</p>
                          <h3 className="text-2xl font-black text-cyan-900 mt-1">
                            {currentFlashcard.meaningVi}
                          </h3>
                        </div>

                        {currentFlashcard.meaningEn && (
                          <div>
                            <p className="text-xs font-bold text-slate-500 uppercase">Định nghĩa Tiếng Anh đơn giản:</p>
                            <p className="text-sm font-semibold text-slate-700 mt-1">
                              {currentFlashcard.meaningEn}
                            </p>
                          </div>
                        )}

                        {currentFlashcard.rawLexiconEntry?.usageNote && (
                          <div className="rounded-xl bg-cyan-50/80 p-3 text-xs font-semibold text-cyan-900 border border-cyan-100">
                            💡 <strong>Ghi chú cách dùng:</strong> {currentFlashcard.rawLexiconEntry.usageNote}
                          </div>
                        )}
                      </div>

                      <p className={styles.flipHint}>🔄 Chạm vào thẻ để lật lại mặt trước</p>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className={styles.flashcardActions}>
                  <button
                    type="button"
                    className={styles.actionBtnWrong}
                    onClick={() => handleMarkStatus(currentFlashcard, "learning")}
                  >
                    ❌ Chưa nhớ (Ôn lại)
                  </button>

                  <button
                    type="button"
                    className={styles.actionBtnRight}
                    onClick={() => handleMarkStatus(currentFlashcard, "known")}
                  >
                    ✅ Đã thuộc từ này
                  </button>
                </div>

                {/* Navigation controls */}
                <div className="mt-6 flex justify-between">
                  <button
                    type="button"
                    onClick={handlePrevFlashcard}
                    className="rounded-xl bg-slate-100 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200"
                  >
                    ← Thẻ trước
                  </button>
                  <button
                    type="button"
                    onClick={handleNextFlashcard}
                    className="rounded-xl bg-slate-100 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200"
                  >
                    Thẻ tiếp theo →
                  </button>
                </div>
              </div>
            ) : null}
          </section>
        )}

        {/* TAB 2: LIST VIEW */}
        {activeTab === "list" && (
          <section>
            {/* Filter controls */}
            <div className={styles.filterBar}>
              <input
                type="text"
                className={styles.searchInput}
                placeholder="Tìm kiếm từ vựng, ghi chú, nghĩa tiếng Việt..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />

              <select
                className={styles.selectFilter}
                value={selectedStatusFilter}
                onChange={(e) => setSelectedStatusFilter(e.target.value)}
              >
                <option value="all">Tất cả trạng thái</option>
                <option value="learning">Đang học (Learning)</option>
                <option value="known">Đã thuộc (Known)</option>
                <option value="manual">Từ bôi đen</option>
              </select>

              <select
                className={styles.selectFilter}
                value={selectedLessonFilter}
                onChange={(e) => setSelectedLessonFilter(e.target.value)}
              >
                <option value="all">Tất cả bài học</option>
                {Array.from(lessonTitleMap.entries()).map(([id, title]) => (
                  <option key={id} value={id}>
                    {title}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => exportAnkiDeck(filteredItems)}
                className="rounded-2xl bg-slate-900 px-5 py-3 text-xs font-black text-white hover:bg-slate-800 shadow-sm"
                title="Xuất file .txt để nhập trực tiếp vào phần mềm Anki"
              >
                📥 Export Anki (.txt)
              </button>
            </div>

            {/* Word Grid */}
            {filteredItems.length === 0 ? (
              <div className={styles.emptyState}>
                <h3 className={styles.emptyTitle}>Không tìm thấy từ vựng tương ứng</h3>
                <p className={styles.emptyText}>Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc trạng thái.</p>
              </div>
            ) : (
              <div className={styles.wordGrid}>
                {filteredItems.map((item) => (
                  <div key={item.id} className={styles.wordCard}>
                    <div className={styles.wordCardHeader}>
                      <div>
                        <h3 className={styles.wordTitle}>{item.text}</h3>
                        {item.ipa && <span className="text-xs font-bold text-cyan-700">{item.ipa}</span>}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => speakEnglishText(item.text)}
                          className="rounded-full bg-slate-100 p-2 text-xs font-bold hover:bg-slate-200"
                        >
                          🔊
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteItem(item)}
                          className={styles.deleteBtn}
                          title="Xóa từ này khỏi kho"
                        >
                          Xóa
                        </button>
                      </div>
                    </div>

                    <p className={styles.meaningVi}>{item.meaningVi}</p>
                    {item.meaningEn && <p className={styles.meaningEn}>{item.meaningEn}</p>}

                    {item.contextSentence && (
                      <div className="mt-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-600 border border-slate-100">
                        "{item.contextSentence}"
                      </div>
                    )}

                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs font-bold text-slate-500">
                      <span>Bài: {item.lessonTitle}</span>

                      {item.type === "lexicon" && (
                        <button
                          type="button"
                          onClick={() =>
                            handleMarkStatus(item, item.status === "known" ? "learning" : "known")
                          }
                          className={`rounded-full px-3 py-1 text-xs font-bold ${
                            item.status === "known"
                              ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                              : "bg-amber-100 text-amber-800 hover:bg-amber-200"
                          }`}
                        >
                          {item.status === "known" ? "✓ Đã thuộc" : "⚡ Đang học"}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB 3: QUICK QUIZ */}
        {activeTab === "quiz" && (
          <section className="mx-auto max-w-2xl">
            {filteredItems.length === 0 ? (
              <div className={styles.emptyState}>
                <h3 className={styles.emptyTitle}>Cần ít nhất 1 từ vựng để bắt đầu trắc nghiệm</h3>
                <p className={styles.emptyText}>Hãy lưu thêm từ vựng từ các bài học Reading.</p>
              </div>
            ) : quizCurrentItem ? (
              <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-lg">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <span className="text-xs font-black uppercase tracking-wider text-cyan-700">
                    CÂU HỎI {safeQuizIndex + 1} / {filteredItems.length}
                  </span>
                  <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-black text-emerald-700 ring-1 ring-emerald-200">
                    Điểm số: {quizScore}
                  </span>
                </div>

                <div className="py-8 text-center">
                  <p className="text-xs font-bold text-slate-400 uppercase">Từ vựng tiếng Anh:</p>
                  <h2 className="mt-2 text-4xl font-black text-slate-950">{quizCurrentItem.text}</h2>
                  {quizCurrentItem.contextSentence && (
                    <p className="mt-4 rounded-2xl bg-slate-50 p-4 text-sm font-semibold text-slate-600 border border-slate-100">
                      "{quizCurrentItem.contextSentence}"
                    </p>
                  )}
                </div>

                {/* Answer Options */}
                <div className="grid gap-3">
                  {currentQuizOptions.map((option, idx) => {
                    const isSelected = quizSelectedOption === option;
                    const isCorrect = option === quizCurrentItem.meaningVi;

                    let btnClass = "border-slate-200 bg-white hover:bg-slate-50 text-slate-900";
                    let badge = null;

                    if (quizAnswerSubmitted) {
                      if (isCorrect) {
                        btnClass = "border-emerald-500 bg-emerald-50 text-emerald-950 font-bold ring-2 ring-emerald-300";
                        badge = (
                          <span className="ml-auto rounded-full bg-emerald-600 px-3 py-1 text-xs font-black text-white shadow-sm">
                            {isSelected ? "✓ Chọn chính xác" : "✓ Đáp án đúng"}
                          </span>
                        );
                      } else if (isSelected) {
                        btnClass = "border-rose-500 bg-rose-50 text-rose-950 font-bold ring-2 ring-rose-300";
                        badge = (
                          <span className="ml-auto rounded-full bg-rose-600 px-3 py-1 text-xs font-black text-white shadow-sm">
                            ❌ Bạn đã chọn (Sai)
                          </span>
                        );
                      }
                    }

                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleQuizAnswer(option)}
                        disabled={quizAnswerSubmitted}
                        className={`flex w-full items-center justify-between rounded-2xl border p-4 text-left text-sm font-semibold transition ${btnClass}`}
                      >
                        <div className="flex items-center gap-3">
                          <span className="text-xs font-black text-slate-400">
                            {String.fromCharCode(65 + idx)}.
                          </span>
                          <span>{option}</span>
                        </div>
                        {badge}
                      </button>
                    );
                  })}
                </div>

                {quizAnswerSubmitted && (
                  <div className="mt-6 flex flex-col gap-4 border-t border-slate-100 pt-4 md:flex-row md:items-center md:justify-between">
                    <div className="text-xs font-bold text-slate-600">
                      {quizSelectedOption === quizCurrentItem.meaningVi ? (
                        <p className="text-emerald-700 font-black">
                          ✅ Chính xác! Bạn đã ghi nhớ đúng nghĩa của từ này.
                        </p>
                      ) : (
                        <div>
                          <p className="text-rose-700 font-black">
                            ⚡ Bạn đã chọn sai. Đáp án đúng là: <span className="underline">{quizCurrentItem.meaningVi}</span>
                          </p>
                          <p className="mt-1 text-slate-500 font-semibold">
                            Từ "{quizCurrentItem.text}" đã được tự động chuyển về danh sách <u>Cần ôn lại</u>.
                          </p>
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={handleQuizNext}
                      className="shrink-0 rounded-2xl bg-cyan-700 px-6 py-3 text-sm font-black text-white shadow-sm hover:bg-cyan-800"
                    >
                      Câu tiếp theo →
                    </button>
                  </div>
                )}
              </div>
            ) : null}
          </section>
        )}
      </main>

      <AppFooter />
    </div>
  );
}
