#!/usr/bin/env node
// ============================================================
// WASL AI — WAVE 14 (w14-e1) — the guard of the decision pack of the channel
// ------------------------------------------------------------
// WHAT THIS TOOL DOES
//   node --experimental-strip-types tools/channel-decision-pack-check.ts [--root <dir>] [--doc <file>] [--json]
//
// THE CONTRACT
//   ① THE DOCUMENT IS THE SINGLE SOURCE: the pack of the decision of the
//      channel of the item `pf-13` lives in
//      `docs/channel-pilot-package/channel-decision-pack.md`
//      ⇒ ⇒ ⇒ and this tool never decides for the owner;
//   ② EVERY NUMBER CARRIES A SOURCE AND A DATE ⇒ ⇒ ⇒ so a number that
//      nobody can verify never reaches the pack;
//   ③ EVERY CLAIM OF THE TREE CARRIES A LINE ⇒ ⇒ ⇒ and the line is
//      checked against the file itself ⇒ ⇒ ⇒ so the state of the code is
//      read and not remembered;
//   ④ THE CELL OF THE OWNER IS EMPTY ⇒ ⇒ ⇒ so nobody signs in the name
//      of the owner;
//   ⑤ THE STRUCTURE IS COMPLETE ⇒ ⇒ ⇒ so the pack holds the item, the
//      state of the tree, the options, the numbers, what will not work
//      and the blanks of the owner.
//
// THE EXIT CODES
//   0 = every check passed,
//   1 = at least one defect in the document,
//   2 = a bad call (the document cannot be read).
//
// ⛔ LOCAL ONLY: no network, no database, no test run.
// ============================================================

import fs from 'node:fs';
import path from 'node:path';

/** The document that this tool judges. */
const DOC_FILE = 'docs/channel-pilot-package/channel-decision-pack.md';

/** The sections that the pack must carry — the number of every section. */
const REQUIRED_SECTIONS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧'];

/** The word that every heading of a section must carry with its number. */
const SECTION_WORDS: Readonly<Record<string, string>> = {
  '٤': 'الأرقام',
  '٥': 'لن يعمل',
  '٦': 'المالك',
};

/** The number of the options of the section three. */
const EXPECTED_OPTIONS = 3;

/** The least number of the rows of the table of the numbers. */
const MINIMUM_NUMBERS = 8;

/** The least number of the rows of the table of what will not work. */
const MINIMUM_WONT_WORK = 6;

/** The least number of the rows of one table of an option. */
const MINIMUM_OPTION_ROWS = 8;

/** The cell of the owner — it must stay empty. */
const OWNER_CELL = '____';

/** The phrases that would be a decision or a claim of an execution. */
const FORBIDDEN_PHRASES = [
  'الخيار المختار',
  'تم اختيار',
  'تم التعاقد',
  'تم الشراء',
  'تم الدفع',
  'تم التسجيل',
  'تم التنفيذ',
  'تم إغلاق البند',
  'done: true',
  'نعتمد',
  'سنعتمد',
];

/** The squares and the marks of a box — they are forbidden in the pack. */
const BOX_CHARACTER = /[\u25A0-\u25FF\u2610-\u2613\u2705\u270E\u2713\u2714\u2B1B\u2B1C]/u;

/** A citation of the repository: the file and the line (or the range). */
const CITATION = /([A-Za-z0-9_./-]+\.[A-Za-z0-9]+):(\d+)(?:-(\d+))?/g;

/** A date: the day and the month and the year. */
const DATE = /(?:[٠-٩0-9]{1,2})\s*\/\s*(?:[٠-٩0-9]{1,2})\s*\/\s*(?:[٠-٩0-9]{4})|(?:٢٠٢٦|[0-9]{4})-(?:[٠-٩0-9]{1,2})-(?:[٠-٩0-9]{1,2})/;

/** One defect of the document. */
export interface Defect {
  readonly code: string;
  readonly subject: string;
  readonly detail: string;
}

/** The report of the tool. */
export interface Report {
  readonly ok: boolean;
  readonly document: string;
  readonly sections: number;
  readonly options: number;
  readonly numbers: number;
  readonly citations: number;
  readonly ownerCells: number;
  readonly defects: readonly Defect[];
}

/** One table of the document: the header and the rows. */
interface Table {
  readonly header: readonly string[];
  readonly rows: readonly (readonly string[])[];
}

/** The cells of one line of a table. */
function cellsOf(line: string): string[] {
  const parts = line.split('|');
  return parts.slice(1, parts.length - 1).map((cell) => cell.trim());
}

