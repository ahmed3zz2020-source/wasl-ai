// ============================================================
// WASL AI — wave 8 / w8-8 — the test of the guard of the transaction of the audit
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT: 0 on a tree where the event
//      of the audit is written inside the transaction of the write it
//      documents · 1 on a copy where the event is written in another
//      transaction · 2 on a path that does not exist;
//   ② ⭐⭐⭐ THE TWO COPIES DIFFER ONLY IN THE PLACE OF THE EVENT (the
//      fixtures are two copies of the same shape) ⇒ ⇒ ⇒ and the guard
//      tells them apart;
//   ③ ⭐⭐⭐ THE EVENT OF THE AUDIT AND ITS WRITE ARE PAIRED: the report
//      names the operation, the writer, the transaction and the writes;
//   ④ ⭐⭐⭐ WHAT THE GUARD CANNOT ANALYSE IS SHOWN: the SQL that a
//      module holds as data is reported apart (and never dropped);
//   ⑤ ⭐⭐⭐ THE MACHINE READS THE REPORT: `--json` gives the same
//      numbers that the text gives;
//   ⑥ ⭐⭐⭐ THE GUARD NEVER WRITES A FILE (the tree is hashed before
//      the run and after it ⇒ the hashes are equal);
//   ⑦ ⭐⭐⭐ THE GUARD RUNS ALONE: no database, no server, no network
//      (the source of the tool carries no client of a database);
//   ⑧ ⭐⭐⭐ THE GUARD DOES NOT WIDEN THE SCOPE OF THE GUARD OF THE
//      ATOMICITY: it borrows no file of it ⇒ ⇒ ⇒ and it has its own
//      contract.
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

import { parseWrite, scanRoot } from '../../tools/audit-transaction-check.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** ⭐⭐⭐ THE TOOL (the path is the same in the deliverable and in the tree). */
const TOOL = path.join(HERE, '..', '..', 'tools', 'audit-transaction-check.ts');

/** ⭐⭐⭐ THE COPIES OF THE FILE (they live inside the deliverable). */
const FIXTURES = path.join(HERE, 'fixtures', 'audit-transaction');

/**
 * ⭐⭐⭐ THE ROOT OF THE TREE
 *   The marker is the file that opens a transaction ⇒ ⇒ ⇒ and the walk
 *   goes up ⇒ ⇒ ⇒ and it looks at the neighbours too ⇒ ⇒ ⇒ so the test
 *   runs the same whether it lives in the repository or in the folder
 *   of the deliverable.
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

// ------------------------------------------------------------ the helpers

/** ⭐⭐ Write a scratch tree and return its path. */
function scratchTree(files: Readonly<Record<string, string>>): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-audit-transaction-'));
  for (const [name, content] of Object.entries(files)) {
    const full = path.join(root, name);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, 'utf8');
  }
  return root;
}

/** ⭐⭐⭐ THE TREE OF THE HEALTHY COPY (the event is inside the transaction). */
function healthyTree(): string {
  return scratchTree({
    'server/fake-thing.ts': fs.readFileSync(path.join(FIXTURES, 'inside-the-transaction.ts'), 'utf8'),
  });
}

