// ============================================================
// WASL AI — FOUNDATION BUILD 02 — password key derivation
// ------------------------------------------------------------
// ⭐ A dedicated key derivation function (scrypt) replaces the
//   experimental SHA-256 of the local test path.
// ⭐ The stored value is versioned and self describing:
//   `scrypt$N$r$p$<salt>$<key>` (base64 parts).
// ⛔ The parameters are NOT read back from the stored value: only the
//   exact configured cost is accepted, so a tampered row cannot ask
//   the server for an expensive computation.
// ⛔ A legacy value (the old `salt:digest` SHA-256 form) is refused:
//   the verification fails closed and the synthetic seed must be
//   rebuilt (`npm run db:setup`).
// ⛔ This is still an EXPERIMENTAL local identity system: it is not a
//   production authentication (no second factor, no identity
//   provider, no production policy). It only removes the fast hash
//   that made the local passcodes cheap to attack.
// ⛔ scrypt is CPU bound and runs synchronously: at the configured
//   cost it takes from 119 ms to 378 ms per derivation on the machine
//   of the wave five measurement (the numbers are measured, not
//   estimated: the probe of `docs/wave5/auth-hardening/REPORT.md`
//   measured five derivations at a time, while the machine was busy
//   with the official measurement).
//   That is acceptable for the local test identity and it is the
//   reason the cost is a configuration constant, not a per request
//   parameter.
//
// ⭐⭐⭐ W5-8 — THE HARDENING OF THE WAVE FIVE (this file)
//   ① THE LENGTH OF A PASSCODE IS BOUNDED ON BOTH ENDS.
//      ⛔ Before: the hash accepted ANY non empty string (a one
//        character passcode was hashed happily) and the verification
//        accepted ANY string at all (the empty one included).
//      ⭐ Now: `MIN_PASSCODE_LENGTH` and `MAX_PASSCODE_LENGTH` are
//        declared constants, the hash refuses the values outside them
//        and the verification refuses them WITHOUT deriving a key
//        (so an oversized passcode cannot spend the CPU of a
//        derivation).
//   ② THE PARSING OF A STORED VALUE LIVES IN ONE PURE FUNCTION.
//      ⭐ `readStoredHash` is the single reader of the stored format:
//        the synchronous and the asynchronous verification share it,
//        so the two cannot drift apart.
//      ⛔ Before: the two verifiers carried two COPIES of the parser,
//        and the `try / catch` around the base64 decoding was DEAD
//        CODE: `Buffer.from(value, 'base64')` never throws in Node,
//        it ignores the characters that are not base64.
//   ③ THE COST OF A DERIVATION CAN BE BURNED ON PURPOSE.
//      ⭐ `burnPasscodeDerivation` performs EXACTLY ONE derivation at
//        the configured cost and throws the result away.
//      ⭐ It is what the login path uses when the account does not
//        exist: the answer then costs the same as the answer of a
//        wrong passcode, so the response time does not tell an
//        attacker whether the user id exists.
// ============================================================

import crypto from 'node:crypto';

export const PASSWORD_ALGORITHM = 'scrypt';

/** ⭐ The cost parameters. They are fixed and never read from the row. */
export const SCRYPT_COST = 16384; // N
export const SCRYPT_BLOCK_SIZE = 8; // r
export const SCRYPT_PARALLELISM = 1; // p
const KEY_LENGTH = 32;
const SALT_LENGTH = 16;
/** ⭐ scrypt needs ~128 * N * r bytes: 64 MB is a safe ceiling. */
const MAX_MEMORY = 64 * 1024 * 1024;
/**
 * ⭐⭐ W5-8: the shortest passcode the module accepts.
 * ⛔ The login path refused the values shorter than 4 already, but the
 *   HASH function accepted them: a row could hold a one character
 *   passcode, and the rate limit would be the only thing in its way.
 */
export const MIN_PASSCODE_LENGTH = 4;
/**
 * ⭐⭐ W5-8: the longest passcode the module accepts.
 * ⛔ The bound is what keeps an oversized body away from the key
 *   derivation: the derivation hashes the passcode, so a passcode of
 *   any length would be accepted without a ceiling.
 */
export const MAX_PASSCODE_LENGTH = 256;

export interface PasswordHashParameters {
  readonly N: number;
  readonly r: number;
  readonly p: number;
  readonly maxmem: number;
}

