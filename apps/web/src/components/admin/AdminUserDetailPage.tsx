"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { REPORT_REASON_LABELS } from "../community/communityLabels";
import { banUser, changeRole, getUser, markContacted, reportEvidenceUrl, suspendUser, unsuspendUser, type Role, type UserDetail } from "../../lib/api/adminClient";
import { AI_LABELS, REPORT_STATUS_LABELS, ROLE_LABELS, SKILL_LABELS, STATUS_LABELS, adminError, formatDate, statusBadgeClass, APPEAL_STATUS_LABELS } from "./adminLabels";
import { EvidenceRefs } from "./EvidenceRefs";
import styles from "./Admin.module.css";

type State = { kind: "loading" } | { kind: "missing" } | { kind: "error" } | { kind: "ready"; user: UserDetail };

/** ADM-01 — /admin/users/[id]: everything about one person, and the actions on them. */
export function AdminUserDetailPage({ id }: { id: string }) {
  const [state, setState] = useState<State>({ kind: "loading" });

  const load = useCallback(async () => {
    const result = await getUser(id);
    setState(result.ok ? { kind: "ready", user: result.data } : result.status === 404 ? { kind: "missing" } : { kind: "error" });
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    void getUser(id).then((result) => {
      if (!cancelled) setState(result.ok ? { kind: "ready", user: result.data } : result.status === 404 ? { kind: "missing" } : { kind: "error" });
    });
    return () => {
      cancelled = true;
    };
  }, [id]);

  return (
    <div className={styles.page}>
      <Link href="/admin/users" className={styles.muted}>
        ← Người dùng
      </Link>
      {state.kind === "loading" ? <p className={`${styles.muted} mt-4`}>Đang tải…</p> : null}
      {state.kind === "missing" ? <p className={styles.error}>Không tìm thấy người dùng này.</p> : null}
      {state.kind === "error" ? <p className={styles.error}>Chưa tải được thông tin.</p> : null}
      {state.kind === "ready" ? <Detail user={state.user} reload={load} /> : null}
    </div>
  );
}

