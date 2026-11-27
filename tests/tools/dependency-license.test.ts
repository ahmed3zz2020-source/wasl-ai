// ============================================================
// WASL AI — pf-25 — the guard of the licences of the dependencies
// ------------------------------------------------------------
// ⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ AN ALLOWED LICENCE PASSES: the tool reads the manifest,
//      reads the installed package, reads the licence of it, and it
//      prints the table and exits 0;
//   ② ⭐⭐⭐ A FORBIDDEN LICENCE FAILS: the copyleft family stops the
//      whole audit (a half audit is a lie) and the report NAMES the
//      package and the licence;
//   ③ ⭐⭐⭐ AN UNKNOWN LICENCE FAILS: a package with NO licence field
//      is not a pass — "we did not find it" is not "it is fine";
//   ④ ⭐⭐⭐ AN EMPTY DEPENDENCY LIST PASSES: there is nothing to
//      refuse, so the tool says so plainly and exits 0;
//   ⑤ ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT: 0 (all allowed) · 1 (a
//      forbidden or an unknown licence) · 2 (the manifest could not
//      be read);
//   ⑥ ⭐⭐⭐ THE TOOL IS OFFLINE: it reads local files only — no
//      socket, no registry, no dependency of its own.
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
  ALLOWED_LICENSES,
  auditRoot,
  classifyLicence,
  extractLicence,
  type Verdict,
} from '../../tools/dependency-license-check.ts';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TOOL = path.join(REPO, 'tools', 'dependency-license-check.ts');

