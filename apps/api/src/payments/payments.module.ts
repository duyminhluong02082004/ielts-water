import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { PAYMENT_PROVIDER, createPaymentProvider } from "./payment-provider";
import { AdminPaymentsController, PaymentsController } from "./payments.controller";
import { PaymentsService } from "./payments.service";

/** PAY-01 — the payment provider adapter, webhooks, refunds and the ledger. */
@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [PaymentsController, AdminPaymentsController],
  providers: [PaymentsService, { provide: PAYMENT_PROVIDER, useFactory: () => createPaymentProvider(process.env) }],
  exports: [PaymentsService],
})
export class PaymentsModule {}
