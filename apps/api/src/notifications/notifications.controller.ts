import { Body, Controller, Get, HttpCode, Post, Put, Query, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { AuthenticatedUserGuard, CurrentUser, type AuthenticatedUser } from "../auth/current-user";
import { PaginationQuerySchema, type PaginationQuery } from "../common/http/pagination";
import { ZodBodyPipe } from "../common/validation/zod-body.pipe";
import { NotificationsService, type NotificationPreferencesResource } from "./notifications.service";

const MarkReadRequestSchema = z.union([
  z.object({ all: z.literal(true) }).strict(),
  z.object({ ids: z.array(z.uuid()).min(1).max(100) }).strict(),
]);

const PreferencesRequestSchema = z
  .object({
    vocabularyDue: z
      .object({
        enabled: z.boolean(),
        preferredHour: z.number().int().min(0).max(23),
        timeZone: z.string().trim().min(1).max(64).optional(),
      })
      .strict(),
  })
  .strict();

/** NOTIF-02 — the signed-in learner's own notifications. Nobody else's are reachable. */
@Controller("notifications")
@UseGuards(AuthenticatedUserGuard)
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list(@CurrentUser() user: AuthenticatedUser, @Query(new ZodBodyPipe(PaginationQuerySchema)) query: PaginationQuery) {
    return this.notifications.list(user.id, query);
  }

  /** Cheap enough to poll: the bell asks this every minute and on focus. */
  @Get("unread-count")
  async unreadCount(@CurrentUser() user: AuthenticatedUser): Promise<{ unreadCount: number }> {
    return { unreadCount: await this.notifications.unreadCount(user.id) };
  }

  @Post("read")
  @HttpCode(200)
  markRead(@CurrentUser() user: AuthenticatedUser, @Body(new ZodBodyPipe(MarkReadRequestSchema)) body: z.infer<typeof MarkReadRequestSchema>) {
    return this.notifications.markRead(user.id, "all" in body ? "all" : body.ids);
  }

  @Get("preferences")
  preferences(@CurrentUser() user: AuthenticatedUser): Promise<NotificationPreferencesResource> {
    return this.notifications.getPreferences(user.id);
  }

  @Put("preferences")
  updatePreferences(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodBodyPipe(PreferencesRequestSchema)) body: z.infer<typeof PreferencesRequestSchema>,
  ): Promise<NotificationPreferencesResource> {
    return this.notifications.updatePreferences(user.id, body);
  }
}
