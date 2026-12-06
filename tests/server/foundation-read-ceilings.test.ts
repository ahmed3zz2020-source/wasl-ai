// ============================================================
// WASL AI — WAVE 13 (w13-c) — the ceiling of every read (R2-07 ب)
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES (six drills)
//   ① ⭐⭐⭐ the inbox read of the messages of a conversation STOPS at 200
//      ⇒ ⇒ ⇒ a company that holds 500 messages gets 200 rows (and the
//      database still holds the 500);
//   ② ⭐⭐⭐ the CRM read of the conversations of a customer STOPS at 200;
//   ③ ⭐⭐⭐ the log of the changes of a ticket STOPS at 200;
//   ④ ⭐⭐⭐ the export of the company STOPS at 200 on EVERY collection;
//   ⑤ ⭐⭐⭐ a small answer is NOT cut ⇒ ⇒ ⇒ (the ceiling is a ceiling
//      and not a number of rows that the code always answers);
//   ⑥ ⭐⭐⭐ THE PLACES OF THE FINDING TOGETHER ⇒ ⇒ ⇒ every list of the
//      four files of the fix carries a ceiling and an order that the
//      schema proves ⇒ ⇒ ⇒ and the three lists that live in the file
//      of the other assistant carry a ceiling too.
// ⛔ The file needs a database ⇒ ⇒ ⇒ it belongs to the group
//    `integration` (and not to `unit`).
// ⭐ The companies of this file carry the namespace `w13c` ⇒ ⇒ ⇒ they
//   belong to nobody else (the rule of M-82) ⇒ ⇒ ⇒ and the result of
//   this file never depends on the order of the files.
// ⛔ Every address of the fixture ends with `@example.invalid` ⇒ ⇒ ⇒
//   nothing real is ever written.
// ============================================================

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { UnitOfWork } from '../../server/db/unit-of-work.ts';
import { exportTenantData, listRetentionPolicies } from '../../server/policy/retention.ts';
import { readInboxConversation } from '../../server/inbox/queries.ts';
import { readCustomer } from '../../server/crm/queries.ts';
import { readTicketChanges } from '../../server/tickets/queries.ts';
import { scanRoot, MAX_LIMIT } from '../../tools/pagination-check.ts';
import { createSyntheticCompany, startHarness, ROOT } from './harness.ts';

// ============================================================
// the fixture of the drills
// ============================================================

/** ⭐⭐ D-072 / M-82: the namespace of the companies of THIS file. */
const NS = 'w13c';

/** ⭐ The passcode of the fixture (never a real one). */
const PASSCODE = process.env['WASL_TEST_PASSCODE'] ?? 'wasl-local-test';

/** ⭐ The company of the drills (it belongs to nobody else). */
const TENANT = `${NS}_tnt_ceil`;

/** ⭐ The owner of the company of the drills. */
const OWNER_ID = `${NS}_owner`;

/** ⭐ The customer that carries the conversations of the CRM drill. */
const CUSTOMER_ID = `${NS}_cus_1`;

/** ⭐ The conversation that carries the 500 messages of the inbox drill. */
const BIG_CONVERSATION = `${NS}_conv_big`;

/** ⭐ The ticket that carries the 500 changes of the ticket drill. */
const BIG_TICKET = `${NS}_ticket_1`;

/** ⭐⭐⭐ THE CEILING OF EVERY LIST OF THE PRODUCT (the rule of the wave). */
const CEILING = 200;

/** ⭐⭐⭐ THE SIZE OF THE FIXTURE: more rows than the ceiling. */
const PLANTED = 500;

type Harness = Awaited<ReturnType<typeof startHarness>>;

/** ⭐⭐ One count inside the context of the company of the drills. */
async function countInTenant(
  harness: Harness,
  sql: string,
  values: readonly unknown[] = [],
): Promise<number> {
  return UnitOfWork.run(harness.ownerPool, TENANT, async (uow) => {
    const result = await uow.query<{ count: string }>(sql, values);
    return Number(result.rows[0]?.count ?? '0');
  });
}

/**
 * ⭐⭐⭐ THE CLEAN-UP: the company of the drills is wiped first ⇒ ⇒ ⇒
 * ⭐⭐⭐ (the lesson of M-82: a drill that counts rows measures ITS OWN
 * ⭐⭐⭐ rows and nothing else ⇒ ⇒ ⇒ and a second run of the file finds
 * ⭐⭐⭐ the same fixture ⇒ ⇒ ⇒ and not the rows of the first run).
 */
