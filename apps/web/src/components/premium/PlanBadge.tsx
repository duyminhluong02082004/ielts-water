"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getMyPlan, type MyPlan } from "../../lib/api/premiumClient";
import { planStatusLine } from "../../lib/premium/premiumLabels";
import { useAccount } from "../auth/AccountProvider";
import styles from "./PlanBadge.module.css";

/** "Gói của bạn": the learner's plan and the way to change it. Renders nothing until the plan is known (no flash of the wrong plan). */
export function PlanBadge() {
  const { state } = useAccount();
  const accountId = state.status === "signed-in" ? state.account.id : null;
  const [plan, setPlan] = useState<MyPlan | null>(null);

  useEffect(() => {
    if (!accountId) return;
    let cancelled = false;
    void getMyPlan().then((result) => {
      if (!cancelled && result.ok) setPlan(result.data);
    });
    return () => {
      cancelled = true;
    };
  }, [accountId]);

  if (!accountId || !plan) return null;
  return (
    <section className={styles.box} aria-label="Gói của bạn">
      <div>
        <p className={styles.label}>Gói của bạn</p>
        <p className={`${styles.line} ${plan.tier === "FREE" ? "" : styles.premium}`}>{planStatusLine(plan)}</p>
      </div>
      {plan.tier === "STAFF" ? null : (
        <Link href="/premium" className={`${styles.link} ${plan.tier === "PREMIUM" ? styles.linkQuiet : ""}`}>
          {plan.tier === "PREMIUM" ? "Gia hạn" : "Nâng cấp Premium"}
        </Link>
      )}
    </section>
  );
}
