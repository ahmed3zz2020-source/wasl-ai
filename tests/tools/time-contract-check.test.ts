// ============================================================
// WASL AI — wave 9 / w9-4 — the test of the contract of the clock
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ THE GUARD TELLS THE HEALTHY TREE FROM THE BROKEN ONE:
//      a scratch tree in `os.tmpdir()` carries a file that keeps the
//      contract and a file that breaks it ⇒ ⇒ ⇒ and the guard
//      reports ONLY the broken one.
//   ② ⭐⭐⭐ EVERY DEFECT IS PROVED IN BOTH DIRECTIONS: the four
//      defects are found in the scratch tree ⇒ ⇒ ⇒ and the healthy
//      shapes of the same rules are NOT reported ⇒ ⇒ ⇒ and a guard
//      that accused the healthy shapes would fail here.
//   ③ ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT: zero without a defect,
//      one with a defect, two for a bad call.
//   ④ ⭐⭐⭐ THE TOOL READS AND NEVER WRITES: the tree of the scratch
//      is the same before and after the run ⇒ ⇒ ⇒ and the tool
//      opens no database.
//
// ⛔ NO DATABASE, NO SERVER, NO NETWORK.
//   ⭐ The whole file writes a tree of scratch and reads it back.
//
// ⭐⭐ THE ROOT OF THE TREE
//   ⭐⭐ The tree of the scratch is built inside `os.tmpdir()` ⇒ ⇒ ⇒
//   ⭐⭐ the test never touches the repository of the project.
// ============================================================

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  formatReport,
  namesAUnit,
  readType,
  runGuard,
  scanRoot,
  unitOfInterval,
  type GuardReport,
} from '../../tools/time-contract-check.ts';

/** ⭐⭐ The folder of the server inside the scratch tree. */
const SERVER_DIR = 'server';

/** ⭐⭐ The folder of the migrations inside the scratch tree. */
const MIGRATIONS_DIR = 'db/migrations';

/** ⭐⭐⭐ THE SCHEMA THAT KEEPS THE CONTRACT
 *   ⭐ `messages.stored_at` is a `timestamptz` ⇒ ⇒ ⇒ and it keeps
 *   the contract.
 */
const SCHEMA_HEALTHY = `
create table if not exists messages (
  message_ref text primary key,
  stored_at    timestamptz not null default now()
);
`;

/** ⭐⭐⭐ THE SCHEMA THAT BREAKS THE CONTRACT
 *   ⭐ `messages.read_at` is a `timestamp` ⇒ ⇒ ⇒ and it is the
 *   column that breaks the contract.
 */
const SCHEMA_BROKEN = `
create table if not exists messages (
  message_ref text primary key,
  stored_at    timestamptz not null default now(),
  read_at      timestamp not null default now()
);
`;

/** ⭐⭐⭐ THE FILE THAT KEEPS THE CONTRACT
 *   ⭐ an `interval` that carries its unit;
 *   ⭐ an `extract` whose result is named after a unit;
 *   ⭐ a clock that is rendered with an explicit zone;
 *   ⭐ a duration whose name carries its unit;
 *   ⭐ a moment that is rendered in UTC with a fixed format.
 */
const HEALTHY = `
export function readAge(pool: Pool, tenantId: string): Promise<number> {
  const startedAt = Date.now();
  const result = await pool.query(
    \`select stored_at + ($1::int * interval '1 day') as expires_at,
              floor(extract(epoch from (now() - stored_at)) / 86400)::int as age_days,
              to_char(now() at time zone 'UTC', 'YYYY-MM-DD HH24:MI:SS.US') as stamp
         from messages
        where tenant_id = $2
          and stored_at <= now() - ($1::int * interval '1 day')\`,
  );
  const duration_ms: number = Date.now() - startedAt;
  return Number(result.rows[0]?.age_days ?? 0) + duration_ms;
}
`;

/** ⭐⭐⭐ THE FILE THAT BREAKS THE CONTRACT
 *   ⭐ an `interval` with no unit;
 *   ⭐ a clock rendered as a text (the zone of the session);
 *   ⭐ an accessor of the zone of the machine;
 *   ⭐ a duration whose name carries no unit.
 */
const BROKEN = `
export function readAge(pool: Pool): Promise<string> {
  const startedAt = Date.now();
  const result = await pool.query(
    \`select now()::text as now, stored_at - interval '1' as wrong\`,
  );
  const age: number = Date.now() - startedAt;
  const hour = new Date().getHours();
  return String(result.rows[0]?.now ?? age + hour);
}
`;

