import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ConfigModule } from "@nestjs/config";
import { AttemptsModule } from "./attempts/attempts.module";
import { AuthModule } from "./auth/auth.module";
import { HealthModule } from "./health/health.module";
import { ListeningModule } from "./listening/listening.module";
import { MessagingModule } from "./messaging/messaging.module";
import { PrismaModule } from "./prisma/prisma.module";
import { QuickTranslateModule } from "./quick-translate/quick-translate.module";
import { VocabularyModule } from "./vocabulary/vocabulary.module";
import { WritingModule } from "./writing/writing.module";
import { SpeakingModule } from "./speaking/speaking.module";
import { ProgressModule } from "./progress/progress.module";
import { PlacementModule } from "./placement/placement.module";
import { StudyPlanModule } from "./study-plan/study-plan.module";
import { TutorModule } from "./tutor/tutor.module";
import { ReadingModule } from "./reading/reading.module";
import { NotificationsCoreModule } from "./notifications/notifications-core.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { AdminModule } from "./admin/admin.module";
import { ContentVisibilityModule } from "./content-visibility/content-visibility.module";
import { SessionEventsModule } from "./common/session-events";
import { AuditModule } from "./common/audit/audit-log.service";
import { CommunityModule } from "./community/community.module";
import { TutorsModule } from "./tutors/tutors.module";
import { ArenaModule } from "./arena/arena.module";
import { PaymentsModule } from "./payments/payments.module";
import { BookingsModule } from "./bookings/bookings.module";
import { EntitlementModule } from "./premium/entitlement.module";
import { PremiumModule } from "./premium/premium.module";
import { RateLimitGuard } from "./common/rate-limit/rate-limit.guard";
import { validateEnv } from "./config/env.schema";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
    PrismaModule,
    NotificationsCoreModule,
    // Imported at the root so ACC-01's CsrfOriginGuard is registered as an
    // APP_GUARD for every route, not only for modules that import AuthModule.
    AuthModule,
    HealthModule,
    MessagingModule,
    AttemptsModule,
    QuickTranslateModule,
    VocabularyModule,
    ListeningModule,
    WritingModule,
    SpeakingModule,
    ProgressModule,
    PlacementModule,
    StudyPlanModule,
    TutorModule,
    ReadingModule,
    NotificationsModule,
    AuditModule,
    CommunityModule,
    TutorsModule,
    ArenaModule,
    PaymentsModule,
    BookingsModule,
    EntitlementModule,
    PremiumModule,
    ContentVisibilityModule,
    AdminModule,
    SessionEventsModule,
  ],
  // QA-02. Registered at the root rather than in a feature module: it must
  // cover every route including ones added later, and it has no dependencies
  // of its own to justify a module.
  providers: [{ provide: APP_GUARD, useClass: RateLimitGuard }],
})
export class AppModule {}
