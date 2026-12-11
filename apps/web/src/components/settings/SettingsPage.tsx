"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { resendEmailVerification, type Account } from "../../lib/api/authClient";
import { useAccount } from "../auth/AccountProvider";
import { ChangePassword } from "../auth/ChangePassword";
import { LeaveAccount } from "../auth/LeaveAccount";
import { NotificationSettings } from "../auth/NotificationSettings";
import { SessionList } from "../auth/SessionList";
import { ProductShell } from "../layout/ProductShell";
import { PlanBadge } from "../premium/PlanBadge";

const SECTIONS = [
  { id: "plan", label: "Gói của bạn" },
  { id: "notifications", label: "Thông báo & nhắc học" },
  { id: "security", label: "Bảo mật" },
  { id: "sessions", label: "Phiên đăng nhập" },
  { id: "account", label: "Tài khoản" },
  { id: "policies", label: "Chính sách" },
];

/**
 * ACC-11 — how the account behaves: notifications and reminders, security,
 * sessions, leaving, and the policies that apply. Who the learner is lives
 * on /profile. (This is the settings hub ACC-10 described, built from the
 * pieces ACC-02…ACC-09 already made.)
 */
export function SettingsPage() {
  const { state } = useAccount();
  const router = useRouter();

  useEffect(() => {
    if (state.status === "signed-out") router.replace("/login");
  }, [state.status, router]);

  return (
    <ProductShell>
      <main className="mx-auto w-full max-w-3xl px-4 py-10">
        {state.status === "signed-in" ? <Settings account={state.account} /> : <div className="min-h-[50vh]" aria-busy="true" />}
      </main>
    </ProductShell>
  );
}

function Settings({ account }: { account: Account }) {
  const { signOut } = useAccount();
  const router = useRouter();

  return (
    <>
      <p className="text-xs font-black uppercase tracking-[0.2em] text-cyan-700">Cài đặt</p>
      <h1 className="mt-1 text-3xl font-black text-slate-950">Cài đặt tài khoản</h1>
      <p className="mt-2 text-sm text-slate-600">
        Thông báo, bảo mật và quyền riêng tư. Tên và ảnh đại diện nằm ở{" "}
        <Link href="/profile" className="font-bold text-cyan-700 hover:underline">
          Hồ sơ
        </Link>
        .
      </p>

      <nav aria-label="Các mục cài đặt" className="mt-6 flex flex-wrap gap-2">
        {SECTIONS.map((section) => (
          <a key={section.id} href={`#${section.id}`} className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm font-bold text-slate-700 hover:border-cyan-300 hover:text-cyan-800">
            {section.label}
          </a>
        ))}
      </nav>

      <section id="plan" className="mt-8 scroll-mt-24">
        <PlanBadge />
      </section>

      <NotificationSettings />

      <section id="security" className="mt-10 scroll-mt-24">
        <h2 className="text-lg font-black text-slate-950">Bảo mật</h2>
        <EmailVerification account={account} />
        <ChangePassword />
      </section>

      <section id="sessions" className="scroll-mt-24">
        <SessionList />
      </section>

      <section id="account" className="mt-10 scroll-mt-24">
        <h2 className="text-lg font-black text-slate-950">Tài khoản</h2>
        <div className="mt-4 flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 p-5">
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-semibold text-slate-900">Đăng xuất khỏi thiết bị này</p>
            <p className="mt-1 text-slate-600">Bạn vẫn đăng nhập trên các thiết bị khác.</p>
          </div>
          <button
            type="button"
            onClick={async () => {
              await signOut();
              router.push("/");
            }}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
          >
            Đăng xuất
          </button>
        </div>
        <LeaveAccount />
      </section>

      <section id="policies" className="mt-10 scroll-mt-24 rounded-xl border border-slate-200 p-5">
        <h2 className="text-sm font-semibold text-slate-900">Chính sách</h2>
        <p className="mt-1 text-sm text-slate-600">Những gì chúng tôi lưu, gửi đi đâu, và AI được dùng thế nào trong IELTS Water.</p>
        <ul className="mt-4 grid gap-2 sm:grid-cols-3">
          <PolicyLink href="/privacy" title="Quyền riêng tư" text="Dữ liệu nào được lưu, và bạn kiểm soát gì" />
          <PolicyLink href="/terms" title="Điều khoản sử dụng" text="Quy tắc khi dùng sản phẩm" />
          <PolicyLink href="/ai-policy" title="Chính sách AI" text="AI làm gì, giới hạn và dữ liệu gửi đi" />
        </ul>
      </section>
    </>
  );
}

function EmailVerification({ account }: { account: Account }) {
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);

  return (
    <div className="mt-4 flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 p-5 text-sm">
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-slate-900">Email</p>
        <p className="mt-1 truncate text-slate-600">{account.email}</p>
      </div>
      {account.emailVerified ? (
        <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800 ring-1 ring-emerald-200">Đã xác thực</span>
      ) : (
        <div className="text-right">
          <button
            type="button"
            disabled={sending}
            onClick={async () => {
              setSending(true);
              setFailed(false);
              const result = await resendEmailVerification();
              setSending(false);
              if (result.ok) window.location.assign(`/verify-email?email=${encodeURIComponent(account.email)}`);
              else setFailed(true);
            }}
            className="rounded-lg bg-cyan-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-cyan-800 disabled:bg-slate-300"
          >
            {sending ? "Đang gửi…" : "Gửi mã xác thực"}
          </button>
          {failed ? (
            <p role="alert" className="mt-1 text-xs text-rose-700">
              Không gửi được lúc này. Thử lại sau nhé.
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}

function PolicyLink({ href, title, text }: { href: string; title: string; text: string }) {
  return (
    <li>
      <Link href={href} className="block h-full rounded-xl bg-slate-50 p-4 transition hover:bg-cyan-50">
        <span className="block text-sm font-bold text-slate-900">{title} →</span>
        <span className="mt-1 block text-xs leading-5 text-slate-600">{text}</span>
      </Link>
    </li>
  );
}
