"use client";

import { Fragment, useEffect, useState } from "react";
import {
  getEssaySentences,
  upgradeSentence,
  type EssaySentences,
  type SentenceChangeKind,
  type SentenceUpgrade,
  type UpgradeFailure,
} from "../../lib/api/writingUpgradeClient";
import type { WritingCorrection } from "../../lib/api/writingAssessmentClient";
import { diffAgainstOriginal } from "../../lib/writing/wordDiff";
import styles from "./SentenceUpgradeSection.module.css";
import { UpgradePrompt } from "../premium/UpgradePrompt";

const CHANGE_LABELS: Record<SentenceChangeKind, string> = {
  correction: "Sửa lỗi",
  vocabulary: "Từ vựng",
  grammar: "Ngữ pháp",
  cohesion: "Liên kết",
  precision: "Chính xác hơn",
};

const FAILURE_TEXT: Record<UpgradeFailure, string> = {
  daily_limit: "Hôm nay bạn đã dùng hết lượt nâng band câu. Hãy quay lại vào ngày mai.",
  busy: "AI đang quá tải nên chưa viết lại được câu này. Hãy thử lại sau ít phút.",
  unavailable: "Tính năng AI hiện chưa sẵn sàng.",
  network: "Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.",
  unexpected: "Có lỗi xảy ra. Hãy thử lại.",
};

const POLL_MS = 3000;
const MAX_POLLS = 60;

/**
 * WRT-10 — pick one sentence of the essay and see it rewritten at two
 * higher bands, keeping the learner's meaning: new words highlighted, each
 * change explained, and one lesson to reuse. Each sentence costs one AI
 * request, made only when asked for, and is kept afterwards.
 */
