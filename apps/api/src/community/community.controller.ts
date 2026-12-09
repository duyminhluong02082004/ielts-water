import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, ParseIntPipe, ParseUUIDPipe, Patch, Post, Put, Query, Res, UploadedFiles, UseGuards, UseInterceptors } from "@nestjs/common";
import { FilesInterceptor } from "@nestjs/platform-express";
import { EVIDENCE_MAX_IMAGES, EVIDENCE_MAX_IMAGE_BYTES } from "../admin/moderation.constants";
import type { Response } from "express";
import { z } from "zod";
import { AuthenticatedUserGuard, CurrentUser, OptionalUserGuard, Viewer, type AuthenticatedUser } from "../auth/current-user";
import { AuthService } from "../auth/auth.service";
import { Roles } from "../auth/roles.decorator";
import { ZodBodyPipe } from "../common/validation/zod-body.pipe";
import { PrismaService } from "../prisma/prisma.service";
import { AchievementsService } from "./achievements.service";
import {
  AchievementsQuerySchema,
  CreateJournalSchema,
  JournalSummaryQuerySchema,
  ShareAchievementSchema,
  type CreateJournal,
  type ShareAchievement,
  CreateCommentSchema,
  CreatePostSchema,
  CreateReportSchema,
  CreateUserReportSchema,
  ListPostsQuerySchema,
  ListHiddenQuerySchema,
  ListReportsQuerySchema,
  ModerationActionSchema,
  UpdateCommentSchema,
  UpdatePostSchema,
  VoteSchema,
  type CreateComment,
  type CreatePost,
  type CreateReport,
  type CreateUserReport,
  type ListPostsQuery,
  type ModerationAction,
  type UpdatePost,
} from "./community.schema";
import { CommunityService, toAuthor } from "./community.service";
import { ModerationService } from "./moderation.service";

type Vote = { value: -1 | 0 | 1 };
const BookmarkSchema = z.object({ saved: z.boolean() }).strict();
const BlockSchema = z.object({ blocked: z.boolean() }).strict();

/**
 * /api/v1/community — reading is public; writing, voting, saving and
 * reporting need an account. Every write is scoped to the resolved user:
 * no route takes an author id, a score or a moderation status from a client.
 */
@Controller("community")
export class CommunityController {
  constructor(
    private readonly community: CommunityService,
    private readonly moderation: ModerationService,
    private readonly achievements: AchievementsService,
  ) {}

  @Get("tags")
  tags() {
    return this.community.listTags();
  }

  @Get("posts")
  @UseGuards(OptionalUserGuard)
  list(@Viewer() viewer: AuthenticatedUser | null, @Query(new ZodBodyPipe(ListPostsQuerySchema)) query: ListPostsQuery) {
    return this.community.list(viewer, query);
  }

  @Get("posts/:id")
  @UseGuards(OptionalUserGuard)
  get(@Viewer() viewer: AuthenticatedUser | null, @Param("id", new ParseUUIDPipe()) id: string) {
    return this.community.get(viewer, id);
  }

  @Post("posts")
  @HttpCode(201)
  @UseGuards(AuthenticatedUserGuard)
  create(@CurrentUser() user: AuthenticatedUser, @Body(new ZodBodyPipe(CreatePostSchema)) body: CreatePost) {
    return this.community.create(user, body);
  }

  @Patch("posts/:id")
  @UseGuards(AuthenticatedUserGuard)
  update(@CurrentUser() user: AuthenticatedUser, @Param("id", new ParseUUIDPipe()) id: string, @Body(new ZodBodyPipe(UpdatePostSchema)) body: UpdatePost) {
    return this.community.update(user, id, body);
  }

  @Delete("posts/:id")
  @HttpCode(204)
  @UseGuards(AuthenticatedUserGuard)
  remove(@CurrentUser() user: AuthenticatedUser, @Param("id", new ParseUUIDPipe()) id: string) {
    return this.community.remove(user, id);
  }

  @Put("posts/:id/vote")
  @UseGuards(AuthenticatedUserGuard)
  votePost(@CurrentUser() user: AuthenticatedUser, @Param("id", new ParseUUIDPipe()) id: string, @Body(new ZodBodyPipe(VoteSchema)) body: Vote) {
    return this.community.votePost(user, id, body.value);
  }