/** ⭐⭐⭐ A temporary repository (cleaned up after every test). */
function withFixture(
  manifest: unknown,
  packages: Readonly<Record<string, unknown>>,
  run: (root: string) => void,
): void {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-licence-'));
  try {
    fs.writeFileSync(
      path.join(root, 'package.json'),
      typeof manifest === 'string' ? manifest : JSON.stringify(manifest),
      'utf8',
    );
    for (const [name, packageManifest] of Object.entries(packages)) {
      const directory = path.join(root, 'node_modules', ...name.split('/'));
      fs.mkdirSync(directory, { recursive: true });
      fs.writeFileSync(
        path.join(directory, 'package.json'),
        typeof packageManifest === 'string' ? packageManifest : JSON.stringify(packageManifest),
        'utf8',
      );
    }
    run(root);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

/** ⭐⭐⭐ Run the CLI and capture both streams and the exit code. */
function runTool(args: readonly string[]): { code: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync(process.execPath, ['--experimental-strip-types', TOOL, ...args], {
      encoding: 'utf8',
      cwd: REPO,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { code: 0, stdout, stderr: '' };
  } catch (error) {
    const failure = error as { status?: number; stdout?: string; stderr?: string };
    return {
      code: failure.status ?? 1,
      stdout: failure.stdout ?? '',
      stderr: failure.stderr ?? '',
    };
  }
}

test('pf-25 — the guard of the licences of the dependencies', async (t) => {
  await t.test('⭐⭐⭐ ① an ALLOWED licence passes and the table names it', () => {
    withFixture(
      { name: 'fixture', version: '1.0.0', dependencies: { 'ok-pkg': '^3.0.0' } },
      { 'ok-pkg': { name: 'ok-pkg', version: '3.1.4', license: 'MIT' } },
      (root) => {
        const run = runTool(['--root', root]);
        assert.equal(run.code, 0, `⭐⭐⭐ the tool refused an allowed licence: ${run.stderr}`);
        assert.match(run.stdout, /ok-pkg/, '⭐⭐⭐ the table does not name the dependency');
        assert.match(run.stdout, /MIT/, '⭐⭐⭐ the table does not carry the licence');
        assert.match(run.stdout, /3\.1\.4/, '⭐⭐⭐ the table does not carry the installed version');
        assert.match(run.stdout, /مسموح/, '⭐⭐⭐ the table does not carry the verdict');

        // ⭐⭐⭐ and the decision of the tool itself says the same thing.
        const audit = auditRoot(root);
        assert.equal(audit.ok, true, '⭐⭐⭐ the audit says an allowed licence failed');
        assert.equal(audit.dependencies.length, 1, '⭐⭐⭐ the audit does not hold the dependency');
        assert.equal(audit.dependencies[0]?.verdict, 'allowed', '⭐⭐⭐ the verdict is not allowed');
        assert.equal(audit.dependencies[0]?.licence, 'MIT', '⭐⭐⭐ the licence was not read');
      },
    );
  });

  await t.test('⭐⭐⭐ ①-B every licence of the allow list is allowed', () => {
    for (const licence of ALLOWED_LICENSES) {
      const decision = classifyLicence(licence);
      assert.equal(
        decision.verdict,
        'allowed',
        `⭐⭐⭐ the tool refused the allowed licence ${licence}`,
      );
    }
    // ⭐⭐⭐ and the legacy forms of the manifest carry the same licence.
    assert.equal(extractLicence({ license: { type: 'MIT', url: 'x' } }), 'MIT', '⭐⭐⭐ the legacy object form was lost');
    assert.equal(
      extractLicence({ licenses: [{ type: 'ISC', url: 'x' }] }),
      'ISC',
      '⭐⭐⭐ the SPDX id of the legacy array was lost',
    );
    assert.equal(extractLicence({ license: 'Apache-2.0' }), 'Apache-2.0', '⭐⭐⭐ the licence field was lost');
    assert.equal(extractLicence({}), null, '⭐⭐⭐ a package without a licence is not unknown');
  });

  await t.test('⭐⭐⭐ ② a FORBIDDEN licence (GPL) fails and the report names it', () => {
    withFixture(
      { name: 'fixture', version: '1.0.0', dependencies: { 'gpl-pkg': '^1.0.0' } },
      { 'gpl-pkg': { name: 'gpl-pkg', version: '1.0.0', license: 'GPL-3.0-only' } },
      (root) => {
        const run = runTool(['--root', root]);
        assert.equal(run.code, 1, '⭐⭐⭐ the tool accepted a copyleft dependency');
        assert.match(run.stdout, /gpl-pkg/, '⭐⭐⭐ the report does not name the offending package');
        assert.match(run.stdout, /GPL-3\.0-only/, '⭐⭐⭐ the report does not carry the licence');
        assert.match(run.stdout, /مرفوض/, '⭐⭐⭐ the report does not carry the verdict');
        assert.match(run.stderr, /gpl-pkg/, '⭐⭐⭐ the failure line does not name the package');

        const audit = auditRoot(root);
        assert.equal(audit.ok, false, '⭐⭐⭐ the audit says a copyleft dependency passed');
        assert.equal(audit.dependencies[0]?.verdict, 'forbidden', '⭐⭐⭐ the verdict is not forbidden');
      },
    );

    // ⭐⭐⭐ every family of the policy is caught, and the variants of
    // ⭐⭐⭐ a family are caught too (the identifier changes, the
    // ⭐⭐⭐ obligation does not).
    const forbidden: readonly string[] = [
      'GPL-2.0',
      'GPL-2.0-only',
      'GPL-2.0-or-later',
      'GPL-3.0',
      'GPL-3.0-only',
      'GPL-3.0-or-later',
      'AGPL-3.0',
      'AGPL-3.0-only',
      'LGPL-2.1-or-later',
      'SSPL-1.0',
      'EUPL-1.2',
      'OSL-3.0',
    ];
    for (const licence of forbidden) {
      const decision = classifyLicence(licence);
      assert.equal(
        decision.verdict,
        'forbidden',
        `⭐⭐⭐ the tool accepted the forbidden licence ${licence}`,
      );
    }
  });

  await t.test('⭐⭐⭐ ③ an UNKNOWN licence fails (a package with no licence)', () => {
    withFixture(
      { name: 'fixture', version: '1.0.0', dependencies: { 'no-lic': '^2.0.0' } },
      { 'no-lic': { name: 'no-lic', version: '2.0.0' } },
      (root) => {
        const run = runTool(['--root', root]);
        assert.equal(run.code, 1, '⭐⭐⭐ the tool accepted a package with no licence');
        assert.match(run.stdout, /no-lic/, '⭐⭐⭐ the report does not name the package');
        assert.match(run.stdout, /مجهول/, '⭐⭐⭐ the report does not carry the unknown verdict');
        assert.match(run.stderr, /no-lic/, '⭐⭐⭐ the failure line does not name the package');

        const audit = auditRoot(root);
        assert.equal(audit.ok, false, '⭐⭐⭐ the audit says an unknown licence passed');
        assert.equal(audit.dependencies[0]?.verdict, 'unknown', '⭐⭐⭐ the verdict is not unknown');
        assert.equal(audit.dependencies[0]?.licence, null, '⭐⭐⭐ a licence was invented');
      },
    );

    // ⭐⭐⭐ a licence the policy does not know is not a pass either.
    const decision = classifyLicence('SEE LICENSE IN LICENSE.md');
    assert.equal(decision.verdict, 'unknown', '⭐⭐⭐ an unknown licence identifier passed');
    assert.equal(classifyLicence(null).verdict, 'unknown', '⭐⭐⭐ a missing licence passed');
    assert.equal(classifyLicence('   ').verdict, 'unknown', '⭐⭐⭐ an empty licence passed');
  });

  await t.test('⭐⭐⭐ ④ an EMPTY dependency list passes', () => {
    withFixture({ name: 'fixture', version: '1.0.0' }, {}, (root) => {
      const run = runTool(['--root', root]);
      assert.equal(run.code, 0, `⭐⭐⭐ the tool refused an empty manifest: ${run.stderr}`);
      assert.match(run.stdout, /لا اعتماديات/, '⭐⭐⭐ the report does not say that there is nothing to audit');

      const audit = auditRoot(root);
      assert.equal(audit.dependencies.length, 0, '⭐⭐⭐ the audit holds dependencies');
      assert.equal(audit.counts.total, 0, '⭐⭐⭐ the total is not zero');
      assert.equal(audit.ok, true, '⭐⭐⭐ the audit says an empty manifest failed');
    });
  });

  await t.test('⭐⭐⭐ ⑤ the exit code is the contract', () => {
    // ⭐⭐⭐ 0 => every dependency is allowed.
    withFixture(
      { name: 'fixture', version: '1.0.0', dependencies: { 'ok-pkg': '^1.0.0' } },
      { 'ok-pkg': { name: 'ok-pkg', version: '1.0.0', license: 'Apache-2.0' } },
      (root) => {
        assert.equal(runTool(['--root', root]).code, 0, '⭐⭐⭐ the exit code of a pass is not 0');
      },
    );

    // ⭐⭐⭐ 1 => a forbidden or an unknown licence.
    withFixture(
      { name: 'fixture', version: '1.0.0', dependencies: { 'gpl-pkg': '^1.0.0' } },
      { 'gpl-pkg': { name: 'gpl-pkg', version: '1.0.0', license: 'AGPL-3.0' } },
      (root) => {
        assert.equal(runTool(['--root', root]).code, 1, '⭐⭐⭐ the exit code of a refusal is not 1');
      },
    );

    // ⭐⭐⭐ 2 => the manifest could not be read (the check did NOT run).
    const missing = runTool(['--root', path.join(os.tmpdir(), 'wasl-licence-missing-root')]);
    assert.equal(missing.code, 2, '⭐⭐⭐ the exit code of a missing manifest is not 2');
    assert.match(missing.stderr, /manifest_missing/, '⭐⭐⭐ the refusal has no code');
  });

  await t.test('⭐⭐⭐ ⑥ the tool is OFFLINE and it adds no dependency', () => {
    const source = fs.readFileSync(TOOL, 'utf8');
    // ⭐⭐⭐ no socket, no registry, no fetch.
    assert.doesNotMatch(source, /node:https?|node:net|node:dgram|node:tls/, '⭐⭐⭐ the tool opens a socket');
    assert.doesNotMatch(source, /\bfetch\s*\(/, '⭐⭐⭐ the tool calls fetch');
    assert.doesNotMatch(source, /require\(['"]https?['"]\)/, '⭐⭐⭐ the tool requires a network module');
    // ⭐⭐⭐ and it imports nothing but the Node built-ins.
    const imports = [...source.matchAll(/^import\s+(?:.*?\s+from\s+)?['"]([^'"]+)['"]/gm)].map(
      (match) => match[1] ?? '',
    );
    assert.ok(imports.length > 0, '⭐⭐⭐ the tool imports nothing');
    for (const specifier of imports) {
      assert.match(specifier, /^node:/, `⭐⭐⭐ the tool imports ${specifier} (a new dependency)`);
    }
  });

  await t.test('⭐⭐⭐ ⑦ the repository itself passes the audit (the real result)', () => {
    const run = runTool(['--root', REPO]);
    const pgInstalled = fs.existsSync(path.join(REPO, 'node_modules', 'pg', 'package.json'));
    if (pgInstalled) {
      // ⭐⭐⭐ the installed `pg` declares the MIT licence ⇒ it is allowed.
      assert.equal(run.code, 0, `⭐⭐⭐ the repository failed its own audit: ${run.stdout}`);
      assert.match(run.stdout, /pg/, '⭐⭐⭐ the table does not name the dependency of the repository');
      const audit = auditRoot(REPO);
      const pg = audit.dependencies.find((entry) => entry.name === 'pg');
      assert.ok(pg, '⭐⭐⭐ the dependency of the repository is missing from the audit');
      assert.equal(pg.verdict as Verdict, 'allowed', '⭐⭐⭐ the dependency of the repository is not allowed');
      assert.match(pg.licence ?? '', /^(MIT|PostgreSQL)$/, '⭐⭐⭐ the licence of the dependency is not the expected one');
    } else {
      // ⭐⭐⭐ the package is NOT installed ⇒ its licence cannot be read
      // ⭐⭐⭐ ⇒ the tool refuses it (that is the contract of the tool).
      assert.equal(run.code, 1, '⭐⭐⭐ the tool accepted a dependency it could not read');
      assert.match(run.stdout, /pg/, '⭐⭐⭐ the report does not name the dependency of the repository');
    }
  });
});
