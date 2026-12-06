#!/usr/bin/env node
// ============================================================
// WASL AI — الموجة ١٤ (w14-E4) — حارس حزمة قرار الفوترة
// ------------------------------------------------------------
// ما الذي تعمله هذه الأداة:
//   node --experimental-strip-types tools/billing-decision-pack-check.ts
//        [--root <dir>] [--doc <file>] [--json]
//
// العقد:
//   ① الوثيقة هي المصدر الوحيد: البنية والأرقام والخانات تُقرأ منها
//      ⇒ ⇒ ⇒ والأداة لا تختار ولا ترتّب ولا تقترح.
//   ② كل رقم يحمل مصدراً وتاريخاً ⇒ ⇒ ⇒ فلا يصل رقم لا يقدر عليه أحد.
//   ③ خانات المالك فارغة ⇒ ⇒ ⇒ فلا أحد يوقّع باسم المالك.
//   ④ كل مسار مذكور موجود على القرص ⇒ ⇒ ⇒ فالسطر دليل لا وعد.
//   ⑤ كل بند من «ما الذي لن يعمل» يحمل سطر دليله ⇒ ⇒ ⇒ فالحكم مُقاس.
//   ⑥ مصدر الأداة نفسه يذكر مسار الوثيقة ⇒ ⇒ ⇒ فالحارس يعرف وثيقته.
//
// رموز الخروج (THE EXIT CODE CONTRACT):
//   0 = كل الفحوص نجحت
//   1 = عيب واحد على الأقل في الوثيقة
//   2 = قراءة غير ممكنة (الوثيقة أو مصدرها)
//
// محلي فقط: بلا شبكة وبلا قاعدة بيانات وبلا تشغيل اختبار.
// ============================================================

import fs from 'node:fs';
import path from 'node:path';

/**
 * مسار الوثيقة التي يحرسها هذا الحارس — مكتوب صراحةً في المصدر.
 * والسبب: الحارس الذي لا يذكر وثيقته في مصدره لا يمكن أن يُراجَع.
 */
export const DOC_RELATIVE = 'docs/billing-pilot-package/billing-decision-pack.md';

/** متغيّر البيئة الذي يوجّه الحارس إلى شجرة أخرى. */
export const REPO_ROOT_ENV = 'WASL_BILLING_PACK_REPO_ROOT';

/** الأقسام التي يجب أن تحملها الوثيقة. */
export const REQUIRED_SECTIONS: readonly string[] = [
  'ما في هذه الوثيقة وما ليس فيها',
  'ما هو البند',
  'ما يوجد اليوم في الكود',
  'الخيارات ومقايضاتها',
  'الأرقام بمصادرها وتواريخها',
  'ما الذي لن يعمل اليوم',
  'خانات المالك',
  'الحارس',
  'حالة البند',
];

/** عمود واحد في جدول. */
export interface ColumnSpec {
  readonly key: string;
  readonly headers: readonly string[];
}

/** أعمدة جدول «ما يوجد اليوم في الكود». */
export const CODE_COLUMNS: readonly ColumnSpec[] = [
  { key: 'index', headers: ['#'] },
  { key: 'what', headers: ['ما'] },
  { key: 'where', headers: ['الملف والسطر'] },
  { key: 'says', headers: ['ما يقوله'] },
];

/** أعمدة جدول «ما الذي لا يوجد». */
export const ABSENT_COLUMNS: readonly ColumnSpec[] = [
  { key: 'index', headers: ['#'] },
  { key: 'what', headers: ['ما'] },
  { key: 'verdict', headers: ['الحكم'] },
  { key: 'proof', headers: ['الدليل'] },
];

/** أعمدة جدول الخيارات. */
export const OPTIONS_COLUMNS: readonly ColumnSpec[] = [
  { key: 'index', headers: ['#'] },
  { key: 'option', headers: ['الخيار'] },
  { key: 'adds', headers: ['ما يضيفه'] },
  { key: 'costs', headers: ['ما يكلّفه'] },
  { key: 'blocks', headers: ['ما يعطّله في المستودع اليوم'] },
  { key: 'owner', headers: ['خانة المالك'] },
];

/** أعمدة جدول الأرقام. */
export const NUMBERS_COLUMNS: readonly ColumnSpec[] = [
  { key: 'name', headers: ['القياس'] },
  { key: 'value', headers: ['القيمة'] },
  { key: 'source', headers: ['المصدر'] },
  { key: 'date', headers: ['التاريخ'] },
];

