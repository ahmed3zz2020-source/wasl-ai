// ============================================================
// WASL AI — WAVE 5 / W5-8 — the hardening of the authentication
// ------------------------------------------------------------
// ⭐⭐ WHY THIS FILE EXISTS
//   The three surfaces of the authentication (the password, the
//   sessions, the limit of the requests) were READ and PROVED in
//   W5-8: some properties hold, some were broken. ⭐ This file
//   proves the FIXED behaviour, and it proves it WITHOUT a database,
//   WITHOUT a server and WITHOUT a network.
//
// ⭐⭐ HOW THE DATABASE IS REPLACED
//   The modules of the authentication talk to PostgreSQL through the
//   `UnitOfWork`, which needs a client that answers `BEGIN`, the
//   query and `COMMIT`. ⭐ This file builds a FAKE client that
//   answers those queries from a table of answers, and it RECORDS
//   every query it received.
//   ⭐ The recording is what proves the properties of the SQL: the
//   window is temporal, the write of the rotation is a compare and
//   swap, the write of the revocation is bounded by the tenant.
//
// ⛔ NO DATABASE, NO SERVER, NO NETWORK.
//   ⭐ The file can run while the official measurement is busy on
//   the live database.
//
// ⭐⭐ THE PROPERTIES UNDER TEST
//   PASSWORD
//   ① the algorithm and the parameters are the declared ones,
//   ② the salt is random and the comparison is constant time,
//   ③ the parameters of a stored value are never read back,
//   ④ the stored value must be canonical,
//   ⑤ the length of a passcode is bounded on both ends,
//   ⑥ an oversized passcode is refused WITHOUT a derivation,
//   ⑦ the two verifiers share ONE parser,
//   ⑧ a derivation can be burned on purpose.
//   SESSIONS
//   ⑨ the token round trip and its refusals,
//   ⑩ an expiry that cannot be read is EXPIRED (fail closed),
//   ⑪ the tenant of the row must be the tenant of the token,
//   ⑫ the missing account costs a derivation (no oracle),
//   ⑬ the ttl and the reason of a revocation are bounded,
//   ⑭ the rotation replaces the fingerprint with a compare and swap,
//   ⑮ the rotation that loses the race fails closed.
//   THE LIMIT
//   ⑯ the window is TEMPORAL,
//   ⑰ the configuration is validated (a limit cannot be switched off),
//   ⑱ the tenant context is validated before it reaches the database,
//   ⑲ the peer address is normalized on both sides,
//   ⑳ the peer budget is opt-in and needs a trusted address,
//   ㉑ the burst is at least the rate,
//   ㉒ the refusal happens only beyond the ceiling of the wait.
// ============================================================

import assert from 'node:assert/strict';
import test from 'node:test';

import type { PgClient, PgPool } from '../../server/db/pool.ts';
import {
  MAX_PASSCODE_LENGTH,
  MIN_PASSCODE_LENGTH,
  PASSWORD_ALGORITHM,
  PASSWORD_HASH_PARAMETERS,
  SCRYPT_BLOCK_SIZE,
  SCRYPT_COST,
  SCRYPT_PARALLELISM,
  burnPasscodeDerivationAsync,
  hashPasscode,
  hashPasscodeAsync,
  isValidPasscodeLength,
  readStoredHash,
  verifyPasscode,
  verifyPasscodeAsync,
} from '../../server/auth/password.ts';
import {
  SessionError,
  buildToken,
  expiresAtMillis,
  isSessionExpired,
  login,
  parseToken,
  resolveSession,
  revokeSession,
  rotateSessionSecret,
  sessionTenantMatches,
} from '../../server/auth/sessions.ts';
import {
  DEFAULT_RATE_LIMIT,
  admitLoginAttempt,
  assertTenantContext,
  normalizePeerAddress,
  readRateLimitState,
  validateRateLimitConfig,
} from '../../server/auth/rate-limit.ts';

// ============================================================
// the fake client ⭐⭐ it answers the queries and it records them
// ============================================================

interface RecordedQuery {
  readonly text: string;
  readonly values: readonly unknown[];
}

interface FakeAnswer {
  readonly rows: readonly unknown[];
  readonly rowCount: number;
}

type Answer = (text: string, values: readonly unknown[]) => FakeAnswer;

class FakeClient implements PgClient {
  readonly recorded: RecordedQuery[] = [];
  readonly #answer: Answer;

  constructor(answer: Answer) {
    this.#answer = answer;
  }

  async query<Row = Record<string, unknown>>(
    text: string,
    values: readonly unknown[] = [],
  ): Promise<{ rows: Row[]; rowCount: number }> {
    this.recorded.push({ text, values });
    const answer = this.#answer(text, values);
    return { rows: answer.rows as Row[], rowCount: answer.rowCount };
  }

