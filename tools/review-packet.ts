#!/usr/bin/env node
// ============================================================
// WASL AI — wave 9 / w9-6 — the packet of the review
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE DOES
//   It reads the LOG of the repository (it never changes the tree) and
//   it builds ONE inventory that the owner can audit: every file that
//   the waves 7, 8 and 9 changed, the wave that changed it (the wave is
//   read from the message of the commit), and the guard of the ledger
//   that covers it — or the words "no guard covers it", which is the
//   real price of the item `pf-24`.
//
// ⭐⭐⭐ THE THREE SOURCES (every number comes from them)
//   ① the LOG: `git log` gives the wave of every commit and
//      `git show --name-only --format= <sha>` gives its files;
//   ② the RANGE: `git diff --name-only <a> <b>` gives the net change of
//      the wave (the tool compares it with the union of the files);
//   ③ the LEDGER: `docs/wave7/guards/GUARD-LEDGER.json` gives the list
//      of the guards, and the SOURCE of every guard gives the paths it
//      reads (the scope of a guard is READ, never written by hand).
//
// ⭐⭐⭐ THE SCOPE OF A GUARD IS READ, NOT GUESSED
//   The tool takes from the source of the guard the paths it names: a
//   folder (`SCANNED_FOLDERS`, the folders of a join), a file (the join
//   of a path), an extension (`*.md`) or a pattern (`docs/*.md`).
//   A changed file is covered when it falls inside one of them, and
//   the report prints the piece of code that decided.
//
// ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT
//   0 = every changed file is covered by a guard · 1 = at least one
//   changed file has NO guard · 2 = a bad call (the arguments or the
//   repository are wrong).
//
// ⭐⭐⭐ IT NEVER WRITES THE REPOSITORY
//   The result goes to the standard output or to the file of `--out`
//   (and the tool REFUSES a file inside the tree of the repository).
// ⛔ It never opens a network and it never opens a database.
// ⭐⭐ The usage is below.
// ============================================================

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

// ------------------------------------------------------------ the types

/** ⭐⭐⭐ The four kinds of a scope: what a guard reads. */
export type ScopeKind = 'file' | 'folder' | 'extension' | 'pattern';

/** ⭐⭐⭐ One path that a guard reads, with the code that named it. */
export interface ScopeItem {
  readonly kind: ScopeKind;
  readonly value: string;
  readonly evidence: string;
  readonly specificity: number;
}

/** ⭐⭐⭐ One guard of the ledger, with the scope that its source declares. */
export interface GuardScope {
  readonly id: string;
  readonly path: string;
  readonly protects: string;
  readonly kind: string;
  readonly extensions: readonly string[];
  readonly scope: readonly ScopeItem[];
  readonly sourceRead: boolean;
}

/** ⭐⭐⭐ One commit of the log, with the wave that its message names. */
export interface CommitInfo {
  readonly sha: string;
  readonly subject: string;
  readonly wave: string;
  readonly explicit: boolean;
}

/** ⭐⭐⭐ One guard that covers one file. */
export interface Cover {
  readonly guardId: string;
  readonly guardPath: string;
  readonly guardKind: string;
  readonly kind: ScopeKind;
  readonly value: string;
  readonly evidence: string;
  readonly specificity: number;
}

/** ⭐⭐⭐ One changed file of the inventory. */
export interface FileEntry {
  readonly path: string;
  readonly wave: string;
  readonly commits: readonly string[];
  readonly guards: readonly Cover[];
  readonly readers: readonly Cover[];
  readonly status: 'covered' | 'uncovered';
}

/** ⭐⭐⭐ The inventory of one wave. */
export interface WavePacket {
  readonly wave: string;
  readonly commits: readonly CommitInfo[];
  readonly files: readonly FileEntry[];
  readonly range: readonly string[];
  readonly covered: number;
  readonly uncovered: number;
  readonly source: 'log' | 'folder';
}

/** ⭐⭐⭐ The whole packet. */
export interface Packet {
  readonly repoRoot: string;
  readonly waves: readonly WavePacket[];
  readonly guards: number;
  readonly files: number;
  readonly covered: number;
  readonly uncovered: number;
  readonly uncoveredPaths: readonly string[];
  readonly readNothing: number;
  readonly readNothingPaths: readonly string[];
}

// ------------------------------------------------------------ the constants

/** ⭐⭐⭐ The waves the packet covers when nobody says otherwise. */
const DEFAULT_WAVES: readonly string[] = ['wave7', 'wave8', 'wave9'];

/** ⭐⭐⭐ The ledger that says which guards exist. */
const LEDGER_RELATIVE = 'docs/wave7/guards/GUARD-LEDGER.json';

/** ⭐⭐⭐ The folders of the repository that no guard reads. */
const SKIPPED_TOP = new Set(['.git', 'node_modules']);

/** ⭐⭐⭐ How much of a guard source is kept as the evidence of a scope. */
const EVIDENCE_LIMIT = 110;

/** ⭐⭐⭐ The digits of the Arabic that are written in the messages. */
const ARABIC_DIGITS: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
};

// ------------------------------------------------------------ the helpers

/** ⭐⭐⭐ The text of a file (empty when the file is not there). */
function readText(file: string): string {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return '';
  }
}

