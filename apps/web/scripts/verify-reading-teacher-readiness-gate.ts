// Verifies Reading — Teacher Readiness presentation-gate hardening.
//
// Exercises the real canShowTeacherReadinessPreview helper directly
// (lib/reading-study/teacherReadinessAccess.ts) — never a duplicated
// reimplementation of its boolean logic — across the full account ×
// query-param matrix: anonymous / learner / teacher / admin, each against
// no flag / ?teacher=1 / ?debug=readiness, plus arbitrary/garbage query
// values and the unresolved "loading" account state.
//
//   cd apps/web && npm run verify:reading-teacher-readiness-gate
//
// This is presentation-gating logic only — no DOM/React dependency, no
// server call — so, unlike the DOM-offset or double-submit concerns in
// this codebase's other verifiers, there is nothing here that is
// structurally un-testable in Node; the full matrix is covered here.

import { canShowTeacherReadinessPreview } from "../src/lib/reading-study/teacherReadinessAccess";

let pass = 0;
let fail = 0;

function check(name: string, ok: boolean, detail = "") {
  if (ok) {
    pass += 1;
    console.log(`  ok    ${name}`);
  } else {
    fail += 1;
    console.log(`  FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

type AccountStatus = "loading" | "signed-out" | "signed-in";
type AccountRole = "LEARNER" | "TEACHER" | "ADMIN" | null;

function gate(
  accountStatus: AccountStatus,
  accountRole: AccountRole,
  teacherParam: string | undefined,
  debugParam: string | undefined,
): boolean {
  return canShowTeacherReadinessPreview({ accountStatus, accountRole, teacherParam, debugParam });
}

console.log("Group A — anonymous (signed-out)");
check("1: anonymous, no flag -> hidden", gate("signed-out", null, undefined, undefined) === false);
check("2: anonymous, teacher=1 -> hidden", gate("signed-out", null, "1", undefined) === false);
check("3: anonymous, debug=readiness -> hidden", gate("signed-out", null, undefined, "readiness") === false);

console.log("\nGroup B — learner (signed-in, LEARNER)");
check("4: learner, no flag -> hidden", gate("signed-in", "LEARNER", undefined, undefined) === false);
check("5: learner, teacher=1 -> hidden", gate("signed-in", "LEARNER", "1", undefined) === false);
check("6: learner, debug=readiness -> hidden", gate("signed-in", "LEARNER", undefined, "readiness") === false);

console.log("\nGroup C — teacher (signed-in, TEACHER)");
check("7: teacher, no flag -> hidden", gate("signed-in", "TEACHER", undefined, undefined) === false);
check("8: teacher, teacher=1 -> visible", gate("signed-in", "TEACHER", "1", undefined) === true);
check("9: teacher, debug=readiness -> visible", gate("signed-in", "TEACHER", undefined, "readiness") === true);

console.log("\nGroup D — admin (signed-in, ADMIN)");
check("10: admin, no flag -> hidden", gate("signed-in", "ADMIN", undefined, undefined) === false);
check("11: admin, teacher=1 -> visible", gate("signed-in", "ADMIN", "1", undefined) === true);
check("12: admin, debug=readiness -> visible", gate("signed-in", "ADMIN", undefined, "readiness") === true);

console.log("\nGroup E — arbitrary/garbage query values never enable it");
check(
  "13: teacher account, teacher=2 (arbitrary value) -> hidden",
  gate("signed-in", "TEACHER", "2", undefined) === false,
);
check(
  "14: teacher account, teacher=true -> hidden",
  gate("signed-in", "TEACHER", "true", undefined) === false,
);
check(
  "15: teacher account, debug=readiness-extra (arbitrary value) -> hidden",
  gate("signed-in", "TEACHER", undefined, "readiness-extra") === false,
);
check(
  "16: teacher account, debug=READINESS (wrong case) -> hidden",
  gate("signed-in", "TEACHER", undefined, "READINESS") === false,
);
check(
  "17: admin account, both params present but wrong values -> hidden",
  gate("signed-in", "ADMIN", "yes", "on") === false,
);

console.log("\nGroup F — unresolved (loading) account state never enables it");
check("18: loading, no flag -> hidden", gate("loading", null, undefined, undefined) === false);
check("19: loading, teacher=1 -> hidden", gate("loading", null, "1", undefined) === false);
check("20: loading, debug=readiness -> hidden", gate("loading", null, undefined, "readiness") === false);
// A loading state should never carry a resolved role in practice, but the
// gate must still refuse even if a caller somehow had one in hand — the
// account STATUS is the authority, never the presence of a role value.
check(
  "21: loading with a (hypothetically) present role -> still hidden",
  gate("loading", "TEACHER", "1", undefined) === false,
);

console.log("\nGroup G — the query param remains required even for an authorized account");
check(
  "22: teacher account, both params absent/empty-string -> hidden",
  gate("signed-in", "TEACHER", "", "") === false,
);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
