// PLAN-01b — which pages a learner may open before the entry test is done.
// Pure so it can be verified without a browser (scripts/verify-placement.ts).

const ALLOWED_WHILE_GATED = [
  "/placement",
  "/login",
  "/register",
  "/verify-email",
  "/forgot-password",
  "/reset-password",
  "/logout",
  "/terms",
  "/privacy",
  "/ai-policy",
  "/appeal",
  "/account",
  "/settings",
];

export function isAllowedWhileGated(pathname: string | null): boolean {
  if (!pathname) return false;
  return ALLOWED_WHILE_GATED.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

/** True when the signed-in account must be sent to /placement from this path. */
export function shouldRedirectToPlacement(account: { role: string; placementRequired?: boolean }, pathname: string | null): boolean {
  return account.role === "LEARNER" && account.placementRequired === true && !isAllowedWhileGated(pathname);
}
