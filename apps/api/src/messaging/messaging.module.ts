import { Module } from "@nestjs/common";
import { ConsoleEmailProvider, EMAIL_PROVIDER } from "./email-provider";
import { MessagingService } from "./messaging.service";

/**
 * MSG-01. Imported at the root, same as AuthModule, so ACC-04/ACC-05 (not
 * yet built) can inject MessagingService without also importing this module
 * themselves.
 *
 * The only line a real provider changes: swap `useClass: ConsoleEmailProvider`
 * for the chosen vendor's adapter, the same shape ACC-01 swapped in for
 * AUTHENTICATED_USER_PROVIDER.
 */
@Module({
  providers: [{ provide: EMAIL_PROVIDER, useClass: ConsoleEmailProvider }, MessagingService],
  exports: [EMAIL_PROVIDER, MessagingService],
})
export class MessagingModule {}
