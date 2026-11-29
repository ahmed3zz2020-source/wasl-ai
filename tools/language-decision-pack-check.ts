// ============================================================
// WASL AI — wave 11 (w11-7) — the guard of the pack of the language
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS TOOL DOES
//   It reads the two documents that this wave hands to the owner and
//   it proves four things: the two documents are on the disk · the
//   byte count that the language document writes is the byte count
//   that the table of the strings really has · the fields of the
//   decision are still empty · and the two options of the core are
//   both written.
//   ⭐⭐⭐ IT COMPUTES THE NUMBER ITSELF
//   It reads `src/i18n/strings.ts` (the table of the interface) and
//   it counts the bytes of the English values and of the Arabic
//   values ⇒ so a number that the document writes and the number of
//   the tree cannot differ.
//   ⭐⭐⭐ IT CHECKS THE CITATIONS
//   Every `file:line` that a document writes is looked up in the
//   tree ⇒ so a citation that moved away is named, not believed.
// ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT
//   0 = the two documents are here and they agree with the tree
//   1 = a defect (a missing document · a wrong number · a filled
//       field · a missing option · a stale citation)
//   2 = a bad call (a path that does not exist · a table that cannot
//       be read)
// ⛔ IT IS READ-ONLY: it reads files and it prints.
// ⛔ It never writes the repository, never opens a network, never
//   opens a database and never starts a program.
// ⛔ It uses the built-ins of Node only (no dependency).
//
//   usage: language-decision-pack-check [--json] [--root <dir>] [--measure]
// ============================================================

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// ============================================================
// PART 1 — THE MODEL
// ============================================================

/** ⭐⭐⭐ The codes of the defects that this guard reports. */
export const PACK_CODES = {
  documentMissing: 'document-missing',
  documentUnreadable: 'document-unreadable',
  measureMissing: 'measure-missing',
  measureMismatch: 'measure-mismatch',
  decisionFieldMissing: 'decision-field-missing',
  decisionFieldFilled: 'decision-field-filled',
  optionMissing: 'option-missing',
  outOfScopeMissing: 'out-of-scope-missing',
  localeLineMissing: 'locale-line-missing',
  citationStale: 'citation-stale',
} as const;

export type PackCode = (typeof PACK_CODES)[keyof typeof PACK_CODES];

/** ⭐⭐⭐ One defect: it names its code, its file and the reason. */
export interface PackDefect {
  readonly code: PackCode;
  readonly subject: string;
  readonly detail: string;
}

/** ⭐⭐⭐ The measurement of one screen of the table of the strings. */
export interface ScreenMeasurement {
  readonly keys: number;
  readonly enBytes: number;
  readonly arBytes: number;
}

/** ⭐⭐⭐ The measurement of the whole table of the strings. */
export interface Measurement {
  readonly file: string;
  readonly keys: number;
  readonly enBytes: number;
  readonly arBytes: number;
  readonly screens: Readonly<Record<string, ScreenMeasurement>>;
}

/** ⭐⭐⭐ One row of the table of the measurement of the document. */
export interface MeasurementRow {
  readonly screen: string;
  readonly keys: number;
  readonly enBytes: number;
  readonly arBytes: number;
}

/** ⭐⭐⭐ One field of the decision of the owner. */
export interface DecisionField {
  readonly label: string;
  readonly value: string;
}

/** ⭐⭐⭐ The report of the guard. */
export interface PackReport {
  readonly ok: boolean;
  readonly defects: readonly PackDefect[];
  readonly measurement: Measurement | null;
  readonly localeLine: number | null;
  readonly documents: readonly { readonly file: string; readonly present: boolean }[];
  readonly counts: {
    readonly defects: number;
    readonly screens: number;
    readonly keys: number;
    readonly enBytes: number;
    readonly arBytes: number;
  };
}

// ============================================================
// PART 2 — THE CONSTANTS OF THE PACK
// ============================================================

/** ⭐⭐⭐ The document of the language (relative to the root of the tree). */
export const LANGUAGE_DOCUMENT = path.join(
  'docs',
  'i18n-pilot-package',
  'language-decision-pack.md',
);

