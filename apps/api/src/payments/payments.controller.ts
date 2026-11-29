import { Controller, Get, HttpCode, NotFoundException, Param, ParseUUIDPipe, Post, Req, UnauthorizedException, UseGuards, type RawBodyRequest } from "@nestjs/common";
import type { Request } from "express";
import { AuthenticatedUserGuard, CurrentUser, type AuthenticatedUser } from "../auth/current-user";
import { Roles } from "../auth/roles.decorator";
import { InvalidSignatureError } from "./payment-provider";
import { PaymentsService } from "./payments.service";

/**
 * /api/v1/payments/webhook/:provider — where a payment provider tells us a
 * payment happened. No session (the provider is not a user): the signature
 * over the raw body is the only credential, checked before anything else.
 */
@Controller("payments")
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Post("webhook/:provider")
  @HttpCode(200)
  async webhook(@Param("provider") provider: string, @Req() request: RawBodyRequest<Request>) {
    if (provider !== this.payments.provider.name || !this.payments.provider.available) throw new NotFoundException({ code: "UNKNOWN_PROVIDER", message: "Unknown payment provider." });
    try {
      const result = await this.payments.handleWebhook(request.headers, request.rawBody?.toString("utf8") ?? "");
      // SePay counts a delivery as done only for exactly {"success": true} (developer.sepay.vn, "Valid response"); payOS wants any 2XX.
      return provider === "sepay" || provider === "payos" ? { success: true } : result;
    } catch (error) {
      if (error instanceof InvalidSignatureError || error instanceof SyntaxError) throw new UnauthorizedException({ code: "BAD_SIGNATURE", message: "The webhook could not be verified." });
      throw error;
    }
  }
}

/** /api/v1/admin/payments — money by account and the latest orders. Admins only. */
@Controller("admin/payments")
@UseGuards(AuthenticatedUserGuard)
@Roles("ADMIN")
export class AdminPaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Get()
  overview() {
    return this.payments.overview();
  }

  /** PAY-03: the admin has sent a bank-transfer refund back by hand. */
  @Post(":id/manual-refund-done")
  @HttpCode(200)
  manualRefundDone(@CurrentUser() user: AuthenticatedUser, @Param("id", new ParseUUIDPipe()) id: string) {
    return this.payments.markManualRefundDone(user.id, id);
  }

  /** PAY-03: the admin has dealt with money that arrived and could not be applied to an order. */
  @Post("events/:id/resolve")
  @HttpCode(200)
  resolveUnapplied(@CurrentUser() user: AuthenticatedUser, @Param("id", new ParseUUIDPipe()) id: string) {
    return this.payments.resolveUnapplied(user.id, id);
  }
}
