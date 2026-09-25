import { Inject, Injectable } from "@nestjs/common";
import { EMAIL_PROVIDER, type EmailProvider } from "./email-provider";
import {
  renderPasswordResetEmail,
  renderVerificationEmail,
  type PasswordResetEmailParams,
  type VerificationEmailParams,
} from "./email-templates";

/**
 * The integration point ACC-04 and ACC-05 call — one method each, rather
 * than every caller knowing both the template and the provider APIs.
 * `expiresInMinutes` is supplied by the caller rather than fixed here: token
 * lifetime is ACC-04/ACC-05's decision, not this task's.
 */
@Injectable()
export class MessagingService {
  constructor(@Inject(EMAIL_PROVIDER) private readonly provider: EmailProvider) {}

  async sendVerificationEmail(to: string, params: VerificationEmailParams): Promise<void> {
    const content = renderVerificationEmail(params);
    await this.provider.send({ to, ...content });
  }

  async sendPasswordResetEmail(to: string, params: PasswordResetEmailParams): Promise<void> {
    const content = renderPasswordResetEmail(params);
    await this.provider.send({ to, ...content });
  }
}
