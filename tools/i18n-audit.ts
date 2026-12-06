// ============================================================
// WASL AI — pf-28 — the audit of the Arabic that is still hard-coded
// ------------------------------------------------------------
// ⭐ WHAT THIS FILE DOES
//   It reads the interface files (server/ui/*.html) and reports every
//   Arabic string that is written directly in the page and is NOT in
//   the string table (src/i18n/strings.ts) ⇒ so the migration from
//   "hard-coded Arabic" to "a key in the table" can be done page by
//   page and MEASURED (the count goes down, it is never guessed).
// ⭐ THE OUTPUT IS REPRODUCIBLE: the same files give the same lines,
//   in the same order, with the same text.
// ⛔ It NEVER writes a file and it NEVER opens a network.
// ⛔ It is a STATIC read of the HTML: a finding is a PROOF that the
//   text is written in the page, not a judgement of the running page.
// ⭐ EXIT CODES (a correct exit code is part of the contract):
//   0 ⇒ the audit ran (the migration is NOT finished ⇒ this is the
//        normal state today: the count of the remaining strings is
//        printed and the tool does NOT fail),
//   1 ⇒ a key of the table has NO English translation (the table is
//        incomplete ⇒ the English side would show a hole),
//   2 ⇒ the arguments or the files are wrong (nothing was read).
// ============================================================

import fs from 'node:fs';
import path from 'node:path';

import { STRINGS } from '../src/i18n/strings.ts';

/** ⭐ The shape of a table that the audit can read (any table). */
export type TableLike = Readonly<
  Record<string, Readonly<Record<string, { readonly ar: string; readonly en: string }>>>
>;

// ------------------------------------------------------------ the model

/** ⭐ One Arabic string that is written in the page and not in the table. */
export interface I18nFinding {
  /** ⭐ The file, relative to the root of the project. */
  readonly file: string;
  /** ⭐ The screen of the page (the group of the table). */
  readonly screen: string;
  /** ⭐ The line (1-based) — the line that holds the string. */
  readonly line: number;
  /** ⭐ The text, exactly as the page shows it. */
  readonly text: string;
}

/** ⭐ The result of one page. */
export interface I18nPageReport {
  readonly file: string;
  readonly screen: string;
  /** ⭐ Every distinct Arabic string of the page. */
  readonly total: number;
  /** ⭐ The ones that are NOT in the string table yet. */
  readonly remaining: number;
  readonly findings: readonly I18nFinding[];
}

/** ⭐ The result of a whole run. */
export interface I18nReport {
  readonly repoRoot: string;
  readonly pages: readonly I18nPageReport[];
  /** ⭐ The total of the strings that are still hard-coded. */
  readonly remaining: number;
  /** ⭐ The number of the keys of the table. */
  readonly tableKeys: number;
  /** ⭐ The keys that have no English translation (⇒ the exit code 1). */
  readonly missingEnglish: readonly string[];
}

// ------------------------------------------------------------ the helpers

/** ⭐ Any Arabic letter (the range of the Arabic block). */
export const ARABIC_LETTER = /[\u0600-\u06FF]/;

/** ⭐ True when the text holds at least one Arabic letter. */
export function hasArabic(text: string): boolean {
  return ARABIC_LETTER.test(text);
}

