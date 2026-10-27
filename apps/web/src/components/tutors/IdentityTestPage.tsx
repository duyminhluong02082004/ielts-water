"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { ProductShell } from "../layout/ProductShell";
import { completeTestIdentity } from "../../lib/api/tutorsClient";
import styles from "./Tutors.module.css";

/**
 * TUT-01 — /tutors/apply/identity-test: the development stand-in for an eKYC
 * provider's page. It says, as loudly as it can, that it verifies nothing;
 * the API refuses it unless the server runs the development provider, which
 * cannot start in production.
 */
export function IdentityTestPage() {
  const router = useRouter();
  const reference = useSearchParams().get("ref") ?? "";
  const [state, setState] = useState<{ kind: "idle" | "sending" } | { kind: "error"; message: string }>({ kind: "idle" });

  const finish = async (outcome: "VERIFIED" | "FAILED") => {
    setState({ kind: "sending" });
    const result = await completeTestIdentity(reference, outcome);
    if (result.ok) router.push("/tutors/apply");
    else setState({ kind: "error", message: result.code === "NOT_TEST_MODE" ? "Máy chủ này không dùng công cụ mô phỏng." : result.message ?? "Chưa hoàn tất được." });
  };

  return (
    <ProductShell>
      <div className={styles.page}>
        <div className={`${styles.container} ${styles.narrow}`}>
          <div className={styles.testBanner}>
            <strong>🧪 MÔ PHỎNG — KHÔNG PHẢI XÁC MINH THẬT</strong>
            <p className="mt-2">
              Đây là công cụ thay thế nhà cung cấp eKYC trong môi trường phát triển. Không chụp ảnh, không đọc CCCD, không kiểm tra gì cả. Mọi kết quả từ đây đều được đánh dấu là <em>dữ liệu thử nghiệm</em> và hiển thị như vậy cho học viên.
            </p>
            <p className="mt-2" style={{ fontSize: "0.8rem" }}>
              Mã phiên: <code>{reference || "—"}</code>
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button type="button" className={styles.primary} disabled={!reference || state.kind === "sending"} onClick={() => finish("VERIFIED")}>
                Mô phỏng: xác minh thành công
              </button>
              <button type="button" className={styles.secondary} disabled={!reference || state.kind === "sending"} onClick={() => finish("FAILED")}>
                Mô phỏng: xác minh thất bại
              </button>
            </div>
            {state.kind === "error" ? <p className={`${styles.error} mt-4`}>{state.message}</p> : null}
          </div>
          <Link href="/tutors/apply" className={`${styles.back} mt-4 inline-block`}>
            ← Quay lại hồ sơ
          </Link>
        </div>
      </div>
    </ProductShell>
  );
}
