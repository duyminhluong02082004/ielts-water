import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  PayloadTooLargeException,
  UnauthorizedException,
  UnsupportedMediaTypeException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";
import { MessagingService } from "../messaging/messaging.service";
import { STORAGE_SERVICE, storageNotConfigured, type StorageService } from "../storage/storage.service";
import type { Env } from "../config/env.schema";
import {
  DUMMY_PASSWORD_HASH_PROMISE,
  hashPassword,
  needsRehash,
  verifyPassword,
} from "./password";
import { isEmailVerificationRequired } from "../messaging/smtp.env";
import { adminContactEmail } from "../admin/contact-email";
import { CURRENT_TERMS_VERSION } from "./terms";
import { MAX_AVATAR_BYTES, detectAvatarType, mimeForAvatarKey } from "./avatar";
import { OTP_LIFETIME_MS, OTP_MAX_ATTEMPTS, OTP_RESEND_COOLDOWN_MS, createOtp, hashOtp, normalizeOtp, otpMatches } from "./otp";
import {
  SESSION_ABSOLUTE_LIFETIME_MS,
  SESSION_TOUCH_INTERVAL_MS,
  createSessionToken,
  hashSessionToken,
} from "./session";
import type { AuthenticatedUser } from "./current-user";
import type {
  ChangePasswordRequest,
  ConfirmPasswordRequest,
  LoginRequest,
  RegisterRequest,
  UpdateAccountRequest,
} from "./auth.schema";

/**
 * ACC-01 — registration, login, logout, and resolving a session back to a
 * user. The identity half of the seam `BE-03` built and left open.
 */

/** Failed attempts before an account is briefly locked. */
const MAX_FAILED_ATTEMPTS = 8;
/** How long the lock lasts. Long enough to make online guessing useless. */
const LOCKOUT_MS = 15 * 60 * 1000;

export type AccountView = {
  id: string;
  email: string;
  displayName: string | null;
  role: AuthenticatedUser["role"];
  emailVerified: boolean;
  createdAt: string;
  /** ACC-11: the picture's own-session URL, versioned; null when there is none. */
  avatarUrl: string | null;
};

/**
 * ACC-07 — one row in the learner's session list.
 *
 * `userAgent` is returned as the client sent it, truncated, and deliberately
 * NOT parsed into "Chrome on Windows". User-agent parsing is guesswork that
 * is wrong often enough to matter, and a device list that confidently names
 * the wrong device is worse than one that shows a raw string: the whole point
 * of this screen is recognising a session that is not yours.
 */
export type SessionView = {
  id: string;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
  userAgent: string | null;
  /** Whether this is the session making the request. */
  current: boolean;
};

export type SessionIssued = {
  token: string;
  account: AccountView;
};

/** ACC-09: when email verification is required, registering sends a code and does not sign in yet. */
export type RegisterOutcome = SessionIssued | { verificationRequired: true; email: string };

/** The two kinds of emailed code; each has its own table with the same shape. */
type CodeRow = { id: string; tokenHash: string; attempts: number; expiresAt: Date; createdAt: Date };
type CodeTable = {
  findFirst(args: { where: { userId: string; usedAt: null }; orderBy: { createdAt: "desc" } }): Promise<CodeRow | null>;
  update(args: { where: { id: string }; data: { attempts?: number; usedAt?: Date } }): Promise<unknown>;
  deleteMany(args: { where: { userId: string; usedAt: null } }): Promise<unknown>;
  create(args: { data: { userId: string; tokenHash: string; expiresAt: Date } }): Promise<unknown>;
};

@Injectable()
export class AuthService {
  /** ACC-09: unset AUTH_EMAIL_VERIFICATION means "required when real email is configured". */
  private readonly verificationRequired = isEmailVerificationRequired(process.env);

