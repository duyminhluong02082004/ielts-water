"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { REPORT_REASON_LABELS } from "../community/communityLabels";
import { appealImageUrl, decideAppeal, listAppeals, reportEvidenceUrl, type AppealItem, type Page } from "../../lib/api/adminClient";
import { APPEAL_STATUS_LABELS, REPORT_STATUS_LABELS, adminError, formatDate } from "./adminLabels";
import { EvidenceRefs } from "./EvidenceRefs";
import styles from "./Admin.module.css";

type Status = "PENDING" | "APPROVED" | "REJECTED";
type State = { kind: "loading" } | { kind: "error" } | { kind: "ready"; data: Page<AppealItem> };

/** ADM-01 — /admin/appeals: appeals from suspended people. Approve lifts the suspension; reject keeps it. */
export function AdminAppealsPage() {
  const [status, setStatus] = useState<Status>("PENDING");
  const [page, setPage] = useState(1);
  const [state, setState] = useState<State>({ kind: "loading" });

  const load = useCallback(async () => {
    const result = await listAppeals({ status, page });
    setState(result.ok ? { kind: "ready", data: result.data } : { kind: "error" });
  }, [status, page]);

  useEffect(() => {
    let cancelled = false;
    void listAppeals({ status, page }).then((result) => {
      if (!cancelled) setState(result.ok ? { kind: "ready", data: result.data } : { kind: "error" });
    });
    return () => {
      cancelled = true;
    };
  }, [status, page]);

  const pages = state.kind === "ready" ? Math.max(1, Math.ceil(state.data.total / state.data.pageSize)) : 1;

  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>Khiếu nại tài khoản</h1>
      <p className={styles.sub}>Người bị khoá có thể gửi giải trình và bằng chứng. Chấp nhận sẽ mở khoá tài khoản; từ chối giữ nguyên khoá (đồng hồ 30 ngày không chạy lại).</p>
      <div className={styles.filters} role="group" aria-label="Trạng thái">
        {(Object.keys(APPEAL_STATUS_LABELS) as Status[]).map((value) => (
          <button
            key={value}
            type="button"
            className={`${styles.btn} ${status === value ? styles.btnPrimary : ""}`}
            aria-pressed={status === value}
            onClick={() => {
              setStatus(value);
              setPage(1);
              setState({ kind: "loading" });
            }}
          >
            {APPEAL_STATUS_LABELS[value]}
          </button>
        ))}
      </div>
      {state.kind === "loading" ? <p className={`${styles.muted} mt-4`}>Đang tải…</p> : null}
      {state.kind === "error" ? <p className={styles.error}>Chưa tải được danh sách.</p> : null}
      {state.kind === "ready" && state.data.items.length === 0 ? <div className={styles.panel}><p className={styles.muted}>Không có khiếu nại nào.</p></div> : null}
      {state.kind === "ready" ? state.data.items.map((item) => <AppealCard key={item.id} item={item} onDone={load} />) : null}
      {state.kind === "ready" && state.data.total > state.data.pageSize ? (
        <div className={styles.pager}>
          <span>
            Trang {state.data.page}/{pages}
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
      ) : null}
    </div>
  );
}