export const PASSWORD_HASH_PARAMETERS: PasswordHashParameters = Object.freeze({
  N: SCRYPT_COST,
  r: SCRYPT_BLOCK_SIZE,
  p: SCRYPT_PARALLELISM,
  maxmem: MAX_MEMORY,
});

/**
 * ⭐ W5-8: is this passcode inside the declared bounds?
 * ⭐ It is a PURE function: the login path and the test file use it.
 */
export function isValidPasscodeLength(passcode: unknown): boolean {
  if (typeof passcode !== 'string') return false;
  return passcode.length >= MIN_PASSCODE_LENGTH && passcode.length <= MAX_PASSCODE_LENGTH;
}

/** ⭐⭐ W5-8: the parts of a stored value that the derivation needs. */
export interface StoredHashParts {
  readonly salt: Buffer;
  readonly expected: Buffer;
}

/**
 * ⭐⭐ W5-8: the ONE reader of the stored format.
 * ⭐ It is pure: it reads a string and returns the salt and the key,
 *   or null when the value cannot be used.
 * ⛔ It is FAIL CLOSED: a legacy value, a value with another cost, a
 *   value with a wrong salt or a wrong key length, and a value whose
 *   base64 is not canonical are ALL refused.
 * ⛔ The base64 of the salt and of the key must be CANONICAL: the
 *   decoder of Node ignores the characters that are not base64, so
 *   without this check several strings would decode to the same key
 *   and the stored value would not be unique any more.
 */
export function readStoredHash(stored: string): StoredHashParts | null {
  if (typeof stored !== 'string') return null;
  const parts = stored.split('$');
  if (parts.length !== 6) return null;
  const [algorithm, n, r, p, saltPart, keyPart] = parts as [
    string,
    string,
    string,
    string,
    string,
    string,
  ];
  if (algorithm !== PASSWORD_ALGORITHM) return null;
  // ⛔ Only the configured cost is accepted (no parameter injection).
  if (n !== String(SCRYPT_COST)) return null;
  if (r !== String(SCRYPT_BLOCK_SIZE)) return null;
  if (p !== String(SCRYPT_PARALLELISM)) return null;
  const salt = Buffer.from(saltPart, 'base64');
  const expected = Buffer.from(keyPart, 'base64');
  if (salt.length !== SALT_LENGTH) return null;
  if (expected.length !== KEY_LENGTH) return null;
  if (salt.toString('base64') !== saltPart) return null;
  if (expected.toString('base64') !== keyPart) return null;
  return { salt, expected };
}

/** ⭐ Derive a new salted hash (the salt is random for every call). */
export function hashPasscode(passcode: string): string {
  if (!isValidPasscodeLength(passcode)) {
    throw new Error('passcode_invalid');
  }
  const salt = crypto.randomBytes(SALT_LENGTH);
  const derived = crypto.scryptSync(passcode, salt, KEY_LENGTH, PASSWORD_HASH_PARAMETERS);
  return [
    PASSWORD_ALGORITHM,
    String(SCRYPT_COST),
    String(SCRYPT_BLOCK_SIZE),
    String(SCRYPT_PARALLELISM),
    salt.toString('base64'),
    derived.toString('base64'),
  ].join('$');
}

/** ⭐ Verify a passcode against a stored hash (constant time). */
export function verifyPasscode(stored: string, passcode: string): boolean {
  if (typeof stored !== 'string' || typeof passcode !== 'string') return false;
  // ⭐ W5-8: a passcode outside the bounds is refused WITHOUT a
  // derivation: the key is never derived from an oversized input.
  if (!isValidPasscodeLength(passcode)) return false;
  const parts = readStoredHash(stored);
  if (!parts) return false;
  let derived: Buffer;
  try {
    derived = crypto.scryptSync(passcode, parts.salt, KEY_LENGTH, PASSWORD_HASH_PARAMETERS);
  } catch {
    return false;
  }
  // ⭐⭐ The comparison is CONSTANT TIME: the two keys have the same
  // length (the parser checked it), so `timingSafeEqual` never throws.
  return crypto.timingSafeEqual(derived, parts.expected);
}

