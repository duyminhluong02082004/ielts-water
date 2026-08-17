import styles from "../../styles/site.module.css";
import { journeySteps } from "./home.constants";

// A connected timeline instead of a 6-box checklist grid: each step
// is linked to the next by a connector line running through the
// numbered circles (horizontal on desktop, vertical on mobile — see
// .journeyStep::before in site.module.css). No animation; the
// connection itself is what communicates "this is one loop," not
// motion.
export function HomeLearningJourney() {
  return (
    <section className={styles.journeySection}>
      <p className={styles.sectionKicker}>Learning Journey</p>
      <h2 className={styles.sectionTitle}>Một vòng học khép kín</h2>
      <p className={styles.sectionCopy}>
        Học viên không chỉ làm bài rồi rời đi. Mỗi bài học tạo ra dữ liệu về
        điểm số, lỗi sai, từ vựng và tiến độ.
      </p>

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
