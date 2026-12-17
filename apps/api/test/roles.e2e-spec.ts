import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Test } from "@nestjs/testing";
import { Controller, Get, UseGuards, type INestApplication } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import request from "supertest";
import { readFileSync, readdirSync } from "node:fs";
import { join, sep } from "node:path";
import { AppModule } from "../src/app.module";
import { AuthModule } from "../src/auth/auth.module";
import { HttpExceptionFilter } from "../src/common/filters/http-exception.filter";
import { AUTHENTICATED_USER_PROVIDER, AuthenticatedUserGuard } from "../src/auth/current-user";
import { Roles } from "../src/auth/roles.decorator";
import type { UserRole } from "../src/generated/prisma/enums";

// ACC-09's guard, proved against routes that exist only here.
//
// No teacher or admin endpoint is shipped by this task — TCH-01 and ADM-01
// are its first real consumers — so the routes below are declared in the test
// module and nowhere else. Testing a guard needs a route to guard; it does
// not need that route in the product, and adding one "to have something to
// protect" would be a fake endpoint in the bundle forever.

let resolvedUser: { id: string; role: UserRole } | null = null;

function sourceFiles(dir: string): string[] {
  const found: string[] = [];

  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...sourceFiles(path));
    else if (entry.name.endsWith(".ts")) found.push(path);
  }

  return found;
}

@Controller("test-roles")
@UseGuards(AuthenticatedUserGuard)
class RoleFixtureController {
  @Get("open")
  open() {
    return { reached: "open" };
  }

  @Get("teacher")
  @Roles("TEACHER")
  teacher() {
    return { reached: "teacher" };
  }

  @Get("staff")
  @Roles("TEACHER", "ADMIN")
  staff() {
    return { reached: "staff" };
  }
}

// A route carrying @Roles but NOT AuthenticatedUserGuard — the wiring mistake
// the guard has to fail closed on.
@Controller("test-roles-unguarded")
class UnguardedRoleFixtureController {
  @Get("admin")
  @Roles("ADMIN")
  admin() {
    return { reached: "admin" };
  }
}

