// ============================================================
// WASL AI — pf-31 — the guard of the operational checklist
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ THE CHECKLIST IS A PURE FUNCTION of the probes ⇒ ⭐⭐⭐ the
//      probes are injected ⇒ ⭐⭐⭐ so the whole logic is proved
//      WITHOUT PostgreSQL and WITHOUT the network;
//   ② ⭐⭐⭐ EVERY MISSING PRECONDITION CARRIES ITS EXACT FIX ⇒ ⭐⭐⭐
//      no line of the checklist is ever a dead end;
//   ③ ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT: 1 when a precondition is
//      missing, 0 when every one of them is met;
//   ④ ⭐⭐⭐ THE TOOL IS READ-ONLY ⇒ ⭐⭐⭐ the source holds no
//      writing API and its only statement is a `select`;
//   ⑤ ⭐⭐⭐ THE WARNING IS NOT A FAILURE ⇒ ⭐⭐⭐ a warning never
//      changes the exit code.
// ⛔ No database and no network: every probe below is a fake.
// ⛔ The one subprocess it starts talks to a CLOSED local port ⇒ ⭐⭐⭐
//   it never touches PostgreSQL and never touches the service.
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  buildChecklist,
  exitCodeFor,
  formatBytes,
  nodeMajor,
  READ_ONLY_SQL,
  renderChecklist,
  scramCompute,
  type CheckItem,
  type CredentialsFacts,
  type DatabaseFacts,
  type DiskFacts,
  type HealthAnswer,
  type MigrationFacts,
  type OpsEnvironment,
  type OpsProbes,
} from '../../tools/wasl-ops-check.ts';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TOOL = path.join(REPO, 'tools', 'wasl-ops-check.ts');

/** ⭐ A port that nothing listens on ⇒ the probe is refused at once. */
const DEAD_PORT = '45999';

// ============================================================
// ⭐⭐⭐ The fakes — every one of them is written by hand
// ============================================================

const HEALTHY_CREDENTIALS: CredentialsFacts = {
  present: true,
  parseable: true,
  hasAppPassword: true,
  hasOwnerPassword: true,
};

const HEALTHY_MIGRATIONS: MigrationFacts = {
  shipped: ['001_foundation', '008_phase04_tickets'],
  latest: '008_phase04_tickets',
};

const HEALTHY_DATABASE: DatabaseFacts = {
  schemaVersion: '008_phase04_tickets',
  appliedMigrations: 2,
  sizeBytes: 9002343,
  error: null,
};

const HEALTHY_DISK: DiskFacts = {
  freeBytes: 464 * 1024 * 1024 * 1024,
  totalBytes: 500 * 1024 * 1024 * 1024,
};

const HEALTHY_HEALTH: HealthAnswer = {
  status: 200,
  body: {
    ok: true,
    service: 'wasl-local-api',
    db_ok: true,
    schema_version: '008_phase04_tickets',
  },
};

interface ProbeOverrides {
  readonly nodeVersion?: string;
  readonly tcpReachable?: boolean;
  readonly credentials?: CredentialsFacts;
  readonly health?: HealthAnswer;
  readonly database?: DatabaseFacts;
  readonly disk?: DiskFacts;
  readonly migrations?: MigrationFacts;
}

/** ⭐⭐⭐ The fake probes — the default of each one is a healthy machine. */
function fakeProbes(overrides: ProbeOverrides = {}): OpsProbes {
  return {
    nodeVersion: () => overrides.nodeVersion ?? '22.19.0',
    tcpReachable: async () => overrides.tcpReachable ?? true,
    credentials: () => overrides.credentials ?? HEALTHY_CREDENTIALS,
    health: async () => overrides.health ?? HEALTHY_HEALTH,
    database: async () => overrides.database ?? HEALTHY_DATABASE,
    disk: () => overrides.disk ?? HEALTHY_DISK,
    migrations: () => overrides.migrations ?? HEALTHY_MIGRATIONS,
  };
}

