#!/usr/bin/env node
// ============================================================
// WASL AI — الموجة ١٤ (w14-e5) — حارس حزمة قرار النواة
// ------------------------------------------------------------
// اللي بيعمله الملف:
//   node --experimental-strip-types tools/core-decision-pack-check.ts [--root <dir>] [--doc <file>] [--json]
//
// الوثيقة اللي بيحكمها:
//   `docs/core-pilot-package/core-decision-pack.md`
//   المسار معلن هنا مرة واحدة ومش متخمن.
//   البندان `pf-34` (ترقية النواة) و `pf-35` (توسيع `src/core/`)
//   ولكل بند بلوك مستقل وخانات توقيع مستقلة
//   ⇒ ⇒ ⇒ والمالك بيوقّع كل بند لوحده.
//
// العقد (ترتيب القواعد هو ترتيب الكود):
//   ① البنية موجودة ⇒ ⇒ ⇒ فوثيقة ناقصة قسم أو بند أو خيار
//      أو خانة بتتبعت بالاسم.
//   ② خانات المالك فاضية ⇒ ⇒ ⇒ فمحدش بيوقّع باسم المالك.
//   ③ كل استشهاد بيتحل ⇒ ⇒ ⇒ فسطر `file:line` اللي اتزحلق
//      بيتسمّى، مش بيتصدّق.
//   ④ التوصية توصية ⇒ ⇒ ⇒ والاختيار قرار المالك وحده.
//
// رموز الخروج (THE EXIT CODE CONTRACT):
//   0 = كل الفحوص عدّت.
//   1 = عيب واحد على الأقل في الوثيقة
//       (والوثيقة الناقصة عيب كمان).
//   2 = نداء غلط (وسيط مش معروف).
//
// محلي بس: بلا شبكة، وبلا قاعدة بيانات، وبلا تشغيل اختبار، وبلا كتابة.
// ============================================================

import fs from 'node:fs';
import path from 'node:path';

/** The document of the pack — the path is declared HERE. */
export const DOC_RELATIVE = path.join('docs', 'core-pilot-package', 'core-decision-pack.md');

/** The sections that the document must carry (the needle is inside the heading). */
export const REQUIRED_SECTIONS: readonly string[] = [
  'ما هذا الملف',
  'البندان وحالتهما',
  'ما الذي يحمي النواة اليوم',
  'ما الذي يتغير لو رُفع التجميد',
  'البند `pf-34`',
  'البند `pf-35`',
  'الأرقام ومصادرها',
  'حدود هذا الملف',
];

/** The three options that every item must carry. */
export const REQUIRED_OPTIONS: readonly string[] = ['الخيار (أ)', 'الخيار (ب)', 'الخيار (ج)'];

/** The heading that the block of every item must carry. */
export const REQUIRED_INSIDE_ITEM: readonly string[] = ['ما لن يعمل'];

/** The fields that the owner signs, for EVERY item, in this order. */
export const REQUIRED_FIELDS: readonly string[] = [
  'القرار في هذا البند',
  'الخيار المختار',
  'نصّ التوجيه',
  'اسم المالك',
  'تاريخ القرار',
  'التوقيع',
  'ملاحظات',
];

/** The two items of the pack. */
export const ITEM_IDS: readonly string[] = ['pf-34', 'pf-35'];

/** The marker that opens the block of one item. */
export const ITEM_BEGIN = 'CORE-ITEM:BEGIN';

/** The marker that closes the block of one item. */
export const ITEM_END = 'CORE-ITEM:END';

/** The marker that opens the table of the fields of the owner. */
export const OWNER_BEGIN = 'OWNER-FIELDS:BEGIN';

/** The marker that closes the table of the fields of the owner. */
export const OWNER_END = 'OWNER-FIELDS:END';

/** The marker that opens the recommendation of one item. */
export const RECOMMENDATION_BEGIN = 'RECOMMENDATION:BEGIN';

