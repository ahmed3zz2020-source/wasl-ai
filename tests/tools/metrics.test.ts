// ============================================================
// WASL AI — pf-17 — the guard of the local metrics collector
// ------------------------------------------------------------
// ⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ THE SHAPE OF THE SNAPSHOT ⇒ ⭐⭐⭐ the number of every
//      section is the number of the source (never typed by hand),
//      and a section that was not read is `null` (never a zero);
//   ② ⭐⭐⭐ THE DELTA against the previous snapshot ⇒ ⭐⭐⭐ the new
//      conversations, the new messages, the new tickets;
//   ③ ⭐⭐⭐ THE NAME OF THE FILE ⇒ ⭐⭐⭐ the shape of the timestamp
//      with NO colon (it is valid on every system), and a second run
//      in the same second never overwrites the first;
//   ④ ⭐⭐⭐ THE TIMEOUT OF A QUERY ⇒ ⭐⭐⭐ a source that never
//      answers ends the wait (it does not hang the collector);
//   ⑤ ⭐⭐⭐ THE READ-ONLY PROMISE ⇒ ⭐⭐⭐ only a SELECT is ever run;
//   ⑥ ⭐⭐⭐ NO CREDENTIAL IS EVER PRINTED.
// ⛔⛔ AN INJECTED FAKE SOURCE ⇒ ⛔ no database, no network, no port,
//   no service ⇒ ⭐ the test is fast and it is deterministic.
// ============================================================

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  METRICS_QUERIES,
  METRICS_SCHEMA,
  assertReadOnlySql,
  collectSnapshot,
  computeDelta,
  findBaseline,
  formatSnapshot,
  metricsDirectory,
  parseArgs,
  redactSecrets,
  renderSnapshot,
  resolveOutputTarget,
  resolveSnapshotPath,
  snapshotFileName,
  writeSnapshot,
  type DiskUsage,
  type HealthProbe,
  type LogsStats,
  type MetricsQueryResult,
  type MetricsRow,
  type MetricsSnapshot,
  type MetricsSource,
} from '../../tools/wasl-metrics.ts';

