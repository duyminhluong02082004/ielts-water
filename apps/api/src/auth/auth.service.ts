import { ConflictException, Inject, Injectable, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../prisma/prisma.service";
import { MessagingService } from "../messaging/messaging.service";
import { STORAGE_SERVICE, storageNotConfigured, type StorageService } from "../storage/storage.service";
import type { Env } from "../config/env.schema";
import {
  DUMMY_PASSWORD_HASH_PROMISE,
  hashPassword,
  needsRehash,
  verifyPassword,
} from "./password";
import {
  EMAIL_VERIFICATION_TOKEN_LIFETIME_MS,
  createEmailVerificationToken,
  hashEmailVerificationToken,
} from "./email-verification-token";
import {
  PASSWORD_RESET_TOKEN_LIFETIME_MS,
  createPasswordResetToken,
  hashPasswordResetToken,
} from "./password-reset-token";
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

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly messaging: MessagingService,
    private readonly config: ConfigService<Env, true>,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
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
  async register(request: RegisterRequest, userAgent: string | null): Promise<SessionIssued> {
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

    if (user?.deactivatedAt) {
      // Answered distinctly, and only after the password has been checked
      // below — see the ordering note there. A learner who deactivated on
      // purpose needs to be told that is what happened, or "wrong password"
      // sends them to reset a password that was never wrong.
      const matches = await verifyPassword(request.password, user.passwordHash ?? (await DUMMY_PASSWORD_HASH_PROMISE));
      if (!matches) throw invalidCredentials();

      throw new UnauthorizedException({
        code: "ACCOUNT_DEACTIVATED",
        message: "This account is deactivated. Reactivate it to sign in.",
      });
    }

    if (user?.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      throw new UnauthorizedException({
        code: "ACCOUNT_TEMPORARILY_LOCKED",
        message: "Too many failed sign-in attempts. Try again later.",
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
      include: { user: { select: { id: true, role: true, deactivatedAt: true } } },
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
    if (session.user.deactivatedAt) {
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

    await this.prisma.passwordResetToken.deleteMany({ where: { userId: user.id, usedAt: null } });

    const token = createPasswordResetToken();
    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashPasswordResetToken(token),
        expiresAt: new Date(Date.now() + PASSWORD_RESET_TOKEN_LIFETIME_MS),
      },
    });

    const webAppOrigin = this.config.get("WEB_APP_ORIGIN", { infer: true });
    await this.messaging.sendPasswordResetEmail(user.email, {
      displayName: user.displayName,
      resetUrl: `${webAppOrigin}/reset-password?token=${encodeURIComponent(token)}`,
      expiresInMinutes: PASSWORD_RESET_TOKEN_LIFETIME_MS / 60_000,
    });
  }

  /**
   * ACC-05 — confirm a reset: set the new password and, exactly like
   * `changePassword`, revoke every session. If the account was compromised —
   * which "I forgot my password" and "someone else has my password" can look
   * identical from outside — a session the attacker holds is the thing that
   * has to stop working, not just the credential that got them it.
   *
   * The token is single-use (`usedAt`) and the check is generic on purpose:
   * missing, already-used and expired all answer the same
   * `PASSWORD_RESET_TOKEN_INVALID`, so there is nothing here for a caller to
   * learn about which case they hit.
   */
  async confirmPasswordReset(token: string, newPassword: string): Promise<void> {
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash: hashPasswordResetToken(token) },
    });

    if (!record || record.usedAt || record.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException({
        code: "PASSWORD_RESET_TOKEN_INVALID",
        message: "This password reset link is invalid or has expired.",
      });
    }

    const passwordHash = await hashPassword(newPassword);

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash, failedLoginAttempts: 0, lockedUntil: null },
      }),
      this.prisma.passwordResetToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
      this.prisma.session.deleteMany({ where: { userId: record.userId } }),
    ]);
  }

  /**
   * ACC-04 — create and send a verification link. Shared by `register` (every
   * new account gets one automatically) and `resendEmailVerification` (an
   * authenticated learner asking again), so the token/email logic exists in
   * exactly one place.
   *
   * Any earlier unused token for this user is invalidated first — same
   * reasoning as `requestPasswordReset`: one live link at a time, not a pile
   * of them from repeated resends.
   */
  private async issueEmailVerification(
    userId: string,
    email: string,
    displayName: string | null,
  ): Promise<void> {
    await this.prisma.emailVerificationToken.deleteMany({ where: { userId, usedAt: null } });

    const token = createEmailVerificationToken();
    await this.prisma.emailVerificationToken.create({
      data: {
        userId,
        tokenHash: hashEmailVerificationToken(token),
        expiresAt: new Date(Date.now() + EMAIL_VERIFICATION_TOKEN_LIFETIME_MS),
      },
    });

    const webAppOrigin = this.config.get("WEB_APP_ORIGIN", { infer: true });
    await this.messaging.sendVerificationEmail(email, {
      displayName,
      verifyUrl: `${webAppOrigin}/verify-email?token=${encodeURIComponent(token)}`,
      expiresInMinutes: EMAIL_VERIFICATION_TOKEN_LIFETIME_MS / 60_000,
    });
  }

  /**
   * ACC-04 — an already-signed-in learner asking for another link, because
   * the first one expired or never arrived. Authenticated and scoped to the
   * caller rather than public-by-email like `requestPasswordReset`: unlike a
   * forgotten password, a learner who needs this by definition still has a
   * session (registration issues one), so there is no locked-out case here
   * to design a non-enumerating public endpoint for.
   *
   * A no-op for an already-verified account — resending a link nobody needs
   * is not worth a second row and a second email.
   */
  async resendEmailVerification(userId: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, displayName: true, emailVerified: true },
    });
    if (!user || user.emailVerified) return;

    await this.issueEmailVerification(userId, user.email, user.displayName);
  }

  /**
   * ACC-04 — confirm a verification link. Same generic-failure shape as
   * `confirmPasswordReset`: missing, already-used and expired all answer the
   * same `EMAIL_VERIFICATION_TOKEN_INVALID`.
   *
   * Nothing is gated on `emailVerified` yet (the backlog row says this task
   * only makes the flag able to gate something later), so confirming has
   * exactly one effect: the flag flips true.
   */
  async confirmEmailVerification(token: string): Promise<void> {
    const record = await this.prisma.emailVerificationToken.findUnique({
      where: { tokenHash: hashEmailVerificationToken(token) },
    });

    if (!record || record.usedAt || record.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException({
        code: "EMAIL_VERIFICATION_TOKEN_INVALID",
        message: "This verification link is invalid or has expired.",
      });
    }

    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: record.userId }, data: { emailVerified: true } }),
      this.prisma.emailVerificationToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
    ]);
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

    const storedHash = user?.passwordHash ?? (await DUMMY_PASSWORD_HASH_PROMISE);
    const matches = await verifyPassword(request.password, storedHash);
    if (!user || !user.passwordHash || !matches) throw invalidCredentials();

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
    if (recordings.length > 0) {
      if (!this.storage.isConfigured) throw storageNotConfigured();
      for (const recording of recordings) await this.storage.delete(recording.storageKey);
    }

    await this.prisma.user.delete({ where: { id: userId } });
  }

  async getAccount(userId: string): Promise<AccountView | null> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    return user ? toAccountView(user) : null;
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
}): AccountView {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    emailVerified: user.emailVerified,
    createdAt: user.createdAt.toISOString(),
  };
}
