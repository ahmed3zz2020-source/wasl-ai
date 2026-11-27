// ============================================================
// WASL AI — THE REVIEW LEDGER IS TESTED (pf-24)
// ------------------------------------------------------------
// ⭐⭐⭐ WHY THIS FILE EXISTS
//   The ledger is the sheet that closes `pf-24` ⇒ ⭐⭐⭐ and a sheet
//   ⭐⭐⭐ whose checker never fails proves nothing ⇒ ⭐⭐⭐ so the
//   ⭐⭐⭐ checker is exercised on three ledgers:
//
//     ⭐ (١) THE REAL LEDGER: every evidence of every row is on the
//         disk ⇒ ⭐⭐⭐ the tool exits 0 ⇒ ⭐⭐⭐ and the summary
//         ⭐⭐⭐ counts the rows and the empty columns.
//     ⭐ (٢) A BROKEN LEDGER: one row carries an evidence whose path
//         does not exist ⇒ ⭐⭐⭐ the tool exits 1 and prints the path.
//     ⭐ (٣) A DUPLICATED LEDGER: two rows carry the same id ⇒ ⭐⭐⭐
//         the tool exits 1 and names the id.
//
// ⭐⭐⭐ THE FIXTURES ARE SYNTHETIC
//   The broken ledgers are written in a temporary directory ⇒ ⭐⭐⭐ and
//   ⭐⭐⭐ the tool is exercised through its REAL command line
//   ⭐⭐⭐ (`--root` and `--ledger`) ⇒ ⭐⭐⭐ the test measures the tool
//   ⭐⭐⭐ the way the owner runs it.
//
// ⛔ No file of the real project is written by this file.
// ⛔ No PostgreSQL and no network: the tool reads files only.
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const ROOT = process.env['WASL_REVIEW_ROOT'] ?? path.resolve(import.meta.dirname, '..', '..');
const TOOL = process.env['WASL_REVIEW_TOOL'] ?? path.join(ROOT, 'tools', 'review-ledger.ts');
const LEDGER = process.env['WASL_REVIEW_LEDGER'] ?? path.join(ROOT, 'docs', 'wave6', 'review-ledger', 'REVIEW-LEDGER.json');

interface Run {
  readonly status: number;
  readonly output: string;
}