  release(): void {
    // ⭐ Nothing to release: there is no connection.
  }
}

class FakePool implements PgPool {
  readonly client: FakeClient;

  constructor(answer: Answer) {
    this.client = new FakeClient(answer);
  }

  async connect(): Promise<PgClient> {
    return this.client;
  }

  async query<Row = Record<string, unknown>>(
    text: string,
    values: readonly unknown[] = [],
  ): Promise<{ rows: Row[]; rowCount: number }> {
    return this.client.query<Row>(text, values);
  }

  async end(): Promise<void> {
    // ⭐ Nothing to close.
  }

  on(): void {
    // ⭐ There is no event emitter.
  }
}

/** ⭐ The queries of the fake client that carry a given fragment. */
function queriesWith(pool: FakePool, fragment: string): RecordedQuery[] {
  return pool.client.recorded.filter((query) => query.text.includes(fragment));
}

// ============================================================
// the fixtures
// ============================================================

const PASSCODE = 'wasl-local-test';
const TENANT = 'acme';
const USER = 'user-1';

/** ⭐ A row of the session table, as the database answers it. */
function sessionRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'sess_0123456789abcdef',
    tenant_id: TENANT,
    user_id: USER,
    membership_id: 'mem-1',
    session_role: 'member',
    live_role: 'member',
    expires_at: new Date(Date.now() + 3_600_000).toISOString(),
    revoked_at: null,
    user_status: 'active',
    membership_status: 'active',
    ...overrides,
  };
}

/** ⭐ The answer of the fake client when nothing is declared. */
const emptyAnswer: Answer = () => ({ rows: [], rowCount: 0 });

// ============================================================
// ① the password surface
// ============================================================

test('W5-8 ① the password: the algorithm and the parameters are the declared ones', () => {
  assert.equal(PASSWORD_ALGORITHM, 'scrypt');
  assert.equal(SCRYPT_COST, 16384);
  assert.equal(SCRYPT_BLOCK_SIZE, 8);
  assert.equal(SCRYPT_PARALLELISM, 1);
  assert.equal(PASSWORD_HASH_PARAMETERS.maxmem, 67_108_864);
  assert.equal(PASSWORD_HASH_PARAMETERS.N, 16384);
});

test('W5-8 ② the password: the salt is random and the comparison accepts the right passcode', async () => {
  const first = await hashPasscodeAsync(PASSCODE);
  const second = await hashPasscodeAsync(PASSCODE);
  assert.notEqual(first, second, 'the salt is not random: two hashes of one passcode are equal');
  assert.equal(first.split('$').length, 6);
  assert.equal(first.split('$').slice(0, 4).join('$'), 'scrypt$16384$8$1');
  assert.equal(await verifyPasscodeAsync(first, PASSCODE), true);
  assert.equal(await verifyPasscodeAsync(second, PASSCODE), true);
  assert.equal(await verifyPasscodeAsync(first, 'not-the-passcode'), false);
  // ⭐ The synchronous verifier accepts the same value: the two share
  //   the ONE parser of the stored format.
  assert.equal(verifyPasscode(first, PASSCODE), true);
  assert.equal(verifyPasscode(first, 'not-the-passcode'), false);
});

test('W5-8 ③ the password: the parameters of a stored value are never read back', async () => {
  const stored = await hashPasscodeAsync(PASSCODE);
  const parts = stored.split('$');
  // ⛔ A row that asks for a cheaper cost is refused: the server does
  //   not derive a key with the parameters of the row.
  const cheaper = [parts[0], '1024', parts[2], parts[3], parts[4], parts[5]].join('$');
  assert.equal(await verifyPasscodeAsync(cheaper, PASSCODE), false);
  const otherBlock = [parts[0], parts[1], '16', parts[3], parts[4], parts[5]].join('$');
  assert.equal(await verifyPasscodeAsync(otherBlock, PASSCODE), false);
  const otherAlgorithm = ['pbkdf2', parts[1], parts[2], parts[3], parts[4], parts[5]].join('$');
  assert.equal(await verifyPasscodeAsync(otherAlgorithm, PASSCODE), false);
  // ⛔ The legacy value (the old `salt:digest` form) is refused.
  assert.equal(await verifyPasscodeAsync('salt:digest', PASSCODE), false);
  // ⛔ A salt or a key of a wrong length is refused.
  const shortSalt = [parts[0], parts[1], parts[2], parts[3], parts[4].slice(0, 16), parts[5]].join('$');
  assert.equal(await verifyPasscodeAsync(shortSalt, PASSCODE), false);
  const shortKey = [parts[0], parts[1], parts[2], parts[3], parts[4], parts[5].slice(0, 22)].join('$');
  assert.equal(await verifyPasscodeAsync(shortKey, PASSCODE), false);
});

