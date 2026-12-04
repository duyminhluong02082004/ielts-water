import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, ParseUUIDPipe, Post, Query, UploadedFiles, UseGuards, UseInterceptors } from "@nestjs/common";
import { FilesInterceptor } from "@nestjs/platform-express";
import { AuthenticatedUserGuard, CurrentUser, type AuthenticatedUser } from "../auth/current-user";
import { Roles } from "../auth/roles.decorator";
import { ZodBodyPipe } from "../common/validation/zod-body.pipe";
import { z } from "zod";
import { AdminAuditService } from "./admin-audit.service";
import { AdminContentService } from "./admin-content.service";
import type { ContentSkill } from "../content-visibility/content-visibility.service";
import { AdminOverviewService } from "./admin-overview.service";
import { AdminUsersService } from "./admin-users.service";
import {
  AppealCredentialsSchema,
  BanSchema,
  BulkContentStatusSchema,
  CONTENT_SKILLS,
  ListContentQuerySchema,
  SetContentStatusSchema,
  ChangeRoleSchema,
  ContactedSchema,
  DecideAppealSchema,
  ListAppealsQuerySchema,
  ListAuditQuerySchema,
  ListUsersQuerySchema,
  SubmitAppealSchema,
  SuspendSchema,
  UnsuspendSchema,
  type AppealCredentials,
  type Ban,
  type BulkContentStatus,
  type ListContentQuery,
  type SetContentStatus,
  type ChangeRole,
  type Contacted,
  type DecideAppeal,
  type ListAppealsQuery,
  type ListAuditQuery,
  type ListUsersQuery,
  type SubmitAppeal,
  type Suspend,
  type Unsuspend,
} from "./admin.schema";
import { AppealsService } from "./appeals.service";
import { APPEAL_MESSAGE_MAX, EVIDENCE_MAX_IMAGES, EVIDENCE_MAX_IMAGE_BYTES } from "./moderation.constants";
import { UserSuspensionService } from "./user-suspension.service";

/**
 * /api/v1/admin/* — the admin area's API (ADM-01). Every route is ADMIN only:
 * @Roles is enforced by the global RolesGuard, and AuthenticatedUserGuard makes
 * the 401-versus-403 answer right. The existing /admin/tutors, /admin/payments
 * and /admin/disputes controllers are unchanged.
 */
@Controller("admin/overview")
@UseGuards(AuthenticatedUserGuard)
@Roles("ADMIN")
export class AdminOverviewController {
  constructor(private readonly overview: AdminOverviewService) {}

  @Get()
  get() {
    return this.overview.overview();
  }
}

@Controller("admin/users")
@UseGuards(AuthenticatedUserGuard)
@Roles("ADMIN")
export class AdminUsersController {
  constructor(
    private readonly users: AdminUsersService,
    private readonly suspension: UserSuspensionService,
  ) {}

  @Get()
  list(@Query(new ZodBodyPipe(ListUsersQuerySchema)) query: ListUsersQuery) {
    return this.users.list(query);
  }

  @Get(":id")
  detail(@CurrentUser() admin: AuthenticatedUser, @Param("id", new ParseUUIDPipe()) id: string) {
    return this.users.detail(id, admin.id);
  }

  @Post(":id/role")
  @HttpCode(200)
  role(@CurrentUser() admin: AuthenticatedUser, @Param("id", new ParseUUIDPipe()) id: string, @Body(new ZodBodyPipe(ChangeRoleSchema)) body: ChangeRole) {
    return this.users.changeRole(admin, id, body);
  }

  @Post(":id/suspend")
  @HttpCode(200)
  suspend(@CurrentUser() admin: AuthenticatedUser, @Param("id", new ParseUUIDPipe()) id: string, @Body(new ZodBodyPipe(SuspendSchema)) body: Suspend) {
    return this.suspension.suspend(admin, id, body);
  }

  /** Lifts a suspension or a permanent ban. */
  @Post(":id/unsuspend")
  @HttpCode(200)
  unsuspend(@CurrentUser() admin: AuthenticatedUser, @Param("id", new ParseUUIDPipe()) id: string, @Body(new ZodBodyPipe(UnsuspendSchema)) body: Unsuspend) {
    return this.suspension.unsuspend(admin, id, body);
  }

  @Post(":id/ban")
  @HttpCode(200)
  ban(@CurrentUser() admin: AuthenticatedUser, @Param("id", new ParseUUIDPipe()) id: string, @Body(new ZodBodyPipe(BanSchema)) body: Ban) {
    return this.suspension.ban(admin, id, body);
  }

