// ============================================================
// WASL AI — WAVE 14 (w14-a) — the log of the reads and the page
// of the export
// ------------------------------------------------------------
// WHAT THIS FILE PROVES (five drills)
//   ① the export DECLARES the number of the rows the log of the
//     reads holds => and the caller sees that the page is a page;
//   ② the page of the log still stops at the ceiling (200) => and
//     the log is still part of the export (the promise of wave five);
//   ③ a SMALL log is delivered whole => and the declaration does
//     not change it;
//   ④ a bundle that does not carry the declaration is REPORTED
//     (the negative case) => and so is a declaration that lies;
//   ⑤ the specification declares the new field of the contract.
// WHY THE OLD CODE FAILS THIS FILE: the old bundle carried the page
//   of the log and nothing else => and the log of the reads grows
//   with every read => and the page was cut in silence => and the
//   first drill fails because the number of the rows of the log is
//   not declared at all.
// ⛔ The file needs a database => it belongs to the group
//   `integration` (and not to `unit`).
// ⛔ Every address of the fixture ends with `@example.invalid` =>
//   nothing real is ever written.
// ⛔ The companies of this file carry the namespace `w14a` => and
//   they belong to nobody else (the rule of M-82).
// ============================================================

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { UnitOfWork } from '../../server/db/unit-of-work.ts';
import { EXPORT_READ_LIMIT } from '../../server/policy/retention.ts';
import { createSyntheticCompany, loginAs, startHarness, ROOT } from './harness.ts';

// ============================================================
// the fixture of the drills
// ============================================================

/** the namespace of the companies of this file. */
const NS = 'w14a';

/** the passcode of the fixture (never a real one). */
const PASSCODE = process.env['WASL_TEST_PASSCODE'] ?? 'wasl-local-test';

/** the company of the drills (it belongs to nobody else). */
const TENANT = `${NS}_tnt_readlog`;

/** the owner of the company of the drills. */
const OWNER_ID = `${NS}_usr_readlog_owner`;

/** the ceiling of every read of the export (it does not change). */
const CEILING = 200;

/** the number of the rows of the log that the fixture plants. */
const PLANTED = 250;

type Harness = Awaited<ReturnType<typeof startHarness>>;

/**
 * the number of the rows the log of the reads holds right now.
 */
async function countOf(harness: Harness): Promise<number> {
  return UnitOfWork.run(harness.ownerPool, TENANT, async (uow) => {
    const result = await uow.query<{ count: string }>(
      `select count(*)::text as count from read_audit_events`,
    );
    return Number(result.rows[0]?.count ?? '0');
  });
}

/**
 * the clean-up: the company of the drills is wiped first => and the
 * second run of the file finds the same fixture.
 */
async function clearTheCompany(harness: Harness): Promise<void> {
  await UnitOfWork.run(harness.ownerPool, TENANT, async (uow) => {
    await uow.query(`delete from read_audit_events where tenant_id = $1`, [TENANT]);
  });
}

/**
 * the fixture: a log of the reads that is bigger than the ceiling.
 */
async function plantTheLog(harness: Harness, rows: number): Promise<void> {
  await clearTheCompany(harness);
  await UnitOfWork.run(harness.ownerPool, TENANT, async (uow) => {
    await uow.query(
      `insert into read_audit_events (tenant_id, actor_id, operation, capability, result,
                                        target, row_count, occurred_at)
       select $1, $2, 'conversation.read', 'conversation.read', 'allowed', 'conv_readlog_1', 1,
              now() - (g * interval '1 minute')
         from generate_series(1, $3) g`,
      [TENANT, OWNER_ID, rows],
    );
  });
}

/**
 * the declaration of the export: the number of the rows the log of
 * the reads holds => and the number of the rows that travelled.
 * THE CHECK: the declaration must be there => and it must not lie
 * about the page (it can never be smaller than the page) => and it
 * must not be bigger than the rows of the database.
 */
export function declarationOf(bundle: Record<string, unknown>): {
  readonly declared: number | null;
  readonly delivered: number;
  readonly problem: string | null;
} {
  const delivered = Array.isArray(bundle['readAuditEvents'])
    ? (bundle['readAuditEvents'] as unknown[]).length
    : -1;
  const raw = bundle['readAuditEventsTotal'];
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return { declared: null, delivered, problem: 'the export does not declare the number of the rows of the log' };
  }
  if (raw < delivered) {
    return { declared: raw, delivered, problem: 'the declaration is smaller than the page that travelled' };
  }
  return { declared: raw, delivered, problem: null };
}

// ============================================================
// the drills
// ============================================================

