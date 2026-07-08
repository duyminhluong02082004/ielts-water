import styles from "../../styles/site.module.css";

export function HomeHero() {
  return (
    <section className={styles.hero}>
      <div>
        <div className={styles.badge}>
          MVP Reading + Listening · Nội dung do giáo viên kiểm duyệt
        </div>

        <h2 className={styles.heroTitle}>
          Làm đề xong, <span>hiểu bài sâu hơn.</span>
        </h2>

        <p className={styles.heroCopy}>
          IELTS Water giúp học viên luyện Reading và Listening, sau đó học lại
          bằng lời giải, evidence, paragraph summary, vocabulary cards và
          Vocabulary Vault. Trọng tâm là nội dung được giáo viên kiểm duyệt,
          không phụ thuộc AI ở MVP.
        </p>

        <div className={styles.heroActions}>
          <a href="/reading" className={styles.primaryBtn}>
            Bắt đầu Reading Lab
          </a>

          <a href="/vault" className={styles.secondaryBtn}>
            Mở Vocabulary Vault
          </a>
        </div>
      </div>

      <div className={styles.demoCard}>
        <div className={styles.demoInner}>
          <div className={styles.demoTop}>
            <div>
              <p className={styles.demoLabel}>Demo Study Card</p>
              <h3 className={styles.demoTitle}>Kākāpō Reading Lesson</h3>
            </div>

            <span className={styles.modePill}>Study Mode</span>
          </div>

          <p className={styles.sentenceBox}>
            The kākāpō is a{" "}
            <span className={styles.highlightPhrase}>
              nocturnal, flightless parrot
            </span>{" "}
            that is critically endangered.
          </p>

          <div className={styles.vocabBox}>
            <p className={styles.vocabKicker}>Vocabulary Card</p>
            <h4 className={styles.vocabTitle}>flightless</h4>
            <p className={styles.vocabText}>
              Không biết bay. Trong bài này, từ này giúp giải thích vì sao
              kākāpō dễ bị săn bắt và cần được bảo tồn.
            </p>
          </div>

          <div className={styles.statsGrid}>
            <div className={styles.statBox}>
              <p className={styles.statNumber}>13</p>
              <p className={styles.statLabel}>Questions</p>
            </div>

            <div className={styles.statBox}>
              <p className={styles.statNumber}>42</p>
              <p className={styles.statLabel}>Cards</p>
            </div>

            <div className={styles.statBox}>
              <p className={styles.statNumber}>10</p>
              <p className={styles.statLabel}>Summaries</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}