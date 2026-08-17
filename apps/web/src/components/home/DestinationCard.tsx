import Link from "next/link";
import styles from "../../styles/site.module.css";
import type { Destination } from "./destinations.constants";

type DestinationCardProps = {
  destination: Destination;
};

const themeClassMap = {
  aqua: styles.themeAqua,
  lavender: styles.themeLavender,
  peach: styles.themePeach,
  rose: styles.themeRose,
};

// Two genuinely different states, not one card with a disabled prop:
// a live destination is a real link with a real CTA; a Coming Soon
// destination is a plain, non-interactive block with no href, no
// button, no cursor:pointer, no hover affordance. Both states share
// the exact same content shape (icon, label, description, status
// row) and the same card size — Reading is differentiated by its
// badge, border, and being a real link, never by a bigger footprint.
export function DestinationCard({ destination }: DestinationCardProps) {
  const isLive = destination.status === "available" && destination.href;
  const themeClass = destination.theme ? themeClassMap[destination.theme] : "";

  if (isLive) {
    return (
      <Link
        id={destination.id}
        href={destination.href!}
        className={`${styles.destinationCard} ${styles.destinationLive} ${themeClass}`}
      >
        <span className={styles.destinationIcon}>{destination.icon}</span>
        <span className={styles.destinationLabel}>{destination.label}</span>
        <p className={styles.destinationDescription}>{destination.description}</p>
        <span className={styles.availableBadge}>
          Đang có sẵn <span className={styles.availableBadgeAction}>Mở {destination.label} →</span>
        </span>
      </Link>
    );
  }

  return (
    <div
      id={destination.id}
      className={`${styles.destinationCard} ${styles.destinationComingSoon} ${themeClass}`}
    >
      <span className={styles.destinationIcon} aria-hidden="true">
        {destination.icon}
      </span>
      <span className={styles.destinationLabel}>{destination.label}</span>
      <p className={styles.destinationDescription}>{destination.description}</p>
      <span className={styles.comingSoonBadge}>Sắp ra mắt</span>
    </div>
  );
}
