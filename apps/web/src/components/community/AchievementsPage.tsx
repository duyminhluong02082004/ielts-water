"use client";

import Link from "next/link";
import { useEffect, useState, type CSSProperties } from "react";
import { ProductShell } from "../layout/ProductShell";
import { useAccount } from "../auth/AccountProvider";
import { listAchievements, shareAchievement, type Achievement } from "../../lib/api/communityClient";
import styles from "./Achievements.module.css";

type State = { kind: "loading" } | { kind: "error" } | { kind: "ready"; items: Achievement[] };

type Group = { key: "habit" | "band" | "words"; title: string; hint: string; color: string; soft: string };

const GROUPS: Group[] = [
  { key: "habit", title: "Chuyên cần", hint: "Học đều đặn mỗi ngày", color: "#f97316", soft: "#fff7ed" },
  { key: "band", title: "Band điểm", hint: "Kết quả bài làm thật", color: "#0891b2", soft: "#ecfeff" },
  { key: "words", title: "Từ vựng", hint: "Sổ từ của bạn", color: "#7c3aed", soft: "#f5f3ff" },
];

function groupOf(item: Achievement): Group {
  if (item.key.includes("-band-")) return GROUPS[1];
  if (item.key.startsWith("words-")) return GROUPS[2];
  return GROUPS[0];
}

const ratio = (item: Achievement) => item.progress.value / item.progress.target;

