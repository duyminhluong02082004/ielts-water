import styles from "../../styles/site.module.css";
import { DestinationCard } from "./DestinationCard";
import { learningToolDestinations } from "./destinations.constants";

// Deliberately smaller and quieter than the Skills section, and
// never called "skills" in copy — Vocabulary and Progress are
// personal-learning surfaces that aggregate across skills, not IELTS
// exam skills themselves.
export function HomeLearningToolsSection() {
  return (
    <section id="tools" className={styles.toolsSection}>
      <p className={styles.sectionKicker}>Learning Tools</p>
      <h2 className={styles.sectionTitleSmall}>Công cụ học tập</h2>

      <div className={styles.toolsRow}>
        {learningToolDestinations.map((destination) => (
          <DestinationCard key={destination.id} destination={destination} />
        ))}
      </div>
    </section>
  );
}
