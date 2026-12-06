// ============================================================
// WASL — wave 6 (w6-4) — the guard of the Arabic of the JavaScript
// ------------------------------------------------------------
// ⭐ WHAT THIS TOOL DOES
//   It reads the JavaScript of the interface (server/ui/*.js) and
//   reports every Arabic string that is NOT inside a call of the
//   string table ⇒ so the migration of the Arabic of the JavaScript
//   into the table (src/i18n/strings.ts) is MEASURED (the count goes
//   down, it is never guessed).
// ⭐ THE FOUR PROOFS:
//   ① no file holds an Arabic string outside a call of `t(...)`
//     (the text of today must come from the table),
//   ② no file holds an Arabic word in a comment (the comments of the
//     pages are English),
//   ③ every key that a call points at EXISTS in the table,
//   ④ the default of every call is the `ar` of that key, byte for byte
//     (⇒ the output of the pages does NOT change).
// ⭐ EVERY FINDING NAMES ITS FILE AND ITS LINE.
// ⛔ It never writes a file and it never opens a network.
// ⛔ It never opens a database.
// ⭐ THE EXIT CODE IS PART OF THE CONTRACT:
//   0 => no violation of the four proofs,
//   1 => a violation of one of the four proofs,
//   2 => the arguments or the files are wrong (nothing was read).
// ============================================================

import fs from 'node:fs';
import path from 'node:path';

import { SCRIPT_STRINGS } from '../src/i18n/scripts.ts';

// ------------------------------------------------------------ the model

/** ⭐ The kinds of a finding that make the tool fail. */
export type GuardKind =
  | 'bare-arabic'
  | 'arabic-in-comment'
  | 'missing-key'
  | 'default-mismatch';

/** ⭐ One finding of the guard (it always names its file and its line). */
export interface GuardFinding {
  /** ⭐ What the tool found. */
  readonly kind: GuardKind;
  /** ⭐ The file, relative to the root of the project. */
  readonly file: string;
  /** ⭐ The line (1-based) — the line that holds the text. */
  readonly line: number;
  /** ⭐ The key of the table (empty when the finding is not about a key). */
  readonly key: string;
  /** ⭐ The sentence that says what is wrong. */
  readonly detail: string;
}

/** ⭐ The result of the reading of one file. */
export interface FileReport {
  /** ⭐ The file, relative to the root of the project. */
  readonly file: string;
  /** ⭐ The number of the Arabic sites that were examined. */
  readonly sites: number;
  /** ⭐ The number of the calls of `t(...)`. */
  readonly calls: number;
}

/** ⭐ The result of a whole run. */
export interface GuardReport {
  /** ⭐ The root of the project that was read. */
  readonly repoRoot: string;
  /** ⭐ The files that were read (relative to the root). */
  readonly files: readonly FileReport[];
  /** ⭐ The findings that make the tool fail. */
  readonly findings: readonly GuardFinding[];
  /** ⭐ The total of the Arabic sites that were examined. */
  readonly sites: number;
  /** ⭐ The total of the calls of `t(...)`. */
  readonly calls: number;
  /** ⭐ The number of the keys of the table. */
  readonly tableKeys: number;
}

// ------------------------------------------------------------ the tokens

/** ⭐ The kinds of a token of the JavaScript. */
export type TokenKind = 'comment' | 'string' | 'template' | 'name' | 'number' | 'punct';

/** ⭐ One token of the JavaScript. */
export interface Token {
  readonly kind: TokenKind;
  readonly start: number;
  readonly end: number;
  readonly line: number;
  readonly value: string;
}

/** ⭐ True when the character is a letter of the Arabic block. */
export function isArabicChar(char: string): boolean {
  const code = char.codePointAt(0) ?? 0;
  if (code >= 0x0600 && code <= 0x06ff) return true;
  if (code >= 0x0750 && code <= 0x077f) return true;
  if (code >= 0xfb50 && code <= 0xfdff) return true;
  if (code >= 0xfe70 && code <= 0xfeff) return true;
  return false;
}

