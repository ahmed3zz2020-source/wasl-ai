#!/usr/bin/env node
// ============================================================
// WASL AI — WAVE 7 (w7-1) — the keys of the owner's decisions
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS TOOL DOES
//   node --experimental-strip-types tools/owner-decision-keys.ts
//   node --experimental-strip-types tools/owner-decision-keys.ts --out <folder>
//   node --experimental-strip-types tools/owner-decision-keys.ts --check
//   node --experimental-strip-types tools/owner-decision-keys.ts --digest <file>
//
// ⭐⭐⭐ THE CONTRACT
//   ① THE SINGLE SOURCE: the registry is written FROM the pack of the
//      owner (`docs/wave6/owner-decision-pack/OWNER-DECISION-PACK.json`)
//      ⇒ no number and no item of the two files is written by
//      hand ⇒ the titles, the decisions, the impact and every
//      count come from the pack,
//   ② THE GUARD: the items of the pack and the keys of the registry
//      must carry the same items ⇒ a drift stops the tool with
//      the code 1 BEFORE any file is written,
//   ③ THE DEFAULTS: every key of the published registry carries the
//      default "not decided" ⇒ the product does not change
//      before the owner signs,
//   ④ THE DETERMINISM: two runs on the same inputs give the same
//      bytes (no timestamp and no counter),
//   ⑤ THE DIGEST: `--digest <file>` prints the digest of a file of
//      keys ⇒ the owner copies it into the field `signature`.
//
// ⭐⭐⭐ THE EXIT CODES
//   0 = the registry is written (or it is up to date) ·
//   1 = the guard failed (the pack drifted from the registry) and
//       NOTHING was written ·
//   2 = a bad call.
//
// ⛔ LOCAL ONLY: no network, no database, no test run.
// ============================================================

import fs from 'node:fs';
import path from 'node:path';

import {
  DECISION_KEYS,
  DECISION_KEYS_SCHEMA,
  UNDECIDED,
  decisionsDigest,
  type DecisionKeyDeclaration,
  type DecisionValueType,
} from '../server/config/owner-decisions.ts';

/** ⭐⭐⭐ The root of the tree (the folder that holds `package.json`). */
const ROOT = path.resolve(import.meta.dirname, '..');

/** ⭐⭐⭐ The pack of the owner (the single source of the items). */
const PACK_PATH = path.resolve(
  process.env['WASL_DECISION_KEYS_PACK'] ??
    path.join(ROOT, 'docs', 'wave6', 'owner-decision-pack', 'OWNER-DECISION-PACK.json'),
);

/** ⭐⭐⭐ The folder of the two files of the registry. */
const OUT_DIR = path.resolve(
  process.env['WASL_DECISION_KEYS_OUT'] ?? path.join(ROOT, 'docs', 'wave7', 'decision-keys'),
);

const JSON_NAME = 'DECISION-KEYS.json';
const MD_NAME = 'DECISION-KEYS.md';

const SOURCE_OF_TRUTH = 'docs/wave6/owner-decision-pack/OWNER-DECISION-PACK.json';
const GENERATED_BY = 'wave7/w7-1-decision-keys/tools/owner-decision-keys.ts';

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

// ------------------------------------------------------------ the pack

interface PackItem {
  readonly id: string;
  readonly title: string;
  readonly area: string;
  readonly decision_required: string;
  readonly decision_number: string;
  readonly decision_source: string;
  readonly external_dependency: { readonly type: string; readonly detail: string };
  readonly needs_owner_signature: boolean;
  readonly category: string;
  readonly category_label: string;
  readonly evidence: readonly string[];
  readonly unlocks_transitive: readonly string[];
  readonly unlocks_transitive_count: number;
}

interface PackPayload {
  readonly totals: {
    readonly board_open: number;
    readonly needs_owner_signature: number;
    readonly does_not_need_owner_signature: number;
    readonly by_external_dependency: Record<string, number>;
  };
  readonly items: readonly PackItem[];
}

// ------------------------------------------------------------ the helpers

