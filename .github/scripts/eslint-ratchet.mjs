// DEP-03 — ESLint ratchet.
//
// Runs ESLint for one application and compares its error count against the
// baseline in .github/eslint-baseline.json.
//
//   actual >  baseline  -> fail: this change introduced new errors
//   actual <  baseline  -> fail: errors were fixed, lower the baseline
//   actual == baseline  -> pass
//
// Why a ratchet rather than a plain clean-lint gate: main currently carries
// pre-existing errors that belong to the Reading lane. Blocking on zero would
// mean DEP-03 could not land until someone else's cleanup did, and making lint
// merely advisory would mean nobody ever reads it. A ratchet blocks regressions
// today and converts to a clean-lint gate the moment the baseline reaches 0.
//
// Usage: node .github/scripts/eslint-ratchet.mjs <appDir>   e.g. apps/web

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const appDir = process.argv[2];

if (!appDir) {
  console.error("Usage: node .github/scripts/eslint-ratchet.mjs <appDir>");
  process.exit(2);
}

const repoRoot = resolve(import.meta.dirname, "..", "..");
const baselinePath = resolve(repoRoot, ".github", "eslint-baseline.json");

const baselineFile = JSON.parse(readFileSync(baselinePath, "utf8"));
const appBaseline = baselineFile.apps?.[appDir];

if (!appBaseline) {
  console.error(
    `No baseline for "${appDir}" in .github/eslint-baseline.json.\n` +
      `Add one (start at the app's current error count) before wiring it into CI.`,
  );
  process.exit(2);
}

const maxErrors = appBaseline.maxErrors;

// Invoke ESLint's JS entry point with the current Node binary rather than going
// through `npx`. On Windows the npm shims are .cmd files, which Node refuses to
// spawn without a shell (EINVAL) — this keeps the script identical on a
// developer's Windows machine and on the Ubuntu runner.
const appPath = resolve(repoRoot, appDir);
// Under the npm workspace root (BE-01 Stage 1), a shared devDependency like
// ESLint hoists to the root node_modules rather than staying nested under
// the app — there is no more apps/web/node_modules/eslint to find.
const eslintBin = resolve(repoRoot, "node_modules", "eslint", "bin", "eslint.js");

if (!existsSync(eslintBin)) {
  console.error(
    `ESLint is not installed at the workspace root. Run \`npm ci\` there before this script.`,
  );
  process.exit(2);
}

// ESLint exits non-zero whenever it reports an error, which is the normal case
// here — so the exit code is not the signal. The JSON report is. Only a missing
// or unparseable report means ESLint itself failed.
let report;
try {
  const stdout = execFileSync(
    process.execPath,
    [eslintBin, "src", "-f", "json"],
    {
      cwd: appPath,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      stdio: ["ignore", "pipe", "inherit"],
    },
  );
  report = JSON.parse(stdout);
} catch (error) {
  // execFileSync throws on a non-zero exit; the report is still on stdout.
  const stdout = error.stdout?.toString() ?? "";
  try {
    report = JSON.parse(stdout);
  } catch {
    console.error(`ESLint did not produce a JSON report for ${appDir}.`);
    console.error(error.message);
    process.exit(2);
  }
}

const errors = report.reduce((total, file) => total + file.errorCount, 0);
const warnings = report.reduce((total, file) => total + file.warningCount, 0);
const offenders = report
  .filter((file) => file.errorCount > 0)
  .map((file) => ({
    file: file.filePath.slice(repoRoot.length + 1),
    errors: file.errorCount,
  }));

console.log(`${appDir}: ${errors} error(s), ${warnings} warning(s)`);
console.log(`${appDir}: baseline allows ${maxErrors} error(s)`);

if (offenders.length > 0) {
  console.log("\nFiles with errors:");
  for (const { file, errors: count } of offenders) {
    console.log(`  ${count}  ${file}`);
  }
}

if (errors > maxErrors) {
  console.error(
    `\nFAIL: ${errors} error(s) exceeds the baseline of ${maxErrors}.\n` +
      `This change introduced ${errors - maxErrors} new ESLint error(s). Fix them —\n` +
      `do not raise the baseline. The baseline only ever goes down.`,
  );
  process.exit(1);
}

if (errors < maxErrors) {
  console.error(
    `\nFAIL: ${errors} error(s) is below the baseline of ${maxErrors}.\n` +
      `Errors were fixed — lower "apps.${appDir}.maxErrors" to ${errors} in\n` +
      `.github/eslint-baseline.json so the ratchet keeps holding the new floor.`,
  );
  process.exit(1);
}

console.log("\nOK: error count matches the baseline.");
