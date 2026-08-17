import styles from "../../styles/site.module.css";
import { ProductShell } from "../layout/ProductShell";
import { HomeContinueLearningStrip } from "./HomeContinueLearningStrip";
import { HomeHero } from "./HomeHero";
import { HomeSkillsSection } from "./HomeSkillsSection";
import { HomeLearningToolsSection } from "./HomeLearningToolsSection";
import { HomeLearningJourney } from "./HomeLearningJourney";

// Three full-bleed bands with alternating surfaces, each holding an
// inner max-width container — this is what gives the page rhythm on
// wide desktop screens instead of one narrow column floating in a
// sea of unused space. The Hero band always renders regardless of
// learner state; Continue Learning is strictly additive above it.
export function HomePage() {
  return (
    <ProductShell>
      <div className={styles.bandHero}>
        <div className={styles.container}>
          <HomeContinueLearningStrip />
          <HomeHero />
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
