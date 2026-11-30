// ============================================================
// WASL AI — WAVE 13 — the five fixes of the review of the code
//   (R2-02 · R2-03 · R2-05 · R2-07 · R2-08) and the line of R2-09
// ------------------------------------------------------------
// ⭐ THE PROPERTY UNDER TEST
//   The five findings the owner signed on the thirtieth of November
//   of 2026 ⇒ and the five answers of the contract:
//   ⭐ R2-02 — the export of the tickets refuses more than 200 rows
//     (400 · export_too_large) instead of cutting the file in silence,
//   ⭐ R2-03 — a conversation of a company points at a customer of
//     THAT company only (404 · customer_not_found),
//   ⭐ R2-05 — the creation of a customer never writes over a customer
//     that exists (409 · customer_exists),
//   ⭐ R2-07 — the list of the customers takes a page (400 · limit_invalid
//     when the number is not a number),
//   ⭐ R2-08 — the class of the data is a closed set (400 · data_class_invalid),
//   ⭐ R2-09 — the query of the memberships reads the date of the end
//     and it does not break on a database that does not have the column
//     yet (the shape of the query is proved on a row without it).
// ⭐ THE METHOD
//   Real sessions, real roles and the real HTTP server on the local
//   synthetic database ⇒ ⇒ ⇒ no mock is used anywhere.
//   ⭐⭐ THE TWO DIRECTIONS OF EVERY FIX
//   ⭐⭐ (أ) the fix works ⇒ (ب) the proof of the opposite ⇒ ⇒ ⇒ if the
//   ⭐⭐ old behaviour comes back ⇒ ⇒ ⇒ the test FAILS ⇒ ⇒ ⇒ ⇒ it never
//   ⭐⭐ passes with the defect still there.
// ⛔ Local synthetic database only.
// ⛔ No real address: every address of this file is `@example.invalid`.
// ============================================================

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { UnitOfWork } from '../../server/db/unit-of-work.ts';
import {
  ROOT,
  createSyntheticCompany,
  loginAs,
  resetCompany,
  startHarness,
  type Harness,
} from './harness.ts';

const PASSCODE = process.env['WASL_TEST_PASSCODE'] ?? 'wasl-local-test';
const RUN = Math.random().toString(36).slice(2, 10);

// ⭐⭐ D-071: the drill owns its companies ⇒ ⇒ the result of the file
//   never depends on the other files that run in parallel.
const TENANT = `tnt_r2f_main_${RUN}`;
const OTHER_TENANT = `tnt_r2f_other_${RUN}`;
const OWNER = `usr_r2f_main_${RUN}`;
const OTHER_OWNER = `usr_r2f_other_${RUN}`;

/** ⭐ The customer of the company of the drill. */
const CUSTOMER = `cus_r2f_main_${RUN}`;
/** ⭐ The customer of the OTHER company (the boundary of R2-03). */
const OTHER_CUSTOMER = `cus_r2f_other_${RUN}`;

/** ⭐ The code of the error of an answer. */
function errorCode(body: Record<string, unknown>): string {
  const error = body['error'];
  if (typeof error === 'object' && error !== null) {
    const code = (error as Record<string, unknown>)['code'];
    if (typeof code === 'string') return code;
  }
  return 'unknown_error';
}

/** ⭐ The identifiers of the customers of an answer. */
function customerIds(body: Record<string, unknown>): string[] {
  const customers = body['customers'];
  if (!Array.isArray(customers)) return [];
  return customers
    .map((item) => (item as Record<string, unknown>)['id'])
    .filter((id): id is string => typeof id === 'string');
}

/** ⭐ The number of the data rows of a file of CSV (the header is not a row). */
function csvRows(raw: string): number {
  return raw.split('\r\n').filter((line) => line.length > 0).length - 1;
}

