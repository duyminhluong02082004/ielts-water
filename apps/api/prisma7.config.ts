import { defineConfig } from "prisma/config";

// Stage 4 scope: schema path and generator foundation only. No `datasource`
// entry here — Prisma's own PrismaConfig type marks it "optional for most
// cases, but required for migration / introspection commands" only, and
// `prisma generate`/`validate` run correctly without one. A real
// DATABASE_URL and connection wiring belong to Stage 5.
export default defineConfig({
  schema: "prisma/schema.prisma",
});
