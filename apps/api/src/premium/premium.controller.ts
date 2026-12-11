import { Body, Controller, Get, HttpCode, Post, UseGuards } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AuthenticatedUserGuard, CurrentUser, type AuthenticatedUser } from "../auth/current-user";
import type { Env } from "../config/env.schema";
import { ZodBodyPipe } from "../common/validation/zod-body.pipe";
import { PremiumService } from "./premium.service";
import { CheckoutBodySchema, type CheckoutBody, type CheckoutResource, type PlansResource, type PremiumMeResource } from "./premium.schema";

/** PREM-01. Nothing here takes a user id or an amount: the plan and the price are the server's, the user is the session's. */
@Controller("premium")
export class PremiumController {
  constructor(
    private readonly premium: PremiumService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** Public: what Premium costs and what each tier gets. */
  @Get("plans")
  plans(): PlansResource {
    return this.premium.plans();
  }

  @Get("me")
  @UseGuards(AuthenticatedUserGuard)
  me(@CurrentUser() user: AuthenticatedUser): Promise<PremiumMeResource> {
    return this.premium.me(user.id);
  }

  @Post("checkout")
  @HttpCode(201)
  @UseGuards(AuthenticatedUserGuard)
  checkout(@CurrentUser() user: AuthenticatedUser, @Body(new ZodBodyPipe(CheckoutBodySchema)) body: CheckoutBody): Promise<CheckoutResource> {
    void body; // validated only: the plan and the price are the server's
    return this.premium.checkout(user.id, `${this.config.get("WEB_APP_ORIGIN", { infer: true }).replace(/\/+$/, "")}/premium`);
  }
}
