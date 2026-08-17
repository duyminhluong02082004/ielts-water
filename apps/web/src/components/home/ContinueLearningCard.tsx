import styles from "../../styles/site.module.css";
import type { ReadingDraftCard } from "../../lib/reading/draftCardViewModel";

type ContinueLearningCardProps = {
  card: ReadingDraftCard;
};

export function ContinueLearningCard({ card }: ContinueLearningCardProps) {
  return (
    <section className={styles.continueCard}>
      <p className={styles.continueKicker}>Tiếp tục học</p>

      <h2 className={styles.continueTitle}>{card.title}</h2>

      <div className={styles.continueMeta}>
        <span className={styles.continueMetaItem}>{card.modeLabel}</span>
        <span className={styles.continueMetaItem}>{card.scopeLabel}</span>
        <span className={styles.continueMetaItem}>
          {card.answeredCount} câu đã trả lời
        </span>
      </div>

      <a href={card.continueHref} className={styles.continueCta}>
        Tiếp tục →
      </a>
    </section>
  );
}
