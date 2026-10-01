import { Module } from "@nestjs/common";
import { AiModule } from "../ai/ai.module";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { ReadingExplanationsController } from "./explanations/reading-explanations.controller";
import { ReadingExplanationsService } from "./explanations/reading-explanations.service";

/** RD-01 — Reading on the server: exported content, and AI explanations of synced attempts. */
@Module({
  imports: [AiModule, AuthModule, PrismaModule],
  controllers: [ReadingExplanationsController],
  providers: [ReadingExplanationsService],
  exports: [ReadingExplanationsService],
})
export class ReadingModule {}
