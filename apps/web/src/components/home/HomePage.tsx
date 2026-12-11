import styles from "../../styles/site.module.css";
import { ProductShell } from "../layout/ProductShell";
import { HomeContinueLearningStrip } from "./HomeContinueLearningStrip";
import { HomeStreakCard } from "./HomeStreakCard";
import { PlacementBanner } from "../placement/PlacementEntry";
import { WeeklyPlanCard } from "../plan/WeeklyPlanCard";
import { HomeSectionNav } from "./HomeSectionNav";
import { HomeHero } from "./HomeHero";
import { HomeValueProposition } from "./HomeValueProposition";
import { HomeSkillsSection } from "./HomeSkillsSection";
import { HomeLearningToolsSection } from "./HomeLearningToolsSection";
import { HomeLearningJourney } from "./HomeLearningJourney";

// Four full-bleed bands with alternating surfaces — Hero (tinted) →
// Value Proposition (plain) → Skills/Tools (muted) → Journey (plain)
// — each holding an inner max-width container. Continue Learning and
// the section navigator both render outside the band flow on
// purpose: both are `position: fixed` (right and left gutters
// respectively), so they need to sit alongside the bands, not nested
// inside one of them. HomeValueProposition doesn't get its own
// section id/nav stop - it's a short bridge between Hero and Skills,
// not one of the four major destinations the navigator moves between.
export function HomePage() {
  return (
    <ProductShell>
      <HomeSectionNav />

      <div id="hero" className={styles.bandHero}>
        <div className={styles.container}>
          <HomeContinueLearningStrip />
          <HomeHero />
          <PlacementBanner />
          <WeeklyPlanCard />
          <HomeStreakCard />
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
