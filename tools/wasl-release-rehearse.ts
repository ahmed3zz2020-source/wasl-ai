// ============================================================
// WASL AI — rehearsal of the release (a dry run, never a release)
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS TOOL IS
//   one command that rehearses a release WITHOUT releasing anything
//   · it runs the pre-release gate the way the release workflow runs it
//   · it checks the preconditions IN ORDER and stops at the first missing
//   · it prints the plan the release WOULD run, every step marked
//   · it exits 1 when a precondition is missing and 0 when all are ready.
// ⛔ WHAT IT NEVER DOES
//   no deploy · no publish · no push · no tag · no write to the repository
//   · every git command it runs is read-only (the list is in the source)
//   · no connection to a database · no network.
// ⛔ A SECRET VALUE IS NEVER PRINTED · the name and yes/no only.
// ⭐ The commands are read from the repository itself
//   · the four audits come from .github/workflows/release-check.yml
//   · the gate comes from docs/production/release-gates.md
//   · the plan comes from docs/release/release-process.md
// ============================================================

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

// ============================================================
// the types
// ============================================================

export type PreconditionId =
  | 'tree-clean'
  | 'head-on-main'
  | 'published-numbers'
  | 'test-count'
  | 'language'
  | 'board'
  | 'production-gate'
  | 'secret';

export type Status = 'ok' | 'fail';

/** ⭐ One command, split the way a process needs it. */
export interface CommandSpec {
  readonly program: string;
  readonly args: readonly string[];
  readonly display: string;
}

/** ⭐ The result of a command. */
export interface ProbeResult {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
}

/**
 * ⭐⭐ The seam of the tool · ⭐ everything the tool does to the world
 *   goes through this interface ⇒ ⇒ ⇒ so the test can inject fakes
 *   and prove that nothing real was touched.
 */
export interface Probe {
  run(command: CommandSpec, cwd: string): ProbeResult;
  env(name: string): string | undefined;
}

/** ⭐ One line of the gate report. */
export interface GateLine {
  readonly title: string;
  readonly reason: string;
  readonly kind: 'environment' | 'other';
}

/** ⭐⭐ The captured result of the pre-release gate. */
export interface GateCapture {
  readonly display: string;
  readonly source: 'doc' | 'constant';
  readonly matchesConstant: boolean;
  readonly code: number;
  readonly ok: number;
  readonly warn: number;
  readonly fail: number;
  readonly failures: readonly GateLine[];
  readonly warnings: readonly GateLine[];
}

/** ⭐ One precondition and its verdict. */
export interface PreconditionResult {
  readonly id: PreconditionId;
  readonly title: string;
  readonly proves: string;
  readonly status: Status;
  readonly detail: string;
  readonly evidence: string;
}

/** ⭐ One step of the plan the release WOULD run. */
export interface PlanStep {
  readonly order: number;
  readonly command: string;
  readonly purpose: string;
  readonly owner: string;
  readonly executed: false;
}

export interface RehearsalOptions {
  readonly repoRoot: string;
  readonly probe: Probe;
  readonly secretName?: string;
  /** ⭐ Stop at the first missing precondition (the default). */
  readonly stopAtFirst?: boolean;
}

export interface RehearsalResult {
  readonly repoRoot: string;
  readonly secretName: string;
  readonly gate: GateCapture;
  readonly preconditions: readonly PreconditionResult[];
  readonly firstFailure: PreconditionId | null;
  readonly ready: boolean;
  readonly exitCode: number;
  readonly plan: readonly PlanStep[];
  readonly workflowCommands: readonly string[];
  readonly ciCommands: readonly string[];
}

// ============================================================
// the constants
// ============================================================

/** ⭐⭐ The secret the full CI waits for · ⭐ the NAME only, never a value. */
export const REQUIRED_SECRET_NAME = 'WASL_CI_POSTGRES_PASSWORD';

/** ⭐⭐ The documented command of the pre-release gate. */
export const GATE_COMMAND_DISPLAY = 'node --experimental-strip-types tools/wasl-production-check.ts';

/** ⭐ The workflow that holds the four audits of the release. */
export const RELEASE_WORKFLOW = path.join('.github', 'workflows', 'release-check.yml');

/** ⭐ The CI line that holds the same four audits. */
export const CI_WORKFLOW = path.join('.github', 'workflows', 'ci.yml');

