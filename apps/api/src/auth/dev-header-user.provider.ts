import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Request } from "express";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthenticatedUser, AuthenticatedUserProvider } from "./current-user";
import type { Env } from "../config/env.schema";

export const DEV_USER_HEADER = "x-dev-user-id";

/**
 * A placeholder identity provider so BE-03's endpoints can be built, run and
 * tested before ACC-01 exists. It reads a user id from a request header and
 * looks that user up — no credential, no session, no proof of anything.
 *
 * It is therefore **refused outright when NODE_ENV is production**: the
 * constructor throws, so a production process that still has this bound fails
 * at bootstrap rather than serving every learner's data to anyone who can set
 * a header. Failing to start is the correct behaviour — the alternative is a
 * silent, total authorization hole.
 *
 * ACC-01 deletes this file and binds its own provider to
 * AUTHENTICATED_USER_PROVIDER. No controller or service changes.
 */
@Injectable()
export class DevHeaderUserProvider implements AuthenticatedUserProvider {
  private readonly logger = new Logger(DevHeaderUserProvider.name);

  constructor(
    private readonly prisma: PrismaService,
    configService: ConfigService<Env, true>,
  ) {
    if (configService.get("NODE_ENV", { infer: true }) === "production") {
      throw new Error(
        "DevHeaderUserProvider must never be bound in production — it trusts a request header as identity. " +
          "Bind ACC-01's real provider to AUTHENTICATED_USER_PROVIDER.",
      );
    }

    this.logger.warn(
      `Development identity: requests are attributed by the "${DEV_USER_HEADER}" header. ` +
        "No authentication is performed. Replaced by ACC-01.",
    );
  }

  async resolve(request: Request): Promise<AuthenticatedUser | null> {
    const header = request.header(DEV_USER_HEADER);
    if (!header) return null;

    // A header naming a user who does not exist resolves to null, not to a
    // created user: this provider must not be a back door for making accounts.
    const user = await this.prisma.user.findUnique({
      where: { id: header },
      select: { id: true, role: true },
    });

    return user ?? null;
  }
}
