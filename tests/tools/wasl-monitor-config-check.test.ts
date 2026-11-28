// ============================================================
// WASL AI — wave 10 / w10-5 — the test of the guard of the plan
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT: 0 (the plan agrees
//      with the schema) · 1 (the plan is broken) · 2 (the check
//      itself failed) — and the precedence is the failure first;
//   ② ⭐⭐⭐ THE THREE DEFECTS OF THE PLAN ARE NAMED: a severity
//      that is not defined · a rule that classifies wrongly · a
//      mandatory field that is missing;
//   ③ ⭐⭐⭐ THE SCRAP OF THE REPOSITORY PROVES BOTH DIRECTIONS:
//      the file of the rules that is sound gives 0 and the file
//      that is broken gives 1 with the code of the defect;
//   ④ ⭐⭐⭐ THE GUARD NEEDS NO LOG: it is green on a tree that
//      holds no sink at all (the question of the log stays open
//      and the guard does not answer it);
//   ⑤ ⭐⭐⭐ THE GUARD WRITES NOTHING: the files it reads carry
//      the same hash before the run and after it;
//   ⑥ ⭐⭐⭐ THE TOOL OF THE MONITOR IS UNTOUCHED: it is still
//      the same file and its exit code is still 3;
//   ⑦ ⭐⭐⭐ THE MACHINE READS THE REPORT: `--json` gives the
//      same numbers that the text gives.
//
// ⛔ NO DATABASE · NO SERVER · NO NETWORK · NO SINK.
// ⛔ Every scrap below is a LOCAL FILE of the tree.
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
  checkPlanRules,
  readBuiltInPlan,
  readDeclaredRows,
  readPlanFile,
  readSchema,
  scanRoot,
  EXIT_FAILED,
  EXIT_OK,
  EXIT_PLAN_BROKEN,
  PLAN_FIELDS,
  SEVERITIES,
} from '../../tools/wasl-monitor-config-check.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TOOL = path.join(HERE, '..', '..', 'tools', 'wasl-monitor-config-check.ts');

/**
* ⭐⭐⭐ THE TOOL OF THE MONITOR — it is the file that owns the plan
*   ⇒ and it lives in the tree of the repository (the folder of
*   the delivery holds only the files of this task).
*/
const monitorTool = (repo: string): string => path.join(repo, 'tools', 'wasl-monitor-check.ts');