/** ⭐ The document that holds the one command of the gate. */
export const GATES_DOCUMENT = path.join('docs', 'production', 'release-gates.md');

/**
 * ⭐⭐⭐ The git commands the rehearsal is allowed to run · ⭐ every one
 *   of them READS and none of them writes · ⭐⇒ ⇒ ⇒ `push` and `tag`
 *   are NOT in this list and the tool throws if one ever reaches it.
 */
export const GIT_READONLY_ALLOWLIST: readonly string[] = [
  'status',
  'rev-parse',
  'symbolic-ref',
  'branch',
  'log',
  'describe',
];

/** ⭐ The four audits and the exact command the workflow runs for each. */
export const WORKFLOW_AUDITS: readonly {
  readonly id: PreconditionId;
  readonly display: string;
}[] = [
  { id: 'published-numbers', display: 'python3 tools/published_numbers_audit.py' },
  { id: 'test-count', display: 'python3 tools/test_count_audit.py --docs' },
  { id: 'language', display: 'python3 tools/check-lang.py' },
  { id: 'board', display: 'python3 tools/completion_board.py --check' },
];

/** ⭐ The order of the preconditions · ⭐ the first missing one stops it. */
export const PRECONDITION_ORDER: readonly PreconditionId[] = [
  'tree-clean',
  'head-on-main',
  'published-numbers',
  'test-count',
  'language',
  'board',
  'production-gate',
  'secret',
];

// ============================================================
// the small helpers
// ============================================================

/** ⭐ Split a command line into a program and its arguments. */
export function toCommand(display: string): CommandSpec {
  const parts = display.trim().split(/\s+/).filter((part) => part !== '');
  const program = parts.shift() ?? '';
  return { program, args: parts, display: display.trim() };
}

/** ⭐⭐ The guard of the git commands · ⭐ throws on anything that writes. */
export function assertReadOnlyGit(args: readonly string[]): void {
  const subcommand = args.find((arg) => !arg.startsWith('-')) ?? '';
  if (!GIT_READONLY_ALLOWLIST.includes(subcommand)) {
    throw new Error(
      `the rehearsal refuses a git command that is not read-only: git ${args.join(' ')}`,
    );
  }
}

/** ⭐ A read-only git command · ⭐ the guard runs before the call. */
export function gitCommand(args: readonly string[]): CommandSpec {
  assertReadOnlyGit(args);
  return toCommand(`git ${args.join(' ')}`);
}

/** ⭐ Does this directory look like the repository of WASL AI? */
export function looksLikeRepo(directory: string): boolean {
  return (
    fs.existsSync(path.join(directory, 'package.json')) &&
    fs.existsSync(path.join(directory, 'tools', 'wasl-production-check.ts'))
  );
}

/** ⭐ The repository the rehearsal works on when nobody says otherwise. */
export function resolveDefaultRepoRoot(): string {
  const parent = path.resolve(import.meta.dirname, '..');
  if (looksLikeRepo(parent)) return parent;
  if (looksLikeRepo(process.cwd())) return process.cwd();
  return parent;
}

/**
 * ⭐⭐ The commands of a workflow file · ⭐ the single-line `run:` steps
 *   only ⇒ ⇒ ⇒ the block `run: |` is skipped on purpose.
 */
export function readWorkflowCommands(repoRoot: string, relative: string): readonly string[] {
  let text: string;
  try {
    text = fs.readFileSync(path.join(repoRoot, relative), 'utf8');
  } catch {
    return [];
  }
  const out: string[] = [];
  for (const line of text.split('\n')) {
    const found = /^\s*run:\s+(.+?)\s*$/.exec(line);
    if (!found) continue;
    const value = (found[1] ?? '').trim();
    if (!value.startsWith('python3 ') && !value.startsWith('node ')) continue;
    out.push(value);
  }
  return out;
}

/** ⭐⭐ The command of the gate · ⭐ read from the gates document itself. */
export function resolveGateCommand(repoRoot: string): {
  readonly display: string;
  readonly source: 'doc' | 'constant';
  readonly matchesConstant: boolean;
} {
  let text = '';
  try {
    text = fs.readFileSync(path.join(repoRoot, GATES_DOCUMENT), 'utf8');
  } catch {
    text = '';
  }
  const found = /^\s*(node[^\n]*wasl-production-check\.ts[^\n]*)$/m.exec(text);
  const fromDoc = (found?.[1] ?? '').trim();
  if (fromDoc !== '') {
    return { display: fromDoc, source: 'doc', matchesConstant: fromDoc === GATE_COMMAND_DISPLAY };
  }
  return { display: GATE_COMMAND_DISPLAY, source: 'constant', matchesConstant: true };
}

