"use client";

import { useEffect, useState } from "react";
import { useAccount } from "../../auth/AccountProvider";
import { getMistakeWords, type MistakeWord } from "../../../lib/api/vocabularyClient";
import { saveMistakeWord } from "../../../lib/vocabulary/sync/vocabularySync";
import styles from "./VocabularyInUse.module.css";

const FIRST_SHOWN = 6;

/**
 * VOC-11 — the words the AI explanations of the learner's own wrong answers
 * pointed at, ready to save into the review queue. Only words not already
 * saved; hidden when there are none, or when signed out.
 */
export function MistakeWordsSection({ savedTerms }: { savedTerms: Set<string> }) {
  const { state } = useAccount();
  const userId = state.status === "signed-in" ? state.account.id : null;
  const [words, setWords] = useState<MistakeWord[] | null>(null);
  const [saving, setSaving] = useState<Set<string>>(new Set());
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void getMistakeWords().then((result) => {
      if (!cancelled && result.ok) setWords(result.data);
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  if (!userId || !words) return null;
  const open = words.filter((word) => !word.savedItemId && !savedTerms.has(word.term.trim().toLowerCase()));
  if (open.length === 0) return null;
  const shown = showAll ? open : open.slice(0, FIRST_SHOWN);

  async function save(word: MistakeWord) {
    if (!userId) return;
    setSaving((current) => new Set(current).add(word.term));
    await saveMistakeWord(userId, word);
    setSaving((current) => {
      const next = new Set(current);
      next.delete(word.term);
      return next;
    });
  }

  return (
    <section className={styles.panel} aria-labelledby="mistake-words-title">
      <div className={styles.panelHead}>
        <div>
          <p className={styles.eyebrow}>Từ trong câu bạn làm sai</p>
          <h2 id="mistake-words-title" className={styles.title}>
            {open.length} từ đáng ôn từ lỗi sai của bạn
          </h2>
          <p className={styles.lead}>
            Lấy từ phần giải thích AI của các câu Reading và Listening bạn trả lời sai. Lưu để ôn, rồi thử dùng chúng trong bài Writing hoặc Speaking tiếp theo.
          </p>
        </div>
      </div>

      <ul className={styles.wordGrid}>
        {shown.map((word) => (
          <li key={`${word.skill}-${word.lessonId}-${word.term}`} className={styles.wordCard}>
            <div className={styles.wordTop}>
              <span className={styles.term}>{word.term}</span>
              <span className={styles.skillTag}>{word.skill === "READING" ? "Reading" : "Listening"}</span>
            </div>
            {word.meaning && <p className={styles.meaning}>{word.meaning}</p>}
            {word.context && <p className={styles.context}>“{word.context}”</p>}
            <p className={styles.source}>
              {word.lessonTitle ?? "Bài đã làm"} · Câu {word.questionNumber}
            </p>
            <button type="button" className={styles.saveButton} disabled={saving.has(word.term)} onClick={() => void save(word)}>
              {saving.has(word.term) ? "Đang lưu…" : "Lưu để ôn"}
            </button>
          </li>
        ))}
      </ul>

      {open.length > FIRST_SHOWN && (
        <button type="button" className={styles.moreButton} onClick={() => setShowAll((value) => !value)}>
          {showAll ? "Thu gọn" : `Xem thêm ${open.length - FIRST_SHOWN} từ`}
        </button>
      )}
    </section>
  );
}