/** ⭐⭐⭐ The document of the freeze of the core (relative to the root). */
export const FREEZE_DOCUMENT = path.join(
  'docs',
  'scope-pilot-package',
  'core-freeze-options.md',
);

/** ⭐⭐⭐ The table of the strings (relative to the root of the tree). */
export const STRINGS_MODULE = path.join('src', 'i18n', 'strings.ts');

/** ⭐⭐⭐ The loader of the table (relative to the root of the tree). */
export const LOADER_MODULE = path.join('src', 'i18n', 'index.ts');

/** ⭐⭐⭐ The marker that opens the block of the measurement. */
export const MEASURE_BEGIN = 'LANGUAGE-MEASURE:BEGIN';

/** ⭐⭐⭐ The marker that closes the block of the measurement. */
export const MEASURE_END = 'LANGUAGE-MEASURE:END';

/** ⭐⭐⭐ The marker that opens the block of the fields of the decision. */
export const DECISION_BEGIN = 'DECISION-FIELDS:BEGIN';

/** ⭐⭐⭐ The marker that closes the block of the fields of the decision. */
export const DECISION_END = 'DECISION-FIELDS:END';

/** ⭐⭐⭐ The value that says that the owner did not decide yet. */
export const EMPTY_FIELD = '____';

/** ⭐⭐⭐ The fields that the document of the language must carry. */
export const LANGUAGE_FIELDS: readonly string[] = [
  'لغة الواجهة',
  'اسم المراجع البشري',
];

/** ⭐⭐⭐ The fields that the document of the freeze must carry. */
export const FREEZE_FIELDS: readonly string[] = ['خيار النواة'];

/** ⭐⭐⭐ The two options that the document of the freeze must carry. */
export const FREEZE_OPTIONS: readonly string[] = ['الخيار (أ)', 'الخيار (ب)'];

/** ⭐⭐⭐ The two items that stay out of the scope when the freeze stays. */
export const OUT_OF_SCOPE_ITEMS: readonly string[] = ['pf-34', 'pf-35'];

/** ⭐⭐⭐ The name of the constant that decides the language of the output. */
export const LOCALE_CONSTANT = 'DEFAULT_LOCALE';

// ============================================================
// PART 3 — THE SMALL HELPERS
// ============================================================

/** ⭐⭐⭐ The Arabic digits and the Western ones (the reader takes both). */
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

/** ⭐⭐⭐ Read a number that the document writes (in either kind of digit). */
export function readNumber(text: string): number | null {
  const cleaned = text.replace(/[⭐*`_]/g, '').replace(/[٬,\s]/g, '');
  if (cleaned === '') return null;
  let out = '';
  for (const character of cleaned) {
    const western = character >= '0' && character <= '9' ? character : null;
    if (western !== null) {
      out += western;
      continue;
    }
    const arabic = ARABIC_DIGITS.indexOf(character);
    if (arabic < 0) return null;
    out += String(arabic);
  }
  const value = Number.parseInt(out, 10);
  return Number.isFinite(value) ? value : null;
}

/** ⭐⭐⭐ Clean a cell of a table of markdown (the marks and the spaces). */
export function cleanCell(text: string): string {
  return text.replace(/[⭐*`]/g, '').trim();
}

/** ⭐⭐⭐ The cells of one line of a table of markdown. */
export function tableCells(line: string): string[] {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|')) return [];
  const parts = trimmed.split('|');
  if (parts.length >= 2 && parts[0]?.trim() === '') parts.shift();
  if (parts.length >= 2 && parts[parts.length - 1]?.trim() === '') parts.pop();
  return parts.map((part) => part.trim());
}

/** ⭐⭐⭐ Is this line the header of a table or the line of the dashes? */
export function isTableHeader(line: string): boolean {
  const cells = tableCells(line);
  if (cells.length === 0) return false;
  if (cells.every((cell) => /^:?-+:?$/.test(cell))) return true;
  const first = cleanCell(cells[0] ?? '');
  return first === '#' || first === '№' || first === 'رقم';
}

/** ⭐⭐⭐ The text between two markers (null when a marker is missing). */
export function blockBetween(text: string, begin: string, end: string): string | null {
  const from = text.indexOf(begin);
  if (from < 0) return null;
  const to = text.indexOf(end, from + begin.length);
  if (to < 0) return null;
  return text.slice(from + begin.length, to);
}

