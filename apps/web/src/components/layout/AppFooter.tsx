import Link from "next/link";
import styles from "./AppFooter.module.css";
import { skillDestinations, learningToolDestinations, communityDestinations } from "../home/destinations.constants";

// Same destination config as the header/Homepage — a live destination
// renders as a real link, a Coming Soon one as plain informational text.
// No About/Contact columns invented just to fill space; the legal links
// (DOC-06) sit in the bottom bar, where people look for them.
function FooterDestination({ destination }: { destination: (typeof skillDestinations)[number] }) {
  if (destination.status === "available" && destination.href) {
    return (
      <Link href={destination.href} className={styles.link}>
        {destination.label}
      </Link>
    );
  }
  return (
    <span className={styles.comingSoon}>
      {destination.label} <span>· Sắp ra mắt</span>
    </span>
  );
}

export function AppFooter() {
  return (
    <footer className={styles.wrap}>
      <div className={styles.inner}>
        <div className={styles.columns}>
          <div className={styles.brand}>
            <p className={styles.brandName}>
              <span className={styles.logo} aria-hidden="true">
                W
              </span>
              IELTS Water
            </p>
            <p className={styles.description}>Nền tảng luyện IELTS giúp bạn hiểu vì sao mình sai, không chỉ chấm đúng/sai.</p>
          </div>

          <nav className={styles.column} aria-label="Kỹ năng">
            <p className={styles.heading}>Kỹ năng</p>
            {skillDestinations.map((destination) => (
              <FooterDestination key={destination.id} destination={destination} />
            ))}
          </nav>

          <nav className={styles.column} aria-label="Công cụ học tập">
            <p className={styles.heading}>Công cụ học tập</p>
            {learningToolDestinations.map((destination) => (
              <FooterDestination key={destination.id} destination={destination} />
            ))}
          </nav>

          <nav className={styles.column} aria-label="Cộng đồng">
            <p className={styles.heading}>Cộng đồng</p>
            {communityDestinations.map((destination) => (
              <FooterDestination key={destination.id} destination={destination} />
            ))}
          </nav>
        </div>

        <div className={styles.bottom}>
          <p className={styles.copyright}>© {new Date().getFullYear()} IELTS Water</p>
          <nav className={styles.legal} aria-label="Thông tin">
            <Link href="/privacy" className={styles.legalLink}>
              Quyền riêng tư
            </Link>
            <Link href="/terms" className={styles.legalLink}>
              Điều khoản sử dụng
            </Link>
            <Link href="/ai-policy" className={styles.legalLink}>
              Chính sách AI
            </Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}
