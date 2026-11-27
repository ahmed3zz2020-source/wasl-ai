// ============================================================
// WASL AI — WAVE 5 · TASK 1 (w5-1) — the tenant scope of the SQL
// ============================================================
// ⭐⭐⭐ WHAT THIS TEST IS
//   ⭐⭐⭐ The wave 4 fixed the scope of the ROLE in the read paths
//     (R2-01). ⭐⭐⭐ This file is the layer BELOW: ⭐⭐⭐ is every
//     statement of the product restricted to the tenant of the
//     session?
//   ⭐⭐⭐ TWO TENANTS, ONE PROOF: ⭐⭐⭐ the routes of the first
//     tenant never read a row of the second one ⇒ ⭐⭐⭐ and every
//     statement that the product issues against a tenant table
//     carries the tenant of the session as a parameter ⇒ ⭐⭐⭐ (the
//     row level security is the SECOND wall ⇒ ⭐⭐⭐ the first wall
//     is the predicate of the statement).
//   ⭐⭐⭐ The file owns its two companies (M-82): ⭐⭐⭐ no other file
//     can touch its rows.
// ⛔ It needs the database ⇒ ⭐⭐⭐ the supervisor runs it, never
//   the assistant that wrote it.
// ============================================================

import assert from 'node:assert/strict';
import test from 'node:test';

import { UnitOfWork } from '../../server/db/unit-of-work.ts';
import type { PgPool } from '../../server/db/pool.ts';
import {
  createSyntheticCompany,
  loginAs,
  resetCompany,
  startHarness,
  type Harness,
} from './harness.ts';

const PASSCODE = 'wasl-local-test';
const RUN = `w51_${process.pid}_${Date.now().toString(36)}`;
const TENANT = 'tnt_w51_scope';
const OTHER_TENANT = 'tnt_w51_scope_other';

const OWNER = 'usr_w51_owner';
const AGENT = 'usr_w51_agent';
const OTHER_OWNER = 'usr_w51_other_owner';

const CUSTOMER = 'cus_w51_scope';
const CONVERSATION = 'conv_w51_scope';
const TICKET = 'tkt_w51_scope';
const OTHER_CUSTOMER = 'cus_w51_scope_other';
const OTHER_CONVERSATION = 'conv_w51_scope_other';
const OTHER_TICKET = 'tkt_w51_scope_other';

/** ⭐⭐⭐ The secret of the SECOND tenant ⇒ ⭐⭐⭐ it must never travel. */
const SECRET = `SECRET-OTHER-TENANT-${RUN}`;
const FIRST_BODY = `رسالة المستأجر الأول ${RUN}`;

// ============================================================
// ⭐⭐⭐ The recorder: the SQL that the PRODUCT really issues.
// ============================================================

interface Recorded {
  readonly sql: string;
  readonly values: readonly unknown[];
}

/**
 * ⭐⭐⭐ The tables of the audited modules (the CRM · the inbox · the
 * ⭐⭐⭐ tickets) ⇒ ⭐⭐⭐ every statement of the product that touches
 * ⭐⭐⭐ one of them must carry the tenant of the session.
 */
const AUDITED_TABLES = [
  'customers',
  'conversations',
  'messages',
  'support_tickets',
  'support_ticket_changes',
  'read_audit_events',
  'memberships',
] as const;

function touchesAuditedTable(sql: string): boolean {
  const low = sql.toLowerCase();
  return AUDITED_TABLES.some((table) =>
    new RegExp(`\\b(?:from|join|into|update)\\s+${table}\\b`).test(low),
  );
}

