// ============================================================
// WASL AI — pf-25 — the guard of the licences of the dependencies
// ------------------------------------------------------------
// ⭐⭐⭐ WHY THIS TOOL EXISTS (the rule of the owner):
//   A licence nobody audited is a licence nobody knows. The board
//   item pf-25 ("ترخيص الاعتماديات") stayed OPEN because the
//   licences of the dependencies were never read: nobody could say
//   what a copyleft dependency would do to a closed-source product.
//   This tool makes that audit REPEATABLE and MACHINE-CHECKED:
//   1) it READS the manifest (package.json) and takes the direct
//      dependencies and the direct development dependencies,
//   2) it RESOLVES the licence of every one of them from the
//      installed package (node_modules/<name>/package.json),
//   3) it DECIDES every one of them against the written policy,
//   4) it PRINTS the table of all of them and it EXITS 1 when any
//      one is forbidden or unknown.
// ⭐⭐⭐ THE POINT OF THE "UNKNOWN" VERDICT:
//   A package with NO licence field FAILS. An unreadable licence is
//   never a pass: "we did not find it" is not "it is fine". The
//   same holds for a licence identifier that the policy does not
//   know: it cannot be cleared, so it cannot pass either.
// ⛔ OFFLINE: it reads local files only. It never opens a socket,
//   never calls a registry, never asks anybody for anything.
// ⛔ No new dependency: the Node built-ins only (`node:fs`,
//   `node:path`).
// ⭐ EXIT CODES (a correct exit code is part of the contract):
//   0 => every dependency is allowed,
//   1 => at least one dependency is forbidden or unknown,
//   2 => the manifest could not be read (the check did not run).
// ============================================================

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

/** ⭐⭐⭐ The licences the policy ALLOWS. */
export const ALLOWED_LICENSES: readonly string[] = Object.freeze([
  'MIT',
  'ISC',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'Apache-2.0',
  '0BSD',
  'Unlicense',
  'CC0-1.0',
  'PostgreSQL',
]);

interface Family {
  readonly label: string;
  readonly pattern: RegExp;
}

/**
 * ⭐⭐⭐ The families of licences the policy FORBIDS: the copyleft and
 * the source-available ones that put an obligation on a closed-source
 * product. The match is on the IDENTIFIER, so every variant of a
 * family is caught ("GPL-3.0-only", "GPL-3.0-or-later", "GPLv2"…).
 */
const FORBIDDEN_IDENTIFIERS: readonly Family[] = Object.freeze([
  { label: 'AGPL', pattern: /^(?:AGPL|AFFERO)/i },
  { label: 'LGPL', pattern: /^LGPL/i },
  { label: 'GPL', pattern: /^GPL/i },
  { label: 'SSPL', pattern: /^SSPL/i },
  { label: 'EUPL', pattern: /^EUPL/i },
  { label: 'OSL', pattern: /^OSL/i },
]);

/**
 * ⭐⭐ The same families, caught when the package writes the NAME of
 * the licence instead of its SPDX identifier.
 */
const FORBIDDEN_NAMES: readonly Family[] = Object.freeze([
  { label: 'AGPL', pattern: /gnu\s+affero\s+general\s+public/i },
  { label: 'LGPL', pattern: /gnu\s+lesser\s+general\s+public/i },
  { label: 'GPL', pattern: /gnu\s+general\s+public/i },
  { label: 'SSPL', pattern: /server\s+side\s+public\s+licen[cs]e/i },
  { label: 'EUPL', pattern: /european\s+union\s+public\s+licen[cs]e/i },
  { label: 'OSL', pattern: /open\s+software\s+licen[cs]e/i },
]);

/** ⭐⭐⭐ The three verdicts of the policy. */
export type Verdict = 'allowed' | 'forbidden' | 'unknown';

/** ⭐⭐⭐ The scope of a dependency in the manifest. */
export type Scope = 'dependencies' | 'devDependencies';

/** ⭐⭐⭐ The error of the tool: a code and a human message. */
export class DependencyLicenceError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'DependencyLicenceError';
    this.code = code;
  }
}

