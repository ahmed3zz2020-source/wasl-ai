// ============================================================
// WASL AI — pf-32 — the guard of the API documentation
// ------------------------------------------------------------
// ⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ THE REAL REPOSITORY IS CLEAN: the documentation and the
//      code agree on every route (the tool finds no drift);
//   ② ⭐⭐⭐ A ROUTE THAT THE CODE REGISTERS AND THE SPEC DOES NOT
//      DECLARE is reported (a route that nobody documented);
//   ③ ⭐⭐⭐ A ROUTE THAT THE SPEC DECLARES AND THE CODE NO LONGER
//      REGISTERS is reported (a route that was removed);
//   ④ ⭐⭐⭐ A METHOD THAT DOES NOT MATCH is reported;
//   ⑤ ⭐⭐⭐ AN AUTH THAT DOES NOT MATCH is reported;
//   ⑥ ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT: 0 (clean) · 1 (a drift).
// ⛔ Local files only (no database, no network).
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  extractRoutesFromSource,
  runDriftCheck,
  type DriftFinding,
} from '../../tools/api-spec-drift.ts';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TOOL = path.join(REPO, 'tools', 'api-spec-drift.ts');
const SPEC = path.join(REPO, 'docs', 'api', 'openapi.yaml');
const SERVER = path.join(REPO, 'server', 'api', 'server.ts');

/** ⭐⭐⭐ The spec of the repository — it is the base of every fixture. */
function readSpec(): string {
  return fs.readFileSync(SPEC, 'utf8');
}

/** ⭐ The line of a path key inside the spec. */
function pathKeyLine(spec: string, pathKey: string): number {
  const lines = spec.split('\n');
  const index = lines.findIndex((line) => line.trim() === `"${pathKey}":`);
  assert.ok(index >= 0, `the spec has no path ${pathKey}`);
  return index;
}

/** ⭐⭐⭐ Remove a whole path item — the drift of a route nobody documented. */
function removePathItem(spec: string, pathKey: string): string {
  const lines = spec.split('\n');
  const start = pathKeyLine(spec, pathKey);
  let end = start + 1;
  while (end < lines.length) {
    const line = lines[end]!;
    if (line.trim() === '') {
      end += 1;
      continue;
    }
    // ⭐ the next path key (indent 2) or the end of the paths section.
    if (/^  \S.*:$/.test(line) || (line !== '' && !line.startsWith(' '))) break;
    end += 1;
  }
  lines.splice(start, end - start);
  return lines.join('\n');
}

/** ⭐⭐⭐ Add a path item that the code does not register. */
function addPathItem(spec: string, pathKey: string, method: string): string {
  const lines = spec.split('\n');
  const index = lines.findIndex((line) => line === 'components:');
  assert.ok(index >= 0, 'the spec has no components section');
  lines.splice(
    index,
    0,
    `  "${pathKey}":`,
    `    ${method}:`,
    '      operationId: driftFixtureOperation',
    '      summary: a route that the code does not register.',
    '      security: []',
    '      responses:',
    '        "200":',
    '          description: the answer of the fixture.',
    '',
  );
  return lines.join('\n');
}

/** ⭐⭐⭐ Change the method of one operation of the spec. */
function replaceMethod(spec: string, pathKey: string, from: string, to: string): string {
  const lines = spec.split('\n');
  const start = pathKeyLine(spec, pathKey);
  const index = lines.findIndex((line, at) => at > start && line === `    ${from}:`);
  assert.ok(index >= 0, `the spec has no ${from} on ${pathKey}`);
  lines[index] = `    ${to}:`;
  return lines.join('\n');
}

/** ⭐⭐⭐ Change the auth of one operation of the spec. */
function setSecurity(spec: string, pathKey: string, method: string, entries: readonly string[]): string {
  const lines = spec.split('\n');
  const start = pathKeyLine(spec, pathKey);
  const methodIndex = lines.findIndex((line, at) => at > start && line === `    ${method}:`);
  assert.ok(methodIndex >= 0, `the spec has no ${method} on ${pathKey}`);
  const securityIndex = lines.findIndex((line, at) => at > methodIndex && line === '      security:');
  assert.ok(securityIndex >= 0, `the operation ${method} on ${pathKey} declares no security`);
  let end = securityIndex + 1;
  while (end < lines.length && lines[end]!.startsWith('        ')) end += 1;
  const replacement = entries.length === 0 ? ['      security: []'] : ['      security:', ...entries];
  lines.splice(securityIndex, end - securityIndex, ...replacement);
  return lines.join('\n');
}

