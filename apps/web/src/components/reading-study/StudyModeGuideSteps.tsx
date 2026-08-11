import styles from "../../styles/readingStudy.module.css";

const GUIDE_STEPS = [
  {
    title: "Đọc lướt sơ đồ đoạn",
    description: "Nắm rõ vai trò và ý chính của từng đoạn văn.",
  },
  {
    title: "Đọc hiểu bài đọc",
    description: "Đọc tự nhiên bài đọc ở cột bên trái.",
  },
  {
    title: "Tra từ vựng nổi bật",
    description: "Nhấp vào từ nổi bật để xem giải nghĩa theo ngữ cảnh.",
  },
  {
    title: "Phân tích câu phức",
    description: "Nhấp vào câu khó để xem dịch nghĩa & ngữ pháp.",
  },
  {
    title: "Luyện tập khi sẵn sàng",
    description: "Chuyển sang làm bài sau khi đã nắm vững bài đọc.",
  },
];

export function StudyModeGuideSteps() {
  return (
    <section className={styles.guideCard}>
      <div className={styles.guideHeader}>
        <div>
          <p className={styles.guideKicker}>HƯỚNG DẪN ĐỌC SÂU BÀI ĐỌC</p>

          <h2 className={styles.guideTitle}>Học sâu trước, làm bài tập sau</h2>

          <p className={styles.guideDescription}>
            Đọc bài ở bên trái. Bất kỳ từ hoặc câu nào bạn nhấp vào sẽ được giải thích ở cột bên phải.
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