/** ⭐⭐⭐ The digits of the number in Arabic. */
function toArabic(value: number): string {
  return String(value).replace(/[0-9]/g, (digit) => ARABIC_DIGITS[Number(digit)] ?? digit);
}

/** ⭐⭐⭐ One cell of a table: no pipe, no newline, no empty cell. */
function cell(text: string): string {
  const cleaned = String(text).split(/\s+/).filter((part) => part !== '').join(' ').replace(/\|/g, '&#124;');
  const collapsed = cleaned.replace(/⇒(?:[ \t]*⇒)+/g, '⇒');
  return collapsed === '' ? '—' : collapsed;
}

/**
 * ⭐⭐⭐ THE EFFECT of a decision: what changes when it is signed.
 * ⭐⭐⭐ The sentence that says it is inside the text of the pack
 * ⭐⭐⭐ ⇒ the effect is READ, never written by hand.
 */
function effectOf(item: PackItem): string {
  const text = String(item.decision_required ?? '');
  const marker = 'ما يصبح مسموحاً';
  const at = text.indexOf(marker);
  if (at < 0) return text;
  const tail = text.slice(at + marker.length).replace(/^\s*[:：]\s*/, '').trim();
  return tail === '' ? text : tail;
}

// ------------------------------------------------------------ the build

/** ⭐⭐⭐ THE GUARD: the pack and the registry must carry the same items. */
function guard(
  items: readonly PackItem[],
  declarations: readonly DecisionKeyDeclaration[],
): { readonly pack: number; readonly registry: number; readonly drift: readonly string[] } {
  const packIds = items.map((item) => item.id);
  const registryIds = declarations.map((declaration) => declaration.id);
  const missing = registryIds.filter((id) => !packIds.includes(id));
  const extra = packIds.filter((id) => !registryIds.includes(id));
  const drift = [
    ...missing.map((id) => `missing in the pack: ${id}`),
    ...extra.map((id) => `missing in the registry: ${id}`),
  ];
  return { pack: packIds.length, registry: registryIds.length, drift };
}

/** ⭐⭐⭐ THE REGISTRY as the machine reads it. */
function buildPayload(
  items: readonly PackItem[],
  declarations: readonly DecisionKeyDeclaration[],
  totals: PackPayload['totals'],
  checked: { readonly pack: number; readonly registry: number; readonly drift: readonly string[] },
): Record<string, unknown> {
  const byType: Record<string, number> = {};
  for (const declaration of declarations) {
    byType[declaration.type] = (byType[declaration.type] ?? 0) + 1;
  }
  const keys = items.map((item) => {
    const declaration = declarations.find((entry) => entry.id === item.id);
    if (!declaration) {
      throw new Error(`the item ${item.id} of the pack carries no declared key`);
    }
    const entry: Record<string, unknown> = {
      id: item.id,
      key: declaration.key,
      title: item.title,
      type: declaration.type,
    };
    if (declaration.allowed) entry['allowed'] = [...declaration.allowed];
    if (declaration.scopes) entry['scopes'] = [...declaration.scopes];
    if (declaration.unit) entry['unit'] = declaration.unit;
    entry['default'] = UNDECIDED;
    entry['value'] = null;
    entry['decided'] = false;
    entry['effect'] = effectOf(item);
    entry['read_at'] = declaration.readAt;
    entry['decision'] = item.decision_required;
    entry['decision_number'] = item.decision_number;
    entry['decision_source'] = item.decision_source;
    entry['needs_owner_signature'] = item.needs_owner_signature;
    entry['external_dependency'] = item.external_dependency.type;
    entry['impact'] = {
      unlocks: [...item.unlocks_transitive],
      unlocks_count: item.unlocks_transitive_count,
    };
    return entry;
  });
  return {
    schema: DECISION_KEYS_SCHEMA,
    generated_by: GENERATED_BY,
    source_of_truth: SOURCE_OF_TRUTH,
    guard: {
      pack_items: checked.pack,
      registry_keys: checked.registry,
      drift: [...checked.drift],
    },
    totals: {
      keys: keys.length,
      by_type: byType,
      decided: 0,
      undecided: keys.length,
      needs_owner_signature: totals.needs_owner_signature,
      does_not_need_owner_signature: totals.does_not_need_owner_signature,
      by_external_dependency: { ...totals.by_external_dependency },
    },
    keys,
  };
}

