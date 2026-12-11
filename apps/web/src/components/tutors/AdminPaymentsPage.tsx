"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ProductShell } from "../layout/ProductShell";
import { useAccount } from "../auth/AccountProvider";
import { formatVnd, markManualRefundDone, paymentsOverview, resolveUnappliedPayment, UNAPPLIED_LABELS, type PaymentsOverview } from "../../lib/api/tutorsClient";
import styles from "./Tutors.module.css";

const ACCOUNT_LABELS = { LEARNER: "Học viên đã trả", PLATFORM: "Phí nền tảng", TUTOR: "Phần của tutor" } as const;
const ORDER_LABELS: Record<string, string> = { PENDING: "Chờ thanh toán", PAID: "Đã thanh toán", REFUNDED: "Đã hoàn tiền", EXPIRED: "Hết hạn", CANCELLED: "Đã huỷ" };

const isManualDue = (order: PaymentsOverview["orders"][number]) => Boolean(order.manualRefundDueAt && !order.manualRefundDoneAt);

/** PAY-01 — /admin/payments: money by account from the ledger (real and test apart) and the latest orders. */
export function AdminPaymentsPage() {
  const { state: account } = useAccount();
  const isAdmin = account.status === "signed-in" && account.account.role === "ADMIN";
  const [data, setData] = useState<PaymentsOverview | null>(null);
  const [failed, setFailed] = useState(false);
  const [refundError, setRefundError] = useState(false);
  const [onlyManual, setOnlyManual] = useState(false);

  const resolveItem = async (eventId: string) => {
    if (!window.confirm("Bạn đã hoàn tiền hoặc xử lý khoản này chưa?")) return;
    const result = await resolveUnappliedPayment(eventId);
    setRefundError(!result.ok);
    if (!result.ok) return;
    const refreshed = await paymentsOverview();
    if (refreshed.ok) setData(refreshed.data);
  };

  // The admin has sent a refund back by hand (payOS has no refund API).
  const refundDone = async (orderId: string) => {
    if (!window.confirm("Bạn đã chuyển khoản hoàn tiền cho học viên chưa?")) return;
    const result = await markManualRefundDone(orderId);
    setRefundError(!result.ok);
    if (!result.ok) return;
    const refreshed = await paymentsOverview();
    if (refreshed.ok) setData(refreshed.data);
  };

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    void paymentsOverview().then((result) => {
      if (cancelled) return;
      if (result.ok) setData(result.data);
      else setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  const total = (accountName: "LEARNER" | "PLATFORM" | "TUTOR", testMode: boolean) => data?.totals.find((row) => row.account === accountName && row.testMode === testMode)?.amountVnd ?? 0;

  return (
    <ProductShell>
      <div className={styles.page}>
        <div className={styles.container}>
          <p className={styles.sectionLabel}>Quản trị</p>
          <h1 className={styles.name} style={{ fontSize: "2rem" }}>
            Thanh toán & hoa hồng
          </h1>
          {isAdmin ? (
            <Link href="/admin/disputes" className={`${styles.secondary} mt-3`}>
              🛟 Báo cáo sự cố buổi học
            </Link>
          ) : null}
          {account.status === "loading" ? null : !isAdmin ? <p className={`${styles.error} mt-6`}>Trang này dành cho quản trị viên.</p> : null}
          {failed ? <p className={`${styles.error} mt-6`}>Chưa tải được dữ liệu.</p> : null}
          {data ? (
            <>
              {[false, true].map((testMode) => (
                <div key={String(testMode)}>
                  <h2 className={`${styles.sectionLabel} mt-6`}>{testMode ? "🧪 Thử nghiệm (không phải tiền thật)" : "Tiền thật"}</h2>
                  <div className={styles.money}>
                    {(Object.keys(ACCOUNT_LABELS) as (keyof typeof ACCOUNT_LABELS)[]).map((name) => (
                      <div key={name} className={styles.moneyCard} style={testMode ? { background: "#fffbeb" } : undefined}>
                        <p className={styles.moneyValue}>{formatVnd(name === "LEARNER" ? Math.abs(total(name, testMode)) : total(name, testMode))}</p>
                        <p className={styles.hint}>{ACCOUNT_LABELS[name]}</p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
              {data.unapplied && data.unapplied.length > 0 ? (
                <section className={styles.profileBody} style={{ overflowX: "auto" }}>
                  <p className={styles.sectionLabel}>Tiền đã chuyển đến nhưng chưa áp dụng được</p>
                  {refundError ? <p className={styles.error}>Chưa ghi nhận được. Hãy thử lại.</p> : null}
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Thời gian</th>
                        <th>Số tiền</th>
                        <th>Lý do</th>
                        <th>Nội dung chuyển khoản</th>
                        <th>Mã giao dịch</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {data.unapplied.map((item) => (
                        <tr key={item.id}>
                          <td>{new Date(item.receivedAt).toLocaleString("vi-VN")}</td>
                          <td>{item.amountVnd === null ? "—" : formatVnd(item.amountVnd)}</td>
                          <td>{UNAPPLIED_LABELS[item.reason] ?? item.reason}</td>
                          <td>{item.memo ?? "—"}</td>
                          <td>
                            {item.provider} · {item.transactionId}
                          </td>
                          <td>
                            {item.resolvedAt ? (
                              <small>Đã xử lý</small>
                            ) : (
                              <button type="button" className={styles.secondary} onClick={() => void resolveItem(item.id)}>
                                Đã hoàn tiền / Đã xử lý
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              ) : null}
              <section className={styles.profileBody} style={{ overflowX: "auto" }}>
                <p className={styles.sectionLabel}>Đơn gần đây</p>
                <div className={styles.hint} style={{ background: "#fffbeb", border: "1px solid #fde68a", borderRadius: 8, padding: "0.5rem 0.75rem", margin: "0.5rem 0" }}>
                  payOS không hoàn tiền tự động. Chuyển khoản hoàn lại cho học viên (tra tài khoản người trả trong giao dịch payOS theo mã giao dịch), rồi bấm Đã hoàn tiền.
                </div>
                <div className={styles.chips}>
                  <button type="button" className={styles.chip} aria-pressed={!onlyManual} onClick={() => setOnlyManual(false)}>
                    Tất cả
                  </button>
                  <button type="button" className={styles.chip} aria-pressed={onlyManual} onClick={() => setOnlyManual(true)}>
                    Cần hoàn tiền thủ công ({data.orders.filter(isManualDue).length})
                  </button>
                </div>
                {refundError ? <p className={styles.error}>Chưa ghi nhận được. Hãy thử lại.</p> : null}
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Thời gian</th>
                      <th>Trạng thái</th>
                      <th>Cổng · Mã giao dịch</th>
                      <th>Học viên</th>
                      <th>Tutor</th>
                      <th>Số tiền</th>
                      <th>Phí ({"%"})</th>
                      <th>Tutor nhận</th>
                      <th>Buổi học</th>
                    </tr>
                  </thead>
                  <tbody>
                    {onlyManual && !data.orders.some(isManualDue) ? (
                      <tr>
                        <td colSpan={9}>Không có đơn nào cần hoàn tiền thủ công.</td>
                      </tr>
                    ) : null}
                    {data.orders.filter((order) => !onlyManual || isManualDue(order)).map((order) => (
                      <tr key={order.id}>
                        <td>{new Date(order.createdAt).toLocaleString("vi-VN")}</td>
                        <td>
                          {ORDER_LABELS[order.status] ?? order.status}
                          {order.testMode ? " 🧪" : ""}
                          {order.manualRefundDueAt && !order.manualRefundDoneAt ? (
                            <>
                              <br />
                              <strong style={{ color: "#9f1239" }}>Cần hoàn tiền thủ công</strong>{" "}
                              <button type="button" className={styles.secondary} onClick={() => void refundDone(order.id)}>
                                Đã hoàn tiền
                              </button>
                            </>
                          ) : null}
                          {order.refundPendingAt ? (
                            <>
                              <br />
                              <strong style={{ color: "#9f1239" }}>Đang chờ hoàn tiền (hệ thống sẽ thử lại)</strong>
                            </>
                          ) : null}
                          {order.manualRefundDoneAt ? (
                            <>
                              <br />
                              <small>Đã hoàn tiền thủ công</small>
                            </>
                          ) : null}
                        </td>
                        <td>
                          {order.provider}
                          {order.transactionId ? ` · ${order.transactionId}` : ""}
                        </td>
                        <td>
                          {order.learner ? (
                            <>
                              {order.learner.displayName ?? "—"}
                              <br />
                              <small>{order.learner.email}</small>
                            </>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td>{order.product === "PREMIUM" ? "Premium 30 ngày" : (order.booking?.tutor.displayName ?? "—")}</td>
                        <td>{formatVnd(order.amountVnd)}</td>
                        <td>
                          {formatVnd(order.commissionVnd)} ({order.commissionBps / 100}%)
                        </td>
                        <td>{formatVnd(order.tutorEarningVnd)}</td>
                        <td>{order.booking ? new Date(order.booking.startsAt).toLocaleString("vi-VN") : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            </>
          ) : null}
        </div>
      </div>
    </ProductShell>
  );
}
