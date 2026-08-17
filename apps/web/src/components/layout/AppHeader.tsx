"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "../../styles/site.module.css";
import {
  skillDestinations,
  learningToolDestinations,
} from "../home/destinations.constants";

// Same config the Homepage sections and footer read from. A live
// destination is a real route link; a Coming Soon one is a real
// in-page anchor to its own card on Home (see the matching `id` on
// each DestinationCard) — not a 404, not a fake button, and not
// merely decorative either. Its muted styling carries the "not live
// yet" signal instead of a separate "SẮP RA MẮT" label inserted into
// the nav as if it were its own destination.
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
                <span className={styles.navIcon} aria-hidden="true">
                  {destination.icon}
                </span>
                {destination.label}
              </Link>
            );
          })}

          <span className={styles.navDivider} aria-hidden="true" />

          {comingSoonDestinations.map((destination) => (
            <a
              key={destination.id}
              href={`#${destination.id}`}
              className={styles.navLinkQuiet}
              title="Sắp ra mắt"
            >
              <span className={styles.navIcon} aria-hidden="true">
                {destination.icon}
              </span>
              {destination.label}
            </a>
          ))}
        </div>

        <div className={styles.headerActions}>
          {/* Layout placeholder for the future account area — plain
              text/emoji, not buttons or links: no click handler, no
              href, nothing that could route anywhere. The muted
              group styling + trailing tag are what say "not live
              yet"; this establishes where notifications/Đăng nhập/
              Đăng ký will sit once auth is real, without pretending
              they work today. */}
          <span className={styles.headerAccountArea}>
            <span className={styles.headerIconSlot} aria-hidden="true">
              🔔
            </span>
            <span className={styles.headerAuthSlot}>Đăng nhập</span>
            <span className={`${styles.headerAuthSlot} ${styles.headerAuthSlotPrimary}`}>
              Đăng ký
            </span>
            <span className={styles.headerAccountTag}>Sắp ra mắt</span>
          </span>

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
              <span className={styles.navIcon} aria-hidden="true">
                {destination.icon}
              </span>
              {destination.label}
            </Link>
          ))}

          <p className={styles.mobileSheetLabel}>Sắp ra mắt</p>

          <div className={styles.mobileSheetComingSoon}>
            {comingSoonDestinations.map((destination) => (
              <a
                key={destination.id}
                href={`#${destination.id}`}
                className={styles.mobileSheetComingSoonItem}
                onClick={() => setIsMenuOpen(false)}
              >
                <span className={styles.navIcon} aria-hidden="true">
                  {destination.icon}
                </span>
                {destination.label}
              </a>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}
