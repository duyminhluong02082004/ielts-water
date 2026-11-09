"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ProductShell } from "../layout/ProductShell";
import { useAccount } from "../auth/AccountProvider";
import { formatVnd, paymentsOverview, type PaymentsOverview } from "../../lib/api/tutorsClient";
import styles from "./Tutors.module.css";

const ACCOUNT_LABELS = { LEARNER: "Học viên đã trả", PLATFORM: "Phí nền tảng", TUTOR: "Phần của tutor" } as const;
const ORDER_LABELS: Record<string, string> = { PENDING: "Chờ thanh toán", PAID: "Đã thanh toán", REFUNDED: "Đã hoàn tiền", EXPIRED: "Hết hạn", CANCELLED: "Đã huỷ" };

/** PAY-01 — /admin/payments: money by account from the ledger (real and test apart) and the latest orders. */
export function AdminPaymentsPage() {
  const { state: account } = useAccount();
  const isAdmin = account.status === "signed-in" && account.account.role === "ADMIN";
  const [data, setData] = useState<PaymentsOverview | null>(null);
  const [failed, setFailed] = useState(false);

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
              <section className={styles.profileBody} style={{ overflowX: "auto" }}>
                <p className={styles.sectionLabel}>Đơn gần đây</p>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Thời gian</th>
                      <th>Trạng thái</th>
                      <th>Số tiền</th>
                      <th>Phí ({"%"})</th>
                      <th>Tutor nhận</th>
                      <th>Buổi học</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.orders.map((order) => (
                      <tr key={order.id}>
                        <td>{new Date(order.createdAt).toLocaleString("vi-VN")}</td>
                        <td>
                          {ORDER_LABELS[order.status] ?? order.status}
                          {order.testMode ? " 🧪" : ""}
                        </td>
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
