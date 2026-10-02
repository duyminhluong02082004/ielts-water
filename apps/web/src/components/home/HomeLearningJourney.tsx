"use client";

import styles from "../../styles/site.module.css";
import journey from "./HomeJourney.module.css";
import { journeySteps } from "./home.constants";
import { LearningLoop } from "./LearningLoop";
import { useRevealOnce } from "./useRevealOnce";

// Three stages, not six modes — this section explains the product's
// mental model (luyện → hiểu → học lại), not every internal Study/
// Practice/Submit/Review step. Those live deeper in the product,
// where a learner is already committed to a lesson.
export function HomeLearningJourney() {
  const ref = useRevealOnce<HTMLElement>();

  return (
    <section id="hanh-trinh-hoc" ref={ref} className={journey.section}>
      <p className={`${styles.sectionKicker} ${journey.reveal} ${journey.kicker}`}>Cách IELTS Water hoạt động</p>
      <h2 className={`${styles.sectionTitle} ${journey.reveal} ${journey.heading}`}>Một vòng học khép kín</h2>
      <p className={`${journey.lead} ${journey.reveal}`}>Luyện → hiểu lỗi → củng cố → tiến bộ.</p>

      <LearningLoop steps={journeySteps} returnLabel="Quay lại Luyện" className={journey.loopSpacing} />
    </section>
  );
}
