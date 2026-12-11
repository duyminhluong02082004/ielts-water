import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PaymentsModule } from "../payments/payments.module";
import { PrismaModule } from "../prisma/prisma.module";
import { PremiumController } from "./premium.controller";
import { PremiumService } from "./premium.service";

/** PREM-01 — the Premium plan and its checkout. The caps live in EntitlementModule (global). */
@Module({
  imports: [AuthModule, PaymentsModule, PrismaModule],
  controllers: [PremiumController],
  providers: [PremiumService],
})
export class PremiumModule {}
