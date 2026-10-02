"use client";

import Link from "next/link";
import type { PointerEvent } from "react";
import styles from "./DestinationCard.module.css";
import { DestinationIcon } from "./DestinationIcons";
import type { Destination } from "./destinations.constants";

type DestinationCardProps = {
  destination: Destination;
  /** Skills are the main cards; Learning Tools are quieter supporting cards. */
  variant?: "skill" | "tool";
};

// The soft highlight follows the cursor through two CSS variables, written
// straight onto the card — no React state, so moving the mouse never
// re-renders anything.
function followPointer(event: PointerEvent<HTMLElement>) {
  if (event.pointerType !== "mouse") return;
  const card = event.currentTarget;
  const rect = card.getBoundingClientRect();
  card.style.setProperty("--mx", `${event.clientX - rect.left}px`);
  card.style.setProperty("--my", `${event.clientY - rect.top}px`);
}

// Two genuinely different states, not one card with a disabled prop: a live
// destination is a real link with a real CTA; a Coming Soon destination is a
// plain, non-interactive block — no href, no button, no hover response. Both
// share the same content shape (icon, label, description, status) and size.
export function DestinationCard({ destination, variant = "skill" }: DestinationCardProps) {
  const isLive = destination.status === "available" && destination.href;
  const variantClass = variant === "tool" ? styles.tool : styles.skill;

  if (isLive) {
    return (
      <Link
        id={destination.id}
        href={destination.href!}
        className={`${styles.card} ${styles.live} ${variantClass}`}
        data-destination={destination.id}
        onPointerMove={followPointer}
      >
        <span className={styles.iconBox}>
          <DestinationIcon id={destination.id} fallback={destination.icon} />
        </span>
        <span className={styles.label}>{destination.label}</span>
        <p className={styles.description}>{destination.description}</p>
        <span className={styles.footer}>
          <span className={styles.badge}>
            <span className={styles.badgeDot} aria-hidden="true" />
            Đang có sẵn
          </span>
          <span className={styles.cta}>
            Mở {destination.label}
            <span className={styles.ctaArrow} aria-hidden="true">
              →
            </span>
          </span>
        </span>
      </Link>
    );
  }

  return (
    <div id={destination.id} className={`${styles.card} ${styles.comingSoon} ${variantClass}`} data-destination={destination.id}>
      <span className={styles.iconBox} aria-hidden="true">
        <DestinationIcon id={destination.id} fallback={destination.icon} />
      </span>
      <span className={styles.label}>{destination.label}</span>
      <p className={styles.description}>{destination.description}</p>
      <span className={styles.footer}>
        <span className={styles.comingSoonBadge}>Sắp ra mắt</span>
      </span>
    </div>
  );
}
