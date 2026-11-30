// ============================================================
// WASL AI — wave 9 / w9-5 — the test of the contract of the pagination
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT: 0 on a tree where every
//      list is capped and ordered · 1 on a copy where a list has no
//      ceiling · 2 on a path that does not exist;
//   ② ⭐⭐⭐ THE GUARD TELLS THE TWO COPIES APART: the copy that is
//      whole and the copy that is broken hold the same shapes ⇒
//      and the verdict and nothing else is the difference;
//   ③ ⭐⭐⭐ THE FOUR VERDICTS ARE REACHABLE: capped and ordered ·
//      capped without a fixed order · without a ceiling · and the one
//      that the tool cannot read;
//   ④ ⭐⭐⭐ THE CEILING IS A CONSTANT OF THE TOOL: the source declares
//      it ⇒ and the command line has no flag that changes it;
//   ⑤ ⭐⭐⭐ THE MACHINE READS THE REPORT: `--json` gives the same
//      numbers that the text gives;
//   ⑥ ⭐⭐⭐ THE GUARD NEVER WRITES A FILE (the tree is hashed before
//      the run and after it ⇒ the hashes are equal);
//   ⑦ ⭐⭐⭐ THE GUARD RUNS ALONE: no database, no server, no network
//      (the source of the tool carries no client of a database);
//   ⑧ ⭐⭐⭐ THE GUARD READS THE TREE OF THE REPOSITORY without a
//      server and without a database.
// ⛔ Local files only (no database, no network, no server).
// ⭐⭐⭐ EVERY VALUE IN THIS FILE IS FAKE: the names of the tables and
//   of the columns are invented ⇒ no real data lives here.
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { MAX_LIMIT, parseSql, scanRoot, tiebreakerOf } from '../../tools/pagination-check.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** ⭐⭐⭐ THE TOOL (the path is the same in the deliverable and in the tree). */
const TOOL = path.join(HERE, '..', '..', 'tools', 'pagination-check.ts');

/**
 * ⭐⭐⭐ THE ROOT OF THE TREE
 *   The marker is the file that opens a transaction ⇒ and the walk
 *   goes up ⇒ and the variable `WASL_TEST_REPO_ROOT` overrides it
 *   ⇒ and the test runs the same whether it lives in the
 *   repository or in the folder of the deliverable.
 */