/** ⭐⭐ Build a tree of scratch and return its root. */
function makeTree(files: Readonly<Record<string, string>>): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-w94-time-'));
  for (const [name, body] of Object.entries(files)) {
    const full = path.join(root, name);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, body, 'utf8');
  }
  return root;
}

/** ⭐⭐ The defects of a file, in the order of the report. */
function defectsOf(report: GuardReport, file: string): string[] {
  return report.defects
    .filter((place) => place.file === file)
    .map((place) => `${place.defect}:${place.kind}`);
}

/** ⭐⭐ The line of a file (1-based) that holds a text. */
function lineOf(root: string, name: string, needle: string): number {
  const lines = fs.readFileSync(path.join(root, name), 'utf8').split('\n');
  const index = lines.findIndex((line) => line.includes(needle));
  assert.notEqual(index, -1, `the text \`${needle}\` is not in \`${name}\``);
  return index + 1;
}

// ============================================================
// the proof
// ============================================================

test('W9-4) the contract of the clock (w9-4)', async (t) => {
  await t.test('⭐⭐⭐ ① the guard tells the healthy tree from the broken one', () => {
    const root = makeTree({
      [path.join(SERVER_DIR, MIGRATIONS_DIR, '001_foundation.sql')]: SCHEMA_BROKEN,
      [path.join(SERVER_DIR, 'api', 'healthy.ts')]: HEALTHY,
      [path.join(SERVER_DIR, 'api', 'broken.ts')]: BROKEN,
    });
    try {
      const report = scanRoot(root, [SERVER_DIR]);
      const healthy = defectsOf(report, `${SERVER_DIR}/api/healthy.ts`);
      const broken = defectsOf(report, `${SERVER_DIR}/api/broken.ts`);
      assert.deepEqual(healthy, [], `the guard accused the healthy file: ${healthy.join(', ')}`);
      assert.ok(broken.length > 0, 'the guard found nothing in the broken file');
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ② every defect is found with its file and its line', () => {
    const root = makeTree({
      [path.join(SERVER_DIR, MIGRATIONS_DIR, '001_foundation.sql')]: SCHEMA_BROKEN,
      [path.join(SERVER_DIR, 'api', 'healthy.ts')]: HEALTHY,
      [path.join(SERVER_DIR, 'api', 'broken.ts')]: BROKEN,
    });
    try {
      const report = scanRoot(root, [SERVER_DIR]);
      const broken = `${SERVER_DIR}/api/broken.ts`;
      const kinds = report.defects.filter((place) => place.file === broken).map((place) => place.defect);
      assert.ok(kinds.includes('unit-missing'), 'the interval with no unit was not reported');
      assert.ok(kinds.includes('zone-implicit'), 'the clock rendered as a text was not reported');
      assert.ok(kinds.includes('local-clock'), 'the accessor of the machine was not reported');

      const zone = report.defects.find((place) => place.file === broken && place.defect === 'zone-implicit');
      assert.ok(zone, 'the defect of the zone is not there');
      assert.equal(
        zone.line,
        lineOf(root, broken, 'now()::text'),
        'the line of the defect of the zone is not the line of the place',
      );
      assert.ok(zone.snippet.includes('now()::text'), `the snippet does not hold the place: ${zone.snippet}`);
      assert.ok(zone.reason.length > 0, 'the defect carries no reason');

      const schema = report.defects.find((place) => place.file.endsWith('.sql'));
      assert.ok(schema, 'the column without `timestamptz` was not reported');
      assert.equal(schema.defect, 'column-not-timestamptz');
      assert.ok(
        schema.detail.includes('read_at'),
        `the defect does not name the column: ${schema.detail}`,
      );
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ③ the healthy shapes of the rules are NOT reported', () => {
    const root = makeTree({
      [path.join(SERVER_DIR, MIGRATIONS_DIR, '001_foundation.sql')]: SCHEMA_HEALTHY,
      [path.join(SERVER_DIR, 'api', 'healthy.ts')]: HEALTHY,
    });
    try {
      const report = scanRoot(root, [SERVER_DIR]);
      const healthy = defectsOf(report, `${SERVER_DIR}/api/healthy.ts`);
      assert.deepEqual(healthy, [], `the guard accused the healthy file: ${healthy.join(', ')}`);
      assert.deepEqual(report.defects, [], 'the guard accused the healthy tree');
      const clockReads = report.sites.filter(
        (place) => place.file === `${SERVER_DIR}/api/healthy.ts` && place.kind === 'clock-read',
      );
      assert.ok(clockReads.length > 0, 'the healthy file holds no clock ⇒ the proof proves nothing');
      const intervals = report.sites.filter(
        (place) => place.file === `${SERVER_DIR}/api/healthy.ts` && place.kind === 'interval',
      );
      assert.equal(intervals.length, 2, 'the two intervals of the healthy file were not found');
      const durations = report.sites.filter(
        (place) => place.file === `${SERVER_DIR}/api/healthy.ts` && place.kind === 'duration',
      );
      assert.equal(durations.length, 1, 'the duration of the healthy file was not found');
      assert.equal(durations[0]?.defect, null, 'the duration that names its unit was accused');
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ④ the exit code is the contract', () => {
    const healthy = makeTree({
      [path.join(SERVER_DIR, MIGRATIONS_DIR, '001_foundation.sql')]: SCHEMA_HEALTHY,
      [path.join(SERVER_DIR, 'api', 'healthy.ts')]: HEALTHY,
    });
    const broken = makeTree({
      [path.join(SERVER_DIR, MIGRATIONS_DIR, '001_foundation.sql')]: SCHEMA_BROKEN,
      [path.join(SERVER_DIR, 'api', 'broken.ts')]: BROKEN,
    });
    try {
      assert.equal(runGuard(['--root', healthy, '--folders', SERVER_DIR]), 0);
      assert.equal(runGuard(['--root', broken, '--folders', SERVER_DIR]), 1);
      assert.equal(runGuard(['--root', path.join(healthy, 'nope')]), 2);
      assert.equal(runGuard(['--unknown-argument']), 2);
    } finally {
      fs.rmSync(healthy, { recursive: true, force: true });
      fs.rmSync(broken, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ⑤ the tool reads and never writes', () => {
    const root = makeTree({
      [path.join(SERVER_DIR, MIGRATIONS_DIR, '001_foundation.sql')]: SCHEMA_BROKEN,
      [path.join(SERVER_DIR, 'api', 'broken.ts')]: BROKEN,
    });
    try {
      const before = fs.readdirSync(root, { recursive: true }).sort();
      const report = scanRoot(root, [SERVER_DIR]);
      const after = fs.readdirSync(root, { recursive: true }).sort();
      assert.deepEqual(after, before, 'the tool wrote inside the tree');
      assert.ok(report.defects.length > 0, 'the run found nothing ⇒ the proof proves nothing');
      assert.ok(report.schemaFiles >= 1, 'the schema was not read');
      assert.ok(report.timeColumns >= 2, 'the time columns of the schema were not counted');
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ⑥ the report carries the numbers of the run', () => {
    const root = makeTree({
      [path.join(SERVER_DIR, MIGRATIONS_DIR, '001_foundation.sql')]: SCHEMA_BROKEN,
      [path.join(SERVER_DIR, 'api', 'broken.ts')]: BROKEN,
    });
    try {
      const report = scanRoot(root, [SERVER_DIR]);
      const text = formatReport(report);
      assert.ok(text.includes('time-contract-check'), 'the report does not name the tool');
      assert.ok(text.includes('defects'), 'the report does not count the defects');
      assert.ok(text.includes('unit-missing'), 'the report does not name the defects');
      assert.ok(text.includes('server/api/broken.ts'), 'the report does not name the file of a defect');
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐ ⑦ the rules read the unit and the zone of a text', () => {
    assert.equal(namesAUnit('duration_ms'), true);
    assert.equal(namesAUnit('age_days'), true);
    assert.equal(namesAUnit('first_response_minutes'), true);
    assert.equal(namesAUnit('g_elapsed'), false);
    assert.equal(namesAUnit('expires_at'), false);
    assert.equal(unitOfInterval('1 day'), 'day');
    assert.equal(unitOfInterval('24 hours'), 'hours');
    assert.equal(unitOfInterval('1'), null);
    assert.equal(readType('timestamptz not null'), 'timestamptz');
    assert.equal(readType('timestamp without time zone'), 'timestamp');
    assert.equal(readType('timestamp with time zone'), 'timestamptz');
    assert.equal(readType('text'), 'text');
  });
});
