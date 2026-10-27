import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { ArenaController } from "./arena.controller";
import { ArenaGateway } from "./arena.gateway";
import { ArenaService } from "./arena.service";

/** ARN-01 / LDR-01 — IELTS Arena (realtime 1v1) and the global Elo leaderboard. */
@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [ArenaController],
  providers: [ArenaService, ArenaGateway],
})
export class ArenaModule {}
