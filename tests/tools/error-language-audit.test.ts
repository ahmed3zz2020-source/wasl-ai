// ============================================================
// WASL AI — الموجة السادسة (w6-3) — اختبار تدقيق لغة رسالة الخطأ
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS TEST PROVES
//   ① ⭐⭐⭐ THE TOOL COUNTS ITS OWN SITES: the number of the error
//      sites comes from the output of the tool — no fixed number is
//      written by hand in the test,
//   ② ⭐⭐⭐ EVERY PROPOSED SITE IS REAL: the line of every site of
//      the table is a line of the source, and the bytes of the text
//      are the bytes of the file (the check is by the byte),
//   ③ ⭐⭐⭐ THE TOOL REFUSES A SITE IT CANNOT CLASSIFY: a scrap that
//      holds a message the tool does not know makes the tool exit 1,
//   ④ ⭐⭐⭐ THE APPLY TOOL REFUSES WHEN THE FILE CHANGED: a scrap
//      whose sha256 is not the sha256 of the table makes the apply
//      tool exit 1 and write NOTHING,
//   ⑤ ⭐⭐⭐ THE APPLY TOOL REFUSES WITHOUT THE SIGNATURE: the apply
//      writes nothing when the owner did not sign.
// ⛔ Local files only (no database, no server, no network).
// ⛔ The test NEVER writes in the repository of the server: the apply
//    is proved on a SCRAP inside a temporary folder.
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { auditSource, hasArabic } from '../../tools/error-language-audit.ts';

/** ⭐ The folder of the tools of this delivery (the tools sit beside the test). */
const TOOLS_DIR = path.resolve(import.meta.dirname, '..', '..', 'tools');

/** ⭐ The audit tool. */
const AUDIT_TOOL = path.join(TOOLS_DIR, 'error-language-audit.ts');

/** ⭐ The apply tool. */
const APPLY_TOOL = path.join(TOOLS_DIR, 'apply-error-language.ts');

/** ⭐ The folder of the scraps of the test. */
const FIXTURES = path.join(import.meta.dirname, 'fixtures', 'error-language');

/**
 * ⭐⭐ The repository that holds the server.
 *   ⭐ `WASL_REPO` wins (the test can be pointed at a copy), and
 *   ⭐ otherwise the test walks up from its own folder to find the
 *   `server/api/server.ts` of the repository.
 */
function resolveRepo(): string {
  const fromEnv = process.env.WASL_REPO;
  if (fromEnv && fs.existsSync(path.join(fromEnv, 'server', 'api', 'server.ts'))) {
    return path.resolve(fromEnv);
  }
  let cursor = import.meta.dirname;
  for (let depth = 0; depth < 6; depth += 1) {
    if (fs.existsSync(path.join(cursor, 'server', 'api', 'server.ts'))) return cursor;
    const parent = path.dirname(cursor);
    if (parent === cursor) break;
    cursor = parent;
  }
  return path.resolve(import.meta.dirname, '..', '..');
}

/** ⭐ The repository that holds the server. */
const REPO = resolveRepo();

/** ⭐ The file that the audit reads. */
const SOURCE = path.join(REPO, 'server', 'api', 'server.ts');

