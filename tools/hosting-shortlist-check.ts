#!/usr/bin/env node
// ============================================================
// WASL AI — WAVE 11 (w11-3) — the guard of the shortlist of the hosting
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS TOOL DOES
//   node --experimental-strip-types tools/hosting-shortlist-check.ts [--root <dir>] [--doc <file>] [--json]
//
// ⭐⭐⭐ THE CONTRACT
//   ① THE DOCUMENT IS THE SINGLE SOURCE: the six providers and their
//      prices come from `docs/hosting-pilot-package/hosting-shortlist.md`
//      ⇒ ⇒ ⇒ and this tool never decides which provider is the better
//      one ⇒ ⇒ ⇒ and the cell of the owner stays empty;
//   ② EVERY PRICE CARRIES A SOURCE AND A DATE ⇒ ⇒ ⇒ so a number that
//      nobody can verify never reaches the table;
//   ③ THE OWNER'S CELL IS EMPTY ⇒ ⇒ ⇒ so nobody signs in the name of
//      the owner;
//   ④ THE THIRTEEN CONSTRAINTS ARE THERE ⇒ ⇒ ⇒ so the table is judged
//      against the constraints of the repository and not against a
//      memory.
//
// ⭐⭐⭐ THE EXIT CODES
//   0 = every check passed,
//   1 = at least one defect in the document,
//   2 = a bad call (the document cannot be read).
//
// ⛔ LOCAL ONLY: no network, no database, no test run.
// ============================================================

import fs from 'node:fs';
import path from 'node:path';

/** ⭐⭐⭐ The document that this tool judges. */
const DOC_RELATIVE = ['docs', 'hosting-pilot-package', 'hosting-shortlist.md'];

/** ⭐⭐⭐ The number of the providers of the table. */
const EXPECTED_PROVIDERS = 6;

/** ⭐⭐⭐ The number of the constraints of the matrix. */
const EXPECTED_CONSTRAINTS = 13;

/** ⭐⭐⭐ The number of the questions of one letter. */
const EXPECTED_QUESTIONS = 13;

/** ⭐⭐⭐ The cell of the owner — it must stay empty. */
const OWNER_CELL = '____';

/** ⭐⭐⭐ The words that would be a recommendation ⇒ ⇒ ⇒ and a recommendation is not the owner's decision. */
const FORBIDDEN_WORDS = ['الأفضل', 'أنصح'];

/** ⭐⭐⭐ One defect of the document. */
export interface Defect {
  readonly code: string;
  readonly subject: string;
  readonly detail: string;
}

/** ⭐⭐⭐ The report of the tool. */
export interface Report {
  readonly ok: boolean;
  readonly providers: number;
  readonly constraints: number;
  readonly prices: number;
  readonly defects: readonly Defect[];
}

/** ⭐⭐⭐ The rows of ONE table: the table that starts after the header. */
function rowsOfTable(text: string, ...headerNeedles: string[]): string[] {
  const lines = text.split('\n');
  const start = lines.findIndex(
    (line) =>
      line.trim().startsWith('|') && headerNeedles.every((needle) => line.includes(needle)),
  );
  if (start === -1) return [];
  const rows: string[] = [];
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index] as string;
    if (!line.trim().startsWith('|')) break;
    if (/^\|[\s|:-]+\|$/.test(line.trim())) continue;
    rows.push(line);
  }
  return rows;
}

/** ⭐⭐⭐ The rows of the table of the providers — the table whose header carries the cell of the owner. */
function providerRows(text: string): string[] {
  return rowsOfTable(text, 'قرار المالك', 'المزوّد');
}

/** ⭐⭐⭐ The letters of the questions — the file that the decision to ask produced. */
const LETTERS_RELATIVE = ['docs', 'hosting-pilot-package', 'provider-question-letters.md'];

/** ⭐⭐⭐ The rows of the table of the blanks of the owner. */
function blankRows(text: string): string[] {
  return rowsOfTable(text, 'الخانة', 'القيمة');
}

/** ⭐⭐⭐ The rows of the matrix of the constraints. */
function constraintRows(text: string): string[] {
  const rows = rowsOfTable(text, 'القيد', 'AWS');
  const numbers: number[] = [];
  for (const row of rows) {
    const match = row.match(/^\|\s*([٠-٩0-9]+)\s*\|/);
    if (!match) continue;
    const value = Number(match[1].replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))));
    if (Number.isFinite(value)) numbers.push(value);
  }
  return numbers.map((value) => String(value));
}

/** ⭐⭐⭐ Does the line carry a date? */
function hasDate(line: string): boolean {
  return /(?:٢٠٢٦|[0-9]{4})-[٠-٩0-9]{1,2}-[٠-٩0-9]{1,2}/.test(line);
}

/** ⭐⭐⭐ Does the line carry a link? */
function hasLink(line: string): boolean {
  return /https?:\/\//.test(line);
}