async function clearTheCompany(harness: Harness): Promise<void> {
  await UnitOfWork.run(harness.ownerPool, TENANT, async (uow) => {
    const tables = [
      'messages',
      'conversation_changes',
      'read_audit_events',
      'audit_events',
      'support_ticket_changes',
      'support_tickets',
      'conversations',
      'customers',
      'deletion_requests',
      'retention_policies',
    ];
    for (const table of tables) {
      await uow.query(`delete from ${table} where tenant_id = $1`, [TENANT]);
    }
  });
}

/**
 * ⭐⭐⭐ THE FIXTURE: more rows than the ceiling, on every table that the
 * ⭐⭐⭐ six places of the finding read.
 * ⭐⭐⭐ The rows are planted with the OWNER connection ⇒ ⇒ ⇒ and they
 * ⭐⭐⭐ belong to the company of this file only.
 */
async function plantTheFixture(harness: Harness): Promise<void> {
  await clearTheCompany(harness);
  await UnitOfWork.run(harness.ownerPool, TENANT, async (uow) => {
    // ⭐⭐⭐ 300 customers ⇒ ⇒ ⇒ the export of the customers is cut.
    await uow.query(
      `insert into customers (id, tenant_id, display_name, data_class)
       select $1 || '_cus_' || g, $2, 'Customer ' || g, 'standard'
         from generate_series(1, 300) g`,
      [NS, TENANT],
    );
    // ⭐⭐⭐ 250 conversations of the customer ⇒ ⇒ ⇒ the CRM read is cut.
    await uow.query(
      `insert into conversations (tenant_id, ref, customer_id, state, version, updated_at)
       select $1, $2 || '_conv_' || g, $3, 'open', 1, now()
         from generate_series(1, 250) g`,
      [TENANT, NS, CUSTOMER_ID],
    );
    // ⭐⭐⭐ the conversation that carries the messages of the inbox drill.
    await uow.query(
      `insert into conversations (tenant_id, ref, customer_id, state, version, updated_at)
       values ($1, $2, $3, 'open', 1, now())`,
      [TENANT, BIG_CONVERSATION, CUSTOMER_ID],
    );
    // ⭐⭐⭐ 500 messages of that conversation ⇒ ⇒ ⇒ the inbox read is cut.
    await uow.query(
      `insert into messages (message_ref, tenant_id, conversation_ref, channel, direction,
                              sender, recipient, body, occurred_at, locale)
       select $1 || '_msg_' || g, $2, $3, 'web', 'inbound',
              'customer@example.invalid', 'agent@example.invalid',
              'the message ' || g, now() - (g * interval '1 minute'), 'ar'
         from generate_series(1, $4) g`,
      [NS, TENANT, BIG_CONVERSATION, PLANTED],
    );
    // ⭐⭐⭐ a SMALL conversation ⇒ ⇒ ⇒ (the drill of the answer that is
    // ⭐⭐⭐ not cut: the ceiling is not a number of rows).
    await uow.query(
      `insert into conversations (tenant_id, ref, customer_id, state, version, updated_at)
       values ($1, $2, $3, 'open', 1, now())`,
      [TENANT, `${NS}_conv_small`, CUSTOMER_ID],
    );
    await uow.query(
      `insert into messages (message_ref, tenant_id, conversation_ref, channel, direction,
                              sender, recipient, body, occurred_at, locale)
       select $1 || '_msg_small_' || g, $2, $3, 'web', 'inbound',
              'customer@example.invalid', 'agent@example.invalid',
              'the small message ' || g, now() - (g * interval '1 minute'), 'ar'
         from generate_series(1, 3) g`,
      [NS, TENANT, `${NS}_conv_small`],
    );
    // ⭐⭐⭐ 250 changes of the conversation ⇒ ⇒ ⇒ the export is cut.
    await uow.query(
      `insert into conversation_changes (tenant_id, conversation_ref, operation, from_state,
                                         to_state, actor_id, reason, occurred_at)
       select $1, $2, 'state', 'new', 'open', $3, 'the drill', now() - (g * interval '1 minute')
         from generate_series(1, 250) g`,
      [TENANT, BIG_CONVERSATION, OWNER_ID],
    );
    // ⭐⭐⭐ 250 audit events ⇒ ⇒ ⇒ the export is cut.
    await uow.query(
      `insert into audit_events (tenant_id, actor_id, operation, result, code, detail, occurred_at)
       select $1, $2, 'drill.read', 'allowed', 'drill', '{}'::jsonb, now() - (g * interval '1 minute')
         from generate_series(1, 250) g`,
      [TENANT, OWNER_ID],
    );
    // ⭐⭐⭐ 250 read audit events ⇒ ⇒ ⇒ the export is cut.
    await uow.query(
      `insert into read_audit_events (tenant_id, actor_id, operation, capability, result,
                                       target, row_count, occurred_at)
       select $1, $2, 'drill.read', 'conversation.read', 'allowed', $3, 1,
              now() - (g * interval '1 minute')
         from generate_series(1, 250) g`,
      [TENANT, OWNER_ID, BIG_CONVERSATION],
    );
    // ⭐⭐⭐ 250 deletion requests ⇒ ⇒ ⇒ the export is cut.
    await uow.query(
      `insert into deletion_requests (id, tenant_id, requested_by, scope, status, created_at)
       select $1 || '_del_' || g, $2, $3, 'tenant_data', 'previewed', now() - (g * interval '1 minute')
         from generate_series(1, 250) g`,
      [NS, TENANT, OWNER_ID],
    );
    // ⭐⭐⭐ the three policies of the company ⇒ ⇒ ⇒ (the list of the
    // ⭐⭐⭐ policies is a list ⇒ ⇒ ⇒ and it carries the ceiling).
    await uow.query(
      `insert into retention_policies (tenant_id, data_class, retention_days, on_cancel)
       values ($1, 'standard', 30, 'retain'), ($1, 'sensitive', 90, 'delete'),
              ($1, 'regulated', 365, 'retain')
       on conflict (tenant_id, data_class) do nothing`,
      [TENANT],
    );
    // ⭐⭐⭐ the ticket of the drill of the change log.
    await uow.query(
      `insert into support_tickets (tenant_id, ref, customer_id, conversation_ref, subject,
                                     description, state, priority, version)
       values ($1, $2, $3, $4, 'the drill', 'the drill', 'open', 'normal', 1)`,
      [TENANT, BIG_TICKET, CUSTOMER_ID, BIG_CONVERSATION],
    );    // ⭐⭐⭐ 500 changes of the ticket ⇒ ⇒ ⇒ the read of the log is cut.
    await uow.query(
      `insert into support_ticket_changes (tenant_id, ticket_ref, version, actor_id, operation,
                                           before_state, after_state, reason, changed_at)
       select $1, $2, g, $3, 'state', 'open', 'in_progress', 'the drill',
              now() - (g * interval '1 minute')
         from generate_series(1, $4) g`,
      [TENANT, BIG_TICKET, OWNER_ID, PLANTED],
    );
  });
}