function findRepoRoot(): string | null {
  const override = process.env['WASL_TEST_REPO_ROOT'];
  if (override && fs.existsSync(path.join(override, 'package.json'))) return path.resolve(override);
  const marker = path.join('server', 'db', 'unit-of-work.ts');
  let current = path.resolve(HERE, '..', '..');
  for (let level = 0; level < 6; level += 1) {
    if (fs.existsSync(path.join(current, marker))) return current;
    let children: string[] = [];
    try {
      children = fs.readdirSync(current, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name);
    } catch {
      children = [];
    }
    for (const child of children) {
      const candidate = path.join(current, child);
      if (fs.existsSync(path.join(candidate, marker))) return candidate;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return null;
}

const REPO = findRepoRoot();

// ------------------------------------------------------------ the fixtures

/** ⭐⭐⭐ THE SCHEMA OF THE COPIES (a table with a key of its own). */
const FIXTURE_SCHEMA = `
create table if not exists fake_rows (
  id bigserial primary key,
  tenant_id text not null,
  label text not null
);
`;

/** ⭐⭐⭐ THE QUERIES OF THE WHOLE COPY (every list is capped and ordered). */
const FIXTURE_QUERIES_WHOLE = `
export interface FakeRow { readonly id: number; readonly label: string }
export interface FakeUnitOfWork {
  query(sql: string): Promise<{ readonly rows: readonly FakeRow[] }>;
}

export async function listFakeRows(uow: FakeUnitOfWork): Promise<readonly FakeRow[]> {
  const result = await uow.query(
    \`select id, label from fake_rows order by id asc limit 200\`,
  );
  return result.rows;
}

export async function readOneFakeRow(uow: FakeUnitOfWork): Promise<FakeRow | null> {
  const result = await uow.query(
    \`select id, label from fake_rows where id = 1\`,
  );
  return result.rows[0] ?? null;
}
`;

/** ⭐⭐⭐ THE QUERIES OF THE MIXED COPY (the four shapes of a list). */
const FIXTURE_QUERIES_MIXED = `
export interface FakeRow { readonly id: number; readonly label: string }
export interface FakeUnitOfWork {
  query(sql: string): Promise<{ readonly rows: readonly FakeRow[] }>;
}

export async function listFakeRows(uow: FakeUnitOfWork): Promise<readonly FakeRow[]> {
  const result = await uow.query(
    \`select id, label from fake_rows order by id asc limit 200\`,
  );
  return result.rows;
}

export async function listFakeRowsWithoutCeiling(uow: FakeUnitOfWork): Promise<readonly FakeRow[]> {
  const result = await uow.query(
    \`select id, label from fake_rows order by id asc\`,
  );
  return result.rows;
}

export async function listFakeRowsWithoutTiebreaker(uow: FakeUnitOfWork): Promise<readonly FakeRow[]> {
  const result = await uow.query(
    \`select id, label from fake_rows order by label asc limit 200\`,
  );
  return result.rows;
}

export async function listFakeRowsHeldAsData(uow: FakeUnitOfWork): Promise<readonly FakeRow[]> {
  const sql = 'select id, label from fake_rows';
  const result = await uow.query(sql);
  return result.rows;
}
`;

/**
 * ⭐⭐⭐ THE QUERIES WITH A NESTED TYPE ARGUMENT.
 *   ⭐⭐⭐ The type of the answer of the query is written between the
 *   ⭐⭐⭐ brackets ⇒ ⇒ ⇒ and the closing of a nested type is `>>` ⇒ ⇒ ⇒
 *   ⭐⭐⭐ ⇒ so the guard must still SEE the list ⇒ ⇒ ⇒ ⇒ otherwise the
 *   ⭐⭐⭐ list goes missing from the report (the hole of the guard).
 */
const FIXTURE_QUERIES_GENERIC = `
export interface FakeRow { readonly id: number; readonly label: string }
export interface FakeUnitOfWork {
  query(sql: string): Promise<{ readonly rows: readonly FakeRow[] }>;
}

export async function listFakeRowsWithAGeneric(uow: FakeUnitOfWork): Promise<readonly FakeRow[]> {
  const result = await uow.query<Record<string, unknown>>(
    \`select id, label from fake_rows order by id asc limit 200\`,
  );
  return result.rows;
}

export async function listFakeRowsWithAGenericWithoutCeiling(uow: FakeUnitOfWork): Promise<readonly FakeRow[]> {
  const result = await uow.query<Record<string, unknown>>(
    \`select id, label from fake_rows order by id asc\`,
  );
  return result.rows;
}
`;

/** ⭐⭐⭐ THE LIST OF THE MEMORY (the whole one). */
const FIXTURE_MEMORY_WHOLE = `
const MAX_FIXTURE_PAGE = 100;

export interface FakeItem { readonly id: number; readonly label: string }

function compareFakeItems(a: FakeItem, b: FakeItem): number {
  if (a.id !== b.id) return a.id - b.id;
  return 0;
}

export function listFakeItems(items: readonly FakeItem[]): readonly FakeItem[] {
  const limit = Math.min(MAX_FIXTURE_PAGE, 50);
  const all = items.slice().sort(compareFakeItems);
  return all.slice(0, limit);
}
`;

/** ⭐⭐⭐ THE LIST OF THE MEMORY (the broken one). */
const FIXTURE_MEMORY_MIXED = `
export function listFakeItemsWithoutCeiling(items: readonly FakeItem[]): readonly FakeItem[] {
  const limit = items.length;
  return items.slice(0, limit);
}
`;

// ------------------------------------------------------------ the helpers

/** ⭐⭐ Write a scratch tree and return its path. */
function scratchTree(files: Readonly<Record<string, string>>): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-pagination-'));
  for (const [name, content] of Object.entries(files)) {
    const full = path.join(root, name);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, 'utf8');
  }
  return root;
}

/** ⭐⭐⭐ THE TREE OF THE WHOLE COPY (every list is capped and ordered). */
function wholeTree(): string {
  return scratchTree({
    'server/db/migrations/001_fixture.sql': FIXTURE_SCHEMA,
    'server/db/queries.ts': FIXTURE_QUERIES_WHOLE,
    'src/core/memory.ts': FIXTURE_MEMORY_WHOLE,
  });
}

/** ⭐⭐⭐ THE TREE OF THE BROKEN COPY (a list without a ceiling). */
function brokenTree(): string {
  return scratchTree({
    'server/db/migrations/001_fixture.sql': FIXTURE_SCHEMA,
    'server/db/queries.ts': FIXTURE_QUERIES_WHOLE.replace(
      'select id, label from fake_rows order by id asc limit 200',
      'select id, label from fake_rows order by id asc',
    ),
    'src/core/memory.ts': FIXTURE_MEMORY_WHOLE,
  });
}