/** ⭐⭐⭐ THE MARKDOWN of the registry (the same numbers, in words). */
function renderMarkdown(payload: Record<string, unknown>): string {
  const keys = payload['keys'] as Record<string, unknown>[];
  const totals = payload['totals'] as Record<string, unknown>;
  const byType = totals['by_type'] as Record<string, number>;
  const lines: string[] = [];
  lines.push('# ⭐ مفاتيح قرارات المالك — WASL AI');
  lines.push('');
  lines.push(
    '> ⭐ **هذا الملف مُولَّد**: ⭐ `node --experimental-strip-types tools/owner-decision-keys.ts`',
  );
  lines.push(
    `> ⇒ ولا يُكتب بخط اليد ⇒ فالبنود والأرقام من \`${SOURCE_OF_TRUTH}\`.`,
  );
  lines.push(
    '> ⭐ **الحارس**: ⭐ البند المفتوح يظهر **مرة واحدة** ⇒ وأي انحراف بين الباقة والسجل',
  );
  lines.push('> ⇒ يوقف المولّد بالرمز 1 قبل أن يكتب أي ملف.');
  lines.push(
    `> ⭐ **الانتظار**: ⭐ **${toArabic(keys.length)}** مفتاحاً · كل مفتاح افتراضه «${UNDECIDED}»`,
  );
  lines.push('> ⇒ فلا يتغيّر سلوك المنتج إلا بتوقيع المالك.');
  lines.push('');
  lines.push('## ⭐ ١. ⭐⭐⭐ المفاتيح (اسم · نوع · قيمة · أثر)');
  lines.push('');
  lines.push(
    '| المعرّف | المفتاح | العنوان | النوع | الافتراضي | القيمة | الأثر | أين تُقرأ القيمة |',
  );
  lines.push('|---|---|---|---|---|---|---|---|');
  for (const entry of keys) {
    lines.push(
      `| \`${cell(String(entry['id']))}\` | \`${cell(String(entry['key']))}\` | ${cell(String(entry['title']))} | \`${cell(String(entry['type']))}\` | ${cell(String(entry['default']))} | ${cell(String(entry['value']) ?? '')} | ${cell(String(entry['effect']))} | \`${cell(String(entry['read_at']))}\` |`,
    );
  }
  lines.push('');
  lines.push('## ⭐ ٢. ⭐⭐⭐ الأنواع المغلقة (القيمة المسموحة لكل نوع)');
  lines.push('');
  lines.push('| المفتاح | النوع | المجموعة المسموحة | الوحدة |');
  lines.push('|---|---|---|---|');
  for (const entry of keys) {
    const allowed = entry['allowed'];
    const scopes = entry['scopes'];
    const set = Array.isArray(allowed)
      ? allowed.map((value) => `\`${String(value)}\``).join(' · ')
      : Array.isArray(scopes)
        ? scopes.map((value) => `\`${String(value)}\``).join(' · ')
        : '';
    lines.push(
      `| \`${cell(String(entry['key']))}\` | \`${cell(String(entry['type']))}\` | ${cell(set)} | ${cell(String(entry['unit'] ?? ''))} |`,
    );
  }
  lines.push('');
  lines.push('## ⭐ ٣. ⭐⭐⭐ كيف يوقّع المالك');
  lines.push('');
  lines.push('- ⭐ ملف المفاتيح هو **نسخة من هذا السجل** يوقّعها المالك.');
  lines.push('- ⭐ كل مفتاح يحمل `value`: `null` يعني «لم يُقرَّر» ⇒ وقيمة غير `null` هي قرار.');
  lines.push('- ⭐ القطع: `signed_by` · `signed_at` · `signature` ⇒ والبصمة تُحسب بالأمر:');
  lines.push('');
  lines.push('```text');
  lines.push('node --experimental-strip-types tools/owner-decision-keys.ts --digest <file>');
  lines.push('```');
  lines.push('');
  lines.push('- ⭐ المحموِّل يرفض: ملف ناقص · قيمة من نوع خاطئ · قيمة خارج المجموعة المسموحة.');
  lines.push('- ⭐ المحموِّل يرفض أيضاً: قيمة بلا بصمة صالحة ⇒ فلا قرار بلا توقيع.');
  lines.push('');
  lines.push('## ⭐ ٤. ⭐⭐⭐ الأرقام (كلها مُشتقّة)');
  lines.push('');
  lines.push(`- المفاتيح: ${keys.length} (المصدر: الباقة ⇒ \`items\`)`);
  lines.push(
    `- البنود التي تنتظر توقيعاً: ${String(totals['needs_owner_signature'])} (المصدر: الباقة ⇒ \`totals\`)`,
  );
  lines.push(
    `- البنود بلا توقيع مستقل: ${String(totals['does_not_need_owner_signature'])} (المصدر: الباقة ⇒ \`totals\`)`,
  );
  for (const [type, count] of Object.entries(byType)) {
    lines.push(`- مفاتيح من نوع \`${type}\`: ${count} (المصدر: السجل)`);
  }
  lines.push('');
  lines.push('## ⭐ ٥. ⭐⭐⭐ المفتاح الذي يقرأه الكود');
  lines.push('');
  lines.push(
    '- ⭐ `owner.pf-11` (مدد الاحتفاظ) هو المفتاح الذي يقرأه **مُنفِّذ الاحتفاظ** (الموجة السادسة).',
  );
  lines.push(
    '- ⭐ المحموِّل يبني من المفتاح **نفس المستند** الذي يقرأه مُنفِّذ الاحتفاظ.',
  );
  lines.push('- ⭐ فالمدّة المعتمدة تُقرأ من مفتاح ⇒ لا من مسار أداة.');
  lines.push(
    '- ⭐ والمفتاح غير المقرَّر يعطي قائمة فارغة ⇒ فيرفض المُنفِّذ ولا يحذف ولا سطراً واحداً.',
  );
  lines.push('');
  return lines.join('\n');
}

