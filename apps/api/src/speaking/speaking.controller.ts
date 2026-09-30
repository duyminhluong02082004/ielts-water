import { Controller, Get, Param, Query, UseGuards } from "@nestjs/common";
import { AuthenticatedUserGuard, CurrentUser, type AuthenticatedUser } from "../auth/current-user";
import { ZodBodyPipe } from "../common/validation/zod-body.pipe";
import { PaginationQuerySchema, type Page, type PaginationQuery } from "../common/http/pagination";
import { SpeakingService } from "./speaking.service";
import {
  ListSpeakingTopicsQuerySchema,
  type ListSpeakingTopicsQuery,
  type SpeakingMockTestResource,
  type SpeakingMockTestSummaryResource,
  type SpeakingProgressResource,
  type SpeakingTopicResource,
  type SpeakingTopicSummaryResource,
} from "./speaking.schema";

/**
 * /api/v1/speaking — the question bank (public: authored material, not a
 * learner's own data) plus /progress, which reads the caller's own sessions
 * and so carries its own guard. Sessions themselves are the generic
 * /api/v1/attempts with skill=SPEAKING.
 */
@Controller("speaking")
export class SpeakingController {
  constructor(private readonly speaking: SpeakingService) {}

  @Get("topics")
  listTopics(
    @Query(new ZodBodyPipe(ListSpeakingTopicsQuerySchema)) query: ListSpeakingTopicsQuery,
  ): Promise<Page<SpeakingTopicSummaryResource>> {
    return this.speaking.listTopics(query);
  }

  @Get("topics/:slug")
  getTopic(@Param("slug") slug: string): Promise<SpeakingTopicResource> {
    return this.speaking.getTopic(slug);
  }

  @Get("mock-tests")
  listMockTests(
    @Query(new ZodBodyPipe(PaginationQuerySchema)) query: PaginationQuery,
  ): Promise<Page<SpeakingMockTestSummaryResource>> {
    return this.speaking.listMockTests(query);
  }

  @Get("mock-tests/:slug")
  getMockTest(@Param("slug") slug: string): Promise<SpeakingMockTestResource> {
    return this.speaking.getMockTest(slug);
  }

  @Get("progress")
  @UseGuards(AuthenticatedUserGuard)
  getProgress(@CurrentUser() user: AuthenticatedUser): Promise<SpeakingProgressResource> {
    return this.speaking.getProgress(user.id);
  }
}
