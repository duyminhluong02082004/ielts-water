import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { MessagingModule } from "../messaging/messaging.module";
import { PaymentsModule } from "../payments/payments.module";
import { PrismaModule } from "../prisma/prisma.module";
import { StorageModule } from "../storage/storage.module";
import { AdminAuditService } from "./admin-audit.service";
import { AdminContentService } from "./admin-content.service";
import { AdminOverviewService } from "./admin-overview.service";
import { AdminUsersService } from "./admin-users.service";
import { AdminAppealsController, AdminAuditController, AdminContentController, AdminOverviewController, AdminUsersController, PublicAppealsController } from "./admin.controller";
import { AppealsService } from "./appeals.service";
import { AutoLockService } from "./auto-lock.service";
import { ModerationNoticeService } from "./moderation-notices.service";
import { SuspensionSweepService } from "./suspension-sweep.service";
import { UserSuspensionService } from "./user-suspension.service";

/**
 * ADM-01 — the admin area: overview, users, roles, suspension and bans,
 * appeals and the audit feed. Imported by CommunityModule, which hands
 * suspensions from the moderation queue to UserSuspensionService; this module
 * never imports CommunityModule back.
 */
@Module({
  imports: [AuthModule, PrismaModule, PaymentsModule, MessagingModule, StorageModule],
  controllers: [AdminOverviewController, AdminContentController, AdminUsersController, AdminAuditController, AdminAppealsController, PublicAppealsController],
  providers: [AdminOverviewService, AdminContentService, AdminUsersService, AdminAuditService, AppealsService, UserSuspensionService, AutoLockService, ModerationNoticeService, SuspensionSweepService],
  exports: [UserSuspensionService, AutoLockService, ModerationNoticeService],
})
export class AdminModule {}
