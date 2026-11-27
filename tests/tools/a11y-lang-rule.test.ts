// ============================================================
// WASL AI — wave 9 / w9-2 — the guard of the rule of the language
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ THE RULE FIRES: a page that declares `lang="en"` and
//      writes in ARABIC is reported ⇒ the screen reader would read
//      the Arabic text with a foreign voice;
//   ② ⭐⭐⭐ THE RULE IS SILENT: a page that declares `lang="en"` and
//      writes in ENGLISH is NOT reported ⇒ the page tells the truth;
//   ③ ⭐⭐⭐ THE NEIGHBOUR RULES STAY: a page without `lang` is still a
//      `high` defect, and the rule `html-lang-content-mismatch` still
//      fires on a page that declares `ar` and writes in Latin;
//   ④ ⭐⭐⭐ THE COMMAND AGREES: the exit code is 1 on the broken tree
//      and 0 on the tree of the truthful page;
//   ⑤ ⭐⭐⭐ THE TREE OF THE PROJECT IS NEVER WRITTEN: every fixture
//      lives in `os.tmpdir()` and it is removed at the end.
// ⛔ LOCAL FILES ONLY (no database, no server, no network).
// ⭐⭐⭐ The tests of this repository are written with `node:test`
//      and `node:assert/strict` ⇒ there is no vitest here.
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import {
  arabicContentMismatch,
  auditHtml,
  parseHtml,
} from '../../tools/wasl-a11y-audit-v2.ts';

/** ⭐ The tool of the audit, beside this test (the path is relative). */
const TOOL = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  'tools',
  'wasl-a11y-audit-v2.ts',
);

// ------------------------------------------------------------ the fixtures

/** ⭐ An Arabic page that declares `lang="en"` ⇒ a real defect. */
const ARABIC_PAGE = `<!doctype html>
<html lang="en" dir="rtl">
  <head><meta charset="utf-8" /><title>صندوق الوارد</title></head>
  <body>
    <main>
      <h1>صندوق الوارد</h1>
      <p>هذه الصفحة تتحدث مع واجهة البرمجة المحلية فقط ولا ترسل أي شيء إلى الخارج.</p>
    </main>
  </body>
</html>
`;

/** ⭐ An English page that declares `lang="en"` ⇒ the page tells the truth. */
const ENGLISH_PAGE = `<!doctype html>
<html lang="en" dir="rtl">
  <head><meta charset="utf-8" /><title>Owner console</title></head>
  <body>
    <main>
      <h1>Inbox</h1>
      <p>This page talks to the local API only and it never sends anything outside.</p>
    </main>
  </body>
</html>
`;

/** ⭐ A page that declares nothing ⇒ the defect that stays `high`. */
const PAGE_WITHOUT_LANG = `<!doctype html>
<html dir="rtl">
  <head><meta charset="utf-8" /><title>صندوق الوارد</title></head>
  <body>
    <main>
      <h1>صندوق الوارد</h1>
      <p>هذه الصفحة تتحدث مع واجهة البرمجة المحلية فقط ولا ترسل أي شيء إلى الخارج.</p>
    </main>
  </body>
</html>
`;

/** ⭐ A page that declares `ar` and writes in Latin ⇒ the old rule still fires. */
const LATIN_PAGE = `<!doctype html>
<html lang="ar" dir="rtl">
  <head><meta charset="utf-8" /><title>Owner console</title></head>
  <body>
    <main>
      <h1>Inbox</h1>
      <p>This page talks to the local API only and it never sends anything outside.</p>
    </main>
  </body>
</html>
`;

// ------------------------------------------------------------ the helpers

/** ⭐ The rules that a page produced. */
function rulesOf(findings: readonly { rule: string }[]): string[] {
  return [...new Set(findings.map((finding) => finding.rule))].sort();
}

/** ⭐ The one finding of a rule (and the test fails when it is not there). */
function findingOf(
  findings: readonly { rule: string; line: number; message: string; severity: string }[],
  rule: string,
): { rule: string; line: number; message: string; severity: string } {
  const found = findings.find((finding) => finding.rule === rule);
  assert.ok(found !== undefined, `the rule \`${rule}\` did not fire (the rules: ${rulesOf(findings).join(', ')})`);
  return found;
}

/** ⭐ A scratch tree in the temporary directory of the system. */
function scratchTree(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-w9-2-lang-'));
}

/** ⭐ Remove the scratch tree (the fixtures are never the truth). */
function removeScratch(dir: string): void {
  fs.rmSync(dir, { recursive: true, force: true });
}

