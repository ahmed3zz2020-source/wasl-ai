// ============================================================
// WASL AI — wave 6 / w6-6 — the test of the guard of the atomicity
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT: 0 on the tree of the
//      repository (no write path with several statements outside a
//      unit of work) · 1 on a scratch tree that holds one · 2 on a
//      path that does not exist;
//   ② ⭐⭐⭐ A FUNCTION THAT WRITES TWO STATEMENTS AND OPENS NO UNIT
//      OF WORK IS REPORTED AS A VIOLATION (the defect that the
//      guard exists to find);
//   ③ ⭐⭐⭐ THE SAME FUNCTION INSIDE `UnitOfWork.run` IS ATOMIC;
//   ④ ⭐⭐⭐ A FUNCTION THAT TAKES A `UnitOfWork` AS A PARAMETER IS
//      ATOMIC (the parameter IS the transaction handle);
//   ⑤ ⭐⭐⭐ ONE STATEMENT IS ATOMIC ON ITS OWN (a single `update`
//      that sets four columns is ONE statement, not four writes);
//   ⑥ ⭐⭐⭐ THE MACHINE READS THE REPORT: `--json` gives the same
//      numbers that the text gives;
//   ⑦ ⭐⭐⭐ THE GUARD NEVER WRITES A FILE (the tree is hashed
//      before the run and after it ⇒ the hashes are equal).
// ⛔ Local files only (no database, no network, no server).
// ⭐⭐⭐ EVERY VALUE IN THIS FILE IS FAKE: the names of the tables
//   and of the columns are invented ⇒ no real data lives here.
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { scanRoot, scanText, writeKindOf } from '../../tools/atomicity-guard.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/**
 * ⭐⭐⭐ THE ROOT OF THE REPOSITORY
 *   The file that opens a transaction is the marker of the tree
 *   (`server/db/unit-of-work.ts`). The lookup walks up and looks at
 *   the neighbours too ⇒ ⇒ ⇒ the test runs the same whether it
 *   ⭐⭐ lives in the repository or in the scratch copy of the
 *   ⭐⭐ deliverable that sits beside the repository.
 */
function findRepoRoot(): string {
  const marker = path.join('server', 'db', 'unit-of-work.ts');
  let current = path.resolve(HERE, '..', '..');
  for (let level = 0; level < 4; level += 1) {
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
  return path.resolve(HERE, '..', '..');
}

const REPO = findRepoRoot();
const TOOL = path.join(HERE, '..', '..', 'tools', 'atomicity-guard.ts');

// ------------------------------------------------------------ the fake code

/** ⭐⭐ Two writes and no unit of work (fake ⇒ the defect). */
const OUTSIDE_CODE = `
export async function saveFakeThing(pool: FakePool, name: string): Promise<void> {
  await pool.query(\`insert into fake_things (name) values (\$1)\`, [name]);
  await pool.query(\`update fake_counters set total = total + 1 where name = \$1\`, [name]);
}
`;

/** ⭐⭐ The same two writes inside a unit of work (fake ⇒ the fix). */
const INSIDE_CODE = `
export async function saveFakeThing(pool: FakePool, name: string): Promise<void> {
  await UnitOfWork.run(pool, 'fake_tenant', async (uow) => {
    await uow.query(\`insert into fake_things (name) values (\$1)\`, [name]);
    await uow.query(\`update fake_counters set total = total + 1 where name = \$1\`, [name]);
  });
}
`;

/** ⭐⭐ Two writes and a unit of work as a parameter (fake ⇒ the other fix). */
const PARAMETER_CODE = `
export async function saveFakeThing(uow: UnitOfWork, name: string): Promise<void> {
  await uow.query(\`insert into fake_things (name) values (\$1)\`, [name]);
  await uow.query(\`update fake_counters set total = total + 1 where name = \$1\`, [name]);
}
`;

/** ⭐⭐ One statement that sets four columns (fake ⇒ ONE write). */
const SINGLE_CODE = `
export async function renameFakeThing(uow: UnitOfWork, name: string): Promise<void> {
  await uow.query(
    \`update fake_things set label = \$1, kind = \$2, owner = \$3, version = version + 1 where name = \$4\`,
    [name, 'fake', 'fake_owner', name],
  );
}
`;

/** ⭐⭐ A function that writes nothing (fake). */
const READ_ONLY_CODE = `
export async function readFakeThings(uow: UnitOfWork): Promise<unknown[]> {
  const result = await uow.query(\`select id, name from fake_things order by name asc\`);
  return result.rows;
}
`;

/** ⭐⭐ The alias of the class of the transaction (`import { UnitOfWork as Work }`). */
const ALIAS_CODE = `
import { UnitOfWork as Work } from '../db/unit-of-work.ts';

export async function saveFakeThing(pool: FakePool, name: string): Promise<void> {
  await Work.run(pool, 'fake_tenant', async (uow) => {
    await uow.query(\`insert into fake_things (name) values (\$1)\`, [name]);
    await uow.query(\`update fake_counters set total = total + 1 where name = \$1\`, [name]);
  });
}
`;

// ------------------------------------------------------------ the helpers

/** ⭐⭐ Write a scratch tree and return its path. */
function scratchTree(files: Readonly<Record<string, string>>): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-atomicity-'));
  for (const [name, content] of Object.entries(files)) {
    const full = path.join(root, name);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, 'utf8');
  }
  return root;
}

