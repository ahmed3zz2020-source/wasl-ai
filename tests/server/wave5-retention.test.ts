// ============================================================
// WASL AI — WAVE 5 (w5-7) — the retention mechanism and the
// evidence of the deletion
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES (seven drills)
//   ① ⭐ the retention window is CONFIGURATION and not an enforcement:
//      a row that is FAR older than its window is not removed (the gap);
//   ② ⭐ the scope of a deletion is a closed set: an unknown scope is
//      refused and it leaves no request behind (the fix);
//   ③ ⭐ the export carries the read log and the history of the requests
//      (the fix) and nothing of another company;
//   ④ ⭐ a promise that is not kept rolls the whole deletion back (the fix);
//   ⑤ ⭐ the promise of the preview is STORED and it is KEPT (the fix);
//   ⑥ ⭐ the survivors of a partial deletion are named and they GROW
//      (the gap);
//   ⑦ ⭐ the evidence survives the deletion and the receipt verifies it.
// ⛔ The file needs a database ⇒ ⛔ its author did NOT run it ⇒ the
//   supervisor runs it with the whole suite (the rule of the wave).
// ⭐ The companies of this file carry the namespace `w5ret` ⇒ they
//   belong to nobody else (the rule of M-82) ⇒ the result of this file
//   never depends on the order of the files.
// ⛔ No real data and no approved policy: the windows of the drills are
//   synthetic configuration values, exactly like the ones of the seed.
// ============================================================

import assert from 'node:assert/strict';
import test from 'node:test';

import { UnitOfWork } from '../../server/db/unit-of-work.ts';
import { loginAs, resetSyntheticData, startHarness } from './harness.ts';

// ⭐⭐ D-072 / M-82: the companies of THIS file (the namespace) ⇐
//   ⭐⭐ no other file can touch their rows ⇐ ⭐⭐ the result of the
//   ⭐⭐ file never depends on the order of the files.
const NS = 'w5ret';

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

