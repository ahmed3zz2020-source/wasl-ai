// ============================================================
// WASL AI — pf-25 — حصر رخص الاعتماديات للشجرة كاملة
// ------------------------------------------------------------
// الغرض: توليد حصر مميّز لكل اعتمادية في `package-lock.json`
//        (مباشرة وغير مباشرة) وتطبيق سياسة مكتوبة عليها.
// المدخل الوحيد للأرقام: `package-lock.json`.
// المخرج: `DEPENDENCY-INVENTORY.json` و `DEPENDENCY-INVENTORY.md`.
// بلا اتصال: `node:fs` و `node:path` فقط، وبلا اعتماد جديد.
// القاعدة مكتوبة في: `docs/wave7/licenses/LICENSE-POLICY.md`.
// ============================================================

import fs from 'node:fs';
import path from 'node:path';

const DEFAULT_ROOT = path.resolve(import.meta.dirname, '..');

/** التصنيف الثلاثي الذي تطبّقه السياسة. */
export type Verdict = 'allowed' | 'conditional' | 'forbidden';

/** أين تُستعمل الحزمة: في الإنتاج أم في التطوير. */
export type Scope = 'production' | 'development' | 'unknown';

/** FAMILY of licences: an identifier and the name written. */
export interface Family {
  readonly label: string;
  readonly pattern: RegExp;
}

/** رخص معلومة مسبقاً: مُعرِّف واحد وواحد فقط، بلا التزام على الكود المغلق. */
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

/** العائلات الممنوعة: مُعرِّفها. */
export const FORBIDDEN_IDENTIFIERS: readonly Family[] = Object.freeze([
  { label: 'AGPL', pattern: /^(?:AGPL|AFFERO)/i },
  { label: 'LGPL', pattern: /^LGPL/i },
  { label: 'GPL', pattern: /^GPL/i },
  { label: 'SSPL', pattern: /^SSPL/i },
  { label: 'EUPL', pattern: /^EUPL/i },
  { label: 'OSL', pattern: /^OSL/i },
]);

/** العائلات الممنوعة: اسمها المكتوب في الحقل بدل المُعرِّف. */
export const FORBIDDEN_NAMES: readonly Family[] = Object.freeze([
  { label: 'AGPL', pattern: /gnu\s+affero\s+general\s+public/i },
  { label: 'LGPL', pattern: /gnu\s+lesser\s+general\s+public/i },
  { label: 'GPL', pattern: /gnu\s+general\s+public/i },
  { label: 'SSPL', pattern: /server\s+side\s+public\s+licen[cs]e/i },
  { label: 'EUPL', pattern: /european\s+union\s+public\s+licen[cs]e/i },
  { label: 'OSL', pattern: /open\s+software\s+licen[cs]e/i },
]);

/** أرقام القواعد: نفس أرقام السياسة المكتوبة. */
export const RULES = Object.freeze({
  unreadable: 'LP-1',
  compound: 'LP-2',
  forbidden: 'LP-3',
  allowed: 'LP-4',
  unlisted: 'LP-5',
});

/** أسماء ملفات الرخصة التي تُبحث داخل الحزمة المثبَّتة. */
const LICENCE_FILE_NAMES: readonly string[] = Object.freeze([
  'LICENSE',
  'LICENSE.md',
  'LICENSE.txt',
  'LICENCE',
  'LICENCE.md',
  'license',
  'license.md',
  'license.txt',
  'COPYING',
  'NOTICE',
]);

export interface DependencyEntry {
  readonly name: string;
  readonly version: string | null;
  readonly licence: string | null;
  readonly licence_manifest: string | null;
  readonly licence_agrees: boolean | null;
  readonly licence_file: string | null;
  readonly licence_file_present: boolean;
  readonly lock_key: string;
  readonly direct: boolean;
  readonly depth: 'direct' | 'transitive';
  readonly scope: Scope;
  readonly optional: boolean;
  readonly installed: boolean;
  readonly verdict: Verdict;
  readonly rule: string;
  readonly reason: string;
}

