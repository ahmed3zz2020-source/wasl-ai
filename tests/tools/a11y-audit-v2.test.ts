// ============================================================
// WASL AI — wave 3 / b4 — the guard of the second accessibility pass
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ EVERY CHECK FIRES: each rule of the audit is proved
//      on a crafted fixture (the rule · the line · the message);
//   ② ⭐⭐⭐ THE GOOD FIXTURE IS SILENT: a clean page produces
//      no finding at all (⇒ the tool does not invent one);
//   ③ ⭐⭐⭐ THE CONTRAST IS MEASURED: the ratio comes from the
//      real values of the CSS (and the pairs that cannot be
//      computed are reported as such);
//   ④ ⭐⭐⭐ THE EXIT CODE IS CORRECT: 1 with a finding · 0 on a
//      clean scope · 2 when the path cannot be read;
//   ⑤ ⭐⭐⭐ IT NEVER CRASHES: a file that is not a page is
//      reported, and the run goes on.
// ⛔ Local files only (no database, no network).
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import {
  analyzeScript,
  auditHtml,
  auditPaths,
  contrastRatio,
  formatFinding,
  measureContrast,
  parseCss,
  parseHtml,
  ruleClickOnlyElement,
} from '../../tools/wasl-a11y-audit-v2.ts';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TOOL = path.join(REPO, 'tools', 'wasl-a11y-audit-v2.ts');

/** ⭐ The rules that a fixture must produce. */
function rulesOf(findings: readonly { rule: string }[]): string[] {
  return [...new Set(findings.map((finding) => finding.rule))].sort();
}

/** ⭐ The one finding of a rule (and the test fails when it is not there). */
function findingOf(
  findings: readonly { rule: string; line: number; message: string }[],
  rule: string,
): { rule: string; line: number; message: string } {
  const found = findings.find((finding) => finding.rule === rule);
  assert.ok(found !== undefined, `the rule \`${rule}\` did not fire`);
  return found;
}

// ------------------------------------------------------------ the fixtures

/** ⭐ A page with every defect of the page itself (the language · the landmarks). */
const BAD_PAGE = `<!doctype html>
<html>
  <head><title>Broken</title></head>
  <body>
    <h3>Third level first</h3>
  </body>
</html>
`;

/** ⭐ A page with two landmarks of the content and two titles. */
const BAD_LANDMARKS = `<!doctype html>
<html lang="ar" dir="rtl">
  <head><title>Two</title></head>
  <body>
    <main>One</main>
    <main>Two</main>
    <h1>First</h1>
    <h1>Second</h1>
  </body>
</html>
`;

/** ⭐ A page that declares the wrong language and direction, in Arabic text. */
const BAD_LANGUAGE = `<!doctype html>
<html lang="en" dir="ltr">
  <head><title>صندوق</title></head>
  <body><main><h1>لوحة المالك</h1><p>هذه الصفحة تتحدث مع واجهة البرمجة المحلية فقط.</p></main></body>
</html>
`;

/** ⭐ A page that declares the language of its own text ⇒ it tells the truth. */
const TRUTHFUL_LANGUAGE = `<!doctype html>
<html lang="en" dir="rtl">
  <head><title>Console</title></head>
  <body><main><h1>Local console</h1><p>This build talks to the local API only.</p></main></body>
</html>
`;

/** ⭐ A page that declares Arabic but writes in Latin. */
const BAD_MISMATCH = `<!doctype html>
<html lang="ar" dir="rtl">
  <head><title>Console</title></head>
  <body><main><h1>Local console</h1><p>This build talks to the local API only.</p></main></body>
</html>
`;

