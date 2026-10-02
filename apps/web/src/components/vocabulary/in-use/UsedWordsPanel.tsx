"use client";

import { useCallback, useEffect, useState } from "react";
import { useAccount } from "../../auth/AccountProvider";
import { getWordUsage, type UsedWord, type WordUsage } from "../../../lib/api/vocabularyClient";
import { creditWordUse, syncVocabulary } from "../../../lib/vocabulary/sync/vocabularySync";
import styles from "./VocabularyInUse.module.css";

const PENDING_POLL_MS = 5000;
const PENDING_POLL_LIMIT = 24;

/**
 * VOC-11 — the saved words the learner really used in this essay or
 * Speaking session, each shown in the sentence it was used in, with one
 * action to count those uses as reviews (once per word per attempt).
 */
export function UsedWordsPanel({ attemptId, context }: { attemptId: string; context: "writing" | "speaking" }) {
  const { state } = useAccount();
  const userId = state.status === "signed-in" ? state.account.id : null;
  const [usage, setUsage] = useState<WordUsage | null>(null);
  const [crediting, setCrediting] = useState(false);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    const result = await getWordUsage(attemptId);
    if (result.ok) setUsage(result.data);
    return result.ok ? result.data : null;
  }, [attemptId]);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    let polls = 0;
    let timer: number | undefined;
    const tick = async () => {
      const result = await load();
      // Spoken answers are checked once their transcripts are ready.
      if (!cancelled && result?.state === "pending" && polls < PENDING_POLL_LIMIT) {
        polls += 1;
        timer = window.setTimeout(() => void tick(), PENDING_POLL_MS);
      }
    };
    // Sync first, so a word saved in this browser a moment ago is found too.
    void syncVocabulary(userId).then(() => {
      if (!cancelled) void tick();
    });
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [userId, load]);

  if (!userId || !usage || usage.state === "no_text") return null;

  if (usage.state === "pending") {
    return (
      <section className={styles.panel}>
        <p className={styles.eyebrow}>Từ vựng bạn đã dùng</p>
        <p className={styles.lead}>Đang chờ bản chép lời nói của bạn để tìm những từ bạn đang học…</p>
      </section>
    );
  }

  const pending = usage.used.filter((word) => !word.counted);

  async function creditAll() {
    if (!userId) return;
    setCrediting(true);
    setFailed(false);
    let anyFailed = false;
    for (const word of pending) {
      if ((await creditWordUse(userId, word.id, attemptId)) === "failed") anyFailed = true;
    }
    await load();
    setFailed(anyFailed);
    setCrediting(false);
  }

  const where = context === "writing" ? "bài viết" : "phần trả lời";

  return (
    <section className={styles.panel} aria-labelledby="used-words-title">
      <p className={styles.eyebrow}>Từ vựng bạn đã dùng</p>
      {usage.used.length === 0 ? (
        <>
          <h2 id="used-words-title" className={styles.title}>
            Chưa thấy từ nào bạn đang học trong {where} này
          </h2>
          <p className={styles.lead}>
            Lần tới, hãy thử dùng vài từ trong mục “Thử dùng”. Dùng được từ mới khi viết và nói là dấu hiệu bạn đã thuộc thật.
          </p>
        </>
      ) : (
        <>
          <h2 id="used-words-title" className={styles.title}>
            Bạn đã dùng {usage.used.length} từ đang học trong {where} này
          </h2>
          <ul className={styles.usedList}>
            {usage.used.map((word) => (
              <li key={word.id} className={styles.usedItem}>
                <div className={styles.wordTop}>
                  <span className={styles.term}>{word.term}</span>
                  {word.counted ? <span className={styles.countedTag}>✓ Đã ghi nhận</span> : null}
                </div>
                <p className={styles.context}>
                  <Excerpt word={word} />
                </p>
              </li>
            ))}
          </ul>
          {pending.length > 0 ? (
            <button type="button" className={styles.saveButton} disabled={crediting} onClick={() => void creditAll()}>
              {crediting ? "Đang ghi nhận…" : `Ghi nhận ${pending.length} từ vào lịch ôn`}
            </button>
          ) : (
            <p className={styles.hint}>Mỗi lần dùng ở đây đã được tính như một lần ôn đúng.</p>
          )}
          {failed && <p className={styles.error}>Chưa ghi nhận được vài từ. Hãy thử lại sau ít phút.</p>}
        </>
      )}
    </section>
  );
}

/** The sentence the word was used in, with the word itself emphasised. */
function Excerpt({ word }: { word: UsedWord }) {
  const first = word.term.trim().split(/\s+/)[0] ?? "";
  // Match on the word's stem so "declined" is marked for "decline".
  const stem = first.length > 4 ? first.slice(0, -1) : first;
  const index = stem ? word.excerpt.toLowerCase().indexOf(stem.toLowerCase()) : -1;
  if (index < 0) return <>{word.excerpt}</>;
  const tail = word.excerpt.slice(index).match(/^[\p{L}\p{N}'-]+(?:\s+[\p{L}\p{N}'-]+)*/u)?.[0] ?? stem;
  const words = word.term.trim().split(/\s+/).length;
  const marked = tail.split(/\s+/).slice(0, words).join(" ");
  return (
    <>
      {word.excerpt.slice(0, index)}
      <mark className={styles.mark}>{marked}</mark>
      {word.excerpt.slice(index + marked.length)}
    </>
  );
}
