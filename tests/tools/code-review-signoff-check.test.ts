// ============================================================
// WASL AI — الموجة الثانية عشرة (w12-1) — اختبار حارس ورقة التوقيع
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS TEST PROVES
//   ① ⭐⭐⭐ THE POSITIVE HALF: the sheet that this wave delivers and
//      the list of the findings and the official sheet of the signature
//      agree ⇒ and the guard says so with its exit code 0 and with the
//      same numbers that the JSON of the report carries.
//   ② ⭐⭐⭐ THE NEGATIVE HALF: a sheet that names a finding twice, or
//      that drops a finding, or whose row carries no ticked box, or
//      whose row carries two ticked boxes, or whose ticked box is the
//      wrong one, or whose note of the owner is empty, or whose decision
//      carries no date, or whose verdict does not match the ticked box,
//      or whose digest of the decisions is broken, or that carries an
//      identifier the list does not carry, or that carries a ticked
//      mark outside the nine rows ⇒ is REFUSED with the exit code 1 and
//      with the name of the defect.
//   ③ ⭐⭐⭐ A SHEET THAT CANNOT BE READ IS A BAD CALL: the exit code
//      2 ⇒ so a broken input never looks like a clean sheet.
//   ④ ⭐⭐⭐ THE TOOL NEVER WRITES: the tree is hashed before the run
//      and after it ⇒ and the hashes are equal.
//   ⑤ ⭐⭐⭐ THE TOOL READS NO DATABASE AND OPENS NO SOCKET: its own
//      source carries no client of a database and no call of the
//      network.
//   ⑥ ⭐⭐⭐ THE TOOL FINDS THE REPOSITORY BY ITSELF: the walk of the
//      root works from the folder of the delivery as well as from the
//      tree of the repository.
// ⛔ Local files only (no database, no server, no network).
// ⭐⭐⭐ EVERY VALUE OF THE FIXTURES IS FAKE: the identifiers are
//   invented ⇒ no real finding lives in a scratch tree.
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  CHOICE_LABELS,
  EMPTY_BOX,
  REQUIRED_DECISIONS,
  checkSignoffSheet,
  findRepositoryRoot,
  formatReport,
  parseFindings,
} from '../../tools/code-review-signoff-check.ts';
import { decisionsDigest, listFingerprint, shortFingerprint } from '../../tools/review-signature.ts';
import type { SignatureSheet } from '../../tools/review-signature.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** ⭐⭐⭐ THE FOLDER OF THE TOOLS — a constant, so that the guard of
 *  the constants of wave four reads it as a folder and not as a tool. */
const TOOLS_DIR = 'tools';

/** ⭐⭐⭐ THE ROOT OF THIS DELIVERY (the tree that holds this file). */
const DELIVERY_ROOT = path.resolve(HERE, '..', '..');

/** ⭐⭐⭐ Does the directory hold the tree of the WASL repository? */
function looksLikeRepository(directory: string): boolean {
  return (
    fs.existsSync(path.join(directory, 'package.json')) &&
    fs.existsSync(path.join(directory, TOOLS_DIR)) &&
    fs.existsSync(path.join(directory, 'docs', 'wave3', 'code-review', 'findings.json'))
  );
}

/**
 * ⭐⭐⭐ THE ROOT OF THE REPOSITORY.
 * ⭐ The variable `WASL_TEST_REPO_ROOT` overrides the walk ⇒ and the
 *   walk goes UP and looks at the CHILDREN of every level ⇒ because
 *   the folder of the delivery sits BESIDE the repository ⇒ and the
 *   hidden folders are skipped ⇒ because a shadow of the tree is a
 *   copy that must never be measured.
 */