/**
 * ⭐⭐⭐ IS THIS THE STATEMENT OF THE AUTHENTICATION?
 *   ⭐⭐ the lookup of the session BY ITS CREDENTIAL (`token_hash`) is the
 *   ⭐⭐ one statement of the product that CANNOT bind the tenant of the
 *   ⭐⭐ session ⇒ ⇒ ⇒ the tenant is not known yet ⇒ ⇒ ⇒ it comes FROM
 *   ⭐⭐ that row ⇒ ⇒ ⇒ and the lookup joins the memberships table ⇒ ⇒ ⇒
 *   ⭐⭐ so the guard of the modules would accuse it ⇒ ⇒ ⇒ ⇒ a false
 *   ⭐⭐ accusation that has nothing to do with the isolation.
 *   ⭐⭐⭐ THE ISOLATION OF THAT LOOKUP IS NOT LOST: the verification of the
 *   ⭐⭐ session compares the tenant OF THE ROW with the tenant of the
 *   ⭐⭐ request ⇒ ⇒ ⇒ and the row level security hides the rows of the
 *   ⭐⭐ other tenants ⇒ ⇒ ⇒ ⇒ (the rule of W5-8).
 */
function isAuthenticationStatement(sql: string): boolean {
  return /\bfrom\s+sessions\b/i.test(sql) && /\btoken_hash\b/i.test(sql);
}

// ============================================================
// ⭐⭐⭐ The fixture of the two companies.
// ============================================================

interface Row {
  readonly [key: string]: unknown;
}

function rowsOf(body: unknown, key: string): Row[] {
  const container = body as Record<string, unknown> | null;
  const value = container ? container[key] : undefined;
  return Array.isArray(value) ? (value as Row[]) : [];
}

/** ⭐⭐⭐ One customer, one conversation, one message and one ticket. */
async function seedCompany(
  pool: PgPool,
  tenantId: string,
  customerId: string,
  conversationRef: string,
  ticketRef: string,
  body: string,
  assigneeActorId: string,
): Promise<void> {
  await UnitOfWork.run(pool, tenantId, async (uow) => {
    await uow.query(
      `insert into customers (id, tenant_id, display_name, data_class)
       values ($1,$2,$3,'standard') on conflict (id) do nothing`,
      [customerId, tenantId, `عميل ${customerId}`],
    );
    await uow.query(
      `insert into conversations (tenant_id, ref, customer_id, state, version, updated_at)
       values ($1,$2,$3,'open',1, now()) on conflict (tenant_id, ref) do nothing`,
      [tenantId, conversationRef, customerId],
    );
    await uow.query(
      `update conversations set assignee_actor_id = $3 where tenant_id = $1 and ref = $2`,
      [tenantId, conversationRef, assigneeActorId],
    );
    await uow.query(
      `insert into messages (message_ref, tenant_id, conversation_ref, channel, direction, sender,
                             recipient, body, occurred_at, locale, attributes, stored_at)
       values ($1,$2,$3,'web','inbound','customer@example.invalid','agent@example.invalid',$4,
               now(), 'ar', '{}'::jsonb, now())`,
      [`msg_${conversationRef}_${RUN}`, tenantId, conversationRef, body],
    );
    await uow.query(
      `insert into support_tickets
         (tenant_id, ref, customer_id, subject, description, state, priority, assignee_actor_id, version)
       values ($1,$2,$3,$4,$5,'open','normal',$6,1)`,
      [tenantId, ticketRef, customerId, `تذكرة ${ticketRef}`, body, assigneeActorId],
    );
  });
}

// ============================================================
// ⭐⭐⭐ THE PROOF
// ============================================================

