import styles from "../../styles/readingStudy.module.css";

const GUIDE_STEPS = [
  {
    title: "Skim the map",
    description: "See what each paragraph is doing.",
  },
  {
    title: "Read the passage",
    description: "Move through the text naturally.",
  },
  {
    title: "Click highlighted words",
    description: "Open contextual vocabulary support when stuck.",
  },
  {
    title: "Break down dense sentences",
    description: "Use sentence support only when meaning breaks down.",
  },
  {
    title: "Practise when ready",
    description: "Move to Practice after the passage feels understandable.",
  },
];

export function StudyModeGuideSteps() {
  return (
    <section className={styles.guideCard}>
      <div className={styles.guideHeader}>
        <div>
          <p className={styles.guideKicker}>How to study this passage</p>

          <h2 className={styles.guideTitle}>Study first, practise after</h2>

          <p className={styles.guideDescription}>
            Read on the left. Whatever you click is explained on the right.
          </p>
        </div>
      </div>

      <div className={styles.stepGrid}>
        {GUIDE_STEPS.map((step, index) => (
          <article key={step.title} className={styles.stepCard}>
            <div className={styles.stepTop}>
              <span className={styles.stepNumber}>{index + 1}</span>

              <div>
                <h3 className={styles.stepTitle}>{step.title}</h3>
                <p className={styles.stepDescription}>{step.description}</p>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
