"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { communityDestinations, type Destination } from "../home/destinations.constants";
import { HeaderIcon, destinationIconName } from "./HeaderIcons";
import styles from "./AppHeader.module.css";

/** The destination a path belongs to: the longest matching href, so /community/achievements is not also "Bảng tin". */
export function activeCommunityDestination(pathname: string | null): Destination | null {
  if (!pathname) return null;
  let best: Destination | null = null;
  for (const destination of communityDestinations) {
    const href = destination.href!;
    if ((pathname === href || pathname.startsWith(`${href}/`)) && (!best || href.length > best.href!.length)) best = destination;
  }
  return best;
}

/**
 * The social half of the product — feed, Arena, leaderboard, achievements —
 * under one "Cộng đồng" entry, so the four IELTS skills stay the first thing
 * the nav says. Behaves like the account menu: closes on a page change, a
 * click outside, or Escape (which returns focus to the button).
 */
export function HeaderCommunityMenu({ pathname }: { pathname: string | null }) {
  const [open, setOpen] = useState(false);
  const [openPath, setOpenPath] = useState(pathname);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const active = activeCommunityDestination(pathname);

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
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className={styles.navMenu} ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className={`${styles.navLink} ${styles.navButton}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-current={active ? "page" : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        <HeaderIcon name="community" size={17} className={styles.navIcon} />
        Cộng đồng
        <HeaderIcon name="chevronDown" size={14} className={styles.navChevron} />
      </button>
      {open ? (
        <div id={menuId} role="menu" aria-label="Cộng đồng" className={`${styles.dropdown} ${styles.dropdownNav}`}>
          {communityDestinations.map((destination) => {
            const icon = destinationIconName(destination.id);
            return (
              <Link
                key={destination.id}
                href={destination.href!}
                role="menuitem"
                className={`${styles.menuItem} ${styles.menuItemRich}`}
                aria-current={active?.id === destination.id ? "page" : undefined}
                onClick={() => setOpen(false)}
              >
                {icon ? <HeaderIcon name={icon} size={18} /> : null}
                <span className={styles.menuItemText}>
                  <span className={styles.menuItemLabel}>{destination.label}</span>
                  <span className={styles.menuItemHint}>{destination.description}</span>
                </span>
              </Link>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
