"use client";

import { useCallback, useEffect, useState } from "react";
import {
  bulkSetContentStatus,
  listContent,
  setContentStatus,
  type ContentItem,
  type ContentList,
  type ContentStatus,
  type ContentTargetStatus,
  type Skill,
} from "../../lib/api/adminClient";
import { SKILL_LABELS, adminError, formatDate } from "./adminLabels";
import { contentDetail } from "./contentLabels";
import { contentPreviewHref } from "./contentPreview";
import styles from "./Admin.module.css";
import local from "./AdminContent.module.css";

type State = { kind: "loading" } | { kind: "error" } | { kind: "ready"; data: ContentList };

const SKILLS: Skill[] = ["READING", "LISTENING", "WRITING", "SPEAKING"];

const STATUS_LABELS: Record<ContentStatus, string> = { PUBLISHED: "Đang hiển thị", DRAFT: "Bản nháp", HIDDEN: "Đã ẩn", ARCHIVED: "Lưu trữ" };
const ACTION_LABELS: Record<ContentTargetStatus, string> = { PUBLISHED: "Hiển thị", HIDDEN: "Ẩn", ARCHIVED: "Lưu trữ" };
const TYPE_OPTIONS: Partial<Record<Skill, { value: string; label: string }[]>> = {
  WRITING: [
    { value: "task1", label: "Task 1" },
    { value: "task2", label: "Task 2" },
  ],
  SPEAKING: [
    { value: "part1", label: "Part 1" },
    { value: "part2", label: "Part 2" },
    { value: "part3", label: "Part 3" },
    { value: "mock", label: "Thi thử" },
  ],
};

function badgeClass(status: ContentStatus): string {
  if (status === "PUBLISHED") return `${styles.badge} ${styles.badgeOk}`;
  if (status === "HIDDEN") return `${styles.badge} ${styles.badgeBad}`;
  return `${styles.badge} ${styles.badgeWarn}`;
}

/** What the dialog is about to do. */
type Pending = { status: ContentTargetStatus; items: ContentItem[] };

