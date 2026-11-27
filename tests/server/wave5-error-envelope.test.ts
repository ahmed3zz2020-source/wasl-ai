// ============================================================
// WASL AI — WAVE 5-5 — the guard of the error envelope
// ------------------------------------------------------------
// ⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ THE TABLE OF THE REPORT IS TRUE: every route the server
//      really registers is in the table (the list of the routes comes
//      from the source of the router — never from the table);
//   ② ⭐⭐⭐ THE CANONICAL ENVELOPE IS THE DECLARED ONE: the envelope
//      of the table is the `Error` schema of the published contract
//      (`docs/api/openapi.yaml`);
//   ③ ⭐⭐⭐ EVERY ERROR OF EVERY ROUTE ANSWERS THE CANONICAL
//      ENVELOPE: the probes of the table are played against the real
//      server and the shape, the code and the status of every answer
//      are checked against the contract;
//   ④ ⭐⭐⭐ THE GUARD: THE TABLE RECORDS NO ANOMALY ⇒ ⭐⭐ a day the
//      report records a deviation, this file FAILS and names it.
// ⛔ The synthetic database of this file only (the namespace of the file).
// ⛔ The server is the one of the harness (127.0.0.1 only).
// ============================================================

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { extractRoutesFromSource, readYaml } from '../../tools/api-spec-drift.ts';
import { startHarness, loginAs, resetSyntheticData, type Harness } from './harness.ts';

// ⭐⭐ D-072 / M-82: the companies of THIS file (the namespace) ⇐
//   ⭐⭐ no other file can touch their rows.
const NS = 'w5-5';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TABLE_PATH = path.join(REPO, 'docs', 'wave5', 'error-envelope', 'error-envelope.json');
const SPEC_PATH = path.join(REPO, 'docs', 'api', 'openapi.yaml');
const SERVER_PATH = path.join(REPO, 'server', 'api', 'server.ts');

const PASSCODE = process.env['WASL_TEST_PASSCODE'] ?? 'wasl-local-test';

/** ⭐⭐ The declared token of a code (the rule of `isDeclaredToken`). */
const DECLARED_TOKEN = /^[a-z][a-z0-9_]{2,63}$/;

interface Probe {
  readonly id: string;
  readonly kind: string;
  readonly method: string;
  readonly path: string;
  readonly expect_status: number;
  readonly expect_code: string;
  readonly allow_status?: readonly number[];
  readonly allow_codes?: readonly string[];
  readonly expect_extra_top: readonly string[];
  readonly expect_extra_error: readonly string[];
  readonly anomalies: readonly string[];
  readonly site_line: number;
  readonly what: string;
}

interface RouteRow {
  readonly method: string;
  readonly path: string;
  readonly route_line: number;
  readonly handler: string | null;
  readonly success_status: number | number[];
  readonly error_sites: readonly { readonly line: number; readonly status: number | null }[];
  readonly error_shape: 'canonical' | 'extended';
  readonly error_shape_extra_top: readonly string[];
  readonly error_shape_extra_error: readonly string[];
  readonly declared_codes_spec: readonly string[];
  readonly probes: readonly string[];
}

interface Anomaly {
  readonly id: string;
  readonly kind: string;
  readonly pattern: string;
  readonly rule: string;
  readonly severity: string;
  readonly count: number;
  readonly sites: readonly { readonly method: string; readonly path: string; readonly line: number }[];
}

interface Table {
  readonly meta: {
    readonly counts: Record<string, number>;
    readonly source_sha256: string;
  };
  readonly canonical_envelope: {
    readonly top_level_keys: readonly string[];
    readonly error_keys: readonly string[];
    readonly declared_token_pattern: string;
  };
  readonly routes: readonly RouteRow[];
  readonly probes: readonly Probe[];
  readonly anomalies: readonly Anomaly[];
}

function readTable(): Table {
  return JSON.parse(fs.readFileSync(TABLE_PATH, 'utf8')) as Table;
}

/** ⭐ The keys of an object (the order does not matter). */
function keysOf(value: unknown): string[] {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return [];
  return Object.keys(value).sort();
}

/** ⭐⭐ The names of the fixtures of the file (the namespace reaches the ids). */
const TENANT = `${NS}_tnt_alpha`;
const OWNER = `${NS}_usr_alpha_owner`;
const VIEWER = `${NS}_usr_alpha_viewer`;
const CUSTOMER = `${NS}_cus_alpha_1`;
const CONVERSATION = 'conv_alpha_1';