  constructor(
    private readonly prisma: PrismaService,
    private readonly messaging: MessagingService,
    private readonly config: ConfigService<Env, true>,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * Registration.
   *
   * A duplicate email answers `409 EMAIL_ALREADY_REGISTERED`, which does
   * reveal that the address has an account here. That is a real and known
   * trade, not an oversight: the alternative — always answering "check your
   * inbox" and saying nothing either way — needed email delivery to exist,
   * which is `ACC-04`/`MSG-01`. Both now do. Left unchanged here anyway: an
   * inbox-based non-enumerating registration flow is a materially different
   * flow (what does the existing account's owner receive, and does a stray
   * registration attempt need to notify them at all), not a one-line change
   * ACC-04 quietly makes as a side effect — that decision is still open,
   * recorded here rather than resolved by drift. `ACC-05` §3's endpoint is
   * the shape it would take.
   */
  async register(request: RegisterRequest, userAgent: string | null): Promise<RegisterOutcome> {
    const email = normalizeEmail(request.email);

    const existing = await this.prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existing) {
      throw new ConflictException({
        code: "EMAIL_ALREADY_REGISTERED",
        message: "An account already exists for this email address.",
      });
    }

    const passwordHash = await hashPassword(request.password);

    // Unique(email) is the real guard, not the check above: two simultaneous
    // registrations both pass that read. Prisma raises P2002 here and it is
    // translated to the same 409 rather than a 500.
    let user;
    try {
      user = await this.prisma.user.create({
        data: {
          email,
          passwordHash,
          displayName: request.displayName?.trim() || null,
          // ACC-01 creates unverified accounts and gates nothing on it.
          // ACC-04 owns making that mean something.
          emailVerified: false,
          // ACC-10: the schema guarantees acceptTerms === true by here.
          termsAcceptedAt: new Date(),
          termsVersion: CURRENT_TERMS_VERSION,
        },
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException({
          code: "EMAIL_ALREADY_REGISTERED",
          message: "An account already exists for this email address.",
        });
      }
      throw error;
    }

    // ACC-04. Best-effort: a registration that succeeded must not fail
    // because the follow-up email did not send. Nothing here has ever
    // thrown under `ConsoleEmailProvider`, but a real vendor can, and a
    // learner losing their new account over a delivery hiccup would be a
    // worse outcome than an unverified account with no email sent yet.
    await this.issueEmailVerification(user.id, user.email, user.displayName).catch(() => undefined);

    // ACC-09: with verification required, the session comes from the code
    // (POST /auth/email-verification/verify), not from registering.
    if (this.verificationRequired) return { verificationRequired: true, email: user.email };

    const token = await this.issueSession(user.id, userAgent);
    return { token, account: toAccountView(user) };
  }

  /**
   * Login.
   *
   * Every failure answers the same `401 INVALID_CREDENTIALS`: unknown email,
   * wrong password, and an account with no password set are indistinguishable
   * to the caller. The timing is levelled too — an unknown email still
   * verifies against a dummy hash, so the "no such account" path costs the
   * same ~100ms as the real one. Wording alone does not prevent enumeration
   * when the two paths take visibly different times.
   *
   * The one failure that answers differently is a locked account, and that is
   * deliberate: it only happens after eight failures against an account the
   * caller already knows exists, and telling a real learner why they cannot
   * get in is worth more than the little it concedes.
   */
  async login(request: LoginRequest, userAgent: string | null): Promise<SessionIssued> {
    const email = normalizeEmail(request.email);
    const user = await this.prisma.user.findUnique({ where: { email } });

    // The lockout comes first, for every kind of account: otherwise a suspended
    // or deactivated account could be guessed at without limit, and never
    // answering "locked" would itself reveal what state the account is in.
    if (user?.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      throw new UnauthorizedException({
        code: "ACCOUNT_TEMPORARILY_LOCKED",
        message: "Too many failed sign-in attempts. Try again later.",
      });
    }

    // ADM-01: a suspension outranks everything below, and — like deactivation —
    // is only revealed to someone who has proved they know the password, so the
    // answer cannot be used to find out whether an address is a suspended account.
    // A wrong password counts towards the lockout exactly as on the normal path.
    if (user?.suspendedAt || user?.deactivatedAt) {
      // Answered distinctly, and only after the password has been checked. A
      // learner who deactivated on purpose needs to be told that is what
      // happened, or "wrong password" sends them to reset a password that was
      // never wrong (ACC-08).
      const matches = await verifyPassword(request.password, user.passwordHash ?? (await DUMMY_PASSWORD_HASH_PROMISE));
      if (!user.passwordHash || !matches) {
        await this.recordFailedAttempt(user.id, user.failedLoginAttempts);
        throw invalidCredentials();
      }
      if (user.failedLoginAttempts > 0 || user.lockedUntil) {
        await this.prisma.user.update({ where: { id: user.id }, data: { failedLoginAttempts: 0, lockedUntil: null } });
      }
      if (user.suspendedAt) throw user.bannedAt ? accountBanned() : accountSuspended();
      throw new UnauthorizedException({
        code: "ACCOUNT_DEACTIVATED",
        message: "This account is deactivated. Reactivate it to sign in.",
      });
    }

    const storedHash = user?.passwordHash ?? (await DUMMY_PASSWORD_HASH_PROMISE);
    const passwordMatches = await verifyPassword(request.password, storedHash);

    // `user.passwordHash === null` means an account that exists but cannot be
    // signed into with a password. The dummy verification above has already
    // been paid, so this reads as an ordinary failure from outside.
    if (!user || !user.passwordHash || !passwordMatches) {
      if (user) await this.recordFailedAttempt(user.id, user.failedLoginAttempts);
      throw invalidCredentials();
    }

    if (user.failedLoginAttempts > 0 || user.lockedUntil) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: { failedLoginAttempts: 0, lockedUntil: null },
      });
    }

    // The one moment the plaintext is in hand, so the only moment a weaker
    // stored hash can be upgraded.
    if (needsRehash(user.passwordHash)) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: await hashPassword(request.password) },
      });
    }

    // ACC-09: the right password for an unverified account sends a fresh code
    // and asks for it, instead of signing in. Only after the password check,
    // so this answer reveals nothing to someone who does not know it.
    if (this.verificationRequired && !user.emailVerified) {
      await this.issueEmailVerification(user.id, user.email, user.displayName).catch(() => undefined);
      throw new ForbiddenException({
        code: "EMAIL_NOT_VERIFIED",
        message: "Confirm your email with the code we sent before signing in.",
        details: { email: user.email },
      });
    }

    const token = await this.issueSession(user.id, userAgent);
    return { token, account: toAccountView(user) };
  }

  /**
   * Ends one session. Deleting by hash means a token that was never valid and
   * one that has already been used to log out are the same no-op — logout is
   * idempotent, which matters because a browser can and does retry it.
   */
  async logout(token: string | null): Promise<void> {
    if (!token) return;
    await this.prisma.session.deleteMany({ where: { tokenHash: hashSessionToken(token) } });
  }

  /** Ends every session for a user, including the caller's. */
  async logoutEverywhere(userId: string): Promise<number> {
    const { count } = await this.prisma.session.deleteMany({ where: { userId } });
    return count;
  }

  /**
   * ACC-07 — the learner's own sessions, newest first.
   *
   * Scoped by `userId` like everything else, so there is no call that lists
   * somebody else's. Session ids are returned because `ACC-07` may later want
   * to end one specific session; the token itself never is, and cannot be —
   * only its hash is stored.
   */
  async listSessions(userId: string, currentToken: string | null): Promise<SessionView[]> {
    const currentHash = currentToken ? hashSessionToken(currentToken) : null;

    const rows = await this.prisma.session.findMany({
      where: { userId, expiresAt: { gt: new Date() } },
      orderBy: { lastUsedAt: "desc" },
    });

    return rows.map((row) => ({
      id: row.id,
      createdAt: row.createdAt.toISOString(),
      lastUsedAt: row.lastUsedAt.toISOString(),
      expiresAt: row.expiresAt.toISOString(),
      userAgent: row.userAgent,
      current: currentHash !== null && row.tokenHash === currentHash,
    }));
  }

  /**
   * ACC-07 — end every session except the one asking.
   *
   * Distinct from `logoutEverywhere`, and the difference is the point: this is
   * "I am at my own device and want the others gone", which is what someone
   * reaches for after leaving themselves signed in somewhere. Signing out of
   * everything *including* here is a different intent and stays a separate
   * call, rather than one endpoint with a flag that is easy to pass wrongly.
   *
   * Deleted by hash rather than by id so the caller cannot name which session
   * to keep — it is always the one they are holding.
   */
  async revokeOtherSessions(userId: string, currentToken: string | null): Promise<number> {
    const currentHash = currentToken ? hashSessionToken(currentToken) : null;

    const { count } = await this.prisma.session.deleteMany({
      where: {
        userId,
        ...(currentHash ? { NOT: { tokenHash: currentHash } } : {}),
      },
    });

    return count;
  }

  /**
   * Resolves a cookie token to a user, or `null`.
   *
   * An expired session is deleted rather than merely ignored, so the table
   * does not accumulate dead rows waiting for a cleanup job that does not
   * exist yet.
   */
  async resolveSession(token: string): Promise<AuthenticatedUser | null> {
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hashSessionToken(token) },
      include: { user: { select: { id: true, role: true, deactivatedAt: true, suspendedAt: true } } },
    });

    if (!session) return null;

    if (session.expiresAt.getTime() <= Date.now()) {
      await this.prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
      return null;
    }

    // Belt and braces. `deactivate` revokes every session in the same
    // transaction, so this should be unreachable — but it is one already-loaded
    // field, and the failure it guards against is a deactivated account still
    // being served as if nothing had happened.
    //
    // ADM-01: a suspended account is treated the same way, which is also what
    // makes a suspension bite at once on a session issued a moment earlier.
    if (session.user.deactivatedAt || session.user.suspendedAt) {
      await this.prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
      return null;
    }

    if (Date.now() - session.lastUsedAt.getTime() > SESSION_TOUCH_INTERVAL_MS) {
      await this.prisma.session
        .update({ where: { id: session.id }, data: { lastUsedAt: new Date() } })
        .catch(() => undefined);
    }

    return { id: session.user.id, role: session.user.role };
  }

  /**
   * ACC-06 — change the password while signed in.
   *
   * **Every other session is revoked, and this one is replaced.** If the
   * password is being changed because it leaked, a session somebody else
   * holds is the thing that has to stop working — leaving those alive would
   * make the change cosmetic. The caller gets a fresh token so the act of
   * securing the account does not also sign them out of the device they are
   * sitting at, which is how people end up not doing it.
   *
   * Returns the new token; the controller sets the cookie.
   */
  async changePassword(
    userId: string,
    request: ChangePasswordRequest,
    userAgent: string | null,
  ): Promise<string> {
    await this.assertPassword(userId, request.currentPassword);

    const passwordHash = await hashPassword(request.newPassword);

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        // A successful change also clears a lockout: the person proved they
        // own the account, and leaving them locked out of the password they
        // just set would be absurd.
        data: { passwordHash, failedLoginAttempts: 0, lockedUntil: null },
      }),
      this.prisma.session.deleteMany({ where: { userId } }),
    ]);

    // NOTIF-02: a security notice, never optional (NOTIF-01 §2).
    await this.notifications.notify({ userId, category: "SECURITY", kind: "security.password-changed", payload: { via: "settings" } });
    return this.issueSession(userId, userAgent);
  }

  /**
   * ACC-05 — request a reset link.
   *
   * **Always resolves the same way**, whether or not the email has an
   * account, a password to reset, or is currently locked — there is nothing
   * in the return value or the timing for a caller to learn from. This is the
   * non-enumerating shape `ACC-01` §6 could not give registration, because
   * that trade explicitly waited on email delivery existing (`MSG-01`); now
   * it does, and this is what login already does with sign-in itself.
   *
   * A deactivated account is deliberately NOT excluded: `reactivate()` itself
   * requires the current password, so a learner who both forgot their
   * password and deactivated needs this path to get back in at all — refusing
   * it here would be a silent, un-signalled dead end.
   *
   * Any earlier unused token for this user is invalidated first, so a learner
   * who asks twice has exactly one live link, not two.
   */
  async requestPasswordReset(email: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { email: normalizeEmail(email) } });

    // No account, or no password to reset (the nullable-passwordHash future
    // OAuth/invited-teacher case password.ts already documents) — nothing to
    // do, and nothing distinguishable from the caller's side either way.
    if (!user || !user.passwordHash) return;

    const code = await this.issueCode(this.resetCodes, user.id);
    if (!code) return;
    await this.messaging.sendPasswordResetEmail(user.email, {
      displayName: user.displayName,
      code,
      expiresInMinutes: OTP_LIFETIME_MS / 60_000,
    });
  }

  /**
   * ACC-09 — confirm a reset with the emailed code: set the new password and,
   * exactly like `changePassword`, revoke every session. Entering the code
   * also proves the learner reads that inbox, so the email counts as verified.
   *
   * One generic failure for an unknown email, a wrong, used or expired code
   * and too many guesses: `PASSWORD_RESET_CODE_INVALID`.
   */
  async confirmPasswordReset(email: string, code: string, newPassword: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { email: normalizeEmail(email) } });
    const codeId = user ? await this.consumeCode(this.resetCodes, user.id, code) : null;
    if (!user || !codeId) {
      throw new UnauthorizedException({
        code: "PASSWORD_RESET_CODE_INVALID",
        message: "This code is invalid or has expired.",
      });
    }

    const passwordHash = await hashPassword(newPassword);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: { passwordHash, failedLoginAttempts: 0, lockedUntil: null, emailVerified: true },
      }),
      this.prisma.session.deleteMany({ where: { userId: user.id } }),
    ]);
    await this.notifications.notify({ userId: user.id, category: "SECURITY", kind: "security.password-changed", payload: { via: "reset" } });
  }

  /**
   * ACC-04/ACC-09 — create and email a verification code. Shared by
   * `register`, `login` (unverified account) and the resend endpoints, so the
   * code logic lives in one place. At most one live code; no new one inside
   * the resend cooldown.
   */
  private async issueEmailVerification(userId: string, email: string, displayName: string | null): Promise<void> {
    const code = await this.issueCode(this.verificationCodes, userId);
    if (!code) return;
    await this.messaging.sendVerificationEmail(email, {
      displayName,
      code,
      expiresInMinutes: OTP_LIFETIME_MS / 60_000,
    });
  }

  /** ACC-04 — a signed-in learner asking for another code. A no-op once verified. */
  async resendEmailVerification(userId: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, displayName: true, emailVerified: true },
    });
    if (!user || user.emailVerified) return;

    await this.issueEmailVerification(userId, user.email, user.displayName);
  }

  /**
   * ACC-09 — a learner who registered but is not signed in yet asking for
   * another code. Public, so it answers the same whatever it finds.
   */
  async resendEmailVerificationTo(email: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { email: normalizeEmail(email) } });
    if (!user || user.emailVerified || user.deactivatedAt || user.suspendedAt) return;
    await this.issueEmailVerification(user.id, user.email, user.displayName);
  }

  /**
   * ACC-09 — confirm the email with its code, and sign in: the code proves
   * the inbox, and the password was proven at registration or login.
   * One generic failure for every way it can be wrong.
   */
  async verifyEmailCode(email: string, code: string, userAgent: string | null): Promise<SessionIssued> {
    const user = await this.prisma.user.findUnique({ where: { email: normalizeEmail(email) } });
    const codeId = user && !user.deactivatedAt && !user.suspendedAt ? await this.consumeCode(this.verificationCodes, user.id, code) : null;
    if (!user || !codeId) {
      throw new UnauthorizedException({
        code: "EMAIL_VERIFICATION_CODE_INVALID",
        message: "This code is invalid or has expired.",
      });
    }

    const verified = await this.prisma.user.update({ where: { id: user.id }, data: { emailVerified: true } });
    const token = await this.issueSession(user.id, userAgent);
    return { token, account: toAccountView(verified) };
  }

  private get verificationCodes(): CodeTable {
    return this.prisma.emailVerificationToken as unknown as CodeTable;
  }

  private get resetCodes(): CodeTable {
    return this.prisma.passwordResetToken as unknown as CodeTable;
  }

  /** A new code for this user, replacing any unused one — or null inside the resend cooldown. */
  private async issueCode(table: CodeTable, userId: string): Promise<string | null> {
    const latest = await table.findFirst({ where: { userId, usedAt: null }, orderBy: { createdAt: "desc" } });
    if (latest && latest.expiresAt.getTime() > Date.now() && Date.now() - latest.createdAt.getTime() < OTP_RESEND_COOLDOWN_MS) {
      return null;
    }
    await table.deleteMany({ where: { userId, usedAt: null } });
    const code = createOtp();
    await table.create({ data: { userId, tokenHash: hashOtp(userId, code), expiresAt: new Date(Date.now() + OTP_LIFETIME_MS) } });
    return code;
  }

  /**
   * Checks a typed code against the user's live code and spends it on
   * success. A wrong guess counts; the last allowed wrong guess spends the
   * code too, so six digits cannot be walked through. Returns the code row id
   * when it matched.
   */
  private async consumeCode(table: CodeTable, userId: string, typed: string): Promise<string | null> {
    const record = await table.findFirst({ where: { userId, usedAt: null }, orderBy: { createdAt: "desc" } });
    if (!record || record.expiresAt.getTime() <= Date.now() || record.attempts >= OTP_MAX_ATTEMPTS) return null;

    if (otpMatches(userId, normalizeOtp(typed), record.tokenHash)) {
      await table.update({ where: { id: record.id }, data: { usedAt: new Date() } });
      return record.id;
    }
    const attempts = record.attempts + 1;
    await table.update({ where: { id: record.id }, data: attempts >= OTP_MAX_ATTEMPTS ? { attempts, usedAt: new Date() } : { attempts } });
    return null;
  }

  /**
   * ADM-01 — proves who is asking for a suspended-account appeal, without
   * signing anyone in: the credentials must be right (wrong ones are the same
   * 401 and the same lockout counter as a sign-in), and the account must be
   * suspended. No session is ever created here.
   */
  async verifySuspendedAccount(emailRaw: string, password: string): Promise<{ id: string; email: string; displayName: string | null; suspendedAt: Date; suspendedReason: string | null; suspendedById: string | null; bannedAt: Date | null; suspensionContactedAt: Date | null }> {
    const user = await this.prisma.user.findUnique({ where: { email: normalizeEmail(emailRaw) } });
    if (user?.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      throw new UnauthorizedException({ code: "ACCOUNT_TEMPORARILY_LOCKED", message: "Too many failed sign-in attempts. Try again later." });
    }
    const matches = await verifyPassword(password, user?.passwordHash ?? (await DUMMY_PASSWORD_HASH_PROMISE));
    if (!user || !user.passwordHash || !matches) {
      if (user) await this.recordFailedAttempt(user.id, user.failedLoginAttempts);
      throw invalidCredentials();
    }
    if (user.failedLoginAttempts > 0 || user.lockedUntil) {
      await this.prisma.user.update({ where: { id: user.id }, data: { failedLoginAttempts: 0, lockedUntil: null } });
    }
    if (!user.suspendedAt) throw new ConflictException({ code: "NOT_SUSPENDED", message: "This account is not suspended." });
    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      suspendedAt: user.suspendedAt,
      suspendedReason: user.suspendedReason,
      suspendedById: user.suspendedById,
      bannedAt: user.bannedAt,
      suspensionContactedAt: user.suspensionContactedAt,
    };
  }

  /**
   * ACC-08 — deactivate. Reversible, and nothing is destroyed.
   *
   * Every session is revoked, including the one making the request: the
   * learner asked to stop being signed in everywhere, and leaving the current
   * device signed in would be answering a different question.
   */
  async deactivate(userId: string, request: ConfirmPasswordRequest): Promise<void> {
    await this.assertPassword(userId, request.password);

    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: userId }, data: { deactivatedAt: new Date() } }),
      this.prisma.session.deleteMany({ where: { userId } }),
    ]);
  }

  /**
   * Reactivation is a separate, explicit call rather than something a login
   * does silently. Someone who deactivated to take a break should not have
   * that undone by a stray sign-in attempt — and a product that quietly
   * reverses a deliberate decision is not one to trust with the irreversible
   * one next door.
   */
  async reactivate(request: LoginRequest, userAgent: string | null): Promise<SessionIssued> {
    const email = normalizeEmail(request.email);
    const user = await this.prisma.user.findUnique({ where: { email } });

    // Same lockout as sign-in: reactivate also answers differently once the
    // password is right (and, for a suspended account, with 403), so it must not
    // be a way to guess passwords without limit.
    if (user?.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      throw new UnauthorizedException({ code: "ACCOUNT_TEMPORARILY_LOCKED", message: "Too many failed sign-in attempts. Try again later." });
    }
    const storedHash = user?.passwordHash ?? (await DUMMY_PASSWORD_HASH_PROMISE);
    const matches = await verifyPassword(request.password, storedHash);
    if (!user || !user.passwordHash || !matches) {
      if (user) await this.recordFailedAttempt(user.id, user.failedLoginAttempts);
      throw invalidCredentials();
    }

    // ADM-01: reactivation undoes the learner's own deactivation and nothing
    // else. A suspension is an admin's decision; this path must never lift it.
    if (user.suspendedAt) throw user.bannedAt ? accountBanned() : accountSuspended();

    await this.prisma.user.update({
      where: { id: user.id },
      data: { deactivatedAt: null, failedLoginAttempts: 0, lockedUntil: null },
    });

    const token = await this.issueSession(user.id, userAgent);
    return { token, account: toAccountView({ ...user, deactivatedAt: null }) };
  }

  /**
   * ACC-08 — delete. Irreversible, and it really deletes.
   *
   * The row goes, and BE-02 §2.8's cascade takes attempts, responses, saved
   * vocabulary, provenance, review logs and sessions with it in one statement
   * — which is the reason that cascade was written the way it was.
   *
   * The shared `VocabularyItem` survives, because BE-02 restricts deleting one
   * another learner still has saved. Identity is shared; one learner leaving
   * must not remove another learner's word.
   *
   * No anonymised tombstone is kept. Retaining someone's learning history
   * minus their name, after they asked for it to be gone, in order to serve an
   * analytics feature that does not exist, is not a trade this product gets to
   * make on their behalf. If aggregate retention is ever wanted it needs a
   * consent story, and `PROG-03` owns that conversation.
   *
   * Speaking recordings are the one thing the cascade cannot reach: the rows
   * go with it, but the audio lives in object storage. So the audio is
   * deleted first, and if that fails the account is not deleted — a learner
   * who is told their account is gone must not still have their voice on a
   * server. They can simply try again.
   */
  async deleteAccount(userId: string, request: ConfirmPasswordRequest): Promise<void> {
    await this.assertPassword(userId, request.password);

    const recordings = await this.prisma.speakingRecording.findMany({
      where: { userId },
      select: { storageKey: true },
    });
    // ACC-11: the profile picture lives in storage too, and goes the same way.
    const owner = await this.prisma.user.findUnique({ where: { id: userId }, select: { avatarKey: true } });
    const storedKeys = [...recordings.map((recording) => recording.storageKey), ...(owner?.avatarKey ? [owner.avatarKey] : [])];
    if (storedKeys.length > 0) {
      if (!this.storage.isConfigured) throw storageNotConfigured();
      for (const key of storedKeys) await this.storage.delete(key);
    }

    await this.prisma.user.delete({ where: { id: userId } });
  }

  /**
   * ACC-11 — set the profile picture. The new picture is stored before the
   * old one is removed, so a failed upload never leaves the learner with none.
   */
  async setAvatar(userId: string, file: { buffer: Buffer; size: number } | undefined): Promise<AccountView> {
    if (!this.storage.isConfigured) throw storageNotConfigured();
    if (!file || file.size === 0) {
      throw new BadRequestException({ code: "AVATAR_REQUIRED", message: "Choose a picture to upload." });
    }
    if (file.size > MAX_AVATAR_BYTES) {
      throw new PayloadTooLargeException({ code: "AVATAR_TOO_LARGE", message: "The picture is larger than 1 MB." });
    }
    const type = detectAvatarType(file.buffer);
    if (!type) {
      throw new UnsupportedMediaTypeException({ code: "AVATAR_UNSUPPORTED", message: "Use a PNG, JPEG or WebP picture." });
    }

    const previous = await this.prisma.user.findUnique({ where: { id: userId }, select: { avatarKey: true } });
    const key = `avatars/${userId}/${randomUUID()}.${type.extension}`;
    await this.storage.put(key, file.buffer, type.mime);
    const user = await this.prisma.user.update({ where: { id: userId }, data: { avatarKey: key, avatarUpdatedAt: new Date() } });
    if (previous?.avatarKey) await this.storage.delete(previous.avatarKey).catch(() => undefined);
    return toAccountView(user);
  }

  async removeAvatar(userId: string): Promise<AccountView> {
    const previous = await this.prisma.user.findUnique({ where: { id: userId }, select: { avatarKey: true } });
    if (previous?.avatarKey) {
      if (!this.storage.isConfigured) throw storageNotConfigured();
      await this.storage.delete(previous.avatarKey);
    }
    const user = await this.prisma.user.update({ where: { id: userId }, data: { avatarKey: null, avatarUpdatedAt: new Date() } });
    return toAccountView(user);
  }

  /** The caller's own picture, or null when there is none. */
  async readAvatar(userId: string): Promise<{ body: Buffer; contentType: string } | null> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { avatarKey: true } });
    if (!user?.avatarKey || !this.storage.isConfigured) return null;
    return { body: await this.storage.get(user.avatarKey), contentType: mimeForAvatarKey(user.avatarKey) };
  }

  async getAccount(userId: string): Promise<(AccountView & { placementRequired: boolean }) | null> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) return null;
    // PLAN-01b: derived, never stored. Only learners are gated, and only until their first result.
    const placementRequired = user.role === "LEARNER" && (await this.prisma.placementResult.count({ where: { userId } })) === 0;
    return { ...toAccountView(user), placementRequired };
  }

  /**
   * ACC-02 — updates the one field a learner owns about themselves.
   *
   * Scoped by id from the resolved session, never from the request, so there
   * is no shape of call that edits somebody else's account.
   */
  async updateAccount(userId: string, request: UpdateAccountRequest): Promise<AccountView> {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(request.displayName === undefined ? {} : { displayName: request.displayName }),
      },
    });

    return toAccountView(user);
  }

  // --- helpers ---------------------------------------------------------------

  /**
   * Re-checks the password for an action a session alone should not authorise.
   * Throws the same `INVALID_CREDENTIALS` as login, so a wrong password here
   * reads the same way it does everywhere else.
   */
  private async assertPassword(userId: string, password: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { passwordHash: true },
    });

    const storedHash = user?.passwordHash ?? (await DUMMY_PASSWORD_HASH_PROMISE);
    if (!user?.passwordHash || !(await verifyPassword(password, storedHash))) {
      throw invalidCredentials();
    }
  }

  private async issueSession(userId: string, userAgent: string | null): Promise<string> {
    const token = createSessionToken();

    await this.prisma.session.create({
      data: {
        userId,
        tokenHash: hashSessionToken(token),
        expiresAt: new Date(Date.now() + SESSION_ABSOLUTE_LIFETIME_MS),
        // Truncated: a client controls this string, and it is only ever
        // displayed back to the learner who owns the session.
        userAgent: userAgent ? userAgent.slice(0, 400) : null,
      },
    });
    // NOTIF-02: "a new sign-in" when this browser is new to the account.
    await this.notifications.recordSignIn(userId, userAgent);

    return token;
  }

  private async recordFailedAttempt(userId: string, current: number): Promise<void> {
    const attempts = current + 1;

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        failedLoginAttempts: attempts,
        lockedUntil: attempts >= MAX_FAILED_ATTEMPTS ? new Date(Date.now() + LOCKOUT_MS) : null,
      },
    });
  }
}