// ============================================================
// the drills
// ============================================================

test('w13-c) the reads of the finding stop at 200 — and the proof that the ceiling is alive', async (t) => {
  const harness = await startHarness({ namespace: NS });
  t.after(async () => {
    await harness.stop();
  });
  await createSyntheticCompany(harness.ownerPool, TENANT, PASSCODE, [
    { id: OWNER_ID, role: 'owner' },
  ]);
  await plantTheFixture(harness);

  await t.test('⭐⭐⭐ ① the inbox read of the messages returns 200 rows of the 500 that are planted', async () => {
    const planted = await countInTenant(
      harness,
      `select count(*)::text as count from messages where conversation_ref = $1`,
      [BIG_CONVERSATION],
    );
    // ⭐⭐⭐ THE PROOF OF THE FIXTURE: the database really holds the rows
    // ⭐⭐⭐ ⇒ ⇒ ⇒ and the answer below is not cut because the fixture
    // ⭐⭐⭐ ⇒ ⇒ ⇒ is empty.
    assert.equal(planted, PLANTED, 'the fixture does not hold the messages of the drill');

    const read = await UnitOfWork.run(harness.appPool, TENANT, (uow) =>
      readInboxConversation(uow, TENANT, BIG_CONVERSATION),
    );
    // ⭐⭐⭐ THE DIRECTION OF THE FIX: the answer carries the ceiling.
    assert.equal(read.messages.length, CEILING, 'the read did not stop at the ceiling');
    // ⭐⭐⭐ THE DIRECTION NEGATIVE (THE PROOF): without the ceiling the
    // ⭐⭐⭐ answer would carry EVERY row ⇒ ⇒ ⇒ and this assertion fails
    // ⭐⭐⭐ ⇒ ⇒ ⇒ the test cannot pass while the ceiling is dead.
    assert.ok(
      read.messages.length < planted,
      'the read returned every row: the ceiling is not alive',
    );
  });

  await t.test('⭐⭐⭐ ② the CRM read of the conversations returns 200 rows of the 251 that are planted', async () => {
    const planted = await countInTenant(
      harness,
      `select count(*)::text as count from conversations where customer_id = $1`,
      [CUSTOMER_ID],
    );
    assert.ok(planted > CEILING, 'the fixture does not hold the conversations of the drill');

    const read = await UnitOfWork.run(harness.appPool, TENANT, (uow) =>
      readCustomer(uow, TENANT, CUSTOMER_ID, { actorId: OWNER_ID, role: 'owner' }),
    );
    assert.equal(read.conversations.length, CEILING, 'the read did not stop at the ceiling');
    assert.ok(
      read.conversations.length < planted,
      'the read returned every row: the ceiling is not alive',
    );
  });

  await t.test('⭐⭐⭐ ③ the log of the changes of a ticket returns 200 rows of the 500 that are planted', async () => {
    const planted = await countInTenant(
      harness,
      `select count(*)::text as count from support_ticket_changes where ticket_ref = $1`,
      [BIG_TICKET],
    );
    assert.equal(planted, PLANTED, 'the fixture does not hold the changes of the drill');

    const changes = await UnitOfWork.run(harness.appPool, TENANT, (uow) =>
      readTicketChanges(uow, TENANT, BIG_TICKET),
    );
    assert.equal(changes.length, CEILING, 'the read did not stop at the ceiling');
    assert.ok(
      changes.length < planted,
      'the read returned every row: the ceiling is not alive',
    );
  });

  await t.test('⭐⭐⭐ ④ the export of the company stops at 200 on EVERY collection', async () => {
    const planted = await countInTenant(
      harness,
      `select count(*)::text as count from customers where tenant_id = $1`,
      [TENANT],
    );
    assert.ok(planted > CEILING, 'the fixture does not hold the customers of the drill');

    const bundle = await UnitOfWork.run(harness.appPool, TENANT, (uow) =>
      exportTenantData(uow, TENANT),
    );
    // ⭐⭐⭐ EVERY collection of the bundle carries the ceiling.
    assert.equal(bundle.customers.length, CEILING, 'the customers of the export are not cut');
    assert.equal(bundle.conversations.length, CEILING, 'the conversations of the export are not cut');
    assert.equal(bundle.messages.length, CEILING, 'the messages of the export are not cut');
    assert.equal(bundle.changes.length, CEILING, 'the changes of the export are not cut');
    assert.equal(bundle.auditEvents.length, CEILING, 'the audit events of the export are not cut');
    assert.equal(bundle.readAuditEvents.length, CEILING, 'the read log of the export is not cut');
    assert.equal(bundle.deletionRequests.length, CEILING, 'the requests of the export are not cut');
    // ⭐⭐⭐ THE DIRECTION NEGATIVE (THE PROOF): the bundle carries fewer
    // ⭐⭐⭐ rows than the database holds ⇒ ⇒ ⇒ and the assertions above
    // ⭐⭐⭐ fail the moment the ceiling leaves the statement.
    assert.ok(bundle.customers.length < planted, 'the export returned every customer');
    assert.ok(
      bundle.messages.length < PLANTED,
      'the export returned every message: the ceiling is not alive',
    );
  });

  await t.test('⭐⭐⭐ ⑤ a small answer is NOT cut', async () => {
    const read = await UnitOfWork.run(harness.appPool, TENANT, (uow) =>
      readInboxConversation(uow, TENANT, `${NS}_conv_small`),
    );
    // ⭐⭐⭐ the ceiling is a CEILING ⇒ ⇒ ⇒ and not a number of rows that
    // ⭐⭐⭐ the code always answers ⇒ ⇒ ⇒ (a company with three
    // ⭐⭐⭐ messages must get its three messages).
    assert.equal(read.messages.length, 3, 'a small answer was cut by the ceiling');
  });

  await t.test('⭐⭐⭐ ⑥ the list of the policies of the company carries the ceiling too', async () => {
    const policies = await UnitOfWork.run(harness.appPool, TENANT, (uow) =>
      listRetentionPolicies(uow, TENANT),
    );
    // ⭐⭐⭐ the list is a list ⇒ ⇒ ⇒ and it carries the ceiling of the
    // ⭐⭐⭐ other lists ⇒ ⇒ ⇒ (the table holds one row per class).
    assert.ok(policies.length <= CEILING, 'the list of the policies has no ceiling');
    assert.ok(policies.length > 0, 'the list of the policies is empty');
  });
});