test('WAVE 5 · 1) the routes of a tenant never read the rows of another tenant', async (t) => {
  const harness: Harness = await startHarness();
  t.after(async () => {
    await resetCompany(harness.ownerPool, TENANT);
    await resetCompany(harness.ownerPool, OTHER_TENANT);
    await harness.stop();
  });

  await resetCompany(harness.ownerPool, TENANT);
  await resetCompany(harness.ownerPool, OTHER_TENANT);

  await createSyntheticCompany(harness.ownerPool, TENANT, PASSCODE, [
    { id: OWNER, role: 'owner' },
    { id: AGENT, role: 'agent' },
  ]);
  await createSyntheticCompany(harness.ownerPool, OTHER_TENANT, PASSCODE, [
    { id: OTHER_OWNER, role: 'owner' },
  ]);

  await seedCompany(
    harness.ownerPool,
    TENANT,
    CUSTOMER,
    CONVERSATION,
    TICKET,
    FIRST_BODY,
    AGENT,
  );
  await seedCompany(
    harness.ownerPool,
    OTHER_TENANT,
    OTHER_CUSTOMER,
    OTHER_CONVERSATION,
    OTHER_TICKET,
    SECRET,
    OTHER_OWNER,
  );

  const owner = await loginAs(harness.client, TENANT, OWNER, PASSCODE);
  const agent = await loginAs(harness.client, TENANT, AGENT, PASSCODE);
  const otherOwner = await loginAs(harness.client, OTHER_TENANT, OTHER_OWNER, PASSCODE);
  assert.ok(owner && agent && otherOwner, '⭐⭐⭐ the three employees did not sign in');

  await t.test('⭐⭐⭐ the CRM of the first tenant does not carry the customer of the second', async () => {
    const answer = await harness.client.request({
      method: 'GET',
      path: '/api/crm/customers?limit=200',
      token: owner,
    });
    assert.equal(answer.status, 200, `⭐⭐⭐ the list of the customers failed: ${answer.status}`);
    const rows = rowsOf(answer.body, 'customers');
    const ids = rows.map((row) => String(row['id']));
    assert.ok(ids.includes(CUSTOMER), `⭐⭐⭐ the customer of the tenant is missing: ${ids.join(',')}`);
    assert.ok(
      !ids.includes(OTHER_CUSTOMER),
      `⭐⭐⭐ LEAK: the list of the CRM carries the customer of another tenant: ${ids.join(',')}`,
    );
    assert.ok(
      !JSON.stringify(answer.body).includes(SECRET),
      '⭐⭐⭐ LEAK: the list of the CRM carries the secret of another tenant',
    );
  });

  await t.test('⭐⭐⭐ the profile of the customer of the second tenant is a 404', async () => {
    const answer = await harness.client.request({
      method: 'GET',
      path: `/api/crm/customers/${OTHER_CUSTOMER}`,
      token: owner,
    });
    assert.equal(answer.status, 404, `⭐⭐⭐ the customer of another tenant was read: ${answer.status}`);
    assert.ok(
      !JSON.stringify(answer.body).includes(SECRET),
      '⭐⭐⭐ LEAK: the profile of another tenant carries its secret',
    );
  });

  await t.test('⭐⭐⭐ the inbox of the first tenant does not carry the conversation of the second', async () => {
    const answer = await harness.client.request({
      method: 'GET',
      path: '/api/inbox/conversations?limit=200',
      token: owner,
    });
    assert.equal(answer.status, 200, `⭐⭐⭐ the list of the inbox failed: ${answer.status}`);
    const refs = rowsOf(answer.body, 'conversations').map((row) => String(row['ref']));
    assert.ok(refs.includes(CONVERSATION), `⭐⭐⭐ the conversation of the tenant is missing: ${refs.join(',')}`);
    assert.ok(
      !refs.includes(OTHER_CONVERSATION),
      `⭐⭐⭐ LEAK: the inbox carries the conversation of another tenant: ${refs.join(',')}`,
    );
    assert.ok(
      !JSON.stringify(answer.body).includes(SECRET),
      '⭐⭐⭐ LEAK: the inbox carries the secret of another tenant',
    );
  });

  await t.test('⭐⭐⭐ the conversation of the second tenant is a 404', async () => {
    const answer = await harness.client.request({
      method: 'GET',
      path: `/api/inbox/conversations/${OTHER_CONVERSATION}`,
      token: owner,
    });
    assert.equal(answer.status, 404, `⭐⭐⭐ the conversation of another tenant was read: ${answer.status}`);
    assert.ok(
      !JSON.stringify(answer.body).includes(SECRET),
      '⭐⭐⭐ LEAK: the thread of another tenant carries its secret',
    );
  });

  await t.test('⭐⭐⭐ the tickets of the first tenant do not carry the ticket of the second', async () => {
    const answer = await harness.client.request({
      method: 'GET',
      path: '/api/tickets?limit=200',
      token: owner,
    });
    assert.equal(answer.status, 200, `⭐⭐⭐ the list of the tickets failed: ${answer.status}`);
    const refs = rowsOf(answer.body, 'tickets').map((row) => String(row['ref']));
    assert.ok(refs.includes(TICKET), `⭐⭐⭐ the ticket of the tenant is missing: ${refs.join(',')}`);
    assert.ok(
      !refs.includes(OTHER_TICKET),
      `⭐⭐⭐ LEAK: the list of the tickets carries the ticket of another tenant: ${refs.join(',')}`,
    );
    assert.ok(
      !JSON.stringify(answer.body).includes(SECRET),
      '⭐⭐⭐ LEAK: the list of the tickets carries the secret of another tenant',
    );
  });

  await t.test('⭐⭐⭐ the ticket of the second tenant is a 404', async () => {
    const answer = await harness.client.request({
      method: 'GET',
      path: `/api/tickets/${OTHER_TICKET}`,
      token: owner,
    });
    assert.equal(answer.status, 404, `⭐⭐⭐ the ticket of another tenant was read: ${answer.status}`);
    assert.ok(
      !JSON.stringify(answer.body).includes(SECRET),
      '⭐⭐⭐ LEAK: the ticket of another tenant carries its secret',
    );
  });

  await t.test('⭐⭐⭐ the search of the first tenant never finds the secret of the second', async () => {
    const needle = encodeURIComponent(SECRET);
    const crm = await harness.client.request({
      method: 'GET',
      path: `/api/crm/customers?limit=200&q=${needle}`,
      token: owner,
    });
    assert.equal(crm.status, 200, `⭐⭐⭐ the search of the CRM failed: ${crm.status}`);
    assert.equal(
      rowsOf(crm.body, 'customers').length,
      0,
      '⭐⭐⭐ LEAK: the search of the CRM found the customer of another tenant',
    );
    const inbox = await harness.client.request({
      method: 'GET',
      path: `/api/inbox/conversations?q=${needle}`,
      token: owner,
    });
    assert.equal(inbox.status, 200, `⭐⭐⭐ the search of the inbox failed: ${inbox.status}`);
    assert.equal(
      rowsOf(inbox.body, 'conversations').length,
      0,
      '⭐⭐⭐ LEAK: the search of the inbox found the conversation of another tenant',
    );
    const tickets = await harness.client.request({
      method: 'GET',
      path: `/api/tickets?q=${needle}`,
      token: owner,
    });
    assert.equal(tickets.status, 200, `⭐⭐⭐ the search of the tickets failed: ${tickets.status}`);
    assert.equal(
      rowsOf(tickets.body, 'tickets').length,
      0,
      '⭐⭐⭐ LEAK: the search of the tickets found the ticket of another tenant',
    );
  });

  await t.test('⭐⭐⭐ the WRITE of the first tenant never touches the row of the second', async () => {
    const customer = await harness.client.request({
      method: 'PATCH',
      path: `/api/crm/customers/${OTHER_CUSTOMER}`,
      token: owner,
      payload: { version: 1, display_name: 'اسم من المستأجر الأول' },
    });
    assert.equal(customer.status, 404, `⭐⭐⭐ the customer of another tenant was written: ${customer.status}`);
    const ticket = await harness.client.request({
      method: 'PATCH',
      path: `/api/tickets/${OTHER_TICKET}`,
      token: owner,
      payload: { version: 1, subject: 'تذكرة من المستأجر الأول' },
    });
    assert.equal(ticket.status, 404, `⭐⭐⭐ the ticket of another tenant was written: ${ticket.status}`);
    // ⭐⭐⭐ The proof that the rows of the second tenant did not move.
    const rows = await UnitOfWork.run(harness.ownerPool, OTHER_TENANT, async (uow) => {
      const result = await uow.query(
        `select c.display_name, t.subject, t.version
           from customers c
           join support_tickets t on t.tenant_id = c.tenant_id and t.customer_id = c.id
          where c.tenant_id = $1 and c.id = $2`,
        [OTHER_TENANT, OTHER_CUSTOMER],
      );
      return result.rows;
    });
    assert.equal(rows.length, 1, '⭐⭐⭐ the fixture of the second tenant is missing');
    assert.equal(
      String(rows[0]?.['display_name']),
      `عميل ${OTHER_CUSTOMER}`,
      '⭐⭐⭐ LEAK: the customer of another tenant was renamed',
    );
    assert.equal(
      String(rows[0]?.['subject']),
      `تذكرة ${OTHER_TICKET}`,
      '⭐⭐⭐ LEAK: the ticket of another tenant was renamed',
    );
    assert.equal(Number(rows[0]?.['version']), 1, '⭐⭐⭐ LEAK: the ticket of another tenant moved');
  });

  await t.test('⭐⭐⭐ the isolation is SYMMETRIC: the other tenant sees nothing of the first', async () => {
    const crm = await harness.client.request({
      method: 'GET',
      path: '/api/crm/customers?limit=200',
      token: otherOwner,
    });
    assert.equal(crm.status, 200, `⭐⭐⭐ the list of the CRM failed: ${crm.status}`);
    const ids = rowsOf(crm.body, 'customers').map((row) => String(row['id']));
    assert.ok(
      !ids.includes(CUSTOMER),
      `⭐⭐⭐ LEAK: the second tenant sees the customer of the first: ${ids.join(',')}`,
    );
    const inbox = await harness.client.request({
      method: 'GET',
      path: '/api/inbox/conversations?limit=200',
      token: otherOwner,
    });
    assert.equal(inbox.status, 200, `⭐⭐⭐ the list of the inbox failed: ${inbox.status}`);
    const refs = rowsOf(inbox.body, 'conversations').map((row) => String(row['ref']));
    assert.ok(
      !refs.includes(CONVERSATION),
      `⭐⭐⭐ LEAK: the second tenant sees the conversation of the first: ${refs.join(',')}`,
    );
    const tickets = await harness.client.request({
      method: 'GET',
      path: '/api/tickets?limit=200',
      token: otherOwner,
    });
    assert.equal(tickets.status, 200, `⭐⭐⭐ the list of the tickets failed: ${inbox.status}`);
    const ticketRefs = rowsOf(tickets.body, 'tickets').map((row) => String(row['ref']));
    assert.ok(
      !ticketRefs.includes(TICKET),
      `⭐⭐⭐ LEAK: the second tenant sees the ticket of the first: ${ticketRefs.join(',')}`,
    );
  });

  await t.test('⭐⭐⭐ the agent of the first tenant sees nothing of the second tenant', async () => {
    const inbox = await harness.client.request({
      method: 'GET',
      path: '/api/inbox/conversations?limit=200',
      token: agent,
    });
    assert.equal(inbox.status, 200, `⭐⭐⭐ the list of the inbox failed: ${inbox.status}`);
    const refs = rowsOf(inbox.body, 'conversations').map((row) => String(row['ref']));
    assert.ok(
      !refs.includes(OTHER_CONVERSATION),
      `⭐⭐⭐ LEAK: the agent sees the conversation of another tenant: ${refs.join(',')}`,
    );
    assert.ok(
      !JSON.stringify(inbox.body).includes(SECRET),
      '⭐⭐⭐ LEAK: the agent sees the secret of another tenant',
    );
  });
});

