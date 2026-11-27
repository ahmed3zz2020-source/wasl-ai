// ============================================================
// WASL AI — FOUNDATION BUILD 01 — local test sessions
// ------------------------------------------------------------
// ⭐ Scope: a LOCAL test login for the synthetic database. It is not
//   a production authentication system and it is not described as one.
// ⭐ The token carries the tenant id so the request can set the
//   trusted database context, but the tenant id alone proves nothing:
//   the session row (token hash + tenant + expiry + revocation) is the
//   proof, and the row level security policy hides every other tenant.
// ⛔ The raw token is returned once and never stored: only its hash
//   is written to the database.
// ⛔ No password is stored: the seed stores a salted hash only.
//
// ⭐⭐⭐ W5-8 — THE HARDENING OF THE WAVE FIVE (this file)
//   ① THE ANSWER OF A MISSING ACCOUNT COSTS A DERIVATION.
//      ⛔ Before: the login refused an unknown user BEFORE any key
//        derivation, so the answer of "no such user" was ~1000 times
//        faster than the answer of "wrong passcode" (the measurement
//        of the report: a derivation costs 125.8 ms at the fastest,
//        the refusal of the missing account costs 0.110 ms of
//        computation). ⭐ That was an oracle of the existence of the
//        account. ⭐ Now the missing account burns one derivation, so
//        the two answers cost the same.
//   ② THE EXPIRY IS READ FAIL CLOSED AND THE CLOCK IS READ AFTER
//      THE QUERY.
//      ⛔ Before: `new Date(row.expires_at).getTime() <= now` was
//        FALSE for a value that cannot be read (the comparison with
//        NaN is always false), so a row with an unreadable expiry
//        (`infinity`, a corrupted value) was NEVER expired.
//      ⭐ Now `expiresAtMillis` returns null for such a value and a
//        null expiry is EXPIRED.
//   ③ THE TENANT OF THE ROW MUST BE THE TENANT OF THE TOKEN.
//      ⭐ The row level security already hides the row of another
//        tenant, but the check is now EXPLICIT in the code, so a
//        change of the policy cannot open a hole silently.
//   ④ THE SESSION SECRET CAN BE ROTATED.
//      ⭐ `rotateSessionSecret` mints a new secret and writes it in
//        the SAME column (`token_hash`): no migration and no new
//        column. ⭐ The write is a COMPARE AND SWAP on the
//        fingerprint that was presented, so two rotations that race
//        leave exactly one winner.
//      ⛔ The wiring into the request path is NOT done here: the
//        client must receive the new token, and that is the decision
//        of the owner (see the report, «يحتاج قرار المالك»).
//   ⑤ THE TTL AND THE REVOCATION REASON ARE BOUNDED.
//      ⭐ A ttl that is not a positive number would create a session
//        that is born expired, and a reason of any length would be
//        written in the row.
// ============================================================

import crypto from 'node:crypto';
import type { PgPool } from '../db/pool.ts';
import { UnitOfWork } from '../db/unit-of-work.ts';
import {
  burnPasscodeDerivationAsync,
  hashPasscode,
  isValidPasscodeLength,
  readStoredHash,
  verifyPasscode,
  verifyPasscodeAsync,
} from './password.ts';

// ⭐ The key derivation lives in `server/auth/password.ts` (scrypt).
// ⛔ It is re-exported here for the callers that already import the
//   session helpers, but the identity of the algorithm belongs to the
//   password module, not to the session module.
// ⭐⭐ D-069 / M67: the ASYNCHRONOUS derivation is the one the
//   request path uses: it runs on the thread pool, so the event loop
//   keeps serving the other requests while the key is derived.
export { hashPasscode, verifyPasscode, verifyPasscodeAsync };

export const TENANT_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{2,63}$/;
/** ⭐ The membership statuses the server understands. */
export const KNOWN_MEMBERSHIP_STATUSES: readonly string[] = Object.freeze([
  'active',
  'revoked',
  'disabled',
]);
const TOKEN_PREFIX = 'wsl';
/** ⭐ W5-8: the bytes of the secret of a session (192 bits). */
const SECRET_BYTES = 24;
/** ⭐ W5-8: the bytes of the identifier of a session (72 bits). */
const SESSION_ID_BYTES = 9;
/** ⭐ W5-8: the longest reason a revocation may carry. */
export const MAX_REVOCATION_REASON_LENGTH = 120;

export class SessionError extends Error {
  readonly code: string;
  readonly status: number;
  constructor(code: string, status: number, message: string) {
    super(message);
    this.name = 'SessionError';
    this.code = code;
    this.status = status;
  }
}

export interface LoginInput {
  readonly tenantId: string;
  readonly userId: string;
  readonly passcode: string;
}