/** ⭐ True when the text holds at least one Arabic letter. */
export function hasArabic(text: string): boolean {
  for (const char of text) {
    if (isArabicChar(char)) return true;
  }
  return false;
}

/**
 * ⭐ The tokens of a JavaScript source.
 *   It is a small lexer (not a parser): it knows the comments, the
 *   strings, the templates and the names ⇒ that is all the tool needs.
 */
export function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;
  let line = 1;
  const size = source.length;
  while (index < size) {
    const char = source[index] ?? '';
    if (char === '\n') {
      line += 1;
      index += 1;
      continue;
    }
    if (char === ' ' || char === '\t' || char === '\r') {
      index += 1;
      continue;
    }
    if (char === '/' && source[index + 1] === '/') {
      const end = source.indexOf('\n', index);
      const stop = end < 0 ? size : end;
      tokens.push({ kind: 'comment', start: index, end: stop, line, value: source.slice(index, stop) });
      index = stop;
      continue;
    }
    if (char === '/' && source[index + 1] === '*') {
      const close = source.indexOf('*/', index + 2);
      const stop = close < 0 ? size : close + 2;
      line += (source.slice(index, stop).match(/\n/g) ?? []).length;
      tokens.push({ kind: 'comment', start: index, end: stop, line, value: source.slice(index, stop) });
      index = stop;
      continue;
    }
    if (char === '"' || char === "'") {
      let cursor = index + 1;
      while (cursor < size) {
        const current = source[cursor];
        if (current === '\\') {
          cursor += 2;
          continue;
        }
        if (current === char) break;
        if (current === '\n') line += 1;
        cursor += 1;
      }
      const stop = Math.min(cursor + 1, size);
      tokens.push({
        kind: 'string',
        start: index,
        end: stop,
        line,
        value: source.slice(index + 1, cursor),
      });
      index = stop;
      continue;
    }
    if (char === '`') {
      let cursor = index + 1;
      let depth = 0;
      while (cursor < size) {
        const current = source[cursor];
        if (current === '\\') {
          cursor += 2;
          continue;
        }
        if (current === '\n') line += 1;
        if (current === '$' && source[cursor + 1] === '{') {
          depth += 1;
          cursor += 2;
          continue;
        }
        if (current === '}' && depth > 0) {
          depth -= 1;
          cursor += 1;
          continue;
        }
        if (current === '`' && depth === 0) break;
        cursor += 1;
      }
      const stop = Math.min(cursor + 1, size);
      tokens.push({
        kind: 'template',
        start: index,
        end: stop,
        line,
        value: source.slice(index + 1, cursor),
      });
      index = stop;
      continue;
    }
    if (/[A-Za-z_$]/.test(char)) {
      let cursor = index;
      while (cursor < size && /[A-Za-z0-9_$]/.test(source[cursor] ?? '')) cursor += 1;
      tokens.push({ kind: 'name', start: index, end: cursor, line, value: source.slice(index, cursor) });
      index = cursor;
      continue;
    }
    if (/[0-9]/.test(char)) {
      let cursor = index;
      while (cursor < size && /[0-9.]/.test(source[cursor] ?? '')) cursor += 1;
      tokens.push({ kind: 'number', start: index, end: cursor, line, value: source.slice(index, cursor) });
      index = cursor;
      continue;
    }
    tokens.push({ kind: 'punct', start: index, end: index + 1, line, value: char });
    index += 1;
  }
  return tokens;
}

// ------------------------------------------------------------ the calls

/** ⭐ One call of the table (`t(key, default[, vars])`). */
export interface TableCall {
  /** ⭐ The line of the call. */
  readonly line: number;
  /** ⭐ The key of the table. */
  readonly key: string;
  /** ⭐ The default of the call (the text of today). */
  readonly fallback: string;
  /** ⭐ The span of the default literal (the one that may hold Arabic). */
  readonly fallbackStart: number;
  readonly fallbackEnd: number;
}

/**
 * ⭐ Every call of the table of a source.
 *   A call is `t(` — the name `t` (never `something.t(`) — and it must
 *   carry a key and a default.
 */