export interface DeclaredOutside {
  readonly name: string;
  readonly declared_by: string;
  readonly relation: 'peer' | 'optional';
  readonly range: string;
  readonly optional_peer: boolean;
  readonly licence: string | null;
  readonly verdict: Verdict;
  readonly rule: string;
  readonly reason: string;
}

export interface Inventory {
  readonly schema_version: number;
  readonly generated_on: string;
  readonly policy: { readonly path: string; readonly version: string };
  readonly source: {
    readonly lockfile: string;
    readonly lockfile_version: number;
    readonly package_name: string;
    readonly package_version: string;
  };
  readonly counts: {
    readonly total: number;
    readonly direct: number;
    readonly transitive: number;
    readonly production: number;
    readonly development: number;
    readonly allowed: number;
    readonly conditional: number;
    readonly forbidden: number;
    readonly declared_outside_lock: number;
  };
  readonly dependencies: readonly DependencyEntry[];
  readonly declared_outside_lock: readonly DeclaredOutside[];
}

/** قراءة قيمة رخصة من أي شكل قديم أو جديد. */
export function licenceOf(value: unknown): string | null {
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
  if (typeof value === 'object' && value !== null) {
    const record = value as Record<string, unknown>;
    const type = record['type'];
    if (typeof type === 'string' && type.trim() !== '') return type.trim();
    const name = record['name'];
    if (typeof name === 'string' && name.trim() !== '') return name.trim();
  }
  return null;
}

/** رخصة بيان الحزمة: `license` أوّلاً ثم `licenses`. */
export function extractLicence(manifest: Record<string, unknown>): string | null {
  const direct = licenceOf(manifest['license']);
  if (direct !== null) return direct;
  return licenceOf(manifest['licenses']);
}

/** تعبير متعدد الرخص: فاصل بين بديلين. */
function isCompound(value: string): boolean {
  if (/\s(?:OR|AND|WITH)\s/i.test(value)) return true;
  if (/[A-Za-z0-9)\]]\/[A-Za-z0-9(\[]/.test(value)) return true;
  return false;
}

/** تطبيق القاعدة المكتوبة على قيمة رخصة واحدة. */
export function classifyLicence(raw: string | null): {
  verdict: Verdict;
  rule: string;
  reason: string;
} {
  if (raw === null) {
    return {
      verdict: 'conditional',
      rule: RULES.unreadable,
      reason: 'الرخصة لم تُقرأ: لا حقل رخصة في البيان',
    };
  }
  const value = raw.trim();
  if (value === '') {
    return {
      verdict: 'conditional',
      rule: RULES.unreadable,
      reason: 'الرخصة لم تُقرأ: حقل الرخصة فارغ',
    };
  }
  if (/^UNLICENSED$/i.test(value)) {
    return {
      verdict: 'conditional',
      rule: RULES.unreadable,
      reason: 'الرخصة لم تُقرأ: الحقل يصرّح بأن الحزمة غير مرخّصة',
    };
  }
  if (/^SEE\s+LICENSE\s+IN\b/i.test(value)) {
    return {
      verdict: 'conditional',
      rule: RULES.unreadable,
      reason: 'الرخصة لم تُقرأ: مُشار إليها في ملف ولم تُفتح',
    };
  }
  if (isCompound(value)) {
    return {
      verdict: 'conditional',
      rule: RULES.compound,
      reason: `تعبير متعدد الرخص ("${value}"): اختيار الصيغة وتطبيقها قرار بشري`,
    };
  }
  for (const family of FORBIDDEN_IDENTIFIERS) {
    if (family.pattern.test(value)) {
      return {
        verdict: 'forbidden',
        rule: RULES.forbidden,
        reason: `عائلة ${family.label} ممنوعة بالسياسة`,
      };
    }
  }
  for (const family of FORBIDDEN_NAMES) {
    if (family.pattern.test(value)) {
      return {
        verdict: 'forbidden',
        rule: RULES.forbidden,
        reason: `عائلة ${family.label} ممنوعة بالسياسة`,
      };
    }
  }
  const allowed = ALLOWED_LICENSES.find((id) => id.toLowerCase() === value.toLowerCase());
  if (allowed !== undefined) {
    return {
      verdict: 'allowed',
      rule: RULES.allowed,
      reason: `على قائمة السماح (${allowed})`,
    };
  }
  return {
    verdict: 'conditional',
    rule: RULES.unlisted,
    reason: `المُعرِّف "${value}" ليس على قائمة السماح: يحتاج مراجعة بشرية`,
  };
}

