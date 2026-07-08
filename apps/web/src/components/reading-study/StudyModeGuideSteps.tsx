import Link from "next/link";

import styles from "../../styles/readingStudy.module.css";

type StudyModeGuideStepsProps = {
  mapReady: boolean;
  breakdownReady: boolean;
  vocabReady: boolean;
  practiceHref: string;
  onOpenMap: () => void;
  onOpenBreakdown: () => void;
  onOpenVocab: () => void;
};

function StatusBadge({
  label,
  isReady,
}: {
  label: string;
  isReady: boolean;
}) {
  return (
    <span
      className={`${styles.statusBadge} ${
        isReady ? styles.statusReady : styles.statusPending
      }`}
    >
      {isReady ? "✅" : "⚠️"} {label}
    </span>
  );
}

export function StudyModeGuideSteps({
  mapReady,
  breakdownReady,
  vocabReady,
  practiceHref,
  onOpenMap,
  onOpenBreakdown,
  onOpenVocab,
}: StudyModeGuideStepsProps) {
  return (
    <section className={styles.guideCard}>
      <div className={styles.guideHeader}>
        <div>
          <p className={styles.guideKicker}>How to study this passage</p>

          <h2 className={styles.guideTitle}>Study first, practise after</h2>

          <p className={styles.guideDescription}>
            Start by building meaning from the passage. Use support tools only
            when you lose direction, then move into Practice Mode when you are
            ready to answer questions.
          </p>
        </div>

        <div className={styles.statusRow}>
          <StatusBadge label="Map" isReady={mapReady} />
          <StatusBadge label="Breakdown" isReady={breakdownReady} />
          <StatusBadge label="Vocab" isReady={vocabReady} />
        </div>
      </div>

      <div className={styles.stepGrid}>
        <article className={styles.stepCard}>
          <div className={styles.stepTop}>
            <span className={styles.stepNumber}>1</span>

            <div>
              <h3 className={styles.stepTitle}>Read the passage first</h3>

              <p className={styles.stepDescription}>
                Do not jump straight into the answers. First, understand the
                topic, paragraph flow, and main contrast in the text.
              </p>
            </div>
          </div>
        </article>

        <article className={styles.stepCard}>
          <div className={styles.stepTop}>
            <span className={styles.stepNumber}>2</span>

            <div>
              <h3 className={styles.stepTitle}>Use support when stuck</h3>

              <p className={styles.stepDescription}>
                Use the passage map for direction and sentence breakdowns when
                a difficult sentence blocks your understanding.
              </p>
            </div>
          </div>

          <div className={styles.actionRow}>
            <button
              type="button"
              className={styles.actionButton}
              onClick={onOpenMap}
            >
              Open Map
            </button>

            <button
              type="button"
              className={styles.actionButton}
              onClick={onOpenBreakdown}
            >
              Open Breakdown
            </button>
          </div>
        </article>

        <article className={styles.stepCard}>
          <div className={styles.stepTop}>
            <span className={styles.stepNumber}>3</span>

            <div>
              <h3 className={styles.stepTitle}>Review vocab, then practise</h3>

              <p className={styles.stepDescription}>
                Check essential vocabulary before answering. When you feel
                ready, move into Practice Mode with the same selected scope.
              </p>
            </div>
          </div>

          <div className={styles.actionRow}>
            <button
              type="button"
              className={styles.actionButton}
              onClick={onOpenVocab}
            >
              Open Vocab
            </button>

            <Link
              href={practiceHref}
              className={`${styles.actionLink} ${styles.primaryActionLink}`}
            >
              Practice
            </Link>
          </div>
        </article>
      </div>
    </section>
  );
}