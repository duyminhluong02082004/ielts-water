"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { ProductShell } from "../layout/ProductShell";
import { completeTestPayment, formatVnd } from "../../lib/api/tutorsClient";
import styles from "./Tutors.module.css";

/**
 * PAY-01 — /payments/test: the development stand-in for a payment gateway.
 * It moves no money and says so; its answer reaches the API as a signed
 * webhook through the same path a real gateway uses, and the API refuses it
 * unless the server runs the development provider (never in production).
 */
export function PaymentTestPage() {
  const router = useRouter();
  const params = useSearchParams();
  const reference = params.get("ref") ?? "";
  const amount = Number(params.get("amount") ?? 0);
  const [state, setState] = useState<{ kind: "idle" | "sending" } | { kind: "error"; message: string }>({ kind: "idle" });

  const finish = async (outcome: "PAID" | "FAILED") => {
    setState({ kind: "sending" });
    const result = await completeTestPayment(reference, outcome);
    if (result.ok) router.push("/bookings");
    else setState({ kind: "error", message: result.code === "NOT_TEST_MODE" ? "Máy chủ này không dùng cổng thanh toán mô phỏng." : result.message ?? "Chưa hoàn tất được." });
  };

  return (
    <ProductShell>
      <div className={styles.page}>
        <div className={`${styles.container} ${styles.narrow}`}>
          <div className={styles.testBanner}>
            <strong>🧪 CỔNG THANH TOÁN MÔ PHỎNG — KHÔNG CÓ TIỀN THẬT</strong>
            <p className="mt-2">
              Đây là công cụ thay cho cổng thanh toán trong môi trường phát triển. Không trừ tiền, không lưu thẻ hay tài khoản ngân hàng. Mọi đơn từ đây được đánh dấu là <em>thử nghiệm</em> và tách riêng khỏi doanh thu thật.
            </p>
            {amount > 0 ? (
              <p className="mt-3" style={{ fontSize: "1.6rem", fontWeight: 900 }}>
                {formatVnd(amount)}
              </p>
            ) : null}
            <p className="mt-1" style={{ fontSize: "0.8rem" }}>
              Mã giao dịch: <code>{reference || "—"}</code>
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button type="button" className={styles.primary} disabled={!reference || state.kind === "sending"} onClick={() => finish("PAID")}>
                Mô phỏng: thanh toán thành công
              </button>
              <button type="button" className={styles.secondary} disabled={!reference || state.kind === "sending"} onClick={() => finish("FAILED")}>
                Mô phỏng: thanh toán thất bại
              </button>
            </div>
            {state.kind === "error" ? <p className={`${styles.error} mt-4`}>{state.message}</p> : null}
          </div>
          <Link href="/bookings" className={`${styles.back} mt-4 inline-block`}>
            ← Buổi học của tôi
          </Link>
        </div>
      </div>
    </ProductShell>
  );
}