function AppealCard({ item, onDone }: { item: AppealItem; onDone: () => Promise<void> }) {
  const [reason, setReason] = useState("");
  const [state, setState] = useState<{ kind: "idle" | "busy" } | { kind: "error"; message: string }>({ kind: "idle" });

  const open = async (call: Promise<{ ok: true; data: { url: string } } | { ok: false }>) => {
    const result = await call;
    if (result.ok) window.open(result.data.url, "_blank", "noopener,noreferrer");
    else setState({ kind: "error", message: "Chưa mở được ảnh." });
  };

  const decide = async (decision: "APPROVE" | "REJECT") => {
    setState({ kind: "busy" });
    const result = await decideAppeal(item.id, { decision, reason: reason.trim() });
    if (result.ok) await onDone();
    else setState({ kind: "error", message: adminError(result.code) });
  };

  return (
    <article className={styles.panel}>
      <div>
        <Link href={`/admin/users/${item.user.id}`} style={{ fontWeight: 800, color: "var(--color-brand-strong)" }}>
          {item.user.displayName?.trim() || item.user.email}
        </Link>{" "}
        <span className={styles.badge}>{APPEAL_STATUS_LABELS[item.status]}</span> <span className={styles.muted}>{formatDate(item.createdAt)}</span>
      </div>
      {item.suspension ? (
        <p className={`${styles.muted} mt-2`}>
          Bị khoá từ {formatDate(item.suspension.at)} ({item.suspension.automatic ? "tự động bởi hệ thống" : "bởi admin"}
          {item.suspension.banned ? ", đã khoá vĩnh viễn" : ""}). Lý do: {item.suspension.reason ?? "—"}
        </p>
      ) : (
        <p className={`${styles.muted} mt-2`}>Tài khoản hiện không còn bị khoá.</p>
      )}
      <p className="mt-3" style={{ whiteSpace: "pre-wrap" }}>{item.message}</p>
      {item.imageCount > 0 ? (
        <div className={styles.thumbs}>
          {Array.from({ length: item.imageCount }, (_, index) => (
            <button key={index} type="button" className={styles.btn} onClick={() => void open(appealImageUrl(item.id, index))}>
              Xem ảnh giải trình {index + 1}
            </button>
          ))}
        </div>
      ) : null}

      {item.reports.length > 0 ? (
        <div className="mt-3">
          <p className={styles.cardTitle}>Báo cáo liên quan ({item.reports.length})</p>
          <div className={styles.list}>
            {item.reports.map((report) => (
              <div key={report.id} className={styles.listItem}>
                <span className={styles.badge}>{REPORT_REASON_LABELS[report.reason as keyof typeof REPORT_REASON_LABELS] ?? report.reason}</span> <span className={styles.badge}>{REPORT_STATUS_LABELS[report.status] ?? report.status}</span>
                <p className="mt-1">{report.details}</p>
                <p className={`${styles.muted} mt-1`}>Người báo cáo: {report.reporter.displayName?.trim() || report.reporter.email}</p>
                <div className={styles.thumbs}>
                  {Array.from({ length: report.evidence.images }, (_, index) => (
                    <button key={index} type="button" className={styles.btn} onClick={() => void open(reportEvidenceUrl(report.id, index))}>
                      Xem bằng chứng {index + 1}
                    </button>
                  ))}
                </div>
                <EvidenceRefs refs={report.evidence.refs} />
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {item.status === "PENDING" ? (
        <div className="mt-3">
          <textarea className={styles.field} rows={2} maxLength={1000} placeholder="Lý do quyết định (bắt buộc, gửi cho người dùng và ghi vào nhật ký)" value={reason} onChange={(event) => setReason(event.target.value)} aria-label="Lý do" />
          {state.kind === "error" ? <p className={styles.error}>{state.message}</p> : null}
          <div className={styles.actions}>
            <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} disabled={reason.trim().length < 3 || state.kind === "busy"} onClick={() => void decide("APPROVE")}>
              Chấp nhận và mở khoá
            </button>
            <button type="button" className={`${styles.btn} ${styles.btnDanger}`} disabled={reason.trim().length < 3 || state.kind === "busy"} onClick={() => void decide("REJECT")}>
              Từ chối
            </button>
          </div>
          <p className={`${styles.muted} mt-2`}>Muốn khoá vĩnh viễn sau khi từ chối? Vào trang người dùng và chọn “Khoá vĩnh viễn”.</p>
        </div>
      ) : item.decisionReason ? (
        <p className={`${styles.muted} mt-3`}>Quyết định ({formatDate(item.decidedAt)}): {item.decisionReason}</p>
      ) : null}
    </article>
  );
}
