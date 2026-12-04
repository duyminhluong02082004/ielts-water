"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { listUsers, type Page, type UserRow } from "../../lib/api/adminClient";
import { ROLE_LABELS, STATUS_LABELS, formatDay, statusBadgeClass } from "./adminLabels";
import styles from "./Admin.module.css";

type State = { kind: "loading" } | { kind: "error" } | { kind: "ready"; data: Page<UserRow> };

/** ADM-01 — /admin/users: find a person by email or name, filter by role and status. */
export function AdminUsersPage({ initialStatus = "" }: { initialStatus?: string }) {
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState(initialStatus);
  const [page, setPage] = useState(1);
  const [state, setState] = useState<State>({ kind: "loading" });

  // Search runs when the box settles, not on every key.
  useEffect(() => {
    const timer = setTimeout(() => {
      setQ(text.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [text]);

  useEffect(() => {
    let cancelled = false;
    void listUsers({ q: q || undefined, role: role || undefined, status: status || undefined, page }).then((result) => {
      if (!cancelled) setState(result.ok ? { kind: "ready", data: result.data } : { kind: "error" });
    });
    return () => {
      cancelled = true;
    };
  }, [q, role, status, page]);

  const pages = state.kind === "ready" ? Math.max(1, Math.ceil(state.data.total / state.data.pageSize)) : 1;

  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>Người dùng</h1>
      <p className={styles.sub}>Tìm theo email hoặc tên hiển thị.</p>
      <div className={styles.filters}>
        <input className={`${styles.field} ${styles.fieldNarrow}`} style={{ flex: 1 }} placeholder="Tìm email hoặc tên…" value={text} onChange={(event) => setText(event.target.value)} aria-label="Tìm người dùng" />
        <select
          className={`${styles.field} ${styles.fieldNarrow}`}
          value={role}
          onChange={(event) => {
            setRole(event.target.value);
            setPage(1);
            setState({ kind: "loading" });
          }}
          aria-label="Vai trò"
        >
          <option value="">Mọi vai trò</option>
          {Object.entries(ROLE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select
          className={`${styles.field} ${styles.fieldNarrow}`}
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
            setState({ kind: "loading" });
          }}
          aria-label="Trạng thái"
        >
          <option value="">Mọi trạng thái</option>
          <option value="active">Đang hoạt động</option>
          <option value="suspended">Đang bị khoá</option>
          <option value="banned">Khoá vĩnh viễn</option>
          <option value="deactivated">Tự tạm ngưng</option>
        </select>
      </div>

      {state.kind === "loading" ? <p className={`${styles.muted} mt-4`}>Đang tải…</p> : null}
      {state.kind === "error" ? <p className={styles.error}>Chưa tải được danh sách.</p> : null}
      {state.kind === "ready" ? (
        <>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Người dùng</th>
                  <th>Vai trò</th>
                  <th>Trạng thái</th>
                  <th>Tham gia</th>
                </tr>
              </thead>
              <tbody>
                {state.data.items.length === 0 ? (
                  <tr>
                    <td colSpan={4} className={styles.muted}>
                      Không có người dùng phù hợp.
                    </td>
                  </tr>
                ) : (
                  state.data.items.map((user) => (
                    <tr key={user.id}>
                      <td>
                        <Link href={`/admin/users/${user.id}`} style={{ fontWeight: 700, color: "var(--color-brand-strong)" }}>
                          {user.displayName?.trim() || user.email}
                        </Link>
                        <div className={styles.muted}>{user.email}</div>
                      </td>
                      <td>{ROLE_LABELS[user.role]}</td>
                      <td>
                        <span className={statusBadgeClass(user.status, styles)}>{STATUS_LABELS[user.status]}</span>
                      </td>
                      <td>{formatDay(user.createdAt)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className={styles.pager}>
            <span>
              {state.data.total} người · trang {state.data.page}/{pages}
            </span>
            <span className="flex gap-2">
              <button type="button" className={styles.btn} disabled={page <= 1} onClick={() => setPage(page - 1)}>
                ← Trước
              </button>
              <button type="button" className={styles.btn} disabled={page >= pages} onClick={() => setPage(page + 1)}>
                Sau →
              </button>
            </span>
          </div>
        </>
      ) : null}
    </div>
  );
}