/** ⭐⭐⭐ The environment of the tests (the thresholds are the real ones). */
function testEnvironment(overrides: Partial<OpsEnvironment> = {}): OpsEnvironment {
  return {
    repoRoot: REPO,
    pgHost: '127.0.0.1',
    pgPort: 5432,
    pgDatabase: 'wasl_local',
    pgUser: 'postgres',
    serverHost: '127.0.0.1',
    serverPort: 8787,
    credentialsFile: path.join(REPO, '.local', 'pg-credentials.json'),
    timeoutMs: 50,
    minNodeMajor: 22,
    minDiskFreeBytes: 512 * 1024 * 1024,
    warnDiskFreeBytes: 2 * 1024 * 1024 * 1024,
    dbSizeWarnBytes: 21822490,
    dbSizeCriticalBytes: 29096654,
    ...overrides,
  };
}

/** ⭐ The one line of the checklist. */
function lineOf(items: readonly CheckItem[], id: string): CheckItem {
  const found = items.find((entry) => entry.id === id);
  assert.ok(found !== undefined, `the checklist has no line "${id}"`);
  return found!;
}

// ============================================================
// ⭐⭐⭐ ① the checklist is a pure function of the probes
// ============================================================

test('pf-31 — the operational checklist', async (t) => {
  await t.test('⭐⭐⭐ ① a HEALTHY machine passes every line and exits 0', async () => {
    const items = await buildChecklist(testEnvironment(), fakeProbes());
    for (const entry of items) {
      assert.equal(
        entry.status,
        'ok',
        `the line "${entry.id}" is ${entry.status} on a healthy machine: ${entry.detail}`,
      );
    }
    assert.equal(items.length, 9, '⭐⭐⭐ the checklist does not hold its nine lines');
    assert.equal(exitCodeFor(items), 0, '⭐⭐⭐ a healthy machine does not exit 0');
  });

  await t.test('⭐⭐⭐ ① the checklist names every precondition it checks', async () => {
    const items = await buildChecklist(testEnvironment(), fakeProbes());
    const ids = items.map((entry) => entry.id);
    for (const expected of [
      'node',
      'postgres',
      'credentials',
      'service',
      'db_ok',
      'schema',
      'migrations',
      'disk',
      'database_size',
    ]) {
      assert.ok(ids.includes(expected), `⭐⭐⭐ the checklist has no line "${expected}"`);
    }
  });

  await t.test('⭐⭐⭐ ① the rendering shows every line and the summary', async () => {
    const items = await buildChecklist(testEnvironment(), fakeProbes());
    const rendered = renderChecklist(items);
    for (const entry of items) {
      assert.ok(
        rendered.includes(entry.label),
        `⭐⭐⭐ the rendering does not name the line "${entry.label}"`,
      );
    }
    assert.match(rendered, /the summary: 9 ready · 0 broken/, '⭐⭐⭐ the summary is wrong');
  });

  // ============================================================
  // ⭐⭐⭐ ② every missing precondition carries its exact fix
  // ============================================================

  await t.test('⭐⭐⭐ ② the Node version is too old ⇒ the line fails with its fix', async () => {
    const items = await buildChecklist(
      testEnvironment(),
      fakeProbes({ nodeVersion: '18.20.4' }),
    );
    const line = lineOf(items, 'node');
    assert.equal(line.status, 'fail', '⭐⭐⭐ an old Node did not fail the line');
    assert.match(line.detail, /18\.20\.4/, '⭐⭐⭐ the line does not show the version it found');
    assert.ok(line.fix !== null, '⭐⭐⭐ the failed line carries no fix');
    assert.match(line.fix!, /node --version/, '⭐⭐⭐ the fix does not name the command');
    assert.equal(exitCodeFor(items), 1, '⭐⭐⭐ a missing precondition does not exit 1');
  });

  await t.test('⭐⭐⭐ ② PostgreSQL does not answer ⇒ the fix starts the cluster', async () => {
    const items = await buildChecklist(
      testEnvironment(),
      fakeProbes({
        tcpReachable: false,
        database: {
          schemaVersion: null,
          appliedMigrations: 0,
          sizeBytes: null,
          error: 'pg_socket_ECONNREFUSED',
        },
      }),
    );
    const line = lineOf(items, 'postgres');
    assert.equal(line.status, 'fail', '⭐⭐⭐ a dead PostgreSQL did not fail the line');
    assert.ok(line.fix !== null, '⭐⭐⭐ the failed line carries no fix');
    assert.match(line.fix!, /pg_ctlcluster 15 main start/, '⭐⭐⭐ the fix does not start the cluster');
    assert.match(line.fix!, /pg_isready/, '⭐⭐⭐ the fix does not check the cluster');
  });

  await t.test('⭐⭐⭐ ② the credentials file is missing ⇒ the fix is the setup', async () => {
    const items = await buildChecklist(
      testEnvironment(),
      fakeProbes({
        credentials: {
          present: false,
          parseable: false,
          hasAppPassword: false,
          hasOwnerPassword: false,
        },
      }),
    );
    const line = lineOf(items, 'credentials');
    assert.equal(line.status, 'fail', '⭐⭐⭐ a missing credentials file did not fail the line');
    assert.match(line.detail, /MISSING/, '⭐⭐⭐ the line does not say the file is missing');
    assert.ok(line.fix !== null, '⭐⭐⭐ the failed line carries no fix');
    assert.match(line.fix!, /npm run db:setup/, '⭐⭐⭐ the fix is not the setup command');
  });

  await t.test('⭐⭐⭐ ② the service does not answer ⇒ the fix starts it', async () => {
    const items = await buildChecklist(
      testEnvironment(),
      fakeProbes({ health: { status: 0, body: null } }),
    );
    const line = lineOf(items, 'service');
    assert.equal(line.status, 'fail', '⭐⭐⭐ a silent service did not fail the line');
    assert.match(line.detail, /000/, '⭐⭐⭐ the line does not show the empty answer');
    assert.ok(line.fix !== null, '⭐⭐⭐ the failed line carries no fix');
    assert.match(line.fix!, /npm run start:local/, '⭐⭐⭐ the fix does not start the service');
    // ⭐⭐⭐ and the line of the database cannot be measured ⇒ it is skipped.
    assert.equal(lineOf(items, 'db_ok').status, 'skip', '⭐⭐⭐ the db_ok line was not skipped');
  });

  await t.test('⭐⭐⭐ ② the service answers 503 ⇒ the database is the culprit', async () => {
    const items = await buildChecklist(
      testEnvironment(),
      fakeProbes({
        health: {
          status: 503,
          body: { ok: false, db_ok: false, schema_version: null },
        },
      }),
    );
    const line = lineOf(items, 'service');
    assert.equal(line.status, 'fail', '⭐⭐⭐ a 503 did not fail the line');
    assert.match(line.detail, /503/, '⭐⭐⭐ the line does not show the code');
    assert.ok(line.fix !== null, '⭐⭐⭐ the failed line carries no fix');
    assert.match(line.fix!, /pg_ctlcluster/, '⭐⭐⭐ the fix does not mention the database');
  });

  await t.test('⭐⭐⭐ ② db_ok is false ⇒ the fix names the setup and the service', async () => {
    const items = await buildChecklist(
      testEnvironment(),
      fakeProbes({
        health: { status: 200, body: { ok: false, db_ok: false, schema_version: null } },
      }),
    );
    const line = lineOf(items, 'db_ok');
    assert.equal(line.status, 'fail', '⭐⭐⭐ a false db_ok did not fail the line');
    assert.ok(line.fix !== null, '⭐⭐⭐ the failed line carries no fix');
    assert.match(line.fix!, /npm run db:setup/, '⭐⭐⭐ the fix does not name the setup');
    assert.match(line.fix!, /npm run start:local/, '⭐⭐⭐ the fix does not name the service');
  });

  await t.test('⭐⭐⭐ ② the schema is behind the repository ⇒ the fix is the setup', async () => {
    const items = await buildChecklist(
      testEnvironment(),
      fakeProbes({
        health: { status: 200, body: { ok: true, db_ok: true, schema_version: '007_phase02_crm' } },
        database: {
          schemaVersion: '007_phase02_crm',
          appliedMigrations: 1,
          sizeBytes: 100,
          error: null,
        },
      }),
    );
    const line = lineOf(items, 'schema');
    assert.equal(line.status, 'fail', '⭐⭐⭐ an old schema did not fail the line');
    assert.match(line.detail, /007_phase02_crm/, '⭐⭐⭐ the line does not show the schema it found');
    assert.match(line.detail, /008_phase04_tickets/, '⭐⭐⭐ the line does not show the expected one');
    assert.ok(line.fix !== null, '⭐⭐⭐ the failed line carries no fix');
    assert.match(line.fix!, /npm run db:setup/, '⭐⭐⭐ the fix is not the setup command');
  });

  await t.test('⭐⭐⭐ ② the migrations are behind ⇒ the line says how many are missing', async () => {
    const items = await buildChecklist(
      testEnvironment(),
      fakeProbes({
        database: {
          schemaVersion: '001_foundation',
          appliedMigrations: 1,
          sizeBytes: 100,
          error: null,
        },
      }),
    );
    const line = lineOf(items, 'migrations');
    assert.equal(line.status, 'fail', '⭐⭐⭐ a missing migration did not fail the line');
    assert.match(line.detail, /1 applied of 2 shipped/, '⭐⭐⭐ the line does not count the migrations');
    assert.ok(line.fix !== null, '⭐⭐⭐ the failed line carries no fix');
    assert.match(line.fix!, /npm run db:setup/, '⭐⭐⭐ the fix is not the setup command');
  });

  await t.test('⭐⭐⭐ ② the disk is full ⇒ the fix measures the backups', async () => {
    const items = await buildChecklist(
      testEnvironment(),
      fakeProbes({
        disk: { freeBytes: 1024 * 1024, totalBytes: 500 * 1024 * 1024 * 1024 },
      }),
    );
    const line = lineOf(items, 'disk');
    assert.equal(line.status, 'fail', '⭐⭐⭐ a full disk did not fail the line');
    assert.ok(line.fix !== null, '⭐⭐⭐ the failed line carries no fix');
    assert.match(line.fix!, /du -sh \.local\/backups/, '⭐⭐⭐ the fix does not name the measurement');
  });

  await t.test('⭐⭐⭐ ② the database is over the critical threshold ⇒ the line fails', async () => {
    const items = await buildChecklist(
      testEnvironment(),
      fakeProbes({
        database: {
          schemaVersion: '008_phase04_tickets',
          appliedMigrations: 2,
          sizeBytes: 29096655,
          error: null,
        },
      }),
    );
    const line = lineOf(items, 'database_size');
    assert.equal(line.status, 'fail', '⭐⭐⭐ an oversized database did not fail the line');
    assert.match(line.detail, /29096655/, '⭐⭐⭐ the line does not show the size it found');
    assert.ok(line.fix !== null, '⭐⭐⭐ the failed line carries no fix');
  });

  await t.test('⭐⭐⭐ ② EVERY failed line carries a fix that names a command', async () => {
    const broken = await buildChecklist(
      testEnvironment(),
      fakeProbes({
        nodeVersion: '16.0.0',
        tcpReachable: false,
        credentials: {
          present: false,
          parseable: false,
          hasAppPassword: false,
          hasOwnerPassword: false,
        },
        health: { status: 0, body: null },
        disk: { freeBytes: 1024, totalBytes: 1024 },
        database: {
          schemaVersion: null,
          appliedMigrations: 0,
          sizeBytes: null,
          error: 'pg_socket_ECONNREFUSED',
        },
      }),
    );
    const failed = broken.filter((entry) => entry.status === 'fail');
    assert.ok(failed.length >= 4, '⭐⭐⭐ the broken machine did not fail several lines');
    for (const entry of failed) {
      assert.ok(entry.fix !== null, `⭐⭐⭐ the failed line "${entry.id}" carries no fix`);
      assert.ok(
        entry.fix!.length > 10,
        `⭐⭐⭐ the fix of the line "${entry.id}" is too short to be an instruction`,
      );
    }
  });

  // ============================================================
  // ⭐⭐⭐ ③ the exit code is the contract
  // ============================================================

  await t.test('⭐⭐⭐ ③ the exit code is 1 when a precondition is missing', () => {
    const healthy: CheckItem[] = [
      { id: 'a', label: 'a', status: 'ok', detail: '', fix: null },
      { id: 'b', label: 'b', status: 'warn', detail: '', fix: null },
      { id: 'c', label: 'c', status: 'skip', detail: '', fix: null },
    ];
    assert.equal(exitCodeFor(healthy), 0, '⭐⭐⭐ a warning changed the exit code');
    const broken: CheckItem[] = [
      ...healthy,
      { id: 'd', label: 'd', status: 'fail', detail: '', fix: 'the fix' },
    ];
    assert.equal(exitCodeFor(broken), 1, '⭐⭐⭐ a failure did not change the exit code');
  });

  await t.test('⭐⭐⭐ ③ a WARNING never changes the exit code', async () => {
    const items = await buildChecklist(
      testEnvironment(),
      fakeProbes({
        credentials: {
          present: true,
          parseable: true,
          hasAppPassword: true,
          hasOwnerPassword: false,
        },
        database: {
          schemaVersion: '008_phase04_tickets',
          appliedMigrations: 9,
          sizeBytes: 22000000,
          error: null,
        },
      }),
    );
    const warned = items.filter((entry) => entry.status === 'warn');
    assert.ok(warned.length >= 3, '⭐⭐⭐ the machine did not warn');
    for (const entry of warned) {
      assert.ok(entry.fix !== null, `⭐⭐⭐ the warning "${entry.id}" carries no fix`);
    }
    assert.equal(exitCodeFor(items), 0, '⭐⭐⭐ a warning changed the exit code');
  });

  await t.test('⭐⭐⭐ ③ the command exits 1 when a precondition is missing', () => {
    // ⭐⭐⭐ The command talks to a CLOSED local port ⇒ ⭐⭐⭐ it never
    //   touches PostgreSQL and never touches the running service.
    const run = runTool(['--repo', REPO], {
      WASL_PG_HOST: '127.0.0.1',
      WASL_PG_PORT: DEAD_PORT,
      WASL_SERVER_HOST: '127.0.0.1',
      WASL_SERVER_PORT: DEAD_PORT,
    });
    assert.equal(run.status, 1, '⭐⭐⭐ the command did not exit 1');
    assert.match(run.stdout, /fix:/, '⭐⭐⭐ the command printed no fix');
    assert.match(run.stdout, /npm run start:local/, '⭐⭐⭐ the command did not name the fix');
  });

  await t.test('⭐⭐⭐ ③ the command prints the JSON of the checklist', () => {
    const run = runTool(['--repo', REPO, '--json'], {
      WASL_PG_HOST: '127.0.0.1',
      WASL_PG_PORT: DEAD_PORT,
      WASL_SERVER_HOST: '127.0.0.1',
      WASL_SERVER_PORT: DEAD_PORT,
    });
    assert.equal(run.status, 1, '⭐⭐⭐ the command did not exit 1');
    const parsed = JSON.parse(run.stdout) as { items: { id: string; status: string }[]; exit_code: number };
    assert.equal(parsed.exit_code, 1, '⭐⭐⭐ the JSON carries the wrong exit code');
    assert.ok(Array.isArray(parsed.items), '⭐⭐⭐ the JSON carries no list');
    assert.ok(parsed.items.length >= 9, '⭐⭐⭐ the JSON list is short');
  });

  await t.test('⭐⭐⭐ ③ the command refuses an unknown argument', () => {
    const run = runTool(['--nope'], {});
    assert.equal(run.status, 1, '⭐⭐⭐ the command accepted an unknown argument');
    assert.match(run.stderr, /ops_check_unknown_argument/, '⭐⭐⭐ the refusal has no code');
  });

  // ============================================================
  // ⭐⭐⭐ ④ the tool is READ-ONLY
  // ============================================================

  await t.test('⭐⭐⭐ ④ the source holds NO writing API', () => {
    const source = fs.readFileSync(TOOL, 'utf8');
    const forbidden = [
      'writeFileSync',
      'appendFileSync',
      'mkdirSync',
      'rmSync',
      'unlinkSync',
      'renameSync',
      'copyFileSync',
      'truncateSync',
      'chmodSync',
      'chownSync',
      'symlinkSync',
      'createWriteStream',
      'execSync',
      'execFileSync',
      'spawnSync',
      'createDatabase',
      'dropDatabase',
      'alterTable',
    ];
    for (const api of forbidden) {
      assert.doesNotMatch(
        source,
        new RegExp(api),
        `⭐⭐⭐ the tool holds a writing API: ${api}`,
      );
    }
  });

  await t.test('⭐⭐⭐ ④ the only statement of the tool is a `select`', () => {
    assert.match(READ_ONLY_SQL, /^select /, '⭐⭐⭐ the statement is not a select');
    for (const forbidden of ['insert', 'update ', 'delete', 'drop ', 'alter ', 'truncate', 'create ']) {
      assert.ok(
        !READ_ONLY_SQL.toLowerCase().includes(forbidden),
        `⭐⭐⭐ the statement holds a writing keyword: ${forbidden}`,
      );
    }
  });

  await t.test('⭐⭐⭐ ④ the tool never prints the value of a secret', () => {
    const source = fs.readFileSync(TOOL, 'utf8');
    // ⭐⭐⭐ the credentials are read by their KEYS and never by their values.
    assert.ok(
      source.includes("record['app_password']"),
      '⭐⭐⭐ the tool does not read the key of the application password',
    );
    assert.doesNotMatch(
      source,
      /process\.stdout\.write\([^)]*password/i,
      '⭐⭐⭐ the tool prints a password',
    );
  });

  // ============================================================
  // ⭐⭐⭐ ⑤ the helpers that the operators read
  // ============================================================

  await t.test('⭐⭐⭐ ⑤ the helpers are exact', () => {
    assert.equal(nodeMajor('v22.19.0'), 22, '⭐⭐⭐ the major version is wrong');
    assert.equal(nodeMajor('22.19.0'), 22, '⭐⭐⭐ the major version is wrong');
    assert.equal(nodeMajor('not-a-version'), 0, '⭐⭐⭐ a broken version did not give 0');
    assert.equal(formatBytes(9002343), '8.6 MB', '⭐⭐⭐ the size is not readable');
    assert.equal(formatBytes(512), '512 B', '⭐⭐⭐ a small size is not readable');
  });

  // ============================================================
  // ⭐⭐⭐ ⑥ the proof of the SCRAM exchange (RFC 7677)
  // ============================================================

  await t.test('⭐⭐⭐ ⑥ the SCRAM proof matches the published vector of RFC 7677', () => {
    // ⭐⭐⭐ The values below are the published vector of RFC 7677 ⭐⭐⭐
    //   they are dummy values of the document and NOT a credential ⭐⭐⭐
    //   and the server of the vector verifies the proof ⭐⭐⭐ and the
    //   client verifies the signature of the server.
    const computed = scramCompute(
      'pencil',
      'rOprNGfwEbeRWgbNEkqO',
      'n=user,r=rOprNGfwEbeRWgbNEkqO',
      'r=rOprNGfwEbeRWgbNEkqO%hvYDpWUa2RaTCAfuxFIlj)hNlF$k0,s=W22ZaJ0SNY7soEsUEjb6gQ==,i=4096',
    );
    assert.equal(
      computed.final,
      'c=biws,r=rOprNGfwEbeRWgbNEkqO%hvYDpWUa2RaTCAfuxFIlj)hNlF$k0,p=dHzbZapWIk4jUhN+Ute9ytag9zjfMHgsqmmiz7AndVQ=',
      '⭐⭐⭐ the proof of the client does not match the published vector',
    );
    assert.equal(
      computed.serverSignature,
      '6rriTRBi23WpRR/wtup+mMhUZUn/dB5nLTJRsjl95G4=',
      '⭐⭐⭐ the signature of the server does not match the published vector',
    );
  });

  await t.test('⭐⭐⭐ ⑥ a wrong nonce is REFUSED', () => {
    assert.throws(
      () =>
        scramCompute(
          'pencil',
          'rOprNGfwEbeRWgbNEkqO',
          'n=user,r=rOprNGfwEbeRWgbNEkqO',
          'r=someoneelse,s=W22ZaJ0SNY7soEsUEjb6gQ==,i=4096',
        ),
      /scram_nonce_mismatch/,
      '⭐⭐⭐ the client accepted a nonce that is not its own',
    );
  });
});

// ============================================================
// ⭐⭐⭐ Run the command as a process ⇒ the exit code is observed
// ============================================================

function runTool(
  args: readonly string[],
  env: Readonly<Record<string, string>>,
): { status: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync(
      process.execPath,
      ['--experimental-strip-types', TOOL, ...args],
      {
        encoding: 'utf8',
        cwd: REPO,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, ...env },
      },
    );
    return { status: 0, stdout, stderr: '' };
  } catch (error) {
    const failure = error as { status?: number; stdout?: string; stderr?: string };
    return {
      status: failure.status ?? 1,
      stdout: failure.stdout ?? '',
      stderr: failure.stderr ?? '',
    };
  }
}
