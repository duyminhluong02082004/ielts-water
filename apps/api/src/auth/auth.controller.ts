import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Patch,
  Post,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ConfigService } from "@nestjs/config";
import type { Request, Response } from "express";
import type { Env } from "../config/env.schema";
import { ZodBodyPipe } from "../common/validation/zod-body.pipe";
import {
  AuthenticatedUserGuard,
  CurrentUser,
  type AuthenticatedUser,
} from "./current-user";
import { AuthService, type AccountView, type SessionView } from "./auth.service";
import {
  ChangePasswordRequestSchema,
  ResendEmailCodeRequestSchema,
  VerifyEmailCodeRequestSchema,
  ConfirmPasswordRequestSchema,
  ConfirmPasswordResetRequestSchema,
  LoginRequestSchema,
  RegisterRequestSchema,
  RequestPasswordResetRequestSchema,
  UpdateAccountRequestSchema,
  type ChangePasswordRequest,
  type ResendEmailCodeRequest,
  type VerifyEmailCodeRequest,
  type ConfirmPasswordRequest,
  type ConfirmPasswordResetRequest,
  type LoginRequest,
  type RegisterRequest,
  type RequestPasswordResetRequest,
  type UpdateAccountRequest,
} from "./auth.schema";
import { clearSessionCookie, readSessionCookie, setSessionCookie } from "./session";
import { MAX_AVATAR_BYTES } from "./avatar";

/**
 * /api/v1/auth — ACC-01.
 *
 * The session token is returned **only** as an httpOnly cookie and never in a
 * response body. A body-returned token would end up in `localStorage`, which
 * is readable by any script that gets onto the page; the point of the cookie
 * is that it is not. That also means the browser client needs no token
 * handling at all — `credentials: "include"` and the browser does the rest.
 */
