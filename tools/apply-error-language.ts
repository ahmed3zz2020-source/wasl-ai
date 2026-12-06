// ============================================================
// WASL AI — الموجة السادسة (w6-3) — أداة تطبيق لغة رسالة الخطأ
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE DOES
//   ① it reads the signed table of the proposal
//      (`docs/wave6/error-language/error-language.json`) and shows
//      what WOULD change in `server/api/server.ts`,
//   ② with `--apply` it writes the Arabic text — ⭐ BUT ONLY after
//      the owner signed (`--signature`) AND the sha256 of the file
//      is the one that the table was built on,
//   ③ it writes ONE file and ONE file only: `server/api/server.ts`.
// ⛔⭐⭐ WITHOUT `--apply` IT NEVER WRITES ANYTHING (the default is
//    the preview) ⇐ the proposal does NOT change the product.
// ⛔⭐⭐ WITHOUT `--signature` IT REFUSES TO WRITE ANYTHING ⇐ the
//    decision of the language is the decision of the owner.
// ⛔ It NEVER opens a network, a server or a database.
// ⭐ EXIT CODES (a correct exit code is part of the contract):
//   0 ⇒ the preview ran, or the apply succeeded,
//   1 ⇒ a guard REFUSED (no signature · the sha256 of the file is
//        not the one of the table · a text is no longer at its place)
//        ⇒ NOTHING was written,
//   2 ⇒ the arguments or the files are wrong (nothing was read).
// ============================================================

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

// ------------------------------------------------------------ the model

/** ⭐ One site of the table of the proposal. */
interface PlannedSite {
  readonly line: number;
  readonly classification: string;
  readonly current: string;
  readonly proposed_ar: string;
  readonly sha256: string;
  readonly file: string;
  readonly route: string | null;
  readonly reach: string;
  readonly form: string;
  readonly action: string;
  readonly reason: string;
  readonly expression: string;
  readonly applicable: boolean;
  readonly source_file: string;
  readonly span_start: number;
  readonly span_end: number;
}

/** ⭐ The table of the proposal (the JSON of the task). */
interface Plan {
  readonly file: string;
  readonly sha256: string;
  readonly sites: readonly PlannedSite[];
}

/** ⭐ The one replacement of the apply. */
interface Replacement {
  readonly line: number;
  readonly from: string;
  readonly to: string;
  readonly spanStart: number;
  readonly spanEnd: number;
}

// ------------------------------------------------------------ the helpers

/** ⭐ The sha256 of a buffer. */
export function sha256Of(data: Buffer | string): string {
  return crypto.createHash('sha256').update(typeof data === 'string' ? Buffer.from(data, 'utf8') : data).digest('hex');
}

/** ⭐ The literal of a text, as the file writes it (the style of the file). */
export function literalOf(text: string): string {
  const escaped = text.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  return `'${escaped}'`;
}

/** ⭐ The sites that the apply would change (the texts that live in the file). */
export function applicableSites(plan: Plan): PlannedSite[] {
  return plan.sites.filter((site) => site.action === 'translate' && site.applicable === true && site.proposed_ar.length > 0);
}

/** ⭐ The sites that the apply would NOT change (the texts of another file). */
export function foreignSites(plan: Plan): PlannedSite[] {
  return plan.sites.filter((site) => site.action === 'translate' && site.applicable !== true);
}

/** ⭐ The replacements of the apply (the bytes of the file are checked). */
export function buildReplacements(plan: Plan, raw: Buffer): { replacements: Replacement[]; broken: PlannedSite[] } {
  const replacements: Replacement[] = [];
  const broken: PlannedSite[] = [];
  for (const site of applicableSites(plan)) {
    const slice = raw.subarray(site.span_start, site.span_end).toString('utf8');
    const expected = literalOf(site.current);
    if (slice !== expected) {
      broken.push(site);
      continue;
    }
    replacements.push({
      line: site.line,
      from: site.current,
      to: site.proposed_ar,
      spanStart: site.span_start,
      spanEnd: site.span_end,
    });
  }
  return { replacements, broken };
}

/** ⭐ The new content of the file (the replacements are applied from the end). */
export function applyReplacements(raw: Buffer, replacements: readonly Replacement[]): Buffer {
  const ordered = [...replacements].sort((left, right) => right.spanStart - left.spanStart);
  const pieces: Buffer[] = [];
  let cursor = 0;
  for (const item of ordered) {
    pieces.push(raw.subarray(cursor, item.spanStart));
    pieces.push(Buffer.from(literalOf(item.to), 'utf8'));
    cursor = item.spanEnd;
  }
  pieces.push(raw.subarray(cursor));
  return Buffer.concat(pieces);
}

