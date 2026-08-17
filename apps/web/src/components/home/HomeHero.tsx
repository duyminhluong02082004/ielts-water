import Link from "next/link";
import styles from "../../styles/site.module.css";

// Left = product value ("what IELTS Water helps you do"), right =
// brand manifesto ("what IELTS Water stands for") — two different
// jobs, deliberately not mixed. The right side previously still had
// the old Reading/Kākāpō feature-demo fragments left over from an
// earlier pass; it now contains only the three approved brand
// slogans, nothing product-literal. Still the same angled/layered
// composition, still fully static (gradient + backdrop-blur + shadow
// are finish, not motion).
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
            Làm thử Reading →
          </Link>

          <span className={styles.secondaryChip}>
            <span aria-hidden="true">📱</span> App di động
            <span className={styles.secondaryChipTag}>Sắp ra mắt</span>
          </span>
        </div>
      </div>

      <div className={styles.previewStack}>
        <div className={`${styles.previewFragment} ${styles.previewFragmentPrimary}`}>
          <p className={styles.sloganKicker}>IELTS WATER</p>
          <p className={styles.sloganPrimary}>
            Bứt phá giới hạn,
            <br />
            linh hoạt như nước.
          </p>
        </div>

        <div className={`${styles.previewFragment} ${styles.previewFragmentSecondary}`}>
          <p className={styles.sloganSecondary}>
            Bạn không cần template.
            <br />
            Bạn cần kỹ năng.
          </p>
        </div>

        <div className={`${styles.previewFragment} ${styles.previewFragmentAccent}`}>
          <p className={styles.sloganAccent}>
            KỸ NĂNG
            <br />
            <span>&gt; HỌC TỦ</span>
          </p>
        </div>
      </div>
    </section>
  );
}