test('w14-a) the export declares the number of the rows the log of the reads holds', async (t) => {
  const harness = await startHarness({ namespace: NS });
  t.after(async () => {
    await harness.stop();
  });
  await createSyntheticCompany(harness.ownerPool, TENANT, PASSCODE, [
    { id: OWNER_ID, role: 'owner' },
  ]);
  const token = await loginAs(harness.client, TENANT, OWNER_ID, PASSCODE);

  await t.test('① the export declares the number of the rows of the log', async () => {
    await plantTheLog(harness, PLANTED);
    const planted = await countOf(harness);
    assert.equal(planted, PLANTED, 'the fixture does not hold the log of the reads');

    const exported = await harness.client.request({
      method: 'POST',
      path: '/api/privacy/export',
      token,
    });
    assert.equal(exported.status, 200, `the export was refused: ${exported.status}`);
    const bundle = exported.body['export'] as Record<string, unknown>;

    // THE FIX: the bundle declares the number of the rows of the log
    // => and the log grows with every read => and without the
    // declaration the tenant believed that the page was the whole log.
    const declaration = declarationOf(bundle);
    assert.equal(
      declaration.problem,
      null,
      `the export does not tell the truth about the log of the reads: ${declaration.problem}`,
    );
    assert.equal(
      declaration.declared,
      PLANTED,
      'the export does not declare the number of the rows the log holds',
    );
    // THE DIRECTION NEGATIVE (THE PROOF): the page is cut and the
    // declaration says so => and the assertions above fail the moment
    // the declaration leaves the bundle.
    assert.ok(
      declaration.declared! > declaration.delivered,
      'the log was cut and the export does not say so',
    );
  });

  await t.test('② the page of the log stops at the ceiling and the log is still in the export', async () => {
    await plantTheLog(harness, PLANTED);
    const exported = await harness.client.request({
      method: 'POST',
      path: '/api/privacy/export',
      token,
    });
    const bundle = exported.body['export'] as Record<string, unknown>;

    // THE CEILING DOES NOT CHANGE: it is the ceiling of the export.
    assert.equal(EXPORT_READ_LIMIT, CEILING, 'the ceiling of the export changed');
    assert.equal(
      (bundle['readAuditEvents'] as unknown[]).length,
      CEILING,
      'the page of the log does not stop at the ceiling',
    );
    // THE PROMISE OF WAVE FIVE: the log of the reads is still part of
    // the export => and the tenant can still reach it.
    assert.ok(
      Array.isArray(bundle['readAuditEvents']),
      'the export does not carry the log of the reads',
    );
    for (const row of bundle['readAuditEvents'] as Array<Record<string, unknown>>) {
      assert.equal(row['tenant_id'], TENANT, 'the export carries a row of another company');
    }
  });

  await t.test('③ a small log is delivered whole', async () => {
    await plantTheLog(harness, 3);
    const exported = await harness.client.request({
      method: 'POST',
      path: '/api/privacy/export',
      token,
    });
    const bundle = exported.body['export'] as Record<string, unknown>;
    const declaration = declarationOf(bundle);
    assert.equal(declaration.problem, null, `the export does not tell the truth: ${declaration.problem}`);
    assert.equal(declaration.declared, 3, 'the declaration does not count the rows of the log');
    assert.equal(declaration.delivered, 3, 'a small log was cut');
  });

  await t.test('④ a bundle that does not carry the declaration is reported', () => {
    // THE NEGATIVE CASE (THE PROOF): the check of the drill ① cannot
    // pass while the declaration is dead => and the bundle of the old
    // code is exactly that bundle.
    const old = { readAuditEvents: [{ id: '1' }, { id: '2' }] };
    const reported = declarationOf(old);
    assert.equal(reported.declared, null, 'the old bundle was accepted');
    assert.ok(
      reported.problem !== null && reported.problem.includes('does not declare'),
      `the report does not name the missing declaration: ${reported.problem}`,
    );
  });

  await t.test('⑤ a declaration that lies is reported', () => {
    const lying = { readAuditEvents: [{ id: '1' }, { id: '2' }], readAuditEventsTotal: 1 };
    const reported = declarationOf(lying);
    assert.ok(
      reported.problem !== null && reported.problem.includes('smaller than the page'),
      `the report does not name the lie: ${reported.problem}`,
    );
  });

  await t.test('⑥ the specification declares the new field of the contract', () => {
    const spec = fs.readFileSync(path.join(ROOT, 'docs', 'api', 'openapi.yaml'), 'utf8');
    const block = spec.slice(spec.indexOf('    ExportBundle:'), spec.indexOf('    ExportResult:'));
    assert.ok(block.length > 0, 'the specification has no schema ExportBundle');
    assert.ok(
      block.includes('readAuditEventsTotal:'),
      'the specification does not declare the number of the rows of the log',
    );
    const required = /required:\s*\[([^\]]*)\]/.exec(block);
    assert.ok(required !== null, 'the schema declares no required list');
    assert.ok(
      required[1]!.split(',').map((item) => item.trim()).includes('readAuditEventsTotal'),
      'the specification does not require the number of the rows of the log',
    );
  });
});
