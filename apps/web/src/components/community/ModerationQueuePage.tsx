"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useState } from "react";
import { ProductShell } from "../layout/ProductShell";
import { useAccount } from "../auth/AccountProvider";
import { EvidenceRefs } from "../admin/EvidenceRefs";
import { reportEvidenceUrl } from "../../lib/api/adminClient";
import { formatRelativeTime } from "../progress/progressLabels";
import { moderate, moderationHidden, moderationHistory, moderationQueue, type AuditEntry, type HiddenItem, type QueueItem } from "../../lib/api/communityClient";
import { REPORT_REASON_LABELS } from "./communityLabels";
import styles from "./Community.module.css";

type Status = "PENDING" | "REVIEWING" | "RESOLVED" | "DISMISSED";
const STATUS_LABELS: Record<Status, string> = { PENDING: "Đang chờ", REVIEWING: "Chờ admin", RESOLVED: "Đã xử lý", DISMISSED: "Đã bỏ qua" };
const HIDDEN_LABEL = "Nội dung đang ẩn";
const ACTION_LABELS: Record<string, string> = { "community.hide": "Ẩn", "community.restore": "Khôi phục", "community.dismiss": "Bỏ qua báo cáo" };
const TARGET_LABELS = { POST: "Bài viết", COMMENT: "Bình luận", USER: "Người dùng" } as const;

/**
 * SOC-01 — /admin/moderation: reports grouped by what they are about. A
 * decision needs a reason, closes every open report on the target and is
 * written to the audit log by the server. The page is only a convenience —
 * the API refuses anyone who is not a moderator or an admin.
 */
export function ModerationQueuePage() {
  const { state: account } = useAccount();
  const allowed = account.status === "signed-in" && (account.account.role === "ADMIN" || account.account.role === "MODERATOR");
  const [view, setView] = useState<Status | "HIDDEN">("PENDING");
  const status: Status = view === "HIDDEN" ? "PENDING" : view;
  const [queue, setQueue] = useState<{ kind: "loading" } | { kind: "error" } | { kind: "ready"; items: QueueItem[] }>({ kind: "loading" });

  const load = useCallback(async () => {
    const result = await moderationQueue(status);
    setQueue(result.ok ? { kind: "ready", items: result.data } : { kind: "error" });
  }, [status]);

  useEffect(() => {
    if (!allowed || view === "HIDDEN") return;
    let cancelled = false;
    moderationQueue(status).then((result) => {
      if (!cancelled) setQueue(result.ok ? { kind: "ready", items: result.data } : { kind: "error" });
    });
    return () => {
      cancelled = true;
    };
  }, [allowed, status, view]);

  return (
    <ProductShell>
      <div className={styles.page}>
        <div className={`${styles.container} ${styles.narrow}`}>
          <p className={styles.eyebrow}>Kiểm duyệt</p>
          <h1 className={styles.h1}>Báo cáo từ cộng đồng</h1>
          {account.status === "loading" ? null : !allowed ? (
            <div className={`${styles.card} mt-6`}>
              <p className={styles.empty}>Trang này dành cho đội kiểm duyệt.</p>
            </div>
          ) : (
            <>
              <div className={`${styles.segment} ${styles.segmentWrap} mt-5`} role="group" aria-label="Trạng thái">
                {(Object.keys(STATUS_LABELS) as Status[]).map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={styles.segmentButton}
                    aria-pressed={view === value}
                    onClick={() => {
                      setQueue({ kind: "loading" });
                      setView(value);
                    }}
                  >
                    {STATUS_LABELS[value]}
                  </button>
                ))}
                <button type="button" className={styles.segmentButton} aria-pressed={view === "HIDDEN"} onClick={() => {
                    setQueue({ kind: "loading" });
                    setView("HIDDEN");
                  }}>
                  {HIDDEN_LABEL}
                </button>
              </div>
              {view === "HIDDEN" ? <HiddenList /> : null}
              {view === "HIDDEN" ? null : <div className="mt-4 flex flex-col gap-4">
                {queue.kind === "loading" ? <p className={styles.empty}>Đang tải…</p> : null}
                {queue.kind === "error" ? <p className={styles.error}>Chưa tải được hàng chờ.</p> : null}
                {queue.kind === "ready" && queue.items.length === 0 ? (
                  <div className={styles.card}>
                    <p className={styles.empty}>Không có báo cáo nào.</p>
                  </div>
                ) : null}
                {queue.kind === "ready"
                  ? queue.items.map((item) => <QueueCard key={`${item.targetType}:${item.targetId}`} item={item} actionable={status === "PENDING" || status === "REVIEWING"} isAdmin={account.status === "signed-in" && account.account.role === "ADMIN"} onDone={load} />)
                  : null}
              </div>}
            </>
          )}
        </div>
      </div>
    </ProductShell>
  );
}

