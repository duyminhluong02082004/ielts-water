"use client";

import type { CSSProperties } from "react";
import styles from "../../styles/site.module.css";
import motion from "./HomeDestinations.module.css";
import { DestinationCard } from "./DestinationCard";
import { skillDestinations } from "./destinations.constants";
import { useRevealOnce } from "./useRevealOnce";

// All four cards share one grid, one size, one component - Reading
// isn't a bigger card, it's the same card with a different (live)
// status, same as the other three. When a skill's status changes it
// renders exactly the same way, with no grid restructuring needed.
export function HomeSkillsSection() {
  const ref = useRevealOnce<HTMLElement>();

  return (
    <section id="skills" ref={ref} className={motion.section}>
      <p className={`${styles.sectionKicker} ${motion.reveal} ${motion.kicker}`}>IELTS Skills</p>
      <h2 className={`${styles.sectionTitle} ${motion.reveal} ${motion.heading}`}>Bốn kỹ năng IELTS</h2>

      <div className={`${styles.skillsGrid} ${motion.grid} ${motion.glow}`}>
        {skillDestinations.map((destination, index) => (
          <div key={destination.id} className={`${motion.reveal} ${motion.cardSlot}`} style={{ "--i": index } as CSSProperties}>
            <DestinationCard destination={destination} />
          </div>
        ))}
      </div>
    </section>
  );
}
