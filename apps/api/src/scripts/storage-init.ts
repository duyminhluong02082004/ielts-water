import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { CreateBucketCommand, HeadBucketCommand } from "@aws-sdk/client-s3";
import { AppModule } from "../app.module";
import { validateStorageEnv } from "../storage/storage.env";
import { createS3Client } from "../storage/s3-compatible-storage.service";

/**
 * Creates the configured bucket if it does not exist yet — a one-time setup
 * step for a fresh local MinIO. Idempotent: an existing bucket is left alone.
 *
 * Not part of StorageService on purpose: application code stores and reads
 * objects, it never creates buckets. In production the Cloudflare R2 bucket
 * is created once in the dashboard, and its API token is scoped to object
 * read/write only, so this script is not expected to run there.
 *
 * Usage: npm run storage:init
 */

async function main(): Promise<void> {
  // Bootstrapped like the seed scripts so .env is loaded exactly the way the
  // API itself loads it.
  const app = await NestFactory.createApplicationContext(AppModule, { logger: false });

  try {
    const availability = validateStorageEnv(process.env);
    if (!availability.configured) {
      throw new Error("STORAGE_DRIVER is not set — nothing to initialise.");
    }

    const { config } = availability;
    const client = createS3Client(config);

    try {
      await client.send(new HeadBucketCommand({ Bucket: config.bucket }));
      console.log(`storage:init OK — bucket "${config.bucket}" already exists at ${config.endpoint}.`);
    } catch (error: unknown) {
      if (!isNotFound(error)) throw error;
      await client.send(new CreateBucketCommand({ Bucket: config.bucket }));
      console.log(`storage:init OK — created bucket "${config.bucket}" at ${config.endpoint}.`);
    }
  } finally {
    await app.close();
  }
}

function isNotFound(error: unknown): boolean {
  const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
  const name = (error as { name?: string }).name;
  return status === 404 || name === "NotFound" || name === "NoSuchBucket";
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message.trim() : String(error);
  console.error(`storage:init FAILED — ${message}`);
  process.exitCode = 1;
});
