import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createTransport, type Transporter } from "nodemailer";
import type { Env } from "../config/env.schema";
import type { SmtpConfig } from "./smtp.env";

/**
 * MSG-01's seam, built the same way BE-03 built AUTHENTICATED_USER_PROVIDER
 * for ACC-01: the interface and a safe default ship now; a real vendor
 * (Resend, SES, Postmark, …) is a later swap of exactly one binding in
 * MessagingModule, chosen against real cost/deliverability tradeoffs that are
 * outside this task.
 *
 * Unlike the auth seam, an unresolved provider here is not a security hole —
 * it is a missing feature. `ConsoleEmailProvider` logs instead of throwing,
 * so the app runs and every caller (ACC-04, ACC-05, MSG-02, SPK-06, …) can be
 * built and tested against this interface before a vendor is chosen. It does
 * refuse to stay silent in production — see the constructor below.
 */

export const EMAIL_PROVIDER = Symbol("EMAIL_PROVIDER");

export type EmailMessage = {
  to: string;
  subject: string;
  /** Escaped by the caller — see renderTemplate in email-templates.ts. */
  html: string;
  text: string;
};

export interface EmailProvider {
  send(message: EmailMessage): Promise<void>;
}

@Injectable()
export class ConsoleEmailProvider implements EmailProvider {
  private readonly logger = new Logger(ConsoleEmailProvider.name);

  constructor(config: ConfigService<Env, true>) {
    // A missing real provider is a silent product gap, not a breach — so this
    // warns rather than following DevHeaderUserProvider's throw-at-bootstrap
    // precedent. Once ACC-04/ACC-05 depend on mail actually arriving, this is
    // the line that says why signup verification looks unsent in production.
    if (config.get("NODE_ENV", { infer: true }) === "production") {
      this.logger.warn(
        "EMAIL_PROVIDER is still ConsoleEmailProvider in production — no email is actually being sent. " +
          "Bind a real provider in MessagingModule before relying on ACC-04/ACC-05/MSG-02.",
      );
    }
  }

  async send(message: EmailMessage): Promise<void> {
    this.logger.log(`[email] to=${message.to} subject="${message.subject}"\n${message.text}`);
    return Promise.resolve();
  }
}

/**
 * ACC-09 — real delivery over SMTP (Gmail App Password in the intended free
 * setup). Errors propagate: the callers decide whether a failed send is fatal
 * (it is not for a registration that already succeeded).
 */
export class SmtpEmailProvider implements EmailProvider {
  private readonly logger = new Logger(SmtpEmailProvider.name);
  private readonly transport: Transporter;

  constructor(private readonly config: SmtpConfig) {
    this.transport = createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: { user: config.user, pass: config.pass },
      connectionTimeout: 15_000,
      socketTimeout: 20_000,
    });
  }

  async send(message: EmailMessage): Promise<void> {
    await this.transport.sendMail({ from: this.config.from, to: message.to, subject: message.subject, html: message.html, text: message.text });
    // The recipient and subject only — never the body, which carries a code.
    this.logger.log(`[email] sent to=${message.to} subject="${message.subject}"`);
  }
}
