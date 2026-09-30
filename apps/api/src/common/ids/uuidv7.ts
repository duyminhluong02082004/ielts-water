import { randomBytes } from "node:crypto";

/**
 * A UUIDv7 (RFC 9562): 48-bit Unix-millisecond timestamp, then random bits —
 * the same kind of id Prisma's `@default(uuid(7))` assigns (PLAT-02 §3).
 * Needed where an id must exist before its row does, e.g. a stored object's
 * key that embeds the id of the row about to describe it.
 */
export function uuidv7(): string {
  const bytes = randomBytes(16);
  let timestamp = Date.now();

  for (let index = 5; index >= 0; index -= 1) {
    bytes[index] = timestamp % 256;
    timestamp = Math.floor(timestamp / 256);
  }

  bytes[6] = (bytes[6] & 0x0f) | 0x70;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
