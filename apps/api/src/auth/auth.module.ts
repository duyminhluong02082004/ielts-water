import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { AUTHENTICATED_USER_PROVIDER, AuthenticatedUserGuard } from "./current-user";
import { DevHeaderUserProvider } from "./dev-header-user.provider";

/**
 * The single place ACC-01 changes to make identity real: swap the provider
 * bound to AUTHENTICATED_USER_PROVIDER. The guard, the @CurrentUser decorator
 * and every controller that uses them stay exactly as they are.
 */
@Module({
  // DevHeaderUserProvider looks the header's user up, so this module
  // needs PrismaService — ACC-01's provider will need it too.
  imports: [PrismaModule],
  providers: [
    { provide: AUTHENTICATED_USER_PROVIDER, useClass: DevHeaderUserProvider },
    AuthenticatedUserGuard,
  ],
  exports: [AUTHENTICATED_USER_PROVIDER, AuthenticatedUserGuard],
})
export class AuthModule {}
