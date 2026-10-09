import { describe, expect, it } from "vitest";
import { parseRange, playbackPath, signPlayback, verifyPlayback } from "../src/speaking/playback/recording-playback";

const ID = "01a11f82-c271-788d-9a89-e732ffe02ceb";

describe("recording playback links through the API (MOB-07)", () => {
  it("signs a link that verifies until it expires, and only for that recording", () => {
    const now = Date.UTC(2026, 9, 9, 7, 0, 0);
    const path = playbackPath(ID, 600, now);
    const query = new URL(path, "http://api.test").searchParams;
    const exp = query.get("exp") ?? undefined;
    const sig = query.get("sig") ?? undefined;
    expect(path.startsWith(`/api/v1/speaking/recordings/${ID}/audio?`)).toBe(true);
    expect(verifyPlayback(ID, exp, sig, now + 599_000)).toBe(true);
    expect(verifyPlayback(ID, exp, sig, now + 601_000)).toBe(false);
    expect(verifyPlayback("01a11f82-c271-788d-9a89-e732ffe02cec", exp, sig, now)).toBe(false);
  });

  it("refuses a tampered expiry, a wrong or missing signature", () => {
    const expiresAt = Math.floor(Date.now() / 1000) + 600;
    const sig = signPlayback(ID, expiresAt);
    expect(verifyPlayback(ID, String(expiresAt + 3600), sig)).toBe(false);
    // Always a different last character (replacing it with a fixed one is a no-op 1 time in 64).
    const tampered = `${sig.slice(0, -1)}${sig.endsWith("A") ? "B" : "A"}`;
    expect(verifyPlayback(ID, String(expiresAt), tampered)).toBe(false);
    expect(verifyPlayback(ID, String(expiresAt), undefined)).toBe(false);
    expect(verifyPlayback(ID, "soon", sig)).toBe(false);
  });

  it("reads the byte ranges a media player asks for", () => {
    expect(parseRange(undefined, 1000)).toBeNull();
    expect(parseRange("bytes=0-1", 1000)).toEqual({ start: 0, end: 1 }); // iOS's first probe
    expect(parseRange("bytes=100-", 1000)).toEqual({ start: 100, end: 999 });
    expect(parseRange("bytes=-200", 1000)).toEqual({ start: 800, end: 999 });
    expect(parseRange("bytes=900-5000", 1000)).toEqual({ start: 900, end: 999 });
    expect(parseRange("bytes=1000-", 1000)).toBe("unsatisfiable");
    expect(parseRange("bytes=0-1,5-9", 1000)).toBeNull(); // multi-range: the whole file instead
  });
});