/** ⭐⭐⭐ A spec written in a temporary file (it is removed after the test). */
function withSpec(body: string, run: (file: string) => void): void {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-api-drift-'));
  const file = path.join(directory, 'openapi.yaml');
  fs.writeFileSync(file, body, 'utf8');
  try {
    run(file);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

/** ⭐⭐⭐ The kinds of the findings, in the order they were found. */
function kinds(findings: readonly DriftFinding[]): string[] {
  return findings.map((finding) => finding.kind);
}

/** ⭐⭐⭐ Run the command as a process ⇒ the exit code is observed, not assumed. */
function runTool(args: readonly string[]): { status: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync(
      process.execPath,
      ['--experimental-strip-types', TOOL, ...args],
      { encoding: 'utf8', cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    return { status: 0, stdout, stderr: '' };
  } catch (error) {
    const failure = error as { status?: number; stdout?: string; stderr?: string };
    return { status: failure.status ?? 1, stdout: failure.stdout ?? '', stderr: failure.stderr ?? '' };
  }
}

test('pf-32) the guard of the API documentation', async (t) => {
  await t.test('⭐⭐⭐ ① the real repository: the documentation matches the code', () => {
    const report = runDriftCheck({ root: REPO, specPath: SPEC, serverPath: SERVER });
    assert.deepEqual(report.errors, [], 'the check must run without an error on the real repository');
    assert.deepEqual(
      report.findings.map((finding) => `${finding.kind} ${finding.route}`),
      [],
      'the real repository must have no drift',
    );
    assert.equal(report.ok, true);
    // ⭐⭐ The proof that the reader really read the routes (and it is not vacuous).
    assert.ok(
      report.codeRoutes >= 50,
      `the reader must find the routes of the server (it found ${report.codeRoutes})`,
    );
    assert.equal(
      report.specRoutes,
      report.codeRoutes,
      'the spec must declare exactly the routes that the code registers',
    );
    // ⭐⭐ The routes that the reader must find — one of each shape.
    const source = fs.readFileSync(SERVER, 'utf8');
    const code = extractRoutesFromSource(source, 'server/api/server.ts');
    assert.deepEqual(code.errors, [], 'the reader must understand the whole router');
    const found = new Map(code.routes.map((route) => [`${route.method} ${route.path}`, route.auth]));
    assert.equal(found.get('GET /health'), 'none', 'the liveness probe needs no session');
    assert.equal(found.get('GET /ready'), 'none', 'the readiness probe needs no session');
    assert.equal(found.get('GET /api/tickets'), 'bearer', 'the tickets need a session');
    assert.equal(found.get('POST /api/session'), 'none', 'the login needs no session');
    assert.equal(found.get('GET /api/session'), 'bearer', 'the session needs a session');
    assert.equal(found.get('DELETE /api/session'), 'bearer', 'the logout needs a session');
    assert.equal(
      found.get('POST /api/privacy/deletion/status'),
      'none',
      'the receipt of a deletion needs no session',
    );
    assert.equal(
      found.get('POST /api/privacy/deletion/execute'),
      'bearer-or-anonymous',
      'the execution of a deletion takes a session or the request id',
    );
    assert.equal(
      found.get('GET /api/conversations/{ref}'),
      'bearer',
      'the detail of a conversation needs a session',
    );
    assert.equal(
      found.get('PATCH /api/crm/customers/{customerId}'),
      'bearer',
      'the edit of a customer needs a session',
    );
    assert.equal(
      found.get('GET /ui/index.html'),
      'none',
      'the file of the console needs no session',
    );
  });

  await t.test('⭐⭐⭐ ② a route that the spec does not declare is reported', () => {
    const broken = removePathItem(readSpec(), '/api/tickets');
    const report = runDriftCheck({ root: REPO, specPath: SPEC, serverPath: SERVER });
    assert.equal(report.ok, true, 'the base spec is clean');
    withSpec(broken, (file) => {
      const drifted = runDriftCheck({ root: REPO, specPath: file, serverPath: SERVER });
      assert.equal(drifted.ok, false, 'the drift must be found');
      assert.ok(
        kinds(drifted.findings).includes('route-missing-from-spec'),
        `the finding must name the route that is missing: ${JSON.stringify(drifted.findings)}`,
      );
      const missing = drifted.findings.filter((finding) => finding.kind === 'route-missing-from-spec');
      assert.equal(missing.length, 2, 'the path carried two methods and both of them are missing');
      assert.ok(
        missing.some((finding) => finding.route === 'GET /api/tickets'),
        'the list must name the read of the tickets',
      );
      assert.ok(
        missing.some((finding) => finding.route === 'POST /api/tickets'),
        'the list must name the creation of a ticket',
      );
      assert.ok(
        missing.every((finding) => finding.detail.includes('server/api/server.ts')),
        'the finding must quote the line of the code',
      );
    });
  });

  await t.test('⭐⭐⭐ ③ a route that the code no longer registers is reported', () => {
    const broken = addPathItem(readSpec(), '/api/route-that-does-not-exist', 'get');
    withSpec(broken, (file) => {
      const drifted = runDriftCheck({ root: REPO, specPath: file, serverPath: SERVER });
      assert.equal(drifted.ok, false, 'the drift must be found');
      assert.ok(
        kinds(drifted.findings).includes('route-not-in-code'),
        `the finding must name the route that does not exist: ${JSON.stringify(drifted.findings)}`,
      );
      const extra = drifted.findings.find((finding) => finding.kind === 'route-not-in-code');
      assert.equal(extra?.route, 'GET /api/route-that-does-not-exist');
    });
  });

  await t.test('⭐⭐⭐ ④ a method that does not match is reported', () => {
    const broken = replaceMethod(readSpec(), '/api/tickets', 'get', 'put');
    withSpec(broken, (file) => {
      const drifted = runDriftCheck({ root: REPO, specPath: file, serverPath: SERVER });
      assert.equal(drifted.ok, false, 'the drift must be found');
      assert.ok(
        kinds(drifted.findings).includes('method-mismatch'),
        `the finding must name the method that does not match: ${JSON.stringify(drifted.findings)}`,
      );
      const mismatch = drifted.findings.filter((finding) => finding.kind === 'method-mismatch');
      assert.ok(
        mismatch.some((finding) => finding.route === 'GET /api/tickets'),
        'the list must name the method that the code registers',
      );
      assert.ok(
        mismatch.some((finding) => finding.route === 'PUT /api/tickets'),
        'the list must name the method that the spec declares',
      );
    });
  });

  await t.test('⭐⭐⭐ ⑤ an auth that does not match is reported', () => {
    const broken = setSecurity(readSpec(), '/api/tickets', 'get', []);
    withSpec(broken, (file) => {
      const drifted = runDriftCheck({ root: REPO, specPath: file, serverPath: SERVER });
      assert.equal(drifted.ok, false, 'the drift must be found');
      assert.ok(
        kinds(drifted.findings).includes('auth-mismatch'),
        `the finding must name the auth that does not match: ${JSON.stringify(drifted.findings)}`,
      );
      const mismatch = drifted.findings.find((finding) => finding.kind === 'auth-mismatch');
      assert.equal(mismatch?.route, 'GET /api/tickets');
      assert.ok(
        (mismatch?.detail ?? '').includes('bearer'),
        'the finding must name the auth of the code',
      );
    });
  });

  await t.test('⭐⭐⭐ ⑥ the exit code is the contract', () => {
    const clean = runTool([]);
    assert.equal(clean.status, 0, 'the real repository must exit with 0');
    assert.ok(
      clean.stdout.includes('0 drift'),
      `the report must say that there is no drift: ${clean.stdout}`,
    );
    const broken = removePathItem(readSpec(), '/api/tickets');
    withSpec(broken, (file) => {
      const drifted = runTool(['--spec', file]);
      assert.equal(drifted.status, 1, 'a drift must exit with 1');
      assert.ok(
        drifted.stdout.includes('route-missing-from-spec'),
        `the report must name the drift: ${drifted.stdout}`,
      );
      assert.ok(
        drifted.stdout.includes('GET /api/tickets'),
        `the report must name the route: ${drifted.stdout}`,
      );
    });
    const missing = runTool(['--spec', path.join(REPO, 'docs', 'api', 'there-is-no-such-spec.yaml')]);
    assert.equal(missing.status, 2, 'a spec that cannot be read must exit with 2');
  });
});
