"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ProductShell } from "../layout/ProductShell";
import { useAccount } from "../auth/AccountProvider";
import { getMatchReview, MODE_LABELS, type MatchReview } from "../../lib/api/arenaClient";
import styles from "./Arena.module.css";

type State = { kind: "loading" } | { kind: "missing" } | { kind: "error" } | { kind: "ready"; review: MatchReview };

/** ARN-01 — /arena/matches/[id]: the learning half of a match — every question, its answer and why. */
export function MatchReviewPage({ matchId }: { matchId: string }) {
  const { state: account } = useAccount();
  const signedIn = account.status === "signed-in";
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    if (!signedIn) return;
    let cancelled = false;
    void getMatchReview(matchId).then((result) => {
      if (!cancelled) setState(result.ok ? { kind: "ready", review: result.data } : result.status === 404 ? { kind: "missing" } : { kind: "error" });
    });
    return () => {
      cancelled = true;
    };
  }, [matchId, signedIn]);

  const review = state.kind === "ready" ? state.review : null;
  const mine = review?.players.find((player) => player.isMe);
  const opponent = review?.players.find((player) => !player.isMe);

  return (
    <ProductShell>
      <div className={styles.page}>
        <div className={styles.container} style={{ maxWidth: "48rem" }}>
          <Link href="/arena" className={styles.link}>
            ← Arena
          </Link>
          <p className={`${styles.eyebrow} mt-4`}>Xem lại trận</p>
          <h1 className={styles.h1}>{review ? MODE_LABELS[review.mode].title : "Trận đấu"}</h1>
          {account.status === "signed-out" ? <p className={`${styles.notice} mt-4`}>Đăng nhập để xem lại trận của bạn.</p> : null}
          {state.kind === "missing" ? <p className={`${styles.notice} mt-4`}>Không tìm thấy trận này, hoặc bạn không tham gia trận.</p> : null}
          {state.kind === "error" ? <p className={`${styles.error} mt-4`}>Chưa tải được trận đấu.</p> : null}
          {review && mine ? (
            <>
              <p className={styles.lead}>
                Bạn: <strong>{mine.score}</strong> điểm, {mine.correct}/{review.questions.length} câu đúng
                {opponent ? (
                  <>
                    {" "}
                    · {opponent.displayName}: <strong>{opponent.score}</strong> điểm
                  </>
                ) : null}
                {mine.delta !== null ? <> · Elo {mine.delta >= 0 ? `+${mine.delta}` : mine.delta}</> : null}
              </p>
              {review.endReason === "no_answers" ? <p className={`${styles.notice} mt-3`}>Không tính xếp hạng: không ai trả lời câu nào nên Elo không đổi.</p> : null}
              <div className="mt-6 flex flex-col gap-3">
                {review.questions.map((question) => (
                  <div key={question.index} className={styles.card}>
                    <div className={styles.row}>
                      <span className={styles.cardTitle}>Câu {question.index + 1}</span>
                      <span className={`${styles.badge} ${question.correct ? styles.badgeWin : styles.badgeLoss}`}>
                        {question.myChoice === null ? "Không trả lời" : question.correct ? `Đúng · +${question.points}` : "Sai"}
                      </span>
                    </div>
                    <p className={styles.prompt} style={{ fontSize: "1.05rem", marginTop: "0.6rem" }}>
                      {question.prompt}
                    </p>
                    <div className={styles.options} style={{ marginTop: "0.75rem" }}>
                      {question.options.map((option, index) => (
                        <div
                          key={index}
                          className={`${styles.option} ${index === question.answer ? styles.optionRight : index === question.myChoice ? styles.optionWrong : ""}`}
                          style={{ minHeight: "2.6rem", fontSize: "0.92rem" }}
                        >
                          {option}
                          {index === question.myChoice ? " · bạn chọn" : ""}
                        </div>
                      ))}
                    </div>
                    <p className={styles.explanation}>{question.explanation}</p>
                  </div>
                ))}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </ProductShell>
  );
}
