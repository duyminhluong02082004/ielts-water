"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { confirmEmailVerification } from "../../lib/api/authClient";
import { useAccount } from "./AccountProvider";

type Status = "confirming" | "confirmed" | "invalid" | "missing" | "network";

/**
 * ACC-04 — confirm a verification link. Auto-confirms on load rather than
 * asking for a click: the token in the URL is the whole action, and a
 * confirm button here would just be an extra step between the learner and
 * the thing the email already told them to do.
 */
export function VerifyEmailPage() {
  const token = useSearchParams().get("token");
  const { refresh } = useAccount();
  const [status, setStatus] = useState<Status>(token ? "confirming" : "missing");
  const confirmedRef = useRef(false);

  useEffect(() => {
    if (!token || confirmedRef.current) return;
    confirmedRef.current = true;

    confirmEmailVerification(token).then(async (result) => {
      if (!result.ok) {
        setStatus(result.failure.kind === "network" ? "network" : "invalid");
        return;
      }
      // The header and account page read `emailVerified` from this state —
      // re-read it so a learner who confirms while still signed in sees it
      // flip without a manual reload.
      await refresh();
      setStatus("confirmed");
    });
  }, [token, refresh]);

  return (
    <main className="mx-auto w-full max-w-md px-4 py-12">
      <h1 className="text-2xl font-bold text-slate-900">Xác thực email</h1>

      {status === "confirming" ? (
        <p className="mt-4 text-sm text-slate-600">Đang xác thực…</p>
      ) : null}

      {status === "confirmed" ? (
        <p role="status" className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm leading-relaxed text-emerald-800">
          Email của bạn đã được xác thực.
        </p>
      ) : null}

      {status === "invalid" || status === "missing" ? (
        <div className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm leading-relaxed text-rose-800">
          <p>
            {status === "missing"
              ? "Liên kết này thiếu thông tin cần thiết."
              : "Liên kết này không còn hiệu lực — có thể đã hết hạn hoặc đã được dùng."}
          </p>
          <p className="mt-2 text-xs text-rose-700">
            Nếu bạn đã đăng nhập, vào trang{" "}
            <Link href="/account" className="font-medium hover:underline">
              Tài khoản
            </Link>{" "}
            để gửi lại email xác thực.
          </p>
        </div>
      ) : null}

      {status === "network" ? (
        <p role="alert" className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm leading-relaxed text-rose-800">
          Không kết nối được tới máy chủ. Kiểm tra mạng rồi thử lại nhé.
        </p>
      ) : null}

      <Link href="/" className="mt-6 inline-block text-sm text-cyan-700 hover:underline">
        Về trang chủ
      </Link>
    </main>
  );
}
