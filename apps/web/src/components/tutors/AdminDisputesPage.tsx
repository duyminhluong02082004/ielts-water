"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ProductShell } from "../layout/ProductShell";
import { useAccount } from "../auth/AccountProvider";
import { DISPUTE_REASON_LABELS, DISPUTE_STATUS_LABELS, disputeQueue, formatVnd, lessonTime, resolveDispute, type DisputeInfo, type DisputeItem } from "../../lib/api/tutorsClient";
import { TutorAvatar } from "./TutorParts";
import styles from "./Tutors.module.css";

const TABS: DisputeInfo["status"][] = ["OPEN", "REFUNDED", "REJECTED"];

/**
 * PAY-02 — /admin/disputes: lessons a learner reported. While a report is
 * open the tutor's payment is held; the decision (refund or not) needs a
 * reason, goes to both sides and is audited by the server.
 */
export function AdminDisputesPage() {
  const { state: account } = useAccount();
  const isAdmin = account.status === "signed-in" && account.account.role === "ADMIN";
  const [status, setStatus] = useState<DisputeInfo["status"]>("OPEN");
  const [items, setItems] = useState<DisputeItem[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async (next: DisputeInfo["status"]) => {
    const result = await disputeQueue(next);
    if (result.ok) setItems(result.data);
    else setFailed(true);
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    void disputeQueue(status).then((result) => {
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
          <Link href="/admin/payments" className={styles.back}>
            ← Thanh toán & hoa hồng
          </Link>
          <h1 className={styles.name} style={{ fontSize: "2rem", marginTop: "0.5rem" }}>
            Báo cáo sự cố buổi học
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
                    {DISPUTE_STATUS_LABELS[value]}
                  </button>
                ))}
              </div>
              {failed ? <p className={`${styles.error} mt-4`}>Chưa tải được danh sách.</p> : null}
              {items && items.length === 0 ? <p className={`${styles.hint} mt-6`}>Không có báo cáo nào ở trạng thái này.</p> : null}
              <div className="mt-4 flex flex-col gap-4">{items?.map((item) => <DisputeCard key={item.id} item={item} onDone={() => load(status)} />)}</div>
            </>
          )}
        </div>
      </div>
    </ProductShell>
  );
}

function DisputeCard({ item, onDone }: { item: DisputeItem; onDone: () => void }) {
  const [note, setNote] = useState("");
  const [state, setState] = useState<{ kind: "idle" | "sending" } | { kind: "error"; message: string }>({ kind: "idle" });

  const decide = async (decision: "REFUND" | "REJECT") => {
    setState({ kind: "sending" });
    const result = await resolveDispute(item.id, decision, note.trim());
    if (result.ok) onDone();
    else setState({ kind: "error", message: result.code === "NOT_REFUNDABLE" ? "Khoản thanh toán không còn hoàn được." : result.message ?? "Chưa thực hiện được." });
  };

  return (
    <article className={`${styles.card} ${styles.review}`}>
      <div className={styles.bookHead}>
        <span className={`${styles.badge} ${styles.badgeDispute}`}>🛟 {DISPUTE_REASON_LABELS[item.reason]}</span>
        <span className={styles.hint}>Báo cáo lúc {new Date(item.createdAt).toLocaleString("vi-VN")}</span>
      </div>
      <p className={styles.lessonWhen}>Buổi học {lessonTime(item.booking.startsAt)}</p>
      {item.details ? <p className={styles.bio} style={{ marginTop: 0 }}>“{item.details}”</p> : null}
      <div className={styles.facts} style={{ marginTop: 0 }}>
        <div className={styles.fact}>
          <div className={styles.who}>
            <TutorAvatar person={item.learner} />
            <div style={{ minWidth: 0 }}>
              <p className={styles.factLabel}>Học viên</p>
              <p className={styles.name} style={{ fontSize: "0.95rem" }}>
                {item.learner.displayName}
              </p>
              <p className={styles.hint}>{item.learner.email}</p>
            </div>
          </div>
        </div>
        <div className={styles.fact}>
          <div className={styles.who}>
            <TutorAvatar person={item.tutor} />
            <div style={{ minWidth: 0 }}>
              <p className={styles.factLabel}>Tutor</p>
              <p className={styles.name} style={{ fontSize: "0.95rem" }}>
                {item.tutor.displayName}
              </p>
              <p className={styles.hint}>{item.tutor.email}</p>
            </div>
          </div>
        </div>
      </div>
      {item.booking.order ? (
        <p className={styles.hint}>
          Học viên đã trả {formatVnd(item.booking.order.amountVnd)} · tutor nhận {formatVnd(item.booking.order.tutorEarningVnd)}{" "}
          {item.status === "OPEN" ? "(đang giữ)" : item.status === "REFUNDED" ? "(đã hoàn lại cho học viên)" : "(đã chuyển cho tutor)"}
          {item.booking.order.testMode ? " · 🧪 thử nghiệm" : ""}
        </p>
      ) : null}
      {item.booking.note ? <p className={styles.hint}>Ghi chú khi đặt: “{item.booking.note}”</p> : null}
      {item.status === "OPEN" ? (
        <>
          <p className={styles.hint}>Gợi ý: liên hệ cả hai bên qua email trước khi quyết định.</p>
          <textarea className={styles.textarea} style={{ minHeight: "4.5rem" }} placeholder="Kết luận gửi cho cả học viên và tutor (bắt buộc)" value={note} onChange={(event) => setNote(event.target.value)} aria-label="Kết luận" />
          {state.kind === "error" ? <p className={styles.error}>{state.message}</p> : null}
          <div className={styles.reviewActions}>
            <button type="button" className={styles.primary} disabled={note.trim().length < 3 || state.kind === "sending"} onClick={() => decide("REFUND")}>
              Hoàn tiền cho học viên
            </button>
            <button type="button" className={styles.secondary} disabled={note.trim().length < 3 || state.kind === "sending"} onClick={() => decide("REJECT")}>
              Không hoàn tiền
            </button>
          </div>
        </>
      ) : (
        <p className={styles.notice}>
          {DISPUTE_STATUS_LABELS[item.status]}
          {item.resolution ? ` — “${item.resolution}”` : ""}
        </p>
      )}
    </article>
  );
}
