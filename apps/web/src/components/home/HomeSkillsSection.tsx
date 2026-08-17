import styles from "../../styles/site.module.css";
import { DestinationCard } from "./DestinationCard";
import { skillDestinations } from "./destinations.constants";

// All four cards share one grid, one size, one component - Reading
// isn't a bigger card, it's the same card with a different (live)
// status and its own pastel identity, same as the other three. When
// a second skill goes live it renders exactly the same way, with no
// grid restructuring needed.
export function HomeSkillsSection() {
  return (
    <section id="skills">
      <p className={styles.sectionKicker}>IELTS Skills</p>
      <h2 className={styles.sectionTitle}>Bốn kỹ năng IELTS</h2>

      <div className={styles.skillsGrid}>
        {skillDestinations.map((destination) => (
          <DestinationCard key={destination.id} destination={destination} />
        ))}
      </div>
    </section>
  );
}