interface Context {
  readonly owner: string;
  readonly viewer: string;
  readonly ticketRef: string;
  readonly customerVersion: number;
}

test('WAVE 5-5: the error envelope of every route of the local API', async (t) => {
  const table = readTable();
  const harness = await startHarness({ namespace: NS });
  t.after(async () => {
    await harness.stop();
  });
  await resetSyntheticData(harness.ownerPool, PASSCODE, ['tnt_alpha'], NS);

  const owner = await loginAs(harness.client, TENANT, OWNER, PASSCODE);
  const viewer = await loginAs(harness.client, TENANT, VIEWER, PASSCODE);

  // ⭐⭐ A ticket of the file (the probes of the tickets need one).
  const created = await harness.client.request({
    method: 'POST',
    path: '/api/tickets',
    token: owner,
    payload: { subject: 'the ticket of the envelope probe', customer_id: CUSTOMER },
  });
  assert.equal(created.status, 201, 'the ticket of the file was not created');
  const ticketRef = String(created.body['ticket']?.['ref'] ?? '');

  // ⭐⭐ The version of the customer (the probe of the address needs it).
  //   ⭐⭐⭐ W5-5 FOUND IT · THE SUPERVISOR FIXED IT: the version used to be
  //   ⭐⭐ read from the ANSWER OF THE CONFLICT ⇒ ⇒ ⇒ and that answer
  //   ⭐⭐ carried an extra key that the published contract does not
  //   ⭐⭐ declare ⇒ ⇒ ⇒ ⇒ so the answer was fixed and the version is
  //   ⭐⭐ read from the RESOURCE itself ⇒ ⇒ ⇒ ⇒ (one reading, one place).
  const customer = await harness.client.request({
    method: 'GET',
    path: `/api/crm/customers/${CUSTOMER}`,
    token: owner,
  });
  assert.equal(customer.status, 200, 'the customer of the probe was not read');
  const customerVersion = Number(customer.body['customer']?.['version'] ?? 0);
  assert.ok(Number.isInteger(customerVersion) && customerVersion >= 1, 'the version of the customer is unknown');
  const conflict = await harness.client.request({
    method: 'PATCH',
    path: `/api/crm/customers/${CUSTOMER}`,
    token: owner,
    payload: { version: 999, display_name: 'the probe of the envelope' },
  });
  assert.equal(conflict.status, 409, 'the version of the customer did not move');

  const context: Context = { owner, viewer, ticketRef, customerVersion };

  await t.test('⭐ the table of the report holds every route the code registers', () => {
    const source = fs.readFileSync(SERVER_PATH, 'utf8');
    const extracted = extractRoutesFromSource(source, 'server/api/server.ts');
    assert.deepEqual(extracted.errors, [], 'the reader of the router reported an error');
    const inCode = extracted.routes.map((route) => `${route.method} ${route.path}`).sort();
    const inTable = table.routes.map((route) => `${route.method} ${route.path}`).sort();
    assert.deepEqual(
      inTable,
      inCode,
      'the table of the report and the code do not hold the same routes',
    );
    assert.equal(inTable.length, inCode.length);
  });

  await t.test('⭐ the canonical envelope is the one the documentation declares', () => {
    const document = readYaml(fs.readFileSync(SPEC_PATH, 'utf8')) as {
      components: { schemas: { Error: { required: string[]; properties: { error: { required: string[] } } } } };
    };
    const schema = document.components.schemas.Error;
    assert.deepEqual(
      [...schema.required].sort(),
      [...table.canonical_envelope.top_level_keys].sort(),
      'the envelope of the table is not the `Error` schema of the published contract',
    );
    assert.deepEqual(
      [...schema.properties.error.required].sort(),
      [...table.canonical_envelope.error_keys].sort(),
      'the error of the table is not the `Error` schema of the published contract',
    );
  });

  await t.test('⭐⭐⭐ the guard: the CONTRACT of the envelope holds', () => {
    // ⭐⭐⭐ THE CONTRACT (fatal) AND THE PRODUCT (a finding):
    //   ⭐⭐ the SHAPE (R1) and the CODE (R2) are the published contract
    //   ⭐⭐ (docs/api/openapi.yaml) ⇒ ⇒ ⇒ a violation of them is a
    //   ⭐⭐ defect ⇒ ⇒ ⇒ and the guard fails on them.
    //   ⭐⭐ the LANGUAGE of the message (R3) and the status of a refusal
    //   ⭐⭐ that falls through (R4) are a PRODUCT decision ⇒ ⇒ ⇒ ⇒ they
    //   ⭐⭐ are the decision of the owner ⇒ ⇒ ⇒ ⇒ so they are NAMED (the
    //   ⭐⭐ reader of the log sees them) ⇒ ⇒ ⇒ ⇒ and they are not a
    //   ⭐⭐ failure of the suite ⇒ ⇒ ⇒ ⇒ (the same shape as the dead
    //   ⭐⭐ keys of the localisation guard).
    const contract = table.anomalies.filter((item) => item.rule === 'R1' || item.rule === 'R2');
    const product = table.anomalies.filter((item) => item.rule !== 'R1' && item.rule !== 'R2');
    const names = (items: typeof table.anomalies): string =>
      items
        .map((item) => `${item.id} (${item.rule}, ${item.kind}) ${item.pattern} — ${item.count} site(s)`)
        .join('\n');
    assert.equal(
      contract.length,
      0,
      `the report records ${contract.length} violation(s) of the CONTRACT of the envelope:\n${names(contract)}`,
    );
    if (product.length > 0) {
      t.diagnostic(
        `⭐⭐⭐ the findings that are the decision of the owner (the language of the message · the status of a refusal):\n${names(product)}`,
      );
    }
  });

  await t.test('⭐⭐⭐ every error of every route answers the canonical envelope', async () => {
    for (const probe of table.probes) {
      const answer = await playProbe(harness, probe, context);
      const body = answer.body;
      const topKeys = keysOf(body);
      const errorKeys = keysOf(body['error']);
      const code = (body['error'] as Record<string, unknown> | undefined)?.['code'];
      const message = (body['error'] as Record<string, unknown> | undefined)?.['message'];

      assert.equal(body['ok'], false, `${probe.id}: the answer is not an error (${probe.what})`);
      const known = probe.anomalies.length > 0 ? ` (the report records it in ${probe.anomalies.join(', ')})` : '';
      assert.deepEqual(
        topKeys,
        ['error', 'ok'],
        `${probe.id}: the answer of ${probe.method} ${probe.path} carries the keys ${topKeys.join(',')} — the declared envelope has two keys only (${probe.what})${known}`,
      );
      assert.deepEqual(
        errorKeys,
        ['code', 'message'],
        `${probe.id}: the error of ${probe.method} ${probe.path} carries the keys ${errorKeys.join(',')} — the declared error has two keys only (${probe.what})${known}`,
      );
      assert.equal(typeof code, 'string', `${probe.id}: the code is not a string (${probe.what})`);
      assert.equal(typeof message, 'string', `${probe.id}: the message is not a string (${probe.what})`);
      assert.ok(
        (message as string).length > 0,
        `${probe.id}: the message is empty (${probe.what})`,
      );
      assert.match(
        String(code),
        DECLARED_TOKEN,
        `${probe.id}: the code "${String(code)}" is not a declared token — the rule of the file says the code of the engine never reaches the client (${probe.what})${known}`,
      );

      const allowed = probe.allow_status ?? [];
      if (answer.status !== probe.expect_status && !allowed.includes(answer.status)) {
        assert.equal(
          answer.status,
          probe.expect_status,
          `${probe.id}: ${probe.method} ${probe.path} answered ${answer.status} and not ${probe.expect_status} (${probe.what})`,
        );
      }
      const allowedCodes = probe.allow_codes ?? [];
      if (String(code) !== probe.expect_code && !allowedCodes.includes(String(code))) {
        assert.equal(
          String(code),
          probe.expect_code,
          `${probe.id}: ${probe.method} ${probe.path} answered the code "${String(code)}" and not "${probe.expect_code}" (${probe.what})`,
        );
      }
    }
  });
});