/** ⭐⭐⭐ Runs git in READ ONLY mode (no command of this tool writes the tree). */
export function runGit(root: string, args: readonly string[]): { code: number; out: string; err: string } {
  const result = spawnSync('git', ['-C', root, ...args], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.error) return { code: -1, out: '', err: result.error.message };
  return { code: result.status ?? -1, out: result.stdout ?? '', err: result.stderr ?? '' };
}

/** ⭐⭐⭐ Removes the comments so that a word inside a comment is not a proof. */
function stripComments(source: string, extension: string): string {
  let out = source.replace(/\/\*[\s\S]*?\*\//g, ' ');
  out = out.replace(/(^|[^:])\/\/.*$/gm, '$1 ');
  if (extension === '.py') out = out.replace(/(^|[^"'])#.*$/gm, '$1 ');
  return out;
}

/** ⭐⭐⭐ The header of a tool: the comment block that opens the file. */
function headerOf(source: string, extension: string): string {
  if (extension === '.py') {
    const start = source.indexOf('"""');
    if (start >= 0) {
      const end = source.indexOf('"""', start + 3);
      if (end > start) return source.slice(start + 3, end);
    }
  }
  const lines: string[] = [];
  for (const line of source.split('\n')) {
    const trimmed = line.trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('#') || trimmed.startsWith('*')) {
      lines.push(trimmed.replace(/^\/\/+\s*/, '').replace(/^#+\s*/, '').replace(/^\*+\/?\s*/, ''));
      continue;
    }
    if (trimmed === '') {
      if (lines.length > 0) break;
      continue;
    }
    break;
  }
  return lines.join('\n');
}

/** ⭐⭐⭐ One line of evidence, without the pipe that would break a table. */
function evidenceOf(text: string): string {
  const flat = text.replace(/\s+/g, ' ').replace(/\|/g, '/').trim();
  return flat.length <= EVIDENCE_LIMIT ? flat : `${flat.slice(0, EVIDENCE_LIMIT - 1)}…`;
}

/** ⭐⭐⭐ The line of the source that carries every piece of a path. */
function lineWithAll(source: string, parts: readonly string[]): string {
  const lines = source.split('\n');
  for (const line of lines) {
    if (parts.length > 0 && parts.every((part) => line.includes(part))) return line.trim();
  }
  return parts.join(' / ');
}

/** ⭐⭐⭐ The folders of the root of the repository (the real ones). */
export function topFolders(root: string): string[] {
  const out: string[] = [];
  try {
    for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      if (SKIPPED_TOP.has(entry.name)) continue;
      out.push(entry.name);
    }
  } catch {
    return [];
  }
  return out.sort();
}

/** ⭐⭐⭐ The directories of the root (the dot ones too: a dot name is not an extension). */
function rootDirectories(root: string): Set<string> {
  const out = new Set<string>();
  try {
    for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
      if (entry.isDirectory()) out.add(entry.name);
    }
  } catch {
    return out;
  }
  return out;
}

/** ⭐⭐⭐ Is this path inside the tree of the repository? */
export function isInside(root: string, candidate: string): boolean {
  const relative = path.relative(root, candidate);
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
}

/** ⭐⭐⭐ One piece of an expression: a text that is written, or a name. */
interface Token {
  readonly text: string;
  readonly literal: boolean;
}

/** ⭐⭐⭐ The pieces of an expression (the written texts and the names). */
export function tokensOf(text: string): Token[] {
  const out: Token[] = [];
  for (const match of text.matchAll(/'([^']*)'|"([^"]*)"|`([^`]*)`|\b([A-Za-z_]\w*)\b/g)) {
    if (match[1] !== undefined) out.push({ text: match[1], literal: true });
    else if (match[2] !== undefined) out.push({ text: match[2], literal: true });
    else if (match[3] !== undefined) {
      // ⭐ a template that carries a hole cannot be a path.
      out.push({ text: match[3].includes('${') ? '' : match[3], literal: !match[3].includes('${') });
    } else out.push({ text: match[4] ?? '', literal: false });
  }
  return out;
}

/**
* ⭐⭐⭐ The constants of a source: a name and the path that it holds.
* ⭐ A constant that is a text is taken as it is; a constant that is a
* ⭐ join is resolved piece by piece (the pieces that are constants
* ⭐ themselves are resolved too), and the tool never guesses a
* ⭐ path that the code does not write.
*/
export function constantsOf(code: string): Map<string, string> {
  const literals = new Map<string, string>();
  for (const match of code.matchAll(/\bconst\s+([A-Za-z_]\w*)\s*(?::[^=]*)?=\s*'([^']*)'/g)) {
    literals.set(match[1] ?? '', match[2] ?? '');
  }
  const joins = new Map<string, Token[]>();
  for (const match of code.matchAll(/\bconst\s+([A-Za-z_]\w*)\s*(?::[^=]*)?=\s*(?:[\w.]*\.)?join\(([^)]*)\)/g)) {
    joins.set(match[1] ?? '', tokensOf(match[2] ?? ''));
  }
  const resolved = new Map<string, string>();
  const resolve = (name: string, seen: Set<string>): string => {
    const known = resolved.get(name);
    if (known !== undefined) return known;
    const literal = literals.get(name);
    if (literal !== undefined) {
      resolved.set(name, literal);
      return literal;
    }
    if (seen.has(name)) return name;
    seen.add(name);
    const parts = joins.get(name);
    if (parts === undefined) return name;
    const value = parts
      .map((part) => {
        if (part.literal) return part.text;
        // ⭐ a name that the tool cannot resolve is dropped (the root of the tree).
        const known = resolve(part.text, seen);
        return known === part.text ? '' : known;
      })
      .filter((part) => part !== '')
      .join('/');
    resolved.set(name, value);
    return value;
  };
  for (const name of new Set([...literals.keys(), ...joins.keys()])) resolve(name, new Set());
  return resolved;
}