test('WAVE 5 (w5-7) the retention mechanism and the evidence of the deletion', async (t) => {
  const harness = await startHarness({ namespace: NS });
  t.after(async () => {
    await harness.stop();
  });
  await resetSyntheticData(harness.ownerPool, PASSCODE, ['tnt_alpha', 'tnt_beta', 'tnt_gamma'], NS);

  // ⭐⭐⭐ The request id of the deletion of the third company ⇐ it is
  //   ⭐⭐⭐ read by the last drill (the receipt of the deletion).
  let gammaRequestId = '';

  await t.test('⭐⭐⭐ ① the window is configuration: an old row is NOT removed', async () => {
    const owner = await loginAs(harness.client, ALPHA, ownerOf(ALPHA), PASSCODE);

    // ⭐⭐⭐ The configuration part works: the window of a class is
    //   ⭐⭐⭐ written and it is read back.
    const written = await harness.client.request({
      method: 'POST',
      path: '/api/retention',
      token: owner,
      payload: { data_class: 'standard', retention_days: 1, on_cancel: 'delete' },
    });
    assert.equal(written.status, 200, `the retention policy was refused: ${written.status}`);

    const read = await harness.client.request({ path: '/api/retention', token: owner });
    assert.equal(read.status, 200);
    const policies = read.body['policies'] as Array<Record<string, unknown>>;
    const standard = policies.find((row) => row['dataClass'] === 'standard');
    assert.ok(standard, 'the standard policy is missing');
    assert.equal(standard!['retentionDays'], 1, 'the window was not written');
    assert.equal(standard!['onCancel'], 'delete', 'the behaviour of the cancellation was not written');

    // ⭐⭐⭐ The record is FAR older than the window of one day ⇐ the
    //   ⭐⭐⭐ age of a record is computed from `stored_at`.
    const aged = await UnitOfWork.run(harness.ownerPool, ALPHA, async (uow) => {
      const result = await uow.query(
        `update messages set stored_at = now() - interval '400 days'
          where tenant_id = $1 and conversation_ref = 'conv_alpha_1'`,
        [ALPHA],
      );
      return result.rowCount;
    });
    assert.ok(aged > 0, 'the fixture carries no message to age');

    // ⭐⭐⭐ THE GAP: nothing removes the row ⇒ ⇒ ⇒ the engine has no
    //   ⭐⭐⭐ expiry ⇒ ⇒ ⇒ a window that is written is not a policy.
    const survived = await countOf(
      harness,
      ALPHA,
      `select count(*)::text as count from messages where conversation_ref = 'conv_alpha_1'`,
    );
    assert.equal(survived, aged, 'a row older than its window was removed: the window IS enforced');
  });

  await t.test('⭐⭐⭐ ② the scope of a deletion is a closed set', async () => {
    const owner = await loginAs(harness.client, ALPHA, ownerOf(ALPHA), PASSCODE);
    const before = await countOf(
      harness,
      ALPHA,
      `select count(*)::text as count from deletion_requests`,
    );

    // ⭐⭐⭐ A scope outside the set is refused ⇐ before this fix it was
    //   ⭐⭐⭐ accepted and the execution took the partial branch in silence.
    const refused = await harness.client.request({
      method: 'POST',
      path: '/api/privacy/deletion/preview',
      token: owner,
      payload: { scope: 'tenant_fulls' },
    });
    assert.equal(refused.status, 400, `the unknown scope was accepted: ${refused.status}`);
    assert.equal(
      (refused.body['error'] as Record<string, unknown>)['code'],
      'deletion_scope_invalid',
      'the refusal does not carry the declared code',
    );

    const after = await countOf(
      harness,
      ALPHA,
      `select count(*)::text as count from deletion_requests`,
    );
    assert.equal(after, before, 'the refused preview wrote a request row');
  });

  await t.test('⭐⭐⭐ ③ the export carries the read log and the history', async () => {
    const owner = await loginAs(harness.client, ALPHA, ownerOf(ALPHA), PASSCODE);

    // ⭐⭐⭐ A write of the core ⇐ it is the path that records the reads.
    const state = await harness.client.request({
      method: 'POST',
      path: '/api/conversations/conv_alpha_1/state',
      token: owner,
      payload: { to: 'open', reason: 'the wave 5 drill' },
    });
    assert.equal(state.status, 200, `the change of the state failed: ${state.status}`);

    const exported = await harness.client.request({
      method: 'POST',
      path: '/api/privacy/export',
      token: owner,
    });
    assert.equal(exported.status, 200);
    const bundle = exported.body['export'] as Record<string, unknown>;

    // ⭐⭐⭐ THE FIX: the log of the reads and the history of the
    //   ⭐⭐⭐ requests were missing from the export.
    assert.ok(Array.isArray(bundle['readAuditEvents']), 'the export does not carry the read log');
    assert.ok(Array.isArray(bundle['deletionRequests']), 'the export does not carry the requests');

    const inDatabase = await countOf(
      harness,
      ALPHA,
      `select count(*)::text as count from read_audit_events`,
    );
    assert.ok(inDatabase > 0, 'the drill recorded no read at all');
    assert.equal(
      (bundle['readAuditEvents'] as unknown[]).length,
      inDatabase,
      'the export does not carry the whole read log',
    );
    for (const row of bundle['readAuditEvents'] as Array<Record<string, unknown>>) {
      assert.equal(row['tenant_id'], ALPHA, 'the export carries a row of another company');
    }
    for (const row of bundle['deletionRequests'] as Array<Record<string, unknown>>) {
      assert.equal(row['tenant_id'], ALPHA, 'the export carries a request of another company');
    }
  });

  await t.test('⭐⭐⭐ ④ a promise that is not kept rolls the deletion back', async () => {
    const owner = await loginAs(harness.client, BETA, ownerOf(BETA), PASSCODE);
    const created = await harness.client.request({
      method: 'POST',
      path: '/api/conversations',
      token: owner,
      payload: {
        conversation_ref: 'conv_w5ret_beta_keep',
        customer_id: customerOf(BETA),
        message: { body: 'must survive' },
      },
    });
    assert.equal(created.status, 201, `the conversation was not created: ${created.status}`);

    const preview = await harness.client.request({
      method: 'POST',
      path: '/api/privacy/deletion/preview',
      token: owner,
      payload: { scope: 'tenant_data' },
    });
    assert.equal(preview.status, 200);
    const requestId = String((preview.body['preview'] as Record<string, unknown>)['requestId']);

    // ⭐⭐⭐ The stored promise is tampered with: it announces more rows
    //   ⭐⭐⭐ than the company holds ⇒ ⇒ ⇒ the deletion cannot keep it.
    await UnitOfWork.run(harness.ownerPool, BETA, async (uow) => {
      await uow.query(
        `update deletion_requests
            set preview = jsonb_set(preview, '{counts,messages}', '9999'::jsonb)
          where id = $1`,
        [requestId],
      );
    });

    const executed = await harness.client.request({
      method: 'POST',
      path: '/api/privacy/deletion/execute',
      token: owner,
      payload: { request_id: requestId },
    });
    assert.equal(executed.status, 400, `the broken promise was executed: ${executed.status}`);
    assert.equal(
      (executed.body['error'] as Record<string, unknown>)['code'],
      'deletion_preview_mismatch',
      'the refusal does not carry the declared code',
    );

    // ⭐⭐⭐ Nothing was removed and the request stays pending ⇐ the
    //   ⭐⭐⭐ company may preview it again with the true counts.
    const survived = await UnitOfWork.run(harness.ownerPool, BETA, async (uow) => {
      const messages = await uow.query<{ count: string }>(
        `select count(*)::text as count from messages`,
      );
      const conversations = await uow.query<{ count: string }>(
        `select count(*)::text as count from conversations`,
      );
      const request = await uow.query<{ status: string }>(
        `select status from deletion_requests where id = $1`,
        [requestId],
      );
      return {
        messages: Number(messages.rows[0]?.count ?? '0'),
        conversations: Number(conversations.rows[0]?.count ?? '0'),
        status: request.rows[0]?.status ?? 'missing',
      };
    });
    assert.ok(survived.messages > 0, 'the messages were removed although the promise was broken');
    assert.ok(survived.conversations > 0, 'the conversations were removed although the promise was broken');
    assert.equal(survived.status, 'previewed', 'the request was marked as executed');

    const evidence = await harness.ownerPool.query<{ count: string }>(
      `select count(*)::text as count from tenant_deletion_evidence where request_id = $1`,
      [requestId],
    );
    assert.equal(
      Number(evidence.rows[0]?.count ?? '0'),
      0,
      'an evidence was written for a refused deletion',
    );
  });

  await t.test('⭐⭐⭐ ⑤ the promise of the preview is stored and it is kept', async () => {
    const owner = await loginAs(harness.client, GAMMA, ownerOf(GAMMA), PASSCODE);
    const created = await harness.client.request({
      method: 'POST',
      path: '/api/conversations',
      token: owner,
      payload: {
        conversation_ref: 'conv_w5ret_gamma_1',
        customer_id: customerOf(GAMMA),
        message: { body: 'to be deleted' },
      },
    });
    assert.equal(created.status, 201, `the conversation was not created: ${created.status}`);

    const preview = await harness.client.request({
      method: 'POST',
      path: '/api/privacy/deletion/preview',
      token: owner,
      payload: { scope: 'tenant_data' },
    });
    assert.equal(preview.status, 200);
    const body = preview.body['preview'] as Record<string, unknown>;
    const requestId = String(body['requestId']);
    gammaRequestId = requestId;
    const counts = body['counts'] as Record<string, number>;
    assert.ok(counts['messages'] > 0, 'the preview does not count the messages');
    assert.ok(counts['conversations'] > 0, 'the preview does not count the conversations');

    // ⭐⭐⭐ THE FIX: the promise is STORED in the request row ⇐ before
    //   ⭐⭐⭐ this fix the column was written and never read back.
    const stored = await UnitOfWork.run(harness.ownerPool, GAMMA, async (uow) => {
      const result = await uow.query<{
        preview: Record<string, unknown> | null;
        status: string;
      }>(`select preview, status from deletion_requests where id = $1`, [requestId]);
      return result.rows[0] ?? null;
    });
    assert.ok(stored, 'the request row is missing');
    assert.equal(stored!.status, 'previewed', 'the request is not pending');
    const storedCounts = (stored!.preview as Record<string, unknown>)['counts'] as Record<string, number>;
    assert.equal(storedCounts['messages'], counts['messages'], 'the stored promise is another one');
    assert.ok(
      Array.isArray((stored!.preview as Record<string, unknown>)['notes']),
      'the limits that were announced were not stored',
    );

    const executed = await harness.client.request({
      method: 'POST',
      path: '/api/privacy/deletion/execute',
      token: owner,
      payload: { request_id: requestId },
    });
    assert.equal(executed.status, 200, `the deletion failed: ${executed.status}`);
    const removed = executed.body['removed'] as Record<string, number>;
    assert.ok(removed['messages'] > 0, 'no message was removed');
    assert.ok(
      removed['messages'] >= counts['messages'],
      'the deletion removed less than the preview promised',
    );
    assert.ok(removed['conversations'] >= counts['conversations'], 'the promise was not kept');

    // ⭐⭐⭐ The audit trail carries the promise AND the result ⇒ ⇒ ⇒ the
    //   ⭐⭐⭐ reader sees what was announced and what was delivered.
    const audit = await UnitOfWork.run(harness.ownerPool, GAMMA, async (uow) => {
      const result = await uow.query<{ detail: Record<string, unknown> | null }>(
        `select detail from audit_events
          where operation = 'privacy.delete.execute' and result = 'allowed'
          order by id desc limit 1`,
      );
      return result.rows[0]?.detail ?? null;
    });
    assert.ok(audit, 'the deletion wrote no audit event');
    assert.ok(audit!['preview'], 'the audit event does not carry the promise');
    assert.ok(audit!['removed'], 'the audit event does not carry the result');
  });

  await t.test('⭐⭐⭐ ⑥ the survivors of a partial deletion are named and they grow', async () => {
    const survivors = await UnitOfWork.run(harness.ownerPool, GAMMA, async (uow) => {
      const audits = await uow.query<{ count: string }>(
        `select count(*)::text as count from audit_events`,
      );
      const policies = await uow.query<{ count: string }>(
        `select count(*)::text as count from retention_policies`,
      );
      const requests = await uow.query<{ count: string }>(
        `select count(*)::text as count from deletion_requests`,
      );
      const tenant = await uow.query<{ status: string }>(
        `select status from tenants where id = $1`,
        [GAMMA],
      );
      return {
        audits: Number(audits.rows[0]?.count ?? '0'),
        policies: Number(policies.rows[0]?.count ?? '0'),
        requests: Number(requests.rows[0]?.count ?? '0'),
        tenantStatus: tenant.rows[0]?.status ?? 'missing',
      };
    });
    assert.equal(survivors.tenantStatus, 'deleted', 'the row of the company is not tombstoned');
    assert.ok(survivors.audits > 0, 'the audit trail did not survive the deletion');
    assert.ok(survivors.policies > 0, 'the retention policies did not survive the deletion');
    assert.ok(survivors.requests > 0, 'the request did not survive the deletion');

    // ⭐⭐⭐ THE GAP: the account of the user survives the deletion of
    //   ⭐⭐⭐ its company ⇐ only the membership is removed ⇐ and nothing
    //   ⭐⭐⭐ bounds the accounts of the companies that are gone.
    const accounts = await countOf(
      harness,
      GAMMA,
      `select count(*)::text as count from users where id = $1`,
      [ownerOf(GAMMA)],
    );
    assert.equal(accounts, 1, 'the account of the user did not survive the deletion');
  });

  await t.test('⭐⭐⭐ ⑦ the evidence survives the deletion and the receipt verifies it', async () => {
    assert.ok(gammaRequestId, 'the drill of the deletion did not run');
    const evidence = await harness.ownerPool.query<{ id: string }>(
      `select id from tenant_deletion_evidence where request_id = $1`,
      [gammaRequestId],
    );
    assert.ok(evidence.rows.length > 0, 'the evidence did not survive the deletion');

    // ⭐⭐⭐ The receipt needs no session: the request id is the capability.
    const receipt = await harness.client.request({
      method: 'POST',
      path: '/api/privacy/deletion/status',
      payload: { request_id: gammaRequestId },
    });
    assert.equal(receipt.status, 200);
    assert.equal(receipt.body['status'], 'executed', 'the receipt does not confirm the deletion');
    assert.equal(receipt.body['verified'], true, 'the content hash does not verify');
    assert.ok(receipt.body['evidence_id'], 'the receipt carries no evidence id');
  });
});
