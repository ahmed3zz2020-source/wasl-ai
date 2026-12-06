#!/usr/bin/env node
// ============================================================
// WASL AI — WAVE 6 (w6-7) — the planner and the executor of the
// retention
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS TOOL DOES
//   node --experimental-strip-types tools/retention-plan.ts \
//     --tenant <company> --windows <file of signed windows> [--apply] [--json]
//   node --experimental-strip-types tools/retention-plan.ts --digest <file>
//
// ⭐⭐⭐ THE CONTRACT (the order of the rules is the order of the code)
//   ① THE PLAN IS THE DEFAULT: without `--apply` the tool PRINTS what
//      would be removed (the table · the id · the end of the window ·
//      the size) and it removes NOTHING,
//   ② THE REMOVAL NEEDS `--apply` AND A SIGNED FILE: without the
//      signature of the owner (or without the file) the tool REFUSES
//      and it exits with a code that is not zero,
//   ③ THE FILE OF THE WINDOWS COMES FROM THE CALLER: the tool reads
//      NO file of the repository as the source of a decision ⇒ ⇒ ⇒ and
//      a file that lives inside the repository (outside the ignored
//      `.local/` directory) is REFUSED,
//   ④ THE REMOVAL HAPPENS INSIDE ONE UNIT OF WORK ⇒ ⇒ ⇒ a partial
//      removal is impossible,
//   ⑤ THE EXIT CODES: 0 = the plan was printed · 2 = a refusal ·
//      1 = an unexpected error.
// ⛔ It never removes a row without a signed file of windows, and it
//   never removes a row by accident.
// ============================================================

import fs from 'node:fs';
import path from 'node:path';

import { loadConfig } from '../server/config.ts';
import { createPool, ADMIN_STATEMENT_TIMEOUT_MS } from '../server/db/pool.ts';
import { UnitOfWork } from '../server/db/unit-of-work.ts';
import {
  digestOfWindowsFile,
  emptyRetentionPlan,
  readApprovedWindows,
  runRetention,
  NO_APPROVED_WINDOWS,
  type ApprovedWindows,
  type RetentionOutcome,
  type RetentionPlan,
} from '../server/policy/retention.ts';

/** ⭐⭐ The root of the tree (the folder that holds `package.json`). */
const ROOT = path.resolve(import.meta.dirname, '..');

/** ⭐⭐⭐ The shape of a tenant id (the same one the unit of work uses). */
const TENANT_PATTERN = /^[a-z0-9][a-z0-9_-]{2,63}$/;

export class RetentionToolError extends Error {
  readonly code: string;
  readonly exitCode: number;
  constructor(code: string, message: string, exitCode = 2) {
    super(message);
    this.name = 'RetentionToolError';
    this.code = code;
    this.exitCode = exitCode;
  }
}

export interface RetentionToolOptions {
  readonly tenants: readonly string[];
  readonly windows: string | null;
  readonly apply: boolean;
  readonly json: boolean;
  readonly digest: string | null;
  readonly help: boolean;
}

/** ⭐⭐⭐ READ THE ARGUMENTS (a bad call is a refusal, never a guess). */
export function parseOptions(argv: readonly string[]): RetentionToolOptions {
  const tenants: string[] = [];
  let windows: string | null = null;
  let apply = false;
  let json = false;
  let digest: string | null = null;
  let help = false;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]!;
    const next = (): string => {
      const value = argv[index + 1];
      if (value === undefined) {
        throw new RetentionToolError('argument_missing', `the argument \`${argument}\` needs a value`);
      }
      index += 1;
      return value;
    };
    switch (argument) {
      case '--tenant':
        tenants.push(next());
        break;
      case '--windows':
        windows = next();
        break;
      case '--digest':
        digest = next();
        break;
      case '--apply':
        apply = true;
        break;
      case '--json':
        json = true;
        break;
      case '--help':
      case '-h':
        help = true;
        break;
      default:
        throw new RetentionToolError('argument_unknown', `the argument \`${argument}\` is not known`);
    }
  }
  return { tenants, windows, apply, json, digest, help };
}

const USAGE = [
  'usage:',
  '  retention-plan --tenant <company> [--windows <file>] [--apply] [--json]',
  '  retention-plan --digest <file>',
  '',
  '  --tenant   the company whose expired rows are planned (it can be repeated)',
  '  --windows  the file of the windows that the owner signed (JSON)',
  '  --apply    remove the rows (without it the tool only prints the plan)',
  '  --json     print the result as JSON',
  '  --digest   print the digest of a draft file (it reads no database)',
].join('\n');

/**
 * ⭐⭐⭐ THE FILE OF THE WINDOWS MUST NOT LIVE IN THE REPOSITORY.
 * ⭐⭐⭐ WHY: a decision of the owner that sits in the tree is a decision
 *   ⭐⭐⭐ that anybody with a push can edit ⇒ ⇒ ⇒ and the digest would
 *   ⭐⭐⭐ be recomputed with it ⇒ ⇒ ⇒ the only safe place is outside the
 *   ⭐⭐⭐ tree (or the ignored `.local/` directory of the installation).
 */
