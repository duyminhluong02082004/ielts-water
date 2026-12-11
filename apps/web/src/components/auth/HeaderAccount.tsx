"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { avatarSrc } from "../../lib/api/authClient";
import { useAccount } from "./AccountProvider";
import { HeaderIcon } from "../layout/HeaderIcons";
import styles from "../layout/AppHeader.module.css";

/**
 * ACC-01 — the header's account area.
 *
 * While the session is still being read the slot renders **nothing**: showing
 * "Đăng nhập" during that moment would flash a sign-in prompt at someone who
 * is already signed in, on every page load.
 *
 * Signed in, it is an avatar button that opens a small account menu
 * (profile, progress, settings, sign out) — sign out is no longer a bare
 * link in the bar. `variant="sheet"` is the same set of actions laid out for
 * the mobile menu.
 */
export function HeaderAccount({ variant = "menu", onNavigate }: { variant?: "menu" | "sheet"; onNavigate?: () => void }) {
  const { state, signOut } = useAccount();
  const router = useRouter();
  const pathname = usePathname();
  const [signingOut, setSigningOut] = useState(false);
  const [open, setOpen] = useState(false);
  const [openPath, setOpenPath] = useState(pathname);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  // Any navigation closes the menu.
  if (openPath !== pathname) {
    setOpenPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    rootRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (state.status === "loading") return null;

  if (state.status === "signed-out") {
    return (
      <div className={variant === "sheet" ? styles.sheetAuthButtons : styles.authButtons}>
        <Link href="/login" className={styles.signInLink} onClick={onNavigate}>
          Đăng nhập
        </Link>
        <Link href="/register" className={styles.signUpButton} onClick={onNavigate}>
          Đăng ký
        </Link>
      </div>
    );
  }

  const { account } = state;
  const name = account.displayName?.trim() || account.email.split("@")[0];
  const initial = (name.trim()[0] ?? "?").toUpperCase();
  const picture = avatarSrc(account);

  async function onSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    await signOut();
    setOpen(false);
    onNavigate?.();
    // Home rather than staying put: the current page may only make sense
    // signed in, and leaving someone on it after signing out is how you get
    // an empty screen with no explanation.
    router.push("/");
  }

  const close = () => {
    setOpen(false);
    onNavigate?.();
  };

  const items = (
    <>
      <Link href="/profile" role={variant === "menu" ? "menuitem" : undefined} className={styles.menuItem} onClick={close}>
        <HeaderIcon name="user" size={16} /> Hồ sơ
      </Link>
      <Link href="/progress" role={variant === "menu" ? "menuitem" : undefined} className={styles.menuItem} onClick={close}>
        <HeaderIcon name="progress" size={16} /> Tiến độ học tập
      </Link>
      <Link href="/premium" role={variant === "menu" ? "menuitem" : undefined} className={styles.menuItem} onClick={close}>
        <HeaderIcon name="achievements" size={16} /> Premium
      </Link>
      <Link href="/bookings" role={variant === "menu" ? "menuitem" : undefined} className={styles.menuItem} onClick={close}>
        <HeaderIcon name="tutors" size={16} /> Buổi học với tutor
      </Link>
      <Link href="/tutors/dashboard" role={variant === "menu" ? "menuitem" : undefined} className={styles.menuItem} onClick={close}>
        <HeaderIcon name="achievements" size={16} /> Trang tutor của tôi
      </Link>
      {/* ADM-01: only for staff. A moderator's link goes straight to the one page they may use. */}
      {account.role === "ADMIN" || account.role === "MODERATOR" ? (
        <Link href={account.role === "ADMIN" ? "/admin" : "/admin/moderation"} role={variant === "menu" ? "menuitem" : undefined} className={styles.menuItem} onClick={close}>
          <HeaderIcon name="shield" size={16} /> Quản trị
        </Link>
      ) : null}
      <Link href="/settings" role={variant === "menu" ? "menuitem" : undefined} className={styles.menuItem} onClick={close}>
        <HeaderIcon name="settings" size={16} /> Cài đặt
      </Link>
      <span className={styles.menuDivider} aria-hidden="true" />
      <button
        type="button"
        role={variant === "menu" ? "menuitem" : undefined}
        className={`${styles.menuItem} ${styles.menuItemDanger}`}
        onClick={() => void onSignOut()}
        disabled={signingOut}
      >
        <HeaderIcon name="signOut" size={16} /> {signingOut ? "Đang đăng xuất…" : "Đăng xuất"}
      </button>
    </>
  );

  if (variant === "sheet") {
    return (
      <div className={styles.sheetUser}>
        <div className={styles.sheetUserHead}>
          <span className={styles.avatar} aria-hidden="true">
            {picture ? (
              // eslint-disable-next-line @next/next/no-img-element -- a private, session-checked image; next/image would fetch it without the cookie.
              <img src={picture} alt="" className={styles.avatarImg} />
            ) : (
              initial
            )}
          </span>
          <span className={styles.userText}>
            <span className={styles.userName}>{name}</span>
            <span className={styles.userEmail}>{account.email}</span>
          </span>
        </div>
        {items}
      </div>
    );
  }

  return (
    <div className={styles.userMenu} ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className={styles.userButton}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((value) => !value)}
        title={account.email}
      >
        <span className={styles.avatar} aria-hidden="true">
          {picture ? (
              // eslint-disable-next-line @next/next/no-img-element -- a private, session-checked image; next/image would fetch it without the cookie.
              <img src={picture} alt="" className={styles.avatarImg} />
            ) : (
              initial
            )}
        </span>
        <span className={styles.userLabel}>{name}</span>
        <HeaderIcon name="chevronDown" size={16} className={`${styles.chevron} ${open ? styles.chevronOpen : ""}`} />
      </button>
      {open ? (
        <div id={menuId} role="menu" aria-label="Tài khoản" className={styles.dropdown}>
          <div className={styles.dropdownHead}>
            <span className={styles.userName}>{name}</span>
            <span className={styles.userEmail}>{account.email}</span>
          </div>
          {items}
        </div>
      ) : null}
    </div>
  );
}