/** ADM-01 — 403, not 401: the credentials were right, the account is not allowed in. */
function accountSuspended(): ForbiddenException {
  return new ForbiddenException({
    code: "ACCOUNT_SUSPENDED",
    message: "This account has been suspended. You can appeal the suspension.",
    details: { contactEmail: adminContactEmail() },
  });
}

/** ADM-01 — a permanent ban: the appeal form is closed, only the contact address is left. */
export function accountBanned(): ForbiddenException {
  return new ForbiddenException({
    code: "ACCOUNT_BANNED",
    message: "This account has been permanently banned.",
    details: { contactEmail: adminContactEmail() },
  });
}

function invalidCredentials(): UnauthorizedException {
  return new UnauthorizedException({
    code: "INVALID_CREDENTIALS",
    message: "Email or password is incorrect.",
  });
}

/**
 * Lower-cased and trimmed. Addresses are case-insensitive in practice, and a
 * learner who registers as `Mai@example.com` and signs in as
 * `mai@example.com` must reach the same account rather than be told their
 * password is wrong.
 */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: unknown }).code === "P2002"
  );
}

function toAccountView(user: {
  id: string;
  email: string;
  displayName: string | null;
  role: AuthenticatedUser["role"];
  emailVerified: boolean;
  createdAt: Date;
  deactivatedAt?: Date | null;
  avatarKey?: string | null;
  avatarUpdatedAt?: Date | null;
}): AccountView {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    emailVerified: user.emailVerified,
    avatarUrl: user.avatarKey ? `/api/v1/auth/avatar?v=${(user.avatarUpdatedAt ?? user.createdAt).getTime()}` : null,
    createdAt: user.createdAt.toISOString(),
  };
}
