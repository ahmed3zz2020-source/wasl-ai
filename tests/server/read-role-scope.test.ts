// ============================================================
// WASL AI — WAVE 04 / R2-01 — the scope of the role on the read paths
// ------------------------------------------------------------
// ⭐ THE PROPERTY UNDER TEST
//   The scope of the core work queue is applied to EVERY read path of
//   the API of the conversations, not only to the writes:
//   ⭐ an AGENT reaches the conversations that are assigned to them,
//   ⭐ the owner and the supervisor reach the whole company,
//   ⭐ the viewer keeps the read-only access of the core,
//   ⭐ the text of a message of a conversation of another employee is
//     never loaded,
//   ⭐ the customer of a colleague never travels with the list,
//   ⭐ no company reaches the conversations of another one.
// ⭐ THE METHOD
//   Real sessions and real roles on the local synthetic database.
//   No mock: every answer comes from the real HTTP server.
// ⛔ Local synthetic database only.
// ⭐⭐ THE DEFECT THAT THIS FILE CLOSES (R2-01)
//   `#withinRoleScope` was called on the WRITE paths only ⇒ ⇒ the read
//   paths returned every conversation of the company to the agent ⇒ ⇒
//   the body of the messages of the customers of the colleagues.
// ============================================================

import assert from 'node:assert/strict';
import test from 'node:test';

import { UnitOfWork } from '../../server/db/unit-of-work.ts';
import { createSyntheticCompany, loginAs, startHarness, type Harness } from './harness.ts';

const PASSCODE = process.env['WASL_TEST_PASSCODE'] ?? 'wasl-local-test';
const RUN = Math.random().toString(36).slice(2, 10);

// ⭐⭐ D-071: the drill owns its companies ⇒ the result of the file
//   never depends on the other files that run in parallel.
const TENANT = 'tnt_r2a_scope';
const OTHER_TENANT = 'tnt_r2a_scope_other';

const OWNER = 'usr_r2a_scope_owner';
const SUPERVISOR = 'usr_r2a_scope_super';
const AGENT_ONE = 'usr_r2a_scope_agent_one';
const AGENT_TWO = 'usr_r2a_scope_agent_two';
const VIEWER = 'usr_r2a_scope_viewer';
const OTHER_OWNER = 'usr_r2a_scope_other_owner';

interface Fixture {
  readonly refMine: string;
  readonly refColleague: string;
  readonly refFree: string;
  readonly customerMine: string;
  readonly customerColleague: string;
  readonly customerFree: string;
  readonly bodyMine: string;
  readonly bodyColleague: string;
  readonly bodyFree: string;
}

/** ⭐ A company with three conversations: mine, a colleague's and a free one. */
async function seedFixtures(
  harness: Harness,
  tenantId: string,
  agentOne: string,
  agentTwo: string,
): Promise<Fixture> {
  const refMine = `conv_r2a_mine_${RUN}`;
  const refColleague = `conv_r2a_colleague_${RUN}`;
  const refFree = `conv_r2a_free_${RUN}`;
  const customerMine = `cus_r2a_mine_${RUN}`;
  const customerColleague = `cus_r2a_colleague_${RUN}`;
  const customerFree = `cus_r2a_free_${RUN}`;
  const bodyMine = `رسالة العميل المسندة للموظف ${RUN}`;
  const bodyColleague = `رسالة العميل المسندة للزميل ${RUN}`;
  const bodyFree = `رسالة العميل غير المسندة ${RUN}`;

  await UnitOfWork.run(harness.ownerPool, tenantId, async (uow) => {
    const customers: readonly [string, string][] = [
      [customerMine, 'عميل الموظف'],
      [customerColleague, 'عميل الزميل'],
      [customerFree, 'عميل بلا محادثة مسندة'],
    ];
    for (const [id, name] of customers) {
      await uow.query(
        `insert into customers (id, tenant_id, display_name, data_class)
         values ($1,$2,$3,'standard') on conflict (id) do nothing`,
        [id, tenantId, name],
      );
    }
    // ⭐⭐ One conversation is assigned to the employee, one to a
    //   colleague and one to nobody.
    const conversations: readonly [string, string, string | null, string][] = [
      [refMine, customerMine, agentOne, bodyMine],
      [refColleague, customerColleague, agentTwo, bodyColleague],
      [refFree, customerFree, null, bodyFree],
    ];
    for (const [ref, customerId, assignee, body] of conversations) {
      await uow.query(
        `insert into conversations (tenant_id, ref, customer_id, state, assignee_actor_id, version, updated_at)
         values ($1,$2,$3,'open',$4,1, now())`,
        [tenantId, ref, customerId, assignee],
      );
      await uow.query(
        `insert into messages (message_ref, tenant_id, conversation_ref, channel, direction, sender,
                               recipient, body, occurred_at, locale, attributes, stored_at)
         values ($1,$2,$3,'web','inbound','customer@example.invalid','agent@example.invalid',$4, now(),'ar','{}'::jsonb, now())`,
        [`msg_r2a_${ref}`, tenantId, ref, body],
      );
      // ⭐⭐ The log of the changes exists ⇒ ⇒ a 404 of the employee
      //   is the SCOPE and not an empty table.
      await uow.query(
        `insert into conversation_changes (tenant_id, conversation_ref, operation, from_state, to_state,
                                           actor_id, reason, occurred_at)
         values ($1,$2,'state_change','new','open',$3,'the fixture of the drill', now())`,
        [tenantId, ref, assignee ?? OWNER],
      );
    }
  });

  return {
    refMine,
    refColleague,
    refFree,
    customerMine,
    customerColleague,
    customerFree,
    bodyMine,
    bodyColleague,
    bodyFree,
  };
}