// ============================================================
// FOUNDATION BUILD 02 / PHASE 02 (D-069) — M67
// ⭐⭐⭐ The asynchronous key derivation
// ------------------------------------------------------------
// ⭐ WHY
//   `scryptSync` blocks the event loop for the whole derivation (~130 ms
//   at the configured cost). A burst of login attempts therefore
//   stopped the WHOLE server: the health check, the ready probe and
//   every other request waited behind the derivations of the
//   attacker. The key derivation is the most expensive thing the
//   process does, so it must not run on the event loop.
// ⭐ HOW
//   `crypto.scrypt` (the asynchronous form) runs the derivation on the
//   libuv thread pool: the event loop keeps serving the other
//   requests while the key is derived.
// ⛔ The parameters and the stored format are EXACTLY the same as the
//   synchronous ones: a hash written by one function is verified by
//   the other, so the existing synthetic passcodes keep working and
//   the security level does not change.
// ⛔ The derivation is still CPU bound: the thread pool is the
//   bottleneck, not the event loop. That is why the platform wide
//   login budget exists (server/auth/rate-limit.ts).
// ============================================================

/** ⭐ Derive the key without blocking the event loop. */
function scryptAsync(
  passcode: string,
  salt: Buffer,
  keyLength: number,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(passcode, salt, keyLength, PASSWORD_HASH_PARAMETERS, (error, derived) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(derived);
    });
  });
}

/** ⭐⭐ Derive a new salted hash (the salt is random for every call). */
export async function hashPasscodeAsync(passcode: string): Promise<string> {
  if (!isValidPasscodeLength(passcode)) {
    throw new Error('passcode_invalid');
  }
  const salt = crypto.randomBytes(SALT_LENGTH);
  const derived = await scryptAsync(passcode, salt, KEY_LENGTH);
  return [
    PASSWORD_ALGORITHM,
    String(SCRYPT_COST),
    String(SCRYPT_BLOCK_SIZE),
    String(SCRYPT_PARALLELISM),
    salt.toString('base64'),
    derived.toString('base64'),
  ].join('$');
}

/** ⭐⭐ Verify a passcode without blocking the event loop (constant time). */
export async function verifyPasscodeAsync(stored: string, passcode: string): Promise<boolean> {
  if (typeof stored !== 'string' || typeof passcode !== 'string') return false;
  if (!isValidPasscodeLength(passcode)) return false;
  const parts = readStoredHash(stored);
  if (!parts) return false;
  let derived: Buffer;
  try {
    derived = await scryptAsync(passcode, parts.salt, KEY_LENGTH);
  } catch {
    return false;
  }
  return crypto.timingSafeEqual(derived, parts.expected);
}

/**
 * ⭐⭐ W5-8: burn ONE derivation on purpose.
 * ⭐ The cost is the cost of a real derivation (same parameters, same
 *   length of key), and the result is thrown away.
 * ⭐ It closes the ORACLE OF THE MISSING ACCOUNT: the login path uses
 *   it when the user row does not exist, so the two answers (unknown
 *   user and wrong passcode) cost the same and the response time no
 *   longer tells the attacker whether the user id exists.
 * ⛔ It never authenticates anybody: nothing is stored and nothing is
 *   compared, so a burn can never open a session.
 */
export async function burnPasscodeDerivationAsync(passcode: string): Promise<void> {
  const salt = crypto.randomBytes(SALT_LENGTH);
  await scryptAsync(typeof passcode === 'string' ? passcode : '', salt, KEY_LENGTH);
}

/**
 * ⭐⭐ W5-8: the synchronous form of the burn.
 * ⭐ It exists for the callers that cannot await (the tooling).
 */
export function burnPasscodeDerivation(passcode: string): void {
  const salt = crypto.randomBytes(SALT_LENGTH);
  crypto.scryptSync(
    typeof passcode === 'string' ? passcode : '',
    salt,
    KEY_LENGTH,
    PASSWORD_HASH_PARAMETERS,
  );
}

/** ⭐ True when the stored value uses the current algorithm and cost. */
export function isCurrentPasswordHash(stored: string): boolean {
  if (typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 6) return false;
  return (
    parts[0] === PASSWORD_ALGORITHM &&
    parts[1] === String(SCRYPT_COST) &&
    parts[2] === String(SCRYPT_BLOCK_SIZE) &&
    parts[3] === String(SCRYPT_PARALLELISM)
  );
}
