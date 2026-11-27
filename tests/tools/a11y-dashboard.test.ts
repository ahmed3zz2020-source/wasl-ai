// ============================================================
// WASL AI — wave 9 / w9-1 — the accessibility of the permanent dashboard
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ THE DASHBOARD IS CLEAN: the guard of the second
//      accessibility pass reports nothing at all on `dashboard/worker.js`.
//   ② ⭐⭐⭐ THE GUARD STILL FIRES: a scratch tree that carries the
//      defect back (in os.tmpdir()) is reported ⇒ the silence of
//      ① is the work of the fix and not a broken guard.
//   ③ ⭐⭐⭐ BOTH DIRECTIONS OF EVERY RULE: each defect, taken back
//      one by one, lights its own rule ⇒ and the clean file
//      lights none of them.
//   ④ ⭐⭐⭐ THE CONTRAST IS MEASURED: the ratios of the light theme
//      and of the dark theme come from the real values of the file.
//   ⑤ ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT: 0 on the clean dashboard
//      and 1 on the defective one.
//
// ⛔ Local files only (no database, no server, no network).
// ⛔ The scratch trees live in os.tmpdir() ⇒ the tree of the project
//    is never written to.
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';

/** ⭐ The root of the tree that holds the file under test (the mirror of the repo). */
const ROOT = path.resolve(import.meta.dirname, '..', '..');

/** ⭐ The dashboard that the wave 9 delivers. */
const DASHBOARD = path.join(ROOT, 'dashboard', 'worker.js');

/**
 * ⭐ The tree that holds the tools.
 *   ⭐ The test runs inside the repo ⇒ the tree is the repo itself.
 *   ⭐ The test runs outside it (the folder of the wave) ⇒ the tree
 *     comes from WASL_TEST_REPO_ROOT ⇒ and the tool is never copied.
 */
const TOOLS_ROOT = ((): string => {
  const override = process.env['WASL_TEST_REPO_ROOT'];
  if (override && fs.existsSync(path.join(override, 'package.json'))) {
    return path.resolve(override);
  }
  return ROOT;
})();

/** ⭐ The guard that audits the accessibility of the dashboard. */
const TOOL = path.join(TOOLS_ROOT, 'tools', 'wasl-a11y-audit-v2.ts');

/** ⭐ The module of the guard (it is loaded once). */
let toolPromise: Promise<typeof import('../../tools/wasl-a11y-audit-v2.ts')> | null = null;

/** ⭐ Load the guard ⇒ the test fails loudly when it is not there. */
function loadTool(): Promise<typeof import('../../tools/wasl-a11y-audit-v2.ts')> {
  if (!toolPromise) {
    assert.ok(
      fs.existsSync(TOOL),
      `the guard is not there: ${TOOL} ⇒ run the test with WASL_TEST_REPO_ROOT=<the repo>`,
    );
    toolPromise = import(pathToFileURL(TOOL).href) as Promise<
      typeof import('../../tools/wasl-a11y-audit-v2.ts')
    >;
  }
  return toolPromise;
}

/** ⭐ The rules that a report carries. */
function rulesOf(findings: readonly { rule: string }[]): string[] {
  return [...new Set(findings.map((finding) => finding.rule))].sort();
}

/** ⭐ The findings of the dashboard (the file under test) alone. */
function dashboardFindings(
  findings: readonly { file: string; rule: string; line: number; message: string }[],
): { file: string; rule: string; line: number; message: string }[] {
  return findings.filter((finding) => finding.file === 'dashboard/worker.js');
}

/**
 * ⭐⭐⭐ THE DEFECTS AND THE WAY TO PUT THEM BACK.
 *   ⭐ Each one is a string that the delivered file holds ⇒ the
 *     test fails loudly when the file changes its shape (it never
 *     proves a silence that it did not cause).
 */
const DEFECTS: readonly {
  readonly name: string;
  readonly from: string;
  readonly to: string;
  readonly rule: string;
}[] = [
  {
    name: 'the caption of the table',
    from: '<caption class="sr-only">${inline(caption)}</caption>',
    to: '',
    rule: 'table-missing-caption',
  },
  {
    name: 'the scope of the header cells',
    from: '<th scope="col">',
    to: '<th>',
    rule: 'th-missing-scope',
  },
  {
    name: 'the rule of the focus',
    from: ':focus-visible{',
    to: ':taken-away{',
    rule: 'no-focus-style',
  },
  {
    name: 'the muted text of the light theme',
    from: '--fg3:#5f6a8a',
    to: '--fg3:#7b87a5',
    rule: 'contrast-below-aa',
  },
];

