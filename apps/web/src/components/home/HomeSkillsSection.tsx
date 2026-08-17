import styles from "../../styles/site.module.css";
import { DestinationCard } from "./DestinationCard";
import { skillDestinations } from "./destinations.constants";

const readingHighlights = [
  "Practice và Exam Mode theo đúng format thi thật",
  "Review có evidence và lời giải rõ ràng",
  "Lưu từ vựng ngay từ câu bạn làm sai",
];

// One grid, one config: Reading renders as the full-width featured
// card and the rest render as the quieter Coming Soon tiles beside
// it purely because of their status, not because of layout code
// written specifically for "4 skills, 1 live." When Listening's
// status flips to "available" it becomes featured the same way,
// automatically — it just won't have readingHighlights, which is
// fine, that prop is optional.
//
// No explanatory sentence here on purpose — the live/Coming Soon
// visual states already say "Reading works, the rest is on the way"
// without narrating it.
export function HomeSkillsSection() {
  return (
    <section>
      <p className={styles.sectionKicker}>IELTS Skills</p>
      <h2 className={styles.sectionTitle}>Bốn kỹ năng IELTS</h2>

      <div className={styles.skillsGrid}>
        {skillDestinations.map((destination) => (
          <DestinationCard
            key={destination.id}
            destination={destination}
            highlights={destination.id === "reading" ? readingHighlights : undefined}
          />
        ))}
      </div>
    </section>
  );
}
