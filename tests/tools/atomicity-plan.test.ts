// ============================================================
// WASL AI — wave 6 / w6-6 — the test of the plan of the atomicity
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ THE PLAN IS WRITTEN: the tool writes the machine
//      readable plan of the tree it reads;
//   ② ⭐⭐⭐ THE PLAN CARRIES THE CASES: every case has a line · a
//      function · a count of the writes · a verdict · a fix;
//   ③ ⭐⭐⭐ THE PLAN AGREES WITH THE GUARD: the numbers of the plan
//      are the numbers of `tools/atomicity-guard.ts` · every function
//      that writes has a case in the plan · and the repository holds
//      NO event of the audit written in another transaction (w8-8);
//   ④ ⭐⭐⭐ THE BOUNDARY IS FOUND: a scratch tree whose audit is
//      written OUTSIDE the transaction of the write it records is
//      reported as a `split-transaction` case;
//   ⑤ ⭐⭐⭐ THE PLAN NEVER WRITES A FILE OF THE TREE IT READS (the
//      tree is hashed before the run and after it).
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

import { scanRoot } from '../../tools/atomicity-guard.ts';
import { buildPlan, type AtomicityPlan } from '../../tools/atomicity-plan.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TOOL = path.join(HERE, '..', '..', 'tools', 'atomicity-plan.ts');

/** ⭐⭐⭐ THE ROOT OF THE REPOSITORY (the marker is the file that opens a transaction). */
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

// ------------------------------------------------------------ the fake code

/** ⭐⭐ A write and its event in ONE transaction (fake ⇒ no boundary). */
const INSIDE_CODE = `
export async function saveFakeThing(uow: UnitOfWork, name: string): Promise<void> {
  await uow.query(\`insert into fake_things (name) values (\$1)\`, [name]);
  await uow.query(\`update fake_counters set total = total + 1 where name = \$1\`, [name]);
}
`;

/** ⭐⭐ A write, then its event in ANOTHER transaction (fake ⇒ a boundary). */
const SPLIT_CODE = `
export class FakeService {
  async #audit(pool: FakePool, tenantId: string, operation: string, result: string): Promise<void> {
    await pool.query(\`insert into fake_audit_events (tenant_id, operation, result) values (\$1,\$2,\$3)\`, [tenantId, operation, result]);
  }

  async saveFakeThing(pool: FakePool, name: string): Promise<void> {
    await UnitOfWork.run(pool, 'fake_tenant', async (uow) => {
      await uow.query(\`insert into fake_things (name) values (\$1)\`, [name]);
    });
    await this.#audit(pool, 'fake_tenant', 'fake.save', 'allowed');
  }
}
`;

// ------------------------------------------------------------ the helpers

/** ⭐⭐ Write a scratch tree and return its path. */
function scratchTree(files: Readonly<Record<string, string>>): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-atomicity-plan-'));
  for (const [name, content] of Object.entries(files)) {
    const full = path.join(root, name);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, 'utf8');
  }
  return root;
}

/** ⭐⭐ The fingerprint of a tree (the names and the contents). */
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

test('⭐⭐⭐ the plan of the repository agrees with the guard', () => {
  const plan = buildPlan(REPO);
  assert.ok(plan.guard.writes > 0, 'the repository holds write statements');
  assert.equal(plan.guard.violations, 0);
  assert.equal(plan.generatedBy, 'tools/atomicity-plan.ts');
  // ⭐⭐⭐ THE COVERAGE IS EXACT (w8-8): every function that writes has
  //   at least one case in the plan ⇒ ⇒ ⇒ and the number of the cases
  //   of the guard is the number of the sites of the guard.
  // ⭐⭐⭐ THE OLD PROXY WAS A COINCIDENCE: it compared the number of
  //   the STATEMENTS with the number of the FUNCTIONS ⇒ ⇒ ⇒ and it
  //   held only because the boundary cases of the wave six inflated
  //   the count. The two assertions below are exact.
  const report = scanRoot(REPO, ['server', 'src']);
  const sitesWithWrites = report.sites.filter((site) => site.writes > 0).length;
  const guardCases = plan.cases.filter((item) => item.source === 'guard').length;
  assert.equal(guardCases, sitesWithWrites, 'every function that writes has a case in the plan');
  assert.ok(plan.cases.length >= sitesWithWrites, 'the plan covers every site of the guard');
  // ⭐⭐⭐ THE REPOSITORY HOLDS NO SPLIT TRANSACTION (w8-8): the event
  //   of the audit is written INSIDE the transaction of the write it
  //   records ⇒ ⇒ ⇒ and this assertion FAILED before the wave eight
  //   (it reported eleven boundary cases).
  assert.equal(
    plan.byVerdict['split-transaction'] ?? 0,
    0,
    'no event of the audit is written in another transaction than the write it records',
  );
  for (const item of plan.cases) {
    assert.ok(item.file.length > 0);
    assert.ok(item.line >= 1);
    assert.ok(item.function.length > 0);
    assert.ok(item.writes >= 1);
    assert.ok(item.verdict.length > 0);
    assert.ok(item.fix.length > 0);
  }
});

test('⭐⭐⭐ the boundary is found: an event that is written in another transaction', () => {
  const root = scratchTree({ 'server/split.ts': SPLIT_CODE });
  try {
    const plan = buildPlan(root);
    const boundaries = plan.cases.filter((item) => item.verdict === 'split-transaction');
    assert.ok(boundaries.length >= 1, 'the boundary case is reported');
    assert.equal(boundaries[0]!.source, 'boundary');
    assert.match(boundaries[0]!.reason, /another transaction/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ a write and its event in one transaction are not a boundary', () => {
  const root = scratchTree({ 'server/inside.ts': INSIDE_CODE });
  try {
    const plan = buildPlan(root);
    assert.equal(plan.cases.filter((item) => item.verdict === 'split-transaction').length, 0);
    assert.equal(plan.guard.violations, 0);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('⭐⭐⭐ the tool writes the plan and never touches the tree it reads', () => {
  const root = scratchTree({ 'server/inside.ts': INSIDE_CODE });
  const out = path.join(root, 'the-plan.json');
  try {
    const before = fingerprint(path.join(root, 'server'));
    execFileSync(
      process.execPath,
      ['--experimental-strip-types', TOOL, '--root', root, '--out', out],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    );
    const after = fingerprint(path.join(root, 'server'));
    assert.equal(after, before);
    const plan = JSON.parse(fs.readFileSync(out, 'utf8')) as AtomicityPlan;
    assert.equal(plan.generatedBy, 'tools/atomicity-plan.ts');
    assert.ok(Array.isArray(plan.cases));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
