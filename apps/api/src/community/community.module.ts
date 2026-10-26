import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { CommunityController, ModerationController, PublicProfileController } from "./community.controller";
import { CommunityService } from "./community.service";
import { ModerationService } from "./moderation.service";

/** SOC-01 — posts, comments, votes, reports and the moderation queue. */
@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [CommunityController, ModerationController, PublicProfileController],
  providers: [CommunityService, ModerationService],
  exports: [CommunityService],
})
export class CommunityModule {}
