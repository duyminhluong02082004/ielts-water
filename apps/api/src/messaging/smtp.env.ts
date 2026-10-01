import { z } from "zod";

// ACC-09 — a real email provider over SMTP (Gmail with an App Password is the
// intended free setup). Optional and validated locally, like storage.env.ts:
// with SMTP_HOST unset the app keeps logging emails to the console, as before.
// Once named, a misconfiguration fails startup loudly, naming the variable,
// never its value.

const SmtpEnvSchema = z.object({
  SMTP_HOST: z.string().trim().min(1),
  SMTP_PORT: z
    .string()
    .regex(/^\d+$/, "must be a port number")
    .transform(Number)
    .pipe(z.number().int().min(1).max(65535))
    .default(465),
  SMTP_USER: z.string({ error: "is required when SMTP_HOST is set" }).trim().min(1),
  SMTP_PASS: z.string({ error: "is required when SMTP_HOST is set" }).min(1),
  // "IELTS Water <you@gmail.com>"; defaults to the SMTP account itself.
  MAIL_FROM: z.string().trim().min(3).optional(),
});

export type SmtpConfig = { host: string; port: number; secure: boolean; user: string; pass: string; from: string };

export function validateSmtpEnv(rawEnv: Record<string, unknown>): SmtpConfig | null {
  const blank = (value: unknown) => (typeof value === "string" && value.trim() === "" ? undefined : value);
  const host = blank(rawEnv.SMTP_HOST);
  if (host === undefined) return null;

  const result = SmtpEnvSchema.safeParse({
    SMTP_HOST: host,
    SMTP_PORT: blank(rawEnv.SMTP_PORT),
    SMTP_USER: blank(rawEnv.SMTP_USER),
    SMTP_PASS: blank(rawEnv.SMTP_PASS),
    MAIL_FROM: blank(rawEnv.MAIL_FROM),
  });
  if (!result.success) {
    const issues = result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ");
    throw new Error(`Invalid email configuration — ${issues}`);
  }
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM } = result.data;
  return {
    host: SMTP_HOST,
    port: SMTP_PORT,
    // 465 is implicit TLS; 587 upgrades with STARTTLS.
    secure: SMTP_PORT === 465,
    user: SMTP_USER,
    // Google shows App Passwords in groups of four; spaces are not part of it.
    pass: SMTP_PASS.replace(/\s+/g, ""),
    from: MAIL_FROM ?? `IELTS Water <${SMTP_USER}>`,
  };
}

/**
 * Whether new accounts must confirm their email with a code before they can
 * sign in. AUTH_EMAIL_VERIFICATION=required|optional; unset, it is required
 * exactly when a real email provider is configured — a code that cannot be
 * delivered must not lock anyone out.
 */
export function isEmailVerificationRequired(rawEnv: Record<string, unknown>): boolean {
  const setting = typeof rawEnv.AUTH_EMAIL_VERIFICATION === "string" ? rawEnv.AUTH_EMAIL_VERIFICATION.trim().toLowerCase() : "";
  if (setting === "required") return true;
  if (setting === "optional") return false;
  if (setting) throw new Error("Invalid AUTH_EMAIL_VERIFICATION — must be required or optional");
  return validateSmtpEnv(rawEnv) !== null;
}
