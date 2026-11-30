// ============================================================
// WASL AI — FOUNDATION BUILD 01 / WAVE 13 (R2-09)
// the expiry of a membership is read from the database
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES (seven cases, one line each)
//   ① ⭐⭐⭐ an EXPIRED member is NOT registered in the mirror ⇒
//      its path is refused (403) and the code is measured.
//   ② ⭐⭐⭐ a member that has NOT expired works as usual (200).
//   ③ ⭐⭐⭐ a member WITHOUT an expiry works as usual (200).
//   ④ ⭐⭐⭐ an expired OWNER leaves the company without a mirror ⇒
//      403 with the code `membership_owner_missing`.
//   ⑤ ⭐⭐⭐ an expiry that CANNOT be read is treated as expired
//      (the safe close) ⇒ the membership does not stay alive.
//   ⑥ ⭐⭐⭐ the schema: `memberships.expires_at` is a
//      `timestamp with time zone` and the migration 009 is recorded.
//   ⑦ ⭐⭐⭐ the isolation: an expired member of ANOTHER company does
//      not touch the company of the request.
// ⭐⭐⭐ THE NEGATIVE DIRECTION
//   The file loads on the OLD code of `server/auth/registry.ts` (the
//   one before the fix).
//   The cases ①, ④, ⑤ and ⑦ FAIL there.
//   The cases ②, ③ and ⑥ pass on both.
//   So the file proves the fix and it also PROVES THE TRAP.
// ⛔ The local synthetic database only.
// ⛔ `node:test` + `node:assert/strict` (no vitest, no jest).
// ============================================================

import assert from 'node:assert/strict';
import test from 'node:test';

import { buildMirror } from '../../server/auth/registry.ts';
import { UnitOfWork } from '../../server/db/unit-of-work.ts';
import {
  createSyntheticCompany,
  loginAs,
  resetCompany,
  startHarness,
  type Harness,
} from './harness.ts';

// ⭐⭐ D-072 / M-82: the companies of THIS file (the namespace).
//   No other file can touch their rows.
//   The result of the file never depends on the order of the files.
const NS = 'w13e';

const PASSCODE = process.env['WASL_TEST_PASSCODE'] ?? 'wasl-local-test';

// ⭐⭐ The six companies of the file.
//   Every case owns its rows.
//   The mirror of one case never answers the request of another.
const T_EXPIRED = 'w13e_tnt_expired';
const T_LIVE = 'w13e_tnt_live';
const T_NO_EXPIRY = 'w13e_tnt_no_expiry';
const T_OWNER = 'w13e_tnt_owner';
const T_ISOLATED = 'w13e_tnt_isolated';
const T_OTHER = 'w13e_tnt_other';

const ALL_TENANTS = [T_EXPIRED, T_LIVE, T_NO_EXPIRY, T_OWNER, T_ISOLATED, T_OTHER] as const;

// ⭐⭐ A date in the past (the membership is finished) and a date in
//   the future (the membership is alive).
//   Both are written as parameters, never as a piece of SQL.
const PAST = '2020-01-01T00:00:00.000Z';
const FUTURE = '2099-01-01T00:00:00.000Z';

/** ⭐ A row of the `memberships` table, as the server reads it. */
interface MembershipRowView {
  readonly membership_id: string;
  readonly user_id: string;
  readonly role: string;
  readonly status: string;
  readonly expires_at: string | null;
}

/** ⭐ The rows of one company, read exactly as `server/api/server.ts` reads them. */
async function membershipRowsOf(harness: Harness, tenantId: string): Promise<MembershipRowView[]> {
  return UnitOfWork.run(harness.ownerPool, tenantId, async (uow) => {
    const result = await uow.query<MembershipRowView>(
      `select id as membership_id, user_id, role, status,
              to_jsonb(memberships)->>'expires_at' as expires_at
         from memberships where tenant_id = $1 order by id asc limit 200`,
      [tenantId],
    );
    return result.rows;
  });
}

/** ⭐ Set (or clear) the expiry of one membership. */
async function setExpiry(
  harness: Harness,
  tenantId: string,
  userId: string,
  value: string | null,
): Promise<void> {
  await UnitOfWork.run(harness.ownerPool, tenantId, async (uow) => {
    await uow.query(
      `update memberships set expires_at = $3::timestamptz
        where tenant_id = $1 and user_id = $2`,
      [tenantId, userId, value],
    );
  });
}

/** ⭐ The code of the refusal, read from the body of the answer. */
function codeOf(body: Record<string, unknown>): string | null {
  const error = body['error'];
  if (typeof error !== 'object' || error === null) return null;
  const code = (error as { readonly code?: unknown }).code;
  return typeof code === 'string' ? code : null;
}

/** ⭐ The mirror of one company, built from the rows of the database. */
function mirrorOf(tenantId: string, rows: readonly MembershipRowView[]) {
  return buildMirror(
    tenantId,
    rows.map((row) => ({
      membership_id: row.membership_id,
      user_id: row.user_id,
      role: row.role as 'owner',
      status: row.status,
      expires_at: row.expires_at,
    })),
  );
}

test('FOUNDATION 26) the expiry of a membership is read from the database (W13 · R2-09)', async (t) => {
  const harness = await startHarness({ namespace: NS });
  t.after(async () => {
    for (const tenant of ALL_TENANTS) await resetCompany(harness.ownerPool, tenant);
    await harness.stop();
  });

  for (const tenant of ALL_TENANTS) await resetCompany(harness.ownerPool, tenant);

  // ------------------------------------------------------------
  // ⑥ the schema
  // ------------------------------------------------------------
  await t.test('⭐ ⑥ the column `memberships.expires_at` exists and the migration 009 is recorded', async () => {
    const column = await UnitOfWork.run(harness.ownerPool, T_EXPIRED, async (uow) => {
      const result = await uow.query<{ readonly data_type: string }>(
        `select data_type from information_schema.columns
          where table_name = 'memberships' and column_name = 'expires_at'`,
      );
      return result.rows;
    });
    assert.equal(column.length, 1, 'the column `memberships.expires_at` is not there');
    assert.equal(column[0]!.data_type, 'timestamp with time zone');

    const migration = await UnitOfWork.run(harness.ownerPool, T_EXPIRED, async (uow) => {
      const result = await uow.query<{ readonly version: string }>(
        `select version from wasl_schema_migrations where version = '009_membership_expiry'`,
      );
      return result.rows;
    });
    assert.equal(migration.length, 1, 'the migration 009 is not recorded');
    assert.equal(migration[0]!.version, '009_membership_expiry');
  });

  // ------------------------------------------------------------
  // ① the expired member
  // ------------------------------------------------------------
  await t.test('⭐ ① an expired member is NOT registered in the mirror and its path is refused (403)', async () => {
    await createSyntheticCompany(harness.ownerPool, T_EXPIRED, PASSCODE, [
      { id: 'usr_w13e_exp_owner', role: 'owner' },
      { id: 'usr_w13e_exp_agent', role: 'agent' },
    ]);
    await setExpiry(harness, T_EXPIRED, 'usr_w13e_exp_agent', PAST);

    const rows = await membershipRowsOf(harness, T_EXPIRED);
    const expiredRow = rows.find((row) => row.user_id === 'usr_w13e_exp_agent');
    assert.ok(expiredRow, 'the membership of the agent is not in the database');
    // ⭐⭐ The INSTANT is compared, not the text.
    //   The database renders the timestamp of its own time zone.
    //   The value that matters is the moment.
    assert.equal(
      Date.parse(expiredRow.expires_at ?? ''),
      Date.parse(PAST),
      'the expiry was not written in the database',
    );

    // ⭐⭐⭐ THE MIRROR: the expired row is not registered at all.
    const mirror = mirrorOf(T_EXPIRED, rows);
    assert.ok(mirror, 'the mirror of the company is null');
    assert.equal(
      mirror.registry.find(expiredRow.membership_id),
      undefined,
      'the expired member is still registered in the mirror',
    );
    assert.ok(
      mirror.registry.find('mem_usr_w13e_exp_owner') !== undefined,
      'the owner of the company is missing from the mirror',
    );
    const expiredRows = (mirror as { readonly expiredRows?: number }).expiredRows;
    assert.equal(expiredRows, 1, 'the mirror did not count the expired row');
    // ⭐⭐⭐ THE SIGNATURE CARRIES THE EXPIRY.
    //   The mirror is built again when the expiry changes.
    //   Otherwise the mirror of the server would keep the member that
    //   just finished.
    assert.ok(
      mirror.signature.includes('2020-01-01T00:00:00.000Z'),
      `the expiry is not part of the signature of the mirror: ${mirror.signature}`,
    );

    // ⭐⭐⭐ THE PATH: the request of the expired member is refused.
    const token = await loginAs(harness.client, T_EXPIRED, 'usr_w13e_exp_agent', PASSCODE);
    const refused = await harness.client.request({ path: '/api/conversations', token });
    assert.equal(refused.status, 403, `the expired member was not refused: ${refused.status}`);
    assert.equal(codeOf(refused.body), 'identity_unknown');

    // ⭐ The refusal is about the MEMBER ⇒ the owner of the same
    //   company still works.
    const ownerToken = await loginAs(harness.client, T_EXPIRED, 'usr_w13e_exp_owner', PASSCODE);
    const ownerAnswer = await harness.client.request({ path: '/api/conversations', token: ownerToken });
    assert.equal(ownerAnswer.status, 200, 'the expiry of one member stopped the whole company');
  });

  // ------------------------------------------------------------
  // ② the member that has not expired
  // ------------------------------------------------------------
  await t.test('⭐ ② a member that has NOT expired works as usual (200)', async () => {
    await createSyntheticCompany(harness.ownerPool, T_LIVE, PASSCODE, [
      { id: 'usr_w13e_live_owner', role: 'owner' },
      { id: 'usr_w13e_live_agent', role: 'agent' },
    ]);
    await setExpiry(harness, T_LIVE, 'usr_w13e_live_agent', FUTURE);

    const rows = await membershipRowsOf(harness, T_LIVE);
    const liveRow = rows.find((row) => row.user_id === 'usr_w13e_live_agent');
    assert.ok(liveRow, 'the membership of the agent is not in the database');

    const mirror = mirrorOf(T_LIVE, rows);
    assert.ok(mirror, 'the mirror of the company is null');
    assert.ok(
      mirror.registry.find(liveRow.membership_id) !== undefined,
      'the member that has not expired is missing from the mirror',
    );

    const token = await loginAs(harness.client, T_LIVE, 'usr_w13e_live_agent', PASSCODE);
    const answer = await harness.client.request({ path: '/api/conversations', token });
    assert.equal(answer.status, 200, `the member that has not expired was refused: ${answer.status}`);
  });

  // ------------------------------------------------------------
  // ③ the member without an expiry
  // ------------------------------------------------------------
  await t.test('⭐ ③ a member WITHOUT an expiry works as usual (200)', async () => {
    await createSyntheticCompany(harness.ownerPool, T_NO_EXPIRY, PASSCODE, [
      { id: 'usr_w13e_noexp_owner', role: 'owner' },
      { id: 'usr_w13e_noexp_agent', role: 'agent' },
    ]);
    await setExpiry(harness, T_NO_EXPIRY, 'usr_w13e_noexp_agent', null);

    const rows = await membershipRowsOf(harness, T_NO_EXPIRY);
    const row = rows.find((entry) => entry.user_id === 'usr_w13e_noexp_agent');
    assert.ok(row, 'the membership of the agent is not in the database');
    assert.equal(row.expires_at, null, 'the expiry of the member is not null');

    const mirror = mirrorOf(T_NO_EXPIRY, rows);
    assert.ok(mirror, 'the mirror of the company is null');
    assert.ok(
      mirror.registry.find(row.membership_id) !== undefined,
      'the member without an expiry is missing from the mirror',
    );

    const token = await loginAs(harness.client, T_NO_EXPIRY, 'usr_w13e_noexp_agent', PASSCODE);
    const answer = await harness.client.request({ path: '/api/conversations', token });
    assert.equal(answer.status, 200, `the member without an expiry was refused: ${answer.status}`);
  });

  // ------------------------------------------------------------
  // ④ the expired owner
  // ------------------------------------------------------------
  await t.test('⭐ ④ an expired OWNER leaves the company without a mirror (403 · membership_owner_missing)', async () => {
    await createSyntheticCompany(harness.ownerPool, T_OWNER, PASSCODE, [
      { id: 'usr_w13e_owner_owner', role: 'owner' },
      { id: 'usr_w13e_owner_agent', role: 'agent' },
    ]);
    await setExpiry(harness, T_OWNER, 'usr_w13e_owner_owner', PAST);

    const rows = await membershipRowsOf(harness, T_OWNER);
    const mirror = mirrorOf(T_OWNER, rows);
    assert.equal(mirror, null, 'the mirror of a company without a live owner is not null');

    const token = await loginAs(harness.client, T_OWNER, 'usr_w13e_owner_owner', PASSCODE);
    const refused = await harness.client.request({ path: '/api/conversations', token });
    assert.equal(refused.status, 403, `the expired owner was not refused: ${refused.status}`);
    assert.equal(codeOf(refused.body), 'membership_owner_missing');
  });

  // ------------------------------------------------------------
  // ⑤ the expiry that cannot be read
  // ------------------------------------------------------------
  await t.test('⭐ ⑤ an expiry that CANNOT be read is treated as expired (the safe close)', async () => {
    // ⭐⭐ The rule of the module, read from the module itself.
    const registryModule = (await import('../../server/auth/registry.ts')) as {
      readonly isMembershipExpired?: (row: { readonly expires_at?: string | null }, now: number) => boolean;
    };
    assert.equal(
      typeof registryModule.isMembershipExpired,
      'function',
      'the registry has no `isMembershipExpired`',
    );
    assert.equal(
      registryModule.isMembershipExpired!({ expires_at: 'not-a-date' }, Date.now()),
      true,
      'an expiry that cannot be read is not treated as expired',
    );
    assert.equal(
      registryModule.isMembershipExpired!({ expires_at: null }, Date.now()),
      false,
      'a membership without an expiry is treated as expired',
    );

    // ⭐⭐ The mirror of a row whose expiry cannot be read.
    const rows = [
      {
        membership_id: 'mem_w13e_garbage_owner',
        user_id: 'usr_w13e_garbage_owner',
        role: 'owner',
        status: 'active',
        expires_at: null,
      },
      {
        membership_id: 'mem_w13e_garbage_agent',
        user_id: 'usr_w13e_garbage_agent',
        role: 'agent',
        status: 'active',
        expires_at: 'not-a-date',
      },
    ];
    const mirror = mirrorOf('w13e_tnt_garbage', rows);
    assert.ok(mirror, 'the mirror of the company is null');
    assert.equal(
      mirror.registry.find('mem_w13e_garbage_agent'),
      undefined,
      'the member with an unreadable expiry is still registered in the mirror',
    );
  });

  // ------------------------------------------------------------
  // ⑦ the isolation
  // ------------------------------------------------------------
  await t.test('⭐ ⑦ an expired member of ANOTHER company does not touch this one', async () => {
    await createSyntheticCompany(harness.ownerPool, T_ISOLATED, PASSCODE, [
      { id: 'usr_w13e_iso_owner', role: 'owner' },
      { id: 'usr_w13e_iso_agent', role: 'agent' },
    ]);
    await createSyntheticCompany(harness.ownerPool, T_OTHER, PASSCODE, [
      { id: 'usr_w13e_other_owner', role: 'owner' },
      { id: 'usr_w13e_other_agent', role: 'agent' },
    ]);
    // ⭐⭐ EVERY member of the other company is finished.
    //   The company of the request must not notice it.
    await setExpiry(harness, T_OTHER, 'usr_w13e_other_owner', PAST);
    await setExpiry(harness, T_OTHER, 'usr_w13e_other_agent', PAST);

    const token = await loginAs(harness.client, T_ISOLATED, 'usr_w13e_iso_agent', PASSCODE);
    const answer = await harness.client.request({ path: '/api/conversations', token });
    assert.equal(answer.status, 200, `the expiry of another company stopped this one: ${answer.status}`);

    const otherToken = await loginAs(harness.client, T_OTHER, 'usr_w13e_other_owner', PASSCODE);
    const otherAnswer = await harness.client.request({ path: '/api/conversations', token: otherToken });
    assert.equal(otherAnswer.status, 403, `the expired owner of the other company was not refused: ${otherAnswer.status}`);
    assert.equal(codeOf(otherAnswer.body), 'membership_owner_missing');
  });
});
