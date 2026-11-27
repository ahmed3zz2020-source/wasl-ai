// ============================================================
// WASL AI — WAVE 6 (w6-7) — the executor of the retention
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES (five drills)
//   ① ⭐⭐⭐ WITHOUT approved windows the executor REFUSES and it
//      removes NOTHING (the counts before and after are equal);
//   ② ⭐⭐⭐ WITH approved windows the plan lists the late rows and
//      the application removes them (inside ONE unit of work);
//   ③ ⭐⭐⭐ A FAILURE during the application removes NOTHING (the
//      atomicity of the unit of work);
//   ④ ⭐⭐⭐ THE APPROVED FILE WITHOUT A SIGNATURE is refused;
//   ⑤ ⭐⭐⭐ THE COMMAND refuses the same cases and the plan is its
//      default mode (it prints and it removes nothing).
// ⛔ The file needs a database ⇒ ⛔ its author did NOT run it ⇒ the
//   supervisor runs it with the whole suite (the rule of the wave).
// ⭐ The companies of this file carry the namespace `w6ret` ⇒ they
//   belong to nobody else (the rule of M-82) ⇒ the result of this file
//   never depends on the order of the files.
// ⛔ No approved policy: the windows of the drills are synthetic
//   configuration values that the file signs for itself ⇒ the map of
//   the product stays EMPTY.
// ⭐ The command of the drill ⑤ is the real one: the file is spawned
//   as a process ⇒ nothing is mocked.
// ============================================================

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { UnitOfWork } from '../../server/db/unit-of-work.ts';
import type { PgClient, PgPool, QueryResultLike } from '../../server/db/pool.ts';
import {
  executeRetentionExpiry,
  planRetentionExpiry,
  readApprovedWindows,
  runRetention,
  windowsDigest,
  NO_APPROVED_WINDOWS,
  RETENTION_WINDOWS_SCHEMA,
} from '../../server/policy/retention.ts';
import { ROOT, loginAs, resetSyntheticData, startHarness } from './harness.ts';

// ⭐⭐ D-072 / M-82: the companies of THIS file (the namespace) ⇐
//   ⭐⭐ no other file can touch their rows ⇐ ⭐⭐ the result of the
//   ⭐⭐ file never depends on the order of the files.
const NS = 'w6ret';

const PASSCODE = process.env['WASL_TEST_PASSCODE'] ?? 'wasl-local-test';

const ALPHA = `${NS}_tnt_alpha`;
const BETA = `${NS}_tnt_beta`;
const GAMMA = `${NS}_tnt_gamma`;

/** ⭐⭐ The owner of a company of the namespace. */
const ownerOf = (tenant: string): string => `${NS}_usr_${tenant.replace(`${NS}_tnt_`, '')}_owner`;

/** ⭐⭐ The customer of a company of the namespace (the seed keeps the ids). */
const customerOf = (tenant: string): string => `${NS}_cus_${tenant.replace(`${NS}_tnt_`, '')}_1`;

type Harness = Awaited<ReturnType<typeof startHarness>>;

/** ⭐⭐ One count inside the context of a tenant (the row level security scopes it). */
async function countOf(
  harness: Harness,
  tenantId: string,
  sql: string,
  values: readonly unknown[] = [],
): Promise<number> {
  return UnitOfWork.run(harness.ownerPool, tenantId, async (uow) => {
    const result = await uow.query<{ count: string }>(sql, values);
    return Number(result.rows[0]?.count ?? '0');
  });
}

/**
 * ⭐⭐⭐ THE FILE OF THE WINDOWS THAT THE DRILL SIGNS FOR ITSELF.
 * ⭐⭐⭐ The signature is the digest of the content ⇒ ⇒ ⇒ and the
 * ⭐⭐⭐ windows are SYNTHETIC configuration values of the drill (they
 * ⭐⭐⭐ are not a decision of the owner).
 */
function signedWindows(
  windows: readonly { readonly table: string; readonly days: number }[],
  options: { readonly signedBy?: string; readonly signedAt?: string } = {},
): Record<string, unknown> {
  const base = {
    schema: RETENTION_WINDOWS_SCHEMA,
    signed_by: options.signedBy ?? 'drill_owner',
    signed_at: options.signedAt ?? '2026-11-27T00:00:00.000Z',
    windows,
  };
  return {
    ...base,
    signature: windowsDigest({
      schema: base.schema,
      signedBy: base.signed_by,
      signedAt: base.signed_at,
      windows,
    }),
  };
}

