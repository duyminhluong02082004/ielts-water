"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useAccount } from "../auth/AccountProvider";
import { AppFooter } from "../layout/AppFooter";
import { AppHeader } from "../layout/AppHeader";
import { AdminEmbedContext } from "./AdminEmbed";
import { ADMIN_NAV, canSee, isActive } from "./adminNav";
import styles from "./Admin.module.css";

/**
 * ADM-01 — the chrome of /admin/*: the site header, a left sidebar that folds
 * into a menu on narrow screens, and the page. Access is decided here once for
 * every admin page, BEFORE the page is rendered, so a person who may not see
 * a page never triggers its data fetch:
 *
 *   ADMIN      everything
 *   MODERATOR  only Kiểm duyệt (elsewhere: "Bạn không có quyền xem trang này")
 *   others     a friendly no-access message
 *
 * This is a convenience, not the control — the API refuses the same people.
 */
export function AdminShell({ children }: { children: ReactNode }) {
  const { state } = useAccount();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPath, setMenuPath] = useState(pathname);

  // Navigating closes the mobile menu.
  if (menuPath !== pathname) {
    setMenuPath(pathname);
    setMenuOpen(false);
  }

  let body: ReactNode;
  let items = ADMIN_NAV;

  if (state.status === "loading") {
    body = <p className={styles.notice}>Đang tải…</p>;
  } else if (state.status === "signed-out") {
    body = (
      <div className={styles.notice}>
        <p className={styles.noticeTitle}>Bạn cần đăng nhập</p>
        <p className="mt-2">Khu vực quản trị chỉ dành cho quản trị viên và đội kiểm duyệt.</p>
        <p className="mt-4">
          <Link href="/login" className={`${styles.btn} ${styles.btnPrimary}`}>
            Đăng nhập
          </Link>
        </p>
      </div>
    );
  } else {
    const role = state.account.role;
    items = ADMIN_NAV.filter((item) => item.roles.includes(role));
    if (role !== "ADMIN" && role !== "MODERATOR") {
      body = (
        <div className={styles.notice}>
          <p className={styles.noticeTitle}>Trang này chỉ dành cho quản trị viên</p>
          <p className="mt-2">Tài khoản của bạn không có quyền truy cập khu vực này.</p>
          <p className="mt-4">
            <Link href="/" className={styles.btn}>
              Về trang chủ
            </Link>
          </p>
        </div>
      );
    } else if (!canSee(role, pathname)) {
      body = (
        <div className={styles.notice}>
          <p className={styles.noticeTitle}>Bạn không có quyền xem trang này</p>
          <p className="mt-2">Tài khoản kiểm duyệt chỉ xem được hàng chờ Kiểm duyệt.</p>
          <p className="mt-4">
            <Link href="/admin/moderation" className={`${styles.btn} ${styles.btnPrimary}`}>
              Mở Kiểm duyệt
            </Link>
          </p>
        </div>
      );
    } else {
      body = children;
    }
  }

  const current = items.find((item) => isActive(item, pathname));

  return (
    <>
      <AppHeader />
      <main className="flex-1">
        <div className={styles.frame}>
          <aside className={styles.sidebar} aria-label="Quản trị">
            <p className={styles.sidebarTitle}>Quản trị</p>
            <button type="button" className={styles.menuButton} aria-expanded={menuOpen} onClick={() => setMenuOpen((value) => !value)}>
              <span>{current?.label ?? "Quản trị"}</span>
              <span aria-hidden="true">{menuOpen ? "▲" : "▼"}</span>
            </button>
            <nav className={`${styles.nav} ${menuOpen ? styles.navOpen : ""}`}>
              {items.map((item) => (
                <Link key={item.href} href={item.href} className={`${styles.navLink} ${isActive(item, pathname) ? styles.navLinkActive : ""}`} aria-current={isActive(item, pathname) ? "page" : undefined}>
                  {item.label}
                </Link>
              ))}
            </nav>
          </aside>
          <div className={styles.content}>
            <AdminEmbedContext.Provider value={true}>{body}</AdminEmbedContext.Provider>
          </div>
        </div>
      </main>
      <AppFooter />
    </>
  );
}
