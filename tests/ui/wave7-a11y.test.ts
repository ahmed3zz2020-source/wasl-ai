// ============================================================
// WASL AI — wave 7 / w7-3 — the guard of the accessibility fixes
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ the four pages and the four scripts they load have NO
//      finding in the first audit (`tools/wasl-a11y-audit.ts`);
//   ② ⭐⭐⭐ the three pages of the product have NO finding in the
//      second audit (`tools/wasl-a11y-audit-v2.ts` — the one that
//      computes the contrast and reads the scripts);
//   ③ ⭐⭐⭐ the console of the developer (`index.html`) keeps ONE
//      finding and it is the POLICY of the language (the text of the
//      page is English and the text may not change) ⇒ the code says
//      the truth (`lang="en"`) and the rest is a decision of the owner;
//   ④ ⭐⭐⭐ a defect that is put back ON PURPOSE is found again (in
//      the page and in the script) ⇒ the guard is not blind;
//   ⑤ ⭐⭐⭐ the command exits 0 on the fixed pages and 1 on the copy
//      that carries the defect;
//   ⑥ ⭐⭐⭐ the fixes are still in the code (the semantics of the
//      error boxes, of the notices, of the lists and of the rows).
// ⛔ LOCAL FILES ONLY: no server, no database, no network.
// ⭐⭐⭐ The tests of this repository are written with `node:test`
//      and `node:assert/strict` ⇐ there is no vitest here.
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { auditPaths as auditPathsV1 } from '../../tools/wasl-a11y-audit.ts';
import { auditPaths as auditPathsV2 } from '../../tools/wasl-a11y-audit-v2.ts';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const UI = path.join(REPO, 'server', 'ui');
const TOOL_V1 = path.join(REPO, 'tools', 'wasl-a11y-audit.ts');
const TOOL_V2 = path.join(REPO, 'tools', 'wasl-a11y-audit-v2.ts');

/** ⭐ The four pages of the interface. */
const PAGES: readonly string[] = ['index.html', 'inbox.html', 'tickets.html', 'crm.html'];
/** ⭐ The four scripts that the pages load. */
const SCRIPTS: readonly string[] = ['app.js', 'inbox.js', 'tickets.js', 'crm.js'];
/** ⭐ The three pages of the product (the console of the developer is the fourth). */
const PRODUCT_PAGES: readonly string[] = ['inbox.html', 'tickets.html', 'crm.html'];
/** ⭐ The script of the page that goes with each page of the product. */
const PRODUCT_SCRIPTS: readonly string[] = ['inbox.js', 'tickets.js', 'crm.js'];

/**
 * ⭐ A copy of the files, in a scratch directory inside the repository
 *   (the same way the other guards of this repository do it) ⇒ the audit
 *   reads the copy and never the working tree of the interface.
 */
function scratchCopy(files: readonly string[]): string {
  const dir = fs.mkdtempSync(path.join(REPO, 'tests', 'ui', '.wave7-a11y-'));
  for (const file of files) {
    fs.copyFileSync(path.join(UI, file), path.join(dir, file));
  }
  return dir;
}

/** ⭐ Remove the scratch directory (the copy is a copy, never the truth). */
function removeScratch(dir: string): void {
  fs.rmSync(dir, { recursive: true, force: true });
}

