import styles from "../../styles/site.module.css";
import { journeySteps } from "./home.constants";

// Three stages, not six modes — this section explains the product's
// mental model (luyện → hiểu → học lại), not every internal Study/
// Practice/Submit/Review step. Those live deeper in the product,
// where a learner is already committed to a lesson.
export function HomeLearningJourney() {
  return (
    <section id="hanh-trinh-hoc" className={styles.journeySection}>
      <p className={styles.sectionKicker}>Cách IELTS Water hoạt động</p>
      <h2 className={styles.sectionTitle}>Một vòng học khép kín</h2>

      <ol className={styles.journey}>
        {journeySteps.map((step, index) => (
          <li key={step.title} className={styles.journeyStep}>
            <span className={styles.journeyNumber}>{index + 1}</span>
            <span className={styles.journeyText}>
              <span className={styles.journeyStepTitle}>{step.title}</span>
              <span className={styles.journeyStepDetail}>{step.detail}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