/** The marker that closes the recommendation of one item. */
export const RECOMMENDATION_END = 'RECOMMENDATION:END';

/** The label that every recommendation must carry. */
export const RECOMMENDATION_LABEL = 'التوصية';

/** The value that says that the owner did not decide yet. */
export const EMPTY_FIELD = '____';

/** The codes of the defects that this guard reports. */
export const DEFECT_CODES = {
  documentMissing: 'document-missing',
  documentUnreadable: 'document-unreadable',
  sectionMissing: 'section-missing',
  itemMissing: 'item-missing',
  optionMissing: 'option-missing',
  insideItemMissing: 'inside-item-missing',
  recommendationMissing: 'recommendation-missing',
  recommendationUnlabelled: 'recommendation-unlabelled',
  recommendationWithoutOption: 'recommendation-without-option',
  ownerFieldsMissing: 'owner-fields-missing',
  ownerFieldMissing: 'owner-field-missing',
  ownerFieldFilled: 'owner-field-filled',
  ownerFieldUnexpected: 'owner-field-unexpected',
  citationMissing: 'citation-missing',
  citationStale: 'citation-stale',
} as const;

export type DefectCode = (typeof DEFECT_CODES)[keyof typeof DEFECT_CODES];

/** One defect of the document. */
export interface Defect {
  readonly code: DefectCode;
  readonly subject: string;
  readonly detail: string;
}

/** The report of the tool. */
export interface Report {
  readonly ok: boolean;
  readonly items: number;
  readonly fields: number;
  readonly citations: number;
  readonly defects: readonly Defect[];
}

/** One citation of the document — a `file:line` written in a code span. */
export interface Citation {
  readonly file: string;
  readonly line: number;
  readonly lastLine: number;
}

/** Is the line a heading of the document? */
function isHeading(line: string): boolean {
  return line.trim().startsWith('#');
}

/** Does any heading of the text carry the needle? */
export function hasSection(text: string, needle: string): boolean {
  return text.split('\n').some((line) => isHeading(line) && line.includes(needle));
}

/** The body of the block that the markers open, or null. */
export function blockBetween(text: string, begin: string, end: string, id: string): string | null {
  const startMarker = `${begin} ${id}`;
  const endMarker = `${end} ${id}`;
  const start = text.indexOf(startMarker);
  if (start === -1) return null;
  const from = start + startMarker.length;
  const stop = text.indexOf(endMarker, from);
  if (stop === -1) return null;
  return text.slice(from, stop);
}

/** The rows of the table that the text carries. */
export function tableRows(text: string): string[] {
  const rows: string[] = [];
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('|')) {
      if (rows.length > 0) break;
      continue;
    }
    if (/^\|[\s|:-]+\|$/.test(trimmed)) continue;
    rows.push(trimmed);
  }
  return rows;
}

/** The cells of one row of a table. */
export function cellsOf(row: string): string[] {
  return row.split('|').slice(1).map((cell) => cell.trim());
}