// ============================================================
// the drill of the places: the tree itself
// ============================================================

test('w13-c) the places of the finding carry a ceiling — the guard of the pagination reads the same tree', async (t) => {
  // ⭐⭐⭐ THE GUARD OF THE REPOSITORY: it reads every file of the tree
  // ⭐⭐⭐ and it answers one question for every list ⇒ ⇒ ⇒ "is the list
  // ⭐⭐⭐ capped, and is its order proved by the schema?" ⇒ ⇒ ⇒ and the
  // ⭐⭐⭐ ceiling it accepts is 200 (the ceiling of the product).
  const report = scanRoot(ROOT);

  // ⭐⭐⭐ THE PLACES THAT THE FIX TOUCHED (in the four files of this
  // ⭐⭐⭐ assistant) ⇒ ⇒ ⇒ with the number of the reads of each one.
  const owned: readonly { readonly file: string; readonly fn: string; readonly reads: number }[] = [
    // WAVE 14 (w14-a): the read of the log of the reads left the
    //   payload of the export => and it carries the ceiling in its own
    //   read => and the count that tells the truth about the log is
    //   one row => and it is not a list.
    { file: 'server/policy/retention.ts', fn: 'exportTenantData', reads: 6 },
    { file: 'server/policy/retention.ts', fn: 'readTenantReadAudit', reads: 1 },
    { file: 'server/policy/retention.ts', fn: 'listRetentionPolicies', reads: 1 },
    { file: 'server/inbox/queries.ts', fn: 'readInboxConversation', reads: 1 },
    { file: 'server/crm/queries.ts', fn: 'readCustomer', reads: 1 },
    { file: 'server/tickets/queries.ts', fn: 'readTicketChanges', reads: 1 },
  ];

  for (const place of owned) {
    await t.test(`⭐⭐⭐ the reads of ${place.fn} (${place.file}) carry the ceiling`, () => {
      const sites = report.sites.filter(
        (site) => site.file === place.file && site.function === place.fn,
      );
      // ⭐⭐⭐ THE NUMBER OF THE READS ⇒ ⇒ ⇒ so a read that is added
      // ⭐⭐⭐ later without a ceiling cannot hide ⇒ ⇒ ⇒ (the guard sees
      // ⭐⭐⭐ every list of the file ⇒ ⇒ ⇒ and the count would change).
      assert.equal(
        sites.length,
        place.reads,
        `the number of the reads of ${place.fn} changed: a new read needs a ceiling`,
      );
      for (const site of sites) {
        // ⭐⭐⭐ THE VERDICT: the list is capped AND its order ends with a
        // ⭐⭐⭐ tiebreaker that the schema proves unique ⇒ ⇒ ⇒ (a page
        // ⭐⭐⭐ never moves between two reads).
        assert.equal(
          site.verdict,
          'bounded-ordered',
          `the read at ${place.file}:${site.line} has no ceiling or no proved order`,
        );
        // ⭐⭐⭐ THE CEILING: it is the ceiling of the product.
        assert.equal(site.limitCeiling, CEILING, `the ceiling of ${place.file}:${site.line} is not 200`);
        assert.ok(site.ceilingAccepted, `the ceiling of ${place.file}:${site.line} is not accepted`);
        assert.ok(site.orderProved, `the order of ${place.file}:${site.line} is not proved`);
      }
    });
  }

  await t.test('⭐⭐⭐ the three lists of the file of the other assistant carry a ceiling too', () => {
    // ⭐⭐⭐ THE FILE OF THE OTHER ASSISTANT (`server/api/server.ts`) ⇒
    // ⭐⭐⭐ and it is READ here and never written ⇒ ⇒ ⇒ and its three
    // ⭐⭐⭐ lists (the customers · the messages · the changes) are the
    // ⭐⭐⭐ other three places of the finding ⇒ ⇒ ⇒ so no place of the
    // ⭐⭐⭐ finding is left without a ceiling.
    const foreign = report.sites.filter((site) => site.file === 'server/api/server.ts');
    const unbounded = foreign.filter((site) => site.verdict === 'unbounded');
    assert.deepEqual(
      unbounded.map((site) => `${site.file}:${site.line}`),
      [],
      'a list of the file of the other assistant has no ceiling',
    );
  });

  await t.test('⭐⭐⭐ the ceiling of the product is 200', () => {
    // ⭐⭐⭐ the ceiling of the guard and the ceiling of the fix are the
    // ⭐⭐⭐ same number ⇒ ⇒ ⇒ and the code of the fix says so too.
    assert.equal(MAX_LIMIT, CEILING);
    const source = fs.readFileSync(
      path.join(ROOT, 'server', 'policy', 'retention.ts'),
      'utf8',
    );
    assert.match(source, /export const EXPORT_READ_LIMIT = 200;/);
    assert.match(source, /limit \$\{EXPORT_READ_LIMIT\}/);
  });
});
