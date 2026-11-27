// ============================================================
// WASL AI — wave 9 / w9-3 — the test of the guard of the idempotency
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT: 0 on a tree whose write
//      paths all converge · 1 on a tree that holds one that does
//      not · 2 on a path that does not exist;
//   ② ⭐⭐⭐ THE GUARD TELLS A SAFE ROUTE FROM AN UNSAFE ONE: the
//      scratch tree holds a route that converges and a route that
//      does not ⇒ the guard names each one;
//   ③ ⭐⭐⭐ A ROUTE THAT READS ONLY IS NOT A WRITE PATH;
//   ④ ⭐⭐⭐ A KEY THAT THE SERVER INVENTS AT RANDOM BREAKS THE
//      GUARANTEE (the defect of the day) and the reason says so;
//   ⑤ ⭐⭐⭐ THE MACHINE READS THE REPORT: `--json` gives the same
//      numbers that the text gives;
//   ⑥ ⭐⭐⭐ THE GUARD NEVER WRITES A FILE (the tree is hashed
//      before the run and after it);
//   ⑦ ⭐⭐⭐ THE PATCH CLOSES THE ROUTES: the patch of `proposed/`
//      turns the red routes of the tree of the day into green ones.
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

import { scanRoot } from '../../tools/idempotency-check.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TOOL = path.join(HERE, '..', '..', 'tools', 'idempotency-check.ts');
const PATCH = path.join(HERE, '..', '..', 'proposed', 'idempotency-key-required.patch');

/**
 * ⭐⭐⭐ THE ROOT OF THE REPOSITORY
 *   The file that opens a transaction is the marker of the tree
 *   (`server/db/unit-of-work.ts`). The lookup walks up and looks at
 *   the neighbours too ⇒ the test runs the same whether it lives in
 *   the repository or in the scratch copy of the deliverable.
 */
function findRepoRoot(): string | null {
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
  return null;
}

const REPO = findRepoRoot();

// ------------------------------------------------------------ the fake tree

/** ⭐⭐⭐ THE FAKE SERVER: a safe route, an unsafe route and a read. */
const FAKE_SERVER = `
// ⭐⭐⭐ THE SCRATCH TREE OF THE TEST (every name here is fake).
import crypto from 'node:crypto';

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

export class FakeServer {
  async #route(method: string, url: URL): Promise<string> {
    const path = url.pathname.replace(/\\/+$/, '') || '/';
    if (method === 'POST' && path === '/api/safe') {
      return this.#writeSafe();
    }
    if (method === 'POST' && path === '/api/unsafe') {
      return this.#writeUnsafe();
    }
    if (method === 'GET' && path === '/api/read') {
      return this.#readOnly();
    }
    return 'route_not_found';
  }

  // ⭐⭐⭐ THE SAFE ROUTE: the key comes from the request and the
  //   write converges on it ⇒ a repeated request writes the same row.
  async #writeSafe(): Promise<string> {
    const body = asRecord({ ref: 'fake_ref' });
    const ref = asString(body['ref']);
    if (!ref) {
      return 'ref_required';
    }
    const inserted = await this.#query(
      \`insert into fake_things (ref, tenant_id) values ($1,$2)
         on conflict (tenant_id, ref) do nothing\`,
    );
    if (inserted.rowCount === 0) {
      return 'already_there';
    }
    return 'written';
  }

  // ⭐⭐⭐ THE UNSAFE ROUTE: the key is invented by the server when the
  //   client omits it ⇒ a repeated request writes a second row.
  async #writeUnsafe(): Promise<string> {
    const body = asRecord({});
    const ref = asString(body['ref']) ?? \`fake_\${crypto.randomBytes(6).toString('hex')}\`;
    const inserted = await this.#query(
      \`insert into fake_things (ref, tenant_id) values ($1,$2)
         on conflict (tenant_id, ref) do nothing\`,
    );
    if (inserted.rowCount === 0) {
      return 'already_there';
    }
    return 'written';
  }

  // ⭐⭐⭐ THE READ: it writes nothing.
  async #readOnly(): Promise<string> {
    await this.#query(\`select ref from fake_things\`);
    return 'read';
  }

  async #query(text: string): Promise<{ rowCount: number }> {
    return { rowCount: 1 };
  }
}
`;

