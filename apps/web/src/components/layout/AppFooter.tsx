import Link from "next/link";
import styles from "../../styles/site.module.css";
import {
  skillDestinations,
  learningToolDestinations,
} from "../home/destinations.constants";

// Same destination config as the header/Homepage — a live destination
// renders as a real link, a Coming Soon one as plain informational
// text. No About/Contact/Privacy/Terms columns invented just to fill
// space; those show up here when they're real.
function FooterDestination({
  destination,
}: {
  destination: (typeof skillDestinations)[number];
}) {
  if (destination.status === "available" && destination.href) {
    return <Link href={destination.href}>{destination.label}</Link>;
  }

  return (
    <span className={styles.footerComingSoon}>
      {destination.label} <span>· Sắp ra mắt</span>
    </span>
  );
}

export function AppFooter() {
  return (
    <footer className={styles.footerWrap}>
      <div className={styles.footer}>
        <div className={styles.footerBrand}>
          <p className={styles.footerTitle}>IELTS Water</p>
          <p className={styles.footerCopy}>
            Nền tảng luyện IELTS giúp bạn hiểu vì sao mình sai, không chỉ chấm
            đúng/sai.
          </p>
        </div>

        <div className={styles.footerColumn}>
          <p className={styles.footerColumnTitle}>Kỹ năng</p>
          <div className={styles.footerLinks}>
            {skillDestinations.map((destination) => (
              <FooterDestination key={destination.id} destination={destination} />
            ))}
          </div>
        </div>

        <div className={styles.footerColumn}>
          <p className={styles.footerColumnTitle}>Công cụ học tập</p>
          <div className={styles.footerLinks}>
            {learningToolDestinations.map((destination) => (
              <FooterDestination key={destination.id} destination={destination} />
            ))}
          </div>
        </div>

        {/* DOC-06. The footer is where people look for these, and a privacy
            notice nobody can find is one that does not do its job. */}
        <div className={styles.footerColumn}>
          <p className={styles.footerColumnTitle}>Thông tin</p>
          <div className={styles.footerLinks}>
            <Link href="/privacy">Quyền riêng tư</Link>
            <Link href="/terms">Điều khoản sử dụng</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
