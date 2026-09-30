import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { MessagingModule } from "../messaging/messaging.module";
import { PrismaModule } from "../prisma/prisma.module";
import { StorageModule } from "../storage/storage.module";
import { AUTHENTICATED_USER_PROVIDER, AuthenticatedUserGuard } from "./current-user";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { CsrfOriginGuard } from "./csrf-origin.guard";
import { RolesGuard } from "./roles.guard";
import { SessionUserProvider } from "./session-user.provider";

/**
 * ACC-01 filled in the binding BE-03 left open: AUTHENTICATED_USER_PROVIDER
 * now resolves a real session cookie. `DevHeaderUserProvider` — which trusted
 * an `x-dev-user-id` header and threw at bootstrap under NODE_ENV=production
 * — is deleted, not disabled. A header-trusting provider that merely happens
 * to be unbound is one wiring mistake away from an authorization bypass.
 *
 * CsrfOriginGuard is registered as an APP_GUARD, so it covers every route in
 * the application including ones added later. Registering it per-controller
 * would mean a new controller is unprotected until someone remembers.
 */
@Module({
  imports: [PrismaModule, MessagingModule, StorageModule],
  controllers: [AuthController],
  providers: [
    AuthService,
    { provide: AUTHENTICATED_USER_PROVIDER, useClass: SessionUserProvider },
    AuthenticatedUserGuard,
    { provide: APP_GUARD, useClass: CsrfOriginGuard },
    // ACC-09. Global for the same reason: a route carrying @Roles must be
    // enforced wherever it lives, and metadata without a guard is a comment
    // that looks like a control.
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
  exports: [AUTHENTICATED_USER_PROVIDER, AuthenticatedUserGuard, AuthService],
})
export class AuthModule {}