// ============================================================
// ⭐⭐⭐ THE STATEMENTS — the first wall, not the second one.
// ============================================================

test('WAVE 5 · 1) every statement of the product carries the tenant of the session', async (t) => {
  const recorded: Recorded[] = [];
  const harness: Harness = await startHarness({
    wrapPool: (pool) => {
      const inner = pool;
      return {
        connect: async () => {
          const client = await inner.connect();
          const record = (sql: string, values: readonly unknown[] = []): void => {
            recorded.push({ sql, values: [...values] });
          };
          return {
            query: async <Row = Record<string, unknown>>(
              text: string,
              values?: readonly unknown[],
            ) => {
              record(text, values);
              return client.query<Row>(text, values);
            },
            release: (destroy?: boolean) => client.release(destroy),
          };
        },
        query: async <Row = Record<string, unknown>>(
          text: string,
          values?: readonly unknown[],
        ) => {
          recorded.push({ sql: text, values: [...(values ?? [])] });
          return inner.query<Row>(text, values);
        },
        end: () => inner.end(),
        on: (event: 'error', listener: (error: Error) => void) => inner.on(event, listener),
      };
    },
  });
  t.after(async () => {
    await resetCompany(harness.ownerPool, TENANT);
    await resetCompany(harness.ownerPool, OTHER_TENANT);
    await harness.stop();
  });

  await resetCompany(harness.ownerPool, TENANT);
  await resetCompany(harness.ownerPool, OTHER_TENANT);

  await createSyntheticCompany(harness.ownerPool, TENANT, PASSCODE, [
    { id: OWNER, role: 'owner' },
    { id: AGENT, role: 'agent' },
  ]);
  await seedCompany(harness.ownerPool, TENANT, CUSTOMER, CONVERSATION, TICKET, FIRST_BODY, AGENT);

  const owner = await loginAs(harness.client, TENANT, OWNER, PASSCODE);
  assert.ok(owner, '⭐⭐⭐ the owner did not sign in');

  // ⭐⭐⭐ The requests of the audited modules (the CRM · the inbox ·
  //   ⭐⭐⭐ the tickets) ⇒ ⭐⭐⭐ their statements are the ones of the
  //   ⭐⭐⭐ audited modules.
  recorded.length = 0;
  await harness.client.request({ method: 'GET', path: '/api/crm/customers?limit=200', token: owner });
  await harness.client.request({ method: 'GET', path: `/api/crm/customers/${CUSTOMER}`, token: owner });
  await harness.client.request({ method: 'GET', path: '/api/inbox/conversations?limit=200', token: owner });
  await harness.client.request({ method: 'GET', path: `/api/inbox/conversations/${CONVERSATION}`, token: owner });
  await harness.client.request({ method: 'GET', path: '/api/inbox/agents', token: owner });
  await harness.client.request({ method: 'GET', path: '/api/tickets?limit=200', token: owner });
  await harness.client.request({ method: 'GET', path: `/api/tickets/${TICKET}`, token: owner });

  const audited = recorded.filter(
    (statement) =>
      touchesAuditedTable(statement.sql) && !isAuthenticationStatement(statement.sql),
  );
  assert.ok(audited.length > 0, '⭐⭐⭐ the recorder caught no statement of the audited tables');

  for (const statement of audited) {
    const flat = statement.sql.replace(/\s+/g, ' ').trim();
    assert.ok(
      /\btenant_id\b/i.test(statement.sql),
      `⭐⭐⭐ LEAK: the statement carries no tenant predicate: ${flat}`,
    );
    assert.ok(
      statement.values.includes(TENANT),
      `⭐⭐⭐ LEAK: the statement does not bind the tenant of the session: ${flat}`,
    );
    assert.ok(
      !statement.values.includes(OTHER_TENANT),
      `⭐⭐⭐ LEAK: the statement binds the tenant of another company: ${flat}`,
    );
  }
});
