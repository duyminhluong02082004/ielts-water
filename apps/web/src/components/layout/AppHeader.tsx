import Link from "next/link";
import styles from "../../styles/site.module.css";

const navItems = [
  { label: "Reading (Đọc)", href: "/reading" },
  { label: "Listening (Nghe)", href: "/listening" },
  { label: "Kho Từ Vựng", href: "/vault" },
  { label: "Tiến Độ Học", href: "/dashboard" },
];

export function AppHeader() {
  return (
    <header className={styles.headerWrap}>
      <nav className={styles.header}>
        <Link href="/" className={styles.brand}>
          <div className={styles.logo}>W</div>

          <div>
            <p className={styles.brandKicker}>IELTS Water</p>
            <h1 className={styles.brandTitle}>
              Hệ sinh thái Học IELTS Nâng cao
            </h1>
          </div>
        </Link>

        <div className={styles.nav}>
          {navItems.map((item) => (
            <Link key={item.href} className={styles.navLink} href={item.href}>
              {item.label}
            </Link>
          ))}

          <Link className={styles.signIn} href="/login">
            Đăng nhập
          </Link>
        </div>
      </nav>
    </header>
  );
}