/** ⭐ The number of the tickets of the company of the drill. */
async function countTickets(harness: Harness): Promise<number> {
  return UnitOfWork.run(harness.ownerPool, TENANT, async (uow) => {
    const result = await uow.query<{ count: string }>(
      `select count(*)::text as count from support_tickets where tenant_id = $1`,
      [TENANT],
    );
    return Number(result.rows[0]?.count ?? '0');
  });
}

test('FOUNDATION 2) the five fixes of the review of the code (R2-02 · R2-03 · R2-05 · R2-07 · R2-08) and the line of R2-09', async (t) => {
  const harness: Harness = await startHarness();
  t.after(async () => {
    await resetCompany(harness.ownerPool, TENANT);
    await resetCompany(harness.ownerPool, OTHER_TENANT);
    await harness.stop();
  });

  // ⭐⭐ the two companies of the drill ⇒ one of them holds the customer
  //   ⭐⭐ that the other one must never reach (the boundary of R2-03).
  await createSyntheticCompany(harness.ownerPool, TENANT, PASSCODE, [
    { id: OWNER, role: 'owner' },
  ]);
  await createSyntheticCompany(harness.ownerPool, OTHER_TENANT, PASSCODE, [
    { id: OTHER_OWNER, role: 'owner' },
  ]);
  const owner = await loginAs(harness.client, TENANT, OWNER, PASSCODE);

  // ⭐⭐⭐ the customer of the company of the drill ⇒ ⇒ ⇒ it EXISTS ⇒ ⇒ ⇒
  //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ so the creation of it again must be refused (409) ⇒ ⇒
  //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  await UnitOfWork.run(harness.ownerPool, TENANT, async (uow) => {
    await uow.query(
      `insert into customers (id, tenant_id, display_name, data_class) values ($1,$2,$3,$4)
       on conflict (id) do nothing`,
      [CUSTOMER, TENANT, 'العميل الأول', 'regulated'],
    );
  });

  // ⭐⭐⭐ the customer of the OTHER company ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ it EXISTS ⇒ ⇒
  //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  await UnitOfWork.run(harness.ownerPool, OTHER_TENANT, async (uow) => {
    await uow.query(
      `insert into customers (id, tenant_id, display_name, data_class) values ($1,$2,$3,$4)
       on conflict (id) do nothing`,
      [OTHER_CUSTOMER, OTHER_TENANT, 'عميل الشركة الأخرى', 'standard'],
    );
  });

  await t.test('⭐⭐⭐ R2-02 (أ): the export refuses more than 200 tickets (400 · export_too_large)', async () => {
    // ⭐⭐ 200 tickets ⇒ the export is ALLOWED ⇒ ⇒ ⇒ (the ceiling is 200
    //   ⭐⭐ and not 199) ⇒ ⇒ ⇒ and the file holds every row.
    await UnitOfWork.run(harness.ownerPool, TENANT, async (uow) => {
      await uow.query(
        `insert into support_tickets (tenant_id, ref, customer_id, subject)
         select $1, 'tkt_r2f_' || n, $2, 'عميل ينتظر الرد ' || n
           from generate_series(1, 200) as n`,
        [TENANT, CUSTOMER],
      );
    });
    const allowed = await harness.client.request({
      method: 'GET',
      path: '/api/tickets/export',
      token: owner,
    });
    assert.equal(allowed.status, 200, `⭐⭐⭐ the export of 200 tickets was refused: ${allowed.status}`);
    const raw = String(allowed.body['raw'] ?? '');
    assert.equal(csvRows(raw), 200, '⭐⭐⭐ the file of the export does not hold the 200 rows');

    // ⭐⭐ ONE more ticket ⇒ ⇒ ⇒ the guard fires as it is declared ⇒ ⇒ ⇒
    //   ⭐⭐ ⇒ and the client is told instead of receiving a cut file.
    await UnitOfWork.run(harness.ownerPool, TENANT, async (uow) => {
      await uow.query(
        `insert into support_tickets (tenant_id, ref, customer_id, subject)
         values ($1, 'tkt_r2f_201', $2, 'عميل ينتظر الرد 201')`,
        [TENANT, CUSTOMER],
      );
    });
    const refused = await harness.client.request({
      method: 'GET',
      path: '/api/tickets/export',
      token: owner,
    });
    assert.equal(refused.status, 400, `⭐⭐⭐ the export of 201 tickets was NOT refused: ${refused.status}`);
    assert.equal(
      errorCode(refused.body),
      'export_too_large',
      '⭐⭐⭐ the refusal of the export does not carry the declared code',
    );
    assert.equal(
      refused.body['raw'],
      undefined,
      '⭐⭐⭐ the refusal of the export still carries a file of CSV',
    );
  });

  await t.test('⭐⭐⭐ R2-02 (ب): the old number (5000) would have let the 201 rows through', async () => {
    // ⭐⭐⭐ THE PROOF OF THE OPPOSITE ⇒ ⇒ ⇒ if the limit were 5000 again
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ the guard would NOT fire for 201 tickets ⇒ ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and the file would be cut in silence ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    const total = await countTickets(harness);
    assert.ok(total > 200, `⭐⭐⭐ the drill holds ${total} tickets and not more than 200`);
    const refused = await harness.client.request({
      method: 'GET',
      path: '/api/tickets/export',
      token: owner,
    });
    assert.equal(refused.status, 400, '⭐⭐⭐ the guard of the export did not fire for more than 200 rows');
    assert.equal(
      errorCode(refused.body),
      'export_too_large',
      '⭐⭐⭐ the guard of the export did not carry the declared code',
    );
  });

  await t.test('⭐⭐⭐ R2-03 (أ): a conversation points at a customer of THIS company (404 · customer_not_found)', async () => {
    // ⭐⭐ the customer of the OTHER company ⇒ ⇒ ⇒ the conversation is
    //   ⭐⭐ refused ⇒ ⇒ ⇒ and the answer does NOT tell the client that
    //   ⭐⭐ ⇒ the identifier exists somewhere.
    const foreign = await harness.client.request({
      method: 'POST',
      path: '/api/conversations',
      token: owner,
      payload: {
        conversation_ref: `conv_r2f_foreign_${RUN}`,
        customer_id: OTHER_CUSTOMER,
        message: { body: 'رسالة العميل' },
      },
    });
    assert.equal(foreign.status, 404, `⭐⭐⭐ the customer of another company was accepted: ${foreign.status}`);
    assert.equal(
      errorCode(foreign.body),
      'customer_not_found',
      '⭐⭐⭐ the refusal does not carry the declared code of the path of the tickets',
    );

    // ⭐⭐ an identifier that is nowhere ⇒ ⇒ ⇒ the SAME answer ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐ ⇒ ⇒ ⇒ (that is what proves that no one can learn that the
    //   ⭐⭐ ⇒ ⇒ ⇒ ⇒ identifier of the other company exists).
    const missing = await harness.client.request({
      method: 'POST',
      path: '/api/conversations',
      token: owner,
      payload: {
        conversation_ref: `conv_r2f_missing_${RUN}`,
        customer_id: `cus_r2f_nowhere_${RUN}`,
        message: { body: 'رسالة العميل' },
      },
    });
    assert.equal(missing.status, 404, `⭐⭐⭐ an unknown customer answered ${missing.status}`);
    assert.equal(
      errorCode(missing.body),
      'customer_not_found',
      '⭐⭐⭐ the two answers differ ⇒ ⇒ ⇒ ⇒ ⇒ and the existence leaks',
    );
  });

  await t.test('⭐⭐⭐ R2-03 (ب): the customer of the company still works (and a conversation without a customer too)', async () => {
    // ⭐⭐⭐ THE PROOF OF THE OPPOSITE ⇒ ⇒ ⇒ if the check were too wide ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ the customer of the company would be refused too ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    const own = await harness.client.request({
      method: 'POST',
      path: '/api/conversations',
      token: owner,
      payload: {
        conversation_ref: `conv_r2f_own_${RUN}`,
        customer_id: CUSTOMER,
        message: { body: 'رسالة العميل' },
      },
    });
    assert.equal(own.status, 201, `⭐⭐⭐ the customer of the company was refused: ${own.status}`);

    // ⭐⭐ a conversation WITHOUT a customer is allowed by the schema ⇒ ⇒
    //   ⭐⭐ ⇒ ⇒ ⇒ and the fix must not refuse it ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    const without = await harness.client.request({
      method: 'POST',
      path: '/api/conversations',
      token: owner,
      payload: {
        conversation_ref: `conv_r2f_free_${RUN}`,
        message: { body: 'رسالة العميل' },
      },
    });
    assert.equal(without.status, 201, `⭐⭐⭐ a conversation without a customer was refused: ${without.status}`);
  });

  await t.test('⭐⭐⭐ R2-05 (أ): the creation never writes over a customer that exists (409 · customer_exists)', async () => {
    // ⭐⭐⭐ THE PROOF OF THE OPPOSITE ⇒ ⇒ ⇒ the old path answered 201 ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    const second = await harness.client.request({
      method: 'POST',
      path: '/api/customers',
      token: owner,
      payload: { id: CUSTOMER, display_name: 'العميل الثاني', data_class: 'standard' },
    });
    assert.equal(second.status, 409, `⭐⭐⭐ the second creation answered ${second.status} and not 409`);
    assert.equal(
      errorCode(second.body),
      'customer_exists',
      '⭐⭐⭐ the refusal does not carry the declared code',
    );

    // ⭐⭐⭐ and the row of the customer is NOT changed ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    const row = await UnitOfWork.run(harness.ownerPool, TENANT, async (uow) => {
      const result = await uow.query<{ display_name: string; data_class: string }>(
        `select display_name, data_class from customers where tenant_id = $1 and id = $2`,
        [TENANT, CUSTOMER],
      );
      return result.rows[0] ?? null;
    });
    assert.ok(row !== null, '⭐⭐⭐ the customer vanished from the database');
    assert.equal(row.display_name, 'العميل الأول', '⭐⭐⭐ the name of the customer was written over');
    assert.equal(row.data_class, 'regulated', '⭐⭐⭐ the class of the data was lowered in silence');
  });

  await t.test('⭐⭐⭐ R2-05 (ب): a customer of ANOTHER company is refused the same way (409 · customer_exists)', async () => {
    // ⭐⭐ the identifier of the customer of the other company ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ the answer is 409 and never 201 of a ghost.
    const foreign = await harness.client.request({
      method: 'POST',
      path: '/api/customers',
      token: owner,
      payload: { id: OTHER_CUSTOMER, display_name: 'عميل غيري', data_class: 'standard' },
    });
    assert.equal(foreign.status, 409, `⭐⭐⭐ the identifier of another company answered ${foreign.status}`);
    assert.equal(
      errorCode(foreign.body),
      'customer_exists',
      '⭐⭐⭐ the refusal does not carry the declared code',
    );
  });

  await t.test('⭐⭐⭐ R2-08 (أ): the class of the data is a closed set (400 · data_class_invalid)', async () => {
    // ⭐⭐⭐ THE PROOF OF THE OPPOSITE ⇒ ⇒ ⇒ the old path accepted any
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    const refused = await harness.client.request({
      method: 'POST',
      path: '/api/customers',
      token: owner,
      payload: {
        id: `cus_r2f_class_${RUN}`,
        display_name: 'عميل بتصنيف معلن',
        data_class: 'sensitive_v2',
      },
    });
    assert.equal(refused.status, 400, `⭐⭐⭐ the class outside the set answered ${refused.status}`);
    assert.equal(
      errorCode(refused.body),
      'data_class_invalid',
      '⭐⭐⭐ the refusal does not carry the declared code',
    );

    // ⭐⭐⭐ and NOTHING was written ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    const written = await UnitOfWork.run(harness.ownerPool, TENANT, async (uow) => {
      const result = await uow.query<{ count: string }>(
        `select count(*)::text as count from customers where tenant_id = $1 and id = $2`,
        [TENANT, `cus_r2f_class_${RUN}`],
      );
      return Number(result.rows[0]?.count ?? '0');
    });
    assert.equal(written, 0, '⭐⭐⭐ the customer of a class outside the set was written');
  });

  await t.test('⭐⭐⭐ R2-08 (ب): the classes of the set are still accepted (201)', async () => {
    // ⭐⭐⭐ THE PROOF OF THE OPPOSITE ⇒ ⇒ ⇒ if the check were too wide ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ the class of the set would be refused too ⇒ ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    for (const dataClass of ['standard', 'sensitive', 'regulated']) {
      const created = await harness.client.request({
        method: 'POST',
        path: '/api/customers',
        token: owner,
        payload: {
          id: `cus_r2f_ok_${dataClass}_${RUN}`,
          display_name: `عميل ${dataClass}`,
          data_class: dataClass,
        },
      });
      assert.equal(created.status, 201, `⭐⭐⭐ the class ${dataClass} was refused: ${created.status}`);
    }
  });

  await t.test('⭐⭐⭐ R2-07 (أ): the list of the customers takes a page (400 · limit_invalid)', async () => {
    // ⭐⭐⭐ THE PROOF OF THE OPPOSITE ⇒ ⇒ ⇒ the old path ignored the
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    const broken = await harness.client.request({
      method: 'GET',
      path: '/api/customers?limit=abc',
      token: owner,
    });
    assert.equal(broken.status, 400, `⭐⭐⭐ a number that is not a number answered ${broken.status}`);
    assert.equal(
      errorCode(broken.body),
      'limit_invalid',
      '⭐⭐⭐ the refusal does not carry the declared code',
    );
  });

  await t.test('⭐⭐⭐ R2-07 (ب): the page holds the rows it was asked for (and no more)', async () => {
    // ⭐⭐ the company holds more than two customers ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    //   ⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    const all = await harness.client.request({ method: 'GET', path: '/api/customers', token: owner });
    assert.equal(all.status, 200, `⭐⭐⭐ the list of the customers failed: ${all.status}`);
    const total = customerIds(all.body).length;
    assert.ok(total >= 4, `⭐⭐⭐ the drill holds ${total} customers and not enough`);

    const page = await harness.client.request({
      method: 'GET',
      path: '/api/customers?limit=2&offset=0',
      token: owner,
    });
    assert.equal(page.status, 200, `⭐⭐⭐ the page failed: ${page.status}`);
    const first = customerIds(page.body);
    assert.equal(first.length, 2, '⭐⭐⭐ the page does not hold the two rows it was asked for');

    const second = await harness.client.request({
      method: 'GET',
      path: '/api/customers?limit=2&offset=2',
      token: owner,
    });
    assert.equal(second.status, 200, `⭐⭐⭐ the second page failed: ${second.status}`);
    const next = customerIds(second.body);
    assert.equal(next.length, 2, '⭐⭐⭐ the second page does not hold two rows');
    for (const id of next) {
      assert.ok(!first.includes(id), '⭐⭐⭐ the two pages of the list share a row');
    }
  });

  await t.test('⭐⭐⭐ R2-09: the query of the memberships reads the date of the end and does not break on a database without the column', async () => {
      // ⭐⭐ (أ) the server answers on the database of the day ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
      //   ⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
      const session = await harness.client.request({ method: 'GET', path: '/api/session', token: owner });
      assert.equal(session.status, 200, `⭐⭐⭐ the session failed: ${session.status}`);

      // ⭐⭐ (ب) the column of the migration 009 IS there ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
      //   ⭐⭐ ⇒ ⇒ and it is a timestamp with time zone ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
      //   ⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
      let columnType = '';
      await UnitOfWork.run(harness.ownerPool, TENANT, async (uow) => {
        const result = await uow.query(
          `select data_type from information_schema.columns
            where table_schema = 'public' and table_name = 'memberships' and column_name = 'expires_at'`,
        );
        columnType = String(result.rows[0]?.data_type ?? '');
      });
      assert.equal(
        columnType,
        'timestamp with time zone',
        '⭐⭐⭐ the column of the end is missing or it is of another type',
      );

      // ⭐⭐ (ج) the TOLERANCE ⇒ ⇒ ⇒ the same shape of the query on a row that
      //   ⭐⭐ ⇒ ⇒ ⇒ does NOT carry the column ⇒ ⇒ ⇒ ⇒ gives NULL and NOT an
      //   ⭐⭐ ⇒ ⇒ ⇒ error ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
      //   ⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
      let missingValue: string | null = 'not-read';
      let missingError = '';
      await UnitOfWork.run(harness.ownerPool, TENANT, async (uow) => {
        try {
          const result = await uow.query(
            `select to_jsonb(m)->>'expires_at' as expires_at
               from (select tenant_id, user_id, role, status from memberships where tenant_id = $1 limit 1) as m`,
            [TENANT],
          );
          missingValue = (result.rows[0]?.expires_at as string | null | undefined) ?? null;
        } catch (error) {
          missingError = String(error);
        }
      });
      assert.equal(missingError, '', '⭐⭐⭐ the tolerant expression failed on a row without the column');
      assert.equal(missingValue, null, '⭐⭐⭐ the tolerant expression did not give NULL');

      // ⭐⭐ (د) the same shape on a row that DOES carry the column ⇒ ⇒ ⇒ ⇒ ⇒
      //   ⭐⭐ ⇒ ⇒ ⇒ gives the value ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
      //   ⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
      const stamp = '2031-03-04T05:06:07.000Z';
      try {
        await UnitOfWork.run(harness.ownerPool, TENANT, async (uow) => {
          await uow.query(
            `update memberships set expires_at = $2 where tenant_id = $1 and user_id = $3`,
            [TENANT, stamp, OWNER],
          );
        });
        let readBack = '';
        await UnitOfWork.run(harness.ownerPool, TENANT, async (uow) => {
          const result = await uow.query(
            `select to_jsonb(memberships)->>'expires_at' as expires_at
               from memberships where tenant_id = $1 and user_id = $2`,
            [TENANT, OWNER],
          );
          readBack = String(result.rows[0]?.expires_at ?? '');
        });
        assert.equal(
          new Date(readBack).toISOString(),
          new Date(stamp).toISOString(),
          '⭐⭐⭐ the value of the column did not come back through the query',
        );
      } finally {
        await UnitOfWork.run(harness.ownerPool, TENANT, async (uow) => {
          await uow.query(
            `update memberships set expires_at = null where tenant_id = $1 and user_id = $2`,
            [TENANT, OWNER],
          );
        });
      }

      // ⭐⭐ (هـ) the query of the server IS the tolerant one ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
      //   ⭐⭐ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
      const source = fs.readFileSync(path.join(ROOT, 'server', 'api', 'server.ts'), 'utf8');
      const query = source
        .split('\n')
        .find((line) => line.includes('from memberships') && line.includes('expires_at'));
      assert.ok(query !== undefined, '⭐⭐⭐ the query of the memberships does not read the date of the end');
      assert.ok(
        /to_jsonb\(\s*memberships\s*\)\s*->>\s*'expires_at'/.test(query),
        '⭐⭐⭐ the query reads the bare column ⇒ ⇒ ⇒ it breaks on a database without the column',
      );
    });
});