/** ⭐ The line of the source that holds the index (1-based). */
function lineOf(source: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < source.length; i += 1) {
    if (source.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

/** ⭐ One piece of the page: a tag, a comment or a text. */
interface Token {
  readonly kind: 'tag' | 'comment' | 'text';
  readonly start: number;
  readonly body: string;
}

/** ⭐ Split the HTML into its tags, its comments and its texts. */
export function tokenize(source: string): Token[] {
  const pattern = /<!--[\s\S]*?-->|<![^>]*>|<\/?[a-zA-Z][^>]*>|[^<]+/g;
  const tokens: Token[] = [];
  let match = pattern.exec(source);
  while (match !== null) {
    const body = match[0];
    if (body.startsWith('<!--')) {
      tokens.push({ kind: 'comment', start: match.index, body });
    } else if (body.startsWith('<')) {
      tokens.push({ kind: 'tag', start: match.index, body });
    } else {
      tokens.push({ kind: 'text', start: match.index, body });
    }
    match = pattern.exec(source);
  }
  return tokens;
}

/** ⭐ The attribute values of a tag (the name and the value). */
export function attributesOf(tag: string): Array<{ name: string; value: string }> {
  const pattern = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  const found: Array<{ name: string; value: string }> = [];
  let match = pattern.exec(tag);
  while (match !== null) {
    const name = (match[1] ?? '').toLowerCase();
    const value = match[2] ?? match[3] ?? '';
    found.push({ name, value });
    match = pattern.exec(tag);
  }
  return found;
}

/** ⭐ The Arabic of one page: the texts and the attribute values. */
export function extractArabicStrings(source: string): Array<{ line: number; text: string }> {
  const found: Array<{ line: number; text: string }> = [];
  const seen = new Set<string>();
  const push = (line: number, raw: string): void => {
    const text = raw.replace(/\s+/g, ' ').trim();
    if (text === '' || !hasArabic(text)) return;
    if (seen.has(text)) return;
    seen.add(text);
    found.push({ line, text });
  };

  for (const token of tokenize(source)) {
    if (token.kind === 'comment') continue;
    if (token.kind === 'text') {
      const firstChar = token.body.search(/\S/);
      if (firstChar < 0) continue;
      push(lineOf(source, token.start + firstChar), token.body);
      continue;
    }
    for (const attribute of attributesOf(token.body)) {
      push(lineOf(source, token.start), attribute.value);
    }
  }
  return found;
}

// ------------------------------------------------------------ the table

/** ⭐ Every Arabic value of the table (the texts that ARE localised). */
export function tableArabicValues(table: TableLike = STRINGS): string[] {
  const values: string[] = [];
  for (const screen of Object.keys(table)) {
    for (const entry of Object.values(table[screen] ?? {})) {
      values.push(entry.ar);
    }
  }
  return values;
}

/** ⭐ The keys of the table that have no English translation. */
export function keysWithoutEnglish(table: TableLike = STRINGS): string[] {
  const missing: string[] = [];
  for (const screen of Object.keys(table)) {
    for (const [name, entry] of Object.entries(table[screen] ?? {})) {
      const english = typeof entry.en === 'string' ? entry.en.trim() : '';
      if (english === '') missing.push(`${screen}.${name}`);
    }
  }
  return missing;
}

// ------------------------------------------------------------ the pages

/** ⭐ The screen of a page (the name of the file, without the extension). */
export function screenOf(file: string): string {
  const base = path.basename(file, '.html');
  return base === 'index' ? 'dashboard' : base;
}

/** ⭐ The pages of the interface (sorted ⇒ the output is reproducible). */
export function listUiPages(repoRoot: string): string[] {
  const uiDir = path.join(repoRoot, 'server', 'ui');
  if (!fs.existsSync(uiDir)) return [];
  return fs
    .readdirSync(uiDir)
    .filter((name) => name.endsWith('.html'))
    .sort()
    .map((name) => path.join('server', 'ui', name));
}

// ------------------------------------------------------------ the audit

/** ⭐ Read the pages and report the Arabic that is not in the table. */
export function auditUi(repoRoot: string, table: TableLike = STRINGS): I18nReport {
  const known = new Set(tableArabicValues(table));
  const pages: I18nPageReport[] = [];
  for (const relative of listUiPages(repoRoot)) {
    const absolute = path.join(repoRoot, relative);
    const source = fs.readFileSync(absolute, 'utf8');
    const all = extractArabicStrings(source);
    const findings: I18nFinding[] = [];
    for (const item of all) {
      if (known.has(item.text)) continue;
      findings.push({ file: relative, screen: screenOf(relative), line: item.line, text: item.text });
    }
    pages.push({
      file: relative,
      screen: screenOf(relative),
      total: all.length,
      remaining: findings.length,
      findings,
    });
  }
  const remaining = pages.reduce((sum, page) => sum + page.remaining, 0);
  let tableKeys = 0;
  for (const screen of Object.keys(table)) {
    tableKeys += Object.keys(table[screen] ?? {}).length;
  }
  return {
    repoRoot,
    pages,
    remaining,
    tableKeys,
    missingEnglish: keysWithoutEnglish(table),
  };
}

/** ⭐⭐⭐ The exit code of a report (the contract of the tool). */
export function exitCodeFor(report: I18nReport): number {
  return report.missingEnglish.length > 0 ? 1 : 0;
}

// ------------------------------------------------------------ the report

/** ⭐ The report as text (the human reading). */
export function formatReport(report: I18nReport): string {
  const lines: string[] = [];
  lines.push('i18n audit — the Arabic that is still hard-coded in the interface');
  lines.push(`repo: ${report.repoRoot}`);
  lines.push('');
  for (const page of report.pages) {
    lines.push(`  ${page.screen.padEnd(9)} ${page.file.padEnd(26)} ${page.remaining} of ${page.total} remaining`);
  }
  lines.push('');
  for (const page of report.pages) {
    if (page.findings.length === 0) continue;
    lines.push(`--- ${page.file}`);
    for (const finding of page.findings) {
      lines.push(`  ${finding.file}:${finding.line} — ${finding.text}`);
    }
    lines.push('');
  }
  lines.push(
    `TOTAL — ${report.remaining} string(s) still hard-coded · ${report.tableKeys} key(s) in the table · ` +
      `${report.missingEnglish.length} key(s) without an English translation`,
  );
  if (report.missingEnglish.length > 0) {
    lines.push('');
    lines.push('the keys with no English translation:');
    for (const key of report.missingEnglish) lines.push(`  ${key}`);
  }
  return `${lines.join('\n')}\n`;
}

// ------------------------------------------------------------ the CLI

/** ⭐⭐⭐ The CLI — ⭐⭐⭐ a correct exit code is part of the contract. */
export function main(argv: readonly string[]): number {
  let repoRoot = path.resolve(import.meta.dirname, '..');
  let asJson = false;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--repo') {
      const next = argv[index + 1];
      if (next === undefined) {
        process.stderr.write('i18n audit refused: --repo needs a path\n');
        return 2;
      }
      repoRoot = path.resolve(next);
      index += 1;
    } else if (arg === '--json') {
      asJson = true;
    } else if (arg === '--help' || arg === '-h') {
      process.stdout.write(
        'usage: node --experimental-strip-types tools/i18n-audit.ts [--repo <path>] [--json]\n',
      );
      return 0;
    } else {
      process.stderr.write(`i18n audit refused: unknown argument ${arg}\n`);
      return 2;
    }
  }

  const pages = listUiPages(repoRoot);
  if (pages.length === 0) {
    process.stderr.write(`i18n audit refused: no interface page under ${repoRoot}/server/ui\n`);
    return 2;
  }

  const report = auditUi(repoRoot);
  if (asJson) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    process.stdout.write(formatReport(report));
  }
  // ⭐⭐⭐ 1 ⇒ a key of the table has no English translation.
  return exitCodeFor(report);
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
