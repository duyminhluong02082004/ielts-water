"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { shouldRedirectToPlacement } from "../../lib/placement/placementGate";
import { useAccount } from "../auth/AccountProvider";

/**
 * PLAN-01b — the one place that enforces the mandatory entry test.
 *
 * A signed-in LEARNER whose account says `placementRequired` is sent to
 * /placement from every page except the account/legal/auth ones. Signed-out
 * visitors and staff are never touched. While the account is still loading the
 * page renders as usual (blanking every page for everyone would be worse than a
 * brief flash for the few gated learners); once we know the learner is gated
 * the content is replaced by an empty shell until the redirect lands.
 */
export function PlacementGate({ children }: { children: ReactNode }) {
  const { state } = useAccount();
  const pathname = usePathname();
  const router = useRouter();

  const gated = state.status === "signed-in" && shouldRedirectToPlacement(state.account, pathname);

  useEffect(() => {
    if (gated) router.replace("/placement");
  }, [gated, router]);

  if (gated) return <div aria-busy="true" style={{ minHeight: "100vh" }} />;
  return <>{children}</>;
}
