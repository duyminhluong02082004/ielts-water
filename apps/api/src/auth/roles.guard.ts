import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import type { UserRole } from "../generated/prisma/enums";
import { ROLES_KEY } from "./roles.decorator";
import {
  AUTHENTICATED_USER_PROVIDER,
  resolveAuthenticatedUser,
  type AuthenticatedUserProvider,
} from "./current-user";

/**
 * ACC-09 — enforces `@Roles(...)`.
 *
 * Registered globally so a route that carries the decorator is protected
 * wherever it lives. A per-controller registration would mean a new
 * controller is unguarded until someone remembers, and the thing this guard
 * protects is exactly the thing nobody notices is missing.
 *
 * **Roles are authorization, not ownership.** BE-03 already enforces
 * ownership by scoping every query to the resolved user, and that stays the
 * primary control: a TEACHER role does not make another learner's saved
 * words readable, because no query is written to allow it. This guard answers
 * a different question — may this caller reach this route at all.
 *
 * Deliberately: **exactly one route changes a role** — ADM-01's
 * `POST /admin/users/:id/role`, ADMIN only, never on yourself, never demoting
 * the last admin, always audit-logged (admin-users.service.ts). Nothing else
 * writes `User.role`: ACC-01's registration schema is strict, so `role` in a
 * request body is a 400. That "only this one place" is asserted in the e2e
 * spec, because it is a property a later, well-meaning change can quietly
 * remove.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(AUTHENTICATED_USER_PROVIDER)
    private readonly provider: AuthenticatedUserProvider,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== "http") return true;

    const required = this.reflector.getAllAndOverride<UserRole[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    // No @Roles on the route: this guard has no opinion. Authentication is
    // still AuthenticatedUserGuard's job, and an unauthenticated request to
    // an unrestricted route is not this guard's business.
    if (!required || required.length === 0) return true;

    const request = context.switchToHttp().getRequest<Request>();

    // Resolved through the shared helper rather than read off the request:
    // Nest runs global guards BEFORE controller-level ones, so this guard
    // cannot assume AuthenticatedUserGuard has already run. The helper caches,
    // so the two cost one lookup between them. A test caught this — without
    // it, every role-gated route would have answered 401 to a real TEACHER.
    //
    // It also means a route that carries @Roles but forgets
    // AuthenticatedUserGuard is still gated, instead of falling through to
    // "no user, so no role to check".
    const user = await resolveAuthenticatedUser(request, this.provider);

    if (!user) {
      throw new UnauthorizedException({
        code: "UNAUTHENTICATED",
        message: "This endpoint requires an authenticated user.",
      });
    }

    if (!required.includes(user.role)) {
      // 403, not 404. The 404-for-ownership rule (BE-03 §2.2) exists so one
      // learner cannot discover whether another learner's row exists. A
      // role-gated route is not a row and its existence is not a secret —
      // it is in the client bundle either way — so telling the caller plainly
      // that they lack the role is more useful and concedes nothing.
      throw new ForbiddenException({
        code: "INSUFFICIENT_ROLE",
        message: "This endpoint requires a different role.",
      });
    }

    return true;
  }
}
