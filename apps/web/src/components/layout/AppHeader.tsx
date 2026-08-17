"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "../../styles/site.module.css";
import {
  skillDestinations,
  learningToolDestinations,
} from "../home/destinations.constants";

// Same config the Homepage sections and footer read from — a live
// destination shows as a real nav link, a Coming Soon one shows as
// muted, non-interactive text. Nothing here changes when a
// destination goes live except that array's status/href.
const allDestinations = [...skillDestinations, ...learningToolDestinations];
const liveDestinations = allDestinations.filter((d) => d.status === "available");
const comingSoonDestinations = allDestinations.filter((d) => d.status === "comingSoon");

export function AppHeader() {
  const pathname = usePathname();
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  return (
    <header className={styles.headerWrap}>
      <nav className={styles.header} aria-label="Primary">
        <Link
          href="/"
          className={styles.brand}
          onClick={() => setIsMenuOpen(false)}
        >
          <span className={styles.logo}>W</span>
          <span className={styles.brandName}>IELTS Water</span>
        </Link>

        <div className={styles.navDesktop}>
          {liveDestinations.map((destination) => {
            const isActive = destination.href
              ? (pathname?.startsWith(destination.href) ?? false)
              : false;

            return (
              <Link
                key={destination.id}
                className={styles.navLink}
                href={destination.href!}
                aria-current={isActive ? "page" : undefined}
              >
                {destination.label}
              </Link>
            );
          })}

          <span className={styles.navDivider} aria-hidden="true" />

          <span className={styles.navComingSoonGroup}>
            <span className={styles.navComingSoonLabel}>Sắp ra mắt</span>
            {comingSoonDestinations.map((destination) => (
              <span key={destination.id} className={styles.navComingSoonItem}>
                {destination.label}
              </span>
            ))}
          </span>
        </div>

        <div className={styles.headerActions}>
          <Link href="/reading" className={styles.headerCta}>
            Bắt đầu học
          </Link>

          <button
            type="button"
            className={styles.menuToggle}
            aria-expanded={isMenuOpen}
            aria-controls="mobile-nav-sheet"
            aria-label={isMenuOpen ? "Đóng menu" : "Mở menu"}
            onClick={() => setIsMenuOpen((open) => !open)}
          >
            {isMenuOpen ? "✕" : "☰"}
          </button>
        </div>
      </nav>

      {isMenuOpen && (
        <div id="mobile-nav-sheet" className={styles.mobileSheet}>
          {liveDestinations.map((destination) => (
            <Link
              key={destination.id}
              href={destination.href!}
              className={styles.mobileSheetLive}
              onClick={() => setIsMenuOpen(false)}
            >
              {destination.label}
            </Link>
          ))}

          <p className={styles.mobileSheetLabel}>Sắp ra mắt</p>

          <div className={styles.mobileSheetComingSoon}>
            {comingSoonDestinations.map((destination) => (
              <span
                key={destination.id}
                className={styles.mobileSheetComingSoonItem}
              >
                {destination.label}
              </span>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}
