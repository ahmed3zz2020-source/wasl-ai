// ============================================================
// WASL AI — wave 6 / w6-6 — the plan of the atomicity
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE DOES
//   It reads the tree of the repository and it writes the machine
//   readable plan of the atomicity
//   (`docs/wave6/atomicity/ATOMICITY-PLAN.json`).
//
// ⭐⭐⭐ THE TWO KINDS OF CASES
//   ① `guard` — the cases of `tools/atomicity-guard.ts`: a function
//      that writes two statements or more and that is NOT inside one
//      unit of work. The verdict of these cases is `violation`.
//   ② `boundary` — the cases that the guard CANNOT see: an event of
//      the audit that is written in ANOTHER transaction than the write
//      it records. The write is atomic (it is inside its unit of
//      work) ⇒ ⇒ ⇒ but the event and the write are not ⇒ ⇒ ⇒ so a
//      throw between them leaves the write without its trace.
//
// ⭐⭐⭐ THE BOUNDARY IS MEASURED, NOT GUESSED
//   The tool finds EVERY call of the audit inside `server/` and it
//   compares it with the bodies of the callbacks of the transactions
//   ⇒ ⇒ ⇒ an audit that is outside every callback ⇒ ⇒ ⇒ and whose
//   method holds a write ⇒ ⇒ ⇒ is a boundary case.
//
// ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT
//   0 = the plan is written · 1 = the plan could not be written
//       (a path that does not exist) · 2 = a bad call.
//
// ⛔ It reads the tree and it writes ONLY the file of the plan.
// ⛔ It never opens a database and it never opens a network.
// ============================================================

import fs from 'node:fs';
import nodePath from 'node:path';

import {
  SCANNED_FOLDERS,
  lineOf,
  scanRoot,
  scopesOf,
  tokenize,
  uowCallbackRanges,
  type AtomicityVerdict,
  type GuardReport,
} from './atomicity-guard.ts';

/**
 * ⭐⭐ Is this file the one that was asked for on the command line?
 *   The two paths are compared AFTER their real path ⇒ ⇒ ⇒ the tool
 *   answers the same when it is called through a symbolic link.
 */
function isMainModule(): boolean {
  const entry = process.argv[1];
  if (entry === undefined) return false;
  try {
    return fs.realpathSync(entry) === fs.realpathSync(import.meta.filename);
  } catch {
    return false;
  }
}

// ------------------------------------------------------------ the model

/** ⭐⭐ One case of the plan (a line · a function · a count · a verdict · a fix). */
export interface PlanCase {
  /** ⭐⭐ The kind of the case (`guard` or `boundary`). */
  readonly source: 'guard' | 'boundary';
  /** ⭐⭐ The file, relative to the root. */
  readonly file: string;
  /** ⭐⭐ The line of the function (1-based). */
  readonly line: number;
  /** ⭐⭐ The name of the function. */
  readonly function: string;
  /** ⭐⭐ The number of the statements that write. */
  readonly writes: number;
  /** ⭐⭐ The verdict. */
  readonly verdict: AtomicityVerdict | 'split-transaction';
  /** ⭐⭐ One sentence that says why the verdict is what it is. */
  readonly reason: string;
  /** ⭐⭐ The smallest fix that closes the case. */
  readonly fix: string;
  /** ⭐⭐ The operation that the case records (the boundary cases). */
  readonly operation?: string;
}

/** ⭐⭐ The whole plan (the machine readable form). */
export interface AtomicityPlan {
  /** ⭐⭐ The tool that wrote the plan. */
  readonly generatedBy: string;
  /** ⭐⭐ The root that was read. */
  readonly root: string;
  /** ⭐⭐ The folders that were read. */
  readonly folders: readonly string[];
  /** ⭐⭐ The numbers of the guard. */
  readonly guard: {
    readonly files: number;
    readonly functions: number;
    readonly writes: number;
    readonly violations: number;
    readonly byVerdict: Readonly<Record<AtomicityVerdict, number>>;
  };
  /** ⭐⭐ The cases, the ones of the guard first. */
  readonly cases: readonly PlanCase[];
  /** ⭐⭐ The number of the cases per verdict. */
  readonly byVerdict: Readonly<Record<string, number>>;
}

// ------------------------------------------------------------ the fix