/** ⭐ The tool, run exactly the way the owner runs it. */
function runTool(args: readonly string[]): Run {
  const command = ['node', '--experimental-strip-types', TOOL, ...args];
  try {
    const output = execFileSync(command[0]!, command.slice(1), {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { status: 0, output };
  } catch (error) {
    const failure = error as { status?: number; stdout?: string; stderr?: string };
    return {
      status: failure.status ?? 1,
      output: `${failure.stdout ?? ''}${failure.stderr ?? ''}`,
    };
  }
}

/** ⭐ A directory that holds the ledgers of the test. */
function scratch(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-review-ledger-'));
}

/** ⭐ One row of the ledger, with the two empty columns. */
function row(id: string, evidencePath: string): Record<string, unknown> {
  return {
    id,
    group: 'G1',
    title: `سطر خردة ${id}`,
    severity: null,
    status_in_source: null,
    source_doc: 'README.md',
    source_line: 1,
    evidence: [{ path: evidencePath, line: 1 }],
    verify: 'افتح الدليل وتأكد أنه موجود',
    reviewer: '',
    verdict: '',
    note: '',
  };
}

/** ⭐ A whole ledger that holds the given rows. */
function ledgerOf(rows: readonly unknown[]): Record<string, unknown> {
  return {
    schema: 'wasl.review-ledger/1',
    ledger: {
      item: 'pf-24',
      title: 'دفتر خردة',
      purpose: 'دفتر خردة للاختبار',
      item_closes_by: 'توقيع',
      verdict_values: ['مقبول', 'مرفوض', 'مؤجَّل'],
      sources: [{ doc: 'README.md', role: 'خردة' }],
    },
    groups: [{ id: 'G1', title: 'مجموعة خردة', source_doc: 'README.md', source_line: 1 }],
    rows,
  };
}

/** ⭐ Write a ledger into the scratch directory and return its path. */
function writeLedger(dir: string, rows: readonly unknown[]): string {
  const file = path.join(dir, 'REVIEW-LEDGER.json');
  fs.writeFileSync(file, `${JSON.stringify(ledgerOf(rows), null, 2)}\n`, 'utf8');
  return file;
}

test('THE REVIEW LEDGER TOOL (pf-24)', async (t) => {
  await t.test('⭐ the tool and the real ledger are on the disk', () => {
    assert.ok(fs.existsSync(TOOL), `the tool is missing: ${TOOL}`);
    assert.ok(
      fs.existsSync(LEDGER),
      `the ledger is missing: ${LEDGER} ⇒ ⭐ set WASL_REVIEW_LEDGER to point at it`,
    );
  });

  await t.test('⭐⭐ (١) the real ledger passes: every evidence is on the disk', () => {
    // ⭐⭐⭐ The exit code is the contract ⇒ ⭐⭐⭐ the real sheet exits 0.
    const result = runTool(['--root', ROOT, '--ledger', LEDGER]);
    assert.equal(result.status, 0, `the tool refused the real ledger: ${result.output}`);
    assert.match(result.output, /REVIEW LEDGER OK/);
    assert.match(result.output, /missing\s+0/);
  });

  await t.test('⭐⭐⭐ the summary of the real ledger counts the rows and the empty columns', () => {
    // ⭐⭐⭐ The summary is read as json ⇒ ⭐⭐⭐ so the numbers are
    // ⭐⭐⭐ the numbers of the tool and not of the test.
    const result = runTool(['--root', ROOT, '--ledger', LEDGER, '--json']);
    assert.equal(result.status, 0, `the tool refused the real ledger: ${result.output}`);
    const report = JSON.parse(result.output) as {
      summary: {
        rows: number;
        groups: number;
        missing_evidence: number;
        rows_without_verdict: number;
        rows_without_reviewer: number;
        fatal: number;
      };
      findings: unknown[];
    };
    assert.ok(report.summary.rows > 0, 'the real ledger carries no row');
    assert.ok(report.summary.groups > 0, 'the real ledger carries no group');
    assert.equal(report.summary.missing_evidence, 0, 'the real ledger carries a missing evidence');
    assert.equal(report.summary.fatal, 0, 'the real ledger carries a defect');
    // ⭐⭐⭐ Every row is unsigned ⇒ ⭐⭐⭐ that is the design of the
    // ⭐⭐⭐ sheet ⇒ ⭐⭐⭐ and it is NOT a failure.
    assert.equal(
      report.summary.rows_without_verdict,
      report.summary.rows,
      'a row of the real ledger carries a verdict ⇒ ⭐ the sheet must be empty',
    );
    assert.equal(
      report.summary.rows_without_reviewer,
      report.summary.rows,
      'a row of the real ledger carries a reviewer ⇒ ⭐ the sheet must be empty',
    );
    // ⭐⭐⭐ A note (a path that git tracks but the work tree did not
    // ⭐⭐⭐ materialize) is not a defect ⇒ ⭐⭐⭐ but a defect is.
    const defects = report.findings.filter((finding) => (finding as { fatal: boolean }).fatal);
    assert.deepEqual(defects, [], `the real ledger carries a defect: ${JSON.stringify(defects)}`);
  });

  await t.test('⭐⭐ (٢) a row whose evidence path does not exist is refused', () => {
    const dir = scratch();
    try {
      const missing = path.join('docs', 'does-not-exist-on-the-disk.ts');
      const ledger = writeLedger(dir, [row('RV-001', missing)]);
      const result = runTool(['--root', dir, '--ledger', ledger]);
      assert.notEqual(result.status, 0, 'the tool accepted a missing evidence path');
      assert.equal(result.status, 1);
      // ⭐⭐⭐ The path is printed ⇒ ⭐⭐⭐ so the reader knows what to open.
      assert.match(result.output, /does-not-exist-on-the-disk\.ts/);
      assert.match(result.output, /evidence_path_missing/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ a ledger with two rows of the same id is refused', () => {
    const dir = scratch();
    try {
      const ledger = writeLedger(dir, [row('RV-001', 'README.md'), row('RV-001', 'README.md')]);
      const result = runTool(['--root', dir, '--ledger', ledger]);
      assert.notEqual(result.status, 0, 'the tool accepted a duplicated id');
      assert.equal(result.status, 1);
      assert.match(result.output, /duplicate_id/);
      assert.match(result.output, /RV-001/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ a clean ledger of the fixture passes', () => {
    const dir = scratch();
    try {
      fs.writeFileSync(path.join(dir, 'README.md'), '# خردة\n', 'utf8');
      const ledger = writeLedger(dir, [row('RV-001', 'README.md')]);
      const result = runTool(['--root', dir, '--ledger', ledger]);
      assert.equal(result.status, 0, `the tool refused a clean ledger: ${result.output}`);
      assert.match(result.output, /REVIEW LEDGER OK/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ a ledger that cannot be read is a bad call (exit 2)', () => {
    const dir = scratch();
    try {
      const ledger = path.join(dir, 'REVIEW-LEDGER.json');
      fs.writeFileSync(ledger, '{ this is not json', 'utf8');
      const result = runTool(['--root', dir, '--ledger', ledger]);
      assert.equal(result.status, 2, `the tool did not refuse a broken file: ${result.output}`);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ the signature sheet is written by the tool itself', () => {
    const dir = scratch();
    try {
      fs.writeFileSync(path.join(dir, 'README.md'), '# خردة\n', 'utf8');
      const ledger = writeLedger(dir, [row('RV-001', 'README.md')]);
      const out = path.join(dir, 'sheet.md');
      const result = runTool(['--root', dir, '--ledger', ledger, '--emit', out]);
      assert.equal(result.status, 0, `the tool refused a clean ledger: ${result.output}`);
      assert.ok(fs.existsSync(out), 'the signature sheet was not written');
      const sheet = fs.readFileSync(out, 'utf8');
      // ⭐⭐⭐ The two columns of the signature are EMPTY ⇒ ⭐⭐⭐ the
      // ⭐⭐⭐ sheet is a sheet to sign and not a sheet already signed.
      const line = sheet
        .split('\n')
        .find((candidate) => candidate.startsWith('|') && candidate.includes('RV-001'));
      assert.ok(line, 'the row of the sheet was not written');
      assert.match(line, /\|\s*\|\s*\|\s*\|$/, 'the row of the sheet carries a signature already');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
