// ============================================================
// WASL AI — the rehearsal of the release (a dry run, never a release)
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ THE ORDER of the preconditions ⇒ ⇒ ⇒ ⇒ the first missing
//      one STOPS the rehearsal ⇒ ⇒ ⇒ ⇒ and the later ones are not
//      even asked for,
//   ② ⭐⭐⭐ A CLEAN AND READY repository ⇒ every precondition is
//      proven ⇒ the exit code is 0,
//   ③ ⭐⭐⭐ A `warn` in the production gate does NOT block the release
//      ⇒ ⇒ ⇒ ⇒ but a `fail` does,
//   ④ ⭐⭐⭐ THE SECRET is checked by NAME only ⇒ ⇒ ⇒ ⇒ the value is
//      never printed anywhere in the report,
//   ⑤ ⭐⭐⭐ THE PLAN is a dry run ⇒ ⇒ ⇒ ⇒ every step is marked NOT
//      EXECUTED ⇒ ⇒ ⇒ ⇒ and the tag and the push live in the plan as
//      text and are never run,
//   ⑥ ⭐⭐⭐ THE REHEARSAL NEVER runs a command that writes, pushes,
//      tags, publishes or deploys.
// ⛔ No database · ⛔ no network · ⛔ no git · ⛔ the repository is
//   never touched ⇒ ⇒ ⇒ ⇒ every probe is a fake and the fixture is
//   a temporary directory.
// ============================================================

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  assertReadOnlyGit,
  buildDryRunPlan,
  formatRehearsal,
  GATE_COMMAND_DISPLAY,
  parseGateOutput,
  PRECONDITION_ORDER,
  readWorkflowCommands,
  rehearse,
  resolveGateCommand,
  WORKFLOW_AUDITS,
  type CommandSpec,
  type Probe,
  type ProbeResult,
} from '../../tools/wasl-release-rehearse.ts';

const TOOL = path.resolve(import.meta.dirname, '..', '..', 'tools', 'wasl-release-rehearse.ts');

// ============================================================
// the fake probe · ⭐⭐ it answers everything and it records
//   every command the tool asked for ⇒ ⇒ ⇒ so the test can prove
//   that the tool asked for nothing dangerous.
// ============================================================

interface FakeOptions {
  readonly dirty?: readonly string[];
  readonly branch?: string;
  readonly gateOutput?: string;
  readonly gateCode?: number;
  readonly failingAudits?: readonly string[];
  readonly auditOutput?: Readonly<Record<string, string>>;
  readonly env?: Readonly<Record<string, string>>;
}

interface Fake {
  readonly probe: Probe;
  readonly ran: CommandSpec[];
}

function fakeProbe(options: FakeOptions = {}): Fake {
  const ran: CommandSpec[] = [];
  const dirty = options.dirty ?? [];
  const probe: Probe = {
    run(command: CommandSpec, _cwd: string): ProbeResult {
      ran.push(command);
      const display = command.display;
      if (display.startsWith('git status')) {
        const stdout = dirty.length === 0 ? '' : `${dirty.join('\n')}\n`;
        return { code: 0, stdout, stderr: '' };
      }
      if (display.startsWith('git rev-parse')) {
        return { code: 0, stdout: `${options.branch ?? 'main'}\n`, stderr: '' };
      }
      if (display === GATE_COMMAND_DISPLAY) {
        return {
          code: options.gateCode ?? 1,
          stdout: options.gateOutput ?? '',
          stderr: '',
        };
      }
      const failing = options.failingAudits ?? [];
      if (failing.includes(display)) {
        return {
          code: 1,
          stdout: options.auditOutput?.[display] ?? 'the audit refused the documents\n',
          stderr: '',
        };
      }
      return { code: 0, stdout: options.auditOutput?.[display] ?? 'AUDIT OK\n', stderr: '' };
    },
    env(name: string): string | undefined {
      return options.env?.[name];
    },
  };
  return { probe, ran };
}