interface LockPackage {
  readonly version?: string;
  readonly license?: unknown;
  readonly resolved?: string;
  readonly integrity?: string;
  readonly dependencies?: Record<string, string>;
  readonly devDependencies?: Record<string, string>;
  readonly optionalDependencies?: Record<string, string>;
  readonly peerDependencies?: Record<string, string>;
  readonly peerDependenciesMeta?: Record<string, unknown>;
  readonly optional?: boolean;
  readonly dev?: boolean;
}

function readJson(file: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error(`the file is not a JSON object: ${file}`);
  }
  return parsed as Record<string, unknown>;
}

/** اسم الحزمة من مفتاح القفل. */
export function nameOf(lockKey: string): string {
  const parts = lockKey.split('node_modules/');
  return parts[parts.length - 1] ?? lockKey;
}

/** هل هذا المفتاح مباشر؟ */
function isDirect(rootEntry: LockPackage, name: string): boolean {
  return (
    Object.prototype.hasOwnProperty.call(rootEntry.dependencies ?? {}, name) ||
    Object.prototype.hasOwnProperty.call(rootEntry.devDependencies ?? {}, name)
  );
}

/** بحث مفتاح القفل لاسم معيّن انطلاقاً من مفتاح الأصل. */
function resolveLockKey(
  packages: Record<string, LockPackage>,
  parentKey: string,
  name: string,
): string | null {
  const nested = parentKey === '' ? `node_modules/${name}` : `${parentKey}/node_modules/${name}`;
  if (Object.prototype.hasOwnProperty.call(packages, nested)) return nested;
  const top = `node_modules/${name}`;
  if (Object.prototype.hasOwnProperty.call(packages, top)) return top;
  return null;
}

/** الإغلاق: كل ما reached من جذر معيّن. */
function closure(
  packages: Record<string, LockPackage>,
  roots: readonly string[],
  followPeers: boolean,
): Set<string> {
  const seen = new Set<string>();
  const queue: { key: string; name: string }[] = [];
  for (const name of roots) {
    const key = resolveLockKey(packages, '', name);
    if (key === null) continue;
    queue.push({ key, name });
    seen.add(name);
  }
  while (queue.length > 0) {
    const current = queue.shift();
    if (current === undefined) break;
    const entry = packages[current.key];
    if (entry === undefined) continue;
    const edges: string[] = [
      ...Object.keys(entry.dependencies ?? {}),
      ...Object.keys(entry.optionalDependencies ?? {}),
    ];
    if (followPeers) edges.push(...Object.keys(entry.peerDependencies ?? {}));
    for (const edge of edges) {
      if (seen.has(edge)) continue;
      const key = resolveLockKey(packages, current.key, edge);
      if (key === null) continue;
      seen.add(edge);
      queue.push({ key, name: edge });
    }
  }
  return seen;
}

/** قراءة ملف الرخصة داخل الحزمة المثبَّتة. */
function readLicenceFile(directory: string): string | null {
  let entries: string[];
  try {
    entries = fs.readdirSync(directory);
  } catch {
    return null;
  }
  for (const candidate of LICENCE_FILE_NAMES) {
    if (entries.includes(candidate)) return candidate;
  }
  return null;
}

