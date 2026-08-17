import Link from "next/link";
import styles from "../../styles/site.module.css";
import type { Destination } from "./destinations.constants";

type DestinationCardProps = {
  destination: Destination;
  // Short, honest capability highlights — only ever shown on a live
  // destination. Not a metric, not a claim that needs proving, just
  // what the learner actually gets. Optional: a Coming Soon card
  // never receives this.
  highlights?: string[];
};

// Two genuinely different states, not one card with a disabled prop:
// a live destination is a real link with a real CTA and the featured
// visual treatment; a Coming Soon destination is a plain,
// non-interactive block with no href, no button, no cursor:pointer,
// no hover affordance. "Featured" isn't a prop the caller sets — it
// falls straight out of being live, so the day a second skill ships
// it gets the same prominent treatment automatically.
export function DestinationCard({ destination, highlights }: DestinationCardProps) {
  const isLive = destination.status === "available" && destination.href;

  if (isLive) {
    return (
      <Link
        id={destination.id}
        href={destination.href!}
        className={`${styles.destinationCard} ${styles.destinationLive} ${styles.destinationFeatured}`}
      >
        <span className={styles.destinationIcon}>{destination.icon}</span>
        <span className={styles.destinationLabel}>{destination.label}</span>
        <p className={styles.destinationDescription}>{destination.description}</p>

        {highlights && highlights.length > 0 && (
          <ul className={styles.destinationHighlights}>
            {highlights.map((highlight) => (
              <li key={highlight}>{highlight}</li>
            ))}
          </ul>
        )}

        <span className={styles.destinationAction}>Mở {destination.label} →</span>
      </Link>
    );
  }

  return (
    <div
      id={destination.id}
      className={`${styles.destinationCard} ${styles.destinationComingSoon}`}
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
