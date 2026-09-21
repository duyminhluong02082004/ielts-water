"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAccount } from "./AccountProvider";

/**
 * ACC-01 — the header's account area, made real.
 *
 * It replaces a placeholder that rendered "Đăng nhập / Đăng ký / Sắp ra mắt"
 * as plain muted spans with no href and no handler. That placeholder was the
 * right call at the time — it reserved the space without pretending to work —
 * and this task is the one that earns the right to remove it.
 *
 * While the session is still being read the slot renders **nothing**. Showing
 * "Đăng nhập" during that moment would flash a sign-in prompt at someone who
 * is already signed in, on every page load.
 */
export function HeaderAccount({ onNavigate }: { onNavigate?: () => void }) {
  const { state, signOut } = useAccount();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  if (state.status === "loading") {
    return null;
  }

  if (state.status === "signed-out") {
    return (
      <>
        <Link href="/login" className="text-sm font-medium text-slate-600 hover:text-slate-900" onClick={onNavigate}>
          Đăng nhập
        </Link>
        <Link
          href="/register"
          className="rounded-lg bg-cyan-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-cyan-800"
          onClick={onNavigate}
        >
          Đăng ký
        </Link>
      </>
    );
  }

  const { account } = state;
  const label = account.displayName?.trim() || account.email;

  async function onSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    await signOut();
    onNavigate?.();
    // Home rather than staying put: the current page may be one that only
    // makes sense signed in, and leaving someone on it after signing out is
    // how you get an empty screen with no explanation.
    router.push("/");
  }

  return (
    <>
      {/* ACC-02 gave this somewhere to go. It was plain text until there was
          an account page to link to — the same rule the placeholder this
          component replaced was following. */}
      <Link
        href="/account"
        onClick={onNavigate}
        className="max-w-[16ch] truncate text-sm font-medium text-slate-700 hover:text-slate-900 hover:underline"
        title={label}
      >
        {label}
      </Link>
      <button
        type="button"
        onClick={onSignOut}
        disabled={signingOut}
        className="text-sm font-medium text-slate-500 hover:text-slate-900 disabled:text-slate-300"
      >
        {signingOut ? "Đang thoát…" : "Đăng xuất"}
      </button>
    </>
  );
}