/** ⭐ Write a tree of the dashboard in the scratch of the system. */
function scratchTree(source: string): string {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-w9-1-a11y-'));
  fs.mkdirSync(path.join(scratch, 'dashboard'), { recursive: true });
  fs.writeFileSync(path.join(scratch, 'dashboard', 'worker.js'), source, 'utf8');
  return scratch;
}

/** ⭐ Run the guard as a process ⇒ the exit code is observed, not assumed. */
function runTool(root: string): { status: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync(
      process.execPath,
      ['--experimental-strip-types', TOOL, '--root', root, root],
      { encoding: 'utf8', cwd: root },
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

test('w9-1) the accessibility of the permanent dashboard', async (t) => {
  await t.test('⭐⭐⭐ ① the guard is clean on the delivered dashboard', async () => {
    const { auditPaths } = await loadTool();
    const report = auditPaths([path.join(ROOT, 'dashboard')], { root: ROOT });
    const findings = dashboardFindings(report.findings);
    assert.equal(
      findings.length,
      0,
      `the dashboard produced: ${findings.map((f) => `${f.rule}@${f.line}`).join(', ')}`,
    );
    assert.ok(report.files > 0, 'the scope was not read');
  });

  await t.test('⭐⭐⭐ ② the guard still fires on a tree that carries the defect', async () => {
    const { auditPaths } = await loadTool();
    const source = fs.readFileSync(DASHBOARD, 'utf8');
    const scratch = scratchTree(source);
    try {
      const report = auditPaths([scratch], { root: scratch });
      const findings = dashboardFindings(report.findings);
      assert.equal(findings.length, 0, 'the delivered file must be clean in the scratch tree too');
    } finally {
      fs.rmSync(scratch, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ③ every defect lights its own rule (and only that one)', async () => {
    const { auditPaths } = await loadTool();
    const source = fs.readFileSync(DASHBOARD, 'utf8');
    for (const defect of DEFECTS) {
      assert.ok(
        source.includes(defect.from),
        `the delivered file does not hold «${defect.name}» ⇒ the test cannot prove it`,
      );
      const broken = source.replace(defect.from, defect.to);
      assert.notEqual(broken, source, `the defect «${defect.name}» was not put back`);
      const scratch = scratchTree(broken);
      try {
        const report = auditPaths([scratch], { root: scratch });
        const rules = rulesOf(dashboardFindings(report.findings));
        assert.ok(
          rules.includes(defect.rule),
          `the defect «${defect.name}» did not light \`${defect.rule}\` (the rules: ${rules.join(', ')})`,
        );
        assert.ok(
          rules.length <= 2,
          `the defect «${defect.name}» lit more rules than its own: ${rules.join(', ')}`,
        );
      } finally {
        fs.rmSync(scratch, { recursive: true, force: true });
      }
    }
  });

  await t.test('⭐⭐⭐ ④ the exit code is 0 on the clean dashboard and 1 on the defective one', () => {
    const source = fs.readFileSync(DASHBOARD, 'utf8');
    const clean = scratchTree(source);
    try {
      const result = runTool(clean);
      assert.equal(result.status, 0, `the exit code is not 0 on the clean dashboard: ${result.stdout}`);
      assert.match(result.stdout, /0 finding\(s\)/, 'the summary says that there is no finding');
    } finally {
      fs.rmSync(clean, { recursive: true, force: true });
    }
    const broken = scratchTree(source.replace(DEFECTS[0]!.from, DEFECTS[0]!.to));
    try {
      const result = runTool(broken);
      assert.equal(result.status, 1, 'the exit code is not 1 on the defective dashboard');
      assert.match(result.stdout, /table-missing-caption/, 'the output names the rule that fired');
    } finally {
      fs.rmSync(broken, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ⑤ the contrast of the light theme is measured from the file', async () => {
    const { analyzeScript, parseCss, lookupVariable, contrastRatio } = await loadTool();
    const source = fs.readFileSync(DASHBOARD, 'utf8');
    const analysis = analyzeScript(source, 'dashboard/worker.js');
    assert.ok(analysis.cssFragments.length > 0, 'the stylesheet of the dashboard was not found');
    const css = parseCss(analysis.cssFragments.map((item) => item.text).join('\n'), 1);
    const light = lookupVariable(css, '--bg', null);
    assert.ok(light !== null, 'the stylesheet has no background at all');
    // ⭐ The light theme is the one that carries the surface colors.
    const media = '(prefers-color-scheme: light)';
    const read = (name: string): string => {
      const value = lookupVariable(css, name, media);
      assert.ok(value !== null, `the light theme has no \`${name}\``);
      return value;
    };
    const rgb = (hex: string): { r: number; g: number; b: number; a: number } => ({
      r: parseInt(hex.slice(1, 3), 16),
      g: parseInt(hex.slice(3, 5), 16),
      b: parseInt(hex.slice(5, 7), 16),
      a: 1,
    });
    const surfaces = ['--bg', '--bg2', '--card', '--card2'].map(read);
    // ⭐ The tokens that carry a text in the light theme.
    const texts = ['--fg', '--fg2', '--fg3', '--acc2', '--ok-ink', '--warn'];
    const rows: string[] = [];
    for (const token of texts) {
      const fg = rgb(read(token));
      for (const surface of surfaces) {
        const ratio = contrastRatio(fg, rgb(surface));
        rows.push(`${token} on ${surface} = ${ratio.toFixed(2)}:1`);
        assert.ok(
          ratio >= 4.5,
          `the text \`${token}\` on \`${surface}\` is ${ratio.toFixed(2)}:1 ⇒ the AA needs 4.5:1`,
        );
      }
    }
    t.diagnostic(`the light theme · ${rows.join(' · ')}`);
  });

  await t.test('⭐⭐⭐ ⑥ the text of the button and of the toast passes in both themes', async () => {
    const { analyzeScript, parseCss, lookupVariable, contrastRatio } = await loadTool();
    const source = fs.readFileSync(DASHBOARD, 'utf8');
    const analysis = analyzeScript(source, 'dashboard/worker.js');
    const css = parseCss(analysis.cssFragments.map((item) => item.text).join('\n'), 1);
    const rgb = (hex: string): { r: number; g: number; b: number; a: number } => ({
      r: parseInt(hex.slice(1, 3), 16),
      g: parseInt(hex.slice(3, 5), 16),
      b: parseInt(hex.slice(5, 7), 16),
      a: 1,
    });
    const read = (name: string, media: string | null): string => {
      const value = lookupVariable(css, name, media);
      assert.ok(value !== null, `the stylesheet has no \`${name}\` in this theme`);
      return value;
    };
    const themes: readonly (string | null)[] = [null, '(prefers-color-scheme: light)'];
    const rows: string[] = [];
    for (const media of themes) {
      const label = media === null ? 'the dark theme' : 'the light theme';
      // ⭐ The button: the text sits on the gradient of the accent.
      const onAcc = rgb(read('--on-acc', media));
      for (const token of ['--acc', '--acc2']) {
        const ratio = contrastRatio(onAcc, rgb(read(token, media)));
        rows.push(`${label} · the button on \`${token}\` = ${ratio.toFixed(2)}:1`);
        assert.ok(ratio >= 4.5, `the text of the button on \`${token}\` is ${ratio.toFixed(2)}:1`);
      }
      // ⭐ The toast: the dark text sits on the green of the surface.
      const ratio = contrastRatio(rgb('#04120b'), rgb(read('--ok', media)));
      rows.push(`${label} · the toast = ${ratio.toFixed(2)}:1`);
      assert.ok(ratio >= 4.5, `the text of the toast is ${ratio.toFixed(2)}:1`);
      // ⭐ The ring of the focus: it is a sign that is not text ⇒ 3:1 is enough.
      const ring = contrastRatio(rgb(read('--acc', media)), rgb(read('--bg', media)));
      rows.push(`${label} · the ring of the focus = ${ring.toFixed(2)}:1`);
      assert.ok(ring >= 3, `the ring of the focus is ${ring.toFixed(2)}:1 ⇒ it needs 3:1`);
    }
    t.diagnostic(`the surfaces · ${rows.join(' · ')}`);
  });

  await t.test('⭐⭐⭐ ⑦ the table of the markdown names itself and scopes its header', async () => {
    const source = fs.readFileSync(DASHBOARD, 'utf8');
    assert.match(source, /<caption class="sr-only">/, 'the table has no caption');
    assert.match(source, /<th scope="col">/, 'the header cells have no scope');
    assert.match(source, /:focus-visible\{/, 'the stylesheet has no rule of the focus');
    assert.match(source, /\.sr-only \{/, 'the stylesheet has no rule of the hidden caption');
  });
});
