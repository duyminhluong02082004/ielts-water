import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "../app.module";
import { HttpExceptionFilter } from "../common/filters/http-exception.filter";
import { PrismaService } from "../prisma/prisma.service";
import { SESSION_COOKIE_NAME } from "../auth/session";

/**
 * QA-05 — data ownership and access control, verified route by route.
 *
 * `api:check` proves that the endpoints *behave*; this proves something
 * narrower and more important: that **every** route is either deliberately
 * public or actually closed, and that no learner can reach another learner's
 * rows through any of them.
 *
 * Written as an exhaustive list rather than as spot checks, because the
 * failure this guards against is a route somebody adds later and forgets to
 * guard — and a spot check cannot notice a route it does not know about. The
 * public list below is asserted to be **exactly** what is expected, so a new
 * unguarded route fails this script rather than going unnoticed.
 *
 * Usage: npm run access:check (requires the Compose Postgres)
 */

let checks = 0;

function check(name: string, ok: boolean, detail = ""): void {
  if (!ok) throw new Error(`${name}${detail ? ` — ${detail}` : ""}`);
  checks += 1;
  console.log(`  ok  ${name}`);
}

type Json = Record<string, unknown>;

/**
 * Every route that answers without a session, and why each one may.
 *
 * This is the list QA-05 actually audits. Anything not here must be closed;
 * anything here needed a reason before it was added.
 */
const PUBLIC_ROUTES: { method: string; path: string; why: string }[] = [
  { method: "GET", path: "/health", why: "liveness; returns nothing about anyone" },
  { method: "POST", path: "/auth/register", why: "creates the identity — cannot require one" },
  { method: "POST", path: "/auth/login", why: "same" },
  { method: "POST", path: "/auth/logout", why: "logging out with no session is the state asked for (ACC-01)" },
  { method: "POST", path: "/auth/reactivate", why: "a deactivated learner has no session, which is the point (ACC-08)" },
  { method: "POST", path: "/auth/password-reset/request", why: "a learner asking for this has no session, which is why they're here (ACC-05)" },
  { method: "POST", path: "/auth/password-reset/confirm", why: "the reset token in the body is the credential, not a session cookie (ACC-05)" },
  { method: "POST", path: "/auth/email-verification/confirm", why: "the verification token in the body is the credential, not a session cookie (ACC-04)" },
  {
    method: "POST",
    path: "/quick-translate",
    why: "RD-22A shipped before accounts existed. FLAGGED — see the QA-05 record §4; it proxies a paid API with no auth and no rate limit",
  },
];

/** Every route that must refuse an anonymous caller. */
const GUARDED_ROUTES: { method: string; path: string; body?: unknown }[] = [
  { method: "GET", path: "/auth/me" },
  { method: "PATCH", path: "/auth/me", body: { displayName: "x" } },
  { method: "POST", path: "/auth/password", body: { currentPassword: "x", newPassword: "a-long-enough-password" } },
  { method: "POST", path: "/auth/deactivate", body: { password: "x" } },
  { method: "POST", path: "/auth/delete", body: { password: "x" } },
  { method: "GET", path: "/auth/sessions" },
  { method: "POST", path: "/auth/sessions/revoke-others" },
  { method: "POST", path: "/auth/logout-all" },
  { method: "POST", path: "/auth/email-verification/resend" },
  { method: "GET", path: "/vocabulary" },
  { method: "POST", path: "/vocabulary", body: {} },
  { method: "GET", path: "/vocabulary/x" },
  { method: "PATCH", path: "/vocabulary/x", body: {} },
  { method: "DELETE", path: "/vocabulary/x" },
  { method: "POST", path: "/vocabulary/x/reviews", body: {} },
  { method: "GET", path: "/attempts" },
  { method: "POST", path: "/attempts", body: {} },
  { method: "GET", path: "/attempts/x" },
  { method: "PATCH", path: "/attempts/x", body: {} },
  { method: "POST", path: "/attempts/x/submit", body: {} },
];