export function assertWindowsPathOutsideRepository(file: string, root: string): string {
  const resolved = path.resolve(file);
  const relative = path.relative(root, resolved);
  const inside = relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
  if (!inside) return resolved;
  const localRelative = path.relative(path.join(root, '.local'), resolved);
  const insideLocal =
    localRelative !== '' && !localRelative.startsWith('..') && !path.isAbsolute(localRelative);
  if (insideLocal) return resolved;
  throw new RetentionToolError(
    'windows_file_in_repository',
    'the file of the approved windows must not live in the repository (use the ignored `.local/` directory or a path outside the tree)',
  );
}

/** ⭐⭐⭐ READ THE FILE OF THE WINDOWS (never a file of the repository). */
export function readWindowsFile(file: string, root: string): ApprovedWindows {
  const resolved = assertWindowsPathOutsideRepository(file, root);
  if (!fs.existsSync(resolved)) {
    throw new RetentionToolError('windows_file_missing', `the file \`${resolved}\` does not exist`);
  }
  let raw: unknown;
  try {
    raw = JSON.parse(fs.readFileSync(resolved, 'utf8')) as unknown;
  } catch (error) {
    throw new RetentionToolError(
      'windows_file_unreadable',
      `the file \`${resolved}\` is not a JSON document: ${(error as Error).message}`,
    );
  }
  return readApprovedWindows(raw);
}

/** ⭐⭐ The size in a form that a human reads. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} kB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** ⭐⭐⭐ THE PLAN AS TEXT (nothing was removed). */
export function formatPlan(plan: RetentionPlan): string {
  const lines: string[] = [];
  lines.push(`plan of the retention · tenant ${plan.tenantId} · ${plan.generatedAt}`);
  if (!plan.approved) {
    lines.push(`  REFUSED: ${plan.reason}`);
    lines.push(`  the code of the refusal: ${plan.code}`);
    lines.push('  the plan is empty: nothing would be removed.');
    return lines.join('\n');
  }
  lines.push(`  the windows are signed by ${plan.signedBy} at ${plan.signedAt}`);
  lines.push(`  the digest of the signature: ${plan.signature}`);
  lines.push('  table · rows · bytes');
  for (const [table, count] of Object.entries(plan.counts)) {
    lines.push(`  ${table} · ${count} · ${formatBytes(plan.bytes[table] ?? 0)}`);
  }
  lines.push('  ---- the rows that WOULD be removed (nothing was removed) ----');
  lines.push('  table · id · the window ends at · the age in days · the size');
  for (const row of plan.rows) {
    lines.push(
      `  ${row.table} · ${row.id} · ${row.expiresAt} · ${row.ageDays} · ${formatBytes(row.sizeBytes)}`,
    );
  }
  lines.push(
    `  total: ${plan.totalRows} rows · ${formatBytes(plan.totalBytes)} · the removal was NOT applied`,
  );
  return lines.join('\n');
}

/** ⭐⭐⭐ THE OUTCOME OF A REMOVAL AS TEXT. */
export function formatOutcome(outcome: RetentionOutcome): string {
  const lines: string[] = [];
  lines.push(`the retention was applied · tenant ${outcome.tenantId} · ${outcome.removedAt}`);
  lines.push(`  the windows are signed by ${outcome.signedBy} at ${outcome.signedAt}`);
  lines.push(`  the digest of the signature: ${outcome.signature}`);
  lines.push('  table · rows removed');
  for (const [table, count] of Object.entries(outcome.removed)) {
    lines.push(`  ${table} · ${count}`);
  }
  lines.push(`  total: ${outcome.totalRows} rows removed · ${formatBytes(outcome.totalBytes)}`);
  return lines.join('\n');
}

/** ⭐⭐⭐ THE DIGEST OF A DRAFT FILE (the help of the owner). */
export function runDigest(file: string): string {
  const resolved = path.resolve(file);
  if (!fs.existsSync(resolved)) {
    throw new RetentionToolError('windows_file_missing', `the file \`${resolved}\` does not exist`);
  }
  let raw: unknown;
  try {
    raw = JSON.parse(fs.readFileSync(resolved, 'utf8')) as unknown;
  } catch (error) {
    throw new RetentionToolError(
      'windows_file_unreadable',
      `the file \`${resolved}\` is not a JSON document: ${(error as Error).message}`,
    );
  }
  const digest = digestOfWindowsFile(raw);
  if (digest === null) {
    throw new RetentionToolError(
      'windows_file_unreadable',
      `the file \`${resolved}\` is not a document of windows (it needs the fields \`schema\`, \`signed_by\`, \`signed_at\` and \`windows\`)`,
    );
  }
  return [
    `the digest of the file \`${resolved}\`:`,
    `  ${digest}`,
    '  copy it into the field `signature` of the same file to sign it.',
  ].join('\n');
}

