import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { ListeningController } from "./listening.controller";
import { ListeningService } from "./listening.service";

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [ListeningController],
  providers: [ListeningService],
})
export class ListeningModule {}
