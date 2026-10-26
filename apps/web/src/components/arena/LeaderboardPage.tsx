"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ProductShell } from "../layout/ProductShell";
import { useAccount } from "../auth/AccountProvider";
import { getLeaderboard, type LeaderboardEntry } from "../../lib/api/arenaClient";
import { PlayerAvatar } from "./ArenaPage";
import styles from "./Arena.module.css";

type State = { kind: "loading" } | { kind: "error" } | { kind: "ready"; items: LeaderboardEntry[]; total: number; page: number; pageSize: number };

const MEDALS = ["🥇", "🥈", "🥉"];

/** LDR-01 — /leaderboard: one global board, by Elo from rated Arena matches. */
export function LeaderboardPage() {
  const { state: account } = useAccount();
  const myId = account.status === "signed-in" ? account.account.id : null;
  const [page, setPage] = useState(1);
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    void getLeaderboard(page).then((result) => {
      if (!cancelled) setState(result.ok ? { kind: "ready", ...result.data } : { kind: "error" });
    });
    return () => {
      cancelled = true;
    };
  }, [page]);

  const pages = state.kind === "ready" ? Math.max(1, Math.ceil(state.total / state.pageSize)) : 1;

  return (
    <ProductShell>
      <div className={styles.page}>
        <div className={styles.container}>
          <p className={styles.eyebrow}>Bảng xếp hạng</p>
          <h1 className={styles.h1}>Bảng xếp hạng Elo</h1>
          <p className={styles.lead}>Điểm Elo chỉ thay đổi qua các trận xếp hạng trong IELTS Arena, do máy chủ tính sau mỗi trận. Người chơi dưới 10 trận đang ở mức tạm tính.</p>
          <div className={`${styles.actions} mt-4`}>
            <Link href="/arena" className={styles.primary}>
              Vào Arena
            </Link>
          </div>

          <div className={`${styles.card} mt-6`} style={{ padding: "0.5rem 0.75rem", overflowX: "auto" }}>
            {state.kind === "loading" ? <p className={styles.hint} style={{ padding: "1rem" }}>Đang tải…</p> : null}
            {state.kind === "error" ? <p className={styles.error}>Chưa tải được bảng xếp hạng.</p> : null}
            {state.kind === "ready" && state.items.length === 0 ? (
              <p className={styles.hint} style={{ padding: "2rem 1rem", textAlign: "center" }}>
                Chưa có ai chơi trận xếp hạng. Hãy là người đầu tiên!
              </p>
            ) : null}
            {state.kind === "ready" && state.items.length > 0 ? (
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">Người chơi</th>
                    <th scope="col">Elo</th>
                    <th scope="col" className={styles.hideSmall}>
                      Thắng/Thua/Hoà
                    </th>
                    <th scope="col" className={styles.hideSmall}>
                      Số trận
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {state.items.map((entry) => (
                    <tr key={entry.player.id} className={entry.player.id === myId ? styles.mine : undefined}>
                      <td>{entry.rank <= 3 ? <span className={styles.rankMedal}>{MEDALS[entry.rank - 1]}</span> : entry.rank}</td>
                      <td>
                        <Link href={`/community/users/${entry.player.id}`} style={{ display: "inline-flex", alignItems: "center", gap: "0.55rem", fontWeight: 700 }}>
                          <PlayerAvatar player={entry.player} size={30} />
                          {entry.player.displayName}
                          {entry.player.id === myId ? <span className={`${styles.badge} ${styles.badgeWin}`}>Bạn</span> : null}
                        </Link>
                      </td>
                      <td style={{ fontWeight: 800 }}>
                        {entry.rating}
                        {entry.gamesPlayed < 10 ? <span className={styles.hint}> ?</span> : null}
                      </td>
                      <td className={styles.hideSmall}>
                        {entry.wins}/{entry.losses}/{entry.draws}
                      </td>
                      <td className={styles.hideSmall}>{entry.gamesPlayed}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </div>
          {pages > 1 ? (
            <div className={`${styles.actions} mt-4`} style={{ justifyContent: "center" }}>
              <button type="button" className={styles.secondary} disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>
                ← Trước
              </button>
              <span className={styles.hint} style={{ alignSelf: "center" }}>
                Trang {page}/{pages}
              </span>
              <button type="button" className={styles.secondary} disabled={page >= pages} onClick={() => setPage((value) => value + 1)}>
                Sau →
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </ProductShell>
  );
}
