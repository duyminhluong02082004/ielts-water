import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "../app.module";
import { PrismaService } from "../prisma/prisma.service";

/**
 * Manual/local proof of the real connectivity chain:
 * .env -> Zod -> ConfigService -> PrismaPg -> generated PrismaClient -> PostgreSQL.
 *
 * Separate from the health endpoint and the default e2e suite on purpose —
 * this is the one place BE-01 Stage 5 intentionally requires a live database.
 *
 * Usage: npm run db:check
 */
async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: false,
  });

  try {
    const prisma = app.get(PrismaService);
    // Fixed literal query, no interpolation, no user input.
    await prisma.$queryRaw`SELECT 1`;
    console.log("db:check OK — SELECT 1 succeeded through Prisma.");
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  // PrismaClientKnownRequestError's useful detail (e.g. ECONNREFUSED) lives
  // on `.code`, not always in `.message` — surface both so a connection
  // failure is actually legible, not just an empty-looking message.
  const message = error instanceof Error ? error.message.trim() : String(error);
  const code =
    error && typeof error === "object" && "code" in error ? String(error.code) : undefined;
  console.error(`db:check FAILED${code ? ` [${code}]` : ""} — ${message}`);
  process.exitCode = 1;
});