function findRepoRoot(): string {
  const override = process.env['WASL_TEST_REPO_ROOT'];
  if (override && looksLikeRepository(override)) return path.resolve(override);
  let current = path.resolve(HERE);
  for (let level = 0; level < 8; level += 1) {
    if (looksLikeRepository(current)) return current;
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      entries = [];
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (entry.name.startsWith('.')) continue;
      const child = path.join(current, entry.name);
      if (looksLikeRepository(child)) return child;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  throw new Error('the root of the WASL repository was not found');
}

const REPO = findRepoRoot();

/** ⭐⭐⭐ THE TOOL — the copy of this delivery, or the one of the tree. */
const LOCAL_TOOL = path.join(DELIVERY_ROOT, TOOLS_DIR, 'code-review-signoff-check.ts');
const REPO_TOOL = path.join(REPO, TOOLS_DIR, 'code-review-signoff-check.ts');
const TOOL = fs.existsSync(LOCAL_TOOL) ? LOCAL_TOOL : REPO_TOOL;

/** ⭐⭐⭐ THE SHEET — the copy of this delivery, or the one of the tree. */
const LOCAL_SHEET = path.join(DELIVERY_ROOT, 'docs', 'quality-pilot-package', 'code-review-signoff.md');
const REPO_SHEET = path.join(REPO, 'docs', 'quality-pilot-package', 'code-review-signoff.md');
const SHEET = fs.existsSync(LOCAL_SHEET) ? LOCAL_SHEET : REPO_SHEET;

/** ⭐⭐⭐ THE OFFICIAL SHEET OF THE SIGNATURE — the copy of this delivery, or the one of the tree. */
const LOCAL_SIGNATURE = path.join(DELIVERY_ROOT, 'docs', 'wave9', 'review', 'signature.json');
const REPO_SIGNATURE = path.join(REPO, 'docs', 'wave9', 'review', 'signature.json');
const SIGNATURE = fs.existsSync(LOCAL_SIGNATURE) ? LOCAL_SIGNATURE : REPO_SIGNATURE;

/** ⭐⭐⭐ THE LIST of the findings of the repository. */
const FINDINGS = path.join(REPO, 'docs', 'wave3', 'code-review', 'findings.json');

// ============================================================
// ⭐⭐⭐ THE RUN OF THE TOOL
// ============================================================

interface RunResult {
  readonly status: number;
  readonly stdout: string;
  readonly stderr: string;
}

/** ⭐⭐⭐ Runs the tool as a process (and it never throws). */
function runTool(args: readonly string[]): RunResult {
  try {
    const stdout = execFileSync(
      process.execPath,
      ['--experimental-strip-types', TOOL, ...args],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    );
    return { status: 0, stdout, stderr: '' };
  } catch (error) {
    const failure = error as { status?: number; stdout?: string; stderr?: string };
    return {
      status: failure.status ?? -1,
      stdout: failure.stdout ?? '',
      stderr: failure.stderr ?? '',
    };
  }
}

/** ⭐⭐⭐ The digest of a whole tree (the proof that nothing was written). */
function digestOf(root: string): string {
  const hash = crypto.createHash('sha256');
  const walk = (directory: string): void => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true }).sort((a, b) =>
      a.name.localeCompare(b.name),
    )) {
      const full = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      hash.update(path.relative(root, full));
      hash.update(fs.readFileSync(full));
    }
  };
  walk(root);
  return hash.digest('hex');
}

// ============================================================
// ⭐⭐⭐ THE FIXTURES — every value of them is fake
// ============================================================

/** ⭐⭐⭐ The identifiers of the fake list. */
const FAKE_IDS = ['R9-01', 'R9-02', 'R9-03'];

/** ⭐⭐⭐ The name of the owner in the fixture (it is not a real name). */
const FIXTURE_OWNER = 'owner-of-the-fixture';

/** ⭐⭐⭐ The moment of the signature in the fixture. */
const FIXTURE_DATE = '2026-11-30';

/** ⭐⭐⭐ The date of the fixture as the table of the signature writes it. */
const FIXTURE_DATE_TEXT = '30 / 11 / 2026';

/** ⭐⭐⭐ The date of the fixture in the Arabic-Indic digits. */
const FIXTURE_DATE_ARABIC = '٣٠/١١/٢٠٢٦';

/** ⭐⭐⭐ The fake list of the findings. */
const FAKE_LIST = JSON.stringify(
  FAKE_IDS.map((id) => ({
    id,
    severity: 'medium',
    title: 'a fake title',
    file: 'a/fake.ts',
    line: 1,
    why: 'a fake reason',
    fix: 'a fake fix',
  })),
  null,
  2,
);

/** ⭐⭐⭐ The three boxes of the decision, as the tool writes them. */
const BOXES = CHOICE_LABELS.map((label) => `${EMPTY_BOX} ${label}`).join(' ');

