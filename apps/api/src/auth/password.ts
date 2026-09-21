import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

type ScryptOptions = { N: number; r: number; p: number; maxmem: number };

/**
 * `promisify` collapses `scrypt`'s overloads onto the three-argument one, so
 * the options object — which is where N, r, p and maxmem live, i.e. the
 * entire security of this file — does not typecheck without an explicit
 * signature. The cast narrows to the overload Node actually exports; it does
 * not assert anything the runtime will not do.
 */
const scrypt = promisify(scryptCallback) as (
  password: string,
  salt: Buffer,
  keylen: number,
  options: ScryptOptions,
) => Promise<Buffer>;

/**
 * ACC-01 password hashing, on `node:crypto`'s scrypt.
 *
 * **Why scrypt and not argon2 or bcrypt.** Both of those are native modules.
 * This repository has already lost four CI runs to a lockfile that resolved
 * differently on Windows and Linux because of optional native packages, and
 * the fix was to regenerate the lockfile inside a Linux container — see the
 * comment on the Install step in `.github/workflows/ci.yml`. Adding a native
 * dependency to the one code path that must never fail to build is buying
 * that problem back. scrypt is a memory-hard KDF that OWASP lists as an
 * acceptable choice, it ships with Node, and it costs nothing at install
 * time. Argon2id is the stronger primitive; the parameters below are chosen
 * so this is not the weak link regardless, and §3 of the ACC-01 record says
 * what would change the decision.
 *
 * **Stored format** — `scrypt$N$r$p$salt$hash`, all base64url except the
 * numbers. The parameters travel with the hash rather than living in a
 * constant, so raising them later does not invalidate every existing
 * password: `needsRehash` reports an old hash and the service upgrades it on
 * the next successful login, when the plaintext is briefly in hand.
 */

// N = 2^16 with r = 8 needs 128 * N * r = 64 MiB per hash. Node's default
// maxmem is 32 MiB, so it has to be raised explicitly or scrypt throws —
// which is the failure mode that quietly pushes people down to a weaker N.
const PARAMS = { N: 65_536, r: 8, p: 1 } as const;
const MAXMEM = 128 * PARAMS.N * PARAMS.r * 2;
const KEY_LENGTH = 32;
const SALT_LENGTH = 16;

export const PASSWORD_MIN_LENGTH = 10;
// Long enough not to constrain a passphrase, short enough that nobody can
// use the login endpoint to make the server do 64 MiB of work per megabyte
// of request body.
export const PASSWORD_MAX_LENGTH = 200;

function encode(buffer: Buffer): string {
  return buffer.toString("base64url");
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_LENGTH);
  const derived = await scrypt(password.normalize("NFKC"), salt, KEY_LENGTH, {
    ...PARAMS,
    maxmem: MAXMEM,
  });

  return `scrypt$${PARAMS.N}$${PARAMS.r}$${PARAMS.p}$${encode(salt)}$${encode(derived)}`;
}

/**
 * Verifies a password against a stored hash.
 *
 * Returns `false` rather than throwing for every malformed or unknown stored
 * value: a corrupted row must fail closed as "wrong password", never as a
 * 500 that tells an attacker something about the account.
 */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;

  const [, rawN, rawR, rawP, rawSalt, rawHash] = parts;
  const N = Number(rawN);
  const r = Number(rawR);
  const p = Number(rawP);
  if (!Number.isInteger(N) || !Number.isInteger(r) || !Number.isInteger(p)) return false;

  let salt: Buffer;
  let expected: Buffer;
  try {
    salt = Buffer.from(rawSalt, "base64url");
    expected = Buffer.from(rawHash, "base64url");
  } catch {
    return false;
  }
  if (salt.length === 0 || expected.length === 0) return false;

  let derived: Buffer;
  try {
    derived = await scrypt(password.normalize("NFKC"), salt, expected.length, {
      N,
      r,
      p,
      maxmem: Math.max(MAXMEM, 128 * N * r * 2),
    });
  } catch {
    // Parameters that the stored hash claims but this runtime will not do.
    return false;
  }

  // timingSafeEqual throws on a length mismatch, which would itself be a
  // timing signal; the lengths are equal by construction above, but the
  // guard keeps that true if the format ever changes.
  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}

/**
 * Whether a stored hash was made with weaker parameters than the current
 * ones. Used to upgrade a password during a successful login — the only
 * moment the plaintext is available to re-hash.
 */
export function needsRehash(stored: string): boolean {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return true;

  return (
    Number(parts[1]) < PARAMS.N || Number(parts[2]) < PARAMS.r || Number(parts[3]) < PARAMS.p
  );
}

/**
 * A hash of a value nobody knows, used to spend the same work on a login for
 * an email that does not exist as on one that does.
 *
 * Without this, "no such account" returns in microseconds and "wrong
 * password" takes ~100ms, and that difference is a usable account-enumeration
 * oracle no matter how carefully the error messages are worded. Generated
 * once at module load so the cost is paid at startup, not per request.
 */
export const DUMMY_PASSWORD_HASH_PROMISE: Promise<string> = hashPassword(
  randomBytes(32).toString("base64url"),
);
