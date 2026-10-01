import { Module } from "@nestjs/common";
import { AiModule } from "../ai/ai.module";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { TutorController } from "./tutor.controller";
import { TutorService } from "./tutor.service";

@Module({
  imports: [AiModule, AuthModule, PrismaModule],
  controllers: [TutorController],
  providers: [TutorService],
})
export class TutorModule {}