/**
 * ⭐⭐⭐ THE RUN OF THE TOOL.
 * ⭐⭐⭐ It returns the exit code and it writes nothing but the result.
 */
export async function runRetentionTool(argv: readonly string[]): Promise<number> {
  const options = parseOptions(argv);
  if (options.help) {
    process.stdout.write(`${USAGE}\n`);
    return 0;
  }
  if (options.digest !== null) {
    process.stdout.write(`${runDigest(options.digest)}\n`);
    return 0;
  }
  if (options.tenants.length === 0) {
    throw new RetentionToolError('tenant_missing', 'the argument `--tenant` is required');
  }
  for (const tenant of options.tenants) {
    if (!TENANT_PATTERN.test(tenant)) {
      throw new RetentionToolError(
        'tenant_invalid',
        `the tenant \`${tenant}\` is not a valid tenant context`,
      );
    }
  }
  // ⭐⭐⭐ THE FILE OF THE WINDOWS IS READ BEFORE ANY CONNECTION ⇒ ⇒ ⇒
  //   a refusal costs nothing and touches nothing.
  const approved =
    options.windows === null ? NO_APPROVED_WINDOWS : readWindowsFile(options.windows, ROOT);
  if (!approved.approved && options.apply) {
    throw new RetentionToolError(approved.code, approved.reason);
  }
  if (!approved.approved) {
    // ⭐⭐⭐ THE PLAN OF A MAP THAT IS NOT APPROVED ⇒ ⇒ ⇒ it is EMPTY and
    //   ⭐⭐⭐ it costs NO CONNECTION ⇒ ⇒ ⇒ the refusal can be read on a
    //   ⭐⭐⭐ machine without a database.
    for (const tenant of options.tenants) {
      const plan = emptyRetentionPlan(tenant, approved);
      if (options.json) {
        process.stdout.write(`${JSON.stringify(plan, null, 2)}\n`);
        continue;
      }
      process.stdout.write(`${formatPlan(plan)}\n`);
    }
    return 0;
  }
  const config = loadConfig(process.env, ROOT);
  const url = config.ownerDatabaseUrl ?? config.appDatabaseUrl;
  const pool = createPool(url, 2, { statementTimeoutMs: ADMIN_STATEMENT_TIMEOUT_MS });
  pool.on('error', () => undefined);
  try {
    const results = await UnitOfWork.run(
      pool,
      options.tenants[0]!,
      async (uow) => {
        const collected: (RetentionPlan | RetentionOutcome)[] = [];
        for (const tenant of options.tenants) {
          if (tenant !== options.tenants[0]) {
            // ⭐⭐⭐ ONE TRANSACTION FOR EVERY COMPANY: the context of the
            //   ⭐⭐⭐ isolation moves inside the same unit of work ⇒ ⇒ ⇒
            //   ⭐⭐⭐ a partial removal is impossible.
            await uow.query(`select set_config('app.tenant_id', $1, true)`, [tenant]);
          }
          collected.push(
            await runRetention(uow, tenant, approved, { planOnly: !options.apply }),
          );
        }
        return collected;
      },
      // ⭐⭐⭐ THE PLAN READS SEVERAL TABLES THAT MUST AGREE ⇒ ⇒ ⇒ so it
      //   ⭐⭐⭐ takes ONE snapshot (the rule of M-121) ⇒ ⇒ ⇒ and the
      //   ⭐⭐⭐ removal keeps the default (a write keeps `read committed`).
      options.apply ? {} : { isolation: 'repeatable read' as const },
    );
    for (const result of results) {
      if (options.json) {
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
        continue;
      }
      const text = 'approved' in result
        ? formatPlan(result as RetentionPlan)
        : formatOutcome(result as RetentionOutcome);
      process.stdout.write(`${text}\n`);
    }
    return 0;
  } finally {
    await pool.end();
  }
}

/**
 * ⭐⭐⭐ IS THIS FILE THE ONE THE COMMAND CALLED?
 * ⭐⭐⭐ The two paths are compared AFTER the real path of each one
 * ⭐⭐⭐ ⇒ the tool answers even when it is called through a link ⇒
 * ⭐⭐⭐ ⇒ (and a link is a normal way to call a tool) ⇒ ⇒ ⇒ and it
 * ⭐⭐⭐ never answers when it is only imported.
 */
export function isEntryPoint(entry: string | undefined = process.argv[1]): boolean {
  if (entry === undefined) return false;
  try {
    return fs.realpathSync(entry) === fs.realpathSync(import.meta.filename);
  } catch {
    return path.resolve(entry) === path.resolve(import.meta.filename);
  }
}

if (isEntryPoint()) {
  try {
    process.exitCode = await runRetentionTool(process.argv.slice(2));
  } catch (error) {
    const code = error instanceof RetentionToolError ? error.code : 'tool_failed';
    process.stderr.write(`${code}: ${(error as Error).message}\n`);
    process.exitCode = error instanceof RetentionToolError ? error.exitCode : 1;
  }
}
