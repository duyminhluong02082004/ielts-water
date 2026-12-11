"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getMyPlan, getPlans, type AiFeature, type MyPlan, type PremiumPlans } from "../../lib/api/premiumClient";
import { limitMessage } from "../../lib/premium/premiumLabels";
import styles from "./UpgradePrompt.module.css";

/**
 * Under an AI feature that has just said "daily limit". It asks the server who the learner is and shows the upgrade
 * offer to a FREE learner only: a Premium learner or a staff member sees nothing here (the feature's own "come back
 * tomorrow" line already tells them), and so does anyone whose plan could not be read.
 */
export function UpgradePrompt({ feature }: { feature: AiFeature }) {
  const [state, setState] = useState<{ plans: PremiumPlans; mine: MyPlan } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([getPlans(), getMyPlan()]).then(([plans, mine]) => {
      if (!cancelled && plans.ok && mine.ok) setState({ plans: plans.data, mine: mine.data });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!state || state.mine.tier !== "FREE") return null;
  const message = limitMessage(feature, "FREE", state.plans.caps, state.plans.plan);
  if (!message.cta) return null;
  return (
    <div className={styles.box} role="note">
      <p className={styles.text}>{message.text}</p>
      <Link href="/premium" className={styles.cta}>
        {message.cta}
      </Link>
    </div>
  );
}
