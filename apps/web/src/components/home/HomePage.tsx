import styles from "../../styles/site.module.css";
import { ProductShell } from "../layout/ProductShell";
import { HomeAdaptiveTop } from "./HomeAdaptiveTop";
import { HomeFeatureCard } from "./HomeFeatureCard";
import { HomeLearningFlow } from "./HomeLearningFlow";
import { comingSoonNote, skillCards } from "./home.constants";

export function HomePage() {
  return (
    <ProductShell>
      <div className={styles.page}>
        <section className={styles.container}>
          <HomeAdaptiveTop />

          <section className={styles.cardGrid}>
            {skillCards.map((card) => (
              <HomeFeatureCard key={card.title} {...card} />
            ))}
          </section>

          <p className={styles.comingSoonNote}>{comingSoonNote}</p>

          <HomeLearningFlow />
        </section>
      </div>
    </ProductShell>
  );
}