/** أعمدة جدول خانات المالك. */
export const OWNER_COLUMNS: readonly ColumnSpec[] = [
  { key: 'index', headers: ['#'] },
  { key: 'item', headers: ['البند'] },
  { key: 'cell', headers: ['الخانة'] },
  { key: 'blocks', headers: ['ما الذي يمنعه'] },
  { key: 'owner', headers: ['القيمة'] },
];

/** أعمدة جدول التوقيع. */
export const SIGNATURE_COLUMNS: readonly ColumnSpec[] = [
  { key: 'name', headers: ['الخانة'] },
  { key: 'value', headers: ['القيمة'] },
  { key: 'date', headers: ['التاريخ'] },
  { key: 'signature', headers: ['توقيع المالك'] },
];

/** الكتل التي تقرأها الوثيقة وبنية كل جدول فيها. */
export interface BlockSpec {
  readonly key: string;
  readonly begin: string;
  readonly end: string;
  readonly columns: readonly ColumnSpec[];
}

export const BLOCKS: readonly BlockSpec[] = [
  { key: 'code-isolation', begin: 'CODE-ISOLATION:BEGIN', end: 'CODE-ISOLATION:END', columns: CODE_COLUMNS },
  { key: 'code-counters', begin: 'CODE-COUNTERS:BEGIN', end: 'CODE-COUNTERS:END', columns: CODE_COLUMNS },
  { key: 'code-cost', begin: 'CODE-COST:BEGIN', end: 'CODE-COST:END', columns: CODE_COLUMNS },
  { key: 'absent', begin: 'ABSENT:BEGIN', end: 'ABSENT:END', columns: ABSENT_COLUMNS },
  { key: 'options', begin: 'OPTIONS:BEGIN', end: 'OPTIONS:END', columns: OPTIONS_COLUMNS },
  { key: 'numbers', begin: 'NUMBERS:BEGIN', end: 'NUMBERS:END', columns: NUMBERS_COLUMNS },
  { key: 'owner', begin: 'OWNER:BEGIN', end: 'OWNER:END', columns: OWNER_COLUMNS },
  { key: 'signature', begin: 'SIGNATURE:BEGIN', end: 'SIGNATURE:END', columns: SIGNATURE_COLUMNS },
];

/** الكتلة التي تحمل بند «ما الذي لن يعمل». */
export const NOWORKS_BEGIN = 'NOWORKS:BEGIN';
export const NOWORKS_END = 'NOWORKS:END';

/** القواعد التي يحرسها الحارس. */
export const RULES = [
  'structure',
  'owner-cells',
  'number-without-source',
  'number-without-date',
  'path-missing',
  'evidence-missing',
  'recommendation-written',
  'doc-path',
] as const;

/** القيم التي تعني «لم يوقّع أحد هنا». */
export const EMPTY_CELL: ReadonlySet<string> = new Set([
  '',
  '-',
  '--',
  '—',
  '_',
  '__',
  '___',
  '____',
  '?',
  '؟',
  'لا شيء',
  'لا يوجد',
  'فارغ',
  'فارغة',
  'غير محدد',
  'لم يوقّع بعد',
]);

/** لفظ ترجيح — والترجيح ليس قرار المالك. */
export const FORBIDDEN_WORDS: readonly string[] = [
  'الأفضل',
  'أنصح',
  'ننصح',
  'الأحسن',
  'نختار',
  'المختار',
];

/** نمط المسار المذكور في الوثيقة. */
const PATH_PATTERN = /(?:docs|server|tools|tests)\/[A-Za-z0-9._\-/]+/g;

/** نمط المسار ومعه سطر. */
const PATH_WITH_LINE_PATTERN = /(?:docs|server|tools|tests)\/[A-Za-z0-9._\-/]+:\d+/g;

/** عيب واحد في الوثيقة. */
export interface Defect {
  readonly code: string;
  readonly subject: string;
  readonly detail: string;
}

/** تقرير الحارس. */
export interface Report {
  readonly ok: boolean;
  readonly doc: string;
  readonly root: string | null;
  readonly blocks: number;
  readonly numbers: number;
  readonly defects: readonly Defect[];
}

/** خيارات الفحص. */
export interface JudgeOptions {
  /** جذر الشجرة — ومنه تُقاس المسارات. */
  readonly root?: string | null;
  /** نص مصدر الحارس — والافتراضي هو مصدر هذا الملف. */
  readonly sourceText?: string | null;
}

