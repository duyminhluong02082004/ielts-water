import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Env } from "../config/env.schema";
import { ConsoleEmailProvider, EMAIL_PROVIDER, SmtpEmailProvider, type EmailProvider } from "./email-provider";
import { validateSmtpEnv } from "./smtp.env";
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
  providers: [
    {
      // ACC-09: SMTP when configured (real mail), the console otherwise.
      provide: EMAIL_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): EmailProvider => {
        const smtp = validateSmtpEnv(process.env);
        return smtp ? new SmtpEmailProvider(smtp) : new ConsoleEmailProvider(config);
      },
    },
    MessagingService,
  ],
  exports: [EMAIL_PROVIDER, MessagingService],
})
export class MessagingModule {}
