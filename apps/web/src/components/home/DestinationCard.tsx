import Link from "next/link";
import styles from "../../styles/site.module.css";
import type { Destination } from "./destinations.constants";

type DestinationStat = {
  value: string;
  label: string;
};

type DestinationCardProps = {
  destination: Destination;
  // Real, computed numbers only (e.g. lesson/question counts derived
  // from actual registered lesson data) — never passed for a Coming
  // Soon destination, and never a placeholder/fabricated figure.
  stats?: DestinationStat[];
};

// Two genuinely different states, not one card with a disabled prop:
// a live destination is a real link with a real CTA and the featured
// visual treatment; a Coming Soon destination is a plain,
// non-interactive block with no href, no button, no cursor:pointer,
// no hover affordance. "Featured" isn't a prop the caller sets — it
// falls straight out of being live, so the day a second skill ships
// it gets the same prominent treatment automatically.
export function DestinationCard({ destination, stats }: DestinationCardProps) {
  const isLive = destination.status === "available" && destination.href;

  if (isLive) {
    return (
      <Link
        href={destination.href!}
        className={`${styles.destinationCard} ${styles.destinationLive} ${styles.destinationFeatured}`}
      >
        <div className={styles.destinationMain}>
          <span className={styles.destinationIcon}>{destination.icon}</span>
          <span className={styles.destinationLabel}>{destination.label}</span>
          <p className={styles.destinationDescription}>{destination.description}</p>
          <span className={styles.destinationAction}>Mở {destination.label} →</span>
        </div>

        {stats && stats.length > 0 && (
          <div className={styles.destinationStats}>
            {stats.map((stat) => (
              <div key={stat.label} className={styles.destinationStat}>
                <span className={styles.destinationStatValue}>{stat.value}</span>
                <span className={styles.destinationStatLabel}>{stat.label}</span>
              </div>
            ))}
          </div>
        )}
      </Link>
    );
  }

  return (
    <div className={`${styles.destinationCard} ${styles.destinationComingSoon}`}>
      <span className={styles.destinationIcon} aria-hidden="true">
        {destination.icon}
      </span>
      <span className={styles.destinationLabel}>{destination.label}</span>
      <p className={styles.destinationDescription}>{destination.description}</p>
      <span className={styles.comingSoonBadge}>Sắp ra mắt</span>
    </div>
  );
}
