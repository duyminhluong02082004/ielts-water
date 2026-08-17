import Link from "next/link";
import styles from "../../styles/site.module.css";

// The preview stack is three real content fragments (review/evidence,
// the question itself, vocabulary) layered with static offset and
// rotation only — no motion, no blur, no fabricated numbers. It
// replaces the old single flat "Demo Study Card": the point is to
// show that a question, its evidence, and its vocabulary are one
// connected system, not to show every feature literally.
export function HomeHero() {
  return (
    <section className={styles.hero}>
      <div>
        <h2 className={styles.heroTitle}>
          Học từ chính <span>câu mình làm sai.</span>
        </h2>

        <p className={styles.heroCopy}>
          IELTS Water giúp bạn luyện đề theo đúng format thật, hiểu vì sao
          mình sai, và học lại đúng phần còn yếu — không chỉ chấm đúng/sai.
        </p>

        <div className={styles.heroActions}>
          <Link href="/reading" className={styles.primaryBtn}>
            Bắt đầu với Reading →
          </Link>

          <a href="#hanh-trinh-hoc" className={styles.secondaryBtn}>
            Xem cách hoạt động
          </a>
        </div>
      </div>

      <div className={styles.previewStack}>
        <div className={`${styles.previewFragment} ${styles.previewFragmentReview}`}>
          <p className={styles.evidenceKicker}>Vì sao đúng?</p>
          <p className={styles.evidenceText}>
            Đoạn văn xác nhận rõ loài này đang{" "}
            <strong>&ldquo;critically endangered&rdquo;</strong>.
          </p>
        </div>

        <div className={`${styles.previewFragment} ${styles.previewFragmentQuestion}`}>
          <div className={styles.demoTop}>
            <p className={styles.demoLabel}>Reading · Câu 4</p>
            <span className={styles.modePill}>TRUE</span>
          </div>

          <p className={styles.sentenceBox}>
            The kākāpō is a{" "}
            <span className={styles.highlightPhrase}>
              nocturnal, flightless parrot
            </span>{" "}
            that is critically endangered.
          </p>
        </div>

        <div className={`${styles.previewFragment} ${styles.previewFragmentVocab}`}>
          <p className={styles.vocabKicker}>Từ vựng</p>
          <h4 className={styles.vocabTitle}>flightless</h4>
          <p className={styles.vocabText}>
            Không biết bay — giúp giải thích vì sao loài này cần được bảo tồn.
          </p>
        </div>
      </div>
    </section>
  );
}