/** Every table of the document. */
function tablesOf(text: string): Table[] {
  const out: Table[] = [];
  let block: string[] = [];
  const flush = (): void => {
    if (block.length >= 2) {
      const header = cellsOf(block[0] as string);
      const rows: string[][] = [];
      for (const line of block.slice(1)) {
        if (/^\|[\s|:-]+\|$/.test(line.trim())) continue;
        rows.push(cellsOf(line));
      }
      out.push({ header, rows });
    }
    block = [];
  };
  for (const line of text.split('\n')) {
    if (line.trim().startsWith('|')) {
      block.push(line);
      continue;
    }
    flush();
  }
  flush();
  return out;
}

/** The tables whose header carries every one of the needles — the needle is a part of the cell. */
function tablesWith(tables: readonly Table[], ...needles: readonly string[]): Table[] {
  return tables.filter((table) =>
    needles.every((needle) => table.header.some((cell) => cell.includes(needle))),
  );
}

/** The cell without the marks of the format: the marks of the code and the space. */
function bare(cell: string): string {
  return cell.replace(/[`\s]/g, '');
}

/** The cell without any content: only the underscores and the slashes may stay. */
function empty(cell: string): boolean {
  return cell.replace(/[`\s_/]/g, '') === '';
}

/** The number of a section and the text of its heading. */
function headingsOf(text: string): { number: string; text: string }[] {
  const out: { number: string; text: string }[] = [];
  for (const match of text.matchAll(/^##\s+([٠-٩0-9]+)\s*[.．]\s*(.*)$/gm)) {
    out.push({ number: match[1] as string, text: match[2] ?? '' });
  }
  return out;
}

/** The number of the section that carries the word. */
function hasHeading(headings: readonly { number: string; text: string }[], number: string, word: string): boolean {
  return headings.some((heading) => heading.number === number && heading.text.includes(word));
}

/** Does the cell carry a citation of the repository? */
function citationsOf(cell: string): { file: string; from: number; to: number }[] {
  const out: { file: string; from: number; to: number }[] = [];
  for (const match of cell.matchAll(CITATION)) {
    const from = Number(match[2]);
    const to = match[3] === undefined ? from : Number(match[3]);
    out.push({ file: match[1] as string, from, to });
  }
  return out;
}

/** The judgment of the document. */
export function judge(text: string, docPath: string, root: string): Report {
  const defects: Defect[] = [];
  const tables = tablesOf(text);

  // ① THE STRUCTURE: the eight sections and the words that name them.
  const headings = headingsOf(text);
  for (const required of REQUIRED_SECTIONS) {
    if (!headings.some((heading) => heading.number === required)) {
      defects.push({
        code: 'section_missing',
        subject: 'section ' + required,
        detail: 'the pack carries no section with this number',
      });
    }
  }
  for (const [number, word] of Object.entries(SECTION_WORDS)) {
    if (!hasHeading(headings, number, word)) {
      defects.push({
        code: 'section_missing',
        subject: 'section ' + number,
        detail: 'the heading of the section carries no word "' + word + '"',
      });
    }
  }

  // ② THE OPTIONS: three options and the sources of their rows.
  const optionHeadings = [...text.matchAll(/^###\s+٣-/gm)].length;
  if (optionHeadings !== EXPECTED_OPTIONS) {
    defects.push({
      code: 'options_count',
      subject: 'the section of the options',
      detail: 'the pack carries ' + optionHeadings + ' options and it must carry ' + EXPECTED_OPTIONS,
    });
  }
  const optionTables = tablesWith(tables, 'المحور', 'الدليل');
  if (optionTables.length !== EXPECTED_OPTIONS) {
    defects.push({
      code: 'options_count',
      subject: 'the tables of the options',
      detail: 'the pack carries ' + optionTables.length + ' tables of options and it must carry ' + EXPECTED_OPTIONS,
    });
  }
  for (const table of optionTables) {
    if (table.rows.length < MINIMUM_OPTION_ROWS) {
      defects.push({
        code: 'options_count',
        subject: 'the table of an option',
        detail: 'the table carries ' + table.rows.length + ' rows and it must carry at least ' + MINIMUM_OPTION_ROWS,
      });
    }
  }

  // ③ THE NUMBERS: every number carries a source and a date.
  const numberTables = tablesWith(tables, 'القيمة', 'المصدر', 'تاريخ');
  if (numberTables.length !== 1) {
    defects.push({
      code: 'numbers_table_missing',
      subject: 'the table of the numbers',
      detail: 'the pack carries ' + numberTables.length + ' tables of numbers and it must carry one',
    });
  }
  let numbers = 0;
  for (const table of numberTables) {
    for (const row of table.rows) {
      const value = row[2] ?? '';
      const source = row[3] ?? '';
      const date = row[4] ?? '';
      if (value === '') {
        defects.push({
          code: 'number_without_value',
          subject: 'a number of the table',
          detail: 'the row of the table carries no value',
        });
        continue;
      }
      numbers += 1;
      if (citationsOf(source).length === 0) {
        defects.push({
          code: 'number_without_source',
          subject: value.slice(0, 60),
          detail: 'the number carries no line of the repository',
        });
      }
      if (!DATE.test(date)) {
        defects.push({
          code: 'number_without_date',
          subject: value.slice(0, 60),
          detail: 'the number carries no date of its source',
        });
      }
    }
  }
  if (numbers < MINIMUM_NUMBERS) {
    defects.push({
      code: 'numbers_missing',
      subject: 'the table of the numbers',
      detail: 'the table carries ' + numbers + ' numbers and it must carry at least ' + MINIMUM_NUMBERS,
    });
  }

  // ④ THE CLAIMS OF THE TREE: every row of the table of the tree carries a line.
  const claimTables = tablesWith(tables, 'الحالة', 'الدليل');
  if (claimTables.length !== 1) {
    defects.push({
      code: 'claims_table_missing',
      subject: 'the table of the tree',
      detail: 'the pack carries ' + claimTables.length + ' tables of the tree and it must carry one',
    });
  }
  for (const table of claimTables) {
    if (table.rows.length < 6) {
      defects.push({
        code: 'claims_missing',
        subject: 'the table of the tree',
        detail: 'the table carries ' + table.rows.length + ' rows and it must carry at least 6',
      });
    }
    for (const row of table.rows) {
      const evidence = row[3] ?? '';
      if (citationsOf(evidence).length === 0) {
        defects.push({
          code: 'claim_without_source',
          subject: (row[1] ?? 'a claim').slice(0, 60),
          detail: 'the claim of the tree carries no line of the repository',
        });
      }
    }
  }

  // ⑤ WHAT WILL NOT WORK: the rows and the reasons of the rows.
  const wontWorkTables = tablesWith(tables, 'ما لن يعمل', 'السبب');
  if (wontWorkTables.length !== 1) {
    defects.push({
      code: 'wont_work_missing',
      subject: 'the table of what will not work',
      detail: 'the pack carries ' + wontWorkTables.length + ' tables of what will not work and it must carry one',
    });
  }
  for (const table of wontWorkTables) {
    if (table.rows.length < MINIMUM_WONT_WORK) {
      defects.push({
        code: 'wont_work_missing',
        subject: 'the table of what will not work',
        detail: 'the table carries ' + table.rows.length + ' rows and it must carry at least ' + MINIMUM_WONT_WORK,
      });
    }
    for (const row of table.rows) {
      if ((row[2] ?? '') === '') {
        defects.push({
          code: 'wont_work_missing',
          subject: (row[1] ?? 'a row').slice(0, 60),
          detail: 'the row carries no reason',
        });
      }
      if (citationsOf(row[3] ?? '').length === 0) {
        defects.push({
          code: 'wont_work_missing',
          subject: (row[1] ?? 'a row').slice(0, 60),
          detail: 'the row carries no line of the repository',
        });
      }
    }
  }

  // ⑥ THE OWNER: the cell of the decision is the marker and the blanks are empty.
  const decisionTables = tablesWith(tables, 'قرار المالك');
  if (decisionTables.length !== 1) {
    defects.push({
      code: 'owner_table_missing',
      subject: 'the table of the decision',
      detail: 'the pack carries ' + decisionTables.length + ' tables of the decision and it must carry one',
    });
  }
  let ownerCells = 0;
  for (const table of decisionTables) {
    if (table.rows.length < 3) {
      defects.push({
        code: 'owner_table_missing',
        subject: 'the table of the decision',
        detail: 'the table carries ' + table.rows.length + ' rows and it must carry at least 3',
      });
    }
    for (const row of table.rows) {
      const cell = row[row.length - 1] ?? '';
      ownerCells += 1;
      if (bare(cell) !== OWNER_CELL) {
        defects.push({
          code: 'owner_cell_filled',
          subject: (row[1] ?? 'a decision').slice(0, 60),
          detail: 'the cell of the owner is not empty — the decision belongs to the owner',
        });
      }
    }
  }
  const signatureTables = tablesWith(tables, 'الاسم', 'التوقيع');
  if (signatureTables.length !== 1) {
    defects.push({
      code: 'owner_table_missing',
      subject: 'the table of the signature',
      detail: 'the pack carries ' + signatureTables.length + ' tables of the signature and it must carry one',
    });
  }
  for (const table of signatureTables) {
    if (table.rows.length < 1) {
      defects.push({
        code: 'owner_table_missing',
        subject: 'the table of the signature',
        detail: 'the table of the signature carries no row',
      });
    }
    for (const row of table.rows) {
      for (const cell of row.slice(1)) {
        ownerCells += 1;
        if (!empty(cell)) {
          defects.push({
            code: 'owner_cell_filled',
            subject: (row[0] ?? 'a signature').slice(0, 60),
            detail: 'a blank of the signature is filled — the signature belongs to the owner',
          });
        }
      }
    }
  }

  // ⑦ EVERY CITATION: the file is in the tree and the line is inside it.
  let citations = 0;
  for (const match of text.matchAll(CITATION)) {
    const file = match[1] as string;
    const from = Number(match[2]);
    const to = match[3] === undefined ? from : Number(match[3]);
    citations += 1;
    const full = path.join(root, file);
    if (!fs.existsSync(full)) {
      defects.push({
        code: 'source_missing',
        subject: file,
        detail: 'the file of the source is not in the tree',
      });
      continue;
    }
    let lines: string[];
    try {
      lines = fs.readFileSync(full, 'utf8').split('\n');
    } catch {
      defects.push({
        code: 'source_missing',
        subject: file,
        detail: 'the file of the source could not be read',
      });
      continue;
    }
    if (from < 1 || to < from || to > lines.length) {
      defects.push({
        code: 'source_line_out_of_range',
        subject: file + ':' + from,
        detail: 'the file carries ' + lines.length + ' lines and the line of the source is outside it',
      });
      continue;
    }
    if ((lines[from - 1] as string).trim() === '') {
      defects.push({
        code: 'source_line_blank',
        subject: file + ':' + from,
        detail: 'the line of the source is empty',
      });
    }
  }
  if (citations === 0) {
    defects.push({
      code: 'citations_missing',
      subject: 'the pack',
      detail: 'the pack carries no line of the repository at all',
    });
  }

  // ⑧ NO DECISION AND NO MARK: the pack recommends and does not decide.
  for (const phrase of FORBIDDEN_PHRASES) {
    if (text.includes(phrase)) {
      defects.push({
        code: 'decision_written',
        subject: phrase,
        detail: 'the pack carries a decision or a claim of an execution — the choice is the decision of the owner',
      });
    }
  }
  const box = BOX_CHARACTER.exec(text);
  if (box) {
    defects.push({
      code: 'box_written',
      subject: 'U+' + (box[0] as string).codePointAt(0)?.toString(16).toUpperCase(),
      detail: 'the pack carries a mark of a box — the blanks of the owner are the marker and nothing else',
    });
  }

  return {
    ok: defects.length === 0,
    document: docPath,
    sections: headings.length,
    options: optionHeadings,
    numbers,
    citations,
    ownerCells,
    defects,
  };
}

/** The options of the command. */
interface CliOptions {
  readonly root: string;
  readonly doc: string;
  readonly asJson: boolean;
}

/** The reading of the options. */
export function parseCli(argv: readonly string[]): CliOptions | { readonly error: string } {
  const here = path.dirname(new URL(import.meta.url).pathname);
  let root = path.resolve(here, '..');
  let doc = '';
  let asJson = false;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--doc') {
      doc = path.resolve(argv[index + 1] ?? '');
      index += 1;
    } else if (argument === '--root') {
      // ⭐⭐⭐ the root never overwrites a document that was named.
      root = path.resolve(argv[index + 1] ?? '');
      index += 1;
    } else if (argument === '--json') {
      asJson = true;
    } else if (argument === '--help' || argument === '-h') {
      return { error: 'help' };
    } else {
      return { error: 'unknown argument: ' + argument };
    }
  }
  if (doc === '') doc = path.join(root, DOC_FILE);
  return { root, doc, asJson };
}

/** The run of the tool. */
export function main(argv: readonly string[]): number {
  const parsed = parseCli(argv);
  if ('error' in parsed) {
    if (parsed.error === 'help') {
      process.stdout.write(
        'usage: channel-decision-pack-check [--root <dir>] [--doc <file>] [--json]\n',
      );
      return 0;
    }
    process.stderr.write(parsed.error + '\n');
    return 2;
  }
  if (!fs.existsSync(parsed.doc)) {
    process.stderr.write('تعذّر قراءة الوثيقة: ' + parsed.doc + '\n');
    return 2;
  }
  const report = judge(fs.readFileSync(parsed.doc, 'utf8'), parsed.doc, parsed.root);
  if (parsed.asJson) {
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
    return report.ok ? 0 : 1;
  }
  if (report.ok) {
    process.stdout.write(
      'لا ملاحظة: ' + report.sections + ' أقسام · ' + report.options + ' خيارات · ' +
        report.numbers + ' رقماً بمصدره وتاريخه · ' + report.citations + ' سطر مصدر · ' +
        report.ownerCells + ' خانة مالك فارغة.\n',
    );
    return 0;
  }
  process.stdout.write('العيوب: ' + report.defects.length + '\n');
  for (const defect of report.defects) {
    process.stdout.write('   - ' + defect.code + ' · ' + defect.subject + ' — ' + defect.detail + '\n');
  }
  return 1;
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  process.exit(main(process.argv.slice(2)));
}