// ------------------------------------------------------------ the call

interface Options {
  readonly out: string;
  readonly pack: string;
  readonly digest: string | null;
  readonly check: boolean;
  readonly help: boolean;
}

function parseOptions(argv: readonly string[]): Options {
  let out = OUT_DIR;
  let pack = PACK_PATH;
  let digest: string | null = null;
  let check = false;
  let help = false;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]!;
    const next = (): string => {
      const value = argv[index + 1];
      if (value === undefined) {
        throw new Error(`the argument \`${argument}\` needs a value`);
      }
      index += 1;
      return value;
    };
    switch (argument) {
      case '--out':
        out = path.resolve(next());
        break;
      case '--pack':
        pack = path.resolve(next());
        break;
      case '--digest':
        digest = path.resolve(next());
        break;
      case '--check':
        check = true;
        break;
      case '--help':
      case '-h':
        help = true;
        break;
      default:
        throw new Error(`the argument \`${argument}\` is not known`);
    }
  }
  return { out, pack, digest, check, help };
}

const USAGE = [
  'usage:',
  '  owner-decision-keys [--out <folder>] [--pack <file>] [--check]',
  '  owner-decision-keys --digest <file>',
  '',
  '  --out    the folder of the two files of the registry',
  '  --pack   the pack of the owner (the single source of the items)',
  '  --check  write nothing: exit 1 when the files are not up to date',
  '  --digest print the digest of a file of keys (it reads no database)',
].join('\n');

