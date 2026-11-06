import { config as loadEnvFile } from "dotenv";
import { DemoGuardError, applyDemoEnv, resolveDemoTarget, type DemoTarget } from "./demo-guards";

/**
 * QA-06 — must be the FIRST import of demo-setup.ts. Nest's ConfigModule reads
 * its configuration while app.module.ts is being imported, so the guards have
 * to run, and DATABASE_URL has to point at the demo database, before anything
 * that pulls in the app module.
 */

loadEnvFile(); // apps/api/.env, when present; never overrides what is already set

let target: DemoTarget;
try {
  target = resolveDemoTarget(process.env);
} catch (error) {
  if (error instanceof DemoGuardError) {
    console.error(`demo:setup FAILED — ${error.message}`);
    process.exit(1);
  }
  throw error;
}

applyDemoEnv(process.env, target);

export const demoTarget: DemoTarget = target;
