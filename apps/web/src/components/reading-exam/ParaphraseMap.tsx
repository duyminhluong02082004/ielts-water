"use client";

import { useCallback, useEffect, useState } from "react";
import { useAccount } from "../auth/AccountProvider";
import {
  listParaphraseMaps,
  requestParaphraseMap,
  type ParaphraseMapFailure,
  type ParaphraseMapState,
  type ParaphraseRelation,
} from "../../lib/api/paraphraseMapsClient";
import { formatParagraphLabel } from "../../lib/reading/paragraphLabel";
import styles from "./ParaphraseMap.module.css";
import { UpgradePrompt } from "../premium/UpgradePrompt";

const RELATION_LABEL: Record<ParaphraseRelation, string> = {
  same_meaning: "Cùng nghĩa, khác cách nói",
  synonym: "Từ đồng nghĩa",
  opposite: "Ngược nghĩa",
  broader_narrower: "Rộng hơn / hẹp hơn",
  not_stated: "Bài không nói chi tiết này",
};

const FAILURE_TEXT: Record<ParaphraseMapFailure, string> = {
  not_authenticated: "Đăng nhập để tạo bản đồ diễn đạt cho câu này.",
  daily_limit: "Hôm nay bạn đã dùng hết lượt tạo bản đồ. Hãy quay lại vào ngày mai.",
  unavailable: "Tính năng AI hiện chưa sẵn sàng.",
  network: "Không kết nối được máy chủ. Hãy thử lại.",
  unexpected: "Có lỗi xảy ra. Hãy thử lại.",
};

const POLL_MS = 3000;
const MAX_POLLS = 40;

/**
 * RD-23 — the paraphrase maps of one Reading lesson, for the Review page.
 * Reads what exists (shared by every learner); a signed-in learner can ask
 * for a missing one, which is made in the background and polled for.
 */
export function useParaphraseMaps(slug: string | null) {
  const { state: account } = useAccount();
  const signedIn = account.status === "signed-in";
  const [aiAvailable, setAiAvailable] = useState(false);
  const [items, setItems] = useState<Record<number, ParaphraseMapState>>({});
  const [asking, setAsking] = useState<Record<number, boolean>>({});
  const [failures, setFailures] = useState<Record<number, ParaphraseMapFailure>>({});
  const processing = Object.values(items).some((item) => item.status === "processing");

  const load = useCallback(async () => {
    if (!slug) return false;
    const result = await listParaphraseMaps(slug);
    if (!result.ok) return false;
    setAiAvailable(result.data.aiAvailable);
    setItems(Object.fromEntries(result.data.items.map((item) => [item.questionId, item])));
    return result.data.items.some((item) => item.status === "processing");
  }, [slug]);

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    void (async () => {
      const result = await listParaphraseMaps(slug);
      if (cancelled || !result.ok) return;
      setAiAvailable(result.data.aiAvailable);
      setItems(Object.fromEntries(result.data.items.map((item) => [item.questionId, item])));
    })();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  // While a map is being made, ask again every few seconds.
  useEffect(() => {
    if (!processing) return;
    let cancelled = false;
    let polls = 0;
    let timer: number | undefined;
    const poll = async () => {
      const still = await load();
      polls += 1;
      if (!cancelled && still && polls < MAX_POLLS) timer = window.setTimeout(() => void poll(), POLL_MS);
    };
    timer = window.setTimeout(() => void poll(), POLL_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [processing, load]);

  const request = useCallback(
    async (questionId: number) => {
      if (!slug) return;
      setAsking((current) => ({ ...current, [questionId]: true }));
      setFailures((current) => {
        const next = { ...current };
        delete next[questionId];
        return next;
      });
      const result = await requestParaphraseMap(slug, questionId);
      setAsking((current) => ({ ...current, [questionId]: false }));
      if (!result.ok) {
        setFailures((current) => ({ ...current, [questionId]: result.failure }));
        return;
      }
      setItems((current) => ({ ...current, [questionId]: result.data }));
    },
    [slug],
  );

  return { aiAvailable, signedIn, items, asking, failures, request };
}

type Props = {
  state: ParaphraseMapState | undefined;
  signedIn: boolean;
  asking: boolean;
  failure: ParaphraseMapFailure | undefined;
  onRequest: () => void;
  onShowInPassage: (phrase: string) => void;
};

/** One question's paraphrase map: question words ↔ passage words, each link explained. */
export function ParaphraseMapCard({ state, signedIn, asking, failure, onRequest, onShowInPassage }: Props) {
  const map = state?.status === "completed" ? state.map : null;

  if (!map) {
    // Nothing to show to a signed-out learner until someone has made the map.
    if (!signedIn) return null;
    const working = asking || state?.status === "processing";
    return (
      <section className={styles.ask} aria-label="Bản đồ diễn đạt lại">
        <div>
          <p className={styles.kicker}>Bản đồ diễn đạt lại</p>
          <p className={styles.askText}>Xem câu hỏi này nói lại bài đọc bằng những từ nào — kỹ năng quan trọng nhất của IELTS Reading.</p>
        </div>
        <button type="button" className={styles.askButton} disabled={working} onClick={onRequest}>
          {working ? "Đang tạo…" : state?.status === "failed" ? "Thử lại" : "Xem bản đồ"}
        </button>
        {state?.status === "failed" && !working && !failure ? <p className={styles.error}>AI chưa tạo được bản đồ cho câu này. Hãy thử lại.</p> : null}
        {failure ? <p className={styles.error}>{FAILURE_TEXT[failure]}</p> : null}
        {failure === "daily_limit" ? <UpgradePrompt feature="PARAPHRASE_MAP" /> : null}
      </section>
    );
  }

  return (
    <section className={styles.panel} aria-label="Bản đồ diễn đạt lại">
      <div className={styles.head}>
        <p className={styles.kicker}>Bản đồ diễn đạt lại</p>
        <span className={styles.where}>{formatParagraphLabel(map.paragraphLabel)}</span>
      </div>
      <div className={styles.columns} aria-hidden>
        <span>Câu hỏi</span>
        <span />
        <span>Bài đọc</span>
      </div>
      <ul className={styles.pairs}>
        {map.pairs.map((pair, index) => (
          <li key={index} className={styles.pair} data-relation={pair.relation}>
            <span className={styles.questionSide}>
              <span className={styles.sideLabel}>Câu hỏi</span>“{pair.question}”
            </span>
            <span className={styles.link}>
              <span className={styles.relation}>{RELATION_LABEL[pair.relation]}</span>
            </span>
            <span className={styles.passageSide}>
              <span className={styles.sideLabel}>Bài đọc</span>
              {pair.passage ? (
                <button type="button" className={styles.passageButton} onClick={() => onShowInPassage(pair.passage)} title="Xem trong bài">
                  “{pair.passage}”
                </button>
              ) : (
                <em className={styles.missing}>không có trong bài</em>
              )}
            </span>
            <p className={styles.note}>{pair.note}</p>
          </li>
        ))}
      </ul>
      <p className={styles.takeaway}>{map.takeaway}</p>
    </section>
  );
}