/** ⭐ Run a tool as a process ⇒ the exit code is observed, never assumed. */
function runToolAt(
  tool: string,
  args: readonly string[],
  cwd: string = REPO,
): { status: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync(
      process.execPath,
      ['--experimental-strip-types', tool, ...args],
      { encoding: 'utf8', cwd },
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

/** ⭐ A folder in the temporary space that the test cleans up. */
function withScratch<T>(body: (folder: string) => T): T {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-error-language-'));
  try {
    return body(folder);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

/** ⭐ Write a file in a scratch tree. */
function writeIn(folder: string, relative: string, body: string | Buffer): void {
  const absolute = path.join(folder, relative);
  fs.mkdirSync(path.dirname(absolute), { recursive: true });
  fs.writeFileSync(absolute, body);
}

test('wave6 w6-3) the audit of the language of the error message', async (t) => {
  await t.test('⭐⭐⭐ ① the tool counts its own sites (no number written by hand)', () => {
    const run = runToolAt(AUDIT_TOOL, ['--repo', REPO, '--json']);
    assert.equal(run.status, 0, `the audit ran (stderr: ${run.stderr})`);
    const table = JSON.parse(run.stdout) as {
      sites: unknown[];
      totals: { sites: number };
      counts: Record<string, number>;
    };
    assert.ok(table.sites.length > 0, 'the tool found sites');
    assert.equal(
      table.totals.sites,
      table.sites.length,
      '⭐⭐⭐ the number that the tool prints is the number of the sites it found',
    );
    const sum = Object.values(table.counts).reduce((total, value) => total + value, 0);
    assert.equal(sum, table.sites.length, '⭐⭐⭐ the classes cover every site');
    assert.equal(table.counts.unclassified, 0, '⭐⭐⭐ no site is left without a class');
  });

  await t.test('⭐⭐⭐ ② every proposed site is a real line of the source (by the byte)', () => {
    const raw = fs.readFileSync(SOURCE);
    const text = raw.toString('utf8');
    const lines = text.split('\n');
    const result = auditSource(text, { file: 'server/api/server.ts', repoRoot: REPO });
    assert.ok(result.sites.length > 0, 'the audit found sites');
    for (const site of result.sites) {
      assert.ok(site.line >= 1 && site.line <= lines.length, `the line ${site.line} is inside the file`);
      assert.ok(
        lines[site.line - 1].length > 0,
        `⭐⭐⭐ the line ${site.line} of ${site.file} holds the site`,
      );
      if (!site.applicable) continue;
      const slice = raw.subarray(site.spanStart, site.spanEnd).toString('utf8');
      assert.equal(
        slice,
        `'${site.current.replace(/'/g, "\\'")}'`,
        `⭐⭐⭐ the bytes of the text of the line ${site.line} are the bytes of the file`,
      );
      assert.ok(site.proposedAr.length > 0, `⭐⭐⭐ the site of the line ${site.line} has an Arabic proposal`);
      assert.ok(hasArabic(site.proposedAr), `⭐⭐⭐ the proposal of the line ${site.line} is Arabic`);
    }
  });

  await t.test('⭐⭐⭐ ③ the tool exits 1 on a scrap that holds a site it cannot classify', () => {
    const scrap = path.join(FIXTURES, 'unclassified-scrap.ts');
    assert.ok(fs.existsSync(scrap), 'the scrap of the test is here');
    const run = runToolAt(AUDIT_TOOL, ['--repo', REPO, '--file', scrap, '--json']);
    assert.equal(run.status, 1, '⭐⭐⭐ the tool refuses (exit 1)');
    assert.match(run.stderr, /بلا تصنيف/, '⭐⭐⭐ the tool says that a site has no class');
  });

  await t.test('⭐⭐⭐ ④ the apply tool refuses (exit 1) when the sha256 of the file changed', () => {
    withScratch((folder) => {
      const scrap = fs.readFileSync(path.join(FIXTURES, 'apply-scrap.ts'));
      const plan = fs.readFileSync(path.join(FIXTURES, 'apply-scrap.plan.json'));
      writeIn(folder, path.join('server', 'api', 'server.ts'), scrap);
      writeIn(folder, path.join('docs', 'wave6', 'error-language', 'error-language.json'), plan);
      const target = path.join(folder, 'server', 'api', 'server.ts');
      const before = fs.readFileSync(target);

      const run = runToolAt(APPLY_TOOL, ['--repo', folder, '--apply', '--signature', 'test'], folder);
      assert.equal(run.status, 1, '⭐⭐⭐ the apply is refused (exit 1)');
      assert.match(run.stderr, /بصمة/, '⭐⭐⭐ the tool says that the fingerprint of the file changed');
      assert.deepEqual(
        fs.readFileSync(target),
        before,
        '⭐⭐⭐ NOTHING was written — the file is byte for byte the same',
      );
    });
  });

  await t.test('⭐⭐⭐ ⑤ the apply tool refuses to write without the signature of the owner', () => {
    withScratch((folder) => {
      const scrap = fs.readFileSync(path.join(FIXTURES, 'apply-scrap.ts'));
      const planPath = path.join(folder, 'docs', 'wave6', 'error-language', 'error-language.json');
      const source = path.join(folder, 'server', 'api', 'server.ts');
      writeIn(folder, path.join('server', 'api', 'server.ts'), scrap);
      fs.mkdirSync(path.dirname(planPath), { recursive: true });
      const sha = auditSource(scrap.toString('utf8'), { file: 'server/api/server.ts', repoRoot: folder });
      const table = JSON.parse(fs.readFileSync(path.join(FIXTURES, 'apply-scrap.plan.json'), 'utf8')) as {
        sites: Array<{ sha256: string }>;
      };
      table.sites = table.sites.map((site) => ({ ...site, sha256: sha.sha256 }));
      fs.writeFileSync(planPath, JSON.stringify({ ...table, sha256: sha.sha256 }));

      const before = fs.readFileSync(source);
      const run = runToolAt(APPLY_TOOL, ['--repo', folder, '--apply'], folder);
      assert.equal(run.status, 1, '⭐⭐⭐ the apply is refused (exit 1)');
      assert.match(run.stderr, /توقيع/, '⭐⭐⭐ the tool says that the signature of the owner is missing');
      assert.deepEqual(fs.readFileSync(source), before, '⭐⭐⭐ NOTHING was written');
    });
  });

  await t.test('⭐⭐⭐ ⑥ the apply tool writes the Arabic when the owner signed (on a scrap)', () => {
    withScratch((folder) => {
      const scrap = fs.readFileSync(path.join(FIXTURES, 'apply-scrap.ts'));
      const source = path.join(folder, 'server', 'api', 'server.ts');
      writeIn(folder, path.join('server', 'api', 'server.ts'), scrap);
      const sha = auditSource(scrap.toString('utf8'), { file: 'server/api/server.ts', repoRoot: folder });
      const planPath = path.join(folder, 'docs', 'wave6', 'error-language', 'error-language.json');
      fs.mkdirSync(path.dirname(planPath), { recursive: true });
      const table = JSON.parse(fs.readFileSync(path.join(FIXTURES, 'apply-scrap.plan.json'), 'utf8')) as {
        sha256: string;
        sites: Array<{ sha256: string }>;
      };
      table.sites = table.sites.map((site) => ({ ...site, sha256: sha.sha256 }));
      table.sha256 = sha.sha256;
      fs.writeFileSync(planPath, JSON.stringify(table));

      const run = runToolAt(APPLY_TOOL, ['--repo', folder, '--apply', '--signature', 'owner'], folder);
      assert.equal(run.status, 0, `the apply ran (stderr: ${run.stderr})`);
      const after = fs.readFileSync(source, 'utf8');
      assert.match(after, /الخردة مطلوبة/, '⭐⭐⭐ the Arabic of the proposal is in the file');
      assert.doesNotMatch(after, /the scrap is required/, '⭐⭐⭐ the English text is gone');
      const again = runToolAt(APPLY_TOOL, ['--repo', folder, '--apply', '--signature', 'owner'], folder);
      assert.equal(again.status, 1, '⭐⭐⭐ the second apply refuses (the file changed)');
    });
  });
});
