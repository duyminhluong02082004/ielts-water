import styles from "../../styles/site.module.css";
import { ProductShell } from "../layout/ProductShell";
import { HomeHero } from "./HomeHero";
import { HomeFeatureCard } from "./HomeFeatureCard";
import { HomeLearningFlow } from "./HomeLearningFlow";
import { skillCards } from "./home.constants";

export function HomePage() {
  return (
    <ProductShell>
      <div className={styles.page}>
        <section className={styles.container}>
          <HomeHero />

          <section className={styles.cardGrid}>
            {skillCards.map((card) => (
              <HomeFeatureCard key={card.title} {...card} />
            ))}
          </section>

          <HomeLearningFlow />
        </section>
      </div>
    </ProductShell>
  );
}