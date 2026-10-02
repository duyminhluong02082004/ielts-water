"use client";

import type { CSSProperties } from "react";
import styles from "../../styles/site.module.css";
import motion from "./HomeDestinations.module.css";
import { DestinationCard } from "./DestinationCard";
import { learningToolDestinations } from "./destinations.constants";
import { useRevealOnce } from "./useRevealOnce";

// Deliberately smaller and quieter than the Skills section, and
// never called "skills" in copy — Vocabulary and Progress are
// personal-learning surfaces that aggregate across skills, not IELTS
// exam skills themselves.
export function HomeLearningToolsSection() {
  const ref = useRevealOnce<HTMLElement>();

  return (
    <section id="tools" ref={ref} className={`${styles.toolsSection} ${motion.section}`}>
      <p className={`${styles.sectionKicker} ${motion.reveal} ${motion.kicker}`}>Learning Tools</p>
      <h2 className={`${styles.sectionTitleSmall} ${motion.reveal} ${motion.heading}`}>Công cụ học tập</h2>

      <div className={`${styles.toolsRow} ${motion.grid}`}>
        {learningToolDestinations.map((destination, index) => (
          <div key={destination.id} className={`${motion.reveal} ${motion.cardSlot}`} style={{ "--i": index } as CSSProperties}>
            <DestinationCard destination={destination} variant="tool" />
          </div>
        ))}
      </div>
    </section>
  );
}