export function findCalls(tokens: readonly Token[]): TableCall[] {
  const calls: TableCall[] = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]!;
    if (token.kind !== 'name' || token.value !== 't') continue;
    const before = tokens[index - 1];
    if (before && before.kind === 'punct' && before.value === '.') continue;
    const open = tokens[index + 1];
    if (!open || open.kind !== 'punct' || open.value !== '(') continue;
    // ⭐ the arguments of the call (split on the commas of the first level).
    const args: Token[][] = [];
    let current: Token[] = [];
    let depth = 0;
    let cursor = index + 2;
    for (; cursor < tokens.length; cursor += 1) {
      const piece = tokens[cursor]!;
      if (piece.kind === 'punct' && (piece.value === '(' || piece.value === '[' || piece.value === '{')) {
        depth += 1;
      } else if (piece.kind === 'punct' && (piece.value === ')' || piece.value === ']' || piece.value === '}')) {
        if (depth === 0 && piece.value === ')') break;
        depth -= 1;
      } else if (piece.kind === 'punct' && piece.value === ',' && depth === 0) {
        args.push(current);
        current = [];
        continue;
      }
      current.push(piece);
    }
    args.push(current);
    const keyToken = args[0]?.[0];
    const fallbackToken = args[1]?.[0];
    if (!keyToken || keyToken.kind !== 'string') continue;
    if (!fallbackToken || fallbackToken.kind !== 'string') continue;
    if ((args[1]?.length ?? 0) !== 1) continue;
    calls.push({
      line: token.line,
      key: keyToken.value,
      fallback: fallbackToken.value,
      fallbackStart: fallbackToken.start,
      fallbackEnd: fallbackToken.end,
    });
  }
  return calls;
}

// ------------------------------------------------------------ the table

/** ⭐ The shape of a table that the guard can read (any table). */
export type TableLike = Readonly<
  Record<string, Readonly<Record<string, { readonly ar: string; readonly en: string }>>>
>;

/** ⭐ The `ar` of a key of a table (undefined when the key is not there). */
export function arabicOf(table: TableLike, key: string): string | undefined {
  const dot = key.indexOf('.');
  if (dot < 0) return undefined;
  const group = table[key.slice(0, dot)];
  if (!group) return undefined;
  const message = group[key.slice(dot + 1)];
  if (!message) return undefined;
  return message.ar;
}

/** ⭐ The keys of a table, with the group. */
export function tableKeysOf(table: TableLike = SCRIPT_STRINGS): string[] {
  const keys: string[] = [];
  for (const screen of Object.keys(table)) {
    for (const name of Object.keys(table[screen] ?? {})) {
      keys.push(`${screen}.${name}`);
    }
  }
  return keys;
}

// ------------------------------------------------------------ the guard

/** ⭐ The folder of the interface (relative to the root of the project). */
export const UI_DIR = 'server/ui';

/**
 * ⭐ The files of the interface that the guard reads.
 *   Every `.js` of server/ui (the pages, the runtime and the console).
 */
export function listGuardedFiles(repoRoot: string): string[] {
  const folder = path.join(repoRoot, UI_DIR);
  if (!fs.existsSync(folder)) return [];
  return fs
    .readdirSync(folder)
    .filter((name) => name.endsWith('.js'))
    .sort()
    .map((name) => path.join(UI_DIR, name));
}