/** ⭐ Run the tool as a process ⇒ the exit code is observed, not assumed. */
function runTool(args: readonly string[]): { status: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync(
      process.execPath,
      ['--experimental-strip-types', TOOL, ...args],
      { encoding: 'utf8' },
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

// ------------------------------------------------------------ the tests

test('w9-2) the rule of the language is sharp and it is not weak', async (t) => {
  await t.test('⭐⭐⭐ ① the Arabic page that declares `lang="en"` is reported', () => {
    const result = auditHtml(ARABIC_PAGE, 'fixtures/arabic-page.html', { page: true, script: null });
    const finding = findingOf(result.findings, 'html-lang-not-arabic');
    assert.equal(finding.severity, 'medium', 'the finding keeps the severity it had');
    assert.ok(finding.line > 0, 'the finding names the line');
    assert.match(finding.message, /Arabic/, 'the message says that the text is Arabic');
    assert.match(finding.message, /foreign voice/, 'the message says what the screen reader does');
    assert.ok(
      !rulesOf(result.findings).includes('html-lang-content-mismatch'),
      'the rule of the mismatch belongs to the page that declares `ar`',
    );
    assert.equal(result.findings.length, 1, 'the page has exactly one finding');
  });

  await t.test('⭐⭐⭐ ② the English page that declares `lang="en"` is NOT reported', () => {
    const result = auditHtml(ENGLISH_PAGE, 'fixtures/english-page.html', { page: true, script: null });
    assert.equal(
      result.findings.length,
      0,
      `the truthful page produced: ${result.findings.map((finding) => finding.rule).join(', ')}`,
    );
    assert.equal(result.unresolved.length, 0, 'the truthful page produced no gap');
  });

  await t.test('⭐⭐⭐ ③ the page without `lang` is still a `high` defect', () => {
    const result = auditHtml(PAGE_WITHOUT_LANG, 'fixtures/no-lang.html', { page: true, script: null });
    const finding = findingOf(result.findings, 'html-missing-lang');
    assert.equal(finding.severity, 'high', 'a screen reader cannot choose the voice of the content');
    assert.ok(
      !rulesOf(result.findings).includes('html-lang-not-arabic'),
      'the rule of the declared language needs a language that is declared',
    );
  });

  await t.test('⭐⭐⭐ ③ the rule of the mismatch still fires on the Latin text', () => {
    const result = auditHtml(LATIN_PAGE, 'fixtures/latin-page.html', { page: true, script: null });
    const finding = findingOf(result.findings, 'html-lang-content-mismatch');
    assert.equal(finding.severity, 'medium', 'the finding keeps the severity it had');
    assert.match(finding.message, /Latin/, 'the message says that the text is Latin');
  });

  await t.test('⭐⭐⭐ ④ the detector of the Arabic text is the mirror of the Latin one', () => {
    assert.equal(arabicContentMismatch(parseHtml(ARABIC_PAGE)), true, 'the Arabic text was not seen');
    assert.equal(arabicContentMismatch(parseHtml(ENGLISH_PAGE)), false, 'the English text was seen as Arabic');
    assert.equal(arabicContentMismatch(parseHtml(LATIN_PAGE)), false, 'the Latin text was seen as Arabic');
  });

  await t.test('⭐⭐⭐ ⑤ the command exits 1 on the broken tree and 0 on the truthful one', () => {
    const broken = scratchTree();
    const truthful = scratchTree();
    try {
      fs.writeFileSync(path.join(broken, 'arabic-page.html'), ARABIC_PAGE, 'utf8');
      const dirty = runTool(['--root', broken, broken]);
      assert.equal(dirty.status, 1, 'the exit code is 1 when the defect exists');
      assert.match(dirty.stdout, /html-lang-not-arabic/, 'the output names the rule that fired');
      assert.match(dirty.stdout, /arabic-page\.html:\d+/, 'the output names the file and the line');

      fs.writeFileSync(path.join(truthful, 'english-page.html'), ENGLISH_PAGE, 'utf8');
      const clean = runTool(['--root', truthful, truthful]);
      assert.equal(clean.status, 0, 'the exit code is 0 when the page tells the truth');
      assert.match(clean.stdout, /0 finding\(s\)/, 'the summary says that there is no finding');
      assert.ok(
        !clean.stdout.includes('html-lang-not-arabic'),
        'the truthful page must not be reported at all',
      );
    } finally {
      removeScratch(broken);
      removeScratch(truthful);
    }
  });

  await t.test('⭐⭐⭐ ⑥ the tree of the project is never written', () => {
    const before = fs.readFileSync(TOOL, 'utf8');
    const scratch = scratchTree();
    try {
      fs.writeFileSync(path.join(scratch, 'arabic-page.html'), ARABIC_PAGE, 'utf8');
      runTool(['--root', scratch, scratch]);
      assert.equal(fs.readFileSync(TOOL, 'utf8'), before, 'the tool of the project was changed');
      const entries = fs.readdirSync(scratch);
      assert.deepEqual(entries, ['arabic-page.html'], 'the tool wrote something in the scratch tree');
    } finally {
      removeScratch(scratch);
    }
  });
});