export interface SessionRecord {
  readonly sessionId: string;
  readonly tenantId: string;
  readonly userId: string;
  readonly membershipId: string;
  readonly role: string;
  readonly actorId: string;
  readonly expiresAt: string;
}

export interface LoginResult {
  readonly token: string;
  readonly session: SessionRecord;
}

/** ⭐⭐ W5-8: the answer of a rotation of the secret of a session. */
export interface RotationResult {
  readonly token: string;
  readonly session: SessionRecord;
}


function hashToken(secret: string): string {
  return crypto.createHash('sha256').update(secret).digest('hex');
}

export function buildToken(tenantId: string, sessionId: string, secret: string): string {
  return `${TOKEN_PREFIX}.${tenantId}.${sessionId}.${secret}`;
}

export function parseToken(token: string): { tenantId: string; sessionId: string; secret: string } | null {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 4) return null;
  const [prefix, tenantId, sessionId, secret] = parts as [string, string, string, string];
  if (prefix !== TOKEN_PREFIX) return null;
  if (!TENANT_ID_PATTERN.test(tenantId)) return null;
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{1,63}$/.test(sessionId)) return null;
  if (secret.length < 16) return null;
  return { tenantId, sessionId, secret };
}

/**
 * ⭐⭐ W5-8: the expiry of a session, in milliseconds.
 * ⭐ It is PURE and it FAILS CLOSED: a value that cannot be read
 *   (an `infinity` of the database, a corrupted value, a value of an
 *   unknown type) returns null, and null means EXPIRED.
 * ⛔ Before: `new Date(value).getTime() <= now` was FALSE when the
 *   value could not be read (the comparison with NaN is always
 *   false), so such a session was accepted for ever.
 */
export function expiresAtMillis(value: unknown): number | null {
  if (value instanceof Date) {
    const millis = value.getTime();
    return Number.isFinite(millis) ? millis : null;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string') {
    const millis = new Date(value).getTime();
    return Number.isFinite(millis) ? millis : null;
  }
  return null;
}

/**
 * ⭐⭐ W5-8: is this session expired?
 * ⭐ It is PURE and it FAILS CLOSED: an expiry that cannot be read is
 *   EXPIRED, because the alternative (the comparison of the original
 *   code) let a session whose expiry was `infinity` live for ever.
 */
export function isSessionExpired(expiresAt: unknown, nowMs: number): boolean {
  const expiry = expiresAtMillis(expiresAt);
  if (expiry === null) return true;
  return expiry <= nowMs;
}

/**
 * ⭐⭐ W5-8: the tenant of the row must be the tenant of the token.
 * ⭐ It is PURE, so the test file proves it without a database.
 */
export function sessionTenantMatches(rowTenantId: unknown, tokenTenantId: string): boolean {
  return typeof rowTenantId === 'string' && rowTenantId === tokenTenantId;
}