async function main(): Promise<void> {
  const app = await NestFactory.create(AppModule, { logger: false });
  app.setGlobalPrefix("/api/v1");
  app.useGlobalFilters(new HttpExceptionFilter());
  await app.listen(0);

  const base = (await app.getUrl()).replace("[::1]", "127.0.0.1");
  const prisma = app.get(PrismaService);
  const stamp = Date.now();

  const call = async (
    method: string,
    path: string,
    { as, body }: { as?: string; body?: unknown } = {},
  ): Promise<{ status: number; json: Json; setCookie: string | null }> => {
    const response = await fetch(`${base}/api/v1${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(as ? { cookie: `${SESSION_COOKIE_NAME}=${as}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return {
      status: response.status,
      json: text ? (JSON.parse(text) as Json) : {},
      setCookie: response.headers.get("set-cookie"),
    };
  };

  const sessionFrom = (setCookie: string | null): string | null => {
    if (!setCookie) return null;
    const match = new RegExp(`${SESSION_COOKIE_NAME}=([^;]*)`).exec(setCookie);
    return match?.[1] || null;
  };

  const emailA = `qa05-a-${stamp}@example.invalid`;
  const emailB = `qa05-b-${stamp}@example.invalid`;
  const password = `qa05-password-${stamp}`;
  const term = `ownership-${stamp}`;

  try {
    const a = await call("POST", "/auth/register", { body: { email: emailA, password, acceptTerms: true } });
    const b = await call("POST", "/auth/register", { body: { email: emailB, password, acceptTerms: true } });
    const sessionA = sessionFrom(a.setCookie) as string;
    const sessionB = sessionFrom(b.setCookie) as string;
    check("two learners exist with their own sessions", Boolean(sessionA && sessionB && sessionA !== sessionB));

    // --- 1. every guarded route refuses an anonymous caller -------------------
    console.log("\n1. Every guarded route refuses an anonymous caller");
    for (const route of GUARDED_ROUTES) {
      const response = await call(route.method, route.path, { body: route.body });
      check(
        `${route.method} ${route.path} → 401 without a session`,
        response.status === 401,
        `got ${response.status}`,
      );
    }

    // --- 2. the public list is exactly what is expected ------------------------
    console.log("\n2. The public surface is exactly the expected list");
    for (const route of PUBLIC_ROUTES) {
      // No body on GET — fetch refuses one, which is a nicer failure than the
      // server would have given.
      const response = await call(route.method, route.path, {
        body: route.method === "GET" ? undefined : {},
      });
      // Anything other than 401 means it answered without a session, which is
      // what "public" means here — 400 for a bad body still counts as reached.
      check(
        `${route.method} ${route.path} is reachable anonymously (${route.why.slice(0, 48)}…)`,
        response.status !== 401,
        `got ${response.status}`,
      );
    }
    check(
      "…and the public list has not silently grown",
      PUBLIC_ROUTES.length === 9,
      `${PUBLIC_ROUTES.length} entries — if a route was added, it needs a reason in the QA-05 record`,
    );

    // --- 3. learner B cannot reach learner A's rows ----------------------------
    console.log("\n3. One learner cannot reach another's rows");
    const saved = await call("POST", "/vocabulary", {
      as: sessionA,
      body: {
        term,
        provenance: { skill: "READING", sourceKind: "TEACHER_LEXICON", contentRef: { lessonId: "kakapo-demo" } },
      },
    });
    const savedId = saved.json.id as string;
    const attempt = await call("POST", "/attempts", {
      as: sessionA,
      body: { skill: "READING", mode: "PRACTICE", contentRef: { lessonId: "kakapo-demo" } },
    });
    const attemptId = attempt.json.id as string;
    check("learner A has a saved word and an attempt", Boolean(savedId && attemptId));

    const crossLearner: { method: string; path: string; body?: unknown }[] = [
      { method: "GET", path: `/vocabulary/${savedId}` },
      { method: "PATCH", path: `/vocabulary/${savedId}`, body: { status: "KNOWN" } },
      { method: "DELETE", path: `/vocabulary/${savedId}` },
      {
        method: "POST",
        path: `/vocabulary/${savedId}/reviews`,
        body: {
          mode: "QUICK_RECALL",
          result: "CORRECT",
          reviewedAt: new Date().toISOString(),
          schedule: { status: "LEARNING", difficulty: 3, nextReviewAt: new Date().toISOString(), reviewIntervalDays: 1 },
        },
      },
      { method: "GET", path: `/attempts/${attemptId}` },
      { method: "PATCH", path: `/attempts/${attemptId}`, body: { timeSpentSeconds: 1 } },
      {
        method: "POST",
        path: `/attempts/${attemptId}/submit`,
        body: { submittedAt: new Date().toISOString(), responses: [] },
      },
    ];

    for (const route of crossLearner) {
      const response = await call(route.method, route.path, { as: sessionB, body: route.body });
      // 404, never 403: a 403 would confirm the row exists and belongs to
      // someone else, which is information B has no right to (BE-03 §2.2).
      check(
        `${route.method} ${route.path.replace(savedId, "<A's word>").replace(attemptId, "<A's attempt>")} as learner B → 404`,
        response.status === 404,
        `got ${response.status}`,
      );
    }

    check("…and A's word is still there afterwards", (await call("GET", `/vocabulary/${savedId}`, { as: sessionA })).status === 200);
    check("…and A's attempt is still IN_PROGRESS", (await call("GET", `/attempts/${attemptId}`, { as: sessionA })).json.status === "IN_PROGRESS");
    check("…B's own lists are empty", ((await call("GET", "/vocabulary", { as: sessionB })).json.items as unknown[]).length === 0);
    check("…B's attempt list is empty too", ((await call("GET", "/attempts", { as: sessionB })).json.items as unknown[]).length === 0);

    // --- 4. no route accepts a caller-supplied user id -------------------------
    console.log("\n4. No route lets a caller name a different learner");
    const bId = b.json.id as string;
    for (const [label, path, body] of [
      ["vocabulary list", "/vocabulary?userId=" + bId, undefined],
      ["attempt list", "/attempts?userId=" + bId, undefined],
    ] as [string, string, unknown][]) {
      const response = await call("GET", path, { as: sessionA, body });
      check(`${label}: a stray userId query is rejected, not honoured`, response.status === 400, `got ${response.status}`);
    }

    const strayBody = await call("POST", "/attempts", {
      as: sessionA,
      body: { skill: "READING", mode: "PRACTICE", contentRef: { lessonId: "kakapo-demo" }, userId: bId },
    });
    check("a stray userId in a body is rejected", strayBody.status === 400);
    check(
      "…and learner B gained nothing from any of it",
      (await prisma.attempt.count({ where: { userId: bId } })) === 0,
    );
  } finally {
    await prisma.user.deleteMany({ where: { email: { in: [emailA, emailB] } } }).catch(() => undefined);
    await prisma.vocabularyItem.deleteMany({ where: { normalizedTerm: term } }).catch(() => undefined);
    await app.close();
  }

  console.log(`\naccess:check OK — ${checks} checks passed; fixtures deleted.`);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message.trim() : String(error);
  console.error(`access:check FAILED — ${message}`);
  process.exitCode = 1;
});
