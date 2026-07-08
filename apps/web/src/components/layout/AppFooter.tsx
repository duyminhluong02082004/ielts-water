import Link from "next/link";
import styles from "../../styles/site.module.css";

export function AppFooter() {
  return (
    <footer className={styles.footerWrap}>
      <div className={styles.footer}>
        <div>
          <p className={styles.footerTitle}>IELTS Water</p>
          <p className={styles.footerCopy}>
            Reading and Listening learning platform with teacher-verified
            content.
          </p>
        </div>

        <div className={styles.footerLinks}>
          <Link href="/reading">Reading</Link>
          <Link href="/listening">Listening</Link>
          <Link href="/vault">Vault</Link>
          <Link href="/dashboard">Progress</Link>
        </div>
      </div>
    </footer>
  );
}