import Link from "next/link";
import styles from "../../styles/site.module.css";

// Brand manifesto, not a feature explanation: the main line and
// support line are literal Hero text; the third idea ("kỹ năng > học
// tủ") gets its own prominent card in the visual instead of being
// repeated as more text — one strong placement, not two redundant
// ones. The layered/angled composition stays (the owner likes that
// visual language); what changed is the content and finish: a
// gradient "manifesto" card, a glass/luminous "product" card (the
// hybrid the brief asked for - still recognizably IELTS Water, not a
// literal question/evidence/vocabulary walkthrough), and one small
// authentic vocabulary touch up front. Still static - no motion, no
// blur *animation*, just finish (backdrop-filter/box-shadow, both
// static effects).
export function HomeHero() {
  return (
    <section className={styles.hero}>
      <div>
        <h2 className={styles.heroTitle}>
          Bứt phá giới hạn.
          <br />
          <span>Linh hoạt như nước.</span>
        </h2>

        <p className={styles.heroCopy}>
          <strong>Bạn không cần template.</strong> Bạn cần kỹ năng.
        </p>

        <div className={styles.heroActions}>
          <Link href="/reading" className={styles.primaryBtn}>
            Làm thử Reading →
          </Link>

          <span className={styles.secondaryChip}>
            <span aria-hidden="true">📱</span> App di động
            <span className={styles.secondaryChipTag}>Sắp ra mắt</span>
          </span>
        </div>
      </div>

      <div className={styles.previewStack}>
        <div
          className={`${styles.previewFragment} ${styles.previewFragmentManifesto}`}
        >
          <p className={styles.manifestoCardText}>KỸ NĂNG</p>
          <p className={styles.manifestoCardAccent}>&gt; HỌC TỦ</p>
        </div>

        <div
          className={`${styles.previewFragment} ${styles.previewFragmentQuestion} ${styles.previewFragmentGlass}`}
        >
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
        </div>
      </div>
    </section>
  );
}