  @Put("posts/:id/bookmark")
  @UseGuards(AuthenticatedUserGuard)
  bookmark(@CurrentUser() user: AuthenticatedUser, @Param("id", new ParseUUIDPipe()) id: string, @Body(new ZodBodyPipe(BookmarkSchema)) body: { saved: boolean }) {
    return this.community.bookmark(user, id, body.saved);
  }

  @Get("posts/:id/comments")
  @UseGuards(OptionalUserGuard)
  comments(@Viewer() viewer: AuthenticatedUser | null, @Param("id", new ParseUUIDPipe()) id: string) {
    return this.community.listComments(viewer, id);
  }

  @Post("posts/:id/comments")
  @HttpCode(201)
  @UseGuards(AuthenticatedUserGuard)
  comment(@CurrentUser() user: AuthenticatedUser, @Param("id", new ParseUUIDPipe()) id: string, @Body(new ZodBodyPipe(CreateCommentSchema)) body: CreateComment) {
    return this.community.createComment(user, id, body);
  }

  @Patch("comments/:id")
  @UseGuards(AuthenticatedUserGuard)
  updateComment(@CurrentUser() user: AuthenticatedUser, @Param("id", new ParseUUIDPipe()) id: string, @Body(new ZodBodyPipe(UpdateCommentSchema)) body: { body: string }) {
    return this.community.updateComment(user, id, body.body);
  }

  @Delete("comments/:id")
  @HttpCode(204)
  @UseGuards(AuthenticatedUserGuard)
  removeComment(@CurrentUser() user: AuthenticatedUser, @Param("id", new ParseUUIDPipe()) id: string) {
    return this.community.removeComment(user, id);
  }

  @Put("comments/:id/vote")
  @UseGuards(AuthenticatedUserGuard)
  voteComment(@CurrentUser() user: AuthenticatedUser, @Param("id", new ParseUUIDPipe()) id: string, @Body(new ZodBodyPipe(VoteSchema)) body: Vote) {
    return this.community.voteComment(user, id, body.value);
  }

  @Post("reports")
  @HttpCode(201)
  @UseGuards(AuthenticatedUserGuard)
  report(@CurrentUser() user: AuthenticatedUser, @Body(new ZodBodyPipe(CreateReportSchema)) body: CreateReport) {
    return this.moderation.report(user, body);
  }

  /**
   * ADM-01 — report a person. Multipart: text fields (targetId, reason, details,
   * refs as JSON) plus up to three screenshots in `images`.
   */
  @Post("user-reports")
  @HttpCode(201)
  @UseGuards(AuthenticatedUserGuard)
  @UseInterceptors(FilesInterceptor("images", EVIDENCE_MAX_IMAGES, { limits: { fileSize: EVIDENCE_MAX_IMAGE_BYTES, files: EVIDENCE_MAX_IMAGES, fields: 6 } }))
  reportUser(@CurrentUser() user: AuthenticatedUser, @UploadedFiles() files: Express.Multer.File[] | undefined, @Body(new ZodBodyPipe(CreateUserReportSchema)) body: CreateUserReport) {
    return this.moderation.reportUser(user, body, (files ?? []).map((file) => ({ buffer: file.buffer, size: file.size })));
  }

  /** SOC-02 — the signed-in learner's achievements, recomputed from their data. */
  @Get("achievements")
  @UseGuards(AuthenticatedUserGuard)
  listAchievements(@CurrentUser() user: AuthenticatedUser, @Query(new ZodBodyPipe(AchievementsQuerySchema)) query: { tz: string }) {
    return this.achievements.list(user.id, query.tz);
  }

  @Post("achievements/:key/share")
  @HttpCode(201)
  @UseGuards(AuthenticatedUserGuard)
  shareAchievement(@CurrentUser() user: AuthenticatedUser, @Param("key") key: string, @Body(new ZodBodyPipe(ShareAchievementSchema)) body: ShareAchievement) {
    return this.achievements.share(user, key, { body: body.body, visibility: body.visibility, timeZone: body.tz });
  }

  /** SOC-02 — a day's submitted work and a first draft of the entry. */
  @Get("journal/summary")
  @UseGuards(AuthenticatedUserGuard)
  journalSummary(@CurrentUser() user: AuthenticatedUser, @Query(new ZodBodyPipe(JournalSummaryQuerySchema)) query: { date: string; tz: string }) {
    return this.achievements.journalSummary(user.id, query.date, query.tz);
  }

