// ============================================================
// WASL AI — wave 11 (w11-1) — the test of the guard of the scope
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ THE DELIVERED DOCUMENT PASSES: the eight sections are
//      there.
//      The three signed limits are word for word.
//      The six fields of the owner are empty.
//      Every number carries a source.
//   ② ⭐⭐⭐ A BROKEN DOCUMENT FAILS: a missing section ⇒
//      a missing signed limit ⇒
//      a filled field of the owner ⇒
//      a missing field of the owner ⇒
//      a number without a source ⇒
//      a named helper ⇒
//      a real mailbox.
//   ③ ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT: 0 when the document is
//      whole.
//      1 when it has defects.
//      2 when the file is missing or the arguments are wrong.
//   ④ ⭐⭐⭐ THE TOOL NEVER WRITES THE FILE IT READS.
// ⛔ No database and no server and no network: every fixture below is
//   a scratch file written by this test in a temporary directory.
// ⛔ The fixtures are copies of the delivered document ⇒ so the
//   proofs run against the real text and not against a toy.
// ⛔ The names of the fixtures are roles and not people ⇒ no real
//   name and no real mailbox is written here.
// ============================================================

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  checkDocument,
  DEFAULT_DOCUMENT,
  isBlankCell,
  OWNER_FIELDS,
  REQUIRED_SECTIONS,
  SCOPE_EXIT_BAD_CALL,
  SCOPE_EXIT_DEFECT,
  SCOPE_EXIT_OK,
  SIGNED_LIMITS,
} from '../../tools/trial-scope-check.ts';

// ============================================================
// ⭐⭐⭐ THE ROOT OF THE TREE — found, never written
// ============================================================

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** ⭐⭐⭐ The tool of the wave (it lives in the same tree as this file). */
const TOOL = path.join(HERE, '..', '..', 'tools', 'trial-scope-check.ts');

/** ⭐⭐⭐ The document of the scope (it lives in the same tree as this file). */
const DOCUMENT = path.join(HERE, '..', '..', 'docs', 'pilot-scope', 'pilot-scope-document.md');

// ============================================================
// ⭐⭐⭐ The helpers
// ============================================================

/** ⭐⭐⭐ The result of one run of the tool. */
interface RunResult {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
}