/** ⭐⭐⭐ The judgement of the document. */
export function judge(text: string, docPath: string = ''): Report {
  const defects: Defect[] = [];
  const rows = providerRows(text);
  if (rows.length !== EXPECTED_PROVIDERS) {
    defects.push({
      code: 'providers_count',
      subject: 'the table of the providers',
      detail: `the table carries ${rows.length} providers and the source carries ${EXPECTED_PROVIDERS}`,
    });
  }
  rows.forEach((row, index) => {
    const cells = row.split('|').slice(1).map((cell) => cell.trim());
    const name = cells[1] ?? `row ${index + 1}`;
    // ⭐⭐⭐ THE PRICE CELL: the cell that carries the money carries its link and its date.
    const priceCell = cells.find((cell) => cell.includes('$')) ?? '';
    if (!hasLink(priceCell)) {
      defects.push({
        code: 'price_without_source',
        subject: name,
        detail: 'the price of the provider carries no link of its source',
      });
    }
    if (!hasDate(priceCell)) {
      defects.push({
        code: 'price_without_date',
        subject: name,
        detail: 'the price of the provider carries no date of its source',
      });
    }
    if (!row.includes(OWNER_CELL)) {
      defects.push({
        code: 'owner_cell_filled',
        subject: name,
        detail: 'the cell of the owner is not empty — the decision belongs to the owner',
      });
    }
  });
  let prices = 0;
  for (const line of text.split('\n')) {
    if (!line.includes('$')) continue;
    prices += 1;
    if (!hasLink(line)) {
      defects.push({
        code: 'price_without_source',
        subject: line.slice(0, 60),
        detail: 'a line carries a price and no link of its source',
      });
    }
  }
  for (const word of FORBIDDEN_WORDS) {
    if (text.includes(word)) {
      defects.push({
        code: 'recommendation_written',
        subject: word,
        detail: 'the document carries a recommendation — the choice is the decision of the owner',
      });
    }
  }
  const constraints = constraintRows(text);
  if (constraints.length < EXPECTED_CONSTRAINTS) {
    defects.push({
      code: 'constraints_missing',
      subject: 'the matrix of the constraints',
      detail: `the matrix carries ${constraints.length} constraints and the source carries ${EXPECTED_CONSTRAINTS}`,
    });
  }
  // ⭐⭐⭐ THE LETTERS: the blanks of the owner stay empty ⇒ and every
  //   letter carries the thirteen questions.
  const lettersPath = path.resolve(path.dirname(docPath), path.basename(LETTERS_RELATIVE[2] as string));
  const letters = fs.existsSync(lettersPath)
    ? fs.readFileSync(lettersPath, 'utf8')
    : '';
  if (letters === '') {
    defects.push({
      code: 'letters_absent',
      subject: path.basename(lettersPath),
      detail: 'the letters of the questions to the providers are not in the tree',
    });
  } else {
    for (const row of blankRows(letters)) {
      const cells = row.split('|').slice(1).map((cell) => cell.trim());
      const name = cells[1] ?? 'a blank';
      const value = cells[2] ?? '';
      // ⭐⭐⭐ the blank is empty when what is left of it is only the
      //   underscores and the slashes of a date ⇒ so a date blank is
      //   empty too ⇒ and a filled value is not.
      if (value.replace(/[\s_/]/g, '') !== '') {
        defects.push({
          code: 'owner_cell_filled',
          subject: name,
          detail: 'a blank of the owner is filled — the signature belongs to the owner',
        });
      }
    }
    const questions = letters.match(/^\d+\) /gm) ?? [];
    if (questions.length !== EXPECTED_QUESTIONS * 2) {
      defects.push({
        code: 'questions_missing',
        subject: 'the letters',
        detail: `the two letters carry ${questions.length} numbered questions and they must carry ${EXPECTED_QUESTIONS * 2}`,
      });
    }
  }

  return {
    ok: defects.length === 0,
    providers: rows.length,
    constraints: constraints.length,
    prices,
    defects,
  };
}

/** ⭐⭐⭐ The options of the command. */
interface CliOptions {
  readonly doc: string;
  readonly asJson: boolean;
}

/** ⭐⭐⭐ The reading of the options. */
export function parseCli(argv: readonly string[]): CliOptions | { readonly error: string } {
  const here = path.dirname(new URL(import.meta.url).pathname);
  let doc = path.resolve(here, '..', ...DOC_RELATIVE);
  let asJson = false;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--doc') {
      doc = path.resolve(argv[index + 1] ?? '');
      index += 1;
    } else if (argument === '--root') {
      doc = path.resolve(argv[index + 1] ?? '', ...DOC_RELATIVE);
      index += 1;
    } else if (argument === '--json') {
      asJson = true;
    } else if (argument === '--help' || argument === '-h') {
      return { error: 'help' };
    } else {
      return { error: `unknown argument: ${argument}` };
    }
  }
  return { doc, asJson };
}

/** ⭐⭐⭐ The run of the tool. */
export function main(argv: readonly string[]): number {
  const parsed = parseCli(argv);
  if ('error' in parsed) {
    if (parsed.error === 'help') {
      process.stdout.write(
        'usage: hosting-shortlist-check [--root <dir>] [--doc <file>] [--json]\n',
      );
      return 0;
    }
    process.stderr.write(`${parsed.error}\n`);
    return 2;
  }
  if (!fs.existsSync(parsed.doc)) {
    process.stderr.write(`⛔ the shortlist ${parsed.doc} could not be read\n`);
    return 2;
  }
  const report = judge(fs.readFileSync(parsed.doc, 'utf8'), parsed.doc);
  if (parsed.asJson) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    return report.ok ? 0 : 1;
  }
  if (report.ok) {
    process.stdout.write(
      `✅ لا ملاحظة: ${report.providers} مزوّداً · ${report.prices} سعراً بمصدره وتاريخه · ` +
        `${report.constraints} قيداً · وخانة المالك فارغة.\n`,
    );
    return 0;
  }
  process.stdout.write(`⛔ the defects: ${report.defects.length}\n`);
  for (const defect of report.defects) {
    process.stdout.write(`   ⛔ ${defect.code} · ${defect.subject} — ${defect.detail}\n`);
  }
  return 1;
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  process.exit(main(process.argv.slice(2)));
}