/** تنظيف الخلية من زخارف الـmarkdown. */
export function normalizeCell(raw: string): string {
  return raw
    .trim()
    .replace(/[*\x60~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** هل الخانة فارغة؟ */
export function isEmptyCell(raw: string): boolean {
  return EMPTY_CELL.has(normalizeCell(raw));
}

/** هل الخانة تحمل رقماً؟ */
export function hasDigit(raw: string): boolean {
  return /\d/.test(normalizeCell(raw));
}

/** هل السطر فاصل جدول؟ */
export function isSeparatorRow(cells: readonly string[]): boolean {
  if (cells.length === 0) return false;
  return cells.every((cell) => /^:?-+:?$/.test(cell.trim()));
}

/** تقسيم سطر الجدول إلى خلاياه — والشرطة المائلة المُهرَّبة تبقى في مكانها. */
export function splitRow(line: string): string[] {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|')) return [];
  const body = trimmed.endsWith('|') ? trimmed.slice(1, -1) : trimmed.slice(1);
  return body.split(/(?<!\\)\|/).map((cell) => cell.replace(/\\\|/g, '|').trim());
}

/** جدول برأسه وصفوفه. */
export interface MarkdownTable {
  readonly headers: readonly string[];
  readonly rows: readonly (readonly string[])[];
}

/** كل جداول ملف markdown بترتيب ظهورها. */
export function scanTables(markdown: string): MarkdownTable[] {
  const tables: MarkdownTable[] = [];
  let headers: string[] | null = null;
  let rows: string[][] = [];
  const flush = (): void => {
    if (headers !== null) tables.push({ headers, rows });
    headers = null;
    rows = [];
  };
  for (const line of markdown.split(/\r?\n/)) {
    if (!line.trim().startsWith('|')) {
      flush();
      continue;
    }
    const cells = splitRow(line);
    if (isSeparatorRow(cells)) continue;
    if (headers === null) {
      headers = cells;
      continue;
    }
    rows.push(cells);
  }
  flush();
  return tables;
}

/** الكتلة بين علامتَيها — وnull حين لا توجد. */
export function extractBlock(markdown: string, begin: string, end: string): string | null {
  const lines = markdown.split(/\r?\n/);
  const start = lines.findIndex((line) => line.includes(begin));
  if (start < 0) return null;
  const stop = lines.findIndex((line, index) => index > start && line.includes(end));
  if (stop < 0) return null;
  return lines.slice(start + 1, stop).join('\n');
}

/** جدول الكتلة مع خريطة أعمدتها. */
export interface FormTable {
  readonly columns: Readonly<Record<string, number>>;
  readonly rows: readonly (readonly string[])[];
}

/** قراءة جدول كتلة — وكل عمود مطلوب يجب أن يكون موجوداً مرة واحدة. */
export function parseFormTable(block: string, specs: readonly ColumnSpec[]): FormTable | null {
  const lines = block.split(/\r?\n/).filter((line) => line.trim().startsWith('|'));
  if (lines.length === 0) return null;
  const headers = splitRow(lines[0] as string).map((header) => normalizeCell(header));
  if (lines.length < 2 || !isSeparatorRow(splitRow(lines[1] as string))) return null;
  const columns: Record<string, number> = {};
  for (const spec of specs) {
    const matches = headers
      .map((header, index) => (spec.headers.includes(header) ? index : -1))
      .filter((index) => index >= 0);
    if (matches.length === 0) return null;
    if (matches.length > 1) return null;
    columns[spec.key] = matches[0] as number;
  }
  const rows: string[][] = [];
  for (const line of lines.slice(2)) {
    const cells = splitRow(line);
    if (cells.every((cell) => cell.trim() === '')) continue;
    if (cells.length !== headers.length) return null;
    rows.push(cells);
  }
  if (rows.length === 0) return null;
  return { columns, rows };
}

/** خلية الصف تحت مفتاح العمود. */
export function cellOf(table: FormTable, row: readonly string[], key: string): string {
  const index = table.columns[key];
  if (index === undefined) return '';
  return row[index] ?? '';
}

/** المسارات المذكورة في نصّ — وبدون الأقنعة. */
export function pathsIn(text: string): string[] {
  const found: string[] = [];
  for (const match of text.matchAll(PATH_PATTERN)) {
    const value = match[0].replace(/[:.]+$/, '');
    if (value.includes('*')) continue;
    if (value.endsWith('/')) continue;
    found.push(value);
  }
  return [...new Set(found)];
}

/** الفحص كله — والحكم في نداء واحد. */
export function judge(text: string, docPath: string, options: JudgeOptions = {}): Report {
  const defects: Defect[] = [];
  const root = options.root ?? null;

  // القاعدة ١ — البنية: الأقسام والكتل والأعمدة.
  for (const section of REQUIRED_SECTIONS) {
    if (!text.includes(section)) {
      defects.push({
        code: 'structure',
        subject: section,
        detail: 'القسم المطلوب غير موجود في الوثيقة',
      });
    }
  }
  const tables: Record<string, FormTable | null> = {};
  for (const block of BLOCKS) {
    const body = extractBlock(text, block.begin, block.end);
    if (body === null) {
      defects.push({
        code: 'structure',
        subject: block.begin,
        detail: 'الكتلة المطلوبة غير موجودة في الوثيقة',
      });
      tables[block.key] = null;
      continue;
    }
    const parsed = parseFormTable(body, block.columns);
    if (parsed === null) {
      defects.push({
        code: 'structure',
        subject: block.begin,
        detail: 'جدول الكتلة ناقص عموداً أو ناقص صفاً أو ناقص فاصلاً',
      });
      tables[block.key] = null;
      continue;
    }
    tables[block.key] = parsed;
  }

  // القاعدة ٢ — خانات المالك فارغة.
  const ownerTargets: { key: string; column: string; where: string }[] = [
    { key: 'options', column: 'owner', where: 'جدول الخيارات' },
    { key: 'owner', column: 'owner', where: 'جدول خانات المالك' },
    { key: 'signature', column: 'value', where: 'جدول التوقيع' },
    { key: 'signature', column: 'date', where: 'جدول التوقيع' },
    { key: 'signature', column: 'signature', where: 'جدول التوقيع' },
  ];
  for (const target of ownerTargets) {
    const table = tables[target.key];
    if (table === null) continue;
    table.rows.forEach((row, index) => {
      const cell = cellOf(table, row, target.column);
      if (!isEmptyCell(cell)) {
        defects.push({
          code: 'owner-cells',
          subject: `${target.where} · الصف ${index + 1}`,
          detail: `خانة المالك تحمل «${normalizeCell(cell)}» بدل خانة فارغة`,
        });
      }
    });
  }

  // القاعدتان ٣ و٤ — كل رقم له مصدر في صفّه وتاريخ.
  const numbers = tables['numbers'];
  let numberCount = 0;
  if (numbers !== null) {
    numberCount = numbers.rows.length;
    numbers.rows.forEach((row, index) => {
      const where = `الصف ${index + 1}`;
      const value = normalizeCell(cellOf(numbers, row, 'value'));
      const source = normalizeCell(cellOf(numbers, row, 'source'));
      const date = normalizeCell(cellOf(numbers, row, 'date'));
      if (source === '') {
        defects.push({
          code: 'number-without-source',
          subject: where,
          detail: 'الصف بلا مصدر — ولا رقم بلا مصدر',
        });
      }
      if (hasDigit(value) && source === '') {
        defects.push({
          code: 'number-without-source',
          subject: where,
          detail: `الرقم «${value}» بلا مصدر في صفّه`,
        });
      }
      if (date === '') {
        defects.push({
          code: 'number-without-date',
          subject: where,
          detail: 'الصف بلا تاريخ',
        });
      } else if (!/^\d{4}-\d{2}-\d{2}$/.test(date) && !date.startsWith('غير متاح')) {
        defects.push({
          code: 'number-without-date',
          subject: where,
          detail: `التاريخ «${date}» ليس تاريخاً ولا «غير متاح»`,
        });
      }
    });
  }

  // القاعدة ٥ — كل مسار مذكور موجود على القرص.
  if (root !== null) {
    for (const mentioned of pathsIn(text)) {
      if (!fs.existsSync(path.join(root, mentioned))) {
        defects.push({
          code: 'path-missing',
          subject: mentioned,
          detail: 'المسار المذكور في الوثيقة غير موجود على القرص',
        });
      }
    }
  }

  // القاعدة ٦ — كل بند من «ما الذي لن يعمل» يحمل سطر دليله.
  const noworks = extractBlock(text, NOWORKS_BEGIN, NOWORKS_END);
  if (noworks === null) {
    defects.push({
      code: 'structure',
      subject: NOWORKS_BEGIN,
      detail: 'كتلة «ما الذي لن يعمل» غير موجودة في الوثيقة',
    });
  } else {
    const items = noworks
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => /^[٠-٩0-9]+[.)]/.test(line));
    if (items.length === 0) {
      defects.push({
        code: 'evidence-missing',
        subject: NOWORKS_BEGIN,
        detail: 'الكتلة لا تحمل بنداً مرقّماً',
      });
    }
    items.forEach((item, index) => {
      if (item.match(PATH_WITH_LINE_PATTERN) === null) {
        defects.push({
          code: 'evidence-missing',
          subject: `البند ${index + 1}`,
          detail: 'البند لا يحمل مساراً بسطر — والحكم بلا دليل لا يُكتب',
        });
      }
    });
  }

  // القاعدة ٧ — لا ترجيح مكتوب.
  for (const word of FORBIDDEN_WORDS) {
    if (text.includes(word)) {
      defects.push({
        code: 'recommendation-written',
        subject: word,
        detail: 'الوثيقة تحمل ترجيحاً — والاختيار قرار المالك',
      });
    }
  }

  // القاعدة ٨ — مصدر الحارس يذكر مسار الوثيقة.
  const sourceText =
    options.sourceText !== undefined && options.sourceText !== null
      ? options.sourceText
      : readOwnSource();
  if (sourceText === null) {
    defects.push({
      code: 'doc-path',
      subject: 'مصدر الحارس',
      detail: 'مصدر الحارس لم يُقرأ',
    });
  } else if (!sourceText.includes(DOC_RELATIVE)) {
    defects.push({
      code: 'doc-path',
      subject: DOC_RELATIVE,
      detail: 'مصدر الحارس لا يذكر مسار الوثيقة صراحةً',
    });
  }

  return {
    ok: defects.length === 0,
    doc: docPath,
    root,
    blocks: BLOCKS.length,
    numbers: numberCount,
    defects,
  };
}

/** قراءة مصدر هذا الملف — وتُعيد null حين لا يُقرأ. */
export function readOwnSource(): string | null {
  try {
    return fs.readFileSync(import.meta.filename, 'utf8');
  } catch {
    return null;
  }
}

/** جذر الشجرة — من المتغيّر أو من مجلد الأداة. */
export function resolveRoot(start: string = import.meta.dirname): string {
  const override = process.env[REPO_ROOT_ENV];
  if (override !== undefined && override !== '') return path.resolve(override);
  return path.resolve(start, '..');
}

/** خيارات سطر الأوامر. */
export interface CliOptions {
  readonly root: string;
  readonly doc: string;
  readonly asJson: boolean;
}

/** قراءة خيارات سطر الأوامر. */
export function parseCli(argv: readonly string[]): CliOptions | { readonly error: string } {
  const base = resolveRoot();
  let root = base;
  let doc = path.join(base, ...DOC_RELATIVE.split('/'));
  let asJson = false;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index] as string;
    if (argument === '--root') {
      root = path.resolve(argv[index + 1] ?? '');
      doc = path.join(root, ...DOC_RELATIVE.split('/'));
      index += 1;
    } else if (argument === '--doc') {
      doc = path.resolve(argv[index + 1] ?? '');
      index += 1;
    } else if (argument === '--json') {
      asJson = true;
    } else if (argument === '--help' || argument === '-h') {
      return { error: 'help' };
    } else {
      return { error: `غير معروف: ${argument}` };
    }
  }
  return { root, doc, asJson };
}

