import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PaymentsModule } from "../payments/payments.module";
import { PrismaModule } from "../prisma/prisma.module";
import { AdminDisputesController, BookingsController } from "./bookings.controller";
import { BookingsService } from "./bookings.service";
import { DisputesService } from "./disputes.service";
import { ReviewsService } from "./reviews.service";

/** TUT-02 — tutor availability, booking and cancelling. */
@Module({
  imports: [AuthModule, PrismaModule, PaymentsModule],
  controllers: [BookingsController, AdminDisputesController],
  providers: [BookingsService, DisputesService, ReviewsService],
})
export class BookingsModule {}
