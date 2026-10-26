import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
  createParamDecorator,
} from "@nestjs/common";
import type { Request } from "express";
import type { UserRole } from "../generated/prisma/enums";

/**
 * BE-03's seam for ACC-01.
 *
 * Every endpoint BE-03 adds operates on one learner's own rows — attempts,
 * saved vocabulary — so each needs to know who is asking. Identity is ACC-01's
 * task and is being built in parallel, so BE-03 does not invent auth. It
 * defines the boundary ACC-01 plugs into, and refuses to serve a request it
 * cannot attribute.
 *
 * ACC-01 replaces exactly one thing: the provider bound to AUTHENTICATED_USER_
 * PROVIDER. Nothing in any controller or service changes.
 *
 * The rule that makes this safe to ship before auth exists: a provider that
 * yields no user produces 401 UNAUTHENTICATED. There is no "anonymous"
 * fallback and no way to name another learner in a request — ACC-09 will add
 * role checks on top, but resource ownership is already enforced here by
 * scoping every query to this id rather than trusting one from the client.
 */

export const AUTHENTICATED_USER_PROVIDER = Symbol("AUTHENTICATED_USER_PROVIDER");

export type AuthenticatedUser = {
  id: string;
  role: UserRole;
};

export interface AuthenticatedUserProvider {
  /** Resolves the caller, or null when the request carries no valid identity. */
  resolve(request: Request): Promise<AuthenticatedUser | null>;
}

// Where the guard parks the resolved user for the @CurrentUser decorator.
// Deliberately not `request.user`: that name is Passport's, and ACC-01 may
// well bring Passport with it — two writers on one property is a collision
// waiting to happen.
const REQUEST_USER_KEY = "ieltsWaterUser";

// Marks that resolution has already been attempted on this request, so a
// second guard does not repeat the lookup — and so "resolved to nobody" is
// distinguishable from "not asked yet".
const REQUEST_RESOLVED_KEY = "ieltsWaterUserResolved";

type RequestWithUser = Request & {
  [REQUEST_USER_KEY]?: AuthenticatedUser;
  [REQUEST_RESOLVED_KEY]?: boolean;
};

/**
 * Resolves the caller once per request and caches the answer.
 *
 * ACC-09 made this necessary, and a test found out why. Nest runs **global
 * guards before controller- and route-level guards**, so ACC-09's globally
 * registered `RolesGuard` executes before `AuthenticatedUserGuard` has parked
 * anything on the request. The first version of `RolesGuard` read the parked
 * user, found nothing and failed closed with 401 — which would have meant
 * every role-gated route answering 401 to a legitimate TEACHER, with `TCH-01`
 * left to discover it.
 *
 * Sharing the resolution removes the ordering question rather than working
 * around it: whichever guard runs first does the lookup, the other reuses it,
 * and no request pays for two.
 */
export async function resolveAuthenticatedUser(
  request: RequestWithUser,
  provider: AuthenticatedUserProvider,
): Promise<AuthenticatedUser | null> {
  if (request[REQUEST_RESOLVED_KEY]) return request[REQUEST_USER_KEY] ?? null;

  const user = await provider.resolve(request);
  request[REQUEST_RESOLVED_KEY] = true;
  if (user) request[REQUEST_USER_KEY] = user;

  return user;
}

@Injectable()
export class AuthenticatedUserGuard implements CanActivate {
  constructor(
    @Inject(AUTHENTICATED_USER_PROVIDER)
    private readonly provider: AuthenticatedUserProvider,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const user = await resolveAuthenticatedUser(request, this.provider);

    if (!user) {
      throw new UnauthorizedException({
        code: "UNAUTHENTICATED",
        message: "This endpoint requires an authenticated learner.",
      });
    }

    // Parking it is the helper's job now, so the two guards cannot disagree
    // about where the user lives.
    return true;
  }
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedUser => {
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const user = request[REQUEST_USER_KEY];

    // Unreachable through the guard, which either sets this or throws. Kept
    // as a loud failure rather than a non-null assertion so that a controller
    // that forgets @UseGuards(AuthenticatedUserGuard) fails immediately and
    // visibly, instead of handing a service `undefined` as a user id.
    if (!user) {
      throw new Error(
        "@CurrentUser used on a route without AuthenticatedUserGuard — the user was never resolved.",
      );
    }

    return user;
  },
);

/**
 * SOC-01 — for public pages that read differently to a signed-in viewer (the
 * community feed shows "your vote", hides people you blocked): resolves the
 * caller like AuthenticatedUserGuard but lets an anonymous request through.
 */
@Injectable()
export class OptionalUserGuard implements CanActivate {
  constructor(
    @Inject(AUTHENTICATED_USER_PROVIDER)
    private readonly provider: AuthenticatedUserProvider,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    await resolveAuthenticatedUser(context.switchToHttp().getRequest<RequestWithUser>(), this.provider);
    return true;
  }
}

/** The signed-in viewer, or null — for routes behind OptionalUserGuard. */
export const Viewer = createParamDecorator((_data: unknown, context: ExecutionContext): AuthenticatedUser | null => {
  const request = context.switchToHttp().getRequest<RequestWithUser>();
  return request[REQUEST_USER_KEY] ?? null;
});