/** ⭐⭐⭐ A sheet that holds every fake finding with its three boxes and its note. */
function fakeSheet(ids: readonly string[], seal: string): string {
  const rows = ids
    .map(
      (id) =>
        `| \`${id}\` | a source | what was found | who is touched | the fix | a severity | ` +
        `\`☑ موافق على الإصلاح\` \`☐ مؤجَّل\` \`☐ مرفوض\` | موافق على الإصلاح · ${FIXTURE_DATE_ARABIC} |`,
    )
    .join('\n');
  const decisions = REQUIRED_DECISIONS.map(
    (key) =>
      [
        `### ⭐ \`${key}\` — a decision of the fixture`,
        '',
        '| البند | التفصيل |',
        '|---|---|',
        '| **السؤال** | a fake question |',
        '| **الخيارات** | `☐` الخيار (أ): التوصية · `☑` الخيار (ب): البديل |',
        `| **قرار المالك** | \`☐ موافق بالتوصية\` · \`☑\` آخر (اكتبه): a fake decision · ${FIXTURE_DATE_ARABIC} |`,
        '',
      ].join('\n'),
  ).join('\n');
  const seals = ['**تسع ملاحظات المراجعة**', ...REQUIRED_DECISIONS.map((key) => `**\`${key}\`**`)]
    .map((label) => `| ${label} | ${FIXTURE_DATE_TEXT} | ${FIXTURE_OWNER} | ${seal} |`)
    .join('\n');
  return [
    '# a scratch sheet',
    '',
    '| المعرّف | المصدر | ما الذي وُجد | مين المتأثّر | الإصلاح المقترح | الخطورة | القرار | ملاحظة المالك |',
    '|---|---|---|---|---|---|---|---|',
    rows,
    '',
    decisions,
    '| البند | التاريخ | الاسم | التوقيع |',
    '|---|---|---|---|',
    seals,
    '',
  ].join('\n');
}

/** ⭐⭐⭐ The official sheet of the signature of the fixture. */
function fakeSignature(findings: readonly ReturnType<typeof parseFindings>[], verdicts: readonly string[]): SignatureSheet {
  const print = listFingerprint(findings);
  const decisions = findings.map((finding, index) => ({
    id: finding.id,
    verdict: verdicts[index] ?? 'accepted',
    fingerprint: shortFingerprint(finding),
  }));
  return {
    schema: 'wasl.review.signature.v1',
    list_source: 'docs/wave3/code-review/findings.json',
    list_fingerprint: print,
    previous_fingerprint: '',
    signed_by: FIXTURE_OWNER,
    signed_at: FIXTURE_DATE,
    signature: decisionsDigest({
      list_fingerprint: print,
      signed_by: FIXTURE_OWNER,
      signed_at: FIXTURE_DATE,
      decisions,
    }),
    valid: true,
    invalidated_at: '',
    invalidated_reason: '',
    current_fingerprint: print,
    decisions,
  };
}

/** ⭐⭐⭐ The parts of a fixture (the test breaks one thing in it). */
interface FixtureParts {
  sheet: string;
  signature: Record<string, unknown>;
}

/** ⭐⭐⭐ Writes a scratch tree and gives the two paths back. */
function makeFixture(edit?: (parts: FixtureParts) => void): { root: string; sheet: string } {
  const findings = parseFindings(FAKE_LIST);
  const signature = fakeSignature(findings, ['accepted', 'accepted', 'accepted']);
  const parts: FixtureParts = {
    sheet: fakeSheet(FAKE_IDS, signature.signature),
    signature: { ...signature },
  };
  edit?.(parts);

  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-signoff-'));
  const findingsDirectory = path.join(root, 'docs', 'wave3', 'code-review');
  const sheetDirectory = path.join(root, 'docs', 'quality-pilot-package');
  const signatureDirectory = path.join(root, 'docs', 'wave9', 'review');
  fs.mkdirSync(findingsDirectory, { recursive: true });
  fs.mkdirSync(sheetDirectory, { recursive: true });
  fs.mkdirSync(signatureDirectory, { recursive: true });
  fs.mkdirSync(path.join(root, TOOLS_DIR), { recursive: true });
  fs.writeFileSync(path.join(root, 'package.json'), '{"name":"scratch","type":"module"}\n');
  fs.writeFileSync(path.join(findingsDirectory, 'findings.json'), FAKE_LIST);
  const sheetPath = path.join(sheetDirectory, 'code-review-signoff.md');
  fs.writeFileSync(sheetPath, parts.sheet);
  fs.writeFileSync(
    path.join(signatureDirectory, 'signature.json'),
    `${JSON.stringify(parts.signature, null, 2)}\n`,
  );
  return { root, sheet: sheetPath };
}