/** ⭐⭐ The smallest fix of one case of the guard. */
function fixOf(verdict: AtomicityVerdict, functionName: string): string {
  if (verdict === 'violation') {
    return `take a UnitOfWork as a parameter, or open UnitOfWork.run around the body of \`${functionName}\`.`;
  }
  if (verdict === 'atomic') {
    return `none needed — the statements of \`${functionName}\` already share one unit of work.`;
  }
  if (verdict === 'single') {
    return `none needed — one statement is one transaction in PostgreSQL.`;
  }
  return `none needed — the function writes nothing.`;
}

// ------------------------------------------------------------ the boundary

/** ⭐⭐ The calls of a method of the file (`this.#audit(…)`). */
function auditCalls(text: string): { offset: number; result: string; operation: string }[] {
  const tokens = tokenize(text);
  const calls: { offset: number; result: string; operation: string }[] = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]!;
    if (token.type !== 'name' || token.value !== 'this') continue;
    if (tokens[index + 1]?.value !== '.') continue;
    const method = tokens[index + 2];
    if (method === undefined || method.type !== 'name') continue;
    if (!/audit/i.test(method.value)) continue;
    const open = index + 3;
    if (tokens[open]?.value !== '(') continue;
    // ⭐⭐ The arguments of the call, one group per argument.
    let depth = 0;
    const args: { type: string; value: string }[][] = [];
    let current: { type: string; value: string }[] = [];
    for (let cursor = open; cursor < tokens.length; cursor += 1) {
      const item = tokens[cursor]!;
      if (item.type === 'punct') {
        if (['(', '[', '{'].includes(item.value)) {
          depth += 1;
          if (depth > 1 && current.length > 0) current.push({ type: item.type, value: item.value });
          continue;
        }
        if ([')', ']', '}'].includes(item.value)) {
          depth -= 1;
          if (depth === 0) {
            if (current.length > 0) args.push(current);
            break;
          }
          continue;
        }
        if (item.value === ',' && depth === 1) {
          args.push(current);
          current = [];
          continue;
        }
      }
      current.push({ type: item.type, value: item.value });
    }
    // ⭐⭐ The result of the event is the argument that holds
    // ⭐⭐ `allowed` or `denied` ⇒ ⇒ ⇒ and the operation is the string
    // ⭐⭐ that comes right before it ⇒ ⇒ ⇒ (the shape of the call
    // ⭐⭐ does not have to be the same in every file).
    const resultIndex = args.findIndex(
      (argument) => argument.length === 1 && argument[0]!.type === 'str' && ['allowed', 'denied'].includes(argument[0]!.value),
    );
    if (resultIndex < 0) continue;
    let operation = '(a variable)';
    for (let cursor = resultIndex - 1; cursor >= 0; cursor -= 1) {
      const argument = args[cursor]!;
      if (argument.length === 1 && argument[0]!.type === 'str') {
        operation = argument[0]!.value;
        break;
      }
    }
    calls.push({
      offset: token.start,
      result: args[resultIndex]![0]!.value,
      operation,
    });
  }
  return calls;
}

/** ⭐⭐ The names of the functions that write (the guard is the source of the truth). */
function writingNames(report: GuardReport): ReadonlyMap<string, number> {
  const names = new Map<string, number>();
  for (const site of report.sites) {
    if (site.writes === 0) continue;
    // ⭐⭐ Only the names that a call can carry (an arrow that has no
    // ⭐⭐ name of its own is not a name that the code calls).
    if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(site.function)) continue;
    names.set(site.function, Math.max(names.get(site.function) ?? 0, site.writes));
  }
  return names;
}

/**
 * ⭐⭐⭐ THE BOUNDARY CASES
 *   An audit that records a write (`allowed`) and that sits OUTSIDE
 *   every callback of a transaction ⇒ ⇒ ⇒ the event and the write it
 *   records do not commit together.
 */