/** ⭐⭐ The counts of the gate · ⭐ the summary line of the tool wins. */
export function parseGateOutput(stdout: string): {
  readonly ok: number;
  readonly warn: number;
  readonly fail: number;
  readonly failures: readonly GateLine[];
  readonly warnings: readonly GateLine[];
} {
  const failures: GateLine[] = [];
  const warnings: GateLine[] = [];
  let ok = 0;
  let warn = 0;
  let fail = 0;
  for (const raw of stdout.split('\n')) {
    const line = raw.replace(/️/g, '');
    const found = /^\s*(✅|⚠|❌)\s*(.*)$/.exec(line);
    if (!found) continue;
    const icon = found[1] ?? '';
    const parts = (found[2] ?? '').split(' — ');
    const title = (parts[0] ?? '').trim();
    const reason = parts.slice(1).join(' — ').trim();
    if (icon === '✅') {
      ok += 1;
      continue;
    }
    if (icon === '⚠') {
      warn += 1;
      warnings.push({ title, reason, kind: 'other' });
      continue;
    }
    fail += 1;
    failures.push({
      title,
      reason,
      kind: /^[A-Z][A-Z0-9_]*$/.test(title) ? 'environment' : 'other',
    });
  }
  const summary = /(\d+)\s+ok\b[^\d]+(\d+)\s+تحذير\b[^\d]+(\d+)\s+خطأ\b[^\d]+(\d+)/.exec(stdout);
  if (summary) {
    return {
      ok: Number(summary[1]),
      warn: Number(summary[2]),
      fail: Number(summary[3]),
      failures,
      warnings,
    };
  }
  return { ok, warn, fail, failures, warnings };
}

// ============================================================
// the plan
// ============================================================

/**
 * ⭐⭐ The plan the release WOULD run · ⭐ every step is marked as NOT
 *   executed ⇒ ⇒ ⇒ the tool never runs one of them.
 */
export function buildDryRunPlan(): readonly PlanStep[] {
  const steps: PlanStep[] = [
    {
      order: 1,
      command: 'npm test',
      purpose: 'القياس النظيف للقائمة المنشورة كلها على الـSHA المدمج',
      owner: 'المنفّذ',
      executed: false,
    },
    {
      order: 2,
      command: 'npm run e2e',
      purpose: 'الرحلة من طرف إلى طرف',
      owner: 'المنفّذ',
      executed: false,
    },
    {
      order: 3,
      command: 'python3 tools/check-lang.py',
      purpose: 'الحرس الأول · لغة النصوص',
      owner: 'المنفّذ',
      executed: false,
    },
    {
      order: 4,
      command: 'python3 tools/published_numbers_audit.py',
      purpose: 'الحرس الثاني · الأرقام المنشورة',
      owner: 'المنفّذ',
      executed: false,
    },
    {
      order: 5,
      command: 'python3 tools/test_count_audit.py --docs',
      purpose: 'الحرس الثالث · عدّ الاختبارات',
      owner: 'المنفّذ',
      executed: false,
    },
    {
      order: 6,
      command: 'python3 tools/completion_board.py --check',
      purpose: 'الحرس الرابع · لوحة الإنجاز',
      owner: 'المنفّذ',
      executed: false,
    },
    {
      order: 7,
      command: GATE_COMMAND_DISPLAY,
      purpose: 'بوابة ما قبل الإصدار · كل بند إلزامي',
      owner: 'المنفّذ',
      executed: false,
    },
    {
      order: 8,
      command: 'npm run db:backup',
      purpose: 'نسخة احتياطية قبل أي إصدار فيه بيانات',
      owner: 'المنفّذ',
      executed: false,
    },
    {
      order: 9,
      command: 'npm run db:verify',
      purpose: 'التحقّق من النسخة الاحتياطية',
      owner: 'المنفّذ',
      executed: false,
    },
    {
      order: 10,
      command: 'git tag -a R00N <commit> -m "the release R00N"',
      purpose: 'الوسم · إعلان وما يُراجَع · ويبقى بعد التصحيح',
      owner: 'المالك',
      executed: false,
    },
    {
      order: 11,
      command: 'git push origin main',
      purpose: 'دفع الفرع · الإرسال بيد المالك',
      owner: 'المالك',
      executed: false,
    },
    {
      order: 12,
      command: 'git push origin R00N',
      purpose: 'دفع الوسم',
      owner: 'المالك',
      executed: false,
    },
    {
      order: 13,
      command: 'npm publish',
      purpose: 'لا شيء ينشر · الحزمة private · فالأمر بلا أثر',
      owner: 'المالك',
      executed: false,
    },
  ];
  return steps;
}