/** ⭐⭐⭐ A temporary directory (cleaned up after every test). */
async function withTempDir(body: (directory: string) => void | Promise<void>): Promise<void> {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-metrics-'));
  try {
    await body(directory);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

/** ⭐⭐⭐ THE FAKE SOURCE — ⭐⭐⭐ it answers from a table, not from a database. */
interface FakeOptions {
  /** ⭐ The rows of every statement (the key is a part of the SQL). */
  readonly rows?: Readonly<Record<string, readonly MetricsRow[]>>;
  /** ⭐ When true, no statement ever answers (the timeout is tested). */
  readonly hang?: boolean;
  /** ⭐⭐⭐ When set, ONLY that statement never answers. */
  readonly hangSection?: string | null;
  readonly health?: HealthProbe;
  readonly logs?: LogsStats;
  readonly disk?: DiskUsage;
}

interface FakeSource {
  readonly source: MetricsSource;
  /** ⭐ Every statement the collector ran (the proof of the read-only promise). */
  readonly statements: string[];
  /** ⭐ The timeout the collector asked for (the proof of the timeout). */
  readonly timeouts: number[];
}

function fakeSource(options: FakeOptions = {}): FakeSource {
  const statements: string[] = [];
  const timeouts: number[] = [];
  const rows = options.rows ?? {};

  const pick = (sql: string): readonly MetricsRow[] => {
    if (sql.includes('from tenants')) return rows['tenants'] ?? [];
    if (sql.includes('from conversations')) return rows['conversations'] ?? [];
    if (sql.includes('from messages')) return rows['messages'] ?? [];
    if (sql.includes('from support_tickets')) return rows['tickets'] ?? [];
    if (sql.includes('pg_database_size')) return rows['database_size'] ?? [];
    return [];
  };

  const sectionOf = (sql: string): string => {
    if (sql.includes('from tenants')) return 'tenants';
    if (sql.includes('from conversations')) return 'conversations';
    if (sql.includes('from messages')) return 'messages';
    if (sql.includes('from support_tickets')) return 'tickets';
    if (sql.includes('pg_database_size')) return 'database_size';
    return 'unknown';
  };

  const source: MetricsSource = {
    database: 'wasl_fake',
    transport: 'injected',
    async query(sql: string, timeoutMs: number): Promise<MetricsQueryResult> {
      statements.push(sql);
      timeouts.push(timeoutMs);
      if (options.hang === true || options.hangSection === sectionOf(sql)) {
        // ⭐⭐⭐ a promise that never answers ⇒ the timeout must end it.
        await new Promise<never>(() => {});
      }
      return { rows: pick(sql) };
    },
    async health(): Promise<HealthProbe> {
      return (
        options.health ?? {
          reachable: true,
          http_status: 200,
          uptime_ms: 3_600_000,
          db_ok: true,
          schema_version: '008_phase04_tickets',
          error: null,
        }
      );
    },
    async diskUsage(): Promise<DiskUsage> {
      return options.disk ?? { free_bytes: 1_000_000, total_bytes: 10_000_000 };
    },
    async logsStats(): Promise<LogsStats> {
      return options.logs ?? { bytes: 2_048, files: 7 };
    },
  };
  return { source, statements, timeouts };
}

/** ⭐⭐⭐ THE THREE COMPANIES OF THE FIXTURE — ⭐⭐⭐ with a real shape. */
function fixtureRows(): Record<string, readonly MetricsRow[]> {
  return {
    tenants: [
      { id: 'tnt_alpha', status: 'active' },
      { id: 'tnt_beta', status: 'active' },
      { id: 'tnt_gamma', status: 'active' },
    ],
    conversations: [
      { tenant_id: 'tnt_alpha', state: 'open', conversation_count: 4 },
      { tenant_id: 'tnt_alpha', state: 'closed', conversation_count: 2 },
      { tenant_id: 'tnt_beta', state: 'open', conversation_count: 1 },
      { tenant_id: 'tnt_gamma', state: 'resolved', conversation_count: 3 },
    ],
    messages: [
      { tenant_id: 'tnt_alpha', message_count: 30 },
      { tenant_id: 'tnt_beta', message_count: 5 },
      { tenant_id: 'tnt_gamma', message_count: 12 },
    ],
    tickets: [
      { tenant_id: 'tnt_alpha', state: 'open', ticket_count: 2 },
      { tenant_id: 'tnt_alpha', state: 'resolved', ticket_count: 1 },
      { tenant_id: 'tnt_beta', state: 'closed', ticket_count: 1 },
    ],
    database_size: [{ database_bytes: '9002343' }],
  };
}

test('pf-17 — the local metrics collector: shape, delta, name, timeout', async (t) => {
  // ============================================================
  await t.test('⭐⭐⭐ ① the SHAPE of the snapshot', async () => {
    const fake = fakeSource({ rows: fixtureRows() });
    const snapshot = await collectSnapshot(fake.source, {
      now: new Date('2026-11-27T00:35:12.000Z'),
      queryTimeoutMs: 1_000,
    });

    // ⭐⭐⭐ the identity of the snapshot
    assert.equal(snapshot.schema, METRICS_SCHEMA, '⭐⭐⭐ the snapshot does not name its schema');
    assert.equal(
      snapshot.captured_at,
      '2026-11-27T00:35:12.000Z',
      '⭐⭐⭐ the snapshot does not carry the moment of the measurement',
    );
    assert.equal(snapshot.source.database, 'wasl_fake', '⭐⭐⭐ the snapshot does not name its source');
    assert.equal(snapshot.source.transport, 'injected', '⭐⭐⭐ the snapshot does not name the transport');
    assert.deepEqual(snapshot.errors, [], '⭐⭐⭐ the snapshot reports a failure that did not happen');
    assert.equal(snapshot.delta, null, '⭐⭐⭐ the snapshot invented a delta');

    // ⭐⭐⭐ the companies
    assert.equal(snapshot.tenants_total, 3, '⭐⭐⭐ the number of the companies is wrong');
    assert.equal(snapshot.tenants.length, 3, '⭐⭐⭐ the list of the companies is wrong');
    assert.deepEqual(
      snapshot.tenants.map((tenant) => tenant.tenant_id),
      ['tnt_alpha', 'tnt_beta', 'tnt_gamma'],
      '⭐⭐⭐ the companies are not sorted by their identifier',
    );

    // ⭐⭐⭐ the numbers of one company (the sum of the states of the source)
    const alpha = snapshot.tenants[0];
    assert.ok(alpha !== undefined, '⭐⭐⭐ the first company is missing');
    assert.equal(alpha.tenant_id, 'tnt_alpha', '⭐⭐⭐ the company is not the one of the fixture');
    assert.equal(alpha.conversations_total, 6, '⭐⭐⭐ the conversations of the company are wrong');
    assert.equal(alpha.conversations_open, 4, '⭐⭐⭐ the open conversations are wrong');
    assert.equal(alpha.conversations_closed, 2, '⭐⭐⭐ the closed conversations are wrong');
    assert.equal(alpha.messages_total, 30, '⭐⭐⭐ the messages of the company are wrong');
    assert.equal(alpha.tickets_total, 3, '⭐⭐⭐ the tickets of the company are wrong');
    assert.equal(alpha.tickets_active, 2, '⭐⭐⭐ the active tickets are wrong');
    assert.equal(alpha.tickets_closed, 1, '⭐⭐⭐ the closed tickets are wrong');
    assert.deepEqual(
      alpha.conversations_by_state,
      { open: 4, closed: 2 },
      '⭐⭐⭐ the states of the conversations are wrong',
    );
    assert.deepEqual(
      alpha.tickets_by_state,
      { open: 2, resolved: 1 },
      '⭐⭐⭐ the states of the tickets are wrong',
    );

    // ⭐⭐⭐ the totals (the sum of the companies)
    assert.equal(snapshot.totals.conversations_total, 10, '⭐⭐⭐ the total of the conversations is wrong');
    assert.equal(snapshot.totals.conversations_open, 5, '⭐⭐⭐ the total of the open conversations is wrong');
    assert.equal(snapshot.totals.conversations_closed, 5, '⭐⭐⭐ the total of the closed conversations is wrong');
    assert.equal(snapshot.totals.messages_total, 47, '⭐⭐⭐ the total of the messages is wrong');
    assert.equal(snapshot.totals.tickets_total, 4, '⭐⭐⭐ the total of the tickets is wrong');
    assert.equal(snapshot.totals.tickets_active, 2, '⭐⭐⭐ the total of the active tickets is wrong');
    assert.equal(snapshot.totals.tickets_closed, 2, '⭐⭐⭐ the total of the closed tickets is wrong');

    // ⭐⭐⭐ the storage
    assert.equal(snapshot.storage.database_bytes, 9002343, '⭐⭐⭐ the size of the database is wrong');
    assert.equal(snapshot.storage.logs_bytes, 2048, '⭐⭐⭐ the size of the logs is wrong');
    assert.equal(snapshot.storage.logs_files, 7, '⭐⭐⭐ the number of the log files is wrong');
    assert.equal(snapshot.storage.disk_free_bytes, 1_000_000, '⭐⭐⭐ the free space is wrong');

    // ⭐⭐⭐ the service (the uptime comes from the health endpoint)
    assert.equal(snapshot.service.reachable, true, '⭐⭐⭐ the service is not reachable');
    assert.equal(snapshot.service.http_status, 200, '⭐⭐⭐ the status of the service is wrong');
    assert.equal(snapshot.service.uptime_ms, 3_600_000, '⭐⭐⭐ the uptime is wrong');
    assert.equal(snapshot.service.db_ok, true, '⭐⭐⭐ the state of the database is wrong');
    assert.equal(
      snapshot.service.schema_version,
      '008_phase04_tickets',
      '⭐⭐⭐ the version of the schema is wrong',
    );

    // ⭐⭐⭐ the table carries the numbers it measured
    const table = formatSnapshot(snapshot);
    assert.match(table, /tnt_alpha/, '⭐⭐⭐ the table does not name the company');
    assert.match(table, /9002343/, '⭐⭐⭐ the table does not carry the size of the database');
    assert.match(table, /47/, '⭐⭐⭐ the table does not carry the total of the messages');
  });

  // ============================================================
  await t.test('⭐⭐⭐ ② the DELTA against the previous snapshot', async () => {
    await withTempDir(async (directory) => {
      // ⭐⭐⭐ the baseline: the same fixture, with fewer rows.
      const before = fakeSource({
        rows: {
          tenants: fixtureRows()['tenants'],
          conversations: [{ tenant_id: 'tnt_alpha', state: 'open', conversation_count: 2 }],
          messages: [{ tenant_id: 'tnt_alpha', message_count: 20 }],
          tickets: [{ tenant_id: 'tnt_alpha', state: 'open', ticket_count: 1 }],
          database_size: [{ database_bytes: '8000000' }],
        },
      });
      const baselineSnapshot = await collectSnapshot(before.source, {
        now: new Date('2026-11-27T00:00:00.000Z'),
      });
      const baselineFile = resolveSnapshotPath(directory, new Date('2026-11-27T00:00:00.000Z'));
      writeSnapshot(baselineSnapshot, baselineFile);

      // ⭐⭐⭐ the new measurement.
      const after = fakeSource({ rows: fixtureRows() });
      const snapshot = await collectSnapshot(after.source, {
        now: new Date('2026-11-27T00:35:12.000Z'),
      });

      // ⭐⭐⭐ the baseline is FOUND in the folder (without --since).
      const baseline = findBaseline(directory, null, null);
      assert.ok(baseline !== null, '⭐⭐⭐ the baseline was not found in the folder');
      assert.equal(
        baseline.file,
        '2026-11-27T00-00-00Z.json',
        '⭐⭐⭐ the baseline is not the file of the folder',
      );

      const delta = computeDelta(snapshot, baseline.snapshot, baseline.file);
      // ⭐⭐⭐ 10 - 2 = 8 conversations · 47 - 20 = 27 messages · 4 - 1 = 3 tickets
      assert.equal(delta.conversations_new, 8, '⭐⭐⭐ the new conversations are wrong');
      assert.equal(delta.messages_new, 27, '⭐⭐⭐ the new messages are wrong');
      assert.equal(delta.tickets_new, 3, '⭐⭐⭐ the new tickets are wrong');
      assert.equal(
        delta.baseline_captured_at,
        '2026-11-27T00:00:00.000Z',
        '⭐⭐⭐ the delta does not name the moment of the baseline',
      );

      // ⭐⭐⭐ the delta per company (the useful part for the operator).
      const alpha = delta.by_tenant.find((entry) => entry.tenant_id === 'tnt_alpha');
      assert.ok(alpha !== undefined, '⭐⭐⭐ the delta lost the company');
      assert.equal(alpha.conversations_new, 4, '⭐⭐⭐ the new conversations of the company are wrong');
      assert.equal(alpha.messages_new, 10, '⭐⭐⭐ the new messages of the company are wrong');
      assert.equal(alpha.tickets_new, 2, '⭐⭐⭐ the new tickets of the company are wrong');

      const beta = delta.by_tenant.find((entry) => entry.tenant_id === 'tnt_beta');
      assert.ok(beta !== undefined, '⭐⭐⭐ the delta lost the second company');
      assert.equal(beta.conversations_new, 1, '⭐⭐⭐ the new conversations of the second company are wrong');
      assert.equal(beta.messages_new, 5, '⭐⭐⭐ the new messages of the second company are wrong');

      // ⭐⭐⭐ --since picks the baseline of that moment (and only that one).
      const older = findBaseline(directory, '2026-11-26T23:00:00.000Z', null);
      assert.equal(older, null, '⭐⭐⭐ a baseline before the moment was accepted');

      // ⭐⭐⭐ a snapshot that is attached to its delta.
      const attached: MetricsSnapshot = { ...snapshot, delta };
      assert.equal(attached.delta?.conversations_new, 8, '⭐⭐⭐ the attached delta is wrong');
      const table = formatSnapshot(attached);
      assert.match(table, /محادثات جديدة: 8/, '⭐⭐⭐ the table does not carry the new conversations');
      assert.match(table, /رسائل جديدة: 27/, '⭐⭐⭐ the table does not carry the new messages');
      assert.match(table, /تذاكر جديدة: 3/, '⭐⭐⭐ the table does not carry the new tickets');
    });
  });

  // ============================================================
  await t.test('⭐⭐⭐ ③ the NAME of the file (and no colon)', async () => {
    // ⭐⭐⭐ the shape of the name.
    const name = snapshotFileName(new Date('2026-11-27T00:35:12.123Z'));
    assert.equal(name, '2026-11-27T00-35-12Z.json', '⭐⭐⭐ the name of the file is wrong');
    assert.ok(!name.includes(':'), '⭐⭐⭐ the name of the file holds a colon');
    assert.match(
      name,
      /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}Z\.json$/,
      '⭐⭐⭐ the name of the file does not keep the shape of the timestamp',
    );

    await withTempDir(async (directory) => {
      // ⭐⭐⭐ the second run of the same second NEVER overwrites the first.
      const moment = new Date('2026-11-27T00:35:12.000Z');
      const first = resolveSnapshotPath(directory, moment);
      // ⭐⭐⭐ the first file EXISTS ⇒ the second run must step aside.
      fs.writeFileSync(first, '{}\n', 'utf8');
      const second = resolveSnapshotPath(directory, moment);
      assert.notEqual(first, second, '⭐⭐⭐ the second run overwrites the first');
      assert.ok(!first.includes(':'), '⭐⭐⭐ the path of the file holds a colon');
      assert.match(
        path.basename(first),
        /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}Z\.json$/,
        '⭐⭐⭐ the name of the file does not keep the shape of the timestamp',
      );
      assert.match(
        path.basename(second),
        /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}Z(-\d+)?\.json$/,
        '⭐⭐⭐ the name of the second file does not keep the shape of the timestamp',
      );

      // ⭐⭐⭐ the file that is written holds the snapshot itself.
      const fake = fakeSource({ rows: fixtureRows() });
      const snapshot = await collectSnapshot(fake.source, { now: moment });
      writeSnapshot(snapshot, first);
      assert.ok(fs.existsSync(first), '⭐⭐⭐ the file was not written');
      const written = JSON.parse(fs.readFileSync(first, 'utf8')) as MetricsSnapshot;
      assert.equal(written.schema, METRICS_SCHEMA, '⭐⭐⭐ the written file does not name its schema');
      assert.equal(written.totals.messages_total, 47, '⭐⭐⭐ the written file lost the numbers');
    });
  });

  // ============================================================
  await t.test('⭐⭐⭐ ④ the TIMEOUT of a query', async () => {
    const fake = fakeSource({ hang: true });
    const started = Date.now();
    const snapshot = await collectSnapshot(fake.source, {
      now: new Date('2026-11-27T00:35:12.000Z'),
      queryTimeoutMs: 60,
    });
    const elapsed = Date.now() - started;

    // ⭐⭐⭐ the wait ended (the collector did not hang).
    assert.ok(elapsed < 10_000, `⭐⭐⭐ the collector waited ${elapsed} ms instead of ending the wait`);
    assert.equal(snapshot.errors.length, 5, '⭐⭐⭐ the five statements did not all fail');
    for (const failure of snapshot.errors) {
      assert.equal(failure.code, 'metrics_timeout', '⭐⭐⭐ the failure does not name the timeout');
      assert.match(failure.message, /metrics_timeout/, '⭐⭐⭐ the message does not name the timeout');
    }

    // ⭐⭐⭐ the timeout the collector asked for is the one it was given.
    assert.equal(fake.timeouts.length, 5, '⭐⭐⭐ the collector did not run the five statements');
    for (const timeout of fake.timeouts) {
      assert.equal(timeout, 60, '⭐⭐⭐ the timeout of the source is not the one of the collector');
    }

    // ⭐⭐⭐ a section that was not read is `null` — ⭐⭐⭐ never a zero.
    assert.equal(snapshot.tenants_total, null, '⭐⭐⭐ the number of the companies is a zero, not a null');
    assert.equal(snapshot.storage.database_bytes, null, '⭐⭐⭐ the size of the database is a zero, not a null');
    assert.equal(snapshot.totals.messages_total, null, '⭐⭐⭐ the total of the messages is a zero, not a null');
    assert.equal(
      snapshot.totals.conversations_total,
      null,
      '⭐⭐⭐ the total of the conversations is a zero, not a null',
    );
    assert.equal(snapshot.tenants.length, 0, '⭐⭐⭐ the list of the companies is not empty');
  });

  // ============================================================
  await t.test('⭐⭐⭐ ④-ب the TIMEOUT of ONE query leaves the other sections known', async () => {
    // ⭐⭐⭐ only the messages statement hangs.
    const fake = fakeSource({ rows: fixtureRows(), hangSection: 'messages' });
    const snapshot = await collectSnapshot(fake.source, {
      now: new Date('2026-11-27T00:35:12.000Z'),
      queryTimeoutMs: 60,
    });

    assert.equal(snapshot.errors.length, 1, '⭐⭐⭐ more than one section failed');
    assert.equal(snapshot.errors[0]?.section, 'messages', '⭐⭐⭐ the wrong section failed');
    assert.equal(snapshot.errors[0]?.code, 'metrics_timeout', '⭐⭐⭐ the failure does not name the timeout');

    // ⭐⭐⭐ the section that failed is `null` — ⭐⭐⭐ and only that one.
    assert.equal(snapshot.totals.messages_total, null, '⭐⭐⭐ the messages are a zero, not a null');
    assert.equal(
      snapshot.totals.conversations_total,
      10,
      '⭐⭐⭐ the conversations were lost because another section failed',
    );
    assert.equal(snapshot.totals.tickets_total, 4, '⭐⭐⭐ the tickets are not the four of the fixture');
    assert.equal(snapshot.tenants_total, 3, '⭐⭐⭐ the number of the companies is not three');
    assert.equal(
      snapshot.tenants[0]?.messages_total,
      null,
      '⭐⭐⭐ the messages of a company are a zero, not a null',
    );
    assert.equal(
      snapshot.tenants[0]?.conversations_total,
      6,
      '⭐⭐⭐ the conversations of a company were lost',
    );

    // ⭐⭐⭐ and the table says "غير متاح" and never a zero.
    const table = formatSnapshot(snapshot);
    assert.match(table, /الرسائل: غير متاح/, '⭐⭐⭐ the table does not say that the messages are unknown');
  });

  // ============================================================
  await t.test('⭐⭐⭐ ⑤ the READ-ONLY promise', () => {
    // ⭐⭐⭐ every statement of the collector is a SELECT.
    for (const [name, sql] of Object.entries(METRICS_QUERIES)) {
      assert.doesNotThrow(() => assertReadOnlySql(sql), `⭐⭐⭐ the statement ${name} was refused`);
      assert.match(sql, /^select\b/i, `⭐⭐⭐ the statement ${name} is not a select`);
    }

    // ⭐⭐⭐ and the guard refuses everything else.
    for (const sql of [
      'insert into tenants (id) values ($1)',
      'update tenants set status = $1',
      'delete from messages',
      'drop table messages',
      'alter table messages add column x text',
      'create index ix on messages (id)',
      'truncate messages',
      'grant select on messages to public',
      'select 1; delete from messages',
      'select 1; select 2',
    ]) {
      assert.throws(
        () => assertReadOnlySql(sql),
        /metrics_sql_not_read_only/,
        `⭐⭐⭐ the collector accepted a statement that writes: ${sql}`,
      );
    }

    // ⭐⭐⭐ a trailing semicolon is still one statement.
    assert.doesNotThrow(
      () => assertReadOnlySql('select id from tenants;'),
      '⭐⭐⭐ the collector refused a single statement with a semicolon',
    );

    // ⭐⭐⭐ the source of the tool holds no statement that writes.
    const toolSource = fs.readFileSync(
      path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'tools', 'wasl-metrics.ts'),
      'utf8',
    );
    for (const forbidden of ['insert into', 'update ', 'delete from', 'drop ', 'alter table', 'create table']) {
      assert.ok(
        !toolSource.toLowerCase().includes(forbidden),
        `⭐⭐⭐ the source of the tool holds the words "${forbidden}"`,
      );
    }
  });

  // ============================================================
  await t.test('⭐⭐⭐ ⑦ the FLAGS of the command (without a database)', async () => {
    // ⭐⭐⭐ the flags are read as they are written.
    const options = parseArgs([
      '--out',
      '/tmp/wasl-metrics-out',
      '--json',
      '--since',
      '2026-11-27T00:00:00Z',
      '--timeout',
      '250',
      '--health-timeout',
      '900',
    ]);
    assert.equal(options.out, '/tmp/wasl-metrics-out', '⭐⭐⭐ the flag --out was not read');
    assert.equal(options.json, true, '⭐⭐⭐ the flag --json was not read');
    assert.equal(options.since, '2026-11-27T00:00:00Z', '⭐⭐⭐ the flag --since was not read');
    assert.equal(options.queryTimeoutMs, 250, '⭐⭐⭐ the flag --timeout was not read');
    assert.equal(options.healthTimeoutMs, 900, '⭐⭐⭐ the flag --health-timeout was not read');
    assert.deepEqual(options.unknown, [], '⭐⭐⭐ a known flag was refused');

    // ⭐⭐⭐ an unknown flag is named (and refused by the command).
    assert.deepEqual(
      parseArgs(['--nonsense']).unknown,
      ['--nonsense'],
      '⭐⭐⭐ an unknown flag was not named',
    );

    // ⭐⭐⭐ without --out the file goes to logs/metrics.
    const root = '/tmp/wasl-metrics-root';
    const now = new Date('2026-11-27T00:35:12.000Z');
    const byDefault = resolveOutputTarget(null, root, now);
    assert.equal(
      byDefault.target,
      path.join(root, 'logs', 'metrics', '2026-11-27T00-35-12Z.json'),
      '⭐⭐⭐ the default target is not logs/metrics',
    );
    assert.equal(
      byDefault.directory,
      metricsDirectory(root),
      '⭐⭐⭐ the default folder of the baseline is not logs/metrics',
    );

    // ⭐⭐⭐ --out with a folder ⇒ the file goes inside it.
    const intoFolder = resolveOutputTarget('/tmp/wasl-metrics-folder/', root, now);
    assert.equal(
      intoFolder.target,
      path.join('/tmp/wasl-metrics-folder', '2026-11-27T00-35-12Z.json'),
      '⭐⭐⭐ the file did not go inside the folder of --out',
    );
    assert.equal(
      intoFolder.directory,
      path.resolve('/tmp/wasl-metrics-folder'),
      '⭐⭐⭐ the folder of the baseline is not the folder of --out',
    );

    // ⭐⭐⭐ --out with a file ⇒ the file goes there.
    const intoFile = resolveOutputTarget('/tmp/wasl-metrics-one.json', root, now);
    assert.equal(intoFile.target, '/tmp/wasl-metrics-one.json', '⭐⭐⭐ the file of --out was not honoured');
    assert.equal(
      intoFile.directory,
      metricsDirectory(root),
      '⭐⭐⭐ the folder of the baseline changed with a file target',
    );

    // ⭐⭐⭐ --json prints the snapshot and nothing else.
    const fake = fakeSource({ rows: fixtureRows() });
    const snapshot = await collectSnapshot(fake.source, { now });
    const asJson = renderSnapshot(snapshot, true);
    const parsed = JSON.parse(asJson) as MetricsSnapshot;
    assert.deepEqual(parsed, snapshot, '⭐⭐⭐ the JSON output is not the snapshot itself');
    assert.ok(
      !asJson.includes('====='),
      '⭐⭐⭐ the JSON output carries the table of the human branch',
    );
    const asTable = renderSnapshot(snapshot, false);
    assert.ok(asTable.includes('====='), '⭐⭐⭐ the human output does not carry the table');
  });

  // ============================================================
  await t.test('⭐⭐⭐ ⑥ no CREDENTIAL is ever printed', () => {
    // ⭐⭐⭐ the password of a connection string is masked.
    const masked = redactSecrets(
      'postgresql://wasl_app:SuperSecretPassword@127.0.0.1:5432/wasl_local',
    );
    assert.ok(!masked.includes('SuperSecretPassword'), '⭐⭐⭐ the password reached the output');
    assert.match(masked, /\*\*\*/, '⭐⭐⭐ the password was not masked at all');

    // ⭐⭐⭐ and so is a `password=` of any shape.
    const maskedEquals = redactSecrets('password=hunter2 rest');
    assert.ok(!maskedEquals.includes('hunter2'), '⭐⭐⭐ the password reached the output');
    assert.match(maskedEquals, /password=\*\*\*/, '⭐⭐⭐ the password was not masked at all');

    // ⭐⭐⭐ the table of a snapshot whose failure carries a credential.
    const snapshot: MetricsSnapshot = {
      schema: METRICS_SCHEMA,
      captured_at: '2026-11-27T00:35:12.000Z',
      source: { database: 'wasl_local', transport: 'local-socket' },
      tenants_total: null,
      tenants: [],
      totals: {
        conversations_total: 0,
        conversations_open: 0,
        conversations_closed: 0,
        conversations_by_state: {},
        messages_total: 0,
        tickets_total: 0,
        tickets_active: 0,
        tickets_closed: 0,
        tickets_by_state: {},
      },
      storage: {
        database_bytes: null,
        logs_bytes: null,
        logs_files: null,
        disk_free_bytes: null,
        disk_total_bytes: null,
      },
      service: {
        reachable: false,
        http_status: null,
        uptime_ms: null,
        db_ok: null,
        schema_version: null,
        error: 'connection failed for postgresql://wasl_app:SuperSecretPassword@127.0.0.1:5432/wasl_local',
      },
      delta: null,
      errors: [],
    };
    const table = formatSnapshot(snapshot);
    assert.ok(
      !table.includes('SuperSecretPassword'),
      '⭐⭐⭐ the table printed the password of the connection',
    );
  });
});