/** Is the cell of the owner empty? */
export function isEmptyCell(value: string): boolean {
  return value.replace(/[\s_`´\-–—/\\.]/g, '') === '';
}

/** The citations of the document — every `file:line` in a code span. */
export function citationsOf(text: string): Citation[] {
  const found: Citation[] = [];
  const spans = text.match(/`[^`\n]+`/g) ?? [];
  for (const span of spans) {
    const inner = span.slice(1, -1);
    const match = inner.match(/^([^\s:]+):(\d+)(?:-(\d+))?$/);
    if (!match) continue;
    const first = Number(match[2]);
    const last = match[3] === undefined ? first : Number(match[3]);
    if (!Number.isFinite(first) || !Number.isFinite(last)) continue;
    found.push({ file: match[1] as string, line: first, lastLine: last });
  }
  return found;
}

/** The number of lines of a file of the tree. */
function lineCountOf(file: string): number {
  const text = fs.readFileSync(file, 'utf8');
  return text.split('\n').length;
}

/** The judgement of the document. */
export function judge(text: string, docPath: string, root: string): Report {
  const defects: Defect[] = [];

  // ① THE STRUCTURE.
  for (const section of REQUIRED_SECTIONS) {
    if (!hasSection(text, section)) {
      defects.push({
        code: DEFECT_CODES.sectionMissing,
        subject: section,
        detail: 'the document carries no heading of this section',
      });
    }
  }

  let items = 0;
  let fields = 0;

  for (const id of ITEM_IDS) {
    const block = blockBetween(text, ITEM_BEGIN, ITEM_END, id);
    if (block === null) {
      defects.push({
        code: DEFECT_CODES.itemMissing,
        subject: id,
        detail: 'the document carries no block of this item',
      });
      continue;
    }
    items += 1;

    for (const option of REQUIRED_OPTIONS) {
      if (!block.includes(option)) {
        defects.push({
          code: DEFECT_CODES.optionMissing,
          subject: `${id} · ${option}`,
          detail: 'the block of the item carries no such option',
        });
      }
    }

    for (const needle of REQUIRED_INSIDE_ITEM) {
      if (!hasSection(block, needle)) {
        defects.push({
          code: DEFECT_CODES.insideItemMissing,
          subject: `${id} · ${needle}`,
          detail: 'the block of the item carries no heading of this part',
        });
      }
    }

    const recommendation = blockBetween(block, RECOMMENDATION_BEGIN, RECOMMENDATION_END, id);
    if (recommendation === null || recommendation.trim() === '') {
      defects.push({
        code: DEFECT_CODES.recommendationMissing,
        subject: id,
        detail: 'the item carries no recommendation — a recommendation is not a decision',
      });
    } else if (!recommendation.includes(RECOMMENDATION_LABEL)) {
      defects.push({
        code: DEFECT_CODES.recommendationUnlabelled,
        subject: id,
        detail: 'the recommendation of the item lost its label — a recommendation is not a decision',
      });
    } else if (!REQUIRED_OPTIONS.some((option) => recommendation.includes(option))) {
      defects.push({
        code: DEFECT_CODES.recommendationWithoutOption,
        subject: id,
        detail: 'the recommendation of the item names no option — a recommendation points at one',
      });
    }

    const ownerBlock = blockBetween(block, OWNER_BEGIN, OWNER_END, id);
    if (ownerBlock === null) {
      defects.push({
        code: DEFECT_CODES.ownerFieldsMissing,
        subject: id,
        detail: 'the item carries no table of the fields of the owner',
      });
      continue;
    }

    const rows = tableRows(ownerBlock).filter((row) => {
      const cells = cellsOf(row);
      return cells[1] !== 'الخانة' && cells[1] !== '#';
    });
    for (const label of REQUIRED_FIELDS) {
      const row = rows.find((candidate) => cellsOf(candidate)[1] === label);
      if (!row) {
        defects.push({
          code: DEFECT_CODES.ownerFieldMissing,
          subject: `${id} · ${label}`,
          detail: 'the table of the owner carries no such field',
        });
        continue;
      }
      fields += 1;
      const value = cellsOf(row)[2] ?? '';
      if (!isEmptyCell(value)) {
        defects.push({
          code: DEFECT_CODES.ownerFieldFilled,
          subject: `${id} · ${label}`,
          detail: 'the field of the owner is filled — the signature belongs to the owner',
        });
      }
    }
    for (const row of rows) {
      const label = cellsOf(row)[1] ?? '';
      if (!REQUIRED_FIELDS.includes(label)) {
        defects.push({
          code: DEFECT_CODES.ownerFieldUnexpected,
          subject: `${id} · ${label}`,
          detail: 'the table of the owner carries a field that the pack does not declare',
        });
      }
    }
  }

  // ③ THE CITATIONS.
  const citations = citationsOf(text);
  for (const citation of citations) {
    if (citation.file.startsWith('/') || citation.file.includes('..')) {
      defects.push({
        code: DEFECT_CODES.citationMissing,
        subject: `${citation.file}:${citation.line}`,
        detail: 'the citation points outside the tree',
      });
      continue;
    }
    const file = path.resolve(root, citation.file);
    if (!file.startsWith(path.resolve(root) + path.sep) || !fs.existsSync(file)) {
      defects.push({
        code: DEFECT_CODES.citationMissing,
        subject: `${citation.file}:${citation.line}`,
        detail: 'the cited file is not in the tree',
      });
      continue;
    }
    const count = lineCountOf(file);
    if (citation.line > count || citation.lastLine > count) {
      defects.push({
        code: DEFECT_CODES.citationStale,
        subject: `${citation.file}:${citation.line}`,
        detail: `the cited line is beyond the end of the file (${count} lines)`,
      });
    }
  }

  return {
    ok: defects.length === 0,
    items,
    fields,
    citations: citations.length,
    defects,
  };
}

/** The options of the command. */
export interface CliOptions {
  readonly doc: string;
  readonly root: string;
  readonly asJson: boolean;
}

/** The reading of the options. */
export function parseCli(argv: readonly string[]): CliOptions | { readonly error: string } {
  const root = path.resolve(import.meta.dirname, '..');
  let doc = path.resolve(root, DOC_RELATIVE);
  let tree = root;
  let docGiven = false;
  let asJson = false;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--doc') {
      doc = path.resolve(argv[index + 1] ?? '');
      docGiven = true;
      index += 1;
    } else if (argument === '--root') {
      tree = path.resolve(argv[index + 1] ?? '');
      if (!docGiven) doc = path.resolve(tree, DOC_RELATIVE);
      index += 1;
    } else if (argument === '--json') {
      asJson = true;
    } else if (argument === '--help' || argument === '-h') {
      return { error: 'help' };
    } else {
      return { error: `unknown argument: ${argument}` };
    }
  }
  return { doc, root: tree, asJson };
}