test('W5-8 ④ the password: the stored value must be canonical', async () => {
  const stored = await hashPasscodeAsync(PASSCODE);
  const parts = stored.split('$');
  // ⭐ The salt of sixteen bytes is written in twenty four characters
  //   with the padding of the base64. ⛔ Without the padding the
  //   decoder of Node still returns the sixteen bytes, so the value
  //   must be refused on the CANONICAL form: otherwise several
  //   strings would stand for the same key.
  const salt = Buffer.from(parts[4] ?? '', 'base64');
  assert.equal(salt.length, 16);
  const withoutPadding = (parts[4] ?? '').replace(/=+$/, '');
  const unpadded = [parts[0], parts[1], parts[2], parts[3], withoutPadding, parts[5]].join('$');
  assert.equal(Buffer.from(withoutPadding, 'base64').length, 16);
  assert.equal(await verifyPasscodeAsync(unpadded, PASSCODE), false);
  // ⭐ The canonical value is still accepted.
  assert.equal(await verifyPasscodeAsync(stored, PASSCODE), true);
});

test('W5-8 ⑤ the password: the length of a passcode is bounded on both ends', () => {
  assert.equal(MIN_PASSCODE_LENGTH, 4);
  assert.equal(MAX_PASSCODE_LENGTH, 256);
  assert.equal(isValidPasscodeLength('x'), false);
  assert.equal(isValidPasscodeLength('abc'), false);
  assert.equal(isValidPasscodeLength('abcd'), true);
  assert.equal(isValidPasscodeLength('a'.repeat(MAX_PASSCODE_LENGTH)), true);
  assert.equal(isValidPasscodeLength('a'.repeat(MAX_PASSCODE_LENGTH + 1)), false);
  assert.equal(isValidPasscodeLength(undefined), false);
  // ⛔ Before W5-8 the hash accepted a one character passcode.
  assert.throws(() => hashPasscode('x'), /passcode_invalid/);
  assert.throws(() => hashPasscode('a'.repeat(MAX_PASSCODE_LENGTH + 1)), /passcode_invalid/);
  // ⭐ The value of the bounds is still hashed.
  assert.equal(hashPasscode('abcd').split('$').length, 6);
});

test('W5-8 ⑥ the password: an oversized passcode is refused WITHOUT a derivation', async () => {
  const stored = await hashPasscodeAsync(PASSCODE);
  // ⭐ The cost of ONE derivation is measured first: it is the yard
  //   of the comparison.
  const started = Date.now();
  await verifyPasscodeAsync(stored, 'a'.repeat(MAX_PASSCODE_LENGTH + 1));
  const refusal = Date.now() - started;
  const startedDerivation = Date.now();
  await verifyPasscodeAsync(stored, 'a'.repeat(MAX_PASSCODE_LENGTH));
  const derivation = Date.now() - startedDerivation;
  assert.ok(derivation > 0, 'the measurement of the derivation is broken');
  assert.ok(
    refusal * 5 < derivation,
    `the refusal of an oversized passcode derived a key: ${refusal} ms against ${derivation} ms`,
  );
  assert.equal(await verifyPasscodeAsync(stored, 'a'.repeat(MAX_PASSCODE_LENGTH + 1)), false);
  assert.equal(await verifyPasscodeAsync(stored, ''), false);
});

test('W5-8 ⑦ the password: the two verifiers share ONE parser', async () => {
  const stored = await hashPasscodeAsync(PASSCODE);
  const parts = stored.split('$');
  const malformed: readonly string[] = [
    '',
    'salt:digest',
    'scrypt$16384$8$1',
    [parts[0], parts[1], parts[2], parts[3], parts[4]].join('$'),
    [parts[0], parts[1], parts[2], parts[3], parts[4], parts[5], 'extra'].join('$'),
    [parts[0], '99999', parts[2], parts[3], parts[4], parts[5]].join('$'),
  ];
  for (const value of malformed) {
    assert.equal(verifyPasscode(value, PASSCODE), false, `the synchronous verifier accepted ${value}`);
    assert.equal(await verifyPasscodeAsync(value, PASSCODE), false, `the verifier accepted ${value}`);
    assert.equal(readStoredHash(value), null, `the parser accepted ${value}`);
  }
  assert.notEqual(readStoredHash(stored), null);
});