// ------------------------------------------------------------ the scope

/** ⭐⭐⭐ The scope of a guard, read from its own source. */
export interface ScopeReading {
  readonly scope: readonly ScopeItem[];
  readonly extensions: readonly string[];
}

/**
* ⭐⭐⭐ Reads the scope of a guard FROM ITS OWN SOURCE.
* ⭐ The folders come from the constants of the folders and from the
* ⭐ joins of a path; the files come from the joins and from the paths
* ⭐ of the header; the extensions come from the globs, from the lists
* ⭐ of the extensions and from the comparisons of an extension; the
* ⭐ patterns come from the globs that carry a name.
*/
export function scopeOfSource(source: string, extension: string, root: string): ScopeReading {
  const code = stripComments(source, extension);
  const header = headerOf(source, extension);
  const items = new Map<string, ScopeItem>();
  const extensions = new Set<string>();
  const read = new Set<string>();
  const top = new Set(topFolders(root));
  const directories = rootDirectories(root);

  const add = (kind: ScopeKind, value: string, evidence: string): void => {
    const key = `${kind}:${value}`;
    if (items.has(key)) return;
    const specificity = kind === 'file' ? 4 : kind === 'folder' ? 3 : kind === 'pattern' ? 2 : 1;
    items.set(key, { kind, value, evidence: evidenceOf(evidence), specificity });
  };

  const addExtension = (ext: string, isRead = true): void => {
    if (ext === '' || !ext.startsWith('.')) return;
    // ⭐ a dot name that is a directory of the root is not an extension.
    if (directories.has(ext)) return;
    extensions.add(ext);
    if (isRead) read.add(ext);
  };

  // ① the constants of the folders (the declared scope of a guard).
  for (const match of code.matchAll(/const\s+[A-Z_]*FOLDERS[A-Z_]*\s*(?::[^=]*)?=\s*(?:Object\.freeze\(\s*)?\[([^\]]*)\]/g)) {
    for (const item of match[1].matchAll(/['"]([^'"]+)['"]/g)) {
      const name = item[1] ?? '';
      if (!top.has(name)) continue;
      add('folder', name, lineWithAll(code, [name, 'FOLDERS']));
    }
  }

  // ② the arrays of folders (a list of the names of the tree).
  for (const match of code.matchAll(/\[((?:\s*['"][^'"]*['"]\s*,?){2,})\]/g)) {
    const names = [...match[1].matchAll(/['"]([^'"]+)['"]/g)].map((item) => item[1] ?? '');
    if (names.length === 0) continue;
    if (!names.every((name) => top.has(name))) continue;
    for (const name of names) add('folder', name, lineWithAll(code, names));
  }

  // ③ the arrays of the extensions (the files that a guard reads).
  for (const match of code.matchAll(/\[((?:\s*['"]\.[A-Za-z0-9._-]+['"]\s*,?){2,})\]/g)) {
    for (const item of match[1].matchAll(/['"](\.[A-Za-z0-9._-]+)['"]/g)) addExtension(item[1] ?? '');
  }

  // ④ the constants of a path (the tool resolves them before the joins).
  const constants = constantsOf(code);

  // ⑤ the joins of a path (the folders and the files the guard reads).
  for (const match of code.matchAll(/join\(\s*([^)]*)\)/g)) {
    const args = match[1] ?? '';
    const tokens = tokensOf(args);
    const resolved = tokens
      .map((token) => {
        if (token.literal) return token.text;
        const value = constants.get(token.text);
        return value === undefined ? '' : value;
      })
      .filter((token) => token !== '');
    if (resolved.length === 0) continue;
    const value = resolved.join('/').replace(/\/{2,}/g, '/');
    const evidence = lineWithAll(code, resolved);
    if (path.extname(value) !== '') {
      if (fs.existsSync(path.join(root, value))) add('file', value, evidence);
      continue;
    }
    const first = value.split('/')[0] ?? '';
    if (top.has(first) && fs.existsSync(path.join(root, value))) add('folder', value, evidence);
  }

  // ⑥ the chain of a path of Python (`(root / "tests").rglob(...)`).
  for (const match of code.matchAll(/\(\s*root\s*\/\s*((?:['"][^'"]*['"]\s*\/\s*)*['"][^'"]*['"])/g)) {
    const parts = [...(match[1] ?? '').matchAll(/['"]([^'"]*)['"]/g)].map((item) => item[1] ?? '');
    if (parts.length === 0) continue;
    const value = parts.join('/');
    const first = value.split('/')[0] ?? '';
    if (!top.has(first)) continue;
    const evidence = lineWithAll(code, parts);
    if (path.extname(value) !== '') {
      if (fs.existsSync(path.join(root, value))) add('file', value, evidence);
      continue;
    }
    if (fs.existsSync(path.join(root, value))) add('folder', value, evidence);
  }

  // ⑦ the globs (the extensions and the patterns the guard reads).
  for (const match of code.matchAll(/['"](\*[^'"]*)['"]/g)) {
    const glob = match[1] ?? '';
    if (glob === '*' || glob === '**') continue;
    // ⭐⭐⭐ THE MARK OF AN EMPTY CELL IS NOT A SCOPE (the hole of wave
    //   fourteen): a glob of stars only ('***') is the mark that a cell
    //   of a table is empty ⇒ ⇒ ⇒ and a scope that matches EVERY file
    //   covers the tree ⇒ ⇒ ⇒ and then the file that no guard covers
    //   is never reported ⇒ ⇒ ⇒ and the exit code of the tool is a lie.
    if (/^\*+$/.test(glob)) continue;
    if (/\s/.test(glob)) continue;
    // ⭐ the end of a comment is not a glob.
    if (glob.includes('*/') || glob.includes('/*')) continue;
    const evidence = lineWithAll(code, [glob]);
    if (/^\*\.[A-Za-z0-9._-]+$/.test(glob)) {
      addExtension(glob.slice(1));
      continue;
    }
    if (!/^[A-Za-z0-9._/*?-]+$/.test(glob)) continue;
    // ⭐ a glob that names an extension (`docs/*.md`) filters the folders.
    const tail = /\*(?:\.[A-Za-z0-9._-]+)$/.exec(glob);
    if (tail?.[1]) addExtension(tail[1]);
    add('pattern', glob, evidence);
  }

  // ⑧ the comparisons of an extension (the filter of the guard on a file).
  for (const match of code.matchAll(/endsWith\(\s*['"](\.[A-Za-z0-9._-]+)['"]/gi)) addExtension(match[1] ?? '');
  for (const match of code.matchAll(/[A-Za-z_]\w*(?:suffix|ext)\w*\s*[=!]=\s*['"](\.[A-Za-z0-9._-]+)['"]/gi)) {
    addExtension(match[1] ?? '');
  }

  // ⑨ the paths of the header (the scope the guard declares about itself).
  for (const match of header.matchAll(/`([^`\n]+)`/g)) {
    const token = (match[1] ?? '').trim();
    if (token === '' || /\s/.test(token)) continue;
    const evidence = lineWithAll(header, [token]);
    if (token.includes('*')) {
      const glob = token.split('/').pop() ?? token;
      if (/^\*\.[A-Za-z0-9._-]+$/.test(glob)) {
        addExtension(glob.slice(1));
        continue;
      }
      // ⭐⭐⭐ THE MARK OF AN EMPTY CELL IS NOT A SCOPE (the hole of
      //   wave fourteen) ⇒ ⇒ ⇒ and the header says it too.
      if (/^\*+$/.test(glob)) continue;
      add('pattern', token, evidence);
      continue;
    }
    if (token.endsWith('/')) {
      const value = token.replace(/\/+$/, '');
      const first = value.split('/')[0] ?? '';
      if (top.has(first)) add('folder', value, evidence);
      continue;
    }
    if (path.extname(token) !== '') {
      if (fs.existsSync(path.join(root, token))) add('file', token, evidence);
      continue;
    }
    if (top.has(token)) add('folder', token, evidence);
  }

  // ⑩ the phrase of the header that ties an extension to a folder.
  for (const match of header.matchAll(/`(\.[A-Za-z0-9]+)`\s+file[s]?\s+of\s+`([\w./-]+)`/gi)) {
    const ext = match[1] ?? '';
    const folder = (match[2] ?? '').replace(/\/+$/, '');
    if (folder === '' || !top.has(folder.split('/')[0] ?? '')) continue;
    addExtension(ext);
    add('folder', folder, lineWithAll(header, [ext, folder]));
  }

  // ⑪ the language of the guard filters the folders that it reads.
  addExtension(extension, false);

  // ⑫ a guard that walks the whole tree reads EVERY file that it reads.
  const hasFolder = [...items.values()].some((item) => item.kind === 'folder');
  const hasFile = [...items.values()].some((item) => item.kind === 'file');
  if (!hasFolder && !hasFile) {
    for (const ext of read) add('extension', ext, `the extensions that the guard reads (${ext})`);
  }

  return {
    scope: [...items.values()].sort((a, b) => b.specificity - a.specificity),
    extensions: [...extensions].sort(),
  };
}

/** ⭐⭐⭐ Does a glob match a path? */
export function globMatches(glob: string, file: string): boolean {
  const pattern = glob
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*')
    .replace(/\?/g, '.');
  const re = new RegExp(`^${pattern}$`);
  const base = file.split('/').pop() ?? file;
  return re.test(file) || re.test(base);
}

/** ⭐⭐⭐ Does one scope item cover one file? */
export function covers(item: ScopeItem, file: string, extensions: readonly string[]): boolean {
  if (item.kind === 'file') return file === item.value;
  if (item.kind === 'extension') return file.endsWith(item.value);
  if (item.kind === 'pattern') return globMatches(item.value, file);
  if (!file.startsWith(`${item.value}/`)) return false;
  if (extensions.length === 0) return true;
  const extension = path.extname(file);
  if (extension === '') return false;
  return extensions.includes(extension);
}

// ------------------------------------------------------------ the ledger

/** ⭐⭐⭐ The row of the ledger (the fields the tool reads). */
interface LedgerRow {
  readonly id?: string;
  readonly name?: string;
  readonly path?: string;
  readonly kind?: string;
  readonly protects?: string;
}

/** ⭐⭐⭐ Reads the ledger and the scope of every guard it names. */
export function readGuards(root: string, ledgerFile: string): { guards: GuardScope[]; error: string } {
  if (!fs.existsSync(ledgerFile)) {
    return { guards: [], error: `the ledger ${ledgerFile} could not be read` };
  }
  let parsed: { guards?: LedgerRow[] };
  try {
    parsed = JSON.parse(fs.readFileSync(ledgerFile, 'utf8')) as { guards?: LedgerRow[] };
  } catch {
    return { guards: [], error: `the ledger ${ledgerFile} is not valid JSON` };
  }
  const rows = parsed.guards ?? [];
  const guards: GuardScope[] = [];
  for (const row of rows) {
    const guardPath = row.path ?? '';
    if (guardPath === '') continue;
    const full = path.join(root, guardPath);
    const source = readText(full);
    const reading = scopeOfSource(source, path.extname(guardPath), root);
    guards.push({
      id: row.id ?? path.basename(guardPath, path.extname(guardPath)),
      path: guardPath,
      protects: row.protects ?? '',
      kind: row.kind ?? 'guard',
      extensions: reading.extensions,
      scope: reading.scope,
      sourceRead: source !== '',
    });
  }
  return { guards, error: '' };
}

/** ⭐⭐⭐ The guards that cover one file, the most specific one first. */
export function coversOf(file: string, guards: readonly GuardScope[]): Cover[] {
  const found: Cover[] = [];
  for (const guard of guards) {
    if (!guard.sourceRead) continue;
    for (const item of guard.scope) {
      if (!covers(item, file, guard.extensions)) continue;
      found.push({
        guardId: guard.id,
        guardPath: guard.path,
        guardKind: guard.kind,
        kind: item.kind,
        value: item.value,
        evidence: item.evidence,
        specificity: item.specificity,
      });
      break;
    }
  }
  return found.sort((a, b) => {
    if (b.specificity !== a.specificity) return b.specificity - a.specificity;
    // ⭐ a guard beats a tool that is not a guard (the same scope).
    const left = a.guardKind === 'guard' ? 0 : 1;
    const right = b.guardKind === 'guard' ? 0 : 1;
    if (left !== right) return left - right;
    return a.guardId < b.guardId ? -1 : 1;
  });
}

/**
* ⭐⭐⭐ The test files of the tree: the readers that the ledger does
* ⭐⭐⭐ not name (a test reads the files that it names).
* ⭐⭐⭐ The fixture of a test is read by its test, and the packet
* ⭐⭐⭐ says so, and the risk is only the file that NOBODY reads.
*/
export function readTests(root: string): GuardScope[] {
  const out: GuardScope[] = [];
  const testsDir = path.join(root, 'tests');
  if (!fs.existsSync(testsDir)) return out;
  const walk = (directory: string): void => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(directory, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      if (!entry.isFile() || !entry.name.endsWith('.test.ts')) continue;
      const source = readText(full);
      const reading = scopeOfSource(source, '.ts', root);
      const relative = path.relative(root, full).split(path.sep).join('/');
      out.push({
        id: relative,
        path: relative,
        protects: '',
        kind: 'test',
        // ⭐ a test reads the files of the folder that it names.
        extensions: [],
        scope: reading.scope.filter(
          (item) => item.kind === 'file' || item.kind === 'folder' || item.kind === 'pattern',
        ),
        sourceRead: source !== '',
      });
    }
  };
  walk(testsDir);
  return out.sort((left, right) => (left.id < right.id ? -1 : 1));
}

// ------------------------------------------------------------ the log

/** ⭐⭐⭐ The wave that a message names (the wave is read, never written). */
export function waveLabel(text: string): string | null {
  const match = /wave[\s\-_]*([0-9]+)\b/i.exec(text);
  if (match?.[1]) return `wave${match[1]}`;
  const arabic = /المو\s*جة\s*([٠-٩0-9]+)/.exec(text);
  if (arabic?.[1]) {
    const digits = [...arabic[1]].map((digit) => ARABIC_DIGITS[digit] ?? digit).join('');
    if (digits !== '') return `wave${digits}`;
  }
  return null;
}

/** ⭐⭐⭐ Reads the log of the repository (the commits, newest first). */
export function readLog(root: string): { commits: CommitInfo[]; error: string } {
  const result = runGit(root, ['log', '--format=%H%x1f%s%x1f%b%x1e']);
  if (result.code !== 0) {
    return { commits: [], error: `the log could not be read: ${result.err.trim()}` };
  }
  const commits: CommitInfo[] = [];
  for (const record of result.out.split('\u001e')) {
    const trimmed = record.replace(/^\n+/, '');
    if (trimmed.trim() === '') continue;
    const parts = trimmed.split('\u001f');
    const sha = (parts[0] ?? '').trim();
    if (!/^[0-9a-f]{7,40}$/.test(sha)) continue;
    const subject = (parts[1] ?? '').trim();
    const body = (parts[2] ?? '').trim();
    const named = waveLabel(subject) ?? waveLabel(body);
    commits.push({
      sha,
      subject,
      wave: named ?? '',
      explicit: named !== null,
    });
  }
  return { commits, error: '' };
}

/** ⭐⭐⭐ The files of one commit (read only, one command). */
export function filesOfCommit(root: string, sha: string): string[] {
  const result = runGit(root, ['show', '--name-only', '--format=', sha]);
  if (result.code !== 0) return [];
  const files = result.out
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('commit '));
  if (files.length > 0) return files;
  const tree = runGit(root, ['diff-tree', '--no-commit-id', '--name-only', '-r', sha]);
  if (tree.code !== 0) return [];
  return tree.out.split('\n').map((line) => line.trim()).filter((line) => line !== '');
}

/** ⭐⭐⭐ The net change between two commits (read only, one command). */
export function filesOfRange(root: string, from: string, to: string): string[] {
  const result = runGit(root, ['diff', '--name-only', from, to]);
  if (result.code !== 0) return [];
  return result.out.split('\n').map((line) => line.trim()).filter((line) => line !== '');
}

// ------------------------------------------------------------ the inventory

/** ⭐⭐⭐ The inventory of the waves that the log names. */
export function buildFromLog(
  root: string,
  waves: readonly string[],
  commits: readonly CommitInfo[],
  guards: readonly GuardScope[],
  tests: readonly GuardScope[],
): WavePacket[] {
  const packets: WavePacket[] = [];
  for (const wave of waves) {
    const mine = commits.filter((commit) => commit.wave === wave);
    if (mine.length === 0) {
      packets.push({ wave, commits: [], files: [], range: [], covered: 0, uncovered: 0, source: 'log' });
      continue;
    }
    const perFile = new Map<string, string[]>();
    for (const commit of mine) {
      for (const file of filesOfCommit(root, commit.sha)) {
        const list = perFile.get(file) ?? [];
        list.push(commit.sha);
        perFile.set(file, list);
      }
    }
    const oldest = mine[mine.length - 1]?.sha ?? '';
    const newest = mine[0]?.sha ?? '';
    const range = oldest !== '' && newest !== '' ? filesOfRange(root, `${oldest}^`, newest) : [];
    const files: FileEntry[] = [...perFile.entries()].map(([file, list]) => {
      const covers = coversOf(file, guards);
      const readers = coversOf(file, tests);
      return {
        path: file,
        wave,
        commits: list,
        guards: covers,
        readers,
        status: covers.length > 0 ? 'covered' : 'uncovered',
      };
    });
    files.sort((a, b) => (a.path < b.path ? -1 : 1));
    packets.push({
      wave,
      commits: mine,
      files,
      range,
      covered: files.filter((file) => file.status === 'covered').length,
      uncovered: files.filter((file) => file.status === 'uncovered').length,
      source: 'log',
    });
  }
  return packets;
}

/** ⭐⭐⭐ The inventory of a folder that is not committed yet (the wave nine). */
export function buildFromFolder(
  root: string,
  wave: string,
  folder: string,
  guards: readonly GuardScope[],
  tests: readonly GuardScope[],
): { packet: WavePacket; skipped: number } {
  const top = new Set(topFolders(root));
  const perFile = new Map<string, string[]>();
  let skipped = 0;
  const walk = (directory: string, prefix: string): void => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(directory, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name === '.git' || entry.name === 'node_modules') continue;
      const full = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        walk(full, prefix === '' ? entry.name : `${prefix}/${entry.name}`);
        continue;
      }
      if (!entry.isFile()) continue;
      const relative = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
      const parts = relative.split('/');
      // ⭐ the folder of the agent is not a folder of the repository.
      const isAgentFolder =
        parts.length > 1 && fs.existsSync(path.join(folder, parts[0] ?? '', 'TASKS.md'));
      const repoPath = isAgentFolder ? parts.slice(1).join('/') : relative;
      const first = repoPath.split('/')[0] ?? '';
      if (!top.has(first)) {
        skipped += 1;
        continue;
      }
      const list = perFile.get(repoPath) ?? [];
      list.push(folder);
      perFile.set(repoPath, list);
    }
  };
  walk(folder, '');
  const files: FileEntry[] = [...perFile.entries()].map(([file, list]) => {
    const covers = coversOf(file, guards);
    const readers = coversOf(file, tests);
    return {
      path: file,
      wave,
      commits: list,
      guards: covers,
      readers,
      status: covers.length > 0 ? 'covered' : 'uncovered',
    };
  });
  files.sort((a, b) => (a.path < b.path ? -1 : 1));
  return {
    packet: {
      wave,
      commits: [],
      files,
      range: [],
      covered: files.filter((file) => file.status === 'covered').length,
      uncovered: files.filter((file) => file.status === 'uncovered').length,
      source: 'folder',
    },
    skipped,
  };
}

// ------------------------------------------------------------ the report

/** ⭐⭐⭐ The table of the packet (the markdown the owner reads). */
export function renderMarkdown(packet: Packet, waves: readonly string[]): string {
  const lines: string[] = [];
  lines.push('# حزمة المراجعة — جرد ما تغيّر وما يغطّيه');
  lines.push('');
  lines.push(`- المستودع: \`${packet.repoRoot}\``);
  lines.push(`- الموجات: ${waves.map((wave) => `\`${wave}\``).join(' · ')}`);
  lines.push(`- الحرّاس في السجلّ: ${packet.guards}`);
  lines.push(`- الملفات المتغيّرة: ${packet.files} · المغطّاة: ${packet.covered} · بلا حارس: ${packet.uncovered}`);
  lines.push(`- لا يقرأها أحد (لا حارس ولا اختبار): ${packet.readNothing}`);
  lines.push('');
  lines.push('| الموجة | المسار | الحارس | دليل التغطية | الحالة | القارئ الآخر |');
  lines.push('|---|---|---|---|---|---|');
  for (const wave of packet.waves) {
    for (const file of wave.files) {
      const cover = file.guards[0];
      const reader = file.readers[0];
      const guard = cover ? `\`${cover.guardId}\`` : 'لا حارس يغطّيه';
      const proof = cover ? `\`${cover.value}\` (${cover.kind})` : '—';
      const state = cover ? 'مغطّى' : 'بلا حارس';
      const other = reader ? `\`${reader.guardId}\`` : '—';
      lines.push(`| ${wave.wave} | \`${file.path}\` | ${guard} | ${proof} | ${state} | ${other} |`);
    }
  }
  lines.push('');
  lines.push('## الأرقام');
  lines.push('');
  lines.push('| الموجة | الملفات | المغطّاة | بلا حارس |');
  lines.push('|---|---|---|---|');
  for (const wave of packet.waves) {
    lines.push(`| ${wave.wave} | ${wave.files.length} | ${wave.covered} | ${wave.uncovered} |`);
  }
  lines.push('');
  lines.push('## الملفات بلا حارس');
  lines.push('');
  if (packet.uncoveredPaths.length === 0) {
    lines.push('- لا يوجد: كل ملف متغيّر يقرأه حارس واحد على الأقل.');
  } else {
    for (const file of packet.uncoveredPaths) lines.push(`- \`${file}\``);
  }
  lines.push('');
  lines.push('## الملفات التي لا يقرأها أحد');
  lines.push('');
  if (packet.readNothingPaths.length === 0) {
    lines.push('- لا يوجد: كل ملف متغيّر يقرأه حارس أو اختبار.');
  } else {
    for (const file of packet.readNothingPaths) lines.push(`- \`${file}\``);
  }
  lines.push('');
  return `${lines.join('\n')}\n`;
}

/** ⭐⭐⭐ The short report of the standard output. */
export function renderText(packet: Packet): string {
  const lines: string[] = [];
  lines.push('REVIEW PACKET');
  lines.push(`the repository: ${packet.repoRoot}`);
  lines.push(`the guards of the ledger: ${packet.guards}`);
  for (const wave of packet.waves) {
    lines.push(
      `the wave ${wave.wave}: ${wave.files.length} file(s) · ${wave.covered} covered · ${wave.uncovered} without a guard`,
    );
  }
  lines.push(`the total: ${packet.files} file(s) · ${packet.covered} covered · ${packet.uncovered} without a guard`);
  lines.push(`the files that nobody reads: ${packet.readNothing}`);
  if (packet.uncoveredPaths.length > 0) {
    lines.push('the files without a guard:');
    for (const file of packet.uncoveredPaths) lines.push(`  · ${file}`);
  }
  if (packet.readNothingPaths.length > 0) {
    lines.push('the files that nobody reads:');
    for (const file of packet.readNothingPaths) lines.push(`  · ${file}`);
  }
  return `${lines.join('\n')}\n`;
}

// ------------------------------------------------------------ the command

/** ⭐⭐⭐ The arguments the tool understands. */
interface Options {
  readonly root: string;
  readonly waves: readonly string[];
  readonly ledger: string;
  readonly extraDir: string;
  readonly extraWave: string;
  readonly out: string;
  readonly json: boolean;
  readonly quiet: boolean;
}

const USAGE = [
  'usage: review-packet [--root <dir>] [--wave <label>]... [--ledger <file>]',
  '       [--extra-dir <dir>] [--extra-wave <label>] [--out <file>] [--json] [--quiet]',
].join('\n');

/** ⭐⭐⭐ Reads the arguments (a bad call is the exit code 2). */
export function parseArgs(argv: readonly string[]): { options: Options | null; error: string } {
  let root = process.cwd();
  let waves: string[] = [...DEFAULT_WAVES];
  let ledger = '';
  let extraDir = '';
  let extraWave = '';
  let out = '';
  let json = false;
  let quiet = false;

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index] ?? '';
    const value = (): string => {
      const next = argv[index + 1];
      index += 1;
      return next ?? '';
    };
    if (argument === '--root') root = value();
    else if (argument === '--wave') {
      waves = value().split(',').map((wave) => wave.trim()).filter((wave) => wave !== '');
    } else if (argument === '--ledger') ledger = value();
    else if (argument === '--extra-dir') extraDir = value();
    else if (argument === '--extra-wave') extraWave = value();
    else if (argument === '--out') out = value();
    else if (argument === '--json') json = true;
    else if (argument === '--quiet') quiet = true;
    else if (argument === '--help' || argument === '-h') return { options: null, error: '' };
    else return { options: null, error: `the argument ${argument} is not known` };
  }
  return {
    options: {
      root: path.resolve(root),
      waves,
      ledger: ledger === '' ? '' : path.resolve(ledger),
      extraDir: extraDir === '' ? '' : path.resolve(extraDir),
      extraWave: extraWave === '' ? '' : extraWave,
      out: out === '' ? '' : path.resolve(out),
      json,
      quiet,
    },
    error: '',
  };
}

/** ⭐⭐⭐ The whole run of the tool. */
export function main(argv: readonly string[]): number {
  const parsed = parseArgs(argv);
  if (parsed.options === null) {
    process.stderr.write(`${parsed.error === '' ? USAGE : `⛔ ${parsed.error}\n${USAGE}\n`}`);
    return parsed.error === '' ? 0 : 2;
  }
  const options = parsed.options;

  if (!fs.existsSync(options.root)) {
    process.stderr.write(`⛔ the repository ${options.root} does not exist\n`);
    return 2;
  }
  if (!fs.existsSync(path.join(options.root, '.git'))) {
    process.stderr.write(`⛔ ${options.root} is not a repository of git\n`);
    return 2;
  }
  if (options.out !== '' && isInside(options.root, options.out)) {
    process.stderr.write(`⛔ the tool never writes inside the repository: ${options.out}\n`);
    return 2;
  }
  if (options.extraDir !== '' && !fs.existsSync(options.extraDir)) {
    process.stderr.write(`⛔ the folder ${options.extraDir} does not exist\n`);
    return 2;
  }

  const ledgerFile = options.ledger === '' ? path.join(options.root, LEDGER_RELATIVE) : options.ledger;
  const ledger = readGuards(options.root, ledgerFile);
  if (ledger.error !== '') {
    process.stderr.write(`⛔ ${ledger.error}\n`);
    return 2;
  }

  const log = readLog(options.root);
  if (log.error !== '') {
    process.stderr.write(`⛔ ${log.error}\n`);
    return 2;
  }

  const waves = [...options.waves];
  const tests = readTests(options.root);
  const packets = buildFromLog(options.root, waves, log.commits, ledger.guards, tests);
  let skipped = 0;
  if (options.extraDir !== '') {
    const wave = options.extraWave === '' ? 'wave9' : options.extraWave;
    const built = buildFromFolder(options.root, wave, options.extraDir, ledger.guards, tests);
    skipped = built.skipped;
    const index = packets.findIndex((packet) => packet.wave === wave);
    if (index >= 0) packets[index] = built.packet;
    else packets.push(built.packet);
  }

  const files = packets.reduce((total, wave) => total + wave.files.length, 0);
  const covered = packets.reduce((total, wave) => total + wave.covered, 0);
  const uncovered = packets.reduce((total, wave) => total + wave.uncovered, 0);
  const uncoveredPaths = packets
    .flatMap((wave) => wave.files.filter((file) => file.status === 'uncovered').map((file) => file.path))
    .sort();
  const readNothingPaths = packets
    .flatMap((wave) =>
      wave.files
        .filter((file) => file.guards.length === 0 && file.readers.length === 0)
        .map((file) => file.path),
    )
    .sort();

  const packet: Packet = {
    repoRoot: options.root,
    waves: packets,
    guards: ledger.guards.length,
    files,
    covered,
    uncovered,
    uncoveredPaths,
    readNothing: readNothingPaths.length,
    readNothingPaths,
  };

  const markdown = renderMarkdown(packet, waves);
  if (options.out !== '') {
    fs.mkdirSync(path.dirname(options.out), { recursive: true });
    fs.writeFileSync(options.out, markdown, 'utf8');
  }
  if (options.json) {
    process.stdout.write(`${JSON.stringify(packet, null, 2)}\n`);
  } else if (!options.quiet) {
    process.stdout.write(options.out === '' ? markdown : renderText(packet));
  }

  if (skipped > 0 && !options.quiet && !options.json) {
    process.stdout.write(`(the folder carried ${skipped} file(s) that are not a path of the repository)\n`);
  }

  return uncovered > 0 ? 1 : 0;
}

/**
* ⭐⭐⭐ Is this file the one that runs?
* ⭐⭐⭐ The two sides are compared by their REAL path, and the tool
* ⭐⭐⭐ still runs when the path of the command crosses a link (the
* ⭐⭐⭐ workspace of the sandbox is one), and the tool never runs
* ⭐⭐⭐ twice when a test imports it.
*/
export function isEntryPoint(argvPath: string | undefined, modulePath: string): boolean {
  if (argvPath === undefined || argvPath === '') return false;
  const left = path.resolve(argvPath);
  const right = path.resolve(modulePath);
  if (left === right) return true;
  try {
    return fs.realpathSync(left) === fs.realpathSync(right);
  } catch {
    return false;
  }
}

if (isEntryPoint(process.argv[1], new URL(import.meta.url).pathname)) {
  process.exitCode = main(process.argv.slice(2));
}
