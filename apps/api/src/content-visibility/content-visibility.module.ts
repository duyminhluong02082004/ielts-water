import { Global, Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { ContentVisibilityController } from "./content-visibility.controller";
import { ContentVisibilityService } from "./content-visibility.service";

/** ADM-02 — the single visibility rule for all four skills. Global: every content module and the attempts module ask it. */
@Global()
@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [ContentVisibilityController],
  providers: [ContentVisibilityService],
  exports: [ContentVisibilityService],
})
export class ContentVisibilityModule {}