/** SOC-04 — what is hidden right now, with a way back: a restore needs a reason and is audited like any other decision. */
function HiddenList() {
  const [state, setState] = useState<{ kind: "loading" } | { kind: "error" } | { kind: "ready"; items: HiddenItem[]; nextCursor: string | null }>({ kind: "loading" });
  const [message, setMessage] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  // Set when a page failed to load: automatic loading stops until the person presses "Thử lại".
  const [autoFailed, setAutoFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    moderationHidden().then((result) => {
      if (!cancelled) setState(result.ok ? { kind: "ready", items: result.data.items, nextCursor: result.data.nextCursor } : { kind: "error" });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const nextCursor = state.kind === "ready" ? state.nextCursor : null;
  const loadMore = useCallback(async () => {
    if (!nextCursor) return;
    setMore(true);
    const result = await moderationHidden(nextCursor);
    setMore(false);
    if (result.ok) {
      setAutoFailed(false);
      const page = result.data;
      // Functional update: a card restored while this page was loading must not come back.
      setState((current) => {
        if (current.kind !== "ready") return current;
        const known = new Set(current.items.map((item) => item.id));
        return { kind: "ready", items: [...current.items, ...page.items.filter((item) => !known.has(item.id))], nextCursor: page.nextCursor };
      });
    } else setAutoFailed(true);
  }, [nextCursor]);

  // Restores can empty a page while older items remain: fetch the next page instead of showing "nothing hidden".
  const emptyPage = state.kind === "ready" && state.items.length === 0;
  useEffect(() => {
    if (!emptyPage || !nextCursor || more || autoFailed) return;
    const timer = setTimeout(() => void loadMore(), 0);
    return () => clearTimeout(timer);
  }, [emptyPage, nextCursor, more, autoFailed, loadMore]);

  const restored = (item: HiddenItem) => {
    setMessage(`Đã khôi phục ${item.type === "post" ? "bài viết" : "bình luận"}. Nó hiển thị lại với mọi người.`);
    setState((current) => (current.kind === "ready" ? { ...current, items: current.items.filter((entry) => entry.id !== item.id) } : current));
  };

  return (
    <div className="mt-4 flex flex-col gap-4">
      {message ? (
        <p className={styles.notice} role="status">
          {message}
        </p>
      ) : null}
      {state.kind === "loading" || (emptyPage && nextCursor && !autoFailed) ? <p className={styles.empty}>Đang tải…</p> : null}
      {autoFailed ? (
        <p className={styles.error} role="alert">
          Chưa tải thêm được.{" "}
          <button type="button" className={styles.readMore} style={{ marginTop: 0 }} disabled={more} onClick={() => void loadMore()}>
            Thử lại
          </button>
        </p>
      ) : null}
      {state.kind === "error" ? (
        <p className={styles.error} role="alert">
          Chưa tải được danh sách nội dung đang ẩn.
        </p>
      ) : null}
      {emptyPage && !nextCursor ? (
        <div className={styles.card}>
          <p className={styles.empty}>Hiện không có nội dung nào đang bị ẩn.</p>
        </div>
      ) : null}
      {state.kind === "ready" ? state.items.map((item) => <HiddenCard key={`${item.type}:${item.id}`} item={item} onRestored={() => restored(item)} />) : null}
      {state.kind === "ready" && state.nextCursor && state.items.length > 0 && !autoFailed ? (
        <button type="button" className={styles.secondary} disabled={more} onClick={() => void loadMore()}>
          {more ? "Đang tải…" : "Xem thêm"}
        </button>
      ) : null}
    </div>
  );
}

function HiddenCard({ item, onRestored }: { item: HiddenItem; onRestored: () => void }) {
  const [reason, setReason] = useState("");
  const [state, setState] = useState<{ kind: "idle" | "sending" } | { kind: "error"; message: string }>({ kind: "idle" });
  const [history, setHistory] = useState<{ kind: "closed" } | { kind: "loading" } | { kind: "error" } | { kind: "ready"; entries: AuditEntry[] }>({ kind: "closed" });
  const canAct = reason.trim().length >= 3 && state.kind !== "sending";
  const historyId = useId();

  const restore = async () => {
    setState({ kind: "sending" });
    const result = await moderate({ targetType: item.type === "post" ? "POST" : "COMMENT", targetId: item.id, action: "RESTORE", reason: reason.trim() });
    if (result.ok) onRestored();
    else setState({ kind: "error", message: result.message ?? "Chưa khôi phục được. Hãy thử lại." });
  };

  const toggleHistory = async () => {
    if (history.kind !== "closed") {
      setHistory({ kind: "closed" });
      return;
    }
    setHistory({ kind: "loading" });
    const result = await moderationHistory(item.type === "post" ? "POST" : "COMMENT", item.id);
    setHistory(result.ok ? { kind: "ready", entries: result.data } : { kind: "error" });
  };

  return (
    <article className={`${styles.card} ${styles.queueItem}`}>
      <div className={styles.meta}>
        <span className={styles.typeBadge}>{item.type === "post" ? "Bài viết" : "Bình luận"}</span>
        <span>
          Ẩn {formatRelativeTime(item.hiddenAt)}
          {item.hiddenBy ? ` bởi ${item.hiddenBy.displayName}` : ""}
        </span>
        {item.reportCount > 0 ? <span>{item.reportCount} báo cáo</span> : null}
      </div>
      <p className={styles.hint}>
        Tác giả: <strong>{item.author.displayName}</strong>
        {" · "}
        <Link href={`/community/posts/${item.post.id}`} className={styles.readMore} style={{ marginTop: 0 }}>
          {item.type === "post" ? "Mở bài viết" : "Mở bài viết chứa bình luận"}
        </Link>
      </p>
      {item.type === "comment" && item.post.title ? <p className={styles.hint}>Trong bài: {item.post.title}</p> : null}
      {item.type === "post" && item.post.title ? <p className={styles.postTitle} style={{ marginTop: 0, fontSize: "1rem" }}>{item.post.title}</p> : null}
      {item.excerpt ? <p className={styles.quote}>{item.excerpt}</p> : null}
      <p className={styles.hint}>Lý do ẩn: {item.reason ?? "Không có ghi chú."}</p>
      <input className={styles.input} placeholder="Lý do khôi phục (bắt buộc, được ghi vào nhật ký)" maxLength={1000} value={reason} onChange={(event) => setReason(event.target.value)} aria-label="Lý do khôi phục" />
      {state.kind === "error" ? (
        <p className={styles.error} role="alert">
          {state.message}
        </p>
      ) : null}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
        <button type="button" className={styles.primary} disabled={!canAct} onClick={() => void restore()}>
          Khôi phục
        </button>
        <button type="button" className={styles.secondary} aria-expanded={history.kind !== "closed"} aria-controls={historyId} onClick={() => void toggleHistory()}>
          Lịch sử
        </button>
      </div>
      <div id={historyId}>
      {history.kind === "loading" ? <p className={styles.hint}>Đang tải…</p> : null}
      {history.kind === "error" ? (
        <p className={styles.error} role="alert">
          Chưa tải được lịch sử.
        </p>
      ) : null}
      {history.kind === "ready" ? (
        history.entries.length === 0 ? (
          <p className={styles.hint}>Chưa có ghi chép nào.</p>
        ) : (
          <ul className={styles.hint} style={{ listStyle: "disc", paddingLeft: "1.2rem", display: "flex", flexDirection: "column", gap: "0.35rem" }}>
            {history.entries.map((entry) => (
              <li key={entry.id}>
                {ACTION_LABELS[entry.action] ?? entry.action} · {entry.actor?.displayName?.trim() || "Hệ thống"} · {formatRelativeTime(entry.createdAt)}
                {entry.reason ? ` — ${entry.reason}` : ""}
              </li>
            ))}
          </ul>
        )
      ) : null}
      </div>
    </article>
  );
}

function QueueCard(props: { item: QueueItem; actionable: boolean; isAdmin: boolean; onDone: () => void }) {
  if (props.item.redacted) {
    return (
      <article className={`${styles.card} ${styles.queueItem}`}>
        <p className={styles.hint}>Có báo cáo về một tài khoản mà bạn không được xử lý (chính bạn, hoặc tài khoản quản trị). Báo cáo đang chờ quản trị viên khác xử lý.</p>
      </article>
    );
  }
  return <QueueCardBody {...props} />;
}

function QueueCardBody({ item, actionable, isAdmin, onDone }: { item: QueueItem; actionable: boolean; isAdmin: boolean; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const [state, setState] = useState<{ kind: "idle" | "sending" } | { kind: "error"; message: string }>({ kind: "idle" });
  const hidden = item.target?.moderationStatus === "HIDDEN";

  const act = async (action: "HIDE" | "RESTORE" | "DISMISS" | "ESCALATE" | "SUSPEND") => {
    setState({ kind: "sending" });
    const result = await moderate({ targetType: item.targetType, targetId: item.targetId, action, reason: reason.trim() });
    if (result.ok) onDone();
    else setState({ kind: "error", message: result.message ?? "Chưa thực hiện được. Hãy thử lại." });
  };

  const reasons = [...new Set(item.reports.map((report) => report.reason))];
  const openEvidence = async (reportId: string, index: number) => {
    const result = await reportEvidenceUrl(reportId, index);
    if (result.ok) window.open(result.data.url, "_blank", "noopener,noreferrer");
    else setState({ kind: "error", message: "Chưa mở được ảnh." });
  };
  const canAct = reason.trim().length >= 3 && state.kind !== "sending";

  return (
    <article className={`${styles.card} ${styles.queueItem}`}>
      <div className={styles.meta}>
        <span className={styles.typeBadge}>{TARGET_LABELS[item.targetType]}</span>
        <span>
          {item.reports.length} báo cáo · lần đầu {formatRelativeTime(item.firstReportedAt)}
        </span>
        {hidden ? <span className={`${styles.flag} ${styles.flagHidden}`}>Đang ẩn</span> : null}
      </div>
      <div className={styles.reasonList}>
        {reasons.map((value) => (
          <span key={value} className={styles.reason}>
            {REPORT_REASON_LABELS[value]}
          </span>
        ))}
      </div>
      {item.target ? (
        <>
          <p className={styles.hint}>
            {item.targetType === "USER" ? "Người bị báo cáo" : "Tác giả"}: <strong>{item.target.author?.displayName ?? "—"}</strong>
            {item.target.postId ? (
              <>
                {" · "}
                <Link href={`/community/posts/${item.target.postId}`} className={styles.readMore} style={{ marginTop: 0 }}>
                  Mở bài viết
                </Link>
              </>
            ) : null}
            {item.targetType === "USER" && item.target.author ? (
              <>
                {" · "}
                <Link href={`/community/users/${item.target.author.id}`} className={styles.readMore} style={{ marginTop: 0 }}>
                  Mở hồ sơ
                </Link>
              </>
            ) : null}
          </p>
          {item.target.title ? <p className={styles.postTitle} style={{ marginTop: 0, fontSize: "1rem" }}>{item.target.title}</p> : null}
          {item.target.body ? <p className={styles.quote}>{item.target.body}</p> : null}
        </>
      ) : (
        <p className={styles.removed}>Nội dung đã bị tác giả xoá.</p>
      )}
      {item.targetType === "USER" && item.account ? (
        <p className={styles.hint}>
          Tài khoản: {item.account.banned ? "đã khoá vĩnh viễn" : item.account.suspended ? (item.account.automatic ? "ĐÃ KHOÁ TỰ ĐỘNG — chờ admin xem lại" : "đang bị khoá") : "đang hoạt động"}
          {item.target?.author ? (
            <>
              {" · "}
              <Link href={`/admin/users/${item.target.author.id}`} className={styles.readMore} style={{ marginTop: 0 }}>
                Trang quản trị người dùng
              </Link>
            </>
          ) : null}
        </p>
      ) : null}
      <ul className={styles.hint} style={{ listStyle: "disc", paddingLeft: "1.2rem", display: "flex", flexDirection: "column", gap: "0.5rem" }}>
        {item.reports
          .filter((report) => report.details || report.reporter || report.evidence.images > 0 || report.evidence.refs.length > 0)
          .map((report) => (
            <li key={report.id}>
              {report.details}
              {report.reporter ? <span> — người báo cáo: {report.reporter.displayName?.trim() || report.reporter.email || "một học viên"}{report.reporter.email ? ` (${report.reporter.email})` : ""}</span> : null}
              {report.evidence.images > 0 ? (
                <span style={{ display: "inline-flex", gap: "0.4rem", marginLeft: "0.5rem" }}>
                  {Array.from({ length: report.evidence.images }, (_, index) => (
                    <button key={index} type="button" className={styles.readMore} style={{ marginTop: 0 }} onClick={() => void openEvidence(report.id, index)}>
                      Xem ảnh {index + 1}
                    </button>
                  ))}
                </span>
              ) : null}
              <EvidenceRefs refs={report.evidence.refs} />
            </li>
          ))}
      </ul>
      {actionable ? (
        <>
          <input className={styles.input} placeholder="Lý do quyết định (bắt buộc, được ghi vào nhật ký)" maxLength={1000} value={reason} onChange={(event) => setReason(event.target.value)} aria-label="Lý do" />
          {state.kind === "error" ? <p className={styles.error}>{state.message}</p> : null}
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
            {item.targetType !== "USER" && item.target ? (
              hidden ? (
                <button type="button" className={styles.primary} disabled={!canAct} onClick={() => act("RESTORE")}>
                  Khôi phục
                </button>
              ) : (
                <button type="button" className={styles.primary} disabled={!canAct} onClick={() => act("HIDE")}>
                  Ẩn nội dung
                </button>
              )
            ) : null}
            {item.targetType === "USER" && !item.account?.suspended ? (
              <>
                {isAdmin ? (
                  <button type="button" className={styles.primary} disabled={!canAct} onClick={() => act("SUSPEND")}>
                    Khoá tài khoản
                  </button>
                ) : null}
                {!isAdmin ? (
                  <button type="button" className={styles.primary} disabled={!canAct} onClick={() => act("ESCALATE")}>
                    Chuyển lên admin
                  </button>
                ) : null}
              </>
            ) : null}
            {item.targetType === "USER" && item.account?.automatic && isAdmin ? (
              <button type="button" className={styles.primary} disabled={!canAct} onClick={() => act("SUSPEND")}>
                Xác nhận khoá
              </button>
            ) : null}
            <button type="button" className={styles.secondary} disabled={!canAct} onClick={() => act("DISMISS")}>
              Bỏ qua báo cáo
            </button>
          </div>
        </>
      ) : null}
    </article>
  );
}
