import styles from "../../styles/site.module.css";

const pillars = [
  {
    title: "Luyện như một bài thi",
    detail:
      "Làm bài đúng format, đúng thời gian và đúng áp lực của phòng thi thật.",
  },
  {
    title: "Hiểu vì sao mình sai",
    detail:
      "Evidence, lời giải và phần ngôn ngữ khó được giải thích ngay tại câu bạn làm sai.",
  },
  {
    title: "Học lại phần còn yếu",
    detail:
      "Giữ lại từ vựng và kiến thức quan trọng để lần luyện tiếp theo tốt hơn.",
  },
];

// Three learner-value pillars, not a feature list — this is the
// section that answers "why IELTS Water and not a plain
// answer-checking site," positioned right after the Hero.
export function HomeValueProposition() {
  return (
    <section className={styles.pillars}>
      {pillars.map((pillar, index) => (
        <div key={pillar.title} className={styles.pillar}>
          <span className={styles.pillarIndex}>{index + 1}</span>
          <h3 className={styles.pillarTitle}>{pillar.title}</h3>
          <p className={styles.pillarDetail}>{pillar.detail}</p>
        </div>
      ))}
    </section>
  );
}