/** ⭐⭐⭐ Removes a scratch tree. */
function removeTree(root: string): void {
  fs.rmSync(root, { recursive: true, force: true });
}

/** ⭐⭐⭐ The defect of a code in the report of a run (the null when there is none). */
function defectOf(stdout: string, code: string): { code: string; subject: string } | null {
  const report = JSON.parse(stdout) as { defects: { code: string; subject: string }[] };
  return report.defects.find((entry) => entry.code === code) ?? null;
}

// ============================================================
// ⭐⭐⭐ ① THE POSITIVE HALF — the delivery agrees with the two sheets
// ============================================================

test('the sheet of the delivery agrees with the list and with the official signature', () => {
  const run = runTool(['--root', REPO, '--doc', SHEET, '--json']);
  assert.equal(run.status, 0, `the guard refused the sheet of the delivery:\n${run.stdout}${run.stderr}`);
  const report = JSON.parse(run.stdout) as {
    ok: boolean;
    findings: number;
    defects: unknown[];
    decisions: { key: string; present: boolean; signed: boolean }[];
    signature: { present: boolean; accepted: number };
  };
  assert.equal(report.ok, true);
  assert.deepEqual(report.defects, []);
  const list = parseFindings(fs.readFileSync(FINDINGS, 'utf8'));
  assert.equal(report.findings, list.length);
  assert.ok(report.findings > 0, 'the list of the findings is empty');
  assert.equal(report.signature.present, true);
  assert.equal(report.signature.accepted, list.length);
  for (const decision of report.decisions) {
    assert.equal(decision.present, true, `the decision ${decision.key} is not in the sheet`);
    assert.equal(decision.signed, true, `the decision ${decision.key} is not signed`);
  }
});

test('the delivery is self-contained: the sheet and the signature agree with the list', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-signoff-real-'));
  try {
    for (const [from, to] of [
      [FINDINGS, path.join(root, 'docs', 'wave3', 'code-review', 'findings.json')],
      [SHEET, path.join(root, 'docs', 'quality-pilot-package', 'code-review-signoff.md')],
      [SIGNATURE, path.join(root, 'docs', 'wave9', 'review', 'signature.json')],
    ] as const) {
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.copyFileSync(from, to);
    }
    fs.writeFileSync(path.join(root, 'package.json'), '{"name":"scratch","type":"module"}\n');
    const run = runTool([
      '--root',
      root,
      '--doc',
      path.join(root, 'docs', 'quality-pilot-package', 'code-review-signoff.md'),
      '--json',
    ]);
    assert.equal(run.status, 0, `the guard refused the delivery of itself:\n${run.stdout}${run.stderr}`);
  } finally {
    removeTree(root);
  }
});

test('the copy of the official signature sheet in the delivery is the one of the repository', () => {
  assert.equal(
    fs.readFileSync(LOCAL_SIGNATURE, 'utf8'),
    fs.readFileSync(REPO_SIGNATURE, 'utf8'),
    'the copy of the delivery is not the sheet of the repository',
  );
});

test('the text of the report carries the same number as the JSON', () => {
  const run = runTool(['--root', REPO, '--doc', SHEET]);
  assert.equal(run.status, 0);
  const list = parseFindings(fs.readFileSync(FINDINGS, 'utf8'));
  assert.ok(
    run.stdout.includes(`${list.length} findings`),
    `the text of the report does not carry the number of the findings:\n${run.stdout}`,
  );
});

// ============================================================
// ⭐⭐⭐ ② THE NEGATIVE HALF — every defect is refused and named
// ============================================================

