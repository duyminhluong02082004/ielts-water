import { Controller, Get, HttpCode, Param, ParseIntPipe, Post, UseGuards } from "@nestjs/common";
import { AuthenticatedUserGuard, CurrentUser, OptionalUserGuard, Viewer, type AuthenticatedUser } from "../../auth/current-user";
import { ContentVisibilityService } from "../../content-visibility/content-visibility.service";
import { ParaphraseMapsService, type ParaphraseMapState, type ParaphraseMapsResource } from "./paraphrase-maps.service";

/**
 * /api/v1/reading/lessons/:slug/paraphrase-maps — how each question of a
 * lesson rephrases its passage. Content, not learner data: reading is public
 * and never calls the AI; asking for a missing map needs an account.
 */
@Controller("reading/lessons/:slug")
export class ParaphraseMapsController {
  constructor(
    private readonly maps: ParaphraseMapsService,
    private readonly visibility: ContentVisibilityService,
  ) {}

  // ADM-02: the maps quote the lesson, so they follow the same rule as reading it (hidden: admin or own history only).
  @Get("paraphrase-maps")
  @UseGuards(OptionalUserGuard)
  async list(@Param("slug") slug: string, @Viewer() viewer: AuthenticatedUser | null): Promise<ParaphraseMapsResource> {
    await this.visibility.assertReadable("READING", slug, viewer);
    return this.maps.list(slug);
  }

  @Post("questions/:questionId/paraphrase-map")
  @HttpCode(202)
  @UseGuards(AuthenticatedUserGuard)
  async request(
    @CurrentUser() user: AuthenticatedUser,
    @Param("slug") slug: string,
    @Param("questionId", new ParseIntPipe()) questionId: number,
  ): Promise<ParaphraseMapState> {
    await this.visibility.assertReadable("READING", slug, user);
    return this.maps.request(user.id, slug, questionId);
  }
}
