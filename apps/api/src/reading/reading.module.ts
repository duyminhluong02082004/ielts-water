import { Module } from "@nestjs/common";
import { AiModule } from "../ai/ai.module";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { ReadingExplanationsController } from "./explanations/reading-explanations.controller";
import { ReadingExplanationsService } from "./explanations/reading-explanations.service";
import { ReadingLessonsController } from "./lessons/reading-lessons.controller";
import { ParaphraseMapsController } from "./paraphrase/paraphrase-maps.controller";
import { ParaphraseMapsService } from "./paraphrase/paraphrase-maps.service";

/** RD-01 — Reading on the server: exported content, AI explanations of synced attempts, and (RD-23) paraphrase maps. */
@Module({
  imports: [AiModule, AuthModule, PrismaModule],
  controllers: [ReadingExplanationsController, ParaphraseMapsController, ReadingLessonsController],
  providers: [ReadingExplanationsService, ParaphraseMapsService],
  exports: [ReadingExplanationsService],
})
export class ReadingModule {}