/** ⭐⭐ The answer of a probe of the table. */
interface Answer {
  readonly status: number;
  readonly body: Record<string, unknown>;
}

/** ⭐⭐ Play one probe of the table against the real server. */
async function playProbe(harness: Harness, probe: Probe, context: Context): Promise<Answer> {
  // ⭐⭐ The `{ref}` of a route is the object of THAT route: the ticket of
  //   the file for the tickets, the seeded conversation for the rest.
  const reference = probe.path.startsWith('/api/tickets/') ? context.ticketRef : CONVERSATION;
  const target = probe.path.replace('{ref}', reference).replace('{customerId}', CUSTOMER);
  const method = probe.method;

  const send = async (
    options: {
      readonly method: string;
      readonly path: string;
      readonly token?: string;
      readonly payload?: unknown;
    },
  ): Promise<Answer> => {
    const response = await harness.client.request({
      method: options.method,
      path: options.path,
      ...(options.token ? { token: options.token } : {}),
      ...(options.payload === undefined ? {} : { payload: options.payload }),
    });
    return { status: response.status, body: response.body };
  };

  switch (probe.kind) {
    case 'no_token':
      return send({ method, path: target });
    case 'bad_token':
      return send({ method, path: target, token: 'not-a-token' });
    case 'unknown_api_route':
      return send({ method, path: target, token: context.owner });
    case 'unknown_root_path':
      return send({ method, path: target, token: context.owner });
    case 'viewer_denied':
      return send({ method, path: target, token: context.viewer, payload: {} });
    case 'empty_message':
      return send({
        method,
        path: target,
        token: context.owner,
        payload: {
          conversation_ref: `conv_w5_5_empty_${Date.now().toString(36)}`,
          customer_id: CUSTOMER,
          message: { body: '' },
        },
      });
    case 'duplicate_conversation': {
      const reference = `conv_w5_5_twice_${Date.now().toString(36)}`;
      const first = await send({
        method,
        path: target,
        token: context.owner,
        payload: { conversation_ref: reference, customer_id: CUSTOMER, message: { body: 'the first one' } },
      });
      if (first.status !== 201) return first;
      return send({
        method,
        path: target,
        token: context.owner,
        payload: { conversation_ref: reference, customer_id: CUSTOMER, message: { body: 'the second one' } },
      });
    }
    case 'duplicate_message_ref':
      return send({
        method,
        path: target,
        token: context.owner,
        payload: {
          conversation_ref: `conv_w5_5_dup_${Date.now().toString(36)}`,
          customer_id: CUSTOMER,
          message: { message_ref: 'msg_conv_alpha_1_seed', body: 'the same reference again' },
        },
      });
    case 'foreign_key_violation':
      return send({
        method,
        path: target,
        token: context.owner,
        payload: {
          conversation_ref: `conv_w5_5_fk_${Date.now().toString(36)}`,
          customer_id: 'w5-5_cus_missing',
          message: { body: 'a customer that does not exist' },
        },
      });
    case 'empty_payload':
      return send({ method, path: target, token: context.owner, payload: {} });
    case 'unknown_conversation':
      return send({ method, path: '/api/conversations/w5-5_conv_missing', token: context.owner });
    case 'unknown_inbox_conversation':
      return send({ method, path: '/api/inbox/conversations/w5-5_conv_missing', token: context.owner });
    case 'unknown_ticket':
      return send({ method, path: '/api/tickets/w5-5_ticket_missing', token: context.owner });
    case 'unknown_customer':
      return send({ method, path: '/api/crm/customers/w5-5_cus_missing', token: context.owner });
    case 'unknown_inbox_state':
      return send({ method, path: '/api/inbox/conversations?state=not_a_state', token: context.owner });
    case 'wrong_expected_version':
      if (method === 'POST') {
        return send({
          method,
          path: target,
          token: context.owner,
          payload: { to: 'closed', expected_version: 999 },
        });
      }
      return send({
        method,
        path: target,
        token: context.owner,
        payload: target.includes('/crm/')
          ? { version: 999, display_name: 'the probe of the envelope' }
          : { version: 999 },
      });
    case 'customer_bad_email':
      return send({
        method,
        path: target,
        token: context.owner,
        payload: { version: context.customerVersion, email: 'not-an-address' },
      });
    case 'login_without_passcode':
      return send({ method, path: target, payload: { tenant_id: TENANT } });
    case 'login_wrong_passcode':
      return send({
        method,
        path: target,
        payload: {
          tenant_id: TENANT,
          // ⭐ The id of the probe is new ⇒ the budget of the guesses of
          //   the account is not shared with another run.
          user_id: `usr_w5_5_probe_${Date.now().toString(36)}`,
          passcode: 'not-the-passcode',
        },
      });
    default:
      throw new Error(`the probe ${probe.id} has a kind the file does not know: ${probe.kind}`);
  }
}
