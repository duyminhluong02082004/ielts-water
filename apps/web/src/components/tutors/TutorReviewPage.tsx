"use client";

import { useCallback, useEffect, useState } from "react";
import { ProductShell } from "../layout/ProductShell";
import { useAccount } from "../auth/AccountProvider";
import {
  DOCUMENT_LABELS,
  formatVnd,
  openReviewDocument,
  reviewQueue,
  reviewTutor,
  SKILL_LABELS,
  STATUS_LABELS,
  type QueueItem,
  type ReviewDecision,
  type TutorStatus,
} from "../../lib/api/tutorsClient";
import { TutorAvatar, TutorBadges } from "./TutorParts";
import styles from "./Tutors.module.css";

const TABS: TutorStatus[] = ["SUBMITTED", "APPROVED", "CHANGES_REQUESTED", "REJECTED", "SUSPENDED"];

const ACTIONS: Record<TutorStatus, { decision: ReviewDecision; label: string; primary?: boolean; danger?: boolean }[]> = {
  SUBMITTED: [
    { decision: "APPROVE", label: "Duyệt", primary: true },
    { decision: "REQUEST_CHANGES", label: "Yêu cầu bổ sung" },
    { decision: "REJECT", label: "Từ chối", danger: true },
  ],
  APPROVED: [{ decision: "SUSPEND", label: "Tạm ẩn", danger: true }],
  SUSPENDED: [{ decision: "REINSTATE", label: "Hiển thị lại", primary: true }],
  CHANGES_REQUESTED: [],
  REJECTED: [],
  DRAFT: [],
};

/**
 * TUT-01 — /admin/tutors: the review queue. Every decision needs a note
 * (the applicant reads it) and is audited by the server; every opened
 * certificate is audited too. The API refuses anyone who is not an admin.
 */