function Detail({ user, reload }: { user: UserDetail; reload: () => Promise<void> }) {
  const suspension = user.suspension;
  return (
    <>
      <h1 className={`${styles.h1} mt-2`}>{user.displayName?.trim() || user.email}</h1>
      <p className={styles.sub}>
        {user.email} · <span className={statusBadgeClass(user.status, styles)}>{STATUS_LABELS[user.status]}</span> · {ROLE_LABELS[user.role]}
      </p>

      {suspension ? (
        <section className={`${styles.panel} ${styles.panelBad}`} aria-label="Khoá tài khoản">
          <p className={styles.sectionTitle}>{suspension.banned ? "Khoá vĩnh viễn" : "Tài khoản đang bị khoá"}</p>
          <p className="mt-1" style={{ fontSize: "0.9rem" }}>
            Từ {formatDate(suspension.at)} · {suspension.automatic ? "khoá tự động bởi hệ thống (chờ admin xem lại)" : `bởi ${suspension.by?.displayName ?? "quản trị viên"}`}
          </p>
          {suspension.reason ? <p className="mt-1" style={{ fontSize: "0.9rem" }}>Lý do: {suspension.reason}</p> : null}
          {suspension.banned ? (
            <p className="mt-1" style={{ fontSize: "0.9rem" }}>
              Đã khoá vĩnh viễn từ {formatDate(suspension.bannedAt)}. Dữ liệu vẫn được giữ lại.
            </p>
          ) : suspension.contactedAt ? (
            <p className="mt-1" style={{ fontSize: "0.9rem" }}>
              Đã liên hệ qua email lúc {formatDate(suspension.contactedAt)} — đồng hồ 30 ngày đã dừng.
            </p>
          ) : suspension.banDeadline ? (
            <p className="mt-1" style={{ fontSize: "0.9rem" }}>
              Hạn khiếu nại: <strong>{formatDate(suspension.banDeadline)}</strong>. Quá hạn mà không khiếu nại hay liên hệ, tài khoản tự động bị khoá vĩnh viễn.
            </p>
          ) : (
            <p className="mt-1" style={{ fontSize: "0.9rem" }}>
              Người này đã khiếu nại: đồng hồ 30 ngày đã dừng. Tài khoản giữ nguyên trạng thái bị khoá cho tới khi admin quyết định.
            </p>
          )}
        </section>
      ) : null}

      <Actions user={user} reload={reload} />

      <div className={styles.grid}>
        <div className={styles.card}>
          <p className={styles.cardTitle}>Hồ sơ</p>
          <div className={styles.line}>
            <span>Tham gia</span>
            <strong>{formatDate(user.createdAt)}</strong>
          </div>
          <div className={styles.line}>
            <span>Hoạt động gần nhất</span>
            <strong>{formatDate(user.lastActiveAt)}</strong>
          </div>
          <div className={styles.line}>
            <span>Email đã xác minh</span>
            <strong>{user.emailVerified ? "Rồi" : "Chưa"}</strong>
          </div>
          {user.deactivatedAt ? (
            <div className={styles.line}>
              <span>Tự tạm ngưng từ</span>
              <strong>{formatDate(user.deactivatedAt)}</strong>
            </div>
          ) : null}
        </div>
        <div className={styles.card}>
          <p className={styles.cardTitle}>Bài làm</p>
          {(Object.keys(SKILL_LABELS) as (keyof typeof SKILL_LABELS)[]).map((skill) => (
            <div key={skill} className={styles.line}>
              <span>{SKILL_LABELS[skill]}</span>
              <strong>{user.attempts[skill]}</strong>
            </div>
          ))}
        </div>
        <div className={styles.card}>
          <p className={styles.cardTitle}>Gia sư, buổi học, cộng đồng</p>
          <div className={styles.line}>
            <span>Gia sư</span>
            <strong>{user.tutor ? user.tutor.status : "Không"}</strong>
          </div>
          <div className={styles.line}>
            <span>Buổi học (học viên)</span>
            <strong>{user.bookings.asLearner}</strong>
          </div>
          <div className={styles.line}>
            <span>Buổi học (gia sư)</span>
            <strong>{user.bookings.asTutor}</strong>
          </div>
          <div className={styles.line}>
            <span>Bài viết / bình luận</span>
            <strong>
              {user.community.posts} / {user.community.comments}
            </strong>
          </div>
        </div>
      </div>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Báo cáo về người này{user.reportsAgainstRedacted ? "" : ` (${user.reportsAgainst.length})`}</h2>
        {user.reportsAgainstRedacted ? <p className={`${styles.muted} mt-2`}>Báo cáo về chính bạn được quản trị viên khác xử lý, nên không hiển thị ở đây.</p> : null}
        {!user.reportsAgainstRedacted && user.reportsAgainst.length === 0 ? <p className={`${styles.muted} mt-2`}>Chưa có báo cáo nào.</p> : null}
        <div className={styles.list}>
          {user.reportsAgainst.map((report) => (
            <div key={report.id} className={styles.listItem}>
              <div>
                <span className={styles.badge}>{REPORT_REASON_LABELS[report.reason as keyof typeof REPORT_REASON_LABELS] ?? report.reason}</span>{" "}
                <span className={styles.badge}>{REPORT_STATUS_LABELS[report.status]}</span>{" "}
                <span className={styles.muted}>{formatDate(report.createdAt)}</span>
              </div>
              <p className="mt-1">{report.details}</p>
              <p className={`${styles.muted} mt-1`}>
                Người báo cáo:{" "}
                <Link href={`/admin/users/${report.reporter.id}`} style={{ color: "var(--color-brand-strong)" }}>
                  {report.reporter.displayName?.trim() || report.reporter.email}
                </Link>
              </p>
              <Evidence report={report} />
              {report.resolution ? <p className={`${styles.muted} mt-1`}>Kết quả: {report.resolution}</p> : null}
            </div>
          ))}
        </div>
      </section>

      {user.appeals.length > 0 ? (
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Khiếu nại tài khoản</h2>
          <div className={styles.list}>
            {user.appeals.map((appeal) => (
              <div key={appeal.id} className={styles.listItem}>
                <span className={styles.badge}>{APPEAL_STATUS_LABELS[appeal.status]}</span> <span className={styles.muted}>{formatDate(appeal.createdAt)} · {appeal.imageCount} ảnh</span>
                <p className="mt-1">{appeal.message}</p>
                {appeal.decisionReason ? <p className={`${styles.muted} mt-1`}>Quyết định: {appeal.decisionReason}</p> : null}
                {appeal.status === "PENDING" ? (
                  <Link href="/admin/appeals" style={{ color: "var(--color-brand-strong)", fontWeight: 700 }}>
                    Xử lý tại Khiếu nại tài khoản →
                  </Link>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Dùng AI</h2>
        <p className={styles.sub}>Chỉ đếm lượt, không lưu hay hiển thị nội dung.</p>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Loại</th>
                <th>7 ngày</th>
                <th>30 ngày</th>
              </tr>
            </thead>
            <tbody>
              {(Object.keys(AI_LABELS) as (keyof typeof AI_LABELS)[]).map((type) => (
                <tr key={type}>
                  <td>{AI_LABELS[type]}</td>
                  <td>{user.aiUsage.last7Days[type]}</td>
                  <td>{user.aiUsage.last30Days[type]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {user.aiUsage.recent.length > 0 ? (
          <div className={styles.list}>
            {user.aiUsage.recent.map((item, index) => (
              <div key={`${item.at}-${index}`} className={styles.listItem}>
                {AI_LABELS[item.type]} · <span className={styles.muted}>{formatDate(item.at)}</span>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Nhật ký gần đây</h2>
        {user.audit.length === 0 ? <p className={`${styles.muted} mt-2`}>Chưa có.</p> : null}
        <div className={styles.list}>
          {user.audit.map((entry) => (
            <div key={entry.id} className={styles.listItem}>
              <strong>{entry.label}</strong> · {entry.actor?.displayName ?? "Hệ thống"} · <span className={styles.muted}>{formatDate(entry.createdAt)}</span>
              {entry.reason ? <p className={`${styles.muted} mt-1`}>{entry.reason}</p> : null}
            </div>
          ))}
        </div>
        <Link href={`/admin/audit?target=${user.id}`} className={styles.muted}>
          Xem toàn bộ nhật ký →
        </Link>
      </section>
    </>
  );
}

function Evidence({ report }: { report: UserDetail["reportsAgainst"][number] }) {
  const [error, setError] = useState(false);
  const open = async (index: number) => {
    setError(false);
    const result = await reportEvidenceUrl(report.id, index);
    if (result.ok) window.open(result.data.url, "_blank", "noopener,noreferrer");
    else setError(true);
  };
  if (report.evidence.images === 0 && report.evidence.refs.length === 0) return null;
  return (
    <div className="mt-2">
      <div className={styles.thumbs}>
        {Array.from({ length: report.evidence.images }, (_, index) => (
          <button key={index} type="button" className={styles.btn} onClick={() => void open(index)}>
            Xem ảnh {index + 1}
          </button>
        ))}
      </div>
      <EvidenceRefs refs={report.evidence.refs} />
      {error ? <p className={styles.error}>Chưa mở được ảnh.</p> : null}
    </div>
  );
}

function Actions({ user, reload }: { user: UserDetail; reload: () => Promise<void> }) {
  const [reason, setReason] = useState("");
  const [role, setRole] = useState<Role>(user.role);
  const [state, setState] = useState<{ kind: "idle" | "busy" | "done" } | { kind: "error"; message: string }>({ kind: "idle" });
  const ready = reason.trim().length >= 3 && state.kind !== "busy";
  const suspension = user.suspension;

  const run = async (call: () => Promise<{ ok: true } | { ok: false; code?: string }>, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setState({ kind: "busy" });
    const result = await call();
    if (result.ok) {
      setState({ kind: "done" });
      setReason("");
      await reload();
    } else {
      setState({ kind: "error", message: adminError(result.code) });
    }
  };

  return (
    <section className={styles.panel} aria-label="Thao tác">
      <p className={styles.sectionTitle}>Thao tác</p>
      <textarea className={`${styles.field} mt-2`} rows={2} maxLength={1000} placeholder="Lý do (bắt buộc, được ghi vào nhật ký)" value={reason} onChange={(event) => setReason(event.target.value)} aria-label="Lý do" />
      <div className={styles.actions}>
        <select className={`${styles.field} ${styles.fieldNarrow}`} value={role} onChange={(event) => setRole(event.target.value as Role)} aria-label="Vai trò mới">
          {Object.entries(ROLE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <button type="button" className={styles.btn} disabled={!ready || role === user.role} onClick={() => void run(() => changeRole(user.id, { role, reason: reason.trim() }))}>
          Đổi vai trò
        </button>
        {!suspension ? (
          <button type="button" className={`${styles.btn} ${styles.btnDanger}`} disabled={!ready || user.role === "ADMIN"} title={user.role === "ADMIN" ? "Hãy đổi vai trò của quản trị viên trước khi khoá" : undefined} onClick={() => void run(() => suspendUser(user.id, { reason: reason.trim() }), "Khoá tài khoản này? Người dùng sẽ bị đăng xuất khỏi mọi thiết bị.")}>
            Khoá tài khoản
          </button>
        ) : (
          <>
            <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} disabled={!ready} onClick={() => void run(() => unsuspendUser(user.id, { reason: reason.trim() }))}>
              {suspension.banned ? "Gỡ khoá vĩnh viễn" : "Mở khoá"}
            </button>
            {!suspension.banned ? (
              <>
                <button type="button" className={styles.btn} disabled={state.kind === "busy" || suspension.contactedAt !== null} onClick={() => void run(() => markContacted(user.id, { note: reason.trim() || undefined }))}>
                  Đã liên hệ qua email
                </button>
                <button type="button" className={`${styles.btn} ${styles.btnDanger}`} disabled={!ready} onClick={() => void run(() => banUser(user.id, { reason: reason.trim() }), "Khoá VĨNH VIỄN tài khoản này? Chỉ quản trị viên mới gỡ được.")}>
                  Khoá vĩnh viễn
                </button>
              </>
            ) : null}
          </>
        )}
      </div>
      {state.kind === "error" ? <p className={styles.error}>{state.message}</p> : null}
      {state.kind === "done" ? <p className={styles.ok}>Đã cập nhật.</p> : null}
    </section>
  );
}
