import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { AuthenticatedUserGuard, CurrentUser, type AuthenticatedUser } from "../auth/current-user";
import { ZodBodyPipe } from "../common/validation/zod-body.pipe";
import { MAX_MESSAGE_CHARS, TUTOR_SKILLS } from "./tutor.rules";
import {
  TutorService,
  type TutorConversationResource,
  type TutorMessageResource,
  type TutorStatusResource,
} from "./tutor.service";

const SendMessageSchema = z
  .object({
    content: z.string().trim().min(1).max(MAX_MESSAGE_CHARS),
    skill: z.enum(TUTOR_SKILLS).nullable().default(null),
  })
  .strict();
type SendMessage = z.infer<typeof SendMessageSchema>;

/**
 * /api/v1/tutor — the signed-in learner's chat with the IELTS AI Tutor.
 * Reading a conversation never calls the AI; only sending a message does.
 */
@Controller("tutor")
@UseGuards(AuthenticatedUserGuard)
export class TutorController {
  constructor(private readonly tutor: TutorService) {}

  @Get("conversations/current")
  current(@CurrentUser() user: AuthenticatedUser): Promise<TutorStatusResource> {
    return this.tutor.current(user.id);
  }

  @Post("conversations")
  start(@CurrentUser() user: AuthenticatedUser): Promise<TutorConversationResource> {
    return this.tutor.start(user.id);
  }

  @Post("conversations/:id/messages")
  send(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodBodyPipe(SendMessageSchema)) body: SendMessage,
  ): Promise<TutorMessageResource> {
    return this.tutor.send(user.id, id, body.content, body.skill);
  }
}