// ============================================================
// the fixture · ⭐⭐ a temporary directory that looks like the
//   repository ⇒ ⇒ ⇒ the workflow file and the gates document
//   are real files that the tool really reads.
// ============================================================

const FIXTURE_WORKFLOW = [
  'name: Release check',
  'jobs:',
  '  audit:',
  '    steps:',
  '      - name: the language guard',
  '        run: python3 tools/check-lang.py',
  '      - name: the published numbers',
  '        run: python3 tools/published_numbers_audit.py',
  '      - name: the count of the tests',
  '        run: python3 tools/test_count_audit.py --docs',
  '      - name: the board of the completion',
  '        run: python3 tools/completion_board.py --check',
  '      - name: the summary',
  '        run: |',
  '          echo "the four audits passed"',
  '',
].join('\n');

const FIXTURE_GATES = [
  '# the gates',
  '',
  '```bash',
  GATE_COMMAND_DISPLAY,
  '```',
  '',
].join('\n');

function fixture(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-rehearse-'));
  fs.mkdirSync(path.join(root, '.github', 'workflows'), { recursive: true });
  fs.mkdirSync(path.join(root, 'docs', 'production'), { recursive: true });
  fs.writeFileSync(
    path.join(root, '.github', 'workflows', 'release-check.yml'),
    FIXTURE_WORKFLOW,
    'utf8',
  );
  fs.writeFileSync(
    path.join(root, 'docs', 'production', 'release-gates.md'),
    FIXTURE_GATES,
    'utf8',
  );
  return root;
}

/** ⭐⭐ The output of the gate, built with the counts it claims. */
function gateOutput(options: {
  readonly ok?: number;
  readonly warn?: number;
  readonly failures?: readonly string[];
}): string {
  const ok = options.ok ?? 2;
  const warn = options.warn ?? 1;
  const failures = options.failures ?? [];
  const lines: string[] = ['① the environment'];
  for (let index = 0; index < ok; index += 1) {
    lines.push(`  ✅ item ${index + 1} — present`);
  }
  for (let index = 0; index < warn; index += 1) {
    lines.push(`  ⚠️ warning ${index + 1} — only a warning`);
  }
  for (const name of failures) {
    lines.push(`  ❌ ${name} — missing · the owner is the owner`);
  }
  lines.push(
    `${ok} ok · ${warn} تحذير · ${failures.length} خطأ · الخروج ${failures.length === 0 ? 0 : 1}`,
  );
  return lines.join('\n');
}

// ============================================================
// the tests
// ============================================================

