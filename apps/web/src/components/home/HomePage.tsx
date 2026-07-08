import styles from "../../styles/site.module.css";
import { AppHeader } from "../layout/AppHeader";
import { AppFooter } from "../layout/AppFooter";
import { HomeHero } from "./HomeHero";
import { HomeFeatureCard } from "./HomeFeatureCard";
import { HomeLearningFlow } from "./HomeLearningFlow";
import { skillCards } from "./home.constants";

export function HomePage() {
  return (
    <main className={styles.page}>
      <AppHeader />

      <section className={styles.container}>
        <HomeHero />

        <section className={styles.cardGrid}>
          {skillCards.map((card) => (
            <HomeFeatureCard key={card.title} {...card} />
          ))}
        </section>

        <HomeLearningFlow />
      </section>

      <AppFooter />
    </main>
  );
}