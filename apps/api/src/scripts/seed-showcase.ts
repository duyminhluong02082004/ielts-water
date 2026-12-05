import { config as loadEnvFile } from "dotenv";
import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { S3CompatibleStorageService } from "../storage/s3-compatible-storage.service";
import { validateStorageEnv } from "../storage/storage.env";
import { describeEndpoint } from "./demo-guards";
import { describeSummary, seedShowcase } from "./showcase-seed";
import { ShowcaseGuardError, resolveShowcaseTarget } from "./showcase-guards";

/**
 * SEED-01 — `npm run seed:showcase`: makes the shared demo database look used (demo learners who posted in the
 * community and played Arena, three approved demo tutors). Additive and idempotent: it never deletes or changes a
 * row that is not its own, and a second run adds nothing. See docs/demo/README.md.
 *
 * Needs SHOWCASE_DATABASE_URL (localhost, database ielts_water_shared or ielts_water_demo, nothing else is accepted)
 * and DEMO_PASSWORD (the password of the demo accounts). Avatars go to the MinIO configured by STORAGE_DRIVER and
 * S3_* in apps/api/.env. It does not read DATABASE_URL.
 */

function fail(message: string): never {
  console.error(`seed:showcase FAILED — ${message}`);
  process.exit(1);
}

async function main(): Promise<void> {
  loadEnvFile(); // apps/api/.env for the S3_* settings, when present; never overrides what is already set

  let target;
  try {
    target = resolveShowcaseTarget(process.env);
  } catch (error) {
    if (error instanceof ShowcaseGuardError) fail(error.message);
    throw error;
  }

  const availability = validateStorageEnv(process.env);
  if (!availability.configured) fail("File storage is not configured (STORAGE_DRIVER and S3_* in apps/api/.env). Tutors are only listed with a profile picture, so the seed needs MinIO.");
  const storage = new S3CompatibleStorageService(availability.config);
  try {
    const key = `showcase-probe/${randomUUID()}.txt`;
    await storage.put(key, Buffer.from("probe"), "text/plain");
    await storage.delete(key);
  } catch (error) {
    fail(`MinIO is not reachable at ${describeEndpoint(availability.config.endpoint)} or the credentials or the bucket are wrong (${(error as Error).message}).`);
  }

  console.log(`seed:showcase — target ${target.databaseName} on ${target.host}`);
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: target.databaseUrl }) });
  try {
    const [{ current_database: database }] = await prisma.$queryRaw<{ current_database: string }[]>`SELECT current_database()`;
    if (database !== target.databaseName) fail(`Connected to "${database}", not "${target.databaseName}". Nothing was changed.`);
    const summary = await seedShowcase({ prisma, storage, password: target.password, bookableTutors: process.env.SHOWCASE_BOOKABLE_TUTORS === "1", log: (message) => console.log(message) });
    console.log("");
    for (const line of describeSummary(summary)) console.log(line);
  } finally {
    await prisma.$disconnect();
  }
  console.log("seed:showcase OK");
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message.trim() : String(error);
  console.error(`seed:showcase FAILED — ${message}`);
  process.exitCode = 1;
});