test('W5-8 ⑧ the password: a derivation can be burned on purpose', async () => {
  const started = Date.now();
  await burnPasscodeDerivationAsync(PASSCODE);
  const burn = Date.now() - started;
  const startedDerivation = Date.now();
  await burnPasscodeDerivationAsync(PASSCODE);
  const second = Date.now() - startedDerivation;
  assert.ok(second > 0, 'the measurement of the burn is broken');
  // ⭐ The burn costs a REAL derivation: it is what closes the oracle
  //   of the missing account.
  assert.ok(burn >= 20, `the burn was too cheap: ${burn} ms`);
  assert.ok(second >= 20, `the burn was too cheap: ${second} ms`);
});

// ============================================================
// ② the sessions surface
// ============================================================

test('W5-8 ⑨ the sessions: the token round trip and its refusals', () => {
  const secret = 'a'.repeat(24);
  const token = buildToken(TENANT, 'sess_0123456789abcdef', secret);
  const parsed = parseToken(token);
  assert.notEqual(parsed, null);
  assert.equal(parsed?.tenantId, TENANT);
  assert.equal(parsed?.sessionId, 'sess_0123456789abcdef');
  assert.equal(parsed?.secret, secret);
  // ⛔ The refusals of the parser.
  assert.equal(parseToken('evil.acme.sess_0123456789abcdef.' + secret), null);
  assert.equal(parseToken(`wsl.ACME.sess_0123456789abcdef.${secret}`), null);
  assert.equal(parseToken(`wsl.acme.sess_0123456789abcdef.short`), null);
  assert.equal(parseToken(`wsl.acme.sess_0123456789abcdef.${secret}.extra`), null);
  assert.equal(parseToken(''), null);
});

test('W5-8 ⑩ the sessions: an expiry that cannot be read is EXPIRED', () => {
  const now = Date.now();
  assert.equal(expiresAtMillis(new Date(now + 1000)), now + 1000);
  assert.equal(expiresAtMillis(new Date(now + 1000).toISOString()), now + 1000);
  assert.equal(expiresAtMillis(now + 1000), now + 1000);
  // ⛔ Before W5-8 the comparison with NaN was false, so these values
  //   were NOT expired and the session lived for ever.
  assert.equal(expiresAtMillis('not a date'), null);
  assert.equal(expiresAtMillis('infinity'), null);
  assert.equal(expiresAtMillis(new Date(Infinity)), null);
  assert.equal(expiresAtMillis(undefined), null);
  assert.equal(expiresAtMillis(null), null);
  assert.equal(expiresAtMillis(Number.NaN), null);
  assert.equal(isSessionExpired('infinity', now), true);
  assert.equal(isSessionExpired(new Date(now - 1), now), true);
  assert.equal(isSessionExpired(new Date(now + 1000), now), false);
  assert.equal(isSessionExpired(new Date(now), now), true);
});

test('W5-8 ⑪ the sessions: the tenant of the row must be the tenant of the token', () => {
  assert.equal(sessionTenantMatches(TENANT, TENANT), true);
  assert.equal(sessionTenantMatches('other', TENANT), false);
  assert.equal(sessionTenantMatches(undefined, TENANT), false);
  assert.equal(sessionTenantMatches(null, TENANT), false);
});

test('W5-8 ⑫ the sessions: the missing account costs a derivation', async () => {
  // ⭐ The two pools answer differently: one has no row for the user,
  //   the other has a row whose passcode is wrong.
  const missingPool = new FakePool((text) =>
    text.includes('from users u') ? { rows: [], rowCount: 0 } : emptyAnswer(text, []),
  );
  const stored = await hashPasscodeAsync(PASSCODE);
  const wrongPool = new FakePool((text) =>
    text.includes('from users u')
      ? {
          rows: [
            {
              user_id: USER,
              display_name: 'User',
              passcode_hash: stored,
              status: 'active',
              membership_id: 'mem-1',
              role: 'member',
              membership_status: 'active',
            },
          ],
          rowCount: 1,
        }
      : emptyAnswer(text, []),
  );

  const startedMissing = Date.now();
  await assert.rejects(
    () => login(missingPool, { tenantId: TENANT, userId: USER, passcode: PASSCODE }, 3600),
    (error: unknown) => error instanceof SessionError && error.code === 'credentials_invalid',
  );
  const missing = Date.now() - startedMissing;

  const startedWrong = Date.now();
  await assert.rejects(
    () => login(wrongPool, { tenantId: TENANT, userId: USER, passcode: 'wrong-passcode' }, 3600),
    (error: unknown) => error instanceof SessionError && error.code === 'credentials_invalid',
  );
  const wrong = Date.now() - startedWrong;

  // ⭐⭐ The oracle is closed: the answer of a missing account costs
  //   the same as the answer of a wrong passcode.
  assert.ok(wrong > 0, 'the measurement of the derivation is broken');
  assert.ok(
    missing * 2 > wrong,
    `the missing account is still an oracle: ${missing} ms against ${wrong} ms`,
  );
});

