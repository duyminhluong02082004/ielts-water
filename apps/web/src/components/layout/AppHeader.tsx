"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "../../styles/site.module.css";

// Live-route rule: a nav item exists here only once its destination
// actually resolves. Listening/Vocabulary/Progress/Sign in were
// removed rather than disabled — an app-wide dead link was the #1
// professionalism problem this milestone fixes. Extend this array
// the day another destination ships; nothing else about the header
// needs to change to add one.
const navItems = [{ label: "Reading", href: "/reading" }];

export function AppHeader() {
  const pathname = usePathname();

  return (
    <header className={styles.headerWrap}>
      <nav className={styles.header} aria-label="Primary">
        <Link href="/" className={styles.brand}>
          <div className={styles.logo}>W</div>

          <div>
            <p className={styles.brandKicker}>IELTS Water</p>
            <h1 className={styles.brandTitle}>
              Teacher-powered IELTS Platform
            </h1>
          </div>
        </Link>

        <div className={styles.nav}>
          {navItems.map((item) => {
            const isActive = pathname?.startsWith(item.href) ?? false;

            return (
              <Link
                key={item.href}
                className={styles.navLink}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </header>
  );
}