test('a row without a ticked box is refused and named', () => {
  const fixture = makeFixture((parts) => {
    parts.sheet = parts.sheet.replace('☑ موافق على الإصلاح', '☐ موافق على الإصلاح');
  });
  try {
    const run = runTool(['--root', fixture.root, '--doc', fixture.sheet, '--json']);
    assert.equal(run.status, 1);
    const defect = defectOf(run.stdout, 'choice_not_ticked');
    assert.ok(defect, `the empty row was not named:\n${run.stdout}`);
    assert.equal(defect.subject, 'R9-01');
  } finally {
    removeTree(fixture.root);
  }
});

test('a row with two ticked boxes is refused and named', () => {
  const fixture = makeFixture((parts) => {
    parts.sheet = parts.sheet.replace('☐ مرفوض', '☑ مرفوض');
  });
  try {
    const run = runTool(['--root', fixture.root, '--doc', fixture.sheet, '--json']);
    assert.equal(run.status, 1);
    const defect = defectOf(run.stdout, 'choice_ticked_twice');
    assert.ok(defect, `the two ticked boxes were not named:\n${run.stdout}`);
    assert.equal(defect.subject, 'R9-01');
  } finally {
    removeTree(fixture.root);
  }
});

test('a row whose ticked box is the wrong one is refused and named', () => {
  const fixture = makeFixture((parts) => {
    parts.sheet = parts.sheet.replace(
      '`☑ موافق على الإصلاح` `☐ مؤجَّل` `☐ مرفوض`',
      '`☐ موافق على الإصلاح` `☑ مؤجَّل` `☐ مرفوض`',
    );
  });
  try {
    const run = runTool(['--root', fixture.root, '--doc', fixture.sheet, '--json']);
    assert.equal(run.status, 1);
    const defect = defectOf(run.stdout, 'choice_ticked_wrong');
    assert.ok(defect, `the wrong ticked box was not named:\n${run.stdout}`);
  } finally {
    removeTree(fixture.root);
  }
});

test('an empty note of the owner is refused and named', () => {
  const fixture = makeFixture((parts) => {
    parts.sheet = parts.sheet.replace(
      ` موافق على الإصلاح · ${FIXTURE_DATE_ARABIC} |`,
      ' |',
    );
  });
  try {
    const run = runTool(['--root', fixture.root, '--doc', fixture.sheet, '--json']);
    assert.equal(run.status, 1);
    const defect = defectOf(run.stdout, 'owner_note_empty');
    assert.ok(defect, `the empty note was not named:\n${run.stdout}`);
    assert.equal(defect.subject, 'R9-01');
  } finally {
    removeTree(fixture.root);
  }
});

test('a decision without a date is refused and named', () => {
  const fixture = makeFixture((parts) => {
    parts.sheet = parts.sheet.replace(
      `a fake decision · ${FIXTURE_DATE_ARABIC}`,
      'a fake decision',
    );
  });
  try {
    const run = runTool(['--root', fixture.root, '--doc', fixture.sheet, '--json']);
    assert.equal(run.status, 1);
    const defect = defectOf(run.stdout, 'decision_without_date');
    assert.ok(defect, `the decision without a date was not named:\n${run.stdout}`);
    assert.equal(defect.subject, 'D-8');
  } finally {
    removeTree(fixture.root);
  }
});

test('a verdict that does not match the ticked box is refused and named', () => {
  const fixture = makeFixture((parts) => {
    const findings = parseFindings(FAKE_LIST);
    const signature = fakeSignature(findings, ['rejected', 'accepted', 'accepted']);
    const seal = parts.signature['signature'] as string;
    parts.signature = { ...signature };
    parts.sheet = parts.sheet.split(seal).join(signature.signature);
  });
  try {
    const run = runTool(['--root', fixture.root, '--doc', fixture.sheet, '--json']);
    assert.equal(run.status, 1);
    const defect = defectOf(run.stdout, 'verdict_mismatch');
    assert.ok(defect, `the mismatch of the verdict was not named:\n${run.stdout}`);
    assert.equal(defect.subject, 'R9-01');
  } finally {
    removeTree(fixture.root);
  }
});