/** ⭐ The reading of one file: its findings and its counters. */
export function guardFile(
  source: string,
  file: string,
  table: TableLike = SCRIPT_STRINGS,
): { readonly findings: GuardFinding[]; readonly sites: number; readonly calls: number } {
  const tokens = tokenize(source);
  const calls = findCalls(tokens);
  const allowed = new Set<number>();
  for (const call of calls) allowed.add(call.fallbackStart);
  const findings: GuardFinding[] = [];
  let sites = 0;
  for (const token of tokens) {
    if (token.kind === 'comment') {
      if (hasArabic(token.value)) {
        findings.push({
          kind: 'arabic-in-comment',
          file,
          line: token.line,
          key: '',
          detail: 'the comment holds an Arabic word (the comments of the pages are English)',
        });
      }
      continue;
    }
    if (token.kind !== 'string' && token.kind !== 'template') continue;
    if (!hasArabic(token.value)) continue;
    sites += 1;
    if (allowed.has(token.start)) continue;
    findings.push({
      kind: 'bare-arabic',
      file,
      line: token.line,
      key: '',
      detail: 'the Arabic text is not inside a call of the table (t(key, default))',
    });
  }
  for (const call of calls) {
    const arabic = arabicOf(table, call.key);
    if (arabic === undefined) {
      findings.push({
        kind: 'missing-key',
        file,
        line: call.line,
        key: call.key,
        detail: 'the key of the call is not in the table of the strings',
      });
      continue;
    }
    if (arabic !== call.fallback) {
      findings.push({
        kind: 'default-mismatch',
        file,
        line: call.line,
        key: call.key,
        detail: 'the default of the call is not the `ar` of the key, byte for byte',
      });
    }
  }
  return { findings, sites, calls: calls.length };
}

/** ⭐ The whole run of the guard over a tree. */
export function guardRepo(repoRoot: string, table: TableLike = SCRIPT_STRINGS): GuardReport {
  const files: FileReport[] = [];
  const findings: GuardFinding[] = [];
  let sites = 0;
  let calls = 0;
  for (const relative of listGuardedFiles(repoRoot)) {
    const source = fs.readFileSync(path.join(repoRoot, relative), 'utf8');
    const result = guardFile(source, relative, table);
    findings.push(...result.findings);
    files.push({ file: relative, sites: result.sites, calls: result.calls });
    sites += result.sites;
    calls += result.calls;
  }
  return {
    repoRoot,
    files,
    findings,
    sites,
    calls,
    tableKeys: tableKeysOf(table).length,
  };
}

/** ⭐ The exit code of a report (the contract of the tool). */
export function exitCodeFor(report: GuardReport): number {
  return report.findings.length > 0 ? 1 : 0;
}

/** ⭐ The report of a run, ready to be printed. */
export function formatReport(report: GuardReport): string {
  const lines: string[] = [];
  for (const file of report.files) {
    lines.push(
      `  ${file.file.padEnd(26)} ${String(file.sites).padStart(4)} site(s)  ${String(file.calls).padStart(4)} call(s)`,
    );
  }
  for (const finding of report.findings) {
    lines.push(`  ✗ ${finding.file}:${finding.line} — ${finding.detail}${finding.key ? ` (${finding.key})` : ''}`);
  }
  lines.push(
    `TOTAL — ${report.sites} Arabic site(s) examined · ${report.calls} call(s) of the table · ` +
      `${report.findings.length} finding(s) · ${report.tableKeys} key(s) in the table`,
  );
  return lines.join('\n');
}

// ------------------------------------------------------------ the entry

/** ⭐ The root of the project (the folder of the tools). */
function defaultRepo(): string {
  return path.resolve(import.meta.dirname, '..');
}

/** ⭐ The entry of the tool (the exit code is the contract). */
export function main(argv: readonly string[] = process.argv.slice(2)): number {
  let repoRoot = defaultRepo();
  let asJson = false;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--repo' || argument === '-r') {
      const value = argv[index + 1];
      if (!value) {
        process.stderr.write('i18n-js-guard refused: the argument --repo needs a folder\n');
        return 2;
      }
      repoRoot = path.resolve(value);
      index += 1;
      continue;
    }
    if (argument === '--json') {
      asJson = true;
      continue;
    }
    if (argument === '--help' || argument === '-h') {
      process.stdout.write('usage: i18n-js-guard [--repo <folder>] [--json]\n');
      return 0;
    }
    process.stderr.write(`i18n-js-guard refused: unknown argument ${argument}\n`);
    return 2;
  }
  if (!fs.existsSync(path.join(repoRoot, UI_DIR))) {
    process.stderr.write(`i18n-js-guard refused: no ${UI_DIR} under ${repoRoot}\n`);
    return 2;
  }
  const report = guardRepo(repoRoot);
  if (asJson) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    process.stdout.write(`${formatReport(report)}\n`);
  }
  return exitCodeFor(report);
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