/** تشغيل الحارس. */
export function main(argv: readonly string[]): number {
  const parsed = parseCli(argv);
  if ('error' in parsed) {
    if (parsed.error === 'help') {
      process.stdout.write(
        'usage: billing-decision-pack-check [--root <dir>] [--doc <file>] [--json]\n',
      );
      return 0;
    }
    process.stderr.write(`${parsed.error}\n`);
    return 2;
  }
  let markdown: string;
  try {
    markdown = fs.readFileSync(parsed.doc, 'utf8');
  } catch {
    process.stderr.write(`لم تُقرأ الوثيقة ${parsed.doc}\n`);
    return 2;
  }
  const report = judge(markdown, parsed.doc, { root: parsed.root });
  if (parsed.asJson) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    return report.ok ? 0 : 1;
  }
  if (report.ok) {
    process.stdout.write(
      `لا ملاحظة: ${report.blocks} كتلة · ${report.numbers} رقماً بمصدره وتاريخه · وخانات المالك فارغة.\n`,
    );
    return 0;
  }
  process.stdout.write(`العيوب: ${report.defects.length}\n`);
  for (const defect of report.defects) {
    process.stdout.write(`   [${defect.code}] ${defect.subject} — ${defect.detail}\n`);
  }
  return 1;
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  process.exit(main(process.argv.slice(2)));
}