/** البناء: الحصر المميّز من القفل. */
export function buildInventory(root: string, generatedOn: string): Inventory {
  const lockFile = path.join(root, 'package-lock.json');
  const lock = readJson(lockFile);
  const packages = lock['packages'] as Record<string, LockPackage>;
  const rootEntry = packages[''] ?? {};
  const lockfileVersion = typeof lock['lockfileVersion'] === 'number' ? lock['lockfileVersion'] : 0;

  const directNames = Object.keys(rootEntry.dependencies ?? {});
  const devNames = Object.keys(rootEntry.devDependencies ?? {});
  const productionClosure = closure(packages, directNames, false);
  const developmentClosure = closure(packages, devNames, false);

  const keys = Object.keys(packages).filter((key) => key !== '');
  const dependencies: DependencyEntry[] = [];

  for (const key of keys) {
    const entry = packages[key] ?? {};
    const name = nameOf(key);
    const licence = licenceOf(entry.license);
    const decision = classifyLicence(licence);
    const direct = isDirect(rootEntry, name);

    let scope: Scope = 'unknown';
    if (productionClosure.has(name)) scope = 'production';
    else if (developmentClosure.has(name)) scope = 'development';

    const installedDirectory = path.join(root, 'node_modules', ...name.split('/'));
    const installed = fs.existsSync(path.join(installedDirectory, 'package.json'));
    let licenceManifest: string | null = null;
    if (installed) {
      try {
        licenceManifest = extractLicence(readJson(path.join(installedDirectory, 'package.json')));
      } catch {
        licenceManifest = null;
      }
    }
    const licenceFile = installed ? readLicenceFile(installedDirectory) : null;

    dependencies.push({
      name,
      version: typeof entry.version === 'string' ? entry.version : null,
      licence,
      licence_manifest: licenceManifest,
      licence_agrees:
        licenceManifest === null ? null : licenceManifest.toLowerCase() === (licence ?? '').toLowerCase(),
      licence_file: licenceFile,
      licence_file_present: licenceFile !== null,
      lock_key: key,
      direct,
      depth: direct ? 'direct' : 'transitive',
      scope,
      optional: entry.optional === true,
      installed,
      verdict: decision.verdict,
      rule: decision.rule,
      reason: decision.reason,
    });
  }

  dependencies.sort((left, right) => (left.name < right.name ? -1 : left.name > right.name ? 1 : 0));

  // ما يُعلَن في البيان ولا يقف في القفل: لا رخصة له مقروءة.
  const declaredOutsideLock: DeclaredOutside[] = [];
  for (const key of keys) {
    const entry = packages[key] ?? {};
    const owner = nameOf(key);
    const relations: readonly ('peer' | 'optional')[] = ['peer', 'optional'];
    for (const relation of relations) {
      const map =
        relation === 'peer'
          ? (entry.peerDependencies ?? {})
          : (entry.optionalDependencies ?? {});
      for (const [name, range] of Object.entries(map)) {
        if (resolveLockKey(packages, key, name) !== null) continue;
        const meta =
          relation === 'peer'
            ? ((entry.peerDependenciesMeta ?? {})[name] as { optional?: boolean } | undefined)
            : undefined;
        declaredOutsideLock.push({
          name,
          declared_by: owner,
          relation,
          range: typeof range === 'string' ? range : '*',
          optional_peer: meta?.optional === true,
          licence: null,
          verdict: 'conditional',
          rule: RULES.unreadable,
          reason: 'مُعلَن في البيان وغير حاضر في القفل: رخصته لم تُقرأ',
        });
      }
    }
  }
  declaredOutsideLock.sort((left, right) =>
    left.name < right.name ? -1 : left.name > right.name ? 1 : 0,
  );

  const counts = {
    total: dependencies.length,
    direct: dependencies.filter((entry) => entry.depth === 'direct').length,
    transitive: dependencies.filter((entry) => entry.depth === 'transitive').length,
    production: dependencies.filter((entry) => entry.scope === 'production').length,
    development: dependencies.filter((entry) => entry.scope === 'development').length,
    allowed: dependencies.filter((entry) => entry.verdict === 'allowed').length,
    conditional: dependencies.filter((entry) => entry.verdict === 'conditional').length,
    forbidden: dependencies.filter((entry) => entry.verdict === 'forbidden').length,
    declared_outside_lock: declaredOutsideLock.length,
  };

  return {
    schema_version: 1,
    generated_on: generatedOn,
    policy: { path: 'docs/wave7/licenses/LICENSE-POLICY.md', version: 'w7-6-license-policy-v1' },
    source: {
      lockfile: 'package-lock.json',
      lockfile_version: lockfileVersion,
      package_name: typeof lock['name'] === 'string' ? lock['name'] : '(no name)',
      package_version: typeof lock['version'] === 'string' ? lock['version'] : '(no version)',
    },
    counts,
    dependencies,
    declared_outside_lock: declaredOutsideLock,
  };
}

const VERDICT_LABELS: Readonly<Record<Verdict, string>> = Object.freeze({
  allowed: 'مسموح',
  conditional: 'مشروط',
  forbidden: 'ممنوع',
});

const SCOPE_LABELS: Readonly<Record<Scope, string>> = Object.freeze({
  production: 'إنتاج',
  development: 'تطوير',
  unknown: 'غير محسوم',
});

/** التقرير بالعربية. */
export function formatInventory(inventory: Inventory): string {
  const out: string[] = [];
  out.push('# حصر رخص الاعتماديات — WASL AI (pf-25)');
  out.push('');
  out.push(`تاريخ التوليد: ${inventory.generated_on}.`);
  out.push(`المصدر: \`${inventory.source.lockfile}\` (lockfileVersion ${inventory.source.lockfile_version}) · الحزمة ${inventory.source.package_name}@${inventory.source.package_version}.`);
  out.push(`السياسة المطبَّقة: \`${inventory.policy.path}\` (${inventory.policy.version}).`);
  out.push('');
  out.push('## طريقة التوليد');
  out.push('');
  out.push('```bash');
  out.push('node --experimental-strip-types tools/wave7-license-inventory.ts --root . --out docs/wave7/licenses');
  out.push('```');
  out.push('');
  out.push('والعدّ المباشر من القفل، وهو المصدر الوحيد للأرقام:');
  out.push('');
  out.push('```bash');
  out.push('python3 -c "import json;d=json.load(open(\'package-lock.json\'));print(sum(1 for k in d[\'packages\'] if k))"');
  out.push('```');
  out.push('');
  out.push('ورخصة كل اعتمادية كما يقرأها القفل:');
  out.push('');
  out.push('```bash');
  out.push('python3 -c "import json;d=json.load(open(\'package-lock.json\'));[print(k,\'->\',v.get(\'license\',\'(none)\')) for k,v in d[\'packages\'].items() if k]"');
  out.push('```');
  out.push('');
  out.push('## الأرقام');
  out.push('');
  out.push('| الرقم | القيمة | الأمر الذي أنتجها |');
  out.push('|:-:|:-:|:-:|');
  out.push(`| إجمالي الاعتماديات في القفل | ${inventory.counts.total} | \`node --experimental-strip-types tools/wave7-license-inventory.ts --root . --json\` |`);
  out.push(`| مباشرة | ${inventory.counts.direct} | الأمر نفسه |`);
  out.push(`| غير مباشرة | ${inventory.counts.transitive} | الأمر نفسه |`);
  out.push(`| نطاقها إنتاج | ${inventory.counts.production} | الأمر نفسه |`);
  out.push(`| نطاقها تطوير | ${inventory.counts.development} | الأمر نفسه |`);
  out.push(`| مسموح | ${inventory.counts.allowed} | الأمر نفسه |`);
  out.push(`| مشروط | ${inventory.counts.conditional} | الأمر نفسه |`);
  out.push(`| ممنوع | ${inventory.counts.forbidden} | الأمر نفسه |`);
  out.push(`| معلَن خارج القفل | ${inventory.counts.declared_outside_lock} | الأمر نفسه |`);
  out.push('');
  out.push('## الحصر كاملاً');
  out.push('');
  out.push('| # | الحزمة | الإصدار | الرخصة | مصدر الرخصة | مباشرة | النطاق | الحكم | القاعدة |');
  out.push('|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|');
  inventory.dependencies.forEach((entry, index) => {
    const source = entry.licence_file_present
      ? `القفل + \`node_modules/${entry.name}/package.json\` + \`${entry.licence_file}\``
      : `القفل + \`node_modules/${entry.name}/package.json\` (بلا ملف رخصة)`;
    out.push(
      `| ${String(index + 1)} | \`${entry.name}\` | ${entry.version ?? '(غير مثبَّت)'} | ${entry.licence ?? '(لم تُقرأ)'} | ${source} | ${entry.direct ? 'نعم' : 'لا'} | ${SCOPE_LABELS[entry.scope]} | ${VERDICT_LABELS[entry.verdict]} | ${entry.rule} |`,
    );
  });
  out.push('');
  out.push('## ما هو معلَن خارج القفل');
  out.push('');
  if (inventory.declared_outside_lock.length === 0) {
    out.push('- لا شيء.');
  } else {
    for (const item of inventory.declared_outside_lock) {
      out.push(
        `- \`${item.name}\` (${item.relation} لـ \`${item.declared_by}\` · المدى \`${item.range}\`${item.optional_peer ? ' · اختياري' : ''}) — ${VERDICT_LABELS[item.verdict]} · ${item.rule} · ${item.reason}.`,
      );
    }
  }
  out.push('');
  out.push('## الاعتماديات المشروطة بالاسم');
  out.push('');
  const conditional = inventory.dependencies.filter((entry) => entry.verdict === 'conditional');
  const forbidden = inventory.dependencies.filter((entry) => entry.verdict === 'forbidden');
  if (conditional.length === 0 && forbidden.length === 0) {
    out.push(`لا اعتماد مشروط ولا ممنوع داخل القفل: الأرقام ${inventory.counts.conditional} و ${inventory.counts.forbidden}.`);
  } else {
    for (const entry of [...conditional, ...forbidden]) {
      out.push(`- \`${entry.name}\`@${entry.version} — ${VERDICT_LABELS[entry.verdict]} · ${entry.rule} · ${entry.reason}.`);
    }
  }
  out.push('');
  out.push('## حقائق حدودية في الشجرة');
  out.push('');
  const withoutFile = inventory.dependencies.filter((entry) => entry.installed && !entry.licence_file_present);
  const optional = inventory.dependencies.filter((entry) => entry.optional);
  const disagreed = inventory.dependencies.filter((entry) => entry.licence_agrees === false);
  out.push(`- اعتماديات بلا ملف رخصة داخل الحزمة المثبَّتة (دليلها حقل البيان فقط): ${withoutFile.length}.`);
  if (withoutFile.length > 0) {
    out.push(`  ${withoutFile.map((entry) => `\`${entry.name}\``).join(' · ')}.`);
  }
  out.push(`- اعتماديات اختيارية (تعتمد عليها الحزمة الأم دون أن يتوقّف تشغيلها): ${optional.length}.`);
  if (optional.length > 0) {
    out.push(`  ${optional.map((entry) => `\`${entry.name}\``).join(' · ')}.`);
  }
  out.push(`- اختلاف بين رخصة القفل ورخصة الحزمة المثبَّتة: ${disagreed.length}.`);
  out.push(`- اعتماديات معلَنة في البيان وغير حاضرة في القفل: ${inventory.counts.declared_outside_lock}.`);
  out.push('');
  out.push('## ما يحتاج قرار المالك');
  out.push('');
  out.push('- سؤال ترخيص الاعتماديات وبطاقة الخيارات في `docs/wave7/licenses/DECISION-CARD.md`.');
  out.push('- قائمة السماح والعائلات الممنوعة والنطاق كلها في `docs/wave7/licenses/LICENSE-POLICY.md`.');
  out.push('');
  out.push('## حدود هذا الحصر');
  out.push('');
  out.push('- الحصر يقرأ القفل: كل ما هو فيه، لا ما هو في البيان وحده.');
  out.push('- قراءة `node_modules` مطابقةٌ تقاطعية، لا مصدر الأرقام.');
  out.push('- هذا حصر آلي: لا قراءة قانونية لنص أي رخصة، ولا رأي.');
  out.push('- ما هو مشروط لا يمرّ إلى الإنتاج قبل مراجعة بشرية.');
  out.push('');
  return `${out.join('\n')}\n`;
}

/** سطر التلخيص على الشاشة. */
export function formatSummary(inventory: Inventory): string {
  return (
    `الإجمالي: ${inventory.counts.total} · مباشرة: ${inventory.counts.direct} · غير مباشرة: ${inventory.counts.transitive} · ` +
    `إنتاج: ${inventory.counts.production} · تطوير: ${inventory.counts.development} · ` +
    `مسموح: ${inventory.counts.allowed} · مشروط: ${inventory.counts.conditional} · ممنوع: ${inventory.counts.forbidden} · ` +
    `خارج القفل: ${inventory.counts.declared_outside_lock}`
  );
}

export function main(argv: readonly string[]): number {
  let root = DEFAULT_ROOT;
  let out = path.join(DEFAULT_ROOT, 'docs', 'wave7', 'licenses');
  let asJson = false;
  const args = [...argv];
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--root') {
      const value = args[index + 1];
      if (value === undefined) {
        process.stderr.write('refused: --root needs a directory\n');
        return 2;
      }
      root = path.resolve(value);
      index += 1;
    } else if (arg === '--out') {
      const value = args[index + 1];
      if (value === undefined) {
        process.stderr.write('refused: --out needs a directory\n');
        return 2;
      }
      out = path.resolve(value);
      index += 1;
    } else if (arg === '--json') {
      asJson = true;
    } else if (arg === '--help' || arg === '-h') {
      process.stdout.write(
        'usage: node --experimental-strip-types tools/wave7-license-inventory.ts ' +
          '[--root <directory>] [--out <directory>] [--json]\n',
      );
      return 0;
    }
  }

  try {
    const generatedOn = new Date().toISOString().slice(0, 10);
    const inventory = buildInventory(root, generatedOn);
    fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(
      path.join(out, 'DEPENDENCY-INVENTORY.json'),
      `${JSON.stringify(inventory, null, 2)}\n`,
      'utf8',
    );
    fs.writeFileSync(
      path.join(out, 'DEPENDENCY-INVENTORY.md'),
      formatInventory(inventory),
      'utf8',
    );
    if (asJson) {
      process.stdout.write(`${JSON.stringify(inventory, null, 2)}\n`);
    }
    process.stdout.write(`${formatSummary(inventory)}\n`);
    process.stdout.write(`written: ${path.join(out, 'DEPENDENCY-INVENTORY.json')}\n`);
    process.stdout.write(`written: ${path.join(out, 'DEPENDENCY-INVENTORY.md')}\n`);
    return inventory.counts.forbidden > 0 ? 1 : 0;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`license inventory refused: ${message}\n`);
    return 2;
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
  process.exitCode = main(process.argv.slice(2));
}
