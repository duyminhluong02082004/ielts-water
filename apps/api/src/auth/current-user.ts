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

type RequestWithUser = Request & { [REQUEST_USER_KEY]?: AuthenticatedUser };

@Injectable()
export class AuthenticatedUserGuard implements CanActivate {
  constructor(
    @Inject(AUTHENTICATED_USER_PROVIDER)
    private readonly provider: AuthenticatedUserProvider,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const user = await this.provider.resolve(request);

    if (!user) {
      throw new UnauthorizedException({
        code: "UNAUTHENTICATED",
        message: "This endpoint requires an authenticated learner.",
      });
    }

    request[REQUEST_USER_KEY] = user;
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
