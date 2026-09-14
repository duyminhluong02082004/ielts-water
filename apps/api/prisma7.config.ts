import "dotenv/config";
import { defineConfig, env } from "prisma/config";

// Stage 5: real datasource configuration. `env()` reads DATABASE_URL from
// process.env (populated here via dotenv, since the Prisma CLI runs outside
// Nest's own ConfigModule) and throws PrismaConfigEnvError if it's missing —
// the same "fail clearly, no silent default" contract the Zod env schema
// enforces for the running application.
export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: {
    url: env("DATABASE_URL"),
  },
});