/**
 * ⭐⭐⭐ A POOL THAT FAILS ON ONE STATEMENT.
 * ⭐⭐⭐ WHY: the atomicity of the unit of work is a property of the
 *   ⭐⭐⭐ product ⇒ ⇒ ⇒ and the only honest proof of it is a failure
 *   ⭐⭐⭐ in the MIDDLE of the removal ⇒ ⇒ ⇒ the first table is
 *   ⭐⭐⭐ already removed when the second one fails ⇒ ⇒ ⇒ and the
 *   ⭐⭐⭐ rollback must bring it back.
 */
function failingPool(inner: PgPool, shouldFail: (text: string) => boolean): PgPool {
  const query = async <Row = Record<string, unknown>>(
    text: string,
    values?: readonly unknown[],
  ): Promise<QueryResultLike<Row>> => inner.query<Row>(text, values);
  const connect = async (): Promise<PgClient> => {
    const innerClient = await inner.connect();
    return {
      query: async <Row = Record<string, unknown>>(
        text: string,
        values?: readonly unknown[],
      ): Promise<QueryResultLike<Row>> => {
        if (shouldFail(text)) {
          throw new Error('the synthetic failure of the drill');
        }
        return innerClient.query<Row>(text, values);
      },
      release: (destroy?: boolean): void => {
        innerClient.release(destroy);
      },
    };
  };
  return {
    query,
    connect,
    end: () => inner.end(),
    on: (event, listener) => inner.on(event, listener),
  };
}

/** ⭐⭐⭐ AGE THE ROWS OF A COMPANY (the drill needs rows that expired). */
async function ageRows(
  harness: Harness,
  tenantId: string,
  messages: boolean,
  conversations: boolean,
): Promise<void> {
  await UnitOfWork.run(harness.ownerPool, tenantId, async (uow) => {
    if (messages) {
      await uow.query(
        `update messages set stored_at = now() - interval '400 days' where tenant_id = $1`,
        [tenantId],
      );
    }
    if (conversations) {
      await uow.query(
        `update conversations set updated_at = now() - interval '400 days' where tenant_id = $1`,
        [tenantId],
      );
    }
  });
}