/** ⭐ A page with every defect of the elements (the images · the forms · the tables). */
const BAD_ELEMENTS = `<!doctype html>
<html lang="ar" dir="rtl">
  <head><title>Elements</title></head>
  <body>
    <main>
      <h1>العناصر</h1>
      <img src="logo.png" />
      <button class="icon-only" id="btn-icon"><svg viewBox="0 0 10 10"></svg></button>
      <button id="btn-hidden" aria-hidden="true">مخفي</button>
      <input id="no-label" type="text" />
      <label for="missing-target">اسم</label>
      <label class="field"><span>الاسم *</span><input id="required-field" type="text" /></label>
      <div class="field">
        <input id="field-with-error" type="text" />
        <span id="field-with-error-msg">الحقل خطأ</span>
      </div>
      <div class="state-box error" id="list-error" hidden></div>
      <div id="toast" hidden></div>
      <table>
        <thead><tr><th>الأول</th><th>الثاني</th></tr></thead>
        <tbody><tr><td>١</td><td>٢</td></tr></tbody>
      </table>
      <div tabindex="3" id="deep">عمق</div>
    </main>
  </body>
</html>
`;

/** ⭐ A page that has nothing wrong. */
const GOOD_PAGE = `<!doctype html>
<html lang="ar" dir="rtl">
  <head><meta charset="utf-8" /><title>سليم</title></head>
  <body>
    <header><h1>صندوق الوارد</h1></header>
    <main>
      <h2>القائمة</h2>
      <label class="field"><span>بحث</span><input id="query" type="search" /></label>
      <button type="button">تحديث</button>
      <img src="logo.png" alt="شعار" />
      <table>
        <caption>قائمة</caption>
        <thead><tr><th scope="col">الأول</th><th scope="col">الثاني</th></tr></thead>
        <tbody><tr><td>١</td><td>٢</td></tr></tbody>
      </table>
    </main>
    <div id="toast" role="status" aria-live="polite" hidden></div>
  </body>
</html>
`;

/** ⭐ The script that writes in the areas of the page (the live regions). */
const SCRIPT_WRITES = `
const $ = (id) => document.getElementById(id);
function show(text) {
  const node = $('toast');
  node.textContent = text;
}
$('toast').textContent = 'hello';
`;

/** ⭐ The script that opens a dialog without the modal behaviour. */
const SCRIPT_DIALOG = `
const dlg = document.querySelector('#dlg');
dlg.show();
`;

/** ⭐ A script whose element opens only with the mouse. */
const SCRIPT_CLICK_ONLY = `
const item = document.createElement('li');
item.className = 'row';
item.addEventListener('click', () => open(item));
`;

/** ⭐ A script whose element the keyboard can also open. */
const SCRIPT_WITH_KEYBOARD = `
const item = document.createElement('li');
item.className = 'row';
item.tabIndex = 0;
item.addEventListener('click', () => open(item));
item.addEventListener('keydown', (event) => { if (event.key === 'Enter') open(item); });
`;

/** ⭐ A stylesheet whose pair of colors is really measured. */
const CSS_MEASURED = `:root {
  --bg: #ffffff;
  --fg: #777777;
}
body {
  background: var(--bg);
  color: var(--fg);
}
`;

/** ⭐ A stylesheet whose background cannot be read (a gradient). */
const CSS_GRADIENT = `:root { --bg: #ffffff; --fg: #000000; }
.mark {
  background: linear-gradient(135deg, #123456, #654321);
  color: #ffffff;
}
`;

// ------------------------------------------------------------ the tests

