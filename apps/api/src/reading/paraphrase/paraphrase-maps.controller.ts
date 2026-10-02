import { Controller, Get, HttpCode, Param, ParseIntPipe, Post, UseGuards } from "@nestjs/common";
import { AuthenticatedUserGuard, CurrentUser, type AuthenticatedUser } from "../../auth/current-user";
import { ParaphraseMapsService, type ParaphraseMapState, type ParaphraseMapsResource } from "./paraphrase-maps.service";

/**
 * /api/v1/reading/lessons/:slug/paraphrase-maps — how each question of a
 * lesson rephrases its passage. Content, not learner data: reading is public
 * and never calls the AI; asking for a missing map needs an account.
 */
@Controller("reading/lessons/:slug")
export class ParaphraseMapsController {
  constructor(private readonly maps: ParaphraseMapsService) {}

  @Get("paraphrase-maps")
  list(@Param("slug") slug: string): Promise<ParaphraseMapsResource> {
    return this.maps.list(slug);
  }

  @Post("questions/:questionId/paraphrase-map")
  @HttpCode(202)
  @UseGuards(AuthenticatedUserGuard)
  request(
    @CurrentUser() user: AuthenticatedUser,
    @Param("slug") slug: string,
    @Param("questionId", new ParseIntPipe()) questionId: number,
  ): Promise<ParaphraseMapState> {
    return this.maps.request(user.id, slug, questionId);
  }
}
