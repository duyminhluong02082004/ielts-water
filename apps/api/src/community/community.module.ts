import { Module } from "@nestjs/common";
import { AdminModule } from "../admin/admin.module";
import { StorageModule } from "../storage/storage.module";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { ProgressModule } from "../progress/progress.module";
import { AchievementsService } from "./achievements.service";
import { CommunityController, ModerationController, PublicProfileController } from "./community.controller";
import { CommunityService } from "./community.service";
import { ModerationService } from "./moderation.service";

/** SOC-01 — posts, comments, votes, reports and the moderation queue; SOC-02 — journal entries and achievements. */
@Module({
  imports: [AuthModule, PrismaModule, ProgressModule, AdminModule, StorageModule],
  controllers: [CommunityController, ModerationController, PublicProfileController],
  providers: [CommunityService, ModerationService, AchievementsService],
  exports: [CommunityService],
})
export class CommunityModule {}