/**
 * SOC-02 — /community/achievements. One thing first: how far along you are
 * (a ring) and what is closest (three goals). Then what you have earned, as
 * medals; then everything else, grouped and quiet.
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

  const items = state.kind === "ready" ? state.items : [];
  const earned = items.filter((item) => item.earned);
  const locked = items.filter((item) => !item.earned);
  // Closest first; among untouched goals, the smallest target is the nearest.
  const nextUp = [...locked].sort((a, b) => ratio(b) - ratio(a) || a.progress.target - b.progress.target).slice(0, 3);

  return (
    <ProductShell>
      <div className={styles.page}>
        <div className={styles.container}>
          <Link href="/community" className={styles.back}>
            ← Cộng đồng
          </Link>

          {account.status === "signed-out" ? (
            <section className={styles.hero}>
              <div>
                <p className={styles.kicker}>Thành tích</p>
                <h1 className={styles.title}>Thành tích của bạn</h1>
                <p className={styles.lead}>Mỗi mốc được tính từ chính kết quả luyện tập — không thể tự khai.</p>
                <Link href="/login" className={styles.primary}>
                  Đăng nhập để xem
                </Link>
              </div>
            </section>
          ) : null}
          {signedIn && state.kind === "loading" ? <p className={styles.muted}>Đang tải…</p> : null}
          {state.kind === "error" ? <p className={styles.error}>Chưa tải được thành tích. Hãy thử lại.</p> : null}

          {state.kind === "ready" ? (
            <>
              <section className={styles.hero}>
                <ProgressRing value={earned.length} total={items.length} />
                <div className={styles.heroText}>
                  <p className={styles.kicker}>Thành tích</p>
                  <h1 className={styles.title}>{earned.length ? `Bạn đã mở khoá ${earned.length} huy chương` : "Huy chương đầu tiên đang chờ bạn"}</h1>
                  <p className={styles.lead}>Tính từ chính kết quả luyện tập — không thể tự khai. Chia sẻ lên cộng đồng kèm dấu xác thực.</p>
                </div>
                <div className={styles.next}>
                  <p className={styles.nextLabel}>🎯 Sắp đạt</p>
                  {nextUp.map((item) => (
                    <div key={item.key} className={styles.nextRow}>
                      <span className={styles.nextIcon} aria-hidden="true">
                        {item.icon}
                      </span>
                      <div className={styles.nextBody}>
                        <div className={styles.nextHead}>
                          <span className={styles.nextTitle}>{item.title}</span>
                          <span className={styles.nextCount}>
                            {item.progress.value}/{item.progress.target}
                          </span>
                        </div>
                        <div className={styles.bar}>
                          <div className={styles.barFill} style={{ width: `${Math.max(4, ratio(item) * 100)}%`, background: groupOf(item).color }} />
                        </div>
                      </div>
                    </div>
                  ))}
                  {nextUp.length === 0 ? <p className={styles.muted}>Bạn đã đạt mọi mốc hiện có. 🎉</p> : null}
                </div>
              </section>

              <h2 className={styles.sectionTitle}>Huy chương đã đạt</h2>
              {earned.length === 0 ? (
                <div className={styles.emptyMedals}>
                  <span aria-hidden="true">🏅</span>
                  <p>Hoàn thành bài luyện đầu tiên để nhận huy chương đầu tiên.</p>
                  <Link href="/" className={styles.primary}>
                    Bắt đầu luyện tập
                  </Link>
                </div>
              ) : (
                <div className={styles.medals}>
                  {earned.map((item, index) => {
                    const group = groupOf(item);
                    return (
                      <div key={item.key} className={styles.medal} style={{ "--medal": group.color, "--medal-soft": group.soft, "--i": index } as CSSProperties}>
                        <span className={styles.medalDisc} aria-hidden="true">
                          {item.icon}
                        </span>
                        <span className={styles.medalTitle}>{item.title}</span>
                        <span className={styles.medalGroup}>{group.title}</span>
                        {item.sharedPostId ? (
                          <Link href={`/community/posts/${item.sharedPostId}`} className={styles.medalShared}>
                            ✓ Đã chia sẻ
                          </Link>
                        ) : (
                          <button type="button" className={styles.medalShare} onClick={() => setSharing(item)}>
                            Chia sẻ
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <h2 className={styles.sectionTitle}>Các mốc tiếp theo</h2>
              <div className={styles.groups}>
                {GROUPS.map((group) => {
                  const rows = locked.filter((item) => groupOf(item).key === group.key);
                  if (!rows.length) return null;
                  return (
                    <section key={group.key} className={styles.group}>
                      <div className={styles.groupHead}>
                        <span className={styles.groupDot} style={{ background: group.color }} aria-hidden="true" />
                        <h3 className={styles.groupTitle}>{group.title}</h3>
                        <span className={styles.groupHint}>{group.hint}</span>
                      </div>
                      <ul className={styles.rows}>
                        {rows.map((item) => (
                          <li key={item.key} className={styles.row} title={item.description}>
                            <span className={styles.rowIcon} aria-hidden="true">
                              {item.icon}
                            </span>
                            <span className={styles.rowTitle}>{item.title}</span>
                            <span className={styles.rowBar}>
                              <span style={{ width: `${ratio(item) * 100}%`, background: group.color }} />
                            </span>
                            <span className={styles.rowCount}>
                              {item.progress.value}/{item.progress.target}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </section>
                  );
                })}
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

function ProgressRing({ value, total }: { value: number; total: number }) {
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const share = total ? value / total : 0;
  return (
    <div className={styles.ring} role="img" aria-label={`${value} trên ${total} thành tích`}>
      <svg viewBox="0 0 120 120">
        <circle cx="60" cy="60" r={radius} className={styles.ringTrack} />
        <circle cx="60" cy="60" r={radius} className={styles.ringFill} strokeDasharray={circumference} strokeDashoffset={circumference * (1 - share)} />
      </svg>
      <span className={styles.ringText}>
        <strong>{value}</strong>/{total}
      </span>
    </div>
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

  const group = groupOf(achievement);
  return (
    <div className={styles.backdrop} role="presentation" onClick={onClose}>
      <div className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="share-title" onClick={(event) => event.stopPropagation()}>
        <div className={styles.dialogMedal} style={{ "--medal": group.color, "--medal-soft": group.soft } as CSSProperties}>
          <span className={styles.medalDisc} aria-hidden="true">
            {achievement.icon}
          </span>
        </div>
        <h2 id="share-title" className={styles.dialogTitle}>
          {achievement.title}
        </h2>
        <p className={styles.muted}>{achievement.description}</p>
        <textarea
          className={styles.textarea}
          maxLength={20000}
          placeholder="Vài lời về chặng đường này (không bắt buộc)"
          value={body}
          onChange={(event) => setBody(event.target.value)}
          aria-label="Lời nhắn"
        />
        <label className={styles.check}>
          <input type="checkbox" checked={isPrivate} onChange={(event) => setPrivate(event.target.checked)} />
          Chỉ mình tôi xem
        </label>
        {state.kind === "error" ? <p className={styles.error}>{state.message}</p> : null}
        <div className={styles.dialogActions}>
          <button type="button" className={styles.secondary} onClick={onClose}>
            Huỷ
          </button>
          <button type="button" className={styles.primary} disabled={state.kind === "sending"} onClick={send}>
            {state.kind === "sending" ? "Đang chia sẻ…" : "Chia sẻ lên cộng đồng"}
          </button>
        </div>
      </div>
    </div>
  );
}