test('the rehearsal of the release (a dry run, never a release)', async (t) => {
  await t.test('the preconditions are the eight, in the required order', () => {
    assert.deepEqual(PRECONDITION_ORDER, [
      'tree-clean',
      'head-on-main',
      'published-numbers',
      'test-count',
      'language',
      'board',
      'production-gate',
      'secret',
    ]);
  });

  await t.test('a clean and ready repository proves every precondition', () => {
    const root = fixture();
    try {
      const { probe } = fakeProbe({
        gateOutput: gateOutput({ ok: 14, warn: 20, failures: [] }),
        gateCode: 0,
        env: { WASL_CI_POSTGRES_PASSWORD: 'a-value-that-must-never-be-printed' },
      });
      const result = rehearse({ repoRoot: root, probe, stopAtFirst: false });
      assert.equal(result.preconditions.length, 8);
      assert.equal(result.firstFailure, null);
      assert.equal(result.ready, true);
      assert.equal(result.exitCode, 0);
      for (const item of result.preconditions) {
        assert.equal(item.status, 'ok', `${item.id} failed: ${item.detail}`);
      }
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  await t.test('the first missing precondition stops the rehearsal', () => {
    const root = fixture();
    try {
      const { probe, ran } = fakeProbe({
        dirty: [' M docs/COMPLETION-BOARD.md'],
        gateOutput: gateOutput({ ok: 14, warn: 20, failures: [] }),
        gateCode: 0,
      });
      const result = rehearse({ repoRoot: root, probe });
      assert.equal(result.preconditions.length, 1);
      assert.equal(result.preconditions[0]?.id, 'tree-clean');
      assert.equal(result.preconditions[0]?.status, 'fail');
      assert.equal(result.firstFailure, 'tree-clean');
      assert.equal(result.ready, false);
      assert.equal(result.exitCode, 1);
      // ⭐⭐⭐ the later preconditions were never asked for
      const audits = ran.filter((command) => command.program === 'python3');
      assert.deepEqual(audits, [], 'the rehearsal went past the first missing precondition');
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  await t.test('a head that is not on main is refused', () => {
    const root = fixture();
    try {
      const { probe } = fakeProbe({
        branch: 'feature/release',
        gateOutput: gateOutput({ ok: 14, warn: 20, failures: [] }),
        gateCode: 0,
      });
      const result = rehearse({ repoRoot: root, probe });
      assert.equal(result.firstFailure, 'head-on-main');
      assert.equal(result.exitCode, 1);
      const item = result.preconditions.find((entry) => entry.id === 'head-on-main');
      assert.match(item?.detail ?? '', /feature\/release/);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  await t.test('a failing audit is refused and its message is carried', () => {
    const root = fixture();
    try {
      const { probe } = fakeProbe({
        failingAudits: ['python3 tools/published_numbers_audit.py'],
        auditOutput: {
          'python3 tools/published_numbers_audit.py':
            'PUBLISHED NUMBERS AUDIT FAILED\nthe documents disagree\n',
        },
        gateOutput: gateOutput({ ok: 14, warn: 20, failures: [] }),
        gateCode: 0,
      });
      const result = rehearse({ repoRoot: root, probe });
      assert.equal(result.firstFailure, 'published-numbers');
      const item = result.preconditions.find((entry) => entry.id === 'published-numbers');
      assert.match(item?.detail ?? '', /the documents disagree/);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  await t.test('a warn in the gate does not block the release', () => {
    const root = fixture();
    try {
      const { probe } = fakeProbe({
        gateOutput: gateOutput({ ok: 14, warn: 20, failures: [] }),
        gateCode: 0,
      });
      const result = rehearse({ repoRoot: root, probe, stopAtFirst: false });
      const gate = result.preconditions.find((item) => item.id === 'production-gate');
      assert.equal(gate?.status, 'ok');
      assert.match(gate?.detail ?? '', /20/);
      assert.equal(result.gate.warn, 20);
      assert.equal(result.gate.fail, 0);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  await t.test('a fail in the gate blocks the release and the missing variables are named', () => {
    const root = fixture();
    try {
      const { probe } = fakeProbe({
        gateOutput: gateOutput({
          ok: 14,
          warn: 20,
          failures: ['WASL_ENV', 'WASL_PG_HOST'],
        }),
      });
      const result = rehearse({ repoRoot: root, probe, stopAtFirst: false });
      const gate = result.preconditions.find((item) => item.id === 'production-gate');
      assert.equal(gate?.status, 'fail');
      assert.equal(result.gate.fail, 2);
      assert.deepEqual(
        result.gate.failures.map((line) => line.title),
        ['WASL_ENV', 'WASL_PG_HOST'],
      );
      assert.equal(result.gate.failures[0]?.kind, 'environment');
      assert.match(gate?.detail ?? '', /متغيّرات بيئة/);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  await t.test('the secret is checked by name only and the value is never printed', () => {
    const root = fixture();
    try {
      const secret = 'the-value-that-must-never-appear-in-the-report';
      const { probe } = fakeProbe({
        gateOutput: gateOutput({ ok: 14, warn: 20, failures: [] }),
        gateCode: 0,
        env: { WASL_CI_POSTGRES_PASSWORD: secret },
      });
      const result = rehearse({ repoRoot: root, probe, stopAtFirst: false });
      const item = result.preconditions.find((entry) => entry.id === 'secret');
      assert.equal(item?.status, 'ok');
      assert.match(item?.detail ?? '', /WASL_CI_POSTGRES_PASSWORD/);
      const report = formatRehearsal(result);
      assert.ok(!report.includes(secret), 'the report printed the value of the secret');
      assert.match(report, /WASL_CI_POSTGRES_PASSWORD/);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  await t.test('a missing secret blocks the release and the name is still printed', () => {
    const root = fixture();
    try {
      const { probe } = fakeProbe({
        gateOutput: gateOutput({ ok: 14, warn: 20, failures: [] }),
        gateCode: 0,
      });
      const result = rehearse({ repoRoot: root, probe, stopAtFirst: false });
      const item = result.preconditions.find((entry) => entry.id === 'secret');
      assert.equal(item?.status, 'fail');
      assert.match(formatRehearsal(result), /WASL_CI_POSTGRES_PASSWORD/);
      assert.equal(result.exitCode, 1);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  await t.test('the plan is a dry run and every step is marked NOT EXECUTED', () => {
    const root = fixture();
    try {
      const { probe, ran } = fakeProbe({
        gateOutput: gateOutput({ ok: 14, warn: 20, failures: [] }),
        gateCode: 0,
        env: { WASL_CI_POSTGRES_PASSWORD: 'a-value-that-must-never-be-printed' },
      });
      const result = rehearse({ repoRoot: root, probe, stopAtFirst: false });
      const plan = result.plan;
      assert.ok(plan.length >= 10, 'the plan is too short');
      for (const step of plan) {
        assert.equal(step.executed, false, `step ${step.order} claims it was executed`);
      }
      const report = formatRehearsal(result);
      const lines = report.split('\n').filter((line) => /NOT EXECUTED/.test(line));
      assert.equal(lines.length, plan.length);
      assert.match(report, /git tag -a R00N/);
      assert.match(report, /git push origin main/);
      // ⭐⭐⭐ the tag and the push live in the plan as text and were never run
      const ranDisplays = ran.map((command) => command.display);
      for (const display of ranDisplays) {
        assert.ok(!display.includes('git tag'), 'the rehearsal ran a tag');
        assert.ok(!display.includes('git push'), 'the rehearsal ran a push');
      }
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  await t.test('the plan of the tool is the plan of the report', () => {
    const plan = buildDryRunPlan();
    assert.deepEqual(
      plan.map((step) => step.command),
      [
        'npm test',
        'npm run e2e',
        'python3 tools/check-lang.py',
        'python3 tools/published_numbers_audit.py',
        'python3 tools/test_count_audit.py --docs',
        'python3 tools/completion_board.py --check',
        GATE_COMMAND_DISPLAY,
        'npm run db:backup',
        'npm run db:verify',
        'git tag -a R00N <commit> -m "the release R00N"',
        'git push origin main',
        'git push origin R00N',
        'npm publish',
      ],
    );
  });

  await t.test('the rehearsal never runs a command that writes, pushes, tags or publishes', () => {
    const root = fixture();
    try {
      const { probe, ran } = fakeProbe({
        gateOutput: gateOutput({ ok: 14, warn: 20, failures: [] }),
        gateCode: 0,
        env: { WASL_CI_POSTGRES_PASSWORD: 'a-value-that-must-never-be-printed' },
      });
      rehearse({ repoRoot: root, probe, stopAtFirst: false });
      const allowed = new Set(['git', 'python3', 'node']);
      const forbidden = [
        'git push',
        'git tag',
        'npm publish',
        'npm run deploy',
        'git rm',
        'git mv',
        'git reset',
        'git commit',
        'git checkout',
        'git clean',
      ];
      for (const command of ran) {
        assert.ok(allowed.has(command.program), `the program ${command.program} is not allowed`);
        for (const prefix of forbidden) {
          assert.ok(
            !command.display.startsWith(prefix),
            `the rehearsal ran ${command.display}`,
          );
        }
      }
      // ⭐⭐⭐ the only git commands are read-only
      const gitCommands = ran.filter((command) => command.program === 'git');
      for (const command of gitCommands) {
        assert.ok(
          ['status', 'rev-parse'].includes(command.args[0] ?? ''),
          `the rehearsal ran a git command that is not read-only: ${command.display}`,
        );
      }
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  await t.test('a git command that is not read-only is refused by the tool itself', () => {
    assert.throws(() => assertReadOnlyGit(['push', 'origin', 'main']), /read-only/);
    assert.throws(() => assertReadOnlyGit(['tag', '-a', 'R00N']), /read-only/);
    assert.doesNotThrow(() => assertReadOnlyGit(['status', '--porcelain']));
    assert.doesNotThrow(() => assertReadOnlyGit(['rev-parse', '--abbrev-ref', 'HEAD']));
  });

  await t.test('an audit that the workflow does not run is not a proof', () => {
    const root = fixture();
    try {
      // ⭐⭐⭐ the fixture loses the line of the board out of the workflow
      fs.writeFileSync(
        path.join(root, '.github', 'workflows', 'release-check.yml'),
        FIXTURE_WORKFLOW.replace('        run: python3 tools/completion_board.py --check\n', ''),
        'utf8',
      );
      const { probe } = fakeProbe({
        gateOutput: gateOutput({ ok: 14, warn: 20, failures: [] }),
        gateCode: 0,
      });
      const result = rehearse({ repoRoot: root, probe, stopAtFirst: false });
      const board = result.preconditions.find((item) => item.id === 'board');
      assert.equal(board?.status, 'fail');
      assert.match(board?.detail ?? '', /completion_board\.py/);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  await t.test('the commands of the workflow are read from the workflow itself', () => {
    const root = fixture();
    try {
      const commands = readWorkflowCommands(root, path.join('.github', 'workflows', 'release-check.yml'));
      assert.deepEqual(commands, [
        'python3 tools/check-lang.py',
        'python3 tools/published_numbers_audit.py',
        'python3 tools/test_count_audit.py --docs',
        'python3 tools/completion_board.py --check',
      ]);
      // ⭐⭐⭐ every audit of the tool is a command the workflow really runs
      for (const audit of WORKFLOW_AUDITS) {
        assert.ok(commands.includes(audit.display), `the workflow does not run ${audit.display}`);
      }
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  await t.test('the gate command comes from the gates document', () => {
    const root = fixture();
    try {
      const resolved = resolveGateCommand(root);
      assert.equal(resolved.source, 'doc');
      assert.equal(resolved.display, GATE_COMMAND_DISPLAY);
      assert.equal(resolved.matchesConstant, true);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  await t.test('the gate report is read as the tool wrote it', () => {
    const parsed = parseGateOutput(gateOutput({ ok: 14, warn: 20, failures: ['WASL_ENV'] }));
    assert.equal(parsed.ok, 14);
    assert.equal(parsed.warn, 20);
    assert.equal(parsed.fail, 1);
    assert.equal(parsed.failures[0]?.title, 'WASL_ENV');
    assert.equal(parsed.failures[0]?.kind, 'environment');
  });

  await t.test('the source of the tool holds no write call', () => {
    const source = fs.readFileSync(TOOL, 'utf8');
    for (const forbidden of [
      'writeFileSync',
      'appendFileSync',
      'mkdirSync',
      'rmSync',
      'unlinkSync',
      'renameSync',
      'copyFileSync',
      'execSync',
      'createWriteStream',
    ]) {
      assert.ok(!source.includes(forbidden), `the tool calls ${forbidden}`);
    }
    // ⭐⭐⭐ the words `git push` live in the plan as text and nowhere else
    const pushLines = source.split('\n').filter((line) => line.includes('git push'));
    assert.ok(pushLines.length >= 2, 'the plan does not hold the push');
    for (const line of pushLines) {
      assert.match(line, /^\s*command: 'git push origin [A-Za-z0-9]+',$/);
    }
  });
});