describe("Role authorization (ACC-09)", () => {
  let app: INestApplication;
  const originalDatabaseUrl = process.env.DATABASE_URL;

  beforeAll(async () => {
    process.env.DATABASE_URL = "postgresql://ielts_water:ielts_water_dev@localhost:1/ielts_water";

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule, AuthModule],
      controllers: [RoleFixtureController, UnguardedRoleFixtureController],
    })
      .overrideProvider(AUTHENTICATED_USER_PROVIDER)
      .useValue({ resolve: () => Promise.resolve(resolvedUser) })
      .compile();

    app = moduleRef.createNestApplication<NestExpressApplication>();
    app.setGlobalPrefix("/api/v1");
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    if (originalDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalDatabaseUrl;
  });

  const as = (role: UserRole | null) => {
    resolvedUser = role ? { id: "0192f3a4-0000-7000-8000-000000000001", role } : null;
  };

  describe("a route with no @Roles", () => {
    it("is reachable by a LEARNER — the guard has no opinion without the decorator", async () => {
      as("LEARNER");
      await request(app.getHttpServer()).get("/api/v1/test-roles/open").expect(200);
    });

    it("is still closed to an unauthenticated caller by AuthenticatedUserGuard", async () => {
      as(null);
      await request(app.getHttpServer()).get("/api/v1/test-roles/open").expect(401);
    });
  });

  describe("a route with @Roles", () => {
    it("refuses a LEARNER with 403 INSUFFICIENT_ROLE", async () => {
      as("LEARNER");
      const response = await request(app.getHttpServer()).get("/api/v1/test-roles/teacher");

      expect(response.status).toBe(403);
      expect(response.body).toEqual({
        error: { code: "INSUFFICIENT_ROLE", message: expect.any(String) },
      });
    });

    it("admits the named role", async () => {
      as("TEACHER");
      await request(app.getHttpServer()).get("/api/v1/test-roles/teacher").expect(200);
    });

    it("does not admit ADMIN to a TEACHER-only route — roles are a list, not a ladder", async () => {
      // Deliberate: ADMIN is not defined as "TEACHER plus more". A route that
      // wants both says so, and one that means "staff" is written that way
      // rather than relying on an implied hierarchy nobody wrote down.
      as("ADMIN");
      await request(app.getHttpServer()).get("/api/v1/test-roles/teacher").expect(403);
    });

    it("admits every role a route lists", async () => {
      for (const role of ["TEACHER", "ADMIN"] as const) {
        as(role);
        await request(app.getHttpServer()).get("/api/v1/test-roles/staff").expect(200);
      }
      as("LEARNER");
      await request(app.getHttpServer()).get("/api/v1/test-roles/staff").expect(403);
    });

    it("answers 401, not 403, when the caller is unauthenticated", async () => {
      // The caller is told what to fix: sign in, rather than "you are the
      // wrong kind of person" when they are nobody yet.
      as(null);
      const response = await request(app.getHttpServer()).get("/api/v1/test-roles/teacher");
      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe("UNAUTHENTICATED");
    });
  });

  describe("the wiring mistake", () => {
    it("still enforces @Roles on a route that forgot AuthenticatedUserGuard", async () => {
      // The guard resolves identity itself rather than trusting another guard
      // to have run first, so this route is gated anyway — it does not fall
      // through to "no user, so there is no role to check".
      as("ADMIN");
      await request(app.getHttpServer()).get("/api/v1/test-roles-unguarded/admin").expect(200);

      as("LEARNER");
      const refused = await request(app.getHttpServer()).get("/api/v1/test-roles-unguarded/admin");
      expect(refused.status).toBe(403);
      expect(refused.body.error.code).toBe("INSUFFICIENT_ROLE");

      as(null);
      await request(app.getHttpServer()).get("/api/v1/test-roles-unguarded/admin").expect(401);
    });
  });

  describe("roles are changed in exactly one place", () => {
    it("registration cannot set a role", async () => {
      // ACC-01 asserts this too; repeated here because it is a property of
      // the authorization model, not of the registration form, and it is the
      // kind of thing a later convenience change removes without noticing.
      as(null);
      const response = await request(app.getHttpServer())
        .post("/api/v1/auth/register")
        .send({ email: "x@example.invalid", password: "a-long-enough-password", role: "ADMIN", acceptTerms: true });

      expect(response.status).toBe(400);
      expect(response.body.error.details.fields.role).toBe("UNKNOWN_FIELD");
    });

    it("only the ADM-01 admin service writes User.role", () => {
      // A structural assertion, because the control here is an *absence* (of
      // any second writer) and there is no request that can demonstrate one.
      // ADM-01 deliberately added the one writer — its rules (not self, not the
      // last admin, audited) are tested in admin.e2e-spec.ts — so this now
      // pins the allowlist: a new role write anywhere else fails here.
      const offenders: string[] = [];

      for (const file of sourceFiles(join(process.cwd(), "src"))) {
        // Prisma's generated client naturally contains role field plumbing.
        if (file.includes(`${sep}generated${sep}`)) continue;
        // Offline CLI tools (demo seeding) create demo accounts with roles; they are not reachable from a request.
        if (file.includes(`${sep}scripts${sep}`)) continue;

        const source = readFileSync(file, "utf8");
        // A role assignment inside a Prisma write: `data: { … role: … }`.
        // Matched loosely on purpose — a false positive here is a prompt to
        // look, which is the right failure direction for this check.
        // Covers `data: { role: x }`, the shorthand `data: { role }` and `data: { a, role, b }`. Limits (written down in the ADM-01 doc): a write built elsewhere and passed as `data`, a spread, or a nested object before `role` in the same block is not seen.
        if (/data\s*:\s*{[^}]*\brole\s*[:,}]/.test(source) && /user\.(update|create|upsert|updateMany)/.test(source)) {
          offenders.push(file);
        }
      }

      expect(offenders.map((file) => file.split(sep).slice(-2).join("/"))).toEqual(["admin/admin-users.service.ts"]);
    });
  });
});
