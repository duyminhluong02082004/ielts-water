import styles from "../../styles/site.module.css";
import { ProductShell } from "../layout/ProductShell";
import { HomeContinueLearningStrip } from "./HomeContinueLearningStrip";
import { HomeHero } from "./HomeHero";
import { HomeValueProposition } from "./HomeValueProposition";
import { HomeSkillsSection } from "./HomeSkillsSection";
import { HomeLearningToolsSection } from "./HomeLearningToolsSection";
import { HomeLearningJourney } from "./HomeLearningJourney";

// Four full-bleed bands with alternating surfaces — Hero (tinted) →
// Value Proposition (plain) → Skills/Tools (muted) → Journey (plain)
// — each holding an inner max-width container. Continue Learning
// renders outside the band flow on purpose: its wide-desktop rail is
// `position: fixed`, so it needs to sit alongside the bands, not
// nested inside one of them.
export function HomePage() {
  return (
    <ProductShell>
      <div className={styles.bandHero}>
        <div className={styles.container}>
          <HomeContinueLearningStrip />
          <HomeHero />
        </div>
      </div>

      <div className={styles.bandPillars}>
        <div className={styles.container}>
          <HomeValueProposition />
        </div>
      </div>

      <div className={styles.bandSkills}>
        <div className={styles.container}>
          <HomeSkillsSection />
          <HomeLearningToolsSection />
        </div>
      </div>

      <div className={styles.bandJourney}>
        <div className={styles.container}>
          <HomeLearningJourney />
        </div>
      </div>
    </ProductShell>
  );
}