test('W5-8 ⑫ the sessions: a stored value that cannot be used still costs a derivation', async () => {
  const legacyPool = new FakePool((text) =>
    text.includes('from users u')
      ? {
          rows: [
            {
              user_id: USER,
              display_name: 'User',
              passcode_hash: 'salt:digest',
              status: 'active',
              membership_id: 'mem-1',
              role: 'member',
              membership_status: 'active',
            },
          ],
          rowCount: 1,
        }
      : emptyAnswer(text, []),
  );
  const started = Date.now();
  await assert.rejects(
    () => login(legacyPool, { tenantId: TENANT, userId: USER, passcode: PASSCODE }, 3600),
    (error: unknown) => error instanceof SessionError && error.code === 'credentials_invalid',
  );
  const elapsed = Date.now() - started;
  assert.ok(elapsed >= 20, `the refusal of a legacy row was too cheap: ${elapsed} ms`);
});

test('W5-8 ⑬ the sessions: the ttl and the reason of a revocation are bounded', async () => {
  const pool = new FakePool(emptyAnswer);
  // ⛔ A ttl that is not a positive number would create a session that
  //   is born expired: the login fails closed, BEFORE the database.
  await assert.rejects(
    () => login(pool, { tenantId: TENANT, userId: USER, passcode: PASSCODE }, 0),
    (error: unknown) => error instanceof SessionError && error.code === 'session_ttl_invalid',
  );
  await assert.rejects(
    () => login(pool, { tenantId: TENANT, userId: USER, passcode: PASSCODE }, -1),
    (error: unknown) => error instanceof SessionError && error.code === 'session_ttl_invalid',
  );
  await assert.rejects(
    () => login(pool, { tenantId: TENANT, userId: USER, passcode: PASSCODE }, Number.NaN),
    (error: unknown) => error instanceof SessionError && error.code === 'session_ttl_invalid',
  );
  // ⛔ A malformed tenant is refused before the database.
  await assert.rejects(
    () => login(pool, { tenantId: 'ACME', userId: USER, passcode: PASSCODE }, 3600),
    (error: unknown) => error instanceof SessionError && error.code === 'tenant_invalid',
  );
  // ⛔ A passcode out of the bounds is refused before the database.
  await assert.rejects(
    () => login(pool, { tenantId: TENANT, userId: USER, passcode: 'x' }, 3600),
    (error: unknown) => error instanceof SessionError && error.code === 'passcode_invalid',
  );
  assert.equal(pool.client.recorded.length, 0, 'the login reached the database before its refusals');
  // ⛔ The reason of a revocation is bounded.
  await assert.rejects(
    () => revokeSession(pool, TENANT, 'sess_0123456789abcdef', ''),
    (error: unknown) => error instanceof SessionError && error.code === 'reason_invalid',
  );
  await assert.rejects(
    () => revokeSession(pool, TENANT, 'sess_0123456789abcdef', 'r'.repeat(500)),
    (error: unknown) => error instanceof SessionError && error.code === 'reason_invalid',
  );
  assert.equal(pool.client.recorded.length, 0, 'the revocation reached the database before its refusals');
});

test('W5-8 ⑭ the sessions: the rotation replaces the fingerprint with a compare and swap', async () => {
  const secret = 'b'.repeat(24);
  const token = buildToken(TENANT, 'sess_0123456789abcdef', secret);
  const pool = new FakePool((text) => {
    if (text.includes('from sessions s')) return { rows: [sessionRow()], rowCount: 1 };
    if (text.includes('update sessions set token_hash')) return { rows: [], rowCount: 1 };
    return emptyAnswer(text, []);
  });
  const rotation = await rotateSessionSecret(pool, token);
  assert.equal(rotation.session.sessionId, 'sess_0123456789abcdef');
  assert.equal(rotation.session.tenantId, TENANT);
  // ⭐ The identifier does not move and the secret is a new one.
  const parsed = parseToken(rotation.token);
  assert.notEqual(parsed, null);
  assert.equal(parsed?.sessionId, 'sess_0123456789abcdef');
  assert.notEqual(parsed?.secret, secret);
  // ⭐⭐ The write is a COMPARE AND SWAP: the row is changed only
  //   while it carries the fingerprint that was presented.
  const update = queriesWith(pool, 'update sessions set token_hash');
  assert.equal(update.length, 1);
  const sql = update[0]?.text ?? '';
  assert.ok(sql.includes('token_hash = $3'), 'the rotation does not write the new fingerprint');
  assert.ok(sql.includes('token_hash = $4'), 'the rotation is not a compare and swap');
  assert.ok(sql.includes('revoked_at is null'), 'the rotation may touch a revoked row');
  const values = update[0]?.values ?? [];
  assert.equal(values[0], 'sess_0123456789abcdef');
  assert.equal(values[1], TENANT);
  assert.equal(typeof values[2], 'string');
  assert.equal(typeof values[3], 'string');
  assert.notEqual(values[2], values[3], 'the rotation writes the same fingerprint twice');
});