// ============================================================
// the rehearsal
// ============================================================

/** ⭐⭐ The real probe · ⭐ it only runs what the tool asks for. */
export function createSystemProbe(): Probe {
  return {
    run(command: CommandSpec, cwd: string): ProbeResult {
      const result = spawnSync(command.program, [...command.args], {
        cwd,
        encoding: 'utf8',
      });
      return {
        code: result.status ?? 1,
        stdout: result.stdout ?? '',
        stderr: result.stderr ?? '',
      };
    },
    env(name: string): string | undefined {
      return process.env[name];
    },
  };
}

/** ⭐⭐ The titles of the preconditions and what each one proves. */
export const PRECONDITION_TITLES: Readonly<Record<PreconditionId, { title: string; proves: string }>> = {
  'tree-clean': {
    title: 'الشجرة نظيفة',
    proves: 'أن الإصدار يُنفَّذ من شجرة متتبَّعة بلا تغييرات غير مودعة',
  },
  'head-on-main': {
    title: 'الرأس على main',
    proves: 'أن الإصدار يُوسم من الفرع الذي يتبناه خط الـCI',
  },
  'published-numbers': {
    title: 'الأرقام المنشورة',
    proves: 'أن كل وثيقة تنشر الرقم نفسه بلا اختلاف',
  },
  'test-count': {
    title: 'عدّ الاختبارات',
    proves: 'أن مجموع أقسام القياس يساوي الرقم المنشور',
  },
  language: {
    title: 'حارس اللغة',
    proves: 'أن النصوص العربية خالية من المحارف الغريبة',
  },
  board: {
    title: 'لوحة الإنجاز',
    proves: 'أن اللوحة المنشورة تطابق اللوحة المحسوبة',
  },
  'production-gate': {
    title: 'بوابة ما قبل الإصدار',
    proves: 'أن كل بند إلزامي في البوابة متوفّر · والتحذير لا يسقط الإصدار',
  },
  secret: {
    title: 'سرّ الـCI',
    proves: 'أن الاختبارات الكاملة تشتغل على المستودع البعيد',
  },
};

/** ⭐⭐⭐ THE REHEARSAL · ⭐ it stops at the first missing precondition. */
export function rehearse(options: RehearsalOptions): RehearsalResult {
  const repoRoot = path.resolve(options.repoRoot);
  const probe = options.probe;
  const stopAtFirst = options.stopAtFirst !== false;
  const secretName = options.secretName ?? REQUIRED_SECRET_NAME;
  const workflowCommands = readWorkflowCommands(repoRoot, RELEASE_WORKFLOW);
  const ciCommands = readWorkflowCommands(repoRoot, CI_WORKFLOW);
  const gate = captureGate(repoRoot, probe);
  const preconditions: PreconditionResult[] = [];
  let firstFailure: PreconditionId | null = null;

  const push = (result: PreconditionResult): void => {
    preconditions.push(result);
    if (result.status === 'fail' && firstFailure === null) firstFailure = result.id;
  };

  for (const id of PRECONDITION_ORDER) {
    const result = evaluatePrecondition(id, {
      repoRoot,
      probe,
      secretName,
      workflowCommands,
      gate,
    });
    push(result);
    if (result.status === 'fail' && stopAtFirst) break;
  }

  const ready = firstFailure === null;
  return {
    repoRoot,
    secretName,
    gate,
    preconditions,
    firstFailure,
    ready,
    exitCode: ready ? 0 : 1,
    plan: buildDryRunPlan(),
    workflowCommands,
    ciCommands,
  };
}

interface EvaluateContext {
  readonly repoRoot: string;
  readonly probe: Probe;
  readonly secretName: string;
  readonly workflowCommands: readonly string[];
  readonly gate: GateCapture;
}