/** ⭐⭐⭐ One dependency of the manifest and what the audit found. */
export interface DependencyLicence {
  readonly name: string;
  readonly scope: Scope;
  readonly requested: string;
  /** ⭐ The installed version (null when the package is not installed). */
  readonly version: string | null;
  /** ⭐ The licence that was READ (null when nothing could be read). */
  readonly licence: string | null;
  readonly verdict: Verdict;
  readonly reason: string;
}

/** ⭐⭐⭐ The verdict of the whole audit. */
export interface DependencyAudit {
  readonly root: string;
  readonly manifest_name: string;
  readonly manifest_version: string;
  readonly dependencies: readonly DependencyLicence[];
  readonly counts: {
    readonly total: number;
    readonly allowed: number;
    readonly forbidden: number;
    readonly unknown: number;
  };
  readonly ok: boolean;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * ⭐⭐⭐ Read one licence value: a string, the legacy object form
 * {type, url}, or the legacy array form. The FIRST readable entry
 * wins — never an invented one.
 */
function licenceOf(value: unknown): string | null {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed === '' ? null : trimmed;
  }
  if (Array.isArray(value)) {
    for (const entry of value) {
      const found = licenceOf(entry);
      if (found !== null) return found;
    }
    return null;
  }
  if (isPlainObject(value)) {
    const type = value['type'];
    if (typeof type === 'string' && type.trim() !== '') return type.trim();
    const name = value['name'];
    if (typeof name === 'string' && name.trim() !== '') return name.trim();
  }
  return null;
}

/**
 * ⭐⭐⭐ The licence of a package manifest: the `license` field first,
 * then the SPDX identifier of `licenses`.
 */
export function extractLicence(manifest: Record<string, unknown>): string | null {
  const direct = licenceOf(manifest['license']);
  if (direct !== null) return direct;
  return licenceOf(manifest['licenses']);
}

/**
 * ⭐⭐⭐ DECIDE one licence against the policy.
 *   - a licence of the allow list => allowed,
 *   - a copyleft or source-available licence => forbidden,
 *   - anything else (including a licence that cannot be read) =>
 *     unknown => it FAILS.
 */
export function classifyLicence(raw: string | null): { verdict: Verdict; reason: string } {
  if (raw === null) {
    return {
      verdict: 'unknown',
      reason: 'no licence field in the package manifest (the licence cannot be read)',
    };
  }
  const value = raw.trim();
  if (value === '') {
    return { verdict: 'unknown', reason: 'the licence field is empty' };
  }
  const allowed = ALLOWED_LICENSES.find((id) => id.toLowerCase() === value.toLowerCase());
  if (allowed !== undefined) {
    return { verdict: 'allowed', reason: `on the allow list (${allowed})` };
  }
  for (const family of FORBIDDEN_IDENTIFIERS) {
    if (family.pattern.test(value)) {
      return {
        verdict: 'forbidden',
        reason: `the ${family.label} family is forbidden by the policy`,
      };
    }
  }
  for (const family of FORBIDDEN_NAMES) {
    if (family.pattern.test(value)) {
      return {
        verdict: 'forbidden',
        reason: `the ${family.label} family is forbidden by the policy`,
      };
    }
  }
  return {
    verdict: 'unknown',
    reason: `the licence "${value}" is not on the allow list (it cannot be cleared)`,
  };
}

function readJsonFile(file: string): Record<string, unknown> {
  const raw = fs.readFileSync(file, 'utf8');
  const parsed: unknown = JSON.parse(raw);
  if (!isPlainObject(parsed)) {
    throw new DependencyLicenceError(
      'package_manifest_invalid',
      `package_manifest_invalid: ${file} (the manifest is not an object)`,
    );
  }
  return parsed;
}

