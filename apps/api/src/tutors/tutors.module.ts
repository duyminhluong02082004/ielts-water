import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { StorageModule } from "../storage/storage.module";
import { IDENTITY_PROVIDER, createIdentityProvider } from "./identity/identity-provider";
import { TutorReviewController, TutorsController } from "./tutors.controller";
import { TutorsService } from "./tutors.service";

/** TUT-01 — verified tutor applications, their review, and the public directory. */
@Module({
  imports: [AuthModule, PrismaModule, StorageModule],
  controllers: [TutorsController, TutorReviewController],
  providers: [TutorsService, { provide: IDENTITY_PROVIDER, useFactory: () => createIdentityProvider(process.env) }],
})
export class TutorsModule {}
