import { Injectable } from "@nestjs/common";
import type { Request } from "express";
import type { AuthenticatedUser, AuthenticatedUserProvider } from "./current-user";
import { AuthService } from "./auth.service";
import { readSessionCookie } from "./session";

/**
 * ACC-01's real provider — the one binding BE-03 left open.
 *
 * It replaces `DevHeaderUserProvider`, which trusted an `x-dev-user-id`
 * header and threw at bootstrap in production. That file is deleted in this
 * task rather than left behind a flag: a header-trusting provider that is
 * merely unbound is one wiring mistake away from being an authorization
 * bypass, and nothing in the repository needs it any more.
 *
 * Identity comes from the session cookie and nowhere else. No header, query
 * parameter or body field can name a user — which is what makes BE-03's
 * "ownership is enforced by scoping the query" true rather than aspirational.
 */
@Injectable()
export class SessionUserProvider implements AuthenticatedUserProvider {
  constructor(private readonly auth: AuthService) {}

  async resolve(request: Request): Promise<AuthenticatedUser | null> {
    const token = readSessionCookie(request);
    if (!token) return null;

    return this.auth.resolveSession(token);
  }
}
