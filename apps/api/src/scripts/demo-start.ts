import { config as loadEnvFile } from "dotenv";
import { DEMO_DATABASE_NAME, DemoGuardError, applyDemoEnv, describeEndpoint, resolveDemoTarget } from "./demo-guards";
import { validateSmtpEnv } from "../messaging/smtp.env";

/**
 * QA-06 — starts the API for the demo: the same guards as demo:setup, the demo
 * database, console email (never real mail), optional email verification and
 * the mock identity provider (the payment provider stays as configured: payos or none). Then it hands over to dist/main.
 *
 * The one URL that drives both commands is DEMO_DATABASE_URL (default: the
 * local demo-postgres). Usage: npm run demo:start
 */

loadEnvFile(); // apps/api/.env, when present; never overrides what is already set

try {
  const target = resolveDemoTarget(process.env, { requirePassword: false });
  applyDemoEnv(process.env, target);
} catch (error) {
  if (error instanceof DemoGuardError) {
    console.error(`demo:start FAILED — ${error.message}`);
    process.exit(1);
  }
  throw error;
}

const storageOn = process.env.STORAGE_DRIVER?.trim();
const speechProvider = process.env.PRONUNCIATION_PROVIDER?.trim();
const aiProvider = process.env.AI_PROVIDER?.trim();
console.log("demo:start — active configuration");
console.log(`  database : ${DEMO_DATABASE_NAME} (localhost)`);
console.log(`  email    : ${validateSmtpEnv(process.env) === null ? "console (codes are printed in this log, nothing is sent)" : "SMTP (UNEXPECTED)"}`);
console.log(`  payments : ${process.env.PAYMENT_PROVIDER?.trim() || "none"}${process.env.PAYMENT_PROVIDER?.trim() === "payos" ? " (REAL money: payOS)" : " (paid bookings unavailable)"}`);
console.log(`  identity : ${process.env.IDENTITY_PROVIDER} (simulated)`);
console.log(`  storage  : ${storageOn ? `${storageOn} (${describeEndpoint(process.env.S3_ENDPOINT)}, bucket ${process.env.S3_BUCKET?.trim() || "not set"})` : "off (avatars and recordings unavailable)"}`);
console.log(`  speech   : ${speechProvider ? speechProvider : "off (no pronunciation scoring)"}`);
console.log(`  AI       : ${aiProvider ? aiProvider : "off (AI features report not available)"}`);

// Imported only now: Nest's ConfigModule reads the environment while app.module is loaded.
void import("../main");