@Controller("auth")
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  private get isProduction(): boolean {
    return this.config.get("NODE_ENV", { infer: true }) === "production";
  }

  /**
   * 201 + session cookie, or — when email verification is required (ACC-09)
   * — 202 `{ verificationRequired, email }` with no session: a code has been
   * emailed, and POST /auth/email-verification/verify signs in.
   */
  @Post("register")
  @HttpCode(201)
  async register(
    @Body(new ZodBodyPipe(RegisterRequestSchema)) body: RegisterRequest,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AccountView | { verificationRequired: true; email: string }> {
    const outcome = await this.auth.register(body, userAgentOf(request));
    if ("verificationRequired" in outcome) {
      response.status(202);
      return outcome;
    }
    setSessionCookie(response, outcome.token, { isProduction: this.isProduction });
    return outcome.account;
  }

  /**
   * 200, not 201: logging in creates a session, but the resource the caller
   * addressed is their account, which already existed.
   */
  @Post("login")
  @HttpCode(200)
  async login(
    @Body(new ZodBodyPipe(LoginRequestSchema)) body: LoginRequest,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AccountView> {
    const { token, account } = await this.auth.login(body, userAgentOf(request));
    setSessionCookie(response, token, { isProduction: this.isProduction });
    return account;
  }

  /**
   * Deliberately **not** behind the guard, and it always answers 204.
   *
   * Logging out with an expired or missing session is not an error — it is
   * the state the caller was asking for. Returning 401 here would leave a
   * learner whose session had already lapsed with a "sign out" button that
   * appears to fail, and their cookie still sitting in the browser. The
   * cookie is cleared either way.
   */
  @Post("logout")
  @HttpCode(204)
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.auth.logout(readSessionCookie(request));
    clearSessionCookie(response, { isProduction: this.isProduction });
  }

  /**
   * Who the caller is. The web app uses this on load to decide whether the
   * header shows an account or a sign-in link, so `401` is the normal,
   * expected answer for a signed-out visitor rather than an error worth
   * reporting.
   */
  @Get("me")
  @UseGuards(AuthenticatedUserGuard)
  async me(@CurrentUser() user: AuthenticatedUser): Promise<(AccountView & { placementRequired: boolean }) | null> {
    return this.auth.getAccount(user.id);
  }

  /**
   * ACC-02 — edit your own account. The id comes from the resolved session and
   * from nowhere else, so there is no request shape that edits another.
   */
  @Patch("me")
  @UseGuards(AuthenticatedUserGuard)
  async updateMe(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodBodyPipe(UpdateAccountRequestSchema)) body: UpdateAccountRequest,
  ): Promise<AccountView> {
    return this.auth.updateAccount(user.id, body);
  }

  /**
   * ACC-11 — the profile picture. Multipart field "avatar"; the multer limit
   * stops an oversize body while it streams in, and the service checks the
   * file's real type from its bytes.
   */
  @Post("avatar")
  @HttpCode(200)
  @UseGuards(AuthenticatedUserGuard)
  @UseInterceptors(FileInterceptor("avatar", { limits: { fileSize: MAX_AVATAR_BYTES, files: 1, fields: 0 } }))
  uploadAvatar(@CurrentUser() user: AuthenticatedUser, @UploadedFile() file: Express.Multer.File | undefined): Promise<AccountView> {
    return this.auth.setAvatar(user.id, file);
  }

  @Delete("avatar")
  @UseGuards(AuthenticatedUserGuard)
  removeAvatar(@CurrentUser() user: AuthenticatedUser): Promise<AccountView> {
    return this.auth.removeAvatar(user.id);
  }

  /**
   * The caller's own picture. Its URL carries a version (`?v=`), so it may be
   * cached for long; a new picture is a new URL.
   */
  @Get("avatar")
  @UseGuards(AuthenticatedUserGuard)
  async avatar(@CurrentUser() user: AuthenticatedUser, @Res() response: Response): Promise<void> {
    const avatar = await this.auth.readAvatar(user.id);
    if (!avatar) {
      response.status(404).json({ error: { code: "AVATAR_NOT_FOUND", message: "No profile picture." } });
      return;
    }
    response.set({ "Content-Type": avatar.contentType, "Cache-Control": "private, max-age=31536000, immutable", "Content-Length": String(avatar.body.length) });
    response.end(avatar.body);
  }

  /**
   * ACC-06 — change password. 204: there is nothing useful to return, and the
   * one thing that changed (the session) travels in the cookie.
   */
  @Post("password")
  @HttpCode(204)
  @UseGuards(AuthenticatedUserGuard)
  async changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodBodyPipe(ChangePasswordRequestSchema)) body: ChangePasswordRequest,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const token = await this.auth.changePassword(user.id, body, userAgentOf(request));
    setSessionCookie(response, token, { isProduction: this.isProduction });
  }

  /**
   * ACC-05 — request a reset link. `202`, not `204`: the request was
   * accepted, but whether an email actually goes out is deliberately not
   * something this response confirms — see `AuthService.requestPasswordReset`.
   * Not behind the guard: a learner asking for this has no session, which is
   * the whole reason they are here.
   */
  @Post("password-reset/request")
  @HttpCode(202)
  async requestPasswordReset(
    @Body(new ZodBodyPipe(RequestPasswordResetRequestSchema)) body: RequestPasswordResetRequest,
  ): Promise<void> {
    await this.auth.requestPasswordReset(body.email);
  }

  /**
   * ACC-05 — confirm a reset. Also not behind the guard: the token in the
   * body is the credential here, not a session cookie there isn't one of.
   */
  @Post("password-reset/confirm")
  @HttpCode(204)
  async confirmPasswordReset(
    @Body(new ZodBodyPipe(ConfirmPasswordResetRequestSchema)) body: ConfirmPasswordResetRequest,
  ): Promise<void> {
    await this.auth.confirmPasswordReset(body.email, body.code, body.newPassword);
  }

  /**
   * ACC-04 — resend a verification link. Behind the guard, unlike the
   * password-reset request above: a learner needing this by definition still
   * has a session (registration issues one automatically), so there is no
   * locked-out case to design a non-enumerating public endpoint for.
   */
  @Post("email-verification/resend")
  @HttpCode(204)
  @UseGuards(AuthenticatedUserGuard)
  async resendEmailVerification(@CurrentUser() user: AuthenticatedUser): Promise<void> {
    await this.auth.resendEmailVerification(user.id);
  }

  /**
   * ACC-09 — confirm the email with its emailed code, and sign in. Not
   * behind the guard: right after registering there is no session yet.
   */
  @Post("email-verification/verify")
  @HttpCode(200)
  async verifyEmailCode(
    @Body(new ZodBodyPipe(VerifyEmailCodeRequestSchema)) body: VerifyEmailCodeRequest,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AccountView> {
    const { token, account } = await this.auth.verifyEmailCode(body.email, body.code, userAgentOf(request));
    setSessionCookie(response, token, { isProduction: this.isProduction });
    return account;
  }

  /**
   * ACC-09 — another verification code for someone not signed in yet. Public,
   * so always 202 whatever it finds, and rate limited by the resend cooldown.
   */
  @Post("email-verification/resend-code")
  @HttpCode(202)
  async resendEmailCode(@Body(new ZodBodyPipe(ResendEmailCodeRequestSchema)) body: ResendEmailCodeRequest): Promise<void> {
    await this.auth.resendEmailVerificationTo(body.email);
  }

  /**
   * ACC-08 — deactivate. Reversible; nothing is destroyed. The cookie is
   * cleared because every session, including this one, has just been revoked.
   */
  @Post("deactivate")
  @HttpCode(204)
  @UseGuards(AuthenticatedUserGuard)
  async deactivate(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodBodyPipe(ConfirmPasswordRequestSchema)) body: ConfirmPasswordRequest,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.auth.deactivate(user.id, body);
    clearSessionCookie(response, { isProduction: this.isProduction });
  }

  /**
   * ACC-08 — reactivate, and sign in. Not behind the guard: a deactivated
   * learner has no session, which is the whole point.
   */
  @Post("reactivate")
  @HttpCode(200)
  async reactivate(
    @Body(new ZodBodyPipe(LoginRequestSchema)) body: LoginRequest,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AccountView> {
    const { token, account } = await this.auth.reactivate(body, userAgentOf(request));
    setSessionCookie(response, token, { isProduction: this.isProduction });
    return account;
  }

  /**
   * ACC-08 — delete. Irreversible.
   *
   * `POST` rather than `DELETE /auth/me`, because it carries a body: the
   * password that authorises it. A `DELETE` with a body is legal but widely
   * mishandled by proxies and clients, and this is the one request in the app
   * that must not be quietly stripped of its confirmation.
   */
  @Post("delete")
  @HttpCode(204)
  @UseGuards(AuthenticatedUserGuard)
  async deleteAccount(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodBodyPipe(ConfirmPasswordRequestSchema)) body: ConfirmPasswordRequest,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.auth.deleteAccount(user.id, body);
    clearSessionCookie(response, { isProduction: this.isProduction });
  }

  /**
   * ACC-07 — the learner's own sessions. `GET`, so the Origin guard leaves it
   * alone; it changes nothing.
   */
  @Get("sessions")
  @UseGuards(AuthenticatedUserGuard)
  async sessions(
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<{ items: SessionView[] }> {
    // `{ items }` rather than a bare array, per PLAT-02 §4.1 — a collection is
    // an object so it can gain fields later without becoming a breaking change.
    // No cursor: a learner has a handful of sessions, not a pageable history.
    return { items: await this.auth.listSessions(user.id, readSessionCookie(request)) };
  }

  /**
   * ACC-07 — end every session except this one. The cookie is deliberately
   * NOT cleared: staying signed in here is the entire point.
   */
  @Post("sessions/revoke-others")
  @HttpCode(204)
  @UseGuards(AuthenticatedUserGuard)
  async revokeOtherSessions(
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<void> {
    await this.auth.revokeOtherSessions(user.id, readSessionCookie(request));
  }

  /** Sign out everywhere, this device included — a different intent from above. */
  @Post("logout-all")
  @HttpCode(204)
  @UseGuards(AuthenticatedUserGuard)
  async logoutAll(
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.auth.logoutEverywhere(user.id);
    clearSessionCookie(response, { isProduction: this.isProduction });
  }
}

function userAgentOf(request: Request): string | null {
  const value = request.headers["user-agent"];
  return typeof value === "string" ? value : null;
}