/** The run of the tool. */
export function main(argv: readonly string[]): number {
  const parsed = parseCli(argv);
  if ('error' in parsed) {
    if (parsed.error === 'help') {
      process.stdout.write(
        'usage: core-decision-pack-check [--root <dir>] [--doc <file>] [--json]\n',
      );
      return 0;
    }
    process.stderr.write(`${parsed.error}\n`);
    return 2;
  }
  if (!fs.existsSync(parsed.doc)) {
    const report: Report = {
      ok: false,
      items: 0,
      fields: 0,
      citations: 0,
      defects: [
        {
          code: DEFECT_CODES.documentMissing,
          subject: parsed.doc,
          detail: 'the pack of the core is not on the disk',
        },
      ],
    };
    if (parsed.asJson) {
      process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
      return 1;
    }
    process.stdout.write(`the defects: ${report.defects.length}\n`);
    process.stdout.write(
      `   - ${report.defects[0]?.code} · ${parsed.doc} — the pack of the core is not on the disk\n`,
    );
    return 1;
  }
  const report = judge(fs.readFileSync(parsed.doc, 'utf8'), parsed.doc, parsed.root);
  if (parsed.asJson) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    return report.ok ? 0 : 1;
  }
  if (report.ok) {
    process.stdout.write(
      `لا ملاحظة: ${report.items} بنداً · ${report.fields} خانة للمالك فارغة · ${report.citations} استشهاداً كلّها صحيحة\n`,
    );
    return 0;
  }
  process.stdout.write(`the defects: ${report.defects.length}\n`);
  for (const defect of report.defects) {
    process.stdout.write(`   - ${defect.code} · ${defect.subject} — ${defect.detail}\n`);
  }
  return 1;
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  process.exit(main(process.argv.slice(2)));
}