/** ⭐⭐ One precondition, evaluated on its own. */
export function evaluatePrecondition(
  id: PreconditionId,
  context: EvaluateContext,
): PreconditionResult {
  const meta = PRECONDITION_TITLES[id];
  const base = { id, title: meta.title, proves: meta.proves };

  if (id === 'tree-clean') {
    const out = context.probe.run(gitCommand(['status', '--porcelain']), context.repoRoot);
    const dirty = out.stdout.split('\n').filter((line) => line.trim() !== '');
    if (out.code === 0 && dirty.length === 0) {
      return { ...base, status: 'ok', detail: 'نظيفة · نشر من شجرة متتبَّعة', evidence: 'git status --porcelain' };
    }
    return {
      ...base,
      status: 'fail',
      detail: `${dirty.length} تغيير غير مودع · لا يُوسم من شجرة متتبَّعة`,
      evidence: 'git status --porcelain',
    };
  }

  if (id === 'head-on-main') {
    const out = context.probe.run(
      gitCommand(['rev-parse', '--abbrev-ref', 'HEAD']),
      context.repoRoot,
    );
    const branch = out.stdout.trim();
    if (out.code === 0 && branch === 'main') {
      return { ...base, status: 'ok', detail: `الفرع الحالي ${branch}`, evidence: 'git rev-parse --abbrev-ref HEAD' };
    }
    return {
      ...base,
      status: 'fail',
      detail: branch === '' ? 'تعذّر قراءة الفرع' : `الفرع الحالي ${branch} · الإصدار يُوسم من main`,
      evidence: 'git rev-parse --abbrev-ref HEAD',
    };
  }

  if (id === 'production-gate') {
    const gate = context.gate;
    if (gate.fail === 0) {
      return {
        ...base,
        status: 'ok',
        detail: `${gate.ok} سليمة · ${gate.warn} تحذير · لا خطأ · التحذير لا يسقط`,
        evidence: gate.display,
      };
    }
    const environments = gate.failures.filter((line) => line.kind === 'environment');
    const others = gate.failures.filter((line) => line.kind !== 'environment');
    const detail =
      environments.length === gate.failures.length
        ? `${gate.fail} خطأ · كلها متغيّرات بيئة ناقصة · وليست خللاً في الكود`
        : `${gate.fail} خطأ · منها ${others.length} ليس متغيّر بيئة`;
    return { ...base, status: 'fail', detail, evidence: gate.display };
  }

  if (id === 'secret') {
    const value = context.probe.env(context.secretName);
    const present = typeof value === 'string' && value.trim() !== '';
    if (present) {
      return {
        ...base,
        status: 'ok',
        detail: `${context.secretName} موجود · القيمة لا تُطبع`,
        evidence: context.secretName,
      };
    }
    return {
      ...base,
      status: 'fail',
      detail: `${context.secretName} غير موجود · الاختبارات الكاملة لا تشتغل على المستودع البعيد`,
      evidence: context.secretName,
    };
  }

  // ⭐ the four audits · ⭐ the command comes from the release workflow.
  const audit = WORKFLOW_AUDITS.find((item) => item.id === id);
  if (!audit) {
    return { ...base, status: 'fail', detail: 'الحرس غير معروف', evidence: '' };
  }
  if (!context.workflowCommands.includes(audit.display)) {
    return {
      ...base,
      status: 'fail',
      detail: `خط الإصدار لا يشغّل ${audit.display} · فالشرط غير مُثبت`,
      evidence: RELEASE_WORKFLOW,
    };
  }
  const out = context.probe.run(toCommand(audit.display), context.repoRoot);
  if (out.code === 0) {
    return { ...base, status: 'ok', detail: 'نجح', evidence: audit.display };
  }
  const tail = (out.stdout + out.stderr).split('\n').filter((line) => line.trim() !== '').slice(-1)[0] ?? '';
  return {
    ...base,
    status: 'fail',
    detail: tail === '' ? 'فشل بلا رسالة' : tail,
    evidence: audit.display,
  };
}

