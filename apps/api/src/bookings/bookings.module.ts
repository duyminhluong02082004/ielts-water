import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PaymentsModule } from "../payments/payments.module";
import { PrismaModule } from "../prisma/prisma.module";
import { BookingsController } from "./bookings.controller";
import { BookingsService } from "./bookings.service";

/** TUT-02 — tutor availability, booking and cancelling. */
@Module({
  imports: [AuthModule, PrismaModule, PaymentsModule],
  controllers: [BookingsController],
  providers: [BookingsService],
})
export class BookingsModule {}