  @Post("journal")
  @HttpCode(201)
  @UseGuards(AuthenticatedUserGuard)
  postJournal(@CurrentUser() user: AuthenticatedUser, @Body(new ZodBodyPipe(CreateJournalSchema)) body: CreateJournal) {
    return this.achievements.postJournal(user, { date: body.date, timeZone: body.tz, body: body.body, tags: body.tags, visibility: body.visibility });
  }

  @Get("blocks")
  @UseGuards(AuthenticatedUserGuard)
  blocks(@CurrentUser() user: AuthenticatedUser) {
    return this.community.listBlocked(user);
  }

  @Put("blocks/:userId")
  @UseGuards(AuthenticatedUserGuard)
  block(@CurrentUser() user: AuthenticatedUser, @Param("userId", new ParseUUIDPipe()) userId: string, @Body(new ZodBodyPipe(BlockSchema)) body: { blocked: boolean }) {
    return this.community.block(user, userId, body.blocked);
  }
}

/** /api/v1/moderation — the moderators' queue. Roles are checked by the global RolesGuard. */
@Controller("moderation")
@UseGuards(AuthenticatedUserGuard)
@Roles("ADMIN", "MODERATOR")
export class ModerationController {
  constructor(private readonly moderation: ModerationService) {}

  @Get("reports")
  queue(@CurrentUser() user: AuthenticatedUser, @Query(new ZodBodyPipe(ListReportsQuerySchema)) query: { status: "PENDING" | "REVIEWING" | "RESOLVED" | "DISMISSED"; limit: number }) {
    return this.moderation.queue(query.status, query.limit, user);
  }

  /** SOC-04 — posts and comments a moderator hid, newest first, so they can be restored. */
  @Get("hidden")
  hidden(@Query(new ZodBodyPipe(ListHiddenQuerySchema)) query: { type?: "post" | "comment"; cursor?: string; limit: number }) {
    return this.moderation.hidden(query);
  }

  /** ADM-01 — a short-lived link to one screenshot of a report (audited). */
  @Get("reports/:id/evidence/:index")
  evidence(@CurrentUser() user: AuthenticatedUser, @Param("id", new ParseUUIDPipe()) id: string, @Param("index", new ParseIntPipe()) index: number) {
    return this.moderation.evidenceUrl(user, id, index);
  }

  @Post("actions")
  @HttpCode(201)
  act(@CurrentUser() user: AuthenticatedUser, @Body(new ZodBodyPipe(ModerationActionSchema)) body: ModerationAction) {
    return this.moderation.act(user, body);
  }

  @Get("history/:targetType/:targetId")
  history(@CurrentUser() user: AuthenticatedUser, @Param("targetType") targetType: string, @Param("targetId", new ParseUUIDPipe()) targetId: string) {
    const type = z.enum(["POST", "COMMENT", "USER"]).safeParse(targetType);
    if (!type.success) throw new NotFoundException({ code: "NOT_FOUND", message: "Unknown target type." });
    return this.moderation.history(type.data, targetId, user);
  }
}

/**
 * /api/v1/users/:id — what anyone may see about a learner: a display name,
 * a picture, when they joined and their public posts. Never an email, a
 * role or anything from the account.
 */
@Controller("users")
export class PublicProfileController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {}

  @Get(":id")
  async profile(@Param("id", new ParseUUIDPipe()) id: string) {
    const user = await this.prisma.user.findUnique({ where: { id }, select: { id: true, displayName: true, avatarKey: true, avatarUpdatedAt: true, createdAt: true } });
    if (!user) throw new NotFoundException({ code: "USER_NOT_FOUND", message: "No such user." });
    const posts = await this.prisma.post.count({ where: { authorId: id, deletedAt: null, visibility: "PUBLIC", moderationStatus: "VISIBLE" } });
    return { ...toAuthor(user), joinedAt: user.createdAt.toISOString(), posts };
  }

  @Get(":id/avatar")
  async avatar(@Param("id", new ParseUUIDPipe()) id: string, @Res() response: Response): Promise<void> {
    const avatar = await this.auth.readAvatar(id);
    if (!avatar) {
      response.status(404).json({ error: { code: "NO_AVATAR", message: "This user has no picture." } });
      return;
    }
    // The URL carries ?v=<updated-at>, so a changed picture is a new URL.
    response.set({ "Content-Type": avatar.contentType, "Cache-Control": "public, max-age=86400", "Content-Length": String(avatar.body.length), "X-Content-Type-Options": "nosniff" });
    response.end(avatar.body);
  }
}