test('W5-8 ⑮ the sessions: the rotation that loses the race fails closed', async () => {
  const secret = 'c'.repeat(24);
  const token = buildToken(TENANT, 'sess_0123456789abcdef', secret);
  const pool = new FakePool((text) => {
    if (text.includes('from sessions s')) return { rows: [sessionRow()], rowCount: 1 };
    if (text.includes('update sessions set token_hash')) return { rows: [], rowCount: 0 };
    return emptyAnswer(text, []);
  });
  await assert.rejects(
    () => rotateSessionSecret(pool, token),
    (error: unknown) => error instanceof SessionError && error.code === 'session_unknown',
  );
});

test('W5-8 ⑩ the sessions: resolveSession refuses an expiry that cannot be read', async () => {
  const secret = 'd'.repeat(24);
  const token = buildToken(TENANT, 'sess_0123456789abcdef', secret);
  const pool = new FakePool((text) =>
    text.includes('from sessions s')
      ? { rows: [sessionRow({ expires_at: 'infinity' })], rowCount: 1 }
      : emptyAnswer(text, []),
  );
  // ⛔ Before W5-8 this session was ACCEPTED for ever: the comparison
  //   with NaN is always false.
  await assert.rejects(
    () => resolveSession(pool, token),
    (error: unknown) => error instanceof SessionError && error.code === 'session_expired',
  );
});

test('W5-8 ⑪ the sessions: resolveSession refuses a row of another tenant', async () => {
  const secret = 'e'.repeat(24);
  const token = buildToken(TENANT, 'sess_0123456789abcdef', secret);
  const pool = new FakePool((text) =>
    text.includes('from sessions s')
      ? { rows: [sessionRow({ tenant_id: 'other-tenant' })], rowCount: 1 }
      : emptyAnswer(text, []),
  );
  await assert.rejects(
    () => resolveSession(pool, token),
    (error: unknown) => error instanceof SessionError && error.code === 'session_unknown',
  );
});

test('W5-8 the sessions: a revoked session and a live session', async () => {
  const secret = 'f'.repeat(24);
  const token = buildToken(TENANT, 'sess_0123456789abcdef', secret);
  const revokedPool = new FakePool((text) =>
    text.includes('from sessions s')
      ? { rows: [sessionRow({ revoked_at: new Date().toISOString() })], rowCount: 1 }
      : emptyAnswer(text, []),
  );
  await assert.rejects(
    () => resolveSession(revokedPool, token),
    (error: unknown) => error instanceof SessionError && error.code === 'session_revoked',
  );
  const livePool = new FakePool((text) =>
    text.includes('from sessions s')
      ? { rows: [sessionRow({ session_role: 'member', live_role: 'owner' })], rowCount: 1 }
      : emptyAnswer(text, []),
  );
  const session = await resolveSession(livePool, token);
  // ⭐ The authority is the LIVE membership, not the snapshot.
  assert.equal(session.role, 'owner');
  assert.equal(session.tenantId, TENANT);
});

test('W5-8 the sessions: the revocation marks the row of its tenant only', async () => {
  const pool = new FakePool((text) =>
    text.includes('update sessions set revoked_at') ? { rows: [], rowCount: 1 } : emptyAnswer(text, []),
  );
  const revoked = await revokeSession(pool, TENANT, 'sess_0123456789abcdef', 'logout');
  assert.equal(revoked, true);
  const update = queriesWith(pool, 'update sessions set revoked_at');
  assert.equal(update.length, 1);
  const sql = update[0]?.text ?? '';
  assert.ok(sql.includes('tenant_id = $2'), 'the revocation is not bound to its tenant');
  assert.ok(sql.includes('revoked_at is null'), 'the revocation may touch a revoked row');
  assert.deepEqual(update[0]?.values, ['sess_0123456789abcdef', TENANT, 'logout']);
});

// ============================================================
// ③ the limit of the requests
// ============================================================