export function SentenceUpgradeSection({ attemptId, corrections }: { attemptId: string; corrections: WritingCorrection[] }) {
  const [data, setData] = useState<EssaySentences | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  // A request the server refused (limit, network…), per sentence.
  const [refused, setRefused] = useState<Record<number, UpgradeFailure>>({});
  const [asking, setAsking] = useState<Set<number>>(new Set());
  const processing = data?.sentences.some((sentence) => sentence.status === "processing") ?? false;

  useEffect(() => {
    let cancelled = false;
    void getEssaySentences(attemptId).then((result) => {
      if (cancelled || !result.ok) return;
      setData(result.data);
      // Open the first sentence that has an error, else the first one that can be upgraded.
      const withError = result.data.sentences.find((sentence) => sentence.upgradable && hasCorrection(sentence.text, corrections));
      setSelected((current) => current ?? withError?.index ?? result.data.sentences.find((sentence) => sentence.upgradable)?.index ?? null);
    });
    return () => {
      cancelled = true;
    };
    // corrections only seed the first selection
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attemptId]);

  // While a rewrite is being made, ask again every few seconds.
  useEffect(() => {
    if (!processing) return;
    let cancelled = false;
    let polls = 0;
    let timer: number | undefined;
    const poll = async () => {
      const result = await getEssaySentences(attemptId);
      if (cancelled) return;
      if (result.ok) setData(result.data);
      polls += 1;
      if ((!result.ok || result.data.sentences.some((sentence) => sentence.status === "processing")) && polls < MAX_POLLS) {
        timer = window.setTimeout(() => void poll(), POLL_MS);
      }
    };
    timer = window.setTimeout(() => void poll(), POLL_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [attemptId, processing]);

  if (!data || !data.aiAvailable || data.sentences.length === 0) return null;

  async function upgrade(index: number) {
    setAsking((current) => new Set(current).add(index));
    setRefused((current) => {
      const next = { ...current };
      delete next[index];
      return next;
    });
    const result = await upgradeSentence(attemptId, index);
    setAsking((current) => {
      const next = new Set(current);
      next.delete(index);
      return next;
    });
    if (!result.ok) {
      setRefused((current) => ({ ...current, [index]: result.failure }));
      return;
    }
    const state = result.data;
    setData((current) =>
      current
        ? {
            ...current,
            remainingToday: state.status === "processing" ? Math.max(0, current.remainingToday - 1) : current.remainingToday,
            sentences: current.sentences.map((sentence) => (sentence.index === index ? { ...sentence, ...state } : sentence)),
          }
        : current,
    );
  }

  const paragraphs = [...new Set(data.sentences.map((sentence) => sentence.paragraph))];
  const [low, high] = data.targetBands;

  return (
    <section className={styles.section} aria-labelledby="sentence-upgrade-title">
      <div className={styles.head}>
        <div>
          <p className={styles.eyebrow}>Nâng band từng câu</p>
          <h2 id="sentence-upgrade-title" className={styles.title}>
            Câu của bạn ở band {low} và {high} trông thế nào?
          </h2>
          <p className={styles.lead}>
            Chọn một câu trong bài. AI viết lại câu đó ở hai mức band cao hơn và giữ nguyên ý của bạn: chữ mới được tô màu, mỗi thay đổi có giải thích.
          </p>
        </div>
        <span className={styles.quota}>Còn {data.remainingToday} lượt hôm nay</span>
      </div>

      {data.remainingToday === 0 ? <UpgradePrompt feature="SENTENCE_UPGRADE" /> : null}

      <div className={styles.paragraphs}>
        {paragraphs.map((paragraph) => (
          <div key={paragraph} className={styles.paragraph}>
            <p className={styles.paragraphLabel}>Đoạn {paragraph + 1}</p>
            <ol className={styles.sentenceList}>
              {data.sentences
                .filter((sentence) => sentence.paragraph === paragraph)
                .map((sentence) => {
                  const open = selected === sentence.index;
                  const working = asking.has(sentence.index) || sentence.status === "processing";
                  const failure = refused[sentence.index];
                  return (
                    <li key={sentence.index}>
                      <button
                        type="button"
                        className={styles.sentence}
                        data-open={open || undefined}
                        data-done={sentence.upgrade ? true : undefined}
                        disabled={!sentence.upgradable}
                        aria-expanded={sentence.upgradable ? open : undefined}
                        title={sentence.upgradable ? undefined : "Câu quá ngắn để nâng band"}
                        onClick={() => setSelected(open ? null : sentence.index)}
                      >
                        <span className={styles.sentenceText}>{sentence.text}</span>
                        {sentence.upgrade ? (
                          <span className={styles.badgeDone}>Đã nâng</span>
                        ) : sentence.upgradable && hasCorrection(sentence.text, corrections) ? (
                          <span className={styles.badgeError}>Có lỗi</span>
                        ) : null}
                      </button>

                      {open && sentence.upgradable ? (
                        <div className={styles.detail}>
                          {sentence.upgrade ? (
                            <UpgradeView upgrade={sentence.upgrade} />
                          ) : (
                            <div className={styles.ask}>
                              <button
                                type="button"
                                className={styles.primary}
                                disabled={working || data.remainingToday === 0}
                                onClick={() => void upgrade(sentence.index)}
                              >
                                {working
                                  ? "AI đang viết lại…"
                                  : sentence.status === "failed"
                                    ? "Thử lại"
                                    : `Nâng câu này lên band ${low} và ${high}`}
                              </button>
                              {working ? (
                                <p className={styles.hint} aria-live="polite">
                                  Thường mất khoảng 10–30 giây. Bạn có thể xem câu khác trong lúc chờ.
                                </p>
                              ) : null}
                              {!working && sentence.status === "failed" && !failure ? (
                                <p className={styles.error}>AI chưa viết lại được câu này. Lượt này không bị tính, hãy thử lại.</p>
                              ) : null}
                              {failure ? <p className={styles.error}>{FAILURE_TEXT[failure]}</p> : null}
                              {data.remainingToday === 0 && !failure ? <p className={styles.error}>{FAILURE_TEXT.daily_limit}</p> : null}
                            </div>
                          )}
                        </div>
                      ) : null}
                    </li>
                  );
                })}
            </ol>
          </div>
        ))}
      </div>
    </section>
  );
}

function UpgradeView({ upgrade }: { upgrade: SentenceUpgrade }) {
  const [copied, setCopied] = useState<number | null>(null);

  async function copy(index: number, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(index);
      window.setTimeout(() => setCopied((current) => (current === index ? null : current)), 1800);
    } catch {
      // Clipboard blocked: the sentence is still on screen to select by hand.
    }
  }

  return (
    <div className={styles.upgrade}>
      <div className={styles.versions}>
        {upgrade.versions.map((version, index) => (
          <article key={version.targetBand} className={styles.version} data-level={index}>
            <div className={styles.versionHead}>
              <span className={styles.band}>Band {version.targetBand}</span>
              <button type="button" className={styles.copy} onClick={() => void copy(index, version.sentence)}>
                {copied === index ? "Đã sao chép" : "Sao chép"}
              </button>
            </div>
            <p className={styles.rewrite}>
              {diffAgainstOriginal(upgrade.original, version.sentence).map((segment, segmentIndex) =>
                segment.added ? (
                  <mark key={segmentIndex} className={styles.added}>
                    {segment.text}
                  </mark>
                ) : (
                  <Fragment key={segmentIndex}>{segment.text}</Fragment>
                ),
              )}
            </p>
            <ul className={styles.changes}>
              {version.changes.map((change, changeIndex) => (
                <li key={changeIndex} className={styles.change}>
                  <span className={styles.kind} data-kind={change.kind}>
                    {CHANGE_LABELS[change.kind]}
                  </span>
                  <span className={styles.swap}>
                    <s className={styles.from}>{change.from}</s>
                    <span aria-hidden> → </span>
                    <span className="sr-only"> thành </span>
                    <strong className={styles.to}>{change.to}</strong>
                  </span>
                  <span className={styles.why}>{change.why}</span>
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
      <p className={styles.tip}>
        <span className={styles.tipLabel}>Bài học dùng lại được</span>
        {upgrade.tip}
      </p>
    </div>
  );
}

function hasCorrection(sentence: string, corrections: WritingCorrection[]): boolean {
  const lower = sentence.toLowerCase();
  return corrections.some((correction) => correction.original && lower.includes(correction.original.toLowerCase()));
}