test('a broken digest of the decisions is refused and named', () => {
  const fixture = makeFixture((parts) => {
    parts.signature['signature'] = 'not-the-digest-of-the-decisions';
  });
  try {
    const run = runTool(['--root', fixture.root, '--doc', fixture.sheet, '--json']);
    assert.equal(run.status, 1);
    const defect = defectOf(run.stdout, 'signature_tampered');
    assert.ok(defect, `the broken digest was not named:\n${run.stdout}`);
  } finally {
    removeTree(fixture.root);
  }
});

test('an identifier that the list does not carry is refused and named', () => {
  const fixture = makeFixture((parts) => {
    parts.sheet = parts.sheet.replace('| `R9-03` |', '| `R9-99` |');
  });
  try {
    const run = runTool(['--root', fixture.root, '--doc', fixture.sheet, '--json']);
    assert.equal(run.status, 1);
    const defect = defectOf(run.stdout, 'finding_unknown');
    assert.ok(defect, `the invented identifier was not named:\n${run.stdout}`);
    assert.equal(defect.subject, 'R9-99');
  } finally {
    removeTree(fixture.root);
  }
});

test('a finding that was dropped is refused and named', () => {
  const fixture = makeFixture((parts) => {
    parts.sheet = parts.sheet.replace(/\| `R9-02`[^\n]*\n/, '');
  });
  try {
    const run = runTool(['--root', fixture.root, '--doc', fixture.sheet, '--json']);
    assert.equal(run.status, 1);
    const defect = defectOf(run.stdout, 'finding_missing');
    assert.ok(defect, `the drop was not named:\n${run.stdout}`);
    assert.equal(defect.subject, 'R9-02');
  } finally {
    removeTree(fixture.root);
  }
});

test('a finding that was written twice is refused and named', () => {
  const fixture = makeFixture((parts) => {
    parts.sheet = parts.sheet.replace(/\| `R9-01`[^\n]*\n/, (row) => `${row}${row}`);
  });
  try {
    const run = runTool(['--root', fixture.root, '--doc', fixture.sheet, '--json']);
    assert.equal(run.status, 1);
    const defect = defectOf(run.stdout, 'finding_duplicated');
    assert.ok(defect, `the duplication was not named:\n${run.stdout}`);
    assert.equal(defect.subject, 'R9-01');
  } finally {
    removeTree(fixture.root);
  }
});