export function TutorReviewPage() {
  const { state: account } = useAccount();
  const isAdmin = account.status === "signed-in" && account.account.role === "ADMIN";
  const [status, setStatus] = useState<TutorStatus>("SUBMITTED");
  const [items, setItems] = useState<QueueItem[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async (next: TutorStatus) => {
    const result = await reviewQueue(next);
    if (result.ok) {
      setItems(result.data);
      setFailed(false);
    } else setFailed(true);
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    void reviewQueue(status).then((result) => {
      if (cancelled) return;
      if (result.ok) setItems(result.data);
      else setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, [isAdmin, status]);

  return (
    <ProductShell>
      <div className={styles.page}>
        <div className={`${styles.container} ${styles.narrow}`}>
          <p className={styles.sectionLabel}>Quản trị</p>
          <h1 className={styles.name} style={{ fontSize: "2rem" }}>
            Duyệt hồ sơ tutor
          </h1>
          {account.status === "loading" ? null : !isAdmin ? (
            <p className={`${styles.error} mt-6`}>Trang này dành cho quản trị viên.</p>
          ) : (
            <>
              <div className={styles.tabs} role="group" aria-label="Trạng thái">
                {TABS.map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={styles.chip}
                    aria-pressed={status === value}
                    onClick={() => {
                      setItems(null);
                      setStatus(value);
                    }}
                  >
                    {STATUS_LABELS[value]}
                  </button>
                ))}
              </div>
              {failed ? <p className={`${styles.error} mt-4`}>Chưa tải được hàng chờ.</p> : null}
              {items === null && !failed ? <p className={`${styles.hint} mt-4`}>Đang tải…</p> : null}
              {items && items.length === 0 ? <p className={`${styles.hint} mt-6`}>Không có hồ sơ nào ở trạng thái này.</p> : null}
              <div className="mt-4 flex flex-col gap-4">{items?.map((item) => <ReviewCard key={item.id} item={item} onDone={() => load(status)} />)}</div>
            </>
          )}
        </div>
      </div>
    </ProductShell>
  );
}

function ReviewCard({ item, onDone }: { item: QueueItem; onDone: () => void }) {
  const [note, setNote] = useState("");
  const [photoOk, setPhotoOk] = useState(false);
  const [resultOk, setResultOk] = useState(false);
  const [interviewOk, setInterviewOk] = useState(false);
  const [state, setState] = useState<{ kind: "idle" | "sending" } | { kind: "error"; message: string }>({ kind: "idle" });

  const decide = async (decision: ReviewDecision) => {
    setState({ kind: "sending" });
    const result = await reviewTutor(item.id, decision, note.trim(), decision === "APPROVE" ? { photoClearFace: true, ieltsResultMatches: true, videoInterviewed: true } : undefined);
    if (result.ok) onDone();
    else
      setState({
        kind: "error",
        message: result.code === "IDENTITY_NOT_VERIFIED" ? "Danh tính chưa được xác minh." : result.code === "NO_PHOTO" ? "Người nộp chưa có ảnh đại diện." : (result.message ?? "Chưa thực hiện được."),
      });
  };

  const open = async (id: string) => {
    const result = await openReviewDocument(id);
    if (result.ok) window.open(result.data.url, "_blank", "noopener");
  };

  const actions = ACTIONS[item.status];
  return (
    <article className={`${styles.card} ${styles.review}`}>
      <div className={styles.who}>
        <TutorAvatar person={item.tutor} large />
        <div style={{ minWidth: 0 }}>
          <p className={styles.name}>{item.tutor.displayName}</p>
          <p className={styles.hint}>
            {item.email} · gửi {item.submittedAt ? new Date(item.submittedAt).toLocaleString("vi-VN") : "—"}
          </p>
        </div>
      </div>
      <p className={styles.headline}>
        <strong>{item.headline}</strong>
      </p>
      <TutorBadges tutor={item} approved={item.status === "APPROVED"} />
      <p className={styles.bio} style={{ marginTop: 0 }}>
        {item.bio}
      </p>
      <p className={styles.hint}>
        {item.teachingYears} năm · {item.specialties.map((skill) => SKILL_LABELS[skill]).join(", ")} · {item.languages.join(", ")}
        {item.hourlyRateVnd ? ` · ${formatVnd(item.hourlyRateVnd)}/giờ` : ""}
      </p>
      <p className={styles.hint}>
        eKYC: {item.identityVerified ? "đã xác minh" : "chưa xác minh"} qua <code>{item.identityProvider ?? "—"}</code>
        {item.identityTestData ? " — 🧪 dữ liệu thử nghiệm" : ""}
      </p>
      <div className={styles.documents}>
        {item.documents.map((document) => (
          <div key={document.id} className={styles.document}>
            <span className={styles.documentName}>
              📄 {DOCUMENT_LABELS[document.kind]} · {document.fileName}
            </span>
            <button type="button" className={styles.secondary} onClick={() => open(document.id)}>
              Mở (ghi nhật ký)
            </button>
          </div>
        ))}
      </div>
      {item.reviewNote ? <p className={styles.hint}>Lần duyệt trước: “{item.reviewNote}”</p> : null}
      {actions.length ? (
        <>
          {actions.some((action) => action.decision === "APPROVE") ? (
            <fieldset className={styles.checklist}>
              <legend className={styles.label}>Trước khi duyệt, xác nhận bạn đã kiểm tra:</legend>
              <label>
                <input type="checkbox" checked={photoOk} onChange={(event) => setPhotoOk(event.target.checked)} /> Ảnh đại diện thấy rõ khuôn mặt người nộp (nhìn thẳng, không che mặt)
              </label>
              <label>
                <input type="checkbox" checked={resultOk} onChange={(event) => setResultOk(event.target.checked)} /> Kết quả IELTS đã mở và khớp band khai báo ({item.ieltsOverall?.toFixed(1) ?? "—"})
              </label>
              <label>
                <input type="checkbox" checked={interviewOk} onChange={(event) => setInterviewOk(event.target.checked)} /> Đã phỏng vấn video: khuôn mặt khớp ảnh đại diện, đã nghe thử dạy (email người nộp: {item.email})
              </label>
            </fieldset>
          ) : null}
          <textarea className={styles.textarea} style={{ minHeight: "4.5rem" }} placeholder="Lời nhắn cho người nộp (bắt buộc)" value={note} onChange={(event) => setNote(event.target.value)} aria-label="Lời nhắn" />
          {state.kind === "error" ? <p className={styles.error}>{state.message}</p> : null}
          <div className={styles.reviewActions}>
            {actions.map((action) => (
              <button
                key={action.decision}
                type="button"
                className={action.primary ? styles.primary : `${styles.secondary} ${action.danger ? styles.danger : ""}`}
                disabled={note.trim().length < 3 || state.kind === "sending" || (action.decision === "APPROVE" && !(photoOk && resultOk && interviewOk && item.tutor.avatarUrl))}
                onClick={() => decide(action.decision)}
              >
                {action.label}
              </button>
            ))}
          </div>
        </>
      ) : null}
    </article>
  );
}
