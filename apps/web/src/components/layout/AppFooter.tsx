import Link from "next/link";
import styles from "../../styles/site.module.css";

export function AppFooter() {
  return (
    <footer className={styles.footerWrap}>
      <div className={styles.footer}>
        <div>
          <p className={styles.footerTitle}>IELTS Water</p>
          <p className={styles.footerCopy}>
            IELTS Reading practice with teacher-verified explanations and
            evidence.
          </p>
        </div>

        <div className={styles.footerLinks}>
          <Link href="/reading">Reading</Link>
        </div>
      </div>
    </footer>
  );
}