test('b4) the second accessibility pass', async (t) => {
  await t.test('⭐⭐⭐ ① the page rules fire on the broken page', () => {
    const result = auditHtml(BAD_PAGE, 'fixtures/bad-page.html', { page: true, script: null });
    const rules = rulesOf(result.findings);
    for (const rule of [
      'html-missing-lang',
      'html-missing-dir',
      'missing-main',
      'missing-h1',
      'heading-order-skip',
    ]) {
      assert.ok(rules.includes(rule), `the rule \`${rule}\` did not fire (the rules: ${rules.join(', ')})`);
    }
    const finding = findingOf(result.findings, 'html-missing-lang');
    assert.ok(finding.line > 0, 'the finding names the line');
    assert.match(finding.message, /lang/, 'the message says what is missing');
  });

  await t.test('⭐⭐⭐ ① the two landmarks of the content are a defect too', () => {
    const result = auditHtml(BAD_LANDMARKS, 'fixtures/bad-landmarks.html', { page: true, script: null });
    const rules = rulesOf(result.findings);
    assert.ok(rules.includes('multiple-main'), 'the rule `multiple-main` did not fire');
    assert.ok(rules.includes('multiple-h1'), 'the rule `multiple-h1` did not fire');
    assert.ok(!rules.includes('missing-main'), 'the rule `missing-main` must not fire');
  });

  await t.test('⭐⭐⭐ ② the language and the direction are checked', () => {
    const wrong = auditHtml(BAD_LANGUAGE, 'fixtures/bad-language.html', { page: true, script: null });
    assert.ok(rulesOf(wrong.findings).includes('html-lang-not-arabic'), 'the rule `html-lang-not-arabic` did not fire');
    assert.ok(rulesOf(wrong.findings).includes('html-dir-not-rtl'), 'the rule `html-dir-not-rtl` did not fire');
    const mismatch = auditHtml(BAD_MISMATCH, 'fixtures/bad-mismatch.html', { page: true, script: null });
    assert.ok(
      rulesOf(mismatch.findings).includes('html-lang-content-mismatch'),
      'the rule `html-lang-content-mismatch` did not fire',
    );
    // ⭐⭐⭐ wave9/w9-2: the rule asks the CONTENT before it reports ⇒ a
    // ⭐⭐⭐ page that declares `lang="en"` and writes in English tells
    // ⭐⭐⭐ the truth to the screen reader ⇒ it is NOT reported.
    const truthful = auditHtml(TRUTHFUL_LANGUAGE, 'fixtures/truthful-language.html', { page: true, script: null });
    assert.ok(
      !rulesOf(truthful.findings).includes('html-lang-not-arabic'),
      'a page that declares the language of its own text must not be reported',
    );
  });

  await t.test('⭐⭐⭐ ③ the element rules fire on the broken elements', () => {
    const result = auditHtml(BAD_ELEMENTS, 'fixtures/bad-elements.html', { page: true, script: null });
    const rules = rulesOf(result.findings);
    for (const rule of [
      'img-missing-alt',
      'icon-control-missing-name',
      'control-missing-label',
      'label-for-without-target',
      'required-not-announced',
      'error-not-associated-with-field',
      'error-box-not-live',
      'table-missing-caption',
      'th-missing-scope',
      'positive-tabindex',
      'aria-hidden-focusable',
    ]) {
      assert.ok(rules.includes(rule), `the rule \`${rule}\` did not fire (the rules: ${rules.join(', ')})`);
    }
    const alt = findingOf(result.findings, 'img-missing-alt');
    assert.match(alt.message, /alt/, 'the message says what is missing');
  });

  await t.test('⭐⭐⭐ ④ the live region is checked with the script that writes it', () => {
    const analysis = analyzeScript(SCRIPT_WRITES, 'fixtures/app.js');
    assert.ok(analysis.sinks.length > 0, 'the script that writes in the area was not found');
    const result = auditHtml(BAD_ELEMENTS, 'fixtures/bad-elements.html', {
      page: true,
      script: { file: 'fixtures/app.js', analysis },
    });
    assert.ok(
      rulesOf(result.findings).includes('live-region-missing'),
      'the rule `live-region-missing` did not fire',
    );
    const live = findingOf(result.findings, 'live-region-missing');
    assert.match(live.message, /role="status"/, 'the message says what is missing');
  });

  await t.test('⭐⭐⭐ ⑤ the dialog is checked against the script that opens it', () => {
    const page = `<!doctype html>
<html lang="ar" dir="rtl"><head><title>نافذة</title></head>
<body><main><h1>النافذة</h1>
  <dialog id="dlg">محتوى</dialog>
  <div role="dialog" id="panel">محتوى</div>
</main></body></html>
`;
    const analysis = analyzeScript(SCRIPT_DIALOG, 'fixtures/dialog.js');
    const result = auditHtml(page, 'fixtures/dialog.html', {
      page: true,
      script: { file: 'fixtures/dialog.js', analysis },
    });
    const rules = rulesOf(result.findings);
    assert.ok(rules.includes('dialog-not-modal'), 'the rule `dialog-not-modal` did not fire');
    assert.ok(rules.includes('dialog-missing-escape'), 'the rule `dialog-missing-escape` did not fire');
    assert.ok(rules.includes('dialog-missing-focus-trap'), 'the rule `dialog-missing-focus-trap` did not fire');
  });

  await t.test('⭐⭐⭐ ⑥ the good page produces nothing at all', () => {
    const result = auditHtml(GOOD_PAGE, 'fixtures/good.html', { page: true, script: null });
    assert.equal(result.findings.length, 0, `the clean page produced: ${result.findings.map((f) => f.rule).join(', ')}`);
    assert.equal(result.unresolved.length, 0, 'the clean page produced no gap');
  });

  await t.test('⭐⭐⭐ ⑦ the contrast is measured from the real values', () => {
    const css = parseCss(CSS_MEASURED, 1);
    const doc = parseHtml('<!doctype html><html lang="ar" dir="rtl"><body><p>نص</p></body></html>');
    const measured = measureContrast(css, [doc], [{ media: null, label: 'the base stylesheet' }]);
    const body = measured.pairs.find((pair) => pair.block.selector === 'body');
    assert.ok(body !== undefined, 'the pair of the `body` was not measured');
    assert.equal(body.required, 4.5, 'the text of 15px needs 4.5:1');
    assert.ok(Math.abs(body.ratio - 4.48) < 0.02, `the ratio is ${body.ratio} and it must be 4.48`);
    // ⭐ The same values, computed by the formula of the WCAG.
    const expected = contrastRatio({ r: 0x77, g: 0x77, b: 0x77, a: 1 }, { r: 0xff, g: 0xff, b: 0xff, a: 1 });
    assert.ok(Math.abs(body.ratio - expected) < 0.0001, 'the ratio is not the ratio of the WCAG');
  });

  await t.test('⭐⭐⭐ ⑧ the pair that cannot be computed is reported as such', () => {
    const css = parseCss(CSS_GRADIENT, 1);
    const doc = parseHtml('<!doctype html><html lang="ar" dir="rtl"><body><p class="mark">نص</p></body></html>');
    const measured = measureContrast(css, [doc], [{ media: null, label: 'the base stylesheet' }]);
    assert.equal(measured.pairs.length, 0, 'the gradient background must not be guessed');
    assert.ok(measured.unresolved.length > 0, 'the pair that cannot be computed was not reported');
    assert.match(measured.unresolved[0]!.reason, /gradient/, 'the reason says why it cannot be computed');
  });

  await t.test('⭐⭐⭐ ⑧ the element that opens only with the mouse is a defect', () => {
    const broken = ruleClickOnlyElement(SCRIPT_CLICK_ONLY, 'fixtures/click-only.js');
    assert.equal(broken.length, 1, 'the element that opens only with the mouse was not found');
    assert.equal(broken[0]!.rule, 'click-only-element', 'the rule is the one of the element of the mouse');
    assert.equal(broken[0]!.severity, 'high', 'a keyboard user can never open it ⇒ it is a high severity');
    assert.ok(broken[0]!.line > 0, 'the finding names the line');
    const good = ruleClickOnlyElement(SCRIPT_WITH_KEYBOARD, 'fixtures/with-keyboard.js');
    assert.equal(good.length, 0, 'the element that the keyboard can open must not be reported');
  });

  await t.test('⭐⭐⭐ ⑨ the run never crashes on a file that is not a page', () => {
    const result = auditHtml('this is not a page at all', 'fixtures/garbage.html', { page: true, script: null });
    assert.equal(result.findings.length, 1, 'the file is reported once');
    assert.equal(result.findings[0]!.rule, 'page-unparsed', 'the rule is the one of the page that cannot be parsed');
    assert.match(result.findings[0]!.message, /cannot be parsed/, 'the message says what happened');
  });

  await t.test('⭐⭐⭐ ⑩ the output is reproducible', () => {
    const first = auditHtml(BAD_ELEMENTS, 'fixtures/bad-elements.html', { page: true, script: null });
    const second = auditHtml(BAD_ELEMENTS, 'fixtures/bad-elements.html', { page: true, script: null });
    assert.deepEqual(
      first.findings.map(formatFinding),
      second.findings.map(formatFinding),
      'the same file gives the same output every time',
    );
  });

  await t.test('⭐⭐⭐ ⑪ the exit code is 1 with a finding and 0 on a clean scope', () => {
    const scratch = fs.mkdtempSync(path.join(REPO, 'tests', 'tools', '.a11y-v2-'));
    try {
      fs.writeFileSync(path.join(scratch, 'bad.html'), BAD_ELEMENTS, 'utf8');
      const dirty = runTool([scratch]);
      assert.equal(dirty.status, 1, 'the exit code is 1 when a finding exists');
      assert.match(dirty.stdout, /img-missing-alt/, 'the output names the rule that fired');
      assert.match(dirty.stdout, /bad\.html:\d+/, 'the output names the file and the line');

      const clean = fs.mkdtempSync(path.join(REPO, 'tests', 'tools', '.a11y-v2-'));
      try {
        fs.writeFileSync(path.join(clean, 'good.html'), GOOD_PAGE, 'utf8');
        const result = runTool([clean]);
        assert.equal(result.status, 0, 'the exit code is 0 when the scope is clean');
        assert.match(result.stdout, /0 finding\(s\)/, 'the summary says that there is no finding');
      } finally {
        fs.rmSync(clean, { recursive: true, force: true });
      }
    } finally {
      fs.rmSync(scratch, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ⑫ the exit code is 2 when the path does not exist', () => {
    const run = runTool([path.join(REPO, 'tests', 'tools', 'fixtures', 'a11y-not-here.html')]);
    assert.equal(run.status, 2, 'the exit code is 2 for a path that cannot be read');
    assert.match(run.stderr, /a11y audit v2 failed/, 'the error goes to the error stream');
  });

  await t.test('⭐⭐⭐ ⑬ the tool reads a real scope without a database', () => {
    const report = auditPaths([path.join(REPO, 'server', 'ui')], { root: REPO });
    assert.ok(report.files > 0, 'the scope was not read');
    for (const finding of report.findings) {
      assert.ok(finding.file.startsWith('server/ui/'), `the path of the finding is not relative to the root: ${finding.file}`);
      assert.ok(finding.line > 0, 'the finding names the line');
      assert.ok(finding.rule !== '', 'the finding names the rule');
    }
    // ⭐⭐⭐ wave9/w9-2: the console of the developer declares `lang="en"`
    // ⭐⭐⭐ and its text is English ⇒ it tells the truth.
    // ⭐⭐⭐ So the rule of the declared language stays silent on it.
    assert.ok(
      !report.findings.some((finding) => finding.rule === 'html-lang-not-arabic'),
      'the console declares the language of its own text and must not be reported',
    );
  });
});

/** ⭐ Run the tool as a process ⇒ the exit code is observed, not assumed. */
function runTool(args: readonly string[]): { status: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync(
      process.execPath,
      ['--experimental-strip-types', TOOL, '--root', REPO, ...args],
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