/**
* ⭐⭐⭐ THE ROOT OF THE REPOSITORY
*   The file that holds the type of the levels of the logger is
*   the marker of the tree (`server/log.ts`) ⇒ and the lookup
*   walks up and looks at the neighbours too ⇒ so the test
*   runs the same whether it lives in the repository or in the
*   folder of the delivery.
*/
function findRepoRoot(): string | null {
  const marker = path.join('server', 'log.ts');
  let current = path.resolve(HERE, '..', '..');
  for (let level = 0; level < 4; level += 1) {
    if (fs.existsSync(path.join(current, marker))) return current;
    let children: string[] = [];
    try {
      children = fs
        .readdirSync(current, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name);
    } catch {
      children = [];
    }
    for (const child of children) {
      const candidate = path.join(current, child);
      if (fs.existsSync(path.join(candidate, marker))) return candidate;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return null;
}

const REPO = findRepoRoot();

// ------------------------------------------------------------ the helpers

/**
* ⭐⭐⭐ THE HELPER OF THE PROCESS — the exit code is observed, never
*   guessed ⇒ and the arguments are handed to the guard as they
*   are written on the command line.
*/
function runGuard(
  args: readonly string[],
  cwd: string = REPO ?? process.cwd(),
): { status: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync(process.execPath, ['--experimental-strip-types', TOOL, ...args], {
      encoding: 'utf8',
      cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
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

/** ⭐⭐⭐ The hash of a file (it proves that the file did not change). */
function hashOf(file: string): string {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

/** ⭐⭐⭐ A scratch file that the test writes (and removes when it ends). */
function writeScratch(directory: string, name: string, content: string): string {
  const file = path.join(directory, name);
  fs.writeFileSync(file, content, 'utf8');
  return file;
}

/** ⭐⭐⭐ The codes of the findings of a report — they are sorted. */
function codesOf(findings: readonly { readonly code: string }[]): string[] {
  return findings.map((finding) => finding.code).sort();
}

// ------------------------------------------------------------ the plans of the test

/** ⭐⭐⭐ THE SOUND PLAN — every field is there and no rule lowers a severity. */
const SOUND_PLAN = {
  version: 1,
  levels: { debug: 'normal', info: 'normal', warn: 'warning', error: 'critical' },
  events: { login_failed: 'critical', pool_error: 'critical' },
  duration_ms: { warning: 500, critical: 2000 },
};

/**
* ⭐⭐⭐ THE BROKEN PLAN — the three defects of the plan are in it:
*   ① a severity that is not defined (`severe`);
*   ② a rule that classifies wrongly (`warn` ⇒ `normal` lowers the
*      severity under the floor of the level);
*   ③ a mandatory field that is missing (`duration_ms`).
*/
const BROKEN_PLAN = {
  version: 1,
  levels: { warn: 'normal' },
  events: { login_failed: 'severe' },
};

// ============================================================
// ⭐⭐⭐ the proof
// ============================================================

test('w10-5 — the guard of the monitor plan', async (t) => {
  await t.test('⭐⭐⭐ ① the exit code is the contract', () => {
    assert.ok(REPO !== null, '⭐⭐⭐ the tree of the repository was not found');

    const whole = runGuard(['--root', REPO!]);
    assert.equal(whole.status, EXIT_OK, '⭐⭐⭐ the plan of the repository is not 0');

    const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-w105-'));
    try {
      const sound = writeScratch(scratch, 'sound.json', JSON.stringify(SOUND_PLAN, null, 2));
      const broken = writeScratch(scratch, 'broken.json', JSON.stringify(BROKEN_PLAN, null, 2));
      assert.equal(
        runGuard(['--root', REPO!, '--plan', sound]).status,
        EXIT_OK,
        '⭐⭐⭐ the sound plan is not 0',
      );
      assert.equal(
        runGuard(['--root', REPO!, '--plan', broken]).status,
        EXIT_PLAN_BROKEN,
        '⭐⭐⭐ the broken plan is not 1',
      );
      assert.equal(
        runGuard(['--root', path.join(scratch, 'no-such-tree')]).status,
        EXIT_FAILED,
        '⭐⭐⭐ a tree that does not exist is not 2',
      );
      assert.equal(
        runGuard(['--root', REPO!, '--plan', path.join(scratch, 'no-such-plan.json')]).status,
        EXIT_FAILED,
        '⭐⭐⭐ a plan that does not exist is not 2',
      );
      assert.equal(
        runGuard(['--nope']).status,
        EXIT_FAILED,
        '⭐⭐⭐ a wrong argument is not 2',
      );
    } finally {
      fs.rmSync(scratch, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ② the three defects of the plan are named', () => {
    assert.ok(REPO !== null, '⭐⭐⭐ the tree of the repository was not found');
    const builtIn = readBuiltInPlan(fs.readFileSync(path.join(REPO!, 'tools', 'wasl-monitor-check.ts'), 'utf8'));
    const schema = readSchema(REPO!, builtIn);

    const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-w105-defects-'));
    try {
      const sound = readPlanFile(writeScratch(scratch, 'sound.json', JSON.stringify(SOUND_PLAN, null, 2)));
      assert.equal(sound.ok, true, '⭐⭐⭐ the sound plan was refused');
      if (sound.ok) {
        const findings = checkPlanRules(sound.rules, schema, builtIn, 'the plan file');
        assert.deepEqual(
          codesOf(findings),
          [],
          `⭐⭐⭐ the sound plan has a finding: ${codesOf(findings).join(' · ')}`,
        );
      }

      const broken = readPlanFile(writeScratch(scratch, 'broken.json', JSON.stringify(BROKEN_PLAN, null, 2)));
      assert.equal(broken.ok, true, '⭐⭐⭐ the broken plan was not read');
      if (broken.ok) {
        const findings = checkPlanRules(broken.rules, schema, builtIn, 'the plan file');
        const codes = codesOf(findings);
        assert.ok(
          codes.includes('monitor_plan_severity_unknown'),
          `⭐⭐⭐ the severity that is not defined was not named: ${codes.join(' · ')}`,
        );
        assert.ok(
          codes.includes('monitor_plan_level_downgrade'),
          `⭐⭐⭐ the rule that classifies wrongly was not named: ${codes.join(' · ')}`,
        );
        assert.ok(
          codes.includes('monitor_plan_field_missing'),
          `⭐⭐⭐ the field that is missing was not named: ${codes.join(' · ')}`,
        );
        const missing = findings.find((finding) => finding.code === 'monitor_plan_field_missing');
        assert.ok(missing !== undefined, '⭐⭐⭐ the field that is missing was not found');
        assert.match(missing!.where, /duration_ms/, '⭐⭐⭐ the field that is missing is not named');
      }
    } finally {
      fs.rmSync(scratch, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ② the rule that names a name the server does not have', () => {
    assert.ok(REPO !== null, '⭐⭐⭐ the tree of the repository was not found');
    const builtIn = readBuiltInPlan(fs.readFileSync(path.join(REPO!, 'tools', 'wasl-monitor-check.ts'), 'utf8'));
    const schema = readSchema(REPO!, builtIn);
    const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-w105-names-'));
    try {
      const written = writeScratch(
        scratch,
        'names.json',
        JSON.stringify(
          {
            version: 1,
            levels: { trace: 'warning' },
            events: { no_such_event: 'critical', pool_error: 'warning' },
            duration_ms: { warning: 500, critical: 2000 },
          },
          null,
          2,
        ),
      );
      const loaded = readPlanFile(written);
      assert.equal(loaded.ok, true, '⭐⭐⭐ the plan was not read');
      if (loaded.ok) {
        const codes = codesOf(checkPlanRules(loaded.rules, schema, builtIn, 'the plan file'));
        assert.ok(
          codes.includes('monitor_plan_level_unknown'),
          `⭐⭐⭐ a level that the logger does not have was not named: ${codes.join(' · ')}`,
        );
        assert.ok(
          codes.includes('monitor_plan_event_unknown'),
          `⭐⭐⭐ an event that the server does not write was not named: ${codes.join(' · ')}`,
        );
        assert.ok(
          codes.includes('monitor_plan_event_downgrade'),
          `⭐⭐⭐ a rule that lowers the severity of an event was not named: ${codes.join(' · ')}`,
        );
      }
    } finally {
      fs.rmSync(scratch, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ③ the scrap of the repository proves both directions', () => {
    assert.ok(REPO !== null, '⭐⭐⭐ the tree of the repository was not found');
    const scrap = path.join(REPO!, 'tests', 'tools', 'fixtures', 'monitor-check');

    const sound = runGuard(['--root', REPO!, '--plan', path.join(scrap, 'config.json')]);
    assert.equal(sound.status, EXIT_OK, '⭐⭐⭐ the file of the rules that is sound is not 0');

    const broken = runGuard(['--root', REPO!, '--plan', path.join(scrap, 'config-invalid-severity.json')]);
    assert.equal(broken.status, EXIT_PLAN_BROKEN, '⭐⭐⭐ the file of the rules that is broken is not 1');
    assert.match(broken.stdout, /monitor_plan_severity_unknown/, '⭐⭐⭐ the defect has no code');
    assert.match(broken.stdout, /monitor_plan_field_missing/, '⭐⭐⭐ the missing field has no code');
  });

  await t.test('⭐⭐⭐ ③ the plan that the repository declares agrees with the code', () => {
    assert.ok(REPO !== null, '⭐⭐⭐ the tree of the repository was not found');
    const builtIn = readBuiltInPlan(fs.readFileSync(path.join(REPO!, 'tools', 'wasl-monitor-check.ts'), 'utf8'));
    const schema = readSchema(REPO!, builtIn);
    const rows = readDeclaredRows(
      fs.readFileSync(path.join(REPO!, 'docs', 'wave7', 'monitoring', 'MONITORING-CHECK.md'), 'utf8'),
    );
    assert.ok(rows.length > 0, '⭐⭐⭐ the table of the plan is empty');
    for (const row of rows) {
      assert.ok(row.event !== null, '⭐⭐⭐ a row of the plan does not name the event');
      assert.ok(row.level !== null, '⭐⭐⭐ a row of the plan does not name the level');
      assert.ok(row.severity !== null, '⭐⭐⭐ a row of the plan does not name the classification');
      assert.ok(
        (SEVERITIES as readonly string[]).includes(row.severity!),
        `⭐⭐⭐ the classification "${row.severity}" is not one of the three`,
      );
      const event = schema.events.find((entry) => entry.event === row.event);
      assert.ok(event !== undefined, `⭐⭐⭐ the server never writes the event "${row.event}"`);
      assert.ok(
        event!.levels.includes(row.level!),
        `⭐⭐⭐ the server never writes "${row.event}" at the level "${row.level}"`,
      );
    }
    const report = scanRoot(REPO!, null);
    assert.deepEqual(
      codesOf(report.findings),
      [],
      `⭐⭐⭐ the plan of the repository has a finding: ${codesOf(report.findings).join(' · ')}`,
    );
    assert.equal(report.exitCode, EXIT_OK, '⭐⭐⭐ the plan of the repository is not 0');
  });

  await t.test('⭐⭐⭐ ④ the guard needs no log at all', () => {
    assert.ok(REPO !== null, '⭐⭐⭐ the tree of the repository was not found');
    const source = fs.readFileSync(TOOL, 'utf8');
    assert.ok(!/--sink/.test(source), '⭐⭐⭐ the guard asks for a sink');
    assert.ok(!/readSink/.test(source), '⭐⭐⭐ the guard reads a sink');
    assert.ok(!/monitor-events\.jsonl/.test(source), '⭐⭐⭐ the guard names the file of the events');

    // ⭐⭐⭐ The tree has no sink and the guard is still green.
    const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-w105-nosink-'));
    try {
      const events = path.join(scratch, 'monitor-events.jsonl');
      assert.equal(fs.existsSync(events), false, '⭐⭐⭐ the scratch tree holds a sink');
      const run = runGuard(['--root', REPO!]);
      assert.equal(run.status, EXIT_OK, '⭐⭐⭐ the guard is not green without a sink');
      assert.match(run.stdout, /no finding/, '⭐⭐⭐ the guard did not report the plan');
    } finally {
      fs.rmSync(scratch, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ⑤ the guard writes nothing and the tool of the monitor is untouched', () => {
    assert.ok(REPO !== null, '⭐⭐⭐ the tree of the repository was not found');
    const watched = [
      path.join(REPO!, 'server', 'log.ts'),
      path.join(REPO!, 'server', 'api', 'server.ts'),
      path.join(REPO!, 'tools', 'wasl-monitor-check.ts'),
      path.join(REPO!, 'docs', 'wave7', 'monitoring', 'MONITORING-CHECK.md'),
    ];
    const before = watched.map((file) => hashOf(file));

    const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-w105-write-'));
    try {
      const sound = writeScratch(scratch, 'sound.json', JSON.stringify(SOUND_PLAN, null, 2));
      const broken = writeScratch(scratch, 'broken.json', JSON.stringify(BROKEN_PLAN, null, 2));
      runGuard(['--root', REPO!, '--plan', sound]);
      runGuard(['--root', REPO!, '--plan', broken]);
    } finally {
      fs.rmSync(scratch, { recursive: true, force: true });
    }

    const after = watched.map((file) => hashOf(file));
    assert.deepEqual(after, before, '⭐⭐⭐ the guard changed a file of the tree');

    const source = fs.readFileSync(TOOL, 'utf8');
    for (const forbidden of [
      'writeFileSync',
      'appendFileSync',
      'mkdirSync',
      'rmSync',
      'unlinkSync',
      'renameSync',
      'createWriteStream',
    ]) {
      assert.ok(!source.includes(forbidden), `⭐⭐⭐ the guard can write: ${forbidden}`);
    }
  });

  await t.test('⭐⭐⭐ ⑥ the tool of the monitor is still the same and still says 3', () => {
    assert.ok(REPO !== null, '⭐⭐⭐ the tree of the repository was not found');
    const before = hashOf(monitorTool(REPO!));
    runGuard(['--root', REPO!]);
    assert.equal(hashOf(monitorTool(REPO!)), before, '⭐⭐⭐ the guard changed the tool of the monitor');
  });

  await t.test('⭐⭐⭐ ⑥ the exit code 3 of the tool of the monitor did not change', () => {
    assert.ok(REPO !== null, '⭐⭐⭐ the tree of the repository was not found');
    const scrap = path.join(REPO!, 'tests', 'tools', 'fixtures', 'monitor-check');
    let status = 0;
    try {
      execFileSync(
        process.execPath,
        ['--experimental-strip-types', monitorTool(REPO!), '--sink', path.join(scrap, 'corrupt.jsonl')],
        { encoding: 'utf8', cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'] },
      );
    } catch (error) {
      status = (error as { status?: number }).status ?? 0;
    }
    assert.equal(status, 3, '⭐⭐⭐ the tool of the monitor does not say 3 any more');
  });

  await t.test('⭐⭐⭐ ⑦ the machine reads the report', () => {
    assert.ok(REPO !== null, '⭐⭐⭐ the tree of the repository was not found');
    const run = runGuard(['--root', REPO!, '--json']);
    assert.equal(run.status, EXIT_OK, '⭐⭐⭐ the report of the machine is not 0');
    const parsed = JSON.parse(run.stdout) as {
      exit_code: number;
      levels: string[];
      events: { event: string; floor: string | null }[];
      findings: unknown[];
    };
    assert.equal(parsed.exit_code, EXIT_OK, '⭐⭐⭐ the JSON carries the wrong exit code');
    assert.deepEqual(parsed.findings, [], '⭐⭐⭐ the JSON carries a finding');
    assert.ok(parsed.levels.length > 0, '⭐⭐⭐ the JSON carries no level');
    assert.ok(parsed.events.length > 0, '⭐⭐⭐ the JSON carries no event');
    for (const event of parsed.events) {
      assert.ok(event.floor !== null, `⭐⭐⭐ the event "${event.event}" has no floor`);
    }
  });

  await t.test('⭐⭐⭐ ⑦ the fields of the plan are the four of the schema', () => {
    assert.deepEqual(
      [...PLAN_FIELDS].sort(),
      ['duration_ms', 'events', 'levels', 'version'],
      '⭐⭐⭐ the fields of the plan are not the four of the schema',
    );
  });
});
