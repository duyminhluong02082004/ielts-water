import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { RATE_LIMIT_RULES, RateLimiter, tierForPath } from "./rate-limit";

/**
 * QA-02 — applies the limiter to every request, as an APP_GUARD.
 *
 * Global for the same reason ACC-09's RolesGuard is: a route added later is
 * covered without anyone remembering, and the thing this protects is exactly
 * the thing nobody notices is missing.
 *
 * Keyed on the client address, not on the session. Rate limiting has to work
 * for callers who have no identity — an anonymous flood is the case it exists
 * for — and keying on a session would let an attacker reset their own bucket
 * by signing out.
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly limiter = new RateLimiter();

  // No constructor. An injectable with a defaulted parameter still looks like
  // a dependency to Nest's DI, which then fails to resolve it at bootstrap —
  // and the parameter existed only to let a test pass small numbers, which
  // the limiter's own unit test does directly instead.
  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== "http") return true;

    const request = context.switchToHttp().getRequest<Request>();
    const tier = tierForPath(request.path, request.method);
    const rule = RATE_LIMIT_RULES[tier];

    const decision = this.limiter.check(`${tier}:${clientAddress(request)}`, rule);

    if (!decision.allowed) {
      const response = context.switchToHttp().getResponse<Response>();
      // Retry-After is the one thing that makes a 429 actionable rather than
      // just a wall — a well-behaved client waits instead of retrying harder.
      response.setHeader("Retry-After", String(decision.retryAfterSeconds));

      throw new HttpException(
        {
          code: "RATE_LIMITED",
          message: "Too many requests. Try again shortly.",
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return true;
  }
}

/**
 * The caller's address.
 *
 * `X-Forwarded-For` is deliberately NOT read. Behind a proxy it is the real
 * address; without one it is whatever the caller typed, and trusting it would
 * let anyone reset their own bucket by sending a different value — turning the
 * limiter off for exactly the people it exists to stop. When DEP-01 puts a
 * known proxy in front, Express's `trust proxy` is the supported way to make
 * `req.ip` correct, and that is one setting rather than a header read here.
 */
function clientAddress(request: Request): string {
  return request.ip ?? request.socket.remoteAddress ?? "unknown";
}
