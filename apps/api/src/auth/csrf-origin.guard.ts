import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Request } from "express";
import { allowedWebOrigins, type Env } from "../config/env.schema";

/**
 * ACC-01 — CSRF defence in depth, applied to every state-changing request.
 *
 * The session cookie is `SameSite=Lax`, which already stops a browser
 * attaching it to a cross-site `POST` — that is the primary defence and it is
 * in `session.ts`. This is the second layer, because `SameSite` is one
 * attribute away from being wrong (a future `sameSite: "none"` for a
 * cross-domain deployment would silently remove the whole protection) and
 * because a same-site-but-different-origin page is not covered by it at all.
 *
 * **The rule: if an `Origin` header is present, it must be allowlisted.**
 * Absent is allowed, and that is not a hole: browsers send `Origin` on every
 * cross-origin request and on same-origin `POST`/`PUT`/`PATCH`/`DELETE`, so
 * the attack this guards against — a page on another site causing the
 * browser to make an authenticated request — always carries one. An attacker
 * cannot strip it. A request with no `Origin` is a non-browser client such as
 * `curl`, `api:check`, or a future mobile app, and those carry no ambient
 * cookie for an attacker to ride.
 *
 * A token-based scheme was considered and rejected for now: it needs a token
 * endpoint, storage on the client, and a rotation story, all to defend
 * something `SameSite` plus this already covers. If the deployment ever has
 * to cross registrable domains (`session.ts`), that trade changes and the
 * record says so.
 */

const STATE_CHANGING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

@Injectable()
export class CsrfOriginGuard implements CanActivate {
  constructor(private readonly config: ConfigService<Env, true>) {}

  canActivate(context: ExecutionContext): boolean {
    // Leaves non-HTTP contexts alone rather than guessing at them.
    if (context.getType() !== "http") return true;

    const request = context.switchToHttp().getRequest<Request>();
    if (!STATE_CHANGING.has(request.method.toUpperCase())) return true;

    const origin = request.headers.origin;
    if (typeof origin !== "string" || origin.length === 0) return true;

    const allowed = allowedWebOrigins({
      WEB_APP_ORIGIN: this.config.get("WEB_APP_ORIGIN", { infer: true }),
      EXTRA_WEB_ORIGINS: this.config.get("EXTRA_WEB_ORIGINS", { infer: true }) ?? [],
    });
    if (allowed.includes(origin)) return true;

    throw new ForbiddenException({
      code: "ORIGIN_NOT_ALLOWED",
      message: "This request came from an origin that is not allowed to call this API.",
    });
  }
}
