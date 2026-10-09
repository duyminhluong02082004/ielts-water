import { Controller, Get, Headers, Inject, NotFoundException, Param, ParseUUIDPipe, Query, Res } from "@nestjs/common";
import type { Response } from "express";
import { PrismaService } from "../../prisma/prisma.service";
import { STORAGE_SERVICE, type StorageService } from "../../storage/storage.service";
import { PLAYBACK_URL_TTL_SECONDS } from "../speaking.schema";
import { parseRange, verifyPlayback } from "./recording-playback";

/**
 * GET /api/v1/speaking/recordings/:id/audio?exp&sig — plays a recording from
 * a link the owner was given (recording-playback.ts). No session: the
 * signature is the permission, as with a storage signed URL. Supports byte
 * ranges, which iOS's player requires to play anything over HTTP.
 */
@Controller("speaking/recordings")
export class RecordingPlaybackController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
  ) {}

  @Get(":id/audio")
  async audio(
    @Param("id", ParseUUIDPipe) id: string,
    @Query("exp") exp: string | undefined,
    @Query("sig") sig: string | undefined,
    @Headers("range") range: string | undefined,
    @Res() response: Response,
  ): Promise<void> {
    // The same answer for a bad link and a missing recording: nothing to learn from probing.
    if (!verifyPlayback(id, exp, sig)) throw notFound();
    const row = await this.prisma.speakingRecording.findUnique({ where: { id }, select: { storageKey: true, mimeType: true } });
    if (!row) throw notFound();

    const audio = await this.storage.get(row.storageKey);
    const requested = parseRange(range, audio.length);
    response.setHeader("Content-Type", row.mimeType);
    response.setHeader("Accept-Ranges", "bytes");
    response.setHeader("Cache-Control", `private, max-age=${PLAYBACK_URL_TTL_SECONDS}`);

    if (requested === "unsatisfiable") {
      response.status(416).setHeader("Content-Range", `bytes */${audio.length}`);
      response.end();
      return;
    }
    if (requested) {
      response.status(206);
      response.setHeader("Content-Range", `bytes ${requested.start}-${requested.end}/${audio.length}`);
      response.setHeader("Content-Length", String(requested.end - requested.start + 1));
      response.end(audio.subarray(requested.start, requested.end + 1));
      return;
    }
    response.status(200).setHeader("Content-Length", String(audio.length));
    response.end(audio);
  }
}

function notFound(): NotFoundException {
  return new NotFoundException({ code: "RECORDING_NOT_FOUND", message: "No recording exists for the given id." });
}