/** ⭐⭐⭐ THE TREE OF THE MIXED COPY (the four shapes of a list). */
function mixedTree(): string {
  return scratchTree({
    'server/db/migrations/001_fixture.sql': FIXTURE_SCHEMA,
    'server/db/queries.ts': FIXTURE_QUERIES_MIXED,
    'src/core/memory.ts': `${FIXTURE_MEMORY_WHOLE}\n${FIXTURE_MEMORY_MIXED}`,
  });
}

/** ⭐⭐⭐ THE TREE OF THE COPY WITH THE NESTED TYPE ARGUMENT. */
function genericTree(): string {
  return scratchTree({
    'server/db/migrations/001_fixture.sql': FIXTURE_SCHEMA,
    'server/db/queries.ts': FIXTURE_QUERIES_GENERIC,
    'src/core/memory.ts': FIXTURE_MEMORY_WHOLE,
  });
}

/** ⭐⭐ Run the guard as a command and return its code and its output. */
function runGuard(args: readonly string[]): { code: number; out: string } {
  try {
    const out = execFileSync(process.execPath, ['--experimental-strip-types', TOOL, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { code: 0, out };
  } catch (error) {
    const failure = error as { status?: number; stdout?: string };
    return { code: failure.status ?? 1, out: failure.stdout ?? '' };
  }
}

/** ⭐⭐ The fingerprint of a tree (the names, the sizes and the contents). */
function fingerprint(root: string): string {
  const hash = crypto.createHash('sha256');
  const walk = (directory: string): void => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const absolute = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        walk(absolute);
        continue;
      }
      hash.update(absolute.slice(root.length));
      hash.update(fs.readFileSync(absolute));
    }
  };
  walk(root);
  return hash.digest('hex');
}

// ------------------------------------------------------------ the tests