/** ⭐ Create a session for a synthetic user of a tenant. */
export async function login(
  pool: PgPool,
  input: LoginInput,
  ttlSeconds: number,
  now: () => Date = () => new Date(),
): Promise<LoginResult> {
  if (!TENANT_ID_PATTERN.test(input.tenantId)) {
    throw new SessionError('tenant_invalid', 400, 'tenant id is not valid');
  }
  // ⭐⭐ W5-8: the length of the passcode is bounded on both ends
  // (the module of the password owns the constants).
  if (!isValidPasscodeLength(input.passcode)) {
    throw new SessionError('passcode_invalid', 400, 'passcode is not valid');
  }
  // ⭐⭐ W5-8: a ttl that is not a positive number would create a
  // session that is born expired: the login fails closed instead.
  if (!Number.isFinite(ttlSeconds) || ttlSeconds <= 0) {
    throw new SessionError('session_ttl_invalid', 500, 'session ttl is not valid');
  }
  const issuedAt = now();
  const expiresAt = new Date(issuedAt.getTime() + ttlSeconds * 1000);

  return UnitOfWork.run(pool, input.tenantId, async (uow) => {
    const result = await uow.query<{
      user_id: string;
      display_name: string;
      passcode_hash: string;
      status: string;
      membership_id: string;
      role: string;
      membership_status: string;
    }>(
      `select u.id as user_id, u.display_name, u.passcode_hash, u.status,
              m.id as membership_id, m.role, m.status as membership_status
         from users u
         join memberships m on m.user_id = u.id
        where u.id = $1 and m.tenant_id = $2`,
      [input.userId, input.tenantId],
    );
    const row = result.rows[0];
    if (!row) {
      // ⭐⭐⭐ W5-8: the answer of a MISSING ACCOUNT costs a
      //   derivation, exactly like the answer of a wrong passcode.
      //   ⛔ Without it the time of the answer told the attacker
      //   whether the user id exists (the measurement of the report:
      //   1 ms of computation against 59 ms of derivation, the fastest
      //   of the three runs).
      await burnPasscodeDerivationAsync(input.passcode);
      throw new SessionError('credentials_invalid', 401, 'unknown user for this tenant');
    }
    if (readStoredHash(row.passcode_hash) === null) {
      // ⭐⭐ W5-8: a stored value that cannot be used (a legacy row,
      //   a corrupted row) is refused, but it STILL costs a
      //   derivation: otherwise the time of the answer would tell the
      //   attacker that the account exists and that its row is old.
      await burnPasscodeDerivationAsync(input.passcode);
      throw new SessionError('credentials_invalid', 401, 'passcode does not match');
    }
    // ⭐⭐ D-069 / M67: the derivation is asynchronous, so a burst
    //   of login attempts never blocks the event loop of the server.
    if (!(await verifyPasscodeAsync(row.passcode_hash, input.passcode))) {
      throw new SessionError('credentials_invalid', 401, 'passcode does not match');
    }
    if (row.status !== 'active') {
      throw new SessionError('user_disabled', 403, 'user is disabled');
    }
    if (!KNOWN_MEMBERSHIP_STATUSES.includes(row.membership_status)) {
      // M63: the declared rejection code of the identity contract is
      // reachable here: an unknown membership status is not a revoked
      // membership, it is an invalid identity status.
      throw new SessionError('identity_status_invalid', 403, 'membership status is not a declared one');
    }
    if (row.membership_status !== 'active') {
      throw new SessionError('membership_revoked', 403, 'membership is not active');
    }

    const sessionId = `sess_${crypto.randomBytes(SESSION_ID_BYTES).toString('hex')}`;
    const secret = crypto.randomBytes(SECRET_BYTES).toString('base64url');
    await uow.query(
      `insert into sessions
         (id, tenant_id, user_id, membership_id, role, token_hash, issued_at, expires_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        sessionId,
        input.tenantId,
        row.user_id,
        row.membership_id,
        row.role,
        hashToken(secret),
        issuedAt.toISOString(),
        expiresAt.toISOString(),
      ],
    );
    return {
      token: buildToken(input.tenantId, sessionId, secret),
      session: {
        sessionId,
        tenantId: input.tenantId,
        userId: row.user_id,
        membershipId: row.membership_id,
        role: row.role,
        actorId: row.user_id,
        expiresAt: expiresAt.toISOString(),
      },
    };
  });
}

/** ⭐ Resolve a bearer token into a trusted session record. */
export async function resolveSession(
  pool: PgPool,
  token: string,
  now: () => Date = () => new Date(),
): Promise<SessionRecord> {
  const parsed = parseToken(token);
  if (!parsed) {
    throw new SessionError('token_invalid', 401, 'token is not valid');
  }
  return UnitOfWork.run(pool, parsed.tenantId, async (uow) => {
    const result = await uow.query<{
      id: string;
      tenant_id: string;
      user_id: string;
      membership_id: string;
      session_role: string;
      live_role: string;
      expires_at: string;
      revoked_at: string | null;
      user_status: string;
      membership_status: string;
    }>(
      // ⭐⭐ D-069 / M67: the role of the session row is a SNAPSHOT
      //   taken at the login. The authority is the LIVE membership row, so
      //   a role that is changed (promoted or demoted) takes effect on the
      //   next request instead of waiting for the session to expire.
      `select s.id, s.tenant_id, s.user_id, s.membership_id,
              s.role as session_role, m.role as live_role,
              s.expires_at, s.revoked_at,
              u.status as user_status, m.status as membership_status
         from sessions s
         join users u on u.id = s.user_id
         join memberships m on m.id = s.membership_id
        where s.id = $1 and s.token_hash = $2`,
      [parsed.sessionId, hashToken(parsed.secret)],
    );
    const row = result.rows[0];
    if (!row) {
      throw new SessionError('session_unknown', 401, 'session is not known');
    }
    // ⭐⭐ W5-8: the row must belong to the tenant of the token.
    //   The row level security already hides it, but the refusal is
    //   now explicit in the code.
    if (!sessionTenantMatches(row.tenant_id, parsed.tenantId)) {
      throw new SessionError('session_unknown', 401, 'session is not known');
    }
    if (row.revoked_at) {
      throw new SessionError('session_revoked', 401, 'session was revoked');
    }
    // ⭐⭐ W5-8: the clock is read AFTER the query, so a session that
    //   expires while the query runs is refused.
    // ⭐⭐ W5-8: an expiry that cannot be read is EXPIRED (fail closed).
    if (isSessionExpired(row.expires_at, now().getTime())) {
      throw new SessionError('session_expired', 401, 'session expired');
    }
    if (row.user_status !== 'active') {
      throw new SessionError('user_disabled', 403, 'user is disabled');
    }
    if (!KNOWN_MEMBERSHIP_STATUSES.includes(row.membership_status)) {
      // M63: the declared rejection code of the identity contract is
      // reachable here: an unknown membership status is not a revoked
      // membership, it is an invalid identity status.
      throw new SessionError('identity_status_invalid', 403, 'membership status is not a declared one');
    }
    if (row.membership_status !== 'active') {
      throw new SessionError('membership_revoked', 403, 'membership is not active');
    }
    return {
      sessionId: row.id,
      tenantId: row.tenant_id,
      userId: row.user_id,
      membershipId: row.membership_id,
      // ⭐ The live role of the membership (not the snapshot).
      role: row.live_role,
      actorId: row.user_id,
      expiresAt: row.expires_at,
    };
  });
}

/**
 * ⭐⭐⭐ W5-8: ROTATE THE SECRET OF A SESSION.
 * ⭐ The session keeps its identifier, its expiry and its row: only
 *   the fingerprint of the secret is replaced, in the SAME column
 *   (`token_hash`). ⭐ No migration and no new column are needed.
 * ⭐⭐ THE WRITE IS A COMPARE AND SWAP: the row is changed only while
 *   it still carries the fingerprint that was presented. Two rotations
 *   that race therefore leave exactly ONE winner: the loser finds no
 *   row and fails closed, so the old token of the loser is dead.
 * ⛔ The expiry is NOT extended: the rotation gives no extra life to
 *   the session, it only replaces the secret.
 * ⛔ The wiring into the request path is NOT done here: the client
 *   must receive the new token (see the report, «يحتاج قرار المالك»).
 */
export async function rotateSessionSecret(
  pool: PgPool,
  token: string,
  now: () => Date = () => new Date(),
): Promise<RotationResult> {
  const parsed = parseToken(token);
  if (!parsed) {
    throw new SessionError('token_invalid', 401, 'token is not valid');
  }
  return UnitOfWork.run(pool, parsed.tenantId, async (uow) => {
    const result = await uow.query<{
      id: string;
      tenant_id: string;
      user_id: string;
      membership_id: string;
      live_role: string;
      expires_at: string;
      revoked_at: string | null;
      user_status: string;
      membership_status: string;
    }>(
      `select s.id, s.tenant_id, s.user_id, s.membership_id,
              m.role as live_role, s.expires_at, s.revoked_at,
              u.status as user_status, m.status as membership_status
         from sessions s
         join users u on u.id = s.user_id
         join memberships m on m.id = s.membership_id
        where s.id = $1 and s.token_hash = $2`,
      [parsed.sessionId, hashToken(parsed.secret)],
    );
    const row = result.rows[0];
    if (!row) {
      throw new SessionError('session_unknown', 401, 'session is not known');
    }
    if (!sessionTenantMatches(row.tenant_id, parsed.tenantId)) {
      throw new SessionError('session_unknown', 401, 'session is not known');
    }
    if (row.revoked_at) {
      throw new SessionError('session_revoked', 401, 'session was revoked');
    }
    if (isSessionExpired(row.expires_at, now().getTime())) {
      throw new SessionError('session_expired', 401, 'session expired');
    }
    const secret = crypto.randomBytes(SECRET_BYTES).toString('base64url');
    const updated = await uow.query(
      `update sessions set token_hash = $3
        where id = $1 and tenant_id = $2 and token_hash = $4 and revoked_at is null`,
      [row.id, row.tenant_id, hashToken(secret), hashToken(parsed.secret)],
    );
    if (updated.rowCount !== 1) {
      // ⭐ The rotation lost the race: the row carries another
      //   fingerprint now, so the token that was presented is dead.
      throw new SessionError('session_unknown', 401, 'session is not known');
    }
    return {
      token: buildToken(row.tenant_id, row.id, secret),
      session: {
        sessionId: row.id,
        tenantId: row.tenant_id,
        userId: row.user_id,
        membershipId: row.membership_id,
        role: row.live_role,
        actorId: row.user_id,
        expiresAt: row.expires_at,
      },
    };
  });
}

/** ⭐ Revoke a session (logout / owner action). */
export async function revokeSession(
  pool: PgPool,
  tenantId: string,
  sessionId: string,
  reason = 'logout',
): Promise<boolean> {
  // ⭐⭐ W5-8: the reason is bounded: it is written in the row, and a
  // reason of any length would grow the table of the sessions.
  if (typeof reason !== 'string' || reason.length === 0 || reason.length > MAX_REVOCATION_REASON_LENGTH) {
    throw new SessionError('reason_invalid', 400, 'revocation reason is not valid');
  }
  return UnitOfWork.run(pool, tenantId, async (uow) => {
    const result = await uow.query(
      `update sessions set revoked_at = now(), revoked_reason = $3
        where id = $1 and tenant_id = $2 and revoked_at is null`,
      [sessionId, tenantId, reason],
    );
    return result.rowCount > 0;
  });
}
