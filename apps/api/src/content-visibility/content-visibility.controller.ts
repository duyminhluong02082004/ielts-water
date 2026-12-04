import { Controller, Get, Header, Param, UseGuards } from "@nestjs/common";
import { OptionalUserGuard, Viewer, type AuthenticatedUser } from "../auth/current-user";
import { ZodBodyPipe } from "../common/validation/zod-body.pipe";
import { z } from "zod";
import { ContentVisibilityService, DRAFT_GRACE_MS, type ContentSkill } from "./content-visibility.service";

const SkillParam = z.enum(["READING", "LISTENING", "WRITING", "SPEAKING"]);

/**
 * /api/v1/content — what a learner-facing client needs to honour ADM-02
 * visibility without re-implementing it. Public, like the content itself.
 */
@Controller("content")
export class ContentVisibilityController {
  constructor(private readonly visibility: ContentVisibilityService) {}

  /**
   * Reading lessons live in the web bundle, so the list page asks which ones an
   * admin has hidden. Never cached: a hide must show on the next load.
   */
  @Get("hidden-reading")
  @Header("Cache-Control", "no-store")
  async hiddenReading(): Promise<{ slugs: string[] }> {
    return { slugs: await this.visibility.hiddenReadingSlugs() };
  }

  /**
   * What this viewer may do with one item:
   *  - `readable`: may open it (to read, review or preview);
   *  - `startable`: it is published, so a new attempt may begin;
   *  - `preview`: an admin looking at something learners cannot see (read-only: nothing is saved);
   *  - `studyable`: a learner who finished it before may study it read-only (Reading Study Mode); never start it again;
   *  - `resumable`: a learner with a draft in progress on the server;
   *  - `graceStartMarker`: see below; `graceUntil`: while set and in the future, a draft begun on the learner's own device before the hide may still be finished and submitted.
   * A page lets someone in when it is startable, a preview or resumable; inside the grace window it lets
   * a learner in only if a local draft exists (checked in the browser).
   * A draft (never released) is answered exactly like a slug that does not exist, to anyone but an admin.
   */
  @Get("access/:skill/:slug")
  @UseGuards(OptionalUserGuard)
  @Header("Cache-Control", "no-store")
  async access(
    @Param("skill", new ZodBodyPipe(SkillParam)) skill: ContentSkill,
    @Param("slug") slug: string,
    @Viewer() viewer: AuthenticatedUser | null,
  ): Promise<{ status: string | null; readable: boolean; startable: boolean; preview: boolean; resumable: boolean; studyable: boolean; graceUntil: string | null; graceStartMarker: string | null }> {
    const { status, allowed, graceUntil } = await this.visibility.readAccess(skill, slug, viewer);
    const isAdmin = viewer?.role === "ADMIN";
    if (status === "DRAFT" && !isAdmin) return { status: null, readable: true, startable: true, preview: false, resumable: false, studyable: false, graceUntil: null, graceStartMarker: null };
    const startable = status === null || status === "PUBLISHED";
    const preview = !startable && isAdmin;
    const resumable = !startable && !preview && allowed && viewer ? await this.visibility.hasOpenAttempt(viewer.id, skill, slug) : false;
    const studyable = !startable && !preview && viewer ? await this.visibility.hasSubmittedAttempt(viewer.id, skill, slug) : false;
    const open = graceUntil && graceUntil > new Date();
    return { status, readable: allowed, startable, preview, resumable, studyable, graceUntil: open ? graceUntil.toISOString() : null,
      // A time just before the hide: a server page passes it as `draftStartedAt` to load content for a visitor whose local draft it cannot see.
      graceStartMarker: open ? new Date(graceUntil.getTime() - DRAFT_GRACE_MS - 1000).toISOString() : null,
    };
  }
}
