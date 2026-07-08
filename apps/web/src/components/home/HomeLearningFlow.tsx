import styles from "../../styles/site.module.css";
import { learningSteps } from "./home.constants";

export function HomeLearningFlow() {
  return (
    <section className={styles.flowSection}>
      <div className={styles.flowTop}>
        <div>
          <p className={styles.flowKicker}>Learning Flow</p>
          <h3 className={styles.flowTitle}>Một vòng học khép kín</h3>
        </div>

        <p className={styles.flowCopy}>
          Học viên không chỉ làm bài rồi rời đi. Mỗi bài học tạo ra dữ liệu về
          điểm số, lỗi sai, từ vựng và tiến độ.
        </p>
      </div>

      <div className={styles.flowGrid}>
        {learningSteps.map((step, index) => (
          <div key={step} className={styles.flowItem}>
            <div className={styles.flowNumber}>{index + 1}</div>
            <p className={styles.flowText}>{step}</p>
          </div>
        ))}
      </div>
    </section>
  );
}