/** ⭐⭐⭐ The root of the tree: the folder that holds the table of the strings. */
export function findRepoRoot(start: string): string | null {
  const override = process.env['WASL_TEST_REPO_ROOT'];
  if (override !== undefined && override !== '' && isRepoRoot(path.resolve(override))) {
    return path.resolve(override);
  }
  let current = path.resolve(start);
  for (let depth = 0; depth < 8; depth += 1) {
    if (isRepoRoot(current)) return current;
    // ⭐⭐⭐ the children of the level too: the tree of a delivery sits
    // ⭐⭐⭐ beside the tree of the repository, not inside it.
    let children: string[] = [];
    try {
      children = fs.readdirSync(current, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
        .map((entry) => path.join(current, entry.name));
    } catch {
      children = [];
    }
    for (const child of children) {
      if (isRepoRoot(child)) return child;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  if (isRepoRoot(process.cwd())) return path.resolve(process.cwd());
  return null;
}

/** ⭐⭐⭐ Does this folder hold the table of the strings and its tools? */
export function isRepoRoot(candidate: string): boolean {
  return (
    fs.existsSync(path.join(candidate, 'package.json')) &&
    fs.existsSync(path.join(candidate, STRINGS_MODULE)) &&
    fs.existsSync(path.join(candidate, 'tools'))
  );
}

// ============================================================
// PART 4 — THE MEASUREMENT OF THE TREE
// ============================================================

/**
 * ⭐⭐⭐ Measure the table of the strings of the tree.
 * ⭐ The table is the REAL module of the repository ⇒ so the number
 * ⭐ that this guard compares is the number of the tree and not a
 * ⭐ number that somebody wrote twice.
 */
export async function measureStrings(root: string): Promise<Measurement> {
  const file = path.join(root, STRINGS_MODULE);
  const href = pathToFileURL(file).href;
  const loaded = (await import(href)) as {
    STRINGS?: Record<string, Record<string, { ar: string; en: string }>>;
    SCREEN_ORDER?: readonly string[];
  };
  const table = loaded.STRINGS;
  if (table === undefined || table === null) {
    throw new Error(`the table of the strings is not exported by ${STRINGS_MODULE}`);
  }
  const order = loaded.SCREEN_ORDER ?? Object.keys(table);
  const screens: Record<string, ScreenMeasurement> = {};
  let keys = 0;
  let enBytes = 0;
  let arBytes = 0;
  for (const screen of order) {
    const group = table[screen];
    if (group === undefined) continue;
    let screenKeys = 0;
    let screenEn = 0;
    let screenAr = 0;
    for (const value of Object.values(group)) {
      screenKeys += 1;
      screenEn += Buffer.byteLength(value.en, 'utf8');
      screenAr += Buffer.byteLength(value.ar, 'utf8');
    }
    screens[screen] = { keys: screenKeys, enBytes: screenEn, arBytes: screenAr };
    keys += screenKeys;
    enBytes += screenEn;
    arBytes += screenAr;
  }
  return { file: STRINGS_MODULE, keys, enBytes, arBytes, screens };
}

/**
 * ⭐⭐⭐ The line of the loader that decides the language of the output.
 * ⭐ It is read from the source ⇒ so the document that names the line
 * ⭐ cannot name a line that does not exist any more.
 */
export function findLocaleLine(root: string): number | null {
  const file = path.join(root, LOADER_MODULE);
  if (!fs.existsSync(file)) return null;
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    if (new RegExp(`\\b${LOCALE_CONSTANT}\\b`).test(lines[index] ?? '')) return index + 1;
  }
  return null;
}

// ============================================================
// PART 5 — THE READERS OF THE DOCUMENTS
// ============================================================

/** ⭐⭐⭐ The rows of the block of the measurement (null when it is absent). */
export function parseMeasurementBlock(markdown: string): MeasurementRow[] | null {
  const block = blockBetween(markdown, MEASURE_BEGIN, MEASURE_END);
  if (block === null) return null;
  const rows: MeasurementRow[] = [];
  for (const line of block.split('\n')) {
    const cells = tableCells(line);
    if (cells.length < 4) continue;
    if (isTableHeader(line)) continue;
    const screen = cleanCell(cells[0] ?? '');
    if (screen === '') continue;
    const keys = readNumber(cells[1] ?? '');
    const enBytes = readNumber(cells[2] ?? '');
    const arBytes = readNumber(cells[3] ?? '');
    if (keys === null || enBytes === null || arBytes === null) continue;
    rows.push({ screen, keys, enBytes, arBytes });
  }
  return rows;
}

/** ⭐⭐⭐ The fields of the decision of the owner (null when they are absent). */
export function parseDecisionBlock(markdown: string): DecisionField[] | null {
  const block = blockBetween(markdown, DECISION_BEGIN, DECISION_END);
  if (block === null) return null;
  const fields: DecisionField[] = [];
  for (const line of block.split('\n')) {
    const cells = tableCells(line);
    if (cells.length < 2) continue;
    if (isTableHeader(line)) continue;
    const label = cleanCell(cells[cells.length - 2] ?? '');
    const value = cleanCell(cells[cells.length - 1] ?? '');
    if (label === '') continue;
    fields.push({ label, value });
  }
  return fields;
}

/** ⭐⭐⭐ Every citation of the form `file:line` that a document writes. */
export function parseCitations(markdown: string): { readonly file: string; readonly line: number }[] {
  const found: { file: string; line: number }[] = [];
  const pattern = /([A-Za-z0-9_.\-/]+\.(?:md|ts|sql|json|html|yml|yaml)):(\d+)/g;
  let match = pattern.exec(markdown);
  while (match) {
    const file = match[1] ?? '';
    const line = Number.parseInt(match[2] ?? '0', 10);
    if (file !== '' && Number.isFinite(line) && line > 0) found.push({ file, line });
    match = pattern.exec(markdown);
  }
  return found;
}

// ============================================================
// PART 6 — THE CHECKS
// ============================================================

/** ⭐⭐⭐ A defect that says that a document is not there. */
function missingDocument(root: string, relative: string): PackDefect {
  return {
    code: PACK_CODES.documentMissing,
    subject: relative.split(path.sep).join('/'),
    detail: `the document is not on the disk of the tree (${path.join(root, relative)})`,
  };
}

/** ⭐⭐⭐ The check of the measurement of the document of the language. */
export function checkMeasurement(
  markdown: string,
  measured: Measurement,
): PackDefect[] {
  const defects: PackDefect[] = [];
  const rows = parseMeasurementBlock(markdown);
  if (rows === null) {
    defects.push({
      code: PACK_CODES.measureMissing,
      subject: 'language-decision-pack.md',
      detail: `the block of the measurement (${MEASURE_BEGIN} … ${MEASURE_END}) is not in the document`,
    });
    return defects;
  }
  const names = Object.keys(measured.screens);
  for (const screen of names) {
    const row = rows.find((entry) => entry.screen === screen);
    const truth = measured.screens[screen];
    if (row === undefined) {
      defects.push({
        code: PACK_CODES.measureMismatch,
        subject: `language-decision-pack.md:${screen}`,
        detail: `the screen ${screen} is not in the table of the measurement (the tree has ${truth?.keys ?? 0} key(s))`,
      });
      continue;
    }
    if (row.keys !== truth?.keys) {
      defects.push({
        code: PACK_CODES.measureMismatch,
        subject: `language-decision-pack.md:${screen}`,
        detail: `the number of the keys of ${screen} is ${row.keys} and the tree has ${truth?.keys ?? 0}`,
      });
    }
    if (row.enBytes !== truth?.enBytes) {
      defects.push({
        code: PACK_CODES.measureMismatch,
        subject: `language-decision-pack.md:${screen}`,
        detail: `the bytes of the English of ${screen} are ${row.enBytes} and the tree has ${truth?.enBytes ?? 0}`,
      });
    }
    if (row.arBytes !== truth?.arBytes) {
      defects.push({
        code: PACK_CODES.measureMismatch,
        subject: `language-decision-pack.md:${screen}`,
        detail: `the bytes of the Arabic of ${screen} are ${row.arBytes} and the tree has ${truth?.arBytes ?? 0}`,
      });
    }
  }
  for (const row of rows) {
    if (row.screen === 'المجموع' || row.screen === 'Total') continue;
    if (!names.includes(row.screen)) {
      defects.push({
        code: PACK_CODES.measureMismatch,
        subject: `language-decision-pack.md:${row.screen}`,
        detail: `the table of the measurement names a screen that the tree does not have (${row.screen})`,
      });
    }
  }
  const total = rows.find((row) => row.screen === 'المجموع' || row.screen === 'Total');
  if (total === undefined) {
    defects.push({
      code: PACK_CODES.measureMissing,
      subject: 'language-decision-pack.md',
      detail: 'the table of the measurement has no line of the total',
    });
    return defects;
  }
  if (total.keys !== measured.keys) {
    defects.push({
      code: PACK_CODES.measureMismatch,
      subject: 'language-decision-pack.md:total',
      detail: `the number of the keys is ${total.keys} and the tree has ${measured.keys}`,
    });
  }
  if (total.enBytes !== measured.enBytes) {
    defects.push({
      code: PACK_CODES.measureMismatch,
      subject: 'language-decision-pack.md:total',
      detail: `the bytes of the English are ${total.enBytes} and the tree has ${measured.enBytes}`,
    });
  }
  if (total.arBytes !== measured.arBytes) {
    defects.push({
      code: PACK_CODES.measureMismatch,
      subject: 'language-decision-pack.md:total',
      detail: `the bytes of the Arabic are ${total.arBytes} and the tree has ${measured.arBytes}`,
    });
  }
  return defects;
}

/** ⭐⭐⭐ The check of the fields of the decision of the owner. */
export function checkDecisionFields(
  markdown: string,
  expected: readonly string[],
  subject: string,
): PackDefect[] {
  const defects: PackDefect[] = [];
  const fields = parseDecisionBlock(markdown);
  if (fields === null) {
    defects.push({
      code: PACK_CODES.decisionFieldMissing,
      subject,
      detail: `the block of the fields of the decision (${DECISION_BEGIN} … ${DECISION_END}) is not in the document`,
    });
    return defects;
  }
  for (const label of expected) {
    const field = fields.find((entry) => entry.label.includes(label));
    if (field === undefined) {
      defects.push({
        code: PACK_CODES.decisionFieldMissing,
        subject,
        detail: `the field «${label}» is not in the block of the decision`,
      });
      continue;
    }
    if (field.value === EMPTY_FIELD) continue;
    if (field.value === '') {
      defects.push({
        code: PACK_CODES.decisionFieldMissing,
        subject,
        detail: `the field «${label}» has no mark of the empty value (${EMPTY_FIELD})`,
      });
      continue;
    }
    defects.push({
      code: PACK_CODES.decisionFieldFilled,
      subject,
      detail: `the field «${label}» carries a value (${field.value}) and the owner has not decided yet`,
    });
  }
  return defects;
}

/** ⭐⭐⭐ The check of the line of the loader that the document names. */
export function checkLocaleLine(markdown: string, localeLine: number | null): PackDefect[] {
  const defects: PackDefect[] = [];
  if (localeLine === null) {
    defects.push({
      code: PACK_CODES.localeLineMissing,
      subject: 'src/i18n/index.ts',
      detail: `the loader of the tree does not declare ${LOCALE_CONSTANT}`,
    });
    return defects;
  }
  const wanted = `${LOADER_MODULE.split(path.sep).join('/')}:${localeLine}`;
  if (!markdown.includes(wanted)) {
    defects.push({
      code: PACK_CODES.localeLineMissing,
      subject: 'language-decision-pack.md',
      detail: `the document does not name the line that decides the language (${wanted})`,
    });
  }
  return defects;
}

/** ⭐⭐⭐ The check of the options of the document of the freeze. */
export function checkOptions(markdown: string): PackDefect[] {
  const defects: PackDefect[] = [];
  for (const option of FREEZE_OPTIONS) {
    if (!markdown.includes(option)) {
      defects.push({
        code: PACK_CODES.optionMissing,
        subject: 'core-freeze-options.md',
        detail: `the option ${option} is not in the document`,
      });
    }
  }
  for (const item of OUT_OF_SCOPE_ITEMS) {
    if (!markdown.includes(item)) {
      defects.push({
        code: PACK_CODES.outOfScopeMissing,
        subject: 'core-freeze-options.md',
        detail: `the item ${item} is not written in the document`,
      });
    }
  }
  return defects;
}

/** ⭐⭐⭐ The check of the citations of a document against the tree. */
export function checkCitations(root: string, markdown: string, subject: string): PackDefect[] {
  const defects: PackDefect[] = [];
  for (const citation of parseCitations(markdown)) {
    const file = path.join(root, citation.file.split('/').join(path.sep));
    if (!fs.existsSync(file)) {
      defects.push({
        code: PACK_CODES.citationStale,
        subject,
        detail: `the citation ${citation.file}:${citation.line} points at a file that the tree does not have`,
      });
      continue;
    }
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    if (citation.line > lines.length) {
      defects.push({
        code: PACK_CODES.citationStale,
        subject,
        detail: `the citation ${citation.file}:${citation.line} points at a line that the file does not have (it has ${lines.length})`,
      });
    }
  }
  return defects;
}

// ============================================================
// PART 7 — THE RUN OF THE GUARD
// ============================================================

/** ⭐⭐⭐ Read a document of the tree (null when it is not there). */
export function readDocument(root: string, relative: string): string | null {
  const file = path.join(root, relative);
  if (!fs.existsSync(file)) return null;
  return fs.readFileSync(file, 'utf8');
}

/**
 * ⭐⭐⭐ Run the guard and return its report.
 * ⭐⭐⭐ It never throws for a defect: a defect is a report.
 */
export async function runPackCheck(
  root: string,
  overrides: { readonly language?: string | null; readonly freeze?: string | null } = {},
): Promise<PackReport> {
  const defects: PackDefect[] = [];
  const languageRelative = overrides.language ?? LANGUAGE_DOCUMENT;
  const freezeRelative = overrides.freeze ?? FREEZE_DOCUMENT;

  const language = readDocument(root, languageRelative);
  const freeze = readDocument(root, freezeRelative);
  const documents = [
    { file: languageRelative.split(path.sep).join('/'), present: language !== null },
    { file: freezeRelative.split(path.sep).join('/'), present: freeze !== null },
  ];
  if (language === null) defects.push(missingDocument(root, languageRelative));
  if (freeze === null) defects.push(missingDocument(root, freezeRelative));

  let measurement: Measurement | null = null;
  let localeLine: number | null = null;
  try {
    measurement = await measureStrings(root);
    localeLine = findLocaleLine(root);
  } catch (error) {
    defects.push({
      code: PACK_CODES.documentUnreadable,
      subject: STRINGS_MODULE.split(path.sep).join('/'),
      detail: `the table of the strings could not be read (${(error as Error)?.message ?? String(error)})`,
    });
  }

  if (language !== null && measurement !== null) {
    defects.push(...checkMeasurement(language, measurement));
    defects.push(...checkDecisionFields(language, LANGUAGE_FIELDS, 'language-decision-pack.md'));
    defects.push(...checkLocaleLine(language, localeLine));
    defects.push(...checkCitations(root, language, 'language-decision-pack.md'));
  }
  if (freeze !== null) {
    defects.push(...checkDecisionFields(freeze, FREEZE_FIELDS, 'core-freeze-options.md'));
    defects.push(...checkOptions(freeze));
    defects.push(...checkCitations(root, freeze, 'core-freeze-options.md'));
  }

  return {
    ok: defects.length === 0,
    defects,
    measurement,
    localeLine,
    documents,
    counts: {
      defects: defects.length,
      screens: measurement === null ? 0 : Object.keys(measurement.screens).length,
      keys: measurement?.keys ?? 0,
      enBytes: measurement?.enBytes ?? 0,
      arBytes: measurement?.arBytes ?? 0,
    },
  };
}

/** ⭐⭐⭐ The exit code of a report. */
export function exitCodeFor(report: PackReport): number {
  return report.ok ? 0 : 1;
}

/** ⭐⭐⭐ The report of the guard in the form that a person reads. */
export function renderReport(report: PackReport): string {
  const lines: string[] = [];
  lines.push('the guard of the pack of the language — wave 11 (w11-7)');
  lines.push('');
  for (const document of report.documents) {
    lines.push(`  ${document.present ? 'ok  ' : 'MISS'} ${document.file}`);
  }
  if (report.measurement !== null) {
    lines.push('');
    lines.push(
      `  the measurement of ${report.measurement.file} — ${report.counts.screens} screen(s) · ${report.counts.keys} key(s)`,
    );
    lines.push(`  the bytes of the English: ${report.counts.enBytes}`);
    lines.push(`  the bytes of the Arabic: ${report.counts.arBytes}`);
    lines.push(`  the line of the loader that decides the language: ${report.localeLine ?? 'not found'}`);
  }
  lines.push('');
  if (report.ok) {
    lines.push('OK — the two documents are here and they agree with the tree.');
    return lines.join('\n');
  }
  lines.push(`DEFECTS — ${report.counts.defects}`);
  for (const defect of report.defects) {
    lines.push(`  ✗ ${defect.code} — ${defect.subject}`);
    lines.push(`      ${defect.detail}`);
  }
  return lines.join('\n');
}

/** ⭐⭐⭐ The usage of the command. */
const USAGE = [
  'usage: language-decision-pack-check [--json] [--root <dir>] [--measure]',
  '',
  '  --root <dir>   the tree that holds the table of the strings',
  '  --measure      print the measurement of the tree and stop',
  '  --json         print the report in the form of a machine',
  '',
  '  the exit code is 0 the pack is whole · 1 a defect · 2 a bad call.',
].join('\n');

/** ⭐⭐⭐ Run the guard and return the exit code. */
export async function main(argv: readonly string[]): Promise<number> {
  let root: string | null = null;
  let asJson = false;
  let measure = false;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]!;
    if (argument === '--json') {
      asJson = true;
      continue;
    }
    if (argument === '--measure') {
      measure = true;
      continue;
    }
    if (argument === '--root') {
      const value = argv[index + 1];
      if (value === undefined) {
        process.stderr.write(`language_pack_bad_call: ${argument} needs a path\n`);
        return 2;
      }
      root = path.resolve(value);
      index += 1;
      continue;
    }
    if (argument === '--help' || argument === '-h') {
      process.stdout.write(`${USAGE}\n`);
      return 0;
    }
    process.stderr.write(`language_pack_bad_call: unknown argument \`${argument}\`\n${USAGE}\n`);
    return 2;
  }

  const resolved = root ?? findRepoRoot(import.meta.dirname);
  if (resolved === null) {
    process.stderr.write('language_pack_bad_call: the tree of the repository was not found\n');
    return 2;
  }
  if (!isRepoRoot(resolved)) {
    process.stderr.write(`language_pack_bad_call: ${resolved} does not hold the table of the strings\n`);
    return 2;
  }

  if (measure) {
    try {
      const measured = await measureStrings(resolved);
      const payload = {
        file: measured.file,
        keys: measured.keys,
        en_bytes: measured.enBytes,
        ar_bytes: measured.arBytes,
        screens: measured.screens,
      };
      if (asJson) process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
      else {
        for (const [screen, value] of Object.entries(measured.screens)) {
          process.stdout.write(`${screen} | ${value.keys} | ${value.enBytes} | ${value.arBytes}\n`);
        }
        process.stdout.write(`TOTAL | ${measured.keys} | ${measured.enBytes} | ${measured.arBytes}\n`);
      }
      return 0;
    } catch (error) {
      process.stderr.write(
        `language_pack_bad_call: the table of the strings could not be read (${(error as Error)?.message ?? String(error)})\n`,
      );
      return 2;
    }
  }

  const report = await runPackCheck(resolved);
  const code = exitCodeFor(report);
  if (asJson) {
    process.stdout.write(`${JSON.stringify({ ...report, exit_code: code }, null, 2)}\n`);
  } else {
    process.stdout.write(`${renderReport(report)}\n`);
  }
  return code;
}

/**
 * ⭐⭐⭐ Is this file the one the command ran?
 * ⭐⭐ The comparison goes through the REAL path of both sides ⇒
 * ⭐⭐ so the tool answers even when it is called by a link ⇒ ⭐⭐ and
 * ⭐⭐ it never answers when it is only imported.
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
  main(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (error: unknown) => {
      process.stderr.write(
        `language_pack_failed: ${String((error as Error)?.message ?? error)}\n`,
      );
      process.exitCode = 2;
    },
  );
}