test('WAVE 04 · R2-01) the scope of the role on the read paths', async (t) => {
  const harness = await startHarness();
  t.after(async () => {
    await harness.stop();
  });

  await createSyntheticCompany(harness.ownerPool, TENANT, PASSCODE, [
    { id: OWNER, role: 'owner' },
    { id: SUPERVISOR, role: 'supervisor' },
    { id: AGENT_ONE, role: 'agent' },
    { id: AGENT_TWO, role: 'agent' },
    { id: VIEWER, role: 'viewer' },
  ]);
  await createSyntheticCompany(harness.ownerPool, OTHER_TENANT, PASSCODE, [
    { id: OTHER_OWNER, role: 'owner' },
  ]);

  const owner = await loginAs(harness.client, TENANT, OWNER, PASSCODE);
  const supervisor = await loginAs(harness.client, TENANT, SUPERVISOR, PASSCODE);
  const agent = await loginAs(harness.client, TENANT, AGENT_ONE, PASSCODE);
  const viewer = await loginAs(harness.client, TENANT, VIEWER, PASSCODE);
  const otherCompany = await loginAs(harness.client, OTHER_TENANT, OTHER_OWNER, PASSCODE);

  const fixtures = await seedFixtures(harness, TENANT, AGENT_ONE, AGENT_TWO);

  const refsIn = (body: Record<string, unknown>): string[] => {
    const value = body['conversations'];
    if (!Array.isArray(value)) return [];
    return (value as Record<string, unknown>[]).map((row) => String(row['ref']));
  };

  const idsIn = (body: Record<string, unknown>): string[] => {
    const value = body['customers'];
    if (!Array.isArray(value)) return [];
    return (value as Record<string, unknown>[]).map((row) => String(row['id']));
  };

  await t.test('⭐⭐⭐ RS-01: the list of an agent carries ONLY their conversations', async () => {
    const answer = await harness.client.request({
      method: 'GET',
      path: '/api/conversations',
      token: agent,
    });
    assert.equal(answer.status, 200, `the list failed: ${answer.status}`);
    const refs = refsIn(answer.body);
    assert.ok(refs.includes(fixtures.refMine), 'the agent does not see their own conversation');
    assert.ok(!refs.includes(fixtures.refColleague), '⭐⭐⭐ the agent sees a conversation of a colleague');
    assert.ok(!refs.includes(fixtures.refFree), '⭐⭐⭐ the agent sees a conversation that is not assigned');
  });

  await t.test('⭐⭐⭐ RS-02: an agent does NOT read a conversation that is not theirs', async () => {
    for (const ref of [fixtures.refColleague, fixtures.refFree]) {
      const answer = await harness.client.request({
        method: 'GET',
        path: `/api/conversations/${ref}`,
        token: agent,
      });
      assert.equal(
        answer.status,
        404,
        `⭐⭐⭐ the agent READ a conversation that is not theirs: ${answer.status} ${JSON.stringify(answer.body)}`,
      );
      assert.equal(answer.body['ok'], false, 'the answer claims a success');
      assert.equal(answer.body['conversation'], undefined, '⭐⭐⭐ the answer carries the conversation');
    }
    // ⭐⭐⭐ And the employee still reaches their own conversation.
    const own = await harness.client.request({
      method: 'GET',
      path: `/api/conversations/${fixtures.refMine}`,
      token: agent,
    });
    assert.equal(own.status, 200, `the agent cannot read their own conversation: ${own.status}`);
  });

  await t.test('⭐⭐⭐ RS-03: an agent does NOT read the messages of a conversation that is not theirs', async () => {
    for (const ref of [fixtures.refColleague, fixtures.refFree]) {
      const answer = await harness.client.request({
        method: 'GET',
        path: `/api/conversations/${ref}/messages`,
        token: agent,
      });
      assert.equal(
        answer.status,
        404,
        `⭐⭐⭐ the agent READ the messages of a conversation that is not theirs: ${answer.status} ${JSON.stringify(answer.body)}`,
      );
      assert.equal(answer.body['ok'], false, 'the answer claims a success');
      assert.equal(answer.body['messages'], undefined, '⭐⭐⭐ the answer carries the messages');
      // ⭐⭐⭐ The text of the customer of the colleague never travels.
      const raw = JSON.stringify(answer.body);
      assert.ok(
        !raw.includes(fixtures.bodyColleague),
        '⭐⭐⭐ the answer carries the body of a message that is not the agent',
      );
      assert.ok(
        !raw.includes(fixtures.bodyFree),
        '⭐⭐⭐ the answer carries the body of a message of an unassigned conversation',
      );
    }
    // ⭐⭐⭐ And the employee still reads the messages of their own
    //   conversation (the path is not broken by the scope).
    const own = await harness.client.request({
      method: 'GET',
      path: `/api/conversations/${fixtures.refMine}/messages`,
      token: agent,
    });
    assert.equal(own.status, 200, `the agent cannot read their own messages: ${own.status}`);
    const ownRaw = JSON.stringify(own.body);
    assert.ok(ownRaw.includes(fixtures.bodyMine), '⭐⭐⭐ the own messages do not carry the body');
  });

  await t.test('⭐⭐⭐ RS-04: an agent does NOT read the changes of a conversation that is not theirs', async () => {
    // ⭐⭐⭐ The rows exist (the owner sees them) ⇒ ⇒ a 404 of the
    //   employee is the SCOPE and not an empty log.
    const ownerSees = await harness.client.request({
      method: 'GET',
      path: `/api/conversations/${fixtures.refColleague}/changes`,
      token: owner,
    });
    assert.equal(ownerSees.status, 200, `the owner cannot read the changes: ${ownerSees.status}`);
    assert.ok(Array.isArray(ownerSees.body['changes']), 'the owner does not see the changes');

    for (const ref of [fixtures.refColleague, fixtures.refFree]) {
      const answer = await harness.client.request({
        method: 'GET',
        path: `/api/conversations/${ref}/changes`,
        token: agent,
      });
      assert.equal(
        answer.status,
        404,
        `⭐⭐⭐ the agent READ the changes of a conversation that is not theirs: ${answer.status}`,
      );
      assert.equal(answer.body['changes'], undefined, '⭐⭐⭐ the answer carries the changes');
    }
  });

  await t.test('⭐⭐⭐ RS-05: the list of the customers of an agent carries ONLY their customers', async () => {
    const answer = await harness.client.request({
      method: 'GET',
      path: '/api/customers',
      token: agent,
    });
    assert.equal(answer.status, 200, `the list of the customers failed: ${answer.status}`);
    const customerIds = idsIn(answer.body);
    assert.ok(
      customerIds.includes(fixtures.customerMine),
      '⭐⭐⭐ the agent does not see the customer of their own conversation',
    );
    assert.ok(
      !customerIds.includes(fixtures.customerColleague),
      '⭐⭐⭐ the agent sees the customer of a colleague',
    );
    assert.ok(
      !customerIds.includes(fixtures.customerFree),
      '⭐⭐⭐ the agent sees a customer that nobody gave them',
    );
    const raw = JSON.stringify(answer.body);
    assert.ok(!raw.includes('عميل الزميل'), '⭐⭐⭐ the name of a customer of a colleague traveled');
  });

  await t.test('⭐⭐⭐ RS-06: the owner and the supervisor still reach the whole company', async () => {
    for (const token of [owner, supervisor]) {
      const list = await harness.client.request({ method: 'GET', path: '/api/conversations', token });
      assert.equal(list.status, 200, `the company cannot list its conversations: ${list.status}`);
      const refs = refsIn(list.body);
      for (const ref of [fixtures.refMine, fixtures.refColleague, fixtures.refFree]) {
        assert.ok(refs.includes(ref), `⭐⭐⭐ the company lost the conversation ${ref}`);

        const detail = await harness.client.request({
          method: 'GET',
          path: `/api/conversations/${ref}`,
          token,
        });
        assert.equal(detail.status, 200, `the company cannot read its own conversation: ${detail.status}`);

        const messages = await harness.client.request({
          method: 'GET',
          path: `/api/conversations/${ref}/messages`,
          token,
        });
        assert.equal(messages.status, 200, `the company cannot read its own messages: ${messages.status}`);

        const changes = await harness.client.request({
          method: 'GET',
          path: `/api/conversations/${ref}/changes`,
          token,
        });
        assert.equal(changes.status, 200, `the company cannot read its own changes: ${changes.status}`);
      }
      const customers = await harness.client.request({ method: 'GET', path: '/api/customers', token });
      assert.equal(customers.status, 200, `the company cannot list its customers: ${customers.status}`);
      const customerIds = idsIn(customers.body);
      for (const id of [fixtures.customerMine, fixtures.customerColleague, fixtures.customerFree]) {
        assert.ok(customerIds.includes(id), `⭐⭐⭐ the company lost the customer ${id}`);
      }
    }
  });

  await t.test('⭐⭐⭐ RS-07: the viewer still reads the whole company', async () => {
    const list = await harness.client.request({ method: 'GET', path: '/api/conversations', token: viewer });
    assert.equal(list.status, 200, `the viewer cannot list: ${list.status}`);
    const refs = refsIn(list.body);
    for (const ref of [fixtures.refMine, fixtures.refColleague, fixtures.refFree]) {
      assert.ok(refs.includes(ref), `⭐⭐⭐ the viewer lost the conversation ${ref}`);
      const detail = await harness.client.request({
        method: 'GET',
        path: `/api/conversations/${ref}`,
        token: viewer,
      });
      assert.equal(detail.status, 200, `the viewer cannot read: ${detail.status}`);
      const messages = await harness.client.request({
        method: 'GET',
        path: `/api/conversations/${ref}/messages`,
        token: viewer,
      });
      assert.equal(messages.status, 200, `the viewer cannot read the messages: ${messages.status}`);
    }
    // ⭐⭐⭐ The viewer does not read the changes (the capability, not
    //   the scope) ⇒ ⇒ the answer stays 403.
    const changes = await harness.client.request({
      method: 'GET',
      path: `/api/conversations/${fixtures.refMine}/changes`,
      token: viewer,
    });
    assert.equal(changes.status, 403, `⭐⭐⭐ the viewer READ the changes: ${changes.status}`);
    const customers = await harness.client.request({ method: 'GET', path: '/api/customers', token: viewer });
    assert.equal(customers.status, 200, `the viewer cannot list the customers: ${customers.status}`);
  });

  await t.test('⭐⭐⭐ RS-08: no company reaches a conversation of another one', async () => {
    const detail = await harness.client.request({
      method: 'GET',
      path: `/api/conversations/${fixtures.refMine}`,
      token: otherCompany,
    });
    assert.equal(detail.status, 404, `⭐⭐⭐ another company READ a conversation: ${detail.status}`);

    const messages = await harness.client.request({
      method: 'GET',
      path: `/api/conversations/${fixtures.refMine}/messages`,
      token: otherCompany,
    });
    // ⭐⭐⭐ A read of another company answers with an empty result or
    //   with a 404 ⇒ ⇒ what matters is that NOTHING travels.
    assert.ok(
      messages.status === 200 || messages.status === 404,
      `⭐⭐⭐ another company READ the messages: ${messages.status}`,
    );
    const messagesRaw = JSON.stringify(messages.body);
    assert.ok(
      !messagesRaw.includes(fixtures.bodyMine),
      '⭐⭐⭐ the body of a message of another company traveled',
    );
    assert.ok(
      !messagesRaw.includes(fixtures.refMine),
      '⭐⭐⭐ the reference of a conversation of another company traveled',
    );

    const list = await harness.client.request({ method: 'GET', path: '/api/conversations', token: otherCompany });
    const refs = refsIn(list.body);
    assert.ok(!refs.includes(fixtures.refMine), '⭐⭐⭐ the conversation leaked into another company');

    const customers = await harness.client.request({ method: 'GET', path: '/api/customers', token: otherCompany });
    const customerIds = idsIn(customers.body);
    assert.ok(
      !customerIds.includes(fixtures.customerMine),
      '⭐⭐⭐ the customer leaked into another company',
    );
  });
});