/** ⭐⭐⭐ Read the manifest of the repository (dependencies + devDependencies). */
export function readManifest(root: string): {
  readonly name: string;
  readonly version: string;
  readonly dependencies: readonly {
    readonly name: string;
    readonly scope: Scope;
    readonly requested: string;
  }[];
} {
  const file = path.join(root, 'package.json');
  let raw: string;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch {
    throw new DependencyLicenceError('manifest_missing', `manifest_missing: ${file}`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new DependencyLicenceError(
      'manifest_invalid_json',
      `manifest_invalid_json: ${file} (${(error as Error).message})`,
    );
  }
  if (!isPlainObject(parsed)) {
    throw new DependencyLicenceError(
      'manifest_not_an_object',
      `manifest_not_an_object: ${file}`,
    );
  }
  const name = typeof parsed['name'] === 'string' ? parsed['name'] : '(no name)';
  const version = typeof parsed['version'] === 'string' ? parsed['version'] : '(no version)';

  // ⭐⭐⭐ The two maps of the manifest. A package that is in both is
  // ⭐⭐⭐ listed ONCE (the runtime scope wins) — no double counting.
  const seen = new Set<string>();
  const dependencies: {
    readonly name: string;
    readonly scope: Scope;
    readonly requested: string;
  }[] = [];
  for (const scope of ['dependencies', 'devDependencies'] as const) {
    const map = parsed[scope];
    if (map === undefined || map === null) continue;
    if (!isPlainObject(map)) {
      throw new DependencyLicenceError(
        'manifest_scope_invalid',
        `manifest_scope_invalid: ${file} (${scope} is not an object)`,
      );
    }
    for (const [dependency, requested] of Object.entries(map)) {
      if (seen.has(dependency)) continue;
      seen.add(dependency);
      dependencies.push({
        name: dependency,
        scope,
        requested: typeof requested === 'string' ? requested : '*',
      });
    }
  }
  dependencies.sort((left, right) => (left.name < right.name ? -1 : left.name > right.name ? 1 : 0));
  return { name, version, dependencies };
}

/** ⭐⭐⭐ Resolve one dependency: read the installed package and decide. */
function resolveDependency(
  root: string,
  dependency: { readonly name: string; readonly scope: Scope; readonly requested: string },
): DependencyLicence {
  const file = path.join(root, 'node_modules', dependency.name, 'package.json');
  if (!fs.existsSync(file)) {
    return {
      name: dependency.name,
      scope: dependency.scope,
      requested: dependency.requested,
      version: null,
      licence: null,
      verdict: 'unknown',
      reason: 'the package is not installed (the licence cannot be read)',
    };
  }
  let manifest: Record<string, unknown>;
  try {
    manifest = readJsonFile(file);
  } catch (error) {
    return {
      name: dependency.name,
      scope: dependency.scope,
      requested: dependency.requested,
      version: null,
      licence: null,
      verdict: 'unknown',
      reason: `the installed manifest cannot be read (${(error as Error).message})`,
    };
  }
  const licence = extractLicence(manifest);
  const decision = classifyLicence(licence);
  const version = typeof manifest['version'] === 'string' ? manifest['version'] : null;
  return {
    name: dependency.name,
    scope: dependency.scope,
    requested: dependency.requested,
    version,
    licence,
    verdict: decision.verdict,
    reason: decision.reason,
  };
}

/** ⭐⭐⭐ Audit the whole repository (offline — local files only). */
export function auditRoot(root: string): DependencyAudit {
  const manifest = readManifest(root);
  const dependencies = manifest.dependencies.map((dependency) =>
    resolveDependency(root, dependency),
  );
  const counts = {
    total: dependencies.length,
    allowed: dependencies.filter((entry) => entry.verdict === 'allowed').length,
    forbidden: dependencies.filter((entry) => entry.verdict === 'forbidden').length,
    unknown: dependencies.filter((entry) => entry.verdict === 'unknown').length,
  };
  return {
    root,
    manifest_name: manifest.name,
    manifest_version: manifest.version,
    dependencies,
    counts,
    ok: counts.forbidden === 0 && counts.unknown === 0,
  };
}

/** ⭐⭐⭐ The verdict in Arabic (the report speaks Arabic). */
const VERDICT_LABELS: Readonly<Record<Verdict, string>> = Object.freeze({
  allowed: 'مسموح',
  forbidden: 'مرفوض',
  unknown: 'مجهول',
});

/** ⭐⭐⭐ The table of every dependency + its licence + its verdict. */
export function formatAudit(audit: DependencyAudit): string {
  const rule = '='.repeat(100);
  const thin = '-'.repeat(100);
  const out: string[] = [];
  out.push(rule);
  out.push('⭐⭐⭐ فحص ترخيص الاعتماديات (pf-25) — مسار العمل');
  out.push(`   المستودع: ${audit.root}`);
  out.push(
    `   الحزمة: ${audit.manifest_name}@${audit.manifest_version} · ` +
      `الاعتماديات: ${audit.dependencies.length}`,
  );
  out.push(rule);
  out.push('# | الحزمة | الإصدار | الترخيص | الحكم');
  if (audit.dependencies.length === 0) {
    out.push('— | (لا اعتماديات في البيان) | — | — | —');
  } else {
    audit.dependencies.forEach((entry, index) => {
      const licence = entry.licence ?? '(بلا ترخيص)';
      const version = entry.version ?? '(غير مثبَّت)';
      out.push(
        `${String(index + 1)} | ${entry.name} | ${version} | ${licence} | ${VERDICT_LABELS[entry.verdict]}`,
      );
    });
  }
  out.push(thin);
  out.push(
    `⭐ مسموح: ${audit.counts.allowed} · ⛔ مرفوض: ${audit.counts.forbidden} · ` +
      `⛔ مجهول: ${audit.counts.unknown} · المجموع: ${audit.counts.total}`,
  );

  const failures = audit.dependencies.filter((entry) => entry.verdict !== 'allowed');
  if (failures.length > 0) {
    out.push(thin);
    out.push('⛔==============================================================');
    out.push('⛔ رخص غير مسموح بها — الاعتماديات التالية لا تمرّ:');
    for (const entry of failures) {
      const licence = entry.licence ?? '(بلا ترخيص)';
      out.push(`⛔ ${entry.name}@${entry.version ?? '?'} — ${licence} — ${entry.reason}`);
    }
    out.push('⛔==============================================================');
  }
  out.push(rule);
  return `${out.join('\n')}\n`;
}

/** ⭐⭐⭐ The CLI — ⭐⭐⭐ a correct exit code is part of the contract. */
export function main(argv: readonly string[]): number {
  const args = [...argv];
  let root = ROOT;
  let asJson = false;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--root') {
      const value = args[index + 1];
      if (value === undefined) {
        process.stderr.write('dependency licence check refused: --root needs a directory\n');
        return 2;
      }
      root = path.resolve(value);
      index += 1;
    } else if (arg === '--json') {
      asJson = true;
    } else if (arg === '--help' || arg === '-h') {
      process.stdout.write(
        'usage: node --experimental-strip-types tools/dependency-license-check.ts ' +
          '[--root <directory>] [--json]\n',
      );
      return 0;
    }
  }

  try {
    const audit = auditRoot(root);
    if (asJson) {
      process.stdout.write(`${JSON.stringify(audit, null, 2)}\n`);
    } else {
      process.stdout.write(formatAudit(audit));
    }
    if (audit.ok) {
      return 0;
    }
    const names = audit.dependencies
      .filter((entry) => entry.verdict !== 'allowed')
      .map((entry) => entry.name)
      .join(' · ');
    process.stderr.write(
      `dependency licence check failed: ${audit.counts.forbidden + audit.counts.unknown} package(s) — ${names}\n`,
    );
    return 1;
  } catch (error) {
    const code = error instanceof DependencyLicenceError ? error.code : 'license_check_failed';
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`dependency licence check refused: ${message}\n`);
    process.stderr.write(`code: ${code}\n`);
    return 2;
  }
}

/**
 * ⭐⭐⭐ THE ENTRY POINT: the comparison goes through the REAL path of
 *   both sides ⇒ ⇒ ⇒ so the tool answers even when it is called
 *   through a link ⇒ ⭐⭐⭐ and it never answers when it is only
 *   imported.
 * ⭐⭐⭐ WITHOUT IT THE GUARD WAS SILENT: it was called with an
 *   absolute path that goes through a symlink ⇒ ⇒ ⇒ the URL of the
 *   module and the path of the command were two different strings ⇒
 *   ⇒ ⇒ and the tool exited 0 WITHOUT CHECKING ANYTHING ⇒ ⇒ ⇒ ⇒
 *   ⇒ ⇒ a guard that never runs is a guard that always passes.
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
  process.exitCode = main(process.argv.slice(2));
}