/** ⭐⭐ The gate, run and captured. */
export function captureGate(repoRoot: string, probe: Probe): GateCapture {
  const resolved = resolveGateCommand(repoRoot);
  const out = probe.run(toCommand(resolved.display), repoRoot);
  const parsed = parseGateOutput(out.stdout);
  return {
    display: resolved.display,
    source: resolved.source,
    matchesConstant: resolved.matchesConstant,
    code: out.code,
    ok: parsed.ok,
    warn: parsed.warn,
    fail: parsed.fail,
    failures: parsed.failures,
    warnings: parsed.warnings,
  };
}

// ============================================================
// the report
// ============================================================

/** ⭐⭐ The whole report as text ⇒ ⇒ ⇒ so the test can read it. */
export function formatRehearsal(result: RehearsalResult): string {
  const lines: string[] = [];
  const push = (line = ''): void => {
    lines.push(line);
  };

  push('=== rehearsal of the release · WASL AI ===');
  push(`the repository: ${result.repoRoot}`);
  push('this run never deploys · never publishes · never pushes · never tags · never writes');
  push('');
  push('--- the gate, captured ---');
  push(`the command: ${result.gate.display} (source: ${result.gate.source})`);
  if (!result.gate.matchesConstant) {
    push('the document does not carry the documented command · the difference is reported');
  }
  push(
    `the result: ${result.gate.ok} ok · ${result.gate.warn} warn · ${result.gate.fail} fail · the exit code ${result.gate.code}`,
  );
  for (const line of result.gate.failures) {
    push(`  ❌ ${line.title} — ${line.reason}`);
  }
  push('');

  push('--- the preconditions, in order ---');
  for (const item of result.preconditions) {
    const icon = item.status === 'ok' ? '✅' : '❌';
    push(`${icon} ${item.title} — ${item.detail}`);
    push(`   what it proves: ${item.proves}`);
    push(`   the evidence: ${item.evidence}`);
  }
  push('');

  push('--- the plan the release WOULD run · nothing of it was run ---');
  for (const step of result.plan) {
    push(`${step.order}. ${step.command} — ${step.purpose} — ${step.owner} — NOT EXECUTED`);
  }
  push('');

  push('--- the verdict ---');
  if (result.ready) {
    push('every precondition is ready · the release may go · the signature of the owner is still needed');
  } else {
    push(`the rehearsal stops at ${result.firstFailure ?? 'unknown'} · the release is NOT ready`);
  }
  push(`the exit code: ${result.exitCode}`);
  return lines.join('\n');
}

// ============================================================
// the command line
// ============================================================

/** ⭐⭐ The usage of the tool. */
export function usage(): string {
  return [
    'the rehearsal of the release · it never deploys, publishes, pushes or tags',
    '',
    'usage:',
    '  node --experimental-strip-types tools/wasl-release-rehearse.ts [--repo <path>] [--all]',
    '',
    '  --repo <path>    the repository to rehearse (the default is the one of this file)',
    '  --all            checks every precondition instead of stopping at the first missing one',
    '  --secret-name <name>  the name of the secret that must be present (the name only)',
  ].join('\n');
}

/** ⭐⭐ The arguments of the command line. */
export function parseArgs(argv: readonly string[]): {
  readonly repoRoot: string | null;
  readonly all: boolean;
  readonly secretName: string | null;
  readonly help: boolean;
} {
  let repoRoot: string | null = null;
  let all = false;
  let secretName: string | null = null;
  let help = false;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index] ?? '';
    if (arg === '--repo') {
      repoRoot = argv[index + 1] ?? null;
      index += 1;
      continue;
    }
    if (arg === '--all') {
      all = true;
      continue;
    }
    if (arg === '--secret-name') {
      secretName = argv[index + 1] ?? null;
      index += 1;
      continue;
    }
    if (arg === '--help' || arg === '-h') {
      help = true;
      continue;
    }
  }
  return { repoRoot, all, secretName, help };
}

const isMain = (() => {
  try {
    return (process.argv[1] ?? '').includes('wasl-release-rehearse');
  } catch {
    return false;
  }
})();

if (isMain) {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    process.stdout.write(`${usage()}\n`);
  } else {
    const repoRoot = args.repoRoot === null ? resolveDefaultRepoRoot() : path.resolve(args.repoRoot);
    const result = rehearse({
      repoRoot,
      probe: createSystemProbe(),
      secretName: args.secretName ?? REQUIRED_SECRET_NAME,
      stopAtFirst: !args.all,
    });
    process.stdout.write(`${formatRehearsal(result)}\n`);
    process.exitCode = result.exitCode;
  }
}