/** ⭐ Run a tool as a process ⇒ the exit code is observed, not assumed. */
function runTool(tool: string, args: readonly string[]): { status: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync(
      process.execPath,
      ['--experimental-strip-types', tool, ...args],
      { encoding: 'utf8', cwd: REPO },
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

test('w7-3) the accessibility of the four pages', async (t) => {
  // ── ① the first audit is clean on the fixed pages
  await t.test('⭐⭐⭐ ① the first audit finds nothing in the fixed pages', () => {
    const dir = scratchCopy([...PAGES, ...SCRIPTS]);
    try {
      const report = auditPathsV1([dir]);
      assert.equal(
        report.findings.length,
        0,
        `the fixed pages have no finding: ${report.findings.map((f) => `${f.file}:${f.line} ${f.rule}`).join(' · ')}`,
      );
      assert.equal(report.bySeverity.high, 0, 'no high severity in the fixed pages');
    } finally {
      removeScratch(dir);
    }
  });

  // ── ② the second audit is clean on the three pages of the product
  await t.test('⭐⭐⭐ ② the second audit finds nothing in the pages of the product', () => {
    const dir = scratchCopy([...PRODUCT_PAGES, ...PRODUCT_SCRIPTS]);
    try {
      const report = auditPathsV2([dir], { root: dir });
      assert.equal(
        report.findings.length,
        0,
        `the pages of the product have no finding: ${report.findings.map((f) => `${f.file}:${f.line} ${f.rule}`).join(' · ')}`,
      );
      assert.equal(report.bySeverity.high, 0, 'no high severity in the pages of the product');
      assert.equal(report.bySeverity.medium, 0, 'no medium severity in the pages of the product');
      assert.equal(report.bySeverity.low, 0, 'no low severity in the pages of the product');
    } finally {
      removeScratch(dir);
    }
  });

  // ── ③ the console of the developer declares the language of its text
  await t.test('⭐⭐⭐ ③ the console declares the language of its own text and has no finding', () => {
    const dir = scratchCopy([...PAGES, ...SCRIPTS]);
    try {
      const report = auditPathsV2([dir], { root: dir });
      assert.equal(
        report.findings.length,
        0,
        `the console has no finding: ${report.findings.map((f) => `${f.file}:${f.line} ${f.rule}`).join(' · ')}`,
      );
      assert.equal(report.bySeverity.high, 0, 'no high severity at all');
      // ⭐⭐⭐ WHY: the text of the console is English and it says so ⇒ the
      // ⭐⭐⭐ screen reader reads it with the right voice ⇒ and a rule
      // ⭐⭐⭐ that accuses a truthful page teaches the team to ignore it ⇒
      // ⭐⭐⭐ wave9/w9-2 made the rule ask the content before it reports ⇒
      // ⭐⭐⭐ the rule got sharper, not weaker.
      const console = fs.readFileSync(path.join(UI, 'index.html'), 'utf8');
      assert.match(console, /<html lang="en" dir="rtl">/, 'the console declares the language of its text');
    } finally {
      removeScratch(dir);
    }
  });

  // ── ③ bis the guard is not blind: an Arabic text under `lang="en"` is found
  await t.test('⭐⭐⭐ ③ the guard is not blind: the Arabic text under `lang="en"` is reported', () => {
    const dir = scratchCopy([...PAGES, ...SCRIPTS]);
    try {
      fs.writeFileSync(
        path.join(dir, 'arabic-console.html'),
        `<!doctype html>
<html lang="en" dir="rtl">
  <head><meta charset="utf-8" /><title>صندوق الوارد</title></head>
  <body>
    <header><h1>صندوق الوارد</h1></header>
    <main>
      <h2>الجلسة</h2>
      <p>هذه الصفحة تتحدث مع واجهة البرمجة المحلية فقط ولا ترسل أي شيء إلى الخارج.</p>
    </main>
  </body>
</html>
`,
        'utf8',
      );
      const report = auditPathsV2([dir], { root: dir });
      const finding = report.findings.find((item) => item.rule === 'html-lang-not-arabic');
      assert.ok(
        finding !== undefined,
        `the Arabic text under \`lang="en"\` was not reported: ${report.findings.map((f) => f.rule).join(', ')}`,
      );
      assert.match(finding.file, /arabic-console\.html$/, 'the finding is on the page that lies');
      assert.equal(finding.severity, 'medium', 'the finding keeps the severity it had');
    } finally {
      removeScratch(dir);
    }
  });

  // ── ④ a defect that is put back on purpose is found again
  await t.test('⭐⭐⭐ ④ the audit finds the defect that is put back on purpose', () => {
    const dir = scratchCopy([...PAGES, ...SCRIPTS]);
    try {
      // ⭐ the defect in the page: an image with no alternative text.
      const page = path.join(dir, 'inbox.html');
      const source = fs.readFileSync(page, 'utf8');
      fs.writeFileSync(page, source.replace('</body>', '<img src="/ui/broken.png" /></body>'), 'utf8');
      // ⭐ the defect in the script: a row that only the mouse can open.
      const script = path.join(dir, 'inbox.js');
      const code = fs.readFileSync(script, 'utf8');
      fs.writeFileSync(
        script,
        `${code}\nconst brokenRow = document.createElement('li');\nbrokenRow.addEventListener('click', () => {});\n`,
        'utf8',
      );

      const first = auditPathsV1([dir]);
      assert.ok(first.findings.length > 0, 'the first audit finds the defect that was put back');
      assert.ok(
        first.findings.some((finding) => finding.rule === 'click-only-element'),
        'the first audit names the row that only the mouse can open',
      );
      assert.ok(
        first.findings.some((finding) => finding.rule === 'img-missing-alt'),
        'the first audit names the image with no alternative text',
      );

      const second = auditPathsV2([dir], { root: dir });
      assert.ok(second.findings.length > 0, 'the second audit finds the defect that was put back');
      assert.ok(
        second.findings.some((finding) => finding.rule === 'img-missing-alt'),
        'the second audit names the image with no alternative text',
      );
    } finally {
      removeScratch(dir);
    }
  });

  // ── ⑤ the exit code of the command
  await t.test('⭐⭐⭐ ⑤ the command exits 0 on the fixed pages and 1 on the broken copy', () => {
    const clean = scratchCopy([...PRODUCT_PAGES, ...PRODUCT_SCRIPTS]);
    const broken = scratchCopy([...PRODUCT_PAGES, ...PRODUCT_SCRIPTS]);
    try {
      const ok = runTool(TOOL_V2, ['--root', clean, clean]);
      assert.equal(ok.status, 0, 'the exit code is 0 when the scope is clean');
      assert.match(ok.stdout, /0 finding\(s\)/, 'the summary says that there is no finding');

      const page = path.join(broken, 'inbox.html');
      const source = fs.readFileSync(page, 'utf8');
      fs.writeFileSync(page, source.replace('</body>', '<img src="/ui/broken.png" /></body>'), 'utf8');
      const dirty = runTool(TOOL_V2, ['--root', broken, broken]);
      assert.equal(dirty.status, 1, 'the exit code is 1 when a finding exists');
      assert.match(dirty.stdout, /img-missing-alt/, 'the output names the rule that fired');

      const alsoClean = runTool(TOOL_V1, [clean]);
      assert.equal(alsoClean.status, 0, 'the first audit exits 0 on the fixed pages');
    } finally {
      removeScratch(clean);
      removeScratch(broken);
    }
  });

  // ── ⑥ the fixes are still in the code
  await t.test('⭐⭐⭐ ⑥ the fixes are still in the code', () => {
    const inbox = fs.readFileSync(path.join(UI, 'inbox.html'), 'utf8');
    const crm = fs.readFileSync(path.join(UI, 'crm.html'), 'utf8');
    const tickets = fs.readFileSync(path.join(UI, 'tickets.html'), 'utf8');
    const index = fs.readFileSync(path.join(UI, 'index.html'), 'utf8');

    // ⭐ the error boxes are announced (the error does not pass silently).
    for (const [page, source] of [['inbox.html', inbox], ['crm.html', crm], ['tickets.html', tickets]] as const) {
      const boxes = source.match(/class="state-box error"[^>]*>/g) ?? [];
      assert.equal(boxes.length, 2, `${page} has two error boxes`);
      for (const box of boxes) {
        assert.match(box, /role="alert"/, `the error box of ${page} has role="alert"`);
      }
    }

    // ⭐ the notices are announced.
    for (const [page, source] of [['inbox.html', inbox], ['crm.html', crm], ['tickets.html', tickets]] as const) {
      assert.match(
        source,
        /id="login-notice"[^>]*role="status"[^>]*aria-live="polite"/,
        `the notice of ${page} is a live region`,
      );
    }

    // ⭐ the console has a landmark and its output is announced.
    assert.match(index, /<main>/, 'the console has a <main>');
    assert.equal((index.match(/role="status" aria-live="polite"/g) ?? []).length, 3, 'the three outputs of the console are live regions');

    // ⭐ the lists are listboxes and the rows are options.
    assert.match(inbox, /id="conversation-list" role="listbox"/, 'the list of the conversations is a listbox');
    assert.match(crm, /id="customer-list" role="listbox"/, 'the list of the customers is a listbox');
    assert.match(tickets, /id="ticket-list" role="listbox"/, 'the list of the tickets is a listbox');

    // ⭐ the rows are reachable and operable with the keyboard.
    for (const script of ['inbox.js', 'crm.js', 'tickets.js']) {
      const code = fs.readFileSync(path.join(UI, script), 'utf8');
      assert.match(code, /item\.tabIndex = 0;/, `the row of ${script} takes the focus`);
      assert.match(code, /item\.setAttribute\('role', 'option'\)/, `the row of ${script} is an option`);
      assert.match(code, /item\.addEventListener\('keydown'/, `the row of ${script} answers the keyboard`);
      assert.match(code, /event\.key !== 'Enter' && event\.key !== ' '/, `the row of ${script} opens with Enter and Space`);
    }
  });
});
