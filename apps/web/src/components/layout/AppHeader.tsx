import Link from "next/link";
import styles from "../../styles/site.module.css";

const navItems = [
  { label: "Reading", href: "/reading" },
  { label: "Listening", href: "/listening" },
  { label: "Vault", href: "/vault" },
  { label: "Progress", href: "/dashboard" },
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
              Teacher-powered IELTS Platform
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
            Sign in
          </Link>
        </div>
      </nav>
    </header>
  );
}