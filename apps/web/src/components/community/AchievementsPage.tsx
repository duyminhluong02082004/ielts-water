"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ProductShell } from "../layout/ProductShell";
import { useAccount } from "../auth/AccountProvider";
import { listAchievements, shareAchievement, type Achievement } from "../../lib/api/communityClient";
import styles from "./Community.module.css";

type State = { kind: "loading" } | { kind: "error" } | { kind: "ready"; items: Achievement[] };

/**
 * SOC-02 — /community/achievements: what the learner's own results have
 * earned, recomputed by the server on every visit, and the way to share one.
 */
export function AchievementsPage() {
  const { state: account } = useAccount();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [sharing, setSharing] = useState<Achievement | null>(null);

  const signedIn = account.status === "signed-in";
  useEffect(() => {
    if (!signedIn) return;
    let cancelled = false;
    listAchievements().then((result) => {
      if (!cancelled) setState(result.ok ? { kind: "ready", items: result.data } : { kind: "error" });
    });
    return () => {
      cancelled = true;
    };
  }, [signedIn]);

  const earned = state.kind === "ready" ? state.items.filter((item) => item.earned) : [];
  const locked = state.kind === "ready" ? state.items.filter((item) => !item.earned) : [];

  return (
    <ProductShell>
      <div className={styles.page}>
        <div className={`${styles.container} ${styles.narrow}`}>
          <Link href="/community" className={styles.readMore} style={{ marginTop: 0 }}>
            ← Cộng đồng
          </Link>
          <p className={`${styles.eyebrow} mt-4`}>Thành tích</p>
          <h1 className={styles.h1}>Thành tích của bạn</h1>
          <p className={styles.lead}>Thành tích được tính từ chính kết quả luyện tập của bạn — không thể tự khai. Chia sẻ lên cộng đồng sẽ kèm dấu xác thực.</p>

          {account.status === "signed-out" ? (
            <div className={`${styles.card} ${styles.row} mt-6`}>
              <span className={styles.hint}>Đăng nhập để xem thành tích của bạn.</span>
              <Link href="/login" className={styles.primary}>
                Đăng nhập
              </Link>
            </div>
          ) : null}
          {signedIn && state.kind === "loading" ? <p className={styles.empty}>Đang tải…</p> : null}
          {state.kind === "error" ? <p className={`${styles.error} mt-6`}>Chưa tải được thành tích. Hãy thử lại.</p> : null}

          {state.kind === "ready" ? (
            <>
              <h2 className={`${styles.cardTitle} mt-8`}>Đã đạt · {earned.length}</h2>
              {earned.length === 0 ? (
                <div className={`${styles.card} mt-3`}>
                  <p className={styles.empty}>Chưa có thành tích nào. Hoàn thành bài luyện đầu tiên để mở khoá!</p>
                </div>
              ) : (
                <div className={`${styles.achievementGrid} mt-3`}>
                  {earned.map((item) => (
                    <div key={item.key} className={`${styles.card} ${styles.achievement}`}>
                      <span className={styles.verifiedIcon} aria-hidden="true">
                        {item.icon}
                      </span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <p className={styles.verifiedTitle}>{item.title}</p>
                        <p className={styles.hint}>{item.description}</p>
                        <div className="mt-2">
                          {item.sharedPostId ? (
                            <Link href={`/community/posts/${item.sharedPostId}`} className={styles.readMore} style={{ marginTop: 0 }}>
                              Đã chia sẻ · Xem bài
                            </Link>
                          ) : (
                            <button type="button" className={styles.chip} onClick={() => setSharing(item)}>
                              Chia sẻ lên cộng đồng
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <h2 className={`${styles.cardTitle} mt-8`}>Chưa đạt · {locked.length}</h2>
              <div className={`${styles.achievementGrid} mt-3`}>
                {locked.map((item) => (
                  <div key={item.key} className={`${styles.card} ${styles.achievement} ${styles.locked}`}>
                    <span className={styles.verifiedIcon} aria-hidden="true">
                      {item.icon}
                    </span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p className={styles.verifiedTitle} style={{ color: "var(--color-text)" }}>
                        {item.title}
                      </p>
                      <p className={styles.hint}>{item.description}</p>
                      <div className={styles.progressTrack} aria-label={`${item.progress.value} trên ${item.progress.target}`}>
                        <div className={styles.progressFill} style={{ width: `${Math.round((item.progress.value / item.progress.target) * 100)}%` }} />
                      </div>
                      <p className={styles.hint} style={{ marginTop: "0.25rem" }}>
                        {item.progress.value} / {item.progress.target}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : null}
        </div>
      </div>
      {sharing ? (
        <ShareDialog
          achievement={sharing}
          onClose={() => setSharing(null)}
          onShared={(postId) => {
            setState((current) =>
              current.kind === "ready" ? { kind: "ready", items: current.items.map((item) => (item.key === sharing.key ? { ...item, sharedPostId: postId } : item)) } : current,
            );
            setSharing(null);
          }}
        />
      ) : null}
    </ProductShell>
  );
}

function ShareDialog({ achievement, onClose, onShared }: { achievement: Achievement; onClose: () => void; onShared: (postId: string) => void }) {
  const [body, setBody] = useState("");
  const [isPrivate, setPrivate] = useState(false);
  const [state, setState] = useState<{ kind: "idle" | "sending" } | { kind: "error"; message: string }>({ kind: "idle" });

  const send = async () => {
    setState({ kind: "sending" });
    const result = await shareAchievement(achievement.key, { body: body.trim() || undefined, visibility: isPrivate ? "PRIVATE" : "PUBLIC" });
    if (result.ok) onShared(result.data.id);
    else setState({ kind: "error", message: result.code === "ALREADY_SHARED" ? "Bạn đã chia sẻ thành tích này rồi." : "Chưa chia sẻ được. Hãy thử lại." });
  };

  return (
    <div className={styles.backdrop} role="presentation" onClick={onClose}>
      <div className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="share-title" onClick={(event) => event.stopPropagation()}>
        <h2 id="share-title" className={styles.postTitle} style={{ marginTop: 0 }}>
          Chia sẻ thành tích
        </h2>
        <div className={styles.verified}>
          <span className={styles.verifiedIcon} aria-hidden="true">
            {achievement.icon}
          </span>
          <div>
            <p className={styles.verifiedTitle}>{achievement.title}</p>
            <p className={styles.hint}>{achievement.description}</p>
          </div>
        </div>
        <textarea
          className={`${styles.textarea} mt-3`}
          style={{ minHeight: "5rem" }}
          maxLength={20000}
          placeholder="Vài lời về chặng đường này (không bắt buộc)"
          value={body}
          onChange={(event) => setBody(event.target.value)}
          aria-label="Lời nhắn"
        />
        <label className={`${styles.hint} mt-2`} style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem" }}>
          <input type="checkbox" checked={isPrivate} onChange={(event) => setPrivate(event.target.checked)} />
          Chỉ mình tôi xem
        </label>
        {state.kind === "error" ? <p className={`${styles.error} mt-3`}>{state.message}</p> : null}
        <div className={`${styles.row} mt-4`}>
          <button type="button" className={styles.secondary} onClick={onClose}>
            Huỷ
          </button>
          <button type="button" className={styles.primary} disabled={state.kind === "sending"} onClick={send}>
            {state.kind === "sending" ? "Đang chia sẻ…" : "Chia sẻ"}
          </button>
        </div>
      </div>
    </div>
  );
}
