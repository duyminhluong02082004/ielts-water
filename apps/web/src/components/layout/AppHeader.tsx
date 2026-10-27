"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./AppHeader.module.css";
import { HeaderAccount } from "../auth/HeaderAccount";
import { HeaderIcon, destinationIconName } from "./HeaderIcons";
import { HeaderNotifications } from "./HeaderNotifications";
import { HeaderCommunityMenu, activeCommunityDestination } from "./HeaderCommunityMenu";
import { skillDestinations, learningToolDestinations, communityDestinations, type Destination } from "../home/destinations.constants";

// Same config the Homepage sections and footer read from. A live
// destination is a real route link; a Coming Soon one is a real in-page
// anchor to its own card on Home — its muted styling carries the "not live
// yet" signal. The two groups (IELTS skills, then personal learning tools)
// are separated by a divider so the nav has a hierarchy, not one flat row.
const isLive = (destination: Destination) => destination.status === "available" && Boolean(destination.href);

function isActivePath(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavItem({
  destination,
  pathname,
  tone,
  onNavigate,
  current,
}: {
  destination: Destination;
  pathname: string | null;
  tone: "skill" | "tool";
  onNavigate?: () => void;
  /** Overrides the prefix match (the community group picks the longest match). */
  current?: boolean;
}) {
  const icon = destinationIconName(destination.id);
  if (!isLive(destination)) {
    return (
      <a href={`/#${destination.id}`} className={`${styles.navLink} ${styles.navLinkQuiet}`} title="Sắp ra mắt" onClick={onNavigate}>
        {icon ? <HeaderIcon name={icon} size={17} className={styles.navIcon} /> : null}
        {destination.label}
      </a>
    );
  }
  const active = current ?? isActivePath(pathname, destination.href!);
  return (
    <Link
      href={destination.href!}
      className={`${styles.navLink} ${tone === "tool" ? styles.navLinkTool : ""}`}
      aria-current={active ? "page" : undefined}
      onClick={onNavigate}
    >
      {icon ? <HeaderIcon name={icon} size={17} className={styles.navIcon} /> : null}
      {destination.label}
    </Link>
  );
}

export function AppHeader() {
  const pathname = usePathname();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  // Close the mobile menu whenever the route changes (back/forward included).
  const [menuPath, setMenuPath] = useState(pathname);
  if (menuPath !== pathname) {
    setMenuPath(pathname);
    setIsMenuOpen(false);
  }
  const closeMenu = () => setIsMenuOpen(false);

  return (
    <header className={styles.wrap}>
      <div className={styles.bar}>
        <Link href="/" className={styles.brand} onClick={closeMenu}>
          <span className={styles.logo} aria-hidden="true">
            W
          </span>
          <span className={styles.brandName}>IELTS Water</span>
        </Link>

        <nav className={styles.nav} aria-label="Primary">
          {skillDestinations.map((destination) => (
            <NavItem key={destination.id} destination={destination} pathname={pathname} tone="skill" />
          ))}
          <span className={styles.navDivider} aria-hidden="true" />
          {learningToolDestinations.map((destination) => (
            <NavItem key={destination.id} destination={destination} pathname={pathname} tone="tool" />
          ))}
          <span className={styles.navDivider} aria-hidden="true" />
          <HeaderCommunityMenu pathname={pathname} />
        </nav>

        <div className={styles.actions}>
          {/* NOTIF-02: the learner's notifications (signed-in only). */}
          <HeaderNotifications />
          <div className={styles.accountDesktop}>
            <HeaderAccount variant="menu" />
          </div>
          <button
            type="button"
            className={styles.menuToggle}
            aria-expanded={isMenuOpen}
            aria-controls="mobile-nav-sheet"
            aria-label={isMenuOpen ? "Đóng menu" : "Mở menu"}
            onClick={() => setIsMenuOpen((open) => !open)}
          >
            <HeaderIcon name={isMenuOpen ? "close" : "menu"} size={20} />
          </button>
        </div>
      </div>

      {isMenuOpen ? (
        <div id="mobile-nav-sheet" className={styles.sheet}>
          <nav className={styles.sheetNav} aria-label="Primary mobile">
            {skillDestinations.map((destination) => (
              <NavItem key={destination.id} destination={destination} pathname={pathname} tone="skill" onNavigate={closeMenu} />
            ))}
            <span className={styles.sheetDivider} aria-hidden="true" />
            {learningToolDestinations.map((destination) => (
              <NavItem key={destination.id} destination={destination} pathname={pathname} tone="tool" onNavigate={closeMenu} />
            ))}
            <span className={styles.sheetDivider} aria-hidden="true" />
            <span className={styles.sheetGroupLabel}>Cộng đồng</span>
            {communityDestinations.map((destination) => (
              <NavItem
                key={destination.id}
                destination={destination}
                pathname={pathname}
                tone="tool"
                onNavigate={closeMenu}
                current={activeCommunityDestination(pathname)?.id === destination.id}
              />
            ))}
          </nav>
          {/* The desktop account menu is hidden at this width, so the sheet
              carries its own — signing in must stay reachable on a phone. */}
          <div className={styles.sheetAccount}>
            <HeaderAccount variant="sheet" onNavigate={closeMenu} />
          </div>
        </div>
      ) : null}
    </header>
  );
}