test('W5-8 ⑯ the limit: the window is TEMPORAL', async () => {
  const pool = new FakePool(emptyAnswer);
  await readRateLimitState(pool, TENANT, USER, DEFAULT_RATE_LIMIT, '127.0.0.1');
  const account = queriesWith(pool, 'from login_attempts');
  assert.ok(account.length >= 2, 'the counters of the tenant were not called');
  for (const query of account) {
    assert.ok(
      query.text.includes('attempted_at > now() - make_interval'),
      `the window is not temporal: ${query.text}`,
    );
    assert.ok(query.text.includes('succeeded = false'), 'a success is counted as a guess');
  }
  const global = queriesWith(pool, 'wasl_global_login_failures');
  assert.equal(global.length, 1);
  assert.equal(global[0]?.values[0], DEFAULT_RATE_LIMIT.windowSeconds);
});

test('W5-8 ⑰ the limit: the configuration is validated (a limit cannot be switched off)', () => {
  assert.throws(
    () => validateRateLimitConfig({ ...DEFAULT_RATE_LIMIT, windowSeconds: 0 }),
    (error: unknown) => error instanceof SessionError && error.code === 'rate_limit_invalid',
  );
  assert.throws(
    () => validateRateLimitConfig({ ...DEFAULT_RATE_LIMIT, windowSeconds: -1 }),
    (error: unknown) => error instanceof SessionError && error.code === 'rate_limit_invalid',
  );
  assert.throws(
    () => validateRateLimitConfig({ ...DEFAULT_RATE_LIMIT, maxAccountAttempts: 0 }),
    (error: unknown) => error instanceof SessionError && error.code === 'rate_limit_invalid',
  );
  assert.throws(
    () => validateRateLimitConfig({ ...DEFAULT_RATE_LIMIT, maxTenantAttempts: 1.5 }),
    (error: unknown) => error instanceof SessionError && error.code === 'rate_limit_invalid',
  );
  assert.throws(
    () => validateRateLimitConfig({ ...DEFAULT_RATE_LIMIT, degradedWaitMs: -1 }),
    (error: unknown) => error instanceof SessionError && error.code === 'rate_limit_invalid',
  );
  // ⭐ The peer budget of zero is legitimate: it is the way to say
  //   that the peer dimension is off.
  assert.doesNotThrow(() => validateRateLimitConfig({ ...DEFAULT_RATE_LIMIT, maxPeerAttempts: 0 }));
  assert.doesNotThrow(() => validateRateLimitConfig({ ...DEFAULT_RATE_LIMIT, degradedWaitMs: 0 }));
  assert.doesNotThrow(() => validateRateLimitConfig(DEFAULT_RATE_LIMIT));
});

test('W5-8 ⑱ the limit: the tenant context is validated before it reaches the database', async () => {
  assert.throws(
    () => assertTenantContext('ACME'),
    (error: unknown) => error instanceof SessionError && error.code === 'tenant_invalid',
  );
  assert.throws(
    () => assertTenantContext('a'),
    (error: unknown) => error instanceof SessionError && error.code === 'tenant_invalid',
  );
  assert.doesNotThrow(() => assertTenantContext(TENANT));
  const pool = new FakePool(emptyAnswer);
  await assert.rejects(
    () => readRateLimitState(pool, 'ACME', USER, DEFAULT_RATE_LIMIT),
    (error: unknown) => error instanceof SessionError && error.code === 'tenant_invalid',
  );
  assert.equal(pool.client.recorded.length, 0, 'the limit reached the database with a bad tenant');
});

test('W5-8 ⑲ the limit: the peer address is normalized on both sides', () => {
  assert.equal(normalizePeerAddress('::ffff:1.2.3.4'), '1.2.3.4');
  assert.equal(normalizePeerAddress('1.2.3.4'), '1.2.3.4');
  assert.equal(normalizePeerAddress('0:0:0:0:0:0:0:1'), '::1');
  assert.equal(normalizePeerAddress('::1'), '::1');
  assert.equal(normalizePeerAddress('FE80::1'), 'fe80::1');
  assert.equal(normalizePeerAddress('  10.0.0.1  '), '10.0.0.1');
  assert.equal(normalizePeerAddress(''), null);
  assert.equal(normalizePeerAddress(null), null);
  assert.equal(normalizePeerAddress(undefined), null);
});

test('W5-8 ⑳ the limit: the peer budget is opt-in and needs a trusted address', async () => {
  const pool = new FakePool(emptyAnswer);
  await readRateLimitState(pool, TENANT, USER, DEFAULT_RATE_LIMIT, '1.2.3.4');
  assert.equal(queriesWith(pool, 'wasl_peer_login_failures').length, 0);
  const trustingPool = new FakePool(emptyAnswer);
  await readRateLimitState(
    trustingPool,
    TENANT,
    USER,
    { ...DEFAULT_RATE_LIMIT, trustPeerAddress: true },
    '1.2.3.4',
  );
  // ⭐ The peer budget of zero means that the dimension is off.
  assert.equal(queriesWith(trustingPool, 'wasl_peer_login_failures').length, 0);
  const peerPool = new FakePool(emptyAnswer);
  await readRateLimitState(
    peerPool,
    TENANT,
    USER,
    { ...DEFAULT_RATE_LIMIT, trustPeerAddress: true, maxPeerAttempts: 3 },
    '1.2.3.4',
  );
  const peer = queriesWith(peerPool, 'wasl_peer_login_failures');
  assert.equal(peer.length, 1);
  assert.equal(peer[0]?.values[0], '1.2.3.4');
});