/** ADM-02 — /admin/content: what learners can see, per skill, and the switch to change it. */
export function AdminContentPage() {
  const [skill, setSkill] = useState<Skill>("READING");
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [type, setType] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [state, setState] = useState<State>({ kind: "loading" });
  const [pending, setPending] = useState<Pending | null>(null);
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [reloads, setReloads] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setQ(text.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [text]);

  useEffect(() => {
    let cancelled = false;
    void listContent({ skill, q: q || undefined, status: status || undefined, type: type || undefined, page }).then((result) => {
      if (cancelled) return;
      if (result.ok) {
        // After a change (or a narrower filter) the current page may no longer exist: step back to the last one.
        const lastPage = Math.max(1, Math.ceil(result.data.total / result.data.pageSize));
        if (page > lastPage) {
          setPage(lastPage);
          return;
        }
        setState({ kind: "ready", data: result.data });
      } else {
        setState({ kind: "error" });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [skill, q, status, type, page, reloads]);

  const reload = useCallback(() => setReloads((count) => count + 1), []);

  const resetView = (next: Skill) => {
    setSkill(next);
    setStatus("");
    setType("");
    setPage(1);
    setSelected(new Set());
    setNotice(null);
    setState({ kind: "loading" });
    // Clicking the tab that is already open changes no filter, so nothing else would reload the list.
    reload();
  };

  const items = state.kind === "ready" ? state.data.items : [];
  const pages = state.kind === "ready" ? Math.max(1, Math.ceil(state.data.total / state.data.pageSize)) : 1;
  const selectedItems = items.filter((item) => selected.has(item.id));
  const allOnPage = items.length > 0 && items.every((item) => selected.has(item.id));
  const canArchive = state.kind === "ready" ? state.data.canArchive : skill === "WRITING" || skill === "SPEAKING";

  const toggle = (id: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const ask = (nextStatus: ContentTargetStatus, targets: ContentItem[]) => {
    if (targets.length === 0) return;
    setNotice(null);
    setPending({ status: nextStatus, items: targets });
  };

  const apply = async (reason: string): Promise<string | null> => {
    if (!pending) return null;
    const trimmed = reason.trim() || undefined;
    if (pending.items.length === 1) {
      const result = await setContentStatus(skill, pending.items[0].id, { status: pending.status, reason: trimmed });
      if (!result.ok) return adminError(result.code);
      setNotice({ tone: "ok", text: result.data.changed ? `Đã chuyển "${result.data.item.title}" sang: ${STATUS_LABELS[result.data.item.status]}.` : `"${result.data.item.title}" đã ở trạng thái này rồi.` });
    } else {
      const result = await bulkSetContentStatus(skill, { ids: pending.items.map((item) => item.id), status: pending.status, reason: trimmed });
      if (!result.ok) return adminError(result.code);
      const { changed, unchanged, failed } = result.data;
      setNotice({ tone: failed > 0 ? "error" : "ok", text: `${ACTION_LABELS[pending.status]}: đã đổi ${changed}, giữ nguyên ${unchanged}${failed > 0 ? `, không đổi được ${failed}` : ""}.` });
    }
    setSelected(new Set());
    setPending(null);
    reload();
    return null;
  };

  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>Nội dung</h1>
      <p className={styles.sub}>Quyết định học viên được thấy bài nào. Bài bị ẩn biến mất khỏi danh sách và không thể bắt đầu làm mới; bài học viên đã làm vẫn xem lại được trong lịch sử của họ.</p>

      <div className={local.tabs} role="tablist" aria-label="Kỹ năng">
        {SKILLS.map((value) => (
          <button key={value} type="button" role="tab" aria-selected={skill === value} className={`${local.tab} ${skill === value ? local.tabActive : ""}`} onClick={() => resetView(value)}>
            {SKILL_LABELS[value]}
          </button>
        ))}
      </div>

      <div className={styles.filters}>
        <input className={`${styles.field} ${styles.fieldNarrow}`} style={{ flex: 1 }} placeholder="Tìm theo tên hoặc mã bài…" value={text} onChange={(event) => setText(event.target.value)} aria-label="Tìm nội dung" />
        <select
          className={`${styles.field} ${styles.fieldNarrow}`}
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
          aria-label="Trạng thái"
        >
          <option value="">Mọi trạng thái</option>
          {(Object.keys(STATUS_LABELS) as ContentStatus[])
            .filter((value) => value !== "ARCHIVED" || canArchive)
            .map((value) => (
              <option key={value} value={value}>
                {STATUS_LABELS[value]}
                {state.kind === "ready" && state.data.statusTotals[value] !== undefined ? ` (${state.data.statusTotals[value]})` : ""}
              </option>
            ))}
        </select>
        {TYPE_OPTIONS[skill] ? (
          <select
            className={`${styles.field} ${styles.fieldNarrow}`}
            value={type}
            onChange={(event) => {
              setType(event.target.value);
              setPage(1);
            }}
            aria-label="Loại bài"
          >
            <option value="">Mọi loại</option>
            {TYPE_OPTIONS[skill]!.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      {notice ? (
        <p className={notice.tone === "ok" ? styles.ok : styles.error} role="status">
          {notice.text}
        </p>
      ) : null}

      {selectedItems.length > 0 ? (
        <div className={local.bulkBar} role="group" aria-label="Thao tác hàng loạt">
          <span>Đã chọn {selectedItems.length} bài</span>
          <button type="button" className={`${styles.btn} ${local.small}`} onClick={() => ask("PUBLISHED", selectedItems)}>
            Hiển thị
          </button>
          <button type="button" className={`${styles.btn} ${local.small}`} onClick={() => ask("HIDDEN", selectedItems)}>
            Ẩn
          </button>
          {canArchive ? (
            <button type="button" className={`${styles.btn} ${local.small}`} onClick={() => ask("ARCHIVED", selectedItems)}>
              Lưu trữ
            </button>
          ) : null}
          <button type="button" className={`${styles.btn} ${local.small}`} onClick={() => setSelected(new Set())}>
            Bỏ chọn
          </button>
        </div>
      ) : null}

      {state.kind === "loading" ? <p className={`${styles.muted} mt-4`}>Đang tải…</p> : null}
      {state.kind === "error" ? <p className={styles.error}>Chưa tải được danh sách nội dung.</p> : null}
      {state.kind === "ready" ? (
        <>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th className={local.checkCell}>
                    <input
                      type="checkbox"
                      aria-label="Chọn tất cả bài trong trang"
                      checked={allOnPage}
                      onChange={() => setSelected(allOnPage ? new Set() : new Set(items.map((item) => item.id)))}
                    />
                  </th>
                  <th>Bài</th>
                  <th>Loại</th>
                  <th>Trạng thái</th>
                  <th>Lượt làm (tất cả / 30 ngày)</th>
                  <th>Cập nhật</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={7} className={styles.muted}>
                      Không có bài nào phù hợp.
                    </td>
                  </tr>
                ) : (
                  items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <input type="checkbox" aria-label={`Chọn ${item.title}`} checked={selected.has(item.id)} onChange={() => toggle(item.id)} />
                      </td>
                      <td className={local.titleCell}>
                        <strong>{item.title}</strong>
                        <div className={styles.muted}>{contentDetail(item)}</div>
                      </td>
                      <td>{item.typeLabel}</td>
                      <td>
                        <span className={badgeClass(item.status)}>{STATUS_LABELS[item.status]}</span>
                      </td>
                      <td className={local.attempts}>
                        {item.attempts.total} / {item.attempts.last30Days}
                        {item.attempts.inProgressLearners > 0 ? <div className={styles.muted}>{item.attempts.inProgressLearners} đang làm dở</div> : null}
                      </td>
                      <td>{formatDate(item.updatedAt)}</td>
                      <td>
                        <div className={local.rowActions}>
                          {item.status !== "PUBLISHED" ? (
                            <button type="button" className={`${styles.btn} ${local.small}`} onClick={() => void publishNow(item)}>
                              Hiển thị
                            </button>
                          ) : null}
                          {item.status === "PUBLISHED" || item.status === "ARCHIVED" ? (
                            <button type="button" className={`${styles.btn} ${local.small}`} onClick={() => ask("HIDDEN", [item])}>
                              Ẩn
                            </button>
                          ) : null}
                          {item.canArchive && item.status !== "ARCHIVED" ? (
                            <button type="button" className={`${styles.btn} ${local.small}`} onClick={() => ask("ARCHIVED", [item])}>
                              Lưu trữ
                            </button>
                          ) : null}
                          <a className={`${styles.btn} ${local.small}`} href={contentPreviewHref(item)} target="_blank" rel="noopener noreferrer">
                            Xem thử
                          </a>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className={styles.pager}>
            <span>
              {state.data.total} bài · trang {state.data.page}/{pages}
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

      {pending ? <ConfirmDialog skill={skill} pending={pending} onCancel={() => setPending(null)} onConfirm={apply} /> : null}
    </div>
  );

  /** Showing content again never harms anyone, so it needs no confirmation. */
  async function publishNow(item: ContentItem) {
    setNotice(null);
    const result = await setContentStatus(skill, item.id, { status: "PUBLISHED" });
    if (!result.ok) setNotice({ tone: "error", text: adminError(result.code) });
    else setNotice({ tone: "ok", text: `Đã hiển thị "${item.title}" cho học viên.` });
    reload();
  }
}

function ConfirmDialog({ skill, pending, onCancel, onConfirm }: { skill: Skill; pending: Pending; onCancel: () => void; onConfirm: (reason: string) => Promise<string | null> }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const learners = pending.items.reduce((sum, item) => sum + item.attempts.inProgressLearners, 0);
  const takesDown = pending.status !== "PUBLISHED";
  const title = pending.items.length === 1 ? `${ACTION_LABELS[pending.status]} "${pending.items[0].title}"?` : `${ACTION_LABELS[pending.status]} ${pending.items.length} bài?`;

  const submit = async () => {
    setBusy(true);
    setError(null);
    const failure = await onConfirm(reason);
    if (failure) {
      setError(failure);
      setBusy(false);
    }
  };

  return (
    <div className={local.backdrop} role="presentation" onClick={busy ? undefined : onCancel}>
      <div className={local.dialog} role="dialog" aria-modal="true" aria-labelledby="content-confirm-title" onClick={(event) => event.stopPropagation()}>
        <h2 id="content-confirm-title" className={local.dialogTitle}>
          {title}
        </h2>
        {takesDown ? (
          <p className={styles.muted} style={{ marginTop: "0.5rem" }}>
            Học viên sẽ không còn thấy {pending.items.length === 1 ? "bài này" : "các bài này"} trong danh sách và không thể bắt đầu làm mới. Bài đã làm vẫn xem lại được trong lịch sử.
          </p>
        ) : (
          <p className={styles.muted} style={{ marginTop: "0.5rem" }}>
            Học viên sẽ thấy lại {pending.items.length === 1 ? "bài này" : "các bài này"} trong danh sách.
          </p>
        )}
        {takesDown ? (
          <p className={styles.muted} style={{ marginTop: "0.5rem" }}>
            {skill === "SPEAKING"
              ? `Speaking ghi âm và lưu lên hệ thống ngay khi học viên làm, nên con số này là đầy đủ: hiện có ${learners} học viên đang làm dở. Học viên chưa nộp vẫn kết thúc được phiên đang làm; không ai bắt đầu được phiên mới.`
              : "Học viên làm bài trên thiết bị của họ (bản nháp chưa đồng bộ) không đếm được; họ vẫn nộp được bài đã bắt đầu trước lúc ẩn trong 24 giờ. Sau đó bài không còn nhận bài nộp mới."}
          </p>
        ) : null}
        {takesDown && learners > 0 ? (
          <div className={local.warning} role="alert">
            <strong>{learners} học viên</strong> đang làm dở {pending.items.length === 1 ? "bài này" : "trong các bài này"} trên hệ thống. Họ vẫn lưu và nộp được bài đang làm, nhưng không bắt đầu được lần mới.
            {pending.items.length > 1 ? (
              <ul className={local.dialogList}>
                {pending.items
                  .filter((item) => item.attempts.inProgressLearners > 0)
                  .map((item) => (
                    <li key={item.id}>
                      {item.title}: {item.attempts.inProgressLearners}
                    </li>
                  ))}
              </ul>
            ) : null}
          </div>
        ) : null}
        <textarea className={`${styles.field} ${local.textarea}`} placeholder="Lý do (không bắt buộc, được ghi vào nhật ký)" value={reason} maxLength={1000} onChange={(event) => setReason(event.target.value)} aria-label="Lý do" />
        {error ? <p className={styles.error}>{error}</p> : null}
        <div className={local.dialogActions}>
          <button type="button" className={styles.btn} disabled={busy} onClick={onCancel}>
            Huỷ
          </button>
          <button type="button" className={`${styles.btn} ${takesDown ? styles.btnDanger : styles.btnPrimary}`} disabled={busy} onClick={() => void submit()}>
            {busy ? "Đang lưu…" : ACTION_LABELS[pending.status]}
          </button>
        </div>
      </div>
    </div>
  );
}
