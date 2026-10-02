import { Controller, Get, HttpCode, Param, ParseIntPipe, ParseUUIDPipe, Post, UseGuards } from "@nestjs/common";
import { AuthenticatedUserGuard, CurrentUser, type AuthenticatedUser } from "../../auth/current-user";
import { SentenceUpgradeService, type SentenceUpgradeState, type SentenceUpgradesResource } from "./sentence-upgrade.service";

/**
 * /api/v1/writing/attempts/:attemptId/sentences — the caller's own submitted
 * essay, sentence by sentence, with any rewrites already made (GET never
 * calls the AI); POST …/:index/upgrade asks for one sentence's rewrites —
 * the stored ones, or "processing" while they are made in the background.
 */
@Controller("writing/attempts/:attemptId/sentences")
@UseGuards(AuthenticatedUserGuard)
export class SentenceUpgradeController {
  constructor(private readonly upgrades: SentenceUpgradeService) {}

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Param("attemptId", new ParseUUIDPipe()) attemptId: string,
  ): Promise<SentenceUpgradesResource> {
    return this.upgrades.list(user.id, attemptId);
  }

  @Post(":index/upgrade")
  @HttpCode(202)
  upgrade(
    @CurrentUser() user: AuthenticatedUser,
    @Param("attemptId", new ParseUUIDPipe()) attemptId: string,
    @Param("index", new ParseIntPipe()) index: number,
  ): Promise<SentenceUpgradeState> {
    return this.upgrades.upgrade(user.id, attemptId, index);
  }
}
