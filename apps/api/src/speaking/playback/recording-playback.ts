import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * MOB-07 — a recording's playback link through the API itself:
 *
 *   /api/v1/speaking/recordings/:id/audio?exp=<unix seconds>&sig=<hmac>
 *
 * Why not the storage service's own signed URL: that URL carries the storage
 * endpoint's host, which only the API's machine may be able to reach (in
 * development it is `localhost:19000`, unreachable from a phone or through a
 * public tunnel). The API's own host is the one every client already reaches.
 * The link works like a signed URL — no cookie needed, since a media player
 * (AVPlayer on iOS) fetches it on its own — and expires the same way.
 *
 * The signing key is random per API process: a link stops working after a
 * restart, which its 10-minute lifetime already allows for, and there is no
 * secret to configure or leak.
 */

const KEY = randomBytes(32);

export function signPlayback(recordingId: string, expiresAt: number): string {
  return createHmac("sha256", KEY).update(`${recordingId}.${expiresAt}`).digest("base64url");
}

export function playbackPath(recordingId: string, ttlSeconds: number, now = Date.now()): string {
  const expiresAt = Math.floor(now / 1000) + ttlSeconds;
  return `/api/v1/speaking/recordings/${recordingId}/audio?exp=${expiresAt}&sig=${signPlayback(recordingId, expiresAt)}`;
}

export function verifyPlayback(recordingId: string, exp: string | undefined, sig: string | undefined, now = Date.now()): boolean {
  if (!exp || !sig || !/^\d{1,12}$/.test(exp)) return false;
  const expiresAt = Number(exp);
  if (expiresAt * 1000 < now) return false;
  const expected = Buffer.from(signPlayback(recordingId, expiresAt));
  const given = Buffer.from(sig);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/**
 * The byte range a `Range` header asks for, within a file of `size` bytes.
 * null: serve the whole file (no header, or one this does not handle — a
 * multi-range request). "unsatisfiable": answer 416.
 */
export function parseRange(header: string | undefined, size: number): { start: number; end: number } | "unsatisfiable" | null {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match || (match[1] === "" && match[2] === "")) return null;
  let start: number;
  let end: number;
  if (match[1] === "") {
    // "bytes=-500": the last 500 bytes.
    const suffix = Number(match[2]);
    if (suffix === 0) return "unsatisfiable";
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] === "" ? size - 1 : Math.min(Number(match[2]), size - 1);
  }
  if (start >= size || start > end) return "unsatisfiable";
  return { start, end };
}