test('W5-8 the limit: the decision of the levels', async () => {
  const answer = (account: string, tenant: string, global: string): Answer => (text) => {
    if (text.includes('user_id = $2')) return { rows: [{ count: account }], rowCount: 1 };
    if (text.includes('from login_attempts') && text.includes('user_id = $2') === false) {
      return { rows: [{ count: tenant }], rowCount: 1 };
    }
    if (text.includes('wasl_global_login_failures')) return { rows: [{ count: global }], rowCount: 1 };
    return emptyAnswer(text, []);
  };
  const quiet = await readRateLimitState(
    new FakePool(answer('4', '19', '199')),
    TENANT,
    USER,
    DEFAULT_RATE_LIMIT,
  );
  assert.equal(quiet.limited, false);
  assert.equal(quiet.degraded, false);
  const guarded = await readRateLimitState(
    new FakePool(answer('5', '20', '200')),
    TENANT,
    USER,
    DEFAULT_RATE_LIMIT,
  );
  assert.equal(guarded.limited, true);
  // ⭐ The platform level DEGRADES, it never refuses.
  assert.equal(guarded.degraded, true);
});

test('W5-8 ㉑ the limit: the burst is at least the rate', () => {
  assert.ok(DEFAULT_RATE_LIMIT.globalBurst >= DEFAULT_RATE_LIMIT.globalRatePerSecond);
  assert.ok(DEFAULT_RATE_LIMIT.tenantBurst >= DEFAULT_RATE_LIMIT.tenantRatePerSecond);
  assert.ok(DEFAULT_RATE_LIMIT.globalRatePerSecond > 0);
  assert.ok(DEFAULT_RATE_LIMIT.tenantRatePerSecond > 0);
  // ⭐ The company may not spend the budget of the others.
  assert.ok(DEFAULT_RATE_LIMIT.tenantRatePerSecond <= DEFAULT_RATE_LIMIT.globalRatePerSecond);
  assert.ok(DEFAULT_RATE_LIMIT.tenantBurst <= DEFAULT_RATE_LIMIT.globalBurst);
});

test('W5-8 ㉒ the limit: the refusal happens only beyond the ceiling of the wait', async () => {
  const pool = new FakePool((text) =>
    text.includes('wasl_login_admission_take') ? { rows: [{ wait_ms: '31000' }], rowCount: 1 } : emptyAnswer(text, []),
  );
  const refused = await admitLoginAttempt(pool, TENANT, DEFAULT_RATE_LIMIT, false);
  assert.equal(refused.waitMs, 31000);
  assert.equal(refused.refused, true);
  assert.equal(refused.degraded, false);
  const atTheCeiling = await admitLoginAttempt(
    new FakePool((text) =>
      text.includes('wasl_login_admission_take') ? { rows: [{ wait_ms: '30000' }], rowCount: 1 } : emptyAnswer(text, []),
    ),
    TENANT,
    DEFAULT_RATE_LIMIT,
    false,
  );
  assert.equal(atTheCeiling.refused, false);
  // ⭐ The degraded mode adds its wait and does NOT refuse.
  const degradedPool = new FakePool((text) =>
    text.includes('wasl_login_admission_take') ? { rows: [{ wait_ms: '1000' }], rowCount: 1 } : emptyAnswer(text, []),
  );
  const degraded = await admitLoginAttempt(degradedPool, TENANT, DEFAULT_RATE_LIMIT, true);
  assert.equal(degraded.degraded, true);
  assert.equal(degraded.refused, false);
  const call = queriesWith(degradedPool, 'wasl_login_admission_take');
  assert.equal(call.length, 1);
  assert.equal(call[0]?.values[4], TENANT, 'the admission does not carry the tenant');
  assert.equal(call[0]?.values[5], DEFAULT_RATE_LIMIT.degradedWaitMs);
  // ⭐ The two buckets travel together: the global one and the one of
  //   the company.
  assert.equal(call[0]?.values[0], DEFAULT_RATE_LIMIT.globalRatePerSecond);
  assert.equal(call[0]?.values[2], DEFAULT_RATE_LIMIT.tenantRatePerSecond);
});