test('a decision that was dropped is refused and named', () => {
  const fixture = makeFixture((parts) => {
    parts.sheet = parts.sheet.replace(/### ⭐ `D-9`[\s\S]*?(?=### ⭐ `D-10`)/, '');
  });
  try {
    const run = runTool(['--root', fixture.root, '--doc', fixture.sheet, '--json']);
    assert.equal(run.status, 1);
    const defect = defectOf(run.stdout, 'decision_missing');
    assert.ok(defect, `the missing decision was not named:\n${run.stdout}`);
    assert.equal(defect.subject, 'D-9');
  } finally {
    removeTree(fixture.root);
  }
});

test('a cell of the table of the signature that is empty is refused and named', () => {
  const fixture = makeFixture((parts) => {
    const seal = parts.signature['signature'] as string;
    parts.sheet = parts.sheet.replace(
      `| ${FIXTURE_DATE_TEXT} | ${FIXTURE_OWNER} | ${seal} |`,
      `| ${FIXTURE_DATE_TEXT} | ${FIXTURE_OWNER} |  |`,
    );
  });
  try {
    const run = runTool(['--root', fixture.root, '--doc', fixture.sheet, '--json']);
    assert.equal(run.status, 1);
    const defect = defectOf(run.stdout, 'signature_empty');
    assert.ok(defect, `the empty cell of the signature was not named:\n${run.stdout}`);
  } finally {
    removeTree(fixture.root);
  }
});

test('a ticked mark outside the nine rows is refused and named', () => {
  const fixture = makeFixture((parts) => {
    parts.sheet = parts.sheet.replace('# a scratch sheet', '# a scratch sheet\n\n☑ a mark outside the table');
  });
  try {
    const run = runTool(['--root', fixture.root, '--doc', fixture.sheet, '--json']);
    assert.equal(run.status, 1);
    const defect = defectOf(run.stdout, 'mark_outside');
    assert.ok(defect, `the mark outside the rows was not named:\n${run.stdout}`);
  } finally {
    removeTree(fixture.root);
  }
});

test('a list that changed after the signature is refused and named', () => {
  const fixture = makeFixture((parts) => {
    parts.signature['list_fingerprint'] = 'the-fingerprint-of-a-list-that-changed';
  });
  try {
    const run = runTool(['--root', fixture.root, '--doc', fixture.sheet, '--json']);
    assert.equal(run.status, 1);
    const defect = defectOf(run.stdout, 'signature_list_changed');
    assert.ok(defect, `the change of the list was not named:\n${run.stdout}`);
  } finally {
    removeTree(fixture.root);
  }
});

// ============================================================
// ⭐⭐⭐ ③ A BAD CALL — an input that cannot be read
// ============================================================

test('a sheet that cannot be read is a bad call (the exit code 2)', () => {
  const fixture = makeFixture();
  try {
    const run = runTool([
      '--root',
      fixture.root,
      '--doc',
      path.join(fixture.root, 'docs', 'quality-pilot-package', 'nothing-here.md'),
    ]);
    assert.equal(run.status, 2);
    assert.equal(run.stdout.trim(), '');
  } finally {
    removeTree(fixture.root);
  }
});

test('a list of the findings that cannot be read is a bad call (the exit code 2)', () => {
  const fixture = makeFixture();
  try {
    fs.rmSync(path.join(fixture.root, 'docs', 'wave3', 'code-review', 'findings.json'));
    const run = runTool(['--root', fixture.root, '--doc', fixture.sheet]);
    assert.equal(run.status, 2);
  } finally {
    removeTree(fixture.root);
  }
});

test('a sheet of the signature that cannot be read is a bad call (the exit code 2)', () => {
  const fixture = makeFixture();
  try {
    fs.rmSync(path.join(fixture.root, 'docs', 'wave9', 'review', 'signature.json'));
    const run = runTool(['--root', fixture.root, '--doc', fixture.sheet]);
    assert.equal(run.status, 2);
  } finally {
    removeTree(fixture.root);
  }
});

// ============================================================
// ⭐⭐⭐ ④ THE TOOL NEVER WRITES
// ============================================================

test('the tool never writes the tree it reads', () => {
  const fixture = makeFixture();
  try {
    const before = digestOf(fixture.root);
    const run = runTool(['--root', fixture.root, '--doc', fixture.sheet]);
    assert.equal(run.status, 0);
    const after = digestOf(fixture.root);
    assert.equal(after, before, 'the tool changed the tree it reads');
  } finally {
    removeTree(fixture.root);
  }
});

// ============================================================
// ⭐⭐⭐ ⑤ NO DATABASE AND NO SOCKET
// ============================================================

test('the tool reads no database and opens no socket', () => {
  const source = fs.readFileSync(TOOL, 'utf8');
  for (const forbidden of [
    /from\s+['"]pg['"]/,
    /import\(['"]pg['"]\)/,
    /\bnet\.connect\s*\(/,
    /\bfetch\s*\(/,
    /https?\.request\s*\(/,
    /spawnSync\s*\(/,
  ]) {
    assert.equal(forbidden.test(source), false, `the tool carries ${forbidden}`);
  }
});

// ============================================================
// ⭐⭐⭐ ⑥ THE ROOT IS FOUND BY ITSELF
// ============================================================

test('the tool finds the root of the repository by itself', () => {
  const found = findRepositoryRoot(path.dirname(TOOL));
  assert.ok(found, 'the root of the repository was not found');
  assert.equal(
    fs.existsSync(path.join(found, 'docs', 'wave3', 'code-review', 'findings.json')),
    true,
  );
});

test('the check of the sheet is pure — it takes the text and it returns the defects', () => {
  const findings = parseFindings(FAKE_LIST);
  const signature = fakeSignature(findings, ['accepted', 'accepted', 'accepted']);
  const sheet = fakeSheet(FAKE_IDS, signature.signature);
  const clean = checkSignoffSheet(sheet, findings, signature, signature.list_fingerprint);
  assert.equal(clean.ok, true);
  assert.equal(clean.findings, 3);
  assert.deepEqual(clean.defects, []);
  assert.equal(formatReport(clean).includes('3 findings'), true);
});