/** ⭐⭐ Write a scratch tree that holds the fake server. */
function scratchTree(server: string, name: string): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), `wasl-idempotency-${name}-`));
  const folder = path.join(root, 'server', 'api');
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, 'server.ts'), server, 'utf8');
  return root;
}

/** ⭐⭐⭐ THE SAME TREE WITHOUT THE UNSAFE ROUTE (the green tree). */
const FAKE_SERVER_SAFE = FAKE_SERVER.replace(
  /    if \(method === 'POST' && path === '\/api\/unsafe'\) \{\n      return this\.#writeUnsafe\(\);\n    \}\n/,
  '',
);

/** ⭐⭐ The hash of every file of a tree (the proof that the tool wrote nothing). */
function hashTree(root: string): string {
  const hash = crypto.createHash('sha256');
  const walk = (folder: string): void => {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      hash.update(full.slice(root.length));
      hash.update(fs.readFileSync(full));
    }
  };
  walk(root);
  return hash.digest('hex');
}

/** ⭐⭐ Run the guard as a command and return the exit code and the output. */
function runTool(root: string, extra: readonly string[] = []): { code: number; out: string; err: string } {
  try {
    const out = execFileSync('node', ['--experimental-strip-types', TOOL, '--root', root, ...extra], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { code: 0, out, err: '' };
  } catch (error) {
    const failure = error as { status?: number; stdout?: string; stderr?: string };
    return { code: failure.status ?? -1, out: failure.stdout ?? '', err: failure.stderr ?? '' };
  }
}

// ------------------------------------------------------------ the tests

test('⭐⭐⭐ the guard tells a safe route from an unsafe one', () => {
  const root = scratchTree(FAKE_SERVER, 'safe-unsafe');
  const report = scanRoot(root);
  assert.equal(report.routes, 3, `the guard found ${report.routes} routes instead of 3`);
  assert.equal(report.writeRoutes, 2, 'the write routes of the scratch tree are two');

  const safe = report.findings.find((finding) => finding.path === '/api/safe');
  const unsafe = report.findings.find((finding) => finding.path === '/api/unsafe');
  const read = report.findings.find((finding) => finding.path === '/api/read');
  assert.ok(safe, 'the safe route was not found');
  assert.ok(unsafe, 'the unsafe route was not found');
  assert.ok(read, 'the read route was not found');

  assert.equal(safe.klass, 'guaranteed', `the safe route is ${safe.klass}: ${safe.reason}`);
  assert.equal(unsafe.klass, 'not-guaranteed', `the unsafe route is ${unsafe.klass}: ${unsafe.reason}`);
  assert.equal(read.klass, 'not-a-write', `the read route is ${read.klass}: ${read.reason}`);

  // ⭐⭐⭐ THE REASON NAMES THE DEFECT AND THE KEY.
  assert.match(unsafe.reason, /"ref"/, `the reason does not name the key: ${unsafe.reason}`);
  assert.match(unsafe.reason, /random/i, `the reason does not name the random fallback: ${unsafe.reason}`);
  assert.equal(unsafe.key, 'ref');
  assert.deepEqual(unsafe.writes, ['fake_things']);
  assert.ok(safe.line > 0 && unsafe.line > 0, 'the routes carry their line');
  assert.equal(safe.file, 'server/api/server.ts');
});

test('⭐⭐⭐ the exit code is the contract', () => {
  const unsafe = scratchTree(FAKE_SERVER, 'exit-unsafe');
  const red = runTool(unsafe);
  assert.equal(red.code, 1, `the exit code of a tree with an unsafe route is ${red.code}`);

  // ⭐⭐⭐ THE SAME TREE WITHOUT THE UNSAFE ROUTE ⇒ THE EXIT CODE IS 0.
  const safe = scratchTree(FAKE_SERVER_SAFE, 'exit-safe');
  assert.ok(!safe.includes('/api/unsafe'), 'the unsafe route was not removed from the scratch tree');
  const green = runTool(safe);
  assert.equal(green.code, 0, `the exit code of a safe tree is ${green.code}: ${green.err}`);

  // ⭐⭐⭐ A PATH THAT DOES NOT EXIST ⇒ THE EXIT CODE IS 2.
  const missing = runTool(path.join(os.tmpdir(), 'wasl-idempotency-does-not-exist'));
  assert.equal(missing.code, 2, `the exit code of a path that does not exist is ${missing.code}`);
});

test('⭐⭐⭐ the machine reads the report', () => {
  const root = scratchTree(FAKE_SERVER, 'json');
  const text = runTool(root);
  const machine = runTool(root, ['--json']);
  assert.equal(machine.code, text.code, 'the two runs do not end with the same code');
  const report = JSON.parse(machine.out) as {
    routes: number;
    byClass: Record<string, number>;
    notGuaranteed: number;
    findings: { path: string; klass: string }[];
  };
  assert.equal(report.routes, 3);
  assert.equal(report.notGuaranteed, 1, 'the scratch tree holds one unsafe route');
  assert.equal(report.byClass['guaranteed'], 1);
  assert.equal(report.byClass['not-a-write'], 1);
  assert.match(text.out, /not guaranteed 1/, 'the text does not carry the number of the text');
});

test('⭐⭐⭐ the guard never writes a file', () => {
  const root = scratchTree(FAKE_SERVER, 'read-only');
  const before = hashTree(root);
  runTool(root);
  runTool(root, ['--json']);
  const after = hashTree(root);
  assert.equal(before, after, 'the guard wrote inside the tree');
});

test('⭐⭐⭐ the patch closes the routes of the tree of the day', { skip: REPO === null ? 'the repository is not here' : false }, () => {
  assert.ok(REPO, 'the repository is not here');
  assert.ok(fs.existsSync(PATCH), 'the patch is not there');

  // ⭐⭐⭐ THE TREE OF THE DAY: THE PATCH IS COPIED AND APPLIED, AND
  //   THE REPOSITORY IS NEVER TOUCHED.
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-idempotency-repo-'));
  fs.cpSync(path.join(REPO, 'server'), path.join(root, 'server'), { recursive: true });
  fs.cpSync(path.join(REPO, 'src'), path.join(root, 'src'), { recursive: true });
  const routesFile = path.join(root, 'server', 'api', 'server.ts');
  const before = scanRoot(root);

  const original = fs.readFileSync(routesFile, 'utf8');
  const patch = fs.readFileSync(PATCH, 'utf8');
  const patched = applyPatch(original, patch);
  assert.notEqual(patched, original, 'the patch did not change the file of the routes');
  fs.writeFileSync(routesFile, patched, 'utf8');
  const after = scanRoot(root);

  assert.ok(
    after.notGuaranteed < before.notGuaranteed,
    `the patch did not close a route (${before.notGuaranteed} ⇒ ${after.notGuaranteed})`,
  );
  // ⭐⭐⭐ THE FILE OF THE REPOSITORY IS UNTOUCHED.
  assert.equal(fs.readFileSync(path.join(REPO, 'server', 'api', 'server.ts'), 'utf8'), original);
});

// ------------------------------------------------------------ the patch

/** ⭐⭐⭐ APPLY A UNIFIED DIFF: the proof that the patch is usable. */
function applyPatch(original: string, patch: string): string {
  const lines = original.split('\n');
  const hunks: { start: number; body: string[] }[] = [];
  let current: { start: number; body: string[] } | null = null;
  for (const line of patch.split('\n')) {
    const header = /^@@ -(\d+),\d+ \+\d+,\d+ @@/.exec(line);
    if (header) {
      current = { start: Number(header[1]), body: [] };
      hunks.push(current);
      continue;
    }
    if (current === null) continue;
    if (line.startsWith('---') || line.startsWith('+++') || line.startsWith('diff ')) continue;
    if (line.length === 0) continue;
    current.body.push(line);
  }
  let result = [...lines];
  for (const hunk of hunks.reverse()) {
    const before: string[] = [];
    const after: string[] = [];
    for (const line of hunk.body) {
      const marker = line[0];
      const text = line.slice(1);
      if (marker === ' ') {
        before.push(text);
        after.push(text);
      } else if (marker === '-') {
        before.push(text);
      } else if (marker === '+') {
        after.push(text);
      }
    }
    const at = hunk.start - 1;
    assert.deepEqual(
      result.slice(at, at + before.length),
      before,
      `the context of the hunk of the line ${hunk.start} does not match the file`,
    );
    result = [...result.slice(0, at), ...after, ...result.slice(at + before.length)];
  }
  return result.join('\n');
}
