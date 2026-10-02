"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAccount } from "../../auth/AccountProvider";
import { getTargetWords, type PracticeWord } from "../../../lib/api/vocabularyClient";
import { syncVocabulary } from "../../../lib/vocabulary/sync/vocabularySync";
import { containsTerm } from "../../../lib/vocabulary/wordUse";
import styles from "./VocabularyInUse.module.css";

/**
 * VOC-11 — up to five words the learner is still learning, to try in this
 * essay or answer (words from their own mistakes first). With `text`, each
 * word ticks itself off as soon as it appears in it.
 */
export function TargetWordsPanel({ text, context }: { text?: string; context: "writing" | "speaking" }) {
  const { state } = useAccount();
  const userId = state.status === "signed-in" ? state.account.id : null;
  const [words, setWords] = useState<PracticeWord[] | null>(null);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    // Sync first, so words saved in this browser are on the account too.
    void syncVocabulary(userId)
      .then(() => getTargetWords())
      .then((result) => {
        if (!cancelled && result.ok) setWords(result.data);
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  if (!userId || !words) return null;

  if (words.length === 0) {
    return (
      <section className={styles.compact}>
        <p className={styles.eyebrow}>Từ nên dùng</p>
        <p className={styles.lead}>
          Bạn chưa có từ nào đang học.{" "}
          <Link href="/vocabulary" className={styles.link}>
            Lưu vài từ
          </Link>{" "}
          để luyện dùng chúng khi {context === "writing" ? "viết" : "nói"}.
        </p>
      </section>
    );
  }

  const done = new Set(text ? words.filter((word) => containsTerm(text, word.term)).map((word) => word.id) : []);

  return (
    <section className={styles.compact} aria-labelledby="target-words-title">
      <div className={styles.compactHead}>
        <p id="target-words-title" className={styles.eyebrow}>
          Thử dùng trong bài {context === "writing" ? "viết" : "nói"} này
        </p>
        {text !== undefined && (
          <span className={styles.counter}>
            {done.size}/{words.length} đã dùng
          </span>
        )}
      </div>
      <ul className={styles.chips}>
        {words.map((word) => (
          <li key={word.id} className={styles.chip} data-done={done.has(word.id) || undefined}>
            {done.has(word.id) && <span aria-hidden>✓</span>}
            {word.term}
            {word.fromMistake && <span className={styles.chipNote}>từ câu sai</span>}
            {done.has(word.id) && <span className="sr-only"> (đã dùng)</span>}
          </li>
        ))}
      </ul>
      <p className={styles.hint}>
        Dùng đúng chỗ và tự nhiên. Sau khi nộp, những từ bạn đã dùng có thể được ghi nhận vào lịch ôn.
      </p>
    </section>
  );
}
