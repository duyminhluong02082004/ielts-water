import Link from "next/link";
import styles from "../../styles/site.module.css";

export function HomeHero() {
  return (
    <section className={styles.hero}>
      <div>
        <div className={styles.badge}>
          IELTS Reading · Nội dung do giáo viên kiểm duyệt
        </div>

        <h2 className={styles.heroTitle}>
          Làm đề xong, <span>hiểu bài sâu hơn.</span>
        </h2>

        <p className={styles.heroCopy}>
          IELTS Water giúp học viên luyện Reading, sau đó học lại bằng lời
          giải, evidence, paragraph summary và vocabulary cards — không chỉ
          biết đúng/sai, mà hiểu vì sao.
        </p>

        <div className={styles.heroActions}>
          <Link href="/reading" className={styles.primaryBtn}>
            Bắt đầu Reading Lab
          </Link>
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

          <div className={styles.evidenceBox}>
            <p className={styles.evidenceKicker}>Vì sao đúng?</p>
            <p className={styles.evidenceText}>
              Đoạn văn nêu rõ loài vẹt này{" "}
              <strong>&ldquo;critically endangered&rdquo;</strong> — khớp
              trực tiếp với ý cần xác nhận trong câu hỏi.
            </p>
          </div>

          <div className={styles.vocabBox}>
            <p className={styles.vocabKicker}>Vocabulary Card</p>
            <h4 className={styles.vocabTitle}>flightless</h4>
            <p className={styles.vocabText}>
              Không biết bay. Trong bài này, từ này giúp giải thích vì sao
              kākāpō dễ bị săn bắt và cần được bảo tồn.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}