test('WAVE 6 (w6-7) the executor of the retention', async (t) => {
  const harness = await startHarness({ namespace: NS });
  t.after(async () => {
    await harness.stop();
  });
  await resetSyntheticData(harness.ownerPool, PASSCODE, ['tnt_alpha', 'tnt_beta', 'tnt_gamma'], NS);

  await t.test('⭐⭐⭐ ① without approved windows the executor refuses', async () => {
    const before = await countOf(harness, ALPHA, `select count(*)::text as count from messages`);
    const beforeAudits = await countOf(
      harness,
      ALPHA,
      `select count(*)::text as count from audit_events`,
    );

    // ⭐⭐⭐ THE DEFAULT OF THE PRODUCT: the map is EMPTY ⇒ ⇒ ⇒ every
    //   ⭐⭐⭐ call of the executor refuses and the reason says it.
    await assert.rejects(
      () =>
        UnitOfWork.run(harness.ownerPool, ALPHA, async (uow) =>
          executeRetentionExpiry(uow, ALPHA, NO_APPROVED_WINDOWS),
        ),
      (error: { code?: string }) => error.code === 'retention_windows_empty',
    );

    // ⭐⭐⭐ THE PLAN IS THE DEFAULT MODE: it reads and it never writes.
    const plan = await UnitOfWork.run(harness.ownerPool, ALPHA, async (uow) =>
      runRetention(uow, ALPHA, NO_APPROVED_WINDOWS),
    );
    assert.equal(plan.approved, false);
    assert.equal(plan.totalRows, 0);
    assert.equal(plan.rows.length, 0);

    const after = await countOf(harness, ALPHA, `select count(*)::text as count from messages`);
    const afterAudits = await countOf(
      harness,
      ALPHA,
      `select count(*)::text as count from audit_events`,
    );
    assert.equal(after, before, 'the refusal removed a row');
    assert.equal(afterAudits, beforeAudits, 'the refusal wrote an audit event');
  });

  await t.test('⭐⭐⭐ ② with approved windows the plan lists and the apply removes', async () => {
    await ageRows(harness, BETA, true, true);
    const before = await countOf(harness, BETA, `select count(*)::text as count from messages`);
    assert.ok(before > 0, 'the fixture carries no message to age');

    const approved = readApprovedWindows(
      signedWindows([
        { table: 'messages', days: 30 },
        { table: 'conversations', days: 30 },
      ]),
    );
    assert.equal(approved.approved, true, `the map of the drill was refused: ${approved.reason}`);

    // ⭐⭐⭐ THE PLAN: it names the table, the id, the end of the
    //   ⭐⭐⭐ window and the size ⇒ ⇒ ⇒ and it removes nothing.
    const planned = await UnitOfWork.run(harness.ownerPool, BETA, async (uow) =>
      planRetentionExpiry(uow, BETA, approved),
    );
    assert.equal(planned.approved, true);
    assert.ok(planned.totalRows > 0, 'the plan lists no row');
    assert.equal(planned.counts['messages'], before, 'the plan does not count the messages');
    for (const row of planned.rows) {
      assert.ok(row.id.length > 0, 'a row of the plan carries no id');
      assert.ok(row.expiresAt.length > 0, 'a row of the plan carries no end of the window');
      assert.ok(row.sizeBytes > 0, 'a row of the plan carries no size');
      assert.ok(row.ageDays > 30, 'a row of the plan is not older than its window');
    }
    const stillThere = await countOf(
      harness,
      BETA,
      `select count(*)::text as count from messages`,
    );
    assert.equal(stillThere, before, 'the plan removed a row');

    // ⭐⭐⭐ THE APPLICATION: one unit of work ⇒ ⇒ ⇒ the removal of the
    //   ⭐⭐⭐ two tables happens inside ONE transaction.
    const outcome = await UnitOfWork.run(harness.ownerPool, BETA, async (uow) =>
      executeRetentionExpiry(uow, BETA, approved),
    );
    assert.equal(outcome.removed['messages'], before, 'the removal did not take the messages');
    assert.ok((outcome.removed['conversations'] ?? 0) > 0, 'no conversation was removed');
    assert.equal(outcome.totalRows, planned.totalRows, 'the removal did not match the plan');

    const after = await countOf(harness, BETA, `select count(*)::text as count from messages`);
    assert.equal(after, 0, 'the expired messages are still there');
    const conversations = await countOf(
      harness,
      BETA,
      `select count(*)::text as count from conversations`,
    );
    assert.equal(conversations, 0, 'the expired conversation is still there');

    // ⭐⭐⭐ THE TRAIL: the removal writes ONE audit event that carries
    //   ⭐⭐⭐ the signature of the owner.
    const audits = await UnitOfWork.run(harness.ownerPool, BETA, async (uow) => {
      const counted = await uow.query<{ count: string }>(
        `select count(*)::text as count
           from audit_events
          where operation = 'privacy.retention.execute'`,
      );
      const latest = await uow.query<{ detail: Record<string, unknown> | null }>(
        `select detail
           from audit_events
          where operation = 'privacy.retention.execute'
          order by id desc
          limit 1`,
      );
      return {
        count: Number(counted.rows[0]?.count ?? '0'),
        detail: latest.rows[0]?.detail ?? null,
      };
    });
    assert.equal(audits.count, 1, 'the removal wrote a number of audit events that is not one');
    assert.ok(audits.detail, 'the removal wrote no audit event');
    assert.equal(audits.detail['signature'], approved.signature);
    assert.equal(audits.detail['signed_by'], approved.signedBy);
  });

  await t.test('⭐⭐⭐ ③ a failure during the apply removes nothing', async () => {
    const owner = await loginAs(harness.client, GAMMA, ownerOf(GAMMA), PASSCODE);
    const created = await harness.client.request({
      method: 'POST',
      path: '/api/conversations',
      token: owner,
      payload: {
        conversation_ref: 'conv_w6ret_gamma_1',
        customer_id: customerOf(GAMMA),
        message: { body: 'must survive the failure' },
      },
    });
    assert.equal(created.status, 201, `the conversation was not created: ${created.status}`);
    await ageRows(harness, GAMMA, true, true);

    const before = await countOf(harness, GAMMA, `select count(*)::text as count from messages`);
    assert.ok(before > 0, 'the fixture carries no message to age');

    const approved = readApprovedWindows(
      signedWindows([
        { table: 'messages', days: 30 },
        { table: 'conversations', days: 30 },
      ]),
    );
    assert.equal(approved.approved, true);

    // ⭐⭐⭐ THE FAILURE IN THE MIDDLE: the messages go first and the
    //   ⭐⭐⭐ conversations fail ⇒ ⇒ ⇒ the rollback must bring the
    //   ⭐⭐⭐ messages back.
    const broken = failingPool(harness.ownerPool, (text) =>
      text.includes('delete from conversations'),
    );
    await assert.rejects(
      () =>
        UnitOfWork.run(broken, GAMMA, async (uow) =>
          executeRetentionExpiry(uow, GAMMA, approved),
        ),
      (error: { message?: string }) =>
        (error.message ?? '').includes('the synthetic failure of the drill'),
    );

    const after = await countOf(harness, GAMMA, `select count(*)::text as count from messages`);
    assert.equal(after, before, 'a failure in the middle left a partial removal');
    const conversations = await countOf(
      harness,
      GAMMA,
      `select count(*)::text as count from conversations`,
    );
    assert.ok(conversations > 0, 'the conversation is gone although the unit of work failed');
  });

  await t.test('⭐⭐⭐ ④ the approved file without a signature is refused', async () => {
    const unsigned = readApprovedWindows({
      schema: RETENTION_WINDOWS_SCHEMA,
      signed_by: 'drill_owner',
      signed_at: '2026-11-27T00:00:00.000Z',
      windows: [{ table: 'messages', days: 30 }],
    });
    assert.equal(unsigned.approved, false);
    assert.equal(unsigned.code, 'retention_signature_missing');

    await assert.rejects(
      () =>
        UnitOfWork.run(harness.ownerPool, ALPHA, async (uow) =>
          executeRetentionExpiry(uow, ALPHA, unsigned),
        ),
      (error: { code?: string }) => error.code === 'retention_signature_missing',
    );

    // ⭐⭐⭐ A FILE THAT WAS EDITED AFTER THE SIGNATURE is refused too.
    const tampered = readApprovedWindows({
      ...signedWindows([{ table: 'messages', days: 30 }]),
      windows: [{ table: 'messages', days: 31 }],
    });
    assert.equal(tampered.approved, false);
    assert.equal(tampered.code, 'retention_signature_invalid');
  });

  await t.test('⭐⭐⭐ ⑤ the command refuses and the plan is its default mode', async () => {
    const tool = path.join(ROOT, 'tools', 'retention-plan.ts');
    assert.ok(fs.existsSync(tool), 'the tool of the retention is missing');
    const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-w6ret-'));
    const unsignedFile = path.join(scratch, 'unsigned.json');
    fs.writeFileSync(
      unsignedFile,
      JSON.stringify({
        schema: RETENTION_WINDOWS_SCHEMA,
        signed_by: 'drill_owner',
        signed_at: '2026-11-27T00:00:00.000Z',
        windows: [{ table: 'messages', days: 30 }],
      }),
      'utf8',
    );
    try {
      // ⭐⭐⭐ THE REFUSAL OF AN APPLY WITHOUT A MAP: the exit code is
      //   ⭐⭐⭐ NOT zero and the reason is on the error stream.
      const refused = spawnSync(
        process.execPath,
        ['--experimental-strip-types', tool, '--apply', '--tenant', ALPHA],
        { encoding: 'utf8' },
      );
      assert.notEqual(refused.status, 0, 'the apply without a map exited with zero');
      assert.ok(
        refused.stderr.includes('retention_windows_empty'),
        `the refusal does not carry the declared code: ${refused.stderr}`,
      );

      // ⭐⭐⭐ THE REFUSAL OF AN APPLY WITH AN UNSIGNED FILE.
      const unsigned = spawnSync(
        process.execPath,
        [
          '--experimental-strip-types',
          tool,
          '--apply',
          '--tenant',
          ALPHA,
          '--windows',
          unsignedFile,
        ],
        { encoding: 'utf8' },
      );
      assert.notEqual(unsigned.status, 0, 'the apply with an unsigned file exited with zero');
      assert.ok(
        unsigned.stderr.includes('retention_signature_missing'),
        `the refusal does not carry the declared code: ${unsigned.stderr}`,
      );

      // ⭐⭐⭐ THE PLAN IS THE DEFAULT: the exit code is zero and the
      //   ⭐⭐⭐ plan says that it is empty.
      const plan = spawnSync(
        process.execPath,
        ['--experimental-strip-types', tool, '--tenant', ALPHA],
        { encoding: 'utf8' },
      );
      assert.equal(plan.status, 0, `the plan failed: ${plan.stderr}`);
      assert.ok(
        plan.stdout.includes('the plan is empty'),
        `the plan does not say that it is empty: ${plan.stdout}`,
      );
    } finally {
      fs.rmSync(scratch, { recursive: true, force: true });
    }
  });
});
