"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { listAudit, type AuditItem, type Page } from "../../lib/api/adminClient";
import { formatDate } from "./adminLabels";
import styles from "./Admin.module.css";

type State = { kind: "loading" } | { kind: "error" } | { kind: "ready"; data: Page<AuditItem> };

const ACTION_GROUPS: { value: string; label: string }[] = [
  { value: "", label: "Mọi hành động" },
  { value: "user.", label: "Tài khoản (vai trò, khoá…)" },
  { value: "appeal.", label: "Khiếu nại tài khoản" },
  { value: "community.", label: "Kiểm duyệt cộng đồng" },
  { value: "content.", label: "Nội dung bài học" },
  { value: "tutor.", label: "Hồ sơ gia sư" },
  { value: "dispute.", label: "Khiếu nại buổi học" },
  { value: "payment.", label: "Thanh toán" },
  { value: "report.", label: "Báo cáo" },
];

/** ADM-01 — /admin/audit: who did what to what, and why. Read-only. */
export function AdminAuditPage({ initialTarget = "" }: { initialTarget?: string }) {
  const [action, setAction] = useState("");
  const [target, setTarget] = useState(initialTarget);
  const [page, setPage] = useState(1);
  const [state, setState] = useState<State>({ kind: "loading" });

  const validTarget = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(target.trim());

  useEffect(() => {
    let cancelled = false;
    void listAudit({ action: action || undefined, target: validTarget ? target.trim() : undefined, page }).then((result) => {
      if (!cancelled) setState(result.ok ? { kind: "ready", data: result.data } : { kind: "error" });
    });
    return () => {
      cancelled = true;
    };
  }, [action, target, validTarget, page]);

  const pages = state.kind === "ready" ? Math.max(1, Math.ceil(state.data.total / state.data.pageSize)) : 1;

  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>Nhật ký</h1>
      <p className={styles.sub}>Mọi thao tác quản trị đều được ghi lại và không thể sửa.</p>
      <div className={styles.filters}>
        <select
          className={`${styles.field} ${styles.fieldNarrow}`}
          value={action}
          onChange={(event) => {
            setAction(event.target.value);
            setPage(1);
            setState({ kind: "loading" });
          }}
          aria-label="Loại hành động"
        >
          {ACTION_GROUPS.map((group) => (
            <option key={group.value} value={group.value}>
              {group.label}
            </option>
          ))}
        </select>
        <input
          className={`${styles.field} ${styles.fieldNarrow}`}
          style={{ flex: 1 }}
          placeholder="Mã đối tượng (dán id người dùng, bài viết…)"
          value={target}
          onChange={(event) => {
            setTarget(event.target.value);
            setPage(1);
          }}
          aria-label="Mã đối tượng"
        />
      </div>
      {state.kind === "loading" ? <p className={`${styles.muted} mt-4`}>Đang tải…</p> : null}
      {state.kind === "error" ? <p className={styles.error}>Chưa tải được nhật ký.</p> : null}
      {state.kind === "ready" ? (
        <>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Thời gian</th>
                  <th>Hành động</th>
                  <th>Người thực hiện</th>
                  <th>Đối tượng</th>
                </tr>
              </thead>
              <tbody>
                {state.data.items.length === 0 ? (
                  <tr>
                    <td colSpan={4} className={styles.muted}>
                      Chưa có mục nào.
                    </td>
                  </tr>
                ) : (
                  state.data.items.map((item) => (
                    <tr key={item.id}>
                      <td>{formatDate(item.createdAt)}</td>
                      <td>
                        <strong>{item.label}</strong>
                        {item.reason ? <div className={styles.muted}>{item.reason}</div> : null}
                      </td>
                      <td>
                        {item.actor ? (
                          <Link href={`/admin/users/${item.actor.id}`} style={{ color: "var(--color-brand-strong)" }}>
                            {item.actor.displayName?.trim() || item.actor.email}
                          </Link>
                        ) : (
                          <span className={styles.badge}>{item.system ? "Hệ thống" : "Người dùng"}</span>
                        )}
                      </td>
                      <td>
                        {item.target.userId ? (
                          <>
                            <Link href={`/admin/users/${item.target.userId}`} style={{ fontWeight: 700, color: "var(--color-brand-strong)" }}>
                              {item.target.name ?? item.target.typeLabel}
                            </Link>
                            <div className={styles.muted}>{item.target.typeLabel}</div>
                          </>
                        ) : (
                          <>
                            {item.target.name ? <strong>{item.target.name}</strong> : item.target.typeLabel}
                            {item.target.name ? <div className={styles.muted}>{item.target.typeLabel}</div> : null}
                          </>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className={styles.pager}>
            <span>
              {state.data.total} mục · trang {state.data.page}/{pages}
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
