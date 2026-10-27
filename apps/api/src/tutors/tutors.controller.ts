import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, UploadedFile, UseGuards, UseInterceptors } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { FileInterceptor } from "@nestjs/platform-express";
import { z } from "zod";
import { AuthenticatedUserGuard, CurrentUser, type AuthenticatedUser } from "../auth/current-user";
import { Roles } from "../auth/roles.decorator";
import type { Env } from "../config/env.schema";
import { ZodBodyPipe } from "../common/validation/zod-body.pipe";
import { DOCUMENT_KINDS, MAX_DOCUMENT_BYTES, ReviewSchema, SKILLS, UpdateTutorProfileSchema, type ReviewDecision, type TutorStatus, type UpdateTutorProfile } from "./tutors.rules";
import { TutorsService } from "./tutors.service";

const ListQuerySchema = z.object({ skill: z.enum(SKILLS).optional(), page: z.coerce.number().int().min(1).max(500).default(1) }).strict();
const DocumentKindSchema = z.object({ kind: z.enum(DOCUMENT_KINDS) }).strict();
const TestIdentitySchema = z.object({ reference: z.string().min(1).max(120), outcome: z.enum(["VERIFIED", "FAILED"]) }).strict();
const QueueQuerySchema = z.object({ status: z.enum(["SUBMITTED", "CHANGES_REQUESTED", "APPROVED", "REJECTED", "SUSPENDED", "DRAFT"]).default("SUBMITTED") }).strict();

/**
 * /api/v1/tutors — the directory (public) and the signed-in learner's own
 * application. Nothing here sets a status: approval is an admin decision.
 * ("tutor", singular, is the AI tutor; this is the human one.)
 */
@Controller("tutors")
export class TutorsController {
  constructor(
    private readonly tutors: TutorsService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  @Get()
  list(@Query(new ZodBodyPipe(ListQuerySchema)) query: { skill?: string; page: number }) {
    return this.tutors.listPublic(query);
  }

  @Get("me")
  @UseGuards(AuthenticatedUserGuard)
  mine(@CurrentUser() user: AuthenticatedUser) {
    return this.tutors.getMine(user.id);
  }

  @Patch("me")
  @UseGuards(AuthenticatedUserGuard)
  update(@CurrentUser() user: AuthenticatedUser, @Body(new ZodBodyPipe(UpdateTutorProfileSchema)) body: UpdateTutorProfile) {
    return this.tutors.updateMine(user, body);
  }

  /** Multipart: field "file" (PDF, PNG or JPEG up to 5 MB) and field "kind". */
  @Post("me/documents")
  @HttpCode(201)
  @UseGuards(AuthenticatedUserGuard)
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: MAX_DOCUMENT_BYTES, files: 1, fields: 1 } }))
  upload(@CurrentUser() user: AuthenticatedUser, @UploadedFile() file: Express.Multer.File | undefined, @Body(new ZodBodyPipe(DocumentKindSchema)) body: { kind: (typeof DOCUMENT_KINDS)[number] }) {
    return this.tutors.uploadDocument(user, body.kind, file);
  }

  @Delete("me/documents/:id")
  @UseGuards(AuthenticatedUserGuard)
  removeDocument(@CurrentUser() user: AuthenticatedUser, @Param("id", new ParseUUIDPipe()) id: string) {
    return this.tutors.deleteDocument(user, id);
  }

  @Get("me/documents/:id/url")
  @UseGuards(AuthenticatedUserGuard)
  documentUrl(@CurrentUser() user: AuthenticatedUser, @Param("id", new ParseUUIDPipe()) id: string) {
    return this.tutors.ownDocumentUrl(user, id);
  }

  @Post("me/identity/start")
  @HttpCode(201)
  @UseGuards(AuthenticatedUserGuard)
  startIdentity(@CurrentUser() user: AuthenticatedUser) {
    return this.tutors.startIdentity(user, `${this.config.get("WEB_APP_ORIGIN", { infer: true }).replace(/\/+$/, "")}/tutors/apply`);
  }

  /** Development identity provider only (refused otherwise): the simulated outcome. */
  @Post("me/identity/test-complete")
  @HttpCode(200)
  @UseGuards(AuthenticatedUserGuard)
  completeTestIdentity(@CurrentUser() user: AuthenticatedUser, @Body(new ZodBodyPipe(TestIdentitySchema)) body: { reference: string; outcome: "VERIFIED" | "FAILED" }) {
    return this.tutors.completeTestIdentity(user, body.reference, body.outcome);
  }

  @Post("me/submit")
  @HttpCode(200)
  @UseGuards(AuthenticatedUserGuard)
  submit(@CurrentUser() user: AuthenticatedUser) {
    return this.tutors.submit(user);
  }

  @Get(":id")
  profile(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.tutors.getPublic(id);
  }
}

/** /api/v1/admin/tutors — the review queue. Admins only (global RolesGuard). */
@Controller("admin/tutors")
@UseGuards(AuthenticatedUserGuard)
@Roles("ADMIN")
export class TutorReviewController {
  constructor(private readonly tutors: TutorsService) {}

  @Get()
  queue(@Query(new ZodBodyPipe(QueueQuerySchema)) query: { status: TutorStatus }) {
    return this.tutors.queue(query.status);
  }

  @Get("documents/:id/url")
  document(@CurrentUser() user: AuthenticatedUser, @Param("id", new ParseUUIDPipe()) id: string) {
    return this.tutors.adminDocumentUrl(user, id);
  }

  @Post(":id/review")
  @HttpCode(200)
  review(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodBodyPipe(ReviewSchema)) body: { decision: ReviewDecision; note: string; checks?: { photoClearFace: true; ieltsResultMatches: true; videoInterviewed: true } },
  ) {
    return this.tutors.review(user, id, body.decision, body.note, body.checks);
  }
}
