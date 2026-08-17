import styles from "../../styles/site.module.css";
import { DestinationCard } from "./DestinationCard";
import { skillDestinations } from "./destinations.constants";
import { getReadingListingCards } from "../reading/readingListingMetadata";

// One grid, one config: Reading renders as the full-width featured
// card and the rest render as the quieter Coming Soon tiles below it
// purely because of their status, not because of layout code written
// specifically for "4 skills, 1 live." When Listening's status flips
// to "available" it becomes featured the same way, automatically.
export function HomeSkillsSection() {
  // Real counts derived from the same registered lesson data the
  // Reading discovery page itself uses — never a placeholder figure.
  const availableLessons = getReadingListingCards().filter(
    (card) => card.availability === "available",
  );
  const readingStats = [
    { value: String(availableLessons.length), label: "bài học" },
    {
      value: String(availableLessons.reduce((sum, card) => sum + card.questions, 0)),
      label: "câu hỏi",
    },
  ];

  return (
    <section>
      <p className={styles.sectionKicker}>IELTS Skills</p>
      <h2 className={styles.sectionTitle}>Bốn kỹ năng IELTS</h2>
      <p className={styles.sectionCopy}>
        Reading là kỹ năng đang hoạt động. Các kỹ năng còn lại đang được xây
        dựng theo cùng một triết lý học sâu.
      </p>

      <div className={styles.skillsGrid}>
        {skillDestinations.map((destination) => (
          <DestinationCard
            key={destination.id}
            destination={destination}
            stats={destination.id === "reading" ? readingStats : undefined}
          />
        ))}
      </div>
    </section>
  );
}