function boundaryCases(root: string, report: GuardReport): PlanCase[] {
  const writers = writingNames(report);
  const cases: PlanCase[] = [];
  const files = [...new Set(report.sites.filter((site) => site.writes > 0).map((site) => site.file))].sort();
  for (const file of files) {
    const absolute = nodePath.join(root, file);
    if (!fs.existsSync(absolute)) continue;
    const text = fs.readFileSync(absolute, 'utf8');
    const ranges = uowCallbackRanges(text);
    const scopes = scopesOf(text);
    for (const call of auditCalls(text)) {
      if (call.result !== 'allowed') continue;
      const inside = ranges.some((range) => range.start <= call.offset && call.offset <= range.end);
      if (inside) continue;
      // ⭐⭐ The method that holds the audit must hold a write.
      const scope = scopes.find((item) => item.start <= call.offset && call.offset <= item.end);
      if (scope === undefined) continue;
      const methodText = text.slice(scope.start, scope.end);
      // ⭐⭐⭐ The writes of the method: the statements that are in it
      // ⭐⭐⭐ and the calls to the functions that write (each call
      // ⭐⭐⭐ carries the number of the statements of that function).
      let writes = scope.writes;
      for (const [name, count] of writers) {
        const calls = methodText.match(new RegExp(`\\b${name}\\s*\\(`, 'g'));
        if (calls !== null) writes += calls.length * count;
      }
      if (writes === 0) continue;
      cases.push({
        source: 'boundary',
        file,
        line: lineOf(text, call.offset),
        function: scope.name,
        writes,
        verdict: 'split-transaction',
        operation: call.operation,
        reason: `the event \`${call.operation}\` is written in another transaction than the write it records.`,
        fix: 'write the event through the unit of work of the write (`#auditIn`) ⇒ the event and the write commit together.',
      });
    }
  }
  return cases.sort((left, right) => left.file.localeCompare(right.file) || left.line - right.line);
}

// ------------------------------------------------------------ the plan

/** ⭐⭐ Build the plan of a root. */
export function buildPlan(root: string, folders: readonly string[] = SCANNED_FOLDERS): AtomicityPlan {
  const report = scanRoot(root, folders);
  const cases: PlanCase[] = report.sites.map((site) => ({
    source: 'guard',
    file: site.file,
    line: site.line,
    function: site.function,
    writes: site.writes,
    verdict: site.verdict,
    reason: site.reason,
    fix: fixOf(site.verdict, site.function),
  }));
  for (const item of boundaryCases(root, report)) cases.push(item);

  const byVerdict: Record<string, number> = {};
  for (const item of cases) byVerdict[item.verdict] = (byVerdict[item.verdict] ?? 0) + 1;

  return {
    generatedBy: 'tools/atomicity-plan.ts',
    // WAVE 15: the plan is published in a public repository ⇒ the root
    //   of the tree is written relative ('.') and never as the absolute
    //   path of the machine that generated it (the same rule the map of
    //   the assets follows since wave 15).
    root: '.',
    folders: [...folders],
    guard: {
      files: report.files,
      functions: report.functions,
      writes: report.writes,
      violations: report.violations,
      byVerdict: report.byVerdict,
    },
    cases,
    byVerdict,
  };
}

// ------------------------------------------------------------ the command

/** ⭐⭐ Run the tool as a command and return the exit code. */
export function runPlan(argv: readonly string[]): number {
  let root = process.cwd();
  let out = nodePath.join(root, 'docs', 'wave6', 'atomicity', 'ATOMICITY-PLAN.json');
  let folders: string[] = [...SCANNED_FOLDERS];
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]!;
    if (argument === '--root') {
      const value = argv[index + 1];
      if (value === undefined) {
        process.stderr.write('atomicity-plan: --root needs a directory\n');
        return 2;
      }
      root = nodePath.resolve(process.cwd(), value);
      index += 1;
      continue;
    }
    if (argument === '--out') {
      const value = argv[index + 1];
      if (value === undefined) {
        process.stderr.write('atomicity-plan: --out needs a file\n');
        return 2;
      }
      out = nodePath.resolve(process.cwd(), value);
      index += 1;
      continue;
    }
    if (argument === '--folders') {
      const value = argv[index + 1];
      if (value === undefined) {
        process.stderr.write('atomicity-plan: --folders needs a list\n');
        return 2;
      }
      folders = value.split(',').map((item) => item.trim()).filter((item) => item.length > 0);
      index += 1;
      continue;
    }
    if (argument === '--help' || argument === '-h') {
      process.stdout.write('usage: atomicity-plan [--root <dir>] [--out <file>] [--folders a,b]\n');
      return 0;
    }
    process.stderr.write(`atomicity-plan: unknown argument \`${argument}\`\n`);
    return 2;
  }
  if (!fs.existsSync(root)) {
    process.stderr.write(`atomicity-plan: the path \`${root}\` does not exist\n`);
    return 2;
  }
  const plan = buildPlan(root, folders);
  fs.mkdirSync(nodePath.dirname(out), { recursive: true });
  fs.writeFileSync(out, `${JSON.stringify(plan, null, 2)}\n`, 'utf8');
  process.stdout.write(`atomicity-plan · ${plan.cases.length} cases · the plan is written: ${out}\n`);
  return 0;
}

if (isMainModule()) {
  process.exitCode = runPlan(process.argv.slice(2));
}
