import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { VocabularyController } from "./vocabulary.controller";
import { VocabularyService } from "./vocabulary.service";
import { VocabularyUseService } from "./vocabulary-use.service";

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [VocabularyController],
  providers: [VocabularyService, VocabularyUseService],
})
export class VocabularyModule {}