/** ⭐⭐ Run the guard as a command and return its code and its output. */
function runGuard(args: readonly string[], tool: string = TOOL): { code: number; out: string } {
  try {
    const out = execFileSync(process.execPath, ['--experimental-strip-types', tool, ...args], {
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

test('⭐⭐⭐ a function that writes two statements and opens no unit of work is a violation', () => {
  const sites = scanText(OUTSIDE_CODE, 'outside.ts');
  assert.equal(sites.length, 1);
  const site = sites[0]!;
  assert.equal(site.function, 'saveFakeThing');
  assert.equal(site.writes, 2);
  assert.equal(site.outside, 2);
  assert.equal(site.verdict, 'violation');
  assert.match(site.reason, /outside any unit of work/);
});

test('⭐⭐⭐ the same function inside `UnitOfWork.run` is atomic', () => {
  const sites = scanText(INSIDE_CODE, 'inside.ts');
  assert.equal(sites.length, 1);
  const site = sites[0]!;
  assert.equal(site.writes, 2);
  assert.equal(site.outside, 0);
  assert.equal(site.verdict, 'atomic');
  for (const statement of site.statements) assert.equal(statement.inUnitOfWork, true);
});

test('⭐⭐⭐ a function that takes a unit of work as a parameter is atomic', () => {
  const sites = scanText(PARAMETER_CODE, 'parameter.ts');
  assert.equal(sites.length, 1);
  const site = sites[0]!;
  assert.equal(site.writes, 2);
  assert.equal(site.outside, 0);
  assert.equal(site.verdict, 'atomic');
  assert.match(site.reason, /takes a unit of work as a parameter/);
});

test('⭐⭐⭐ the alias of the class of the transaction is understood', () => {
  const sites = scanText(ALIAS_CODE, 'alias.ts');
  assert.equal(sites.length, 1);
  assert.equal(sites[0]!.verdict, 'atomic');
  assert.equal(sites[0]!.outside, 0);
});

test('⭐⭐⭐ one statement is one write (four values of an `update` are not four writes)', () => {
  const sites = scanText(SINGLE_CODE, 'single.ts');
  assert.equal(sites.length, 1);
  const site = sites[0]!;
  assert.equal(site.writes, 1);
  assert.equal(site.verdict, 'single');
});

test('⭐⭐⭐ a function that writes nothing is not reported', () => {
  assert.deepEqual(scanText(READ_ONLY_CODE, 'read.ts'), []);
});

test('⭐⭐⭐ the kind of a statement is read from its text', () => {
  assert.equal(writeKindOf('insert into fake_things (name) values ($1)'), 'insert');
  assert.equal(writeKindOf('  update fake_things set name = $1'), 'update');
  assert.equal(writeKindOf('delete from fake_things where id = $1'), 'delete');
  assert.equal(writeKindOf('select id from fake_things'), null);
  assert.equal(writeKindOf('DELETE'), null);
  assert.equal(writeKindOf('delete'), null);
});

test('⭐⭐⭐ the exit code is 1 on a scratch tree that holds a write path without a unit of work', () => {
  const root = scratchTree({ 'server/outside.ts': OUTSIDE_CODE });
  try {
    const result = runGuard(['--root', root]);
    assert.equal(result.code, 1);
    assert.match(result.out, /VIOLATION/);
    assert.match(result.out, /saveFakeThing/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ the exit code is 0 on a scratch tree that holds the same path inside a unit of work', () => {
  const root = scratchTree({ 'server/inside.ts': INSIDE_CODE });
  try {
    const result = runGuard(['--root', root]);
    assert.equal(result.code, 0);
    assert.match(result.out, /violation 0/);
    assert.doesNotMatch(result.out, /VIOLATION/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ the exit code is 0 on the tree of the repository', () => {
  const result = runGuard(['--root', REPO]);
  assert.equal(result.code, 0);
});

test('⭐⭐⭐ the tree of the repository has no write path without a unit of work', () => {
  const report = scanRoot(REPO);
  // ⭐⭐ The scan is NOT vacuous: the tree really holds the writes.
  assert.ok(report.writes > 0, 'the repository holds write statements');
  assert.ok(
    report.sites.filter((site) => site.writes >= 2).length >= 5,
    'the repository holds write paths with several statements',
  );
  assert.equal(report.violations, 0);
  for (const site of report.sites) {
    if (site.writes < 2) continue;
    assert.equal(site.verdict, 'atomic', `${site.file}:${site.line} ${site.function}`);
    assert.equal(site.outside, 0, `${site.file}:${site.line} ${site.function}`);
  }
});

test('⭐⭐⭐ the machine reads the same numbers as the text', () => {
  const root = scratchTree({ 'server/outside.ts': OUTSIDE_CODE });
  try {
    const result = runGuard(['--root', root, '--json']);
    assert.equal(result.code, 1);
    const report = JSON.parse(result.out) as {
      violations: number;
      writes: number;
      sites: { writes: number; verdict: string; function: string }[];
    };
    assert.equal(report.violations, 1);
    assert.equal(report.writes, 2);
    assert.equal(report.sites.length, 1);
    assert.equal(report.sites[0]!.verdict, 'violation');
    assert.equal(report.sites[0]!.writes, 2);
    assert.equal(report.sites[0]!.function, 'saveFakeThing');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ the exit code is 2 when the path does not exist', () => {
  const result = runGuard(['--root', path.join(os.tmpdir(), 'wasl-no-such-path-atomicity')]);
  assert.equal(result.code, 2);
});

test('⭐⭐⭐ the guard NEVER writes a file of the tree it reads', () => {
  const root = scratchTree({
    'server/outside.ts': OUTSIDE_CODE,
    'server/inside.ts': INSIDE_CODE,
    'src/core/thing.ts': READ_ONLY_CODE,
  });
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

test('⭐⭐⭐ it never crashes on a file that is not TypeScript', () => {
  const root = scratchTree({
    'server/broken.ts': 'export async function oops( {{{ \n insert into fake_things values ($1)',
    'server/empty.ts': '',
    'server/text.md': '# a text, not a program\n\ninsert into fake_things values (1)\n',
  });
  try {
    const result = runGuard(['--root', root]);
    assert.ok(result.code === 0 || result.code === 1);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ the guard answers the same when it is called through a symbolic link', () => {
  const root = scratchTree({ 'server/inside.ts': INSIDE_CODE });
  const link = path.join(root, 'the-guard.ts');
  try {
    fs.symlinkSync(TOOL, link);
    const direct = runGuard(['--root', root]);
    const throughLink = runGuard(['--root', root], link);
    assert.equal(direct.code, 0);
    assert.equal(throughLink.code, 0);
    assert.match(direct.out, /atomicity-guard/);
    assert.match(throughLink.out, /atomicity-guard/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