// ------------------------------------------------------------ the command

/** ⭐ The command of the tool. */
export function main(argv: readonly string[]): number {
  const args = [...argv];
  let repo = path.resolve(import.meta.dirname, '..');
  let planPath = '';
  let file = '';
  let apply = false;
  let signature = '';
  while (args.length > 0) {
    const arg = args.shift() as string;
    if (arg === '--repo') repo = path.resolve(args.shift() ?? '.');
    else if (arg === '--plan') planPath = path.resolve(args.shift() ?? '.');
    else if (arg === '--file') file = path.resolve(args.shift() ?? '.');
    else if (arg === '--apply') apply = true;
    else if (arg === '--signature') signature = (args.shift() ?? '').trim();
    else if (arg === '--help' || arg === '-h') {
      process.stdout.write(
        'usage: apply-error-language.ts [--repo <dir>] [--plan <path>] [--file <path>] [--apply] [--signature <name>]\n',
      );
      return 0;
    } else {
      process.stderr.write(`الوسيط غير معروف: ${arg}\n`);
      return 2;
    }
  }

  // ⭐⭐ The ONE file that the tool may write.
  const allowed = path.join(repo, 'server', 'api', 'server.ts');
  const target = file ? path.resolve(file) : allowed;
  if (target !== allowed) {
    process.stderr.write(`مرفوض: الملف الوحيد المسموح هو ${allowed}\n`);
    return 1;
  }
  if (!fs.existsSync(target)) {
    process.stderr.write(`الملف غير موجود: ${target}\n`);
    return 2;
  }

  const planFile = planPath || path.join(repo, 'docs', 'wave6', 'error-language', 'error-language.json');
  if (!fs.existsSync(planFile)) {
    process.stderr.write(`جدول المقترح غير موجود: ${planFile}\n`);
    return 2;
  }
  let plan: Plan;
  try {
    plan = JSON.parse(fs.readFileSync(planFile, 'utf8')) as Plan;
  } catch {
    process.stderr.write(`جدول المقترح غير صالح: ${planFile}\n`);
    return 2;
  }

  const raw = fs.readFileSync(target);
  const sha = sha256Of(raw);

  // ⭐⭐⭐ GUARD ONE: the file must be the file the table was built on.
  if (plan.sha256 !== sha) {
    process.stderr.write(
      `مرفوض: بصمة الملف تغيّرت — الجدول مبني على ${plan.sha256} والملف الآن ${sha}\n` +
        'شغّل tools/error-language-audit.ts من جديد قبل أي تطبيق.\n',
    );
    return 1;
  }

  const { replacements, broken } = buildReplacements(plan, raw);
  const foreign = foreignSites(plan);

  process.stdout.write(`الملف: ${path.relative(repo, target)}\n`);
  process.stdout.write(`البصمة: ${sha}\n`);
  process.stdout.write(`وضع العرض: ${apply ? 'تطبيق' : 'عرض فقط (لا كتابة)'}\n`);
  process.stdout.write(`التبديلات داخل الملف: ${replacements.length}\n`);
  for (const item of replacements) {
    process.stdout.write(`  ${target}:${item.line} · ${JSON.stringify(item.from)} ⇒ ${JSON.stringify(item.to)}\n`);
  }
  if (foreign.length > 0) {
    process.stdout.write(`نصوص تعيش في ملف آخر (لا يطبّقها هذا الملف): ${foreign.length}\n`);
    for (const item of foreign) {
      process.stdout.write(`  ${item.file}:${item.line} · النصّ في ${item.source_file} · ${item.reason}\n`);
    }
  }

  // ⭐⭐⭐ GUARD TWO: a text that is no longer at its place.
  if (broken.length > 0) {
    process.stderr.write(`مرفوض: ${broken.length} نصّ ليس في مكانه — لم يُكتب شيء\n`);
    return 1;
  }

  // ⭐⭐⭐ WITHOUT `--apply` NOTHING IS WRITTEN (the default).
  if (!apply) {
    process.stdout.write('لم يُكتب أي ملف — شغّل الأداة مع --apply بعد توقيع المالك.\n');
    return 0;
  }

  // ⭐⭐⭐ GUARD THREE: the signature of the owner.
  if (signature === '') {
    process.stderr.write('مرفوض: لا توقيع المالك — لم يُكتب أي ملف.\n');
    return 1;
  }

  const next = applyReplacements(raw, replacements);
  fs.writeFileSync(target, next);
  process.stdout.write(`كُتب: ${target} (${replacements.length} نصّ عربي) — بتوقيع ${signature}\n`);
  return 0;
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
