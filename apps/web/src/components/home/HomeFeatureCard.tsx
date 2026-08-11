import styles from "../../styles/site.module.css";

type HomeFeatureCardProps = {
  title: string;
  label: string;
  href: string;
  description: string;
  icon: string;
  colorClass: string;
};

export function HomeFeatureCard({
  title,
  label,
  href,
  description,
  icon,
  colorClass,
}: HomeFeatureCardProps) {
  return (
    <a href={href} className={styles.featureCard}>
      <div className={`${styles.cardIcon} ${styles[colorClass]}`}>{icon}</div>

      <p className={styles.cardLabel}>{label}</p>
      <h3 className={styles.cardTitle}>{title}</h3>
      <p className={styles.cardDescription}>{description}</p>
      <p className={styles.cardAction}>Mở xem →</p>
    </a>
  );
}