/** ⭐⭐⭐ THE DIGEST of a file of keys (the help of the owner). */
export function digestOfKeysFile(file: string): string {
  const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>;
  const signedBy = typeof raw['signed_by'] === 'string' ? (raw['signed_by'] as string).trim() : '';
  const signedAt = typeof raw['signed_at'] === 'string' ? (raw['signed_at'] as string).trim() : '';
  const entries = Array.isArray(raw['keys']) ? (raw['keys'] as Record<string, unknown>[]) : [];
  const values: Record<string, unknown> = {};
  for (const entry of entries) {
    const id = typeof entry['id'] === 'string' ? (entry['id'] as string) : '';
    const value = entry['value'];
    if (id === '' || value === null || value === undefined) continue;
    values[id] = value;
  }
  return decisionsDigest({ schema: DECISION_KEYS_SCHEMA, signedBy, signedAt, values });
}

/** ⭐⭐⭐ THE RUN of the tool. */
export function runOwnerDecisionKeys(argv: readonly string[]): number {
  const options = parseOptions(argv);
  if (options.help) {
    process.stdout.write(`${USAGE}\n`);
    return 0;
  }
  if (options.digest !== null) {
    if (!fs.existsSync(options.digest)) {
      process.stderr.write(`decision_keys_file_missing: ${options.digest}\n`);
      return 1;
    }
    process.stdout.write(`${digestOfKeysFile(options.digest)}\n`);
    return 0;
  }
  if (!fs.existsSync(options.pack)) {
    process.stderr.write(`decision_keys_pack_missing: ${options.pack}\n`);
    return 1;
  }
  const pack = JSON.parse(fs.readFileSync(options.pack, 'utf8')) as PackPayload;
  const items = pack.items ?? [];

  // ⭐⭐⭐ THE GUARD: the drift stops everything before a file is written.
  const checked = guard(items, DECISION_KEYS);
  if (checked.drift.length > 0) {
    process.stderr.write(
      `OWNER DECISION KEYS GUARD FAILED: the pack drifted from the registry ⇒ ${checked.drift.join(' · ')}\n`,
    );
    return 1;
  }

  const payload = buildPayload(items, DECISION_KEYS, pack.totals, checked);
  const json = `${JSON.stringify(payload, null, 2)}\n`;
  const markdown = renderMarkdown(payload);
  const jsonPath = path.join(options.out, JSON_NAME);
  const mdPath = path.join(options.out, MD_NAME);

  if (options.check) {
    const currentJson = fs.existsSync(jsonPath) ? fs.readFileSync(jsonPath, 'utf8') : '';
    const currentMd = fs.existsSync(mdPath) ? fs.readFileSync(mdPath, 'utf8') : '';
    if (currentJson !== json || currentMd !== markdown) {
      process.stderr.write('OWNER DECISION KEYS CHECK FAILED: the files are not up to date\n');
      return 1;
    }
    process.stdout.write(`the registry is up to date: ${options.out}\n`);
    return 0;
  }

  fs.mkdirSync(options.out, { recursive: true });
  fs.writeFileSync(jsonPath, json, 'utf8');
  fs.writeFileSync(mdPath, markdown, 'utf8');
  const totals = payload['totals'] as Record<string, unknown>;
  const byType = totals['by_type'] as Record<string, number>;
  process.stdout.write(`the keys of the owner: ${String(totals['keys'])}\n`);
  for (const [type, count] of Object.entries(byType)) {
    process.stdout.write(`  the type ${type}: ${count}\n`);
  }
  process.stdout.write(`=== written: ${jsonPath}\n`);
  process.stdout.write(`=== written: ${mdPath}\n`);
  return 0;
}

/**
 * ⭐⭐⭐ IS THIS FILE THE ONE THE COMMAND CALLED?
 * ⭐⭐⭐ The two paths are compared AFTER the real path of each one
 * ⭐⭐⭐ ⇒ the tool runs when it is called through a link too.
 */
function isMainModule(): boolean {
  const invoked = process.argv[1];
  if (invoked === undefined) return false;
  const real = (file: string): string => {
    try {
      return fs.realpathSync(path.resolve(file));
    } catch {
      return path.resolve(file);
    }
  };
  return real(invoked) === real(import.meta.filename);
}

if (isMainModule()) {
  try {
    process.exitCode = runOwnerDecisionKeys(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`decision_keys_call_failed: ${(error as Error).message}\n`);
    process.exitCode = 2;
  }
}
