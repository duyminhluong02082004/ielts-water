// Reading — Teacher Readiness presentation-gate hardening.
//
// The Teacher Readiness panel (ReadingStudyPage.tsx) previously rendered
// for ANY visitor who appended ?teacher=1 or ?debug=readiness — a query
// string, never an authorization check. ACC-09 documented this
// (docs/architecture/acc-09-role-authorization.md §5.1) but deliberately
// left it unfixed, out of that task's own backend scope, with the exact
// fix written out for whoever in the Reading lane picked it up.
//
// This is PRESENTATION GATING ONLY. The underlying lesson object (and the
// readiness/authoring metadata this panel derives from it) is already
// serialized to every visitor's client bundle regardless of this check —
// see the ACC-09 review's own §6/§7 for why, and why that is unrelated to
// this task (no server-side data-delivery change is in scope here).
//
// Exported as a small, dependency-light pure function — not a new auth
// abstraction — specifically so its full 4-account × 3-query-value matrix
// can be verified directly, the same way this codebase already extracts
// pure logic elsewhere (see manualSelectionOffsets.ts) rather than
// duplicating it inside a test.
export function canShowTeacherReadinessPreview({
  accountStatus,
  accountRole,
  teacherParam,
  debugParam,
}: {
  /** The exact three states AccountProvider's AccountState carries —
   * "loading" (session not yet resolved) is deliberately treated the same
   * as "signed-out" here: the panel must never flash visible before
   * account resolution completes. */
  accountStatus: "loading" | "signed-out" | "signed-in";
  /** Only meaningful when accountStatus is "signed-in" — null otherwise.
   * Matches Account.role from lib/api/authClient.ts exactly, so a caller
   * passes the real value through with no re-derivation. */
  accountRole: "LEARNER" | "TEACHER" | "ADMIN" | null;
  /** The raw ?teacher query value, exactly as read today (undefined when
   * absent, or an arbitrary string a visitor could type). */
  teacherParam: string | undefined;
  /** The raw ?debug query value, same contract as teacherParam. */
  debugParam: string | undefined;
}): boolean {
  const isAuthorizedTeacherAccount =
    accountStatus === "signed-in" && (accountRole === "TEACHER" || accountRole === "ADMIN");

  // The query parameter stays a required, explicit opt-in even for an
  // authorized account — a teacher reading a lesson as a learner is not
  // shown authoring chrome they did not ask for (ACC-09 doc §5.1).
  const isTeacherPreviewRequested = teacherParam === "1" || debugParam === "readiness";

  return isAuthorizedTeacherAccount && isTeacherPreviewRequested;
}
