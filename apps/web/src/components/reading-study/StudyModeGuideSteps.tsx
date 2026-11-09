import styles from "../../styles/readingStudy.module.css";

const GUIDE_STEPS = [
  {
    title: "Lướt qua sơ đồ bài đọc",
    description: "Xem mỗi đoạn văn đang nói về điều gì.",
  },
  {
    title: "Đọc bài đọc",
    description: "Đọc lướt qua bài theo cách tự nhiên.",
  },
  {
    title: "Nhấp vào từ được tô sáng",
    description: "Mở phần hỗ trợ từ vựng theo ngữ cảnh khi gặp khó khăn.",
  },
  {
    title: "Phân tích các câu khó hiểu",
    description: "Chỉ dùng công cụ hỗ trợ câu khi bạn không hiểu nghĩa.",
  },
  {
    title: "Luyện tập khi đã sẵn sàng",
    description: "Chuyển sang Luyện tập sau khi bạn đã hiểu bài đọc.",
  },
];

export function StudyModeGuideSteps() {
  return (
    <section className={styles.guideCard}>
      <div className={styles.guideHeader}>
        <div>
          <p className={styles.guideKicker}>Cách học bài đọc này</p>

          <h2 className={styles.guideTitle}>Học trước, luyện tập sau</h2>

          <p className={styles.guideDescription}>
            Đọc bài trong khung bài đọc. Nhấp vào bất kỳ phần nào để xem giải thích
            trong khung công cụ học.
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