  /** "Đã liên hệ qua email": stops the 30-day clock. */
  @Post(":id/contacted")
  @HttpCode(200)
  contacted(@CurrentUser() admin: AuthenticatedUser, @Param("id", new ParseUUIDPipe()) id: string, @Body(new ZodBodyPipe(ContactedSchema)) body: Contacted) {
    return this.suspension.markContacted(admin, id, body);
  }
}

const ContentSkillParam = z.enum(CONTENT_SKILLS);

/** ADM-02 — what learners can see, per skill. ADMIN only; every change is audited. */
@Controller("admin/content")
@UseGuards(AuthenticatedUserGuard)
@Roles("ADMIN")
export class AdminContentController {
  constructor(private readonly content: AdminContentService) {}

  @Get()
  list(@Query(new ZodBodyPipe(ListContentQuerySchema)) query: ListContentQuery) {
    return this.content.list(query);
  }

  // Declared before ":skill/:id/status" so "bulk-status" is never read as an id.
  @Post(":skill/bulk-status")
  @HttpCode(200)
  bulk(@CurrentUser() admin: AuthenticatedUser, @Param("skill", new ZodBodyPipe(ContentSkillParam)) skill: ContentSkill, @Body(new ZodBodyPipe(BulkContentStatusSchema)) body: BulkContentStatus) {
    return this.content.bulkSetStatus(admin, skill, body.ids, { status: body.status, reason: body.reason });
  }

  @Post(":skill/:id/status")
  @HttpCode(200)
  setStatus(
    @CurrentUser() admin: AuthenticatedUser,
    @Param("skill", new ZodBodyPipe(ContentSkillParam)) skill: ContentSkill,
    @Param("id") id: string,
    @Body(new ZodBodyPipe(SetContentStatusSchema)) body: SetContentStatus,
  ) {
    return this.content.setStatus(admin, skill, id, body);
  }
}

@Controller("admin/audit")
@UseGuards(AuthenticatedUserGuard)
@Roles("ADMIN")
export class AdminAuditController {
  constructor(private readonly audit: AdminAuditService) {}

  @Get()
  list(@Query(new ZodBodyPipe(ListAuditQuerySchema)) query: ListAuditQuery) {
    return this.audit.list(query);
  }
}

@Controller("admin/appeals")
@UseGuards(AuthenticatedUserGuard)
@Roles("ADMIN")
export class AdminAppealsController {
  constructor(private readonly appeals: AppealsService) {}

  @Get()
  list(@CurrentUser() admin: AuthenticatedUser, @Query(new ZodBodyPipe(ListAppealsQuerySchema)) query: ListAppealsQuery) {
    return this.appeals.list(query, admin.id);
  }

  @Post(":id/decision")
  @HttpCode(200)
  decide(@CurrentUser() admin: AuthenticatedUser, @Param("id", new ParseUUIDPipe()) id: string, @Body(new ZodBodyPipe(DecideAppealSchema)) body: DecideAppeal) {
    return this.appeals.decide(admin, id, body);
  }

  @Get(":id/images/:index")
  image(@CurrentUser() admin: AuthenticatedUser, @Param("id", new ParseUUIDPipe()) id: string, @Param("index", new ParseIntPipe()) index: number) {
    return this.appeals.imageUrl(admin, id, index);
  }
}

/**
 * /api/v1/auth/appeals — the public half: a suspended person cannot sign in, so
 * they prove the account with email + password on each call. No session is
 * created, and wrong credentials are the same 401 (and the same lockout
 * counter) as signing in. Under /auth/ so the strict "auth" rate-limit tier applies.
 */
@Controller("auth/appeals")
export class PublicAppealsController {
  constructor(private readonly appeals: AppealsService) {}

  @Post("status")
  @HttpCode(200)
  status(@Body(new ZodBodyPipe(AppealCredentialsSchema)) body: AppealCredentials) {
    return this.appeals.status(body);
  }

  @Post()
  @HttpCode(201)
  @UseInterceptors(FilesInterceptor("images", EVIDENCE_MAX_IMAGES, { limits: { fileSize: EVIDENCE_MAX_IMAGE_BYTES, files: EVIDENCE_MAX_IMAGES, fields: 6, fieldSize: APPEAL_MESSAGE_MAX * 4 } }))
  submit(@UploadedFiles() files: Express.Multer.File[] | undefined, @Body(new ZodBodyPipe(SubmitAppealSchema)) body: SubmitAppeal) {
    return this.appeals.submit(body, (files ?? []).map((file) => ({ buffer: file.buffer, size: file.size })));
  }
}