/** ⭐⭐⭐ THE TREE OF THE BROKEN COPY (the event is in another transaction). */
function brokenTree(): string {
  return scratchTree({
    'server/fake-thing.ts': fs.readFileSync(path.join(FIXTURES, 'another-transaction.ts'), 'utf8'),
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

test('⭐⭐⭐ the exit code is 0 on the copy where the event is inside the transaction', () => {
  const root = healthyTree();
  try {
    const result = runGuard(['--root', root]);
    assert.equal(result.code, 0);
    assert.match(result.out, /split-transaction 0/);
    assert.doesNotMatch(result.out, /SPLIT-TRANSACTION/);
    // ⭐⭐⭐ The scan is NOT vacuous: the copy really holds an event of
    // ⭐⭐⭐ the audit and the tool really found it.
    assert.match(result.out, /audit_events/);
    assert.match(result.out, /same-transaction 2/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ the exit code is 1 on the copy where the event is in another transaction', () => {
  const root = brokenTree();
  try {
    const result = runGuard(['--root', root]);
    assert.equal(result.code, 1);
    assert.match(result.out, /SPLIT-TRANSACTION/);
    assert.match(result.out, /fake\.create/);
    assert.match(result.out, /split-transaction 1/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ the two copies differ only in the place of the event', () => {
  const healthy = healthyTree();
  const broken = brokenTree();
  try {
    const inside = scanRoot(healthy);
    const outside = scanRoot(broken);
    assert.equal(inside.violations, 0);
    assert.equal(outside.violations, 1);
    // ⭐⭐⭐ The two copies hold the same number of sites ⇒ ⇒ ⇒ and the
    // ⭐⭐⭐ difference is the verdict and nothing else.
    assert.equal(inside.sites.length, outside.sites.length);
    const good = inside.sites.find((site) => site.kind === 'call');
    const bad = outside.sites.find((site) => site.kind === 'call');
    assert.ok(good !== undefined, 'the healthy copy holds the call of the recorder');
    assert.ok(bad !== undefined, 'the broken copy holds the call of the recorder');
    assert.equal(good.verdict, 'same-transaction');
    assert.equal(bad.verdict, 'split-transaction');
    assert.equal(good.operation, bad.operation);
    assert.equal(good.operation, 'fake.create');
    assert.equal(good.writes, bad.writes);
    assert.equal(good.writer, bad.writer);
  } finally {
    fs.rmSync(healthy, { recursive: true, force: true });
    fs.rmSync(broken, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ the report names the operation, the writer and the writes', () => {
  const root = brokenTree();
  try {
    const report = scanRoot(root);
    const site = report.sites.find((item) => item.kind === 'call');
    assert.ok(site !== undefined, 'the broken copy holds the call of the recorder');
    assert.equal(site.operation, 'fake.create');
    assert.equal(site.result, 'allowed');
    assert.equal(site.documents, 'write');
    assert.equal(site.writer, 'recordFakeEvent');
    assert.equal(site.writes, 1);
    assert.equal(site.writesInSameTransaction, 0);
    assert.match(site.reason, /opens a transaction of its own/);
    // ⭐⭐⭐ The tables of the trail are named (and they are read from a
    // ⭐⭐⭐ real file of the tree).
    assert.ok(report.tables.some((table) => table.name === 'audit_events'));
    // ⭐⭐⭐ The writers of the trail are named.
    assert.ok(report.writers.some((writer) => writer.name === 'recordFakeEvent'));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ what the guard cannot analyse is shown and not dropped', () => {
  const root = scratchTree({
    'server/held.ts': fs.readFileSync(path.join(FIXTURES, 'held-as-data.ts'), 'utf8'),
  });
  try {
    const report = scanRoot(root);
    assert.equal(report.held.length, 1);
    assert.equal(report.held[0]!.table, 'audit_events');
    const result = runGuard(['--root', root]);
    assert.match(result.out, /held as data 1/);
    assert.match(result.out, /hold as DATA/);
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
      files: number;
      byVerdict: Record<string, number>;
      sites: { verdict: string; operation: string }[];
    };
    assert.equal(report.violations, 1);
    assert.equal(report.files, 1);
    assert.equal(report.byVerdict['split-transaction'], 1);
    assert.equal(report.sites.length, 2);
    const site = report.sites.find((item) => item.verdict === 'split-transaction');
    assert.ok(site !== undefined, 'the broken copy holds a site of another transaction');
    assert.equal(site.operation, 'fake.create');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ the exit code is 2 when the path does not exist', () => {
  const result = runGuard(['--root', path.join(os.tmpdir(), 'wasl-no-such-path-audit')]);
  assert.equal(result.code, 2);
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
  // ⭐⭐⭐ The guard borrows NO file of the guard of the atomicity ⇒ ⇒ ⇒
  // ⭐⭐⭐ and it does not widen its scope and it does not change its
  // ⭐⭐⭐ contract.
  assert.doesNotMatch(source, /from\s+['"]\.\/atomicity-guard\.ts['"]/);
});

test('⭐⭐⭐ the kind of a statement is read from its text', () => {
  assert.deepEqual(parseWrite('insert into fake_things (id) values ($1)'), { kind: 'insert', table: 'fake_things' });
  assert.deepEqual(parseWrite('  update fake_things set name = $1'), { kind: 'update', table: 'fake_things' });
  assert.deepEqual(parseWrite('delete from fake_things where id = $1'), { kind: 'delete', table: 'fake_things' });
  assert.equal(parseWrite('select id from fake_things'), null);
  assert.equal(parseWrite('DELETE'), null);
});

test('⭐⭐⭐ the tree of the repository is read without a server and without a database', () => {
  const report = scanRoot(REPO);
  // ⭐⭐⭐ The scan is NOT vacuous: the tree really holds the trail.
  assert.ok(report.tables.length > 0, 'the repository holds the tables of the trail');
  assert.ok(report.sites.length > 0, 'the repository holds the sites of the trail');
  assert.ok(
    report.writers.some((writer) => writer.name === '#audit'),
    'the repository holds the recorder of the trail',
  );
  // ⭐⭐⭐ Every site has a verdict and a reason ⇒ ⇒ ⇒ and the count of
  // ⭐⭐⭐ the verdicts is the number of the sites.
  const total = Object.values(report.byVerdict).reduce((sum, value) => sum + value, 0);
  assert.equal(total, report.sites.length);
  for (const site of report.sites) {
    assert.ok(site.reason.length > 0, `${site.file}:${site.line}`);
    assert.ok(
      ['same-transaction', 'split-transaction', 'no-write', 'unanalysed'].includes(site.verdict),
      `${site.file}:${site.line}`,
    );
  }
});

test('⭐⭐⭐ the exit code of the tree of the repository is 0 or 1 (never 2)', () => {
  const result = runGuard(['--root', REPO]);
  assert.ok(result.code === 0 || result.code === 1, `the code was ${result.code}`);
  assert.match(result.out, /audit-transaction-check/);
});
