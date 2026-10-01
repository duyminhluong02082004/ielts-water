import { Module } from "@nestjs/common";
import { AiModule } from "../ai/ai.module";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { ListeningController } from "./listening.controller";
import { ListeningService } from "./listening.service";
import { ListeningExplanationsController } from "./explanations/listening-explanations.controller";
import { ListeningExplanationsService } from "./explanations/listening-explanations.service";

@Module({
  imports: [AiModule, AuthModule, PrismaModule],
  controllers: [ListeningController, ListeningExplanationsController],
  providers: [ListeningService, ListeningExplanationsService],
})
export class ListeningModule {}