/** ⭐⭐⭐ Run the tool and read its three answers. */
function runTool(args: readonly string[]): RunResult {
  const result = spawnSync(process.execPath, ['--experimental-strip-types', TOOL, ...args], {
    encoding: 'utf8',
  });
  return {
    code: result.status === null ? -1 : result.status,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
}

/** ⭐⭐⭐ The text of the delivered document. */
function deliveredText(): string {
  return fs.readFileSync(DOCUMENT, 'utf8');
}

/** ⭐⭐⭐ A scratch copy of the delivered document, and its folder. */
function scratchCopy(text: string): { readonly file: string; readonly folder: string } {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-w11-scope-'));
  const file = path.join(folder, 'pilot-scope-document.md');
  fs.writeFileSync(file, text, 'utf8');
  return { file, folder };
}

/** ⭐⭐⭐ The rules that a text breaks. */
function rulesOf(text: string): string[] {
  return checkDocument(text).defects.map((defect) => defect.rule);
}

/** ⭐⭐⭐ Remove one line that carries a marker. */
function withoutLine(text: string, marker: string): string {
  return text
    .split('\n')
    .filter((line) => !line.includes(marker))
    .join('\n');
}

/** ⭐⭐⭐ Replace the first line that carries a marker. */
function replacing(text: string, marker: string, replacement: string): string {
  const lines = text.split('\n');
  const index = lines.findIndex((line) => line.includes(marker));
  assert.ok(index >= 0, `the fixture needs a line that carries «${marker}»`);
  lines[index] = replacement;
  return lines.join('\n');
}

// ============================================================
// ⭐⭐⭐ ① the document that is delivered
// ============================================================

test('⭐⭐⭐ ① the delivered document passes every check', async (t) => {
  await t.test('⭐⭐⭐ the file of the document is where the tree says', () => {
    assert.ok(fs.existsSync(DOCUMENT), `the document is missing: ${DOCUMENT}`);
    assert.ok(fs.existsSync(TOOL), `the tool is missing: ${TOOL}`);
    assert.ok(
      DOCUMENT.endsWith(path.join('docs', 'pilot-scope', 'pilot-scope-document.md')),
      `the document must sit at the path of the repository: ${DEFAULT_DOCUMENT}`,
    );
  });

  await t.test('⭐⭐⭐ the eight sections and the six fields are the ones of the task', () => {
    assert.equal(REQUIRED_SECTIONS.length, 8);
    assert.equal(SIGNED_LIMITS.length, 3);
    assert.equal(OWNER_FIELDS.length, 6);
  });

  await t.test('⭐⭐⭐ the checks of the tool all pass on the delivered document', () => {
    const report = checkDocument(deliveredText());
    const broken = report.defects.map((defect) => `[${defect.rule}] ${defect.message}`);
    assert.deepEqual(broken, [], 'the delivered document must be whole');
    for (const check of report.checks) {
      assert.equal(check.ok, true, `the check «${check.question}» failed`);
    }
    assert.equal(report.sections_found, 8);
    assert.equal(report.limits_found, 3);
    assert.equal(report.owner_fields_empty, 6);
  });

  await t.test('⭐⭐⭐ the three signed limits sit in the document, word for word', () => {
    const text = deliveredText();
    for (const limit of SIGNED_LIMITS) {
      assert.ok(text.includes(limit), `the signed limit is missing: ${limit}`);
    }
  });

  await t.test('⭐⭐⭐ the command of the tool exits 0 on the delivered document', () => {
    const run = runTool(['--file', DOCUMENT]);
    assert.equal(run.code, SCOPE_EXIT_OK, run.stdout + run.stderr);
    assert.match(run.stdout, /الوثيقة سليمة/);
  });
});

// ============================================================
// ⭐⭐⭐ ② a broken document fails
// ============================================================

test('⭐⭐⭐ ② a broken document fails, and it names the rule', async (t) => {
  const text = deliveredText();

  await t.test('⭐⭐⭐ a missing section is reported', () => {
    const broken = withoutLine(text, '## ⭐ ٧. التقرير الأسبوعي');
    const rules = rulesOf(broken);
    assert.ok(rules.includes('a-missing-section'), `the rules were: ${rules.join(', ')}`);
  });

  await t.test('⭐⭐⭐ a missing signed limit is reported', () => {
    const broken = replacing(
      text,
      'الردود بشرية بلا أتمتة',
      '⭐ **ردود آلية بمراجعة بشرية**',
    );
    const rules = rulesOf(broken);
    assert.ok(rules.includes('b-missing-limit'), `the rules were: ${rules.join(', ')}`);
  });

  await t.test('⭐⭐⭐ a filled field of the owner is reported', () => {
    const broken = replacing(
      text,
      '**اسم العميل**',
      '| ١ | ⭐ **اسم العميل** | ⭐ **شركة الأبعاد** | ⭐ **مملوءة** |',
    );
    const rules = rulesOf(broken);
    assert.ok(rules.includes('c-owner-filled'), `the rules were: ${rules.join(', ')}`);
  });

  await t.test('⭐⭐⭐ a missing field of the owner is reported', () => {
    const broken = withoutLine(text, '**سقف التكلفة الشهري**');
    const rules = rulesOf(broken);
    assert.ok(rules.includes('c-owner-missing'), `the rules were: ${rules.join(', ')}`);
  });

  await t.test('⭐⭐⭐ a number without a source is reported', () => {
    const broken = `${text}\n> ⭐ **العملاء في التجربة** ٣٠ عميلاً بلا سطر مصدر.\n`;
    const rules = rulesOf(broken);
    assert.ok(rules.includes('d-number-without-source'), `the rules were: ${rules.join(', ')}`);
  });

  await t.test('⭐⭐⭐ a named helper is reported', () => {
    // ⭐⭐⭐ the name is built from two halves ⇒ so this file never
    //   names a helper in its own prose ⇒ and the proof still runs.
    const named = ['open', 'ai'].join('');
    const broken = `${text}\n> ⭐ **نستخدم ${named} في الردّ.**\n`;
    const rules = rulesOf(broken);
    assert.ok(rules.includes('g-model-name'), `the rules were: ${rules.join(', ')}`);
  });

  await t.test('⭐⭐⭐ a real mailbox is reported', () => {
    // ⭐⭐⭐ the address is built from two halves ⇒ so this file never
    //   holds a mailbox in its own prose ⇒ and the proof still runs.
    const mailbox = ['sales', 'company.example'].join('@');
    const broken = `${text}\n> ⭐ **التواصل: ${mailbox}**\n`;
    const rules = rulesOf(broken);
    assert.ok(rules.includes('h-real-email'), `the rules were: ${rules.join(', ')}`);
  });

  await t.test('⭐⭐⭐ a missing signed decision is reported', () => {
    const broken = text.split('\n').filter((line) => !line.includes('(D-1)')).join('\n');
    const rules = rulesOf(broken);
    assert.ok(rules.includes('e-missing-decision'), `the rules were: ${rules.join(', ')}`);
  });

  await t.test('⭐⭐⭐ the command of the tool exits 1 and prints every defect', () => {
    const broken = replacing(
      text,
      '**اسم العميل**',
      '| ١ | ⭐ **اسم العميل** | ⭐ **شركة الأبعاد** | ⭐ **مملوءة** |',
    );
    const { file, folder } = scratchCopy(broken);
    try {
      const run = runTool(['--file', file]);
      assert.equal(run.code, SCOPE_EXIT_DEFECT, run.stdout + run.stderr);
      assert.match(run.stdout, /c-owner-filled/);
    } finally {
      fs.rmSync(folder, { recursive: true, force: true });
    }
  });
});

// ============================================================
// ⭐⭐⭐ ③ the exit code is the contract
// ============================================================

test('⭐⭐⭐ ③ the exit code is the contract', async (t) => {
  await t.test('⭐⭐⭐ a file that does not exist exits 2', () => {
    const run = runTool(['--file', path.join(os.tmpdir(), 'wasl-no-such-scope-document.md')]);
    assert.equal(run.code, SCOPE_EXIT_BAD_CALL, run.stdout + run.stderr);
  });

  await t.test('⭐⭐⭐ arguments that the tool does not know exit 2', () => {
    const run = runTool(['--wrong']);
    assert.equal(run.code, SCOPE_EXIT_BAD_CALL, run.stdout + run.stderr);
  });

  await t.test('⭐⭐⭐ the report of the machine reads the same answers', () => {
    const run = runTool(['--file', DOCUMENT, '--json']);
    assert.equal(run.code, SCOPE_EXIT_OK, run.stdout + run.stderr);
    const report = JSON.parse(run.stdout) as {
      ok: boolean;
      defects: unknown[];
      sections_found: number;
      owner_fields_empty: number;
    };
    assert.equal(report.ok, true);
    assert.equal(report.defects.length, 0);
    assert.equal(report.sections_found, 8);
    assert.equal(report.owner_fields_empty, 6);
  });
});

// ============================================================
// ⭐⭐⭐ ④ the tool never writes
// ============================================================

test('⭐⭐⭐ ④ the tool never writes the file it reads', async (t) => {
  await t.test('⭐⭐⭐ the bytes of the document are the same before and after', () => {
    const before = fs.readFileSync(DOCUMENT);
    const run = runTool(['--file', DOCUMENT]);
    const after = fs.readFileSync(DOCUMENT);
    assert.equal(run.code, SCOPE_EXIT_OK, run.stdout + run.stderr);
    assert.ok(before.equals(after), 'the tool must not touch the document it reads');
  });

  await t.test('⭐⭐⭐ a blank of the owner is a blank', () => {
    assert.equal(isBlankCell('⭐ ____'), true);
    assert.equal(isBlankCell('«قرار المالك»'), true);
    assert.equal(isBlankCell(''), true);
    assert.equal(isBlankCell('شركة الأبعاد'), false);
    assert.equal(isBlankCell('٢٠٢٦-١١-٢٩'), false);
  });
});
