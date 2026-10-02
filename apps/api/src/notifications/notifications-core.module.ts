import { Global, Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { NotificationsService } from "./notifications.service";

/**
 * NOTIF-02 — the sending side, global: every feature that owns an event sends
 * its own notification (NOTIF-01 §5), AuthModule included. It depends on
 * nothing but the database, so no feature module ever cycles through it.
 */
@Global()
@Module({
  imports: [PrismaModule],
  providers: [NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsCoreModule {}