test('⭐⭐⭐ the exit code is 0 on the copy where every list is capped and ordered', () => {
  const root = wholeTree();
  try {
    const result = runGuard(['--root', root]);
    assert.equal(result.code, 0, result.out);
    assert.match(result.out, /bounded-ordered/);
    // ⭐⭐⭐ The scan is NOT vacuous: the copy really holds the lists.
    assert.match(result.out, /queries\.ts/);
    assert.match(result.out, /listFakeRows/);
    assert.match(result.out, /memory\.ts/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ the exit code is 1 on the copy where a list has no ceiling', () => {
  const root = brokenTree();
  try {
    const result = runGuard(['--root', root]);
    assert.equal(result.code, 1);
    assert.match(result.out, /UNBOUNDED/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ the exit code is 2 when the path does not exist', () => {
  const result = runGuard(['--root', path.join(os.tmpdir(), 'wasl-no-such-path-pagination')]);
  assert.equal(result.code, 2);
});

test('⭐⭐⭐ the exit code is 2 when the command line carries a bad argument', () => {
  const root = wholeTree();
  try {
    assert.equal(runGuard(['--root']).code, 2);
    assert.equal(runGuard(['--root', root, '--folders']).code, 2);
    assert.equal(runGuard(['--root', root, '--unknown']).code, 2);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ the guard tells the whole copy and the broken copy apart', () => {
  const whole = wholeTree();
  const broken = brokenTree();
  try {
    const inside = scanRoot(whole);
    const outside = scanRoot(broken);
    assert.equal(inside.violations, 0, JSON.stringify(inside.sites, null, 2));
    assert.ok(outside.violations > 0, 'the broken copy holds a list without a ceiling');
    // ⭐⭐⭐ The two copies hold the same number of lists ⇒ and the
    // ⭐⭐⭐ difference is the verdict and nothing else.
    assert.equal(inside.sites.length, outside.sites.length);
    const good = inside.sites.find((site) => site.file.endsWith('queries.ts') && site.verdict === 'bounded-ordered');
    const bad = outside.sites.find((site) => site.file.endsWith('queries.ts') && site.verdict === 'unbounded');
    assert.ok(good !== undefined, 'the whole copy holds the list that is capped and ordered');
    assert.ok(bad !== undefined, 'the broken copy holds the list that has no ceiling');
    assert.equal(good.limitCeiling, 200);
    assert.equal(bad.limitCeiling, null);
    assert.equal(good.limitPresent, true);
    assert.equal(bad.limitPresent, false);
  } finally {
    fs.rmSync(whole, { recursive: true, force: true });
    fs.rmSync(broken, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ the guard sees a list whose answer carries a nested type argument', () => {
  const root = genericTree();
  try {
    const report = scanRoot(root);
    const bounded = report.sites.find((site) => site.function === 'listFakeRowsWithAGeneric');
    const unbounded = report.sites.find((site) => site.function === 'listFakeRowsWithAGenericWithoutCeiling');

    // ⭐⭐⭐ (أ) THE LIST WITH THE CEILING IS IN THE REPORT ⇒ ⇒ ⇒ ⇒ so the
    //   ⭐⭐⭐ guard does not lose it because of the type argument (the
    //   ⭐⭐⭐ closing of a nested type is `>>` ⇒ ⇒ ⇒ ⇒ and the lexer reads
    //   ⭐⭐⭐ it as one token ⇒ ⇒ ⇒ ⇒ ⇒ so the call was invisible before).
    assert.ok(bounded, 'the list with the nested type argument went missing from the report');
    assert.equal(bounded.verdict, 'bounded-ordered', `the list is ${bounded.verdict}: ${bounded.reason}`);
    assert.equal(bounded.limitCeiling, 200);

    // ⭐⭐⭐ (ب) THE OPPOSITE DIRECTION: the list without the ceiling is
    //   ⭐⭐⭐ reported as unbounded ⇒ ⇒ ⇒ ⇒ so the hole is closed.
    assert.ok(unbounded, 'the list without the ceiling went missing from the report');
    assert.equal(unbounded.verdict, 'unbounded', `the list is ${unbounded.verdict}: ${unbounded.reason}`);
    assert.equal(unbounded.limitPresent, false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ the four verdicts are reachable', () => {
  const root = mixedTree();
  try {
    const report = scanRoot(root);
    const verdicts = new Set(report.sites.map((site) => site.verdict));
    assert.ok(verdicts.has('bounded-ordered'), 'the copy holds a list that is capped and ordered');
    assert.ok(verdicts.has('bounded-unordered'), 'the copy holds a list without a fixed order');
    assert.ok(verdicts.has('unanalysable'), 'the copy holds a list that the tool cannot read');
    // ⭐⭐⭐ Every site has a verdict and a reason ⇒ and the count of
    // ⭐⭐⭐ the verdicts is the number of the sites.
    const total = Object.values(report.byVerdict).reduce((sum, value) => sum + value, 0);
    assert.equal(total, report.sites.length);
    for (const site of report.sites) {
      assert.ok(site.reason.length > 0, `${site.file}:${site.line}`);
      assert.ok(site.file.length > 0, 'the site names its file');
      assert.ok(site.line > 0, 'the site names its line');
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ the list of the memory is read as a list', () => {
  const root = mixedTree();
  try {
    const report = scanRoot(root);
    const memory = report.sites.filter((site) => site.family === 'memory');
    assert.equal(memory.length, 2);
    const ordered = memory.find((site) => site.verdict === 'bounded-ordered');
    const broken = memory.find((site) => site.verdict === 'unbounded');
    assert.ok(ordered !== undefined, 'the copy holds the list of the memory that is capped and ordered');
    assert.ok(broken !== undefined, 'the copy holds the list of the memory that has no ceiling');
    assert.equal(ordered.limitCeiling, 50);
    assert.equal(ordered.orderBy, 'compareFakeItems');
    assert.equal(broken.limitCeiling, null);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ the ceiling is a constant of the tool and the command line cannot change it', () => {
  const source = fs.readFileSync(TOOL, 'utf8');
  assert.match(source, /export const MAX_LIMIT = \d+;/);
  assert.equal(typeof MAX_LIMIT, 'number');
  assert.ok(MAX_LIMIT > 0, 'the ceiling is a positive number');
  // ⭐⭐⭐ There is NO flag that gives the ceiling ⇒ and the guard
  // ⭐⭐⭐ refuses the flag that does not exist.
  const root = wholeTree();
  try {
    assert.equal(runGuard(['--root', root, '--max-limit', '1000']).code, 2);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ a list whose ceiling is above the accepted one is reported', () => {
  const root = scratchTree({
    'server/db/migrations/001_fixture.sql': FIXTURE_SCHEMA,
    'server/db/queries.ts': FIXTURE_QUERIES_WHOLE.replace(
      'select id, label from fake_rows order by id asc limit 200',
      `select id, label from fake_rows order by id asc limit ${MAX_LIMIT + 1}`,
    ),
  });
  try {
    const report = scanRoot(root);
    const site = report.sites.find((item) => item.limitCeiling === MAX_LIMIT + 1);
    assert.ok(site !== undefined, 'the copy holds the list whose ceiling is too high');
    assert.equal(site.ceilingAccepted, false);
    assert.equal(report.aboveCeiling, 1);
    assert.ok(report.violations > 0, 'the list is reported');
    const result = runGuard(['--root', root]);
    assert.equal(result.code, 1);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ the machine reads the same numbers as the text', () => {
  const root = brokenTree();
  try {
    const result = runGuard(['--root', root, '--json']);
    assert.equal(result.code, 1);
    const report = JSON.parse(result.out) as {
      violations: number;
      maxLimit: number;
      byVerdict: Record<string, number>;
      sites: { verdict: string; file: string; line: number; limitPresent: boolean }[];
    };
    assert.equal(report.maxLimit, MAX_LIMIT);
    assert.ok(report.violations > 0, 'the broken copy holds a reported list');
    const total = Object.values(report.byVerdict).reduce((sum, value) => sum + value, 0);
    assert.equal(total, report.sites.length);
    const site = report.sites.find((item) => item.verdict === 'unbounded');
    assert.ok(site !== undefined, 'the broken copy holds the list that has no ceiling');
    assert.equal(site.limitPresent, false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ the guard NEVER writes a file of the tree it reads', () => {
  const root = brokenTree();
  try {
    const before = fingerprint(root);
    runGuard(['--root', root]);
    runGuard(['--root', root, '--json']);
    const after = fingerprint(root);
    assert.equal(after, before);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ the guard runs ALONE (no database, no server, no network)', () => {
  const source = fs.readFileSync(TOOL, 'utf8');
  assert.doesNotMatch(source, /from\s+['"]pg['"]/);
  assert.doesNotMatch(source, /new\s+Pool\s*\(/);
  assert.doesNotMatch(source, /\bfetch\s*\(/);
  assert.doesNotMatch(source, /https?:\/\//);
  // ⭐⭐⭐ The guard borrows NO file of the other guards ⇒ and it has
  // ⭐⭐⭐ its own contract.
  assert.doesNotMatch(source, /from\s+['"]\.\/(atomicity|audit-transaction-check|sql-safety)-/);
});

test('⭐⭐⭐ the statement is read from its text', () => {
  const capped = parseSql('select id from fake_rows order by id asc limit 200');
  assert.equal(capped.kind, 'select');
  assert.equal(capped.limit?.trim(), '200');
  assert.equal(capped.orderBy?.trim(), 'id asc');
  assert.equal(capped.singleRow, false);
  assert.equal(capped.tables.length, 1);
  assert.equal(capped.tables[0]!.table, 'fake_rows');

  const free = parseSql('select id from fake_rows');
  assert.equal(free.limit, null);
  assert.equal(free.orderBy, null);

  const one = parseSql('select id from fake_rows order by id asc limit 1');
  assert.equal(one.singleRow, true);

  const write = parseSql('insert into fake_rows (id) values ($1)');
  assert.equal(write.kind, 'write');
});

test('⭐⭐⭐ the tiebreaker is the last term of the order', () => {
  assert.equal(tiebreakerOf('updated_at desc, ref asc'), 'ref');
  assert.equal(tiebreakerOf('id desc nulls last'), 'id');
  assert.equal(tiebreakerOf(''), null);
});

test('⭐⭐⭐ the tree of the repository is read without a server and without a database', (t) => {
  if (REPO === null) {
    t.skip('the tree of the repository is not beside the test');
    return;
  }
  const report = scanRoot(REPO);
  // ⭐⭐⭐ The scan is NOT vacuous: the tree really holds the lists.
  assert.ok(report.sites.length > 0, 'the repository holds the lists');
  assert.ok(report.sqlFiles > 0, 'the repository holds the statements of SQL');
  assert.ok(report.memoryFiles > 0, 'the repository holds the lists of the memory');
  for (const site of report.sites) {
    assert.ok(site.reason.length > 0, `${site.file}:${site.line}`);
    assert.ok(
      ['bounded-ordered', 'bounded-unordered', 'unbounded', 'unanalysable'].includes(site.verdict),
      `${site.file}:${site.line}`,
    );
  }
  // ⭐⭐⭐ The exit code of the tree of the repository is 0 or 1 (never 2).
  const result = runGuard(['--root', REPO]);
  assert.ok(result.code === 0 || result.code === 1, `the code was ${result.code}`);
  assert.match(result.out, /pagination-check/);
});
