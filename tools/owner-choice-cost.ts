#!/usr/bin/env node
// ============================================================
// WASL AI — wave 9 (w9-7) — the cost of the open decisions of the owner
// ------------------------------------------------------------
// ⭐ WHAT THIS TOOL DOES
//   It measures the price of the three decisions that wait for the
//   owner and it prints three tables:
//     ① the bytes of the wiring of the table of the strings, page by
//        page: the page of `server/ui/` before and after the
//        generator `proposed/wire-i18n-into-ui.py` runs on a COPY of
//        the tree (the copy lives in `os.tmpdir()`),
//     ② the scrap and the fingerprint of every source of the secret
//        vault: `server/config/secret-vault.ts` and
//        `tools/wasl-db-backup.ts`,
//     ③ the names of the databases that the repository declares: they
//        are read from the files of the repository, never written by
//        hand.
// ⭐ EVERY NUMBER COMES FROM HERE
//   ⛔ No figure of the report of the task is written by hand: every
//   number is read from the files of the repository or from the copy
//   of the tree.
// ⭐ THE REPOSITORY IS NEVER WRITTEN
//   ⛔ The copy of the tree lives in `os.tmpdir()` and it is deleted
//   when the run ends: the repository keeps the bytes it has.
// ⭐ THE EXIT CODE IS PART OF THE CONTRACT
//   0 => the three measurements were taken and printed,
//   2 => the arguments or the files are wrong (nothing was measured).
// ⭐ رمز الخروج 2 — وسائط أو ملفات خاطئة (لم يُقَس شيء)
// ⭐ NO DATABASE AND NO SERVER AND NO NETWORK
//   ⛔ The tool opens no connection and it starts no server.
// ⭐ usage: owner-choice-cost [--repo <dir>] [--json] [--out <file>]
// ============================================================

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

// ------------------------------------------------------------ the contract

/** ⭐ The schema of the machine table of this tool. */
export const COST_SCHEMA = 'wasl.owner.choice-cost.v1';

/** ⭐ The exit code of a successful run. */
export const COST_EXIT_OK = 0;

/** ⭐ The exit code of a refusal (the arguments or the files are wrong). */
export const COST_EXIT_ERROR = 2;

/** ⭐ The generator of the wiring of the table of the strings. */
export const I18N_GENERATOR = path.join('proposed', 'wire-i18n-into-ui.py');

/** ⭐ The three markers that the patched file of the server must hold. */
export const I18N_MARKERS: readonly string[] = [
  "import { DEFAULT_LOCALE, renderPage } from '../../src/i18n/index.ts';",
  "'/ui/i18n-runtime.js': { file: 'i18n-runtime.js'",
  'injectStringTable(renderPage(served, STRINGS))',
];

/** ⭐ The two sources of the secret vault that the owner compares. */
export const SECRET_SOURCES: readonly string[] = [
  path.join('server', 'config', 'secret-vault.ts'),
  path.join('tools', 'wasl-db-backup.ts'),
];

/** ⭐ The folders that the scan of the database names reads. */
export const DATABASE_FOLDERS: readonly string[] = ['server', 'tools', 'src', 'tests'];

// ------------------------------------------------------------ the model

/** ⭐ One page of the interface and its bytes before and after the wiring. */
export interface PageBytes {
  readonly page: string;
  readonly before_bytes: number;
  readonly rendered_bytes: number;
  readonly render_delta_bytes: number;
  readonly after_bytes: number;
  readonly delta_bytes: number;
  readonly markers: number;
}

/** ⭐ The measurement of the wiring of the table of the strings. */
export interface I18nMeasurement {
  readonly generator: string;
  readonly scratch_tree: string;
  readonly generator_exit_code: number;
  readonly markers_found: number;
  readonly string_table_bytes: number;
  readonly injected_block_bytes: number;
  readonly pages: readonly PageBytes[];
  readonly total_before_bytes: number;
  readonly total_rendered_bytes: number;
  readonly total_after_bytes: number;
  readonly total_delta_bytes: number;
  readonly total_render_delta_bytes: number;
}

/** ⭐ The kinds of a door that a secret can come through. */
export type DoorKind = 'secret' | 'fingerprint' | 'vault_path' | 'other';

/** ⭐ One door that a secret can come through. */
export interface SecretDoor {
  readonly name: string;
  readonly line: number;
  readonly bytes: number;
  readonly kind: DoorKind;
  readonly dynamic: boolean;
}

/** ⭐ One block of the source and the role that it plays. */
export interface SecretBlock {
  readonly name: string;
  readonly line: number;
  readonly bytes: number;
  readonly lines: number;
  readonly environment_door: boolean;
  readonly vault_reader: boolean;
  readonly hands_out_secret: boolean;
}

/** ⭐ One source of the secret vault and its scrap. */
export interface SecretSource {
  readonly path: string;
  readonly bytes: number;
  readonly lines: number;
  readonly fingerprint: string;
  readonly doors: readonly SecretDoor[];
  readonly blocks: readonly SecretBlock[];
  readonly scrap_bytes: number;
  readonly scrap_lines: number;
  readonly scrap_blocks: number;
  readonly doors_count: number;
  readonly vault_reader_bytes: number;
  readonly secret_value_bytes: number;
}

/** ⭐ One name of a database that the repository declares. */
export interface DeclaredDatabase {
  readonly name: string;
  readonly kind: 'exact' | 'prefix';
  readonly file: string;
  readonly line: number;
}

/** ⭐ One name of a database and where it stands against the closed list. */
export interface DatabaseVerdict {
  readonly name: string;
  readonly kind: 'exact' | 'prefix';
  readonly in_closed_list: boolean;
  readonly protected: boolean;
  readonly rebuild_accepts: boolean;
  readonly declared_at: readonly string[];
}

/** ⭐ The measurement of the names of the databases. */
export interface DatabaseMeasurement {
  readonly closed_list_path: string;
  readonly closed_list: readonly string[];
  readonly closed_list_bytes: number;
  readonly closed_list_lines: number;
  readonly protected_names: readonly string[];
  readonly declared: readonly DeclaredDatabase[];
  readonly verdicts: readonly DatabaseVerdict[];
  readonly refused_count: number;
  readonly refused: readonly string[];
}

// ------------------------------------------------------------ the helpers

/** ⭐ The refusal of the tool: it carries a message and nothing else. */
export class CostRefusal extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CostRefusal';
  }
}

/** ⭐ The fingerprint of a text: the algorithm and the hash, never the text. */
export function fingerprintOf(text: string): string {
  return `sha256:${crypto.createHash('sha256').update(text, 'utf8').digest('hex')}`;
}

/** ⭐ The bytes of a text. */
export function bytesOf(text: string): number {
  return Buffer.byteLength(text, 'utf8');
}

/** ⭐ Does the folder look like the root of the repository? */
export function looksLikeRepo(root: string): boolean {
  return (
    fs.existsSync(path.join(root, I18N_GENERATOR)) &&
    fs.existsSync(path.join(root, 'server', 'ui')) &&
    fs.existsSync(path.join(root, 'src'))
  );
}

/** ⭐ The root of the repository: the argument, then the environment, then the neighbours. */
export function resolveRepoRoot(explicit: string | null): string {
  if (explicit !== null) {
    const target = path.resolve(explicit);
    if (!looksLikeRepo(target)) {
      throw new CostRefusal(`the folder is not the root of the repository: ${target}`);
    }
    return target;
  }
  const candidates: string[] = [];
  const fromEnv = process.env['WASL_REPO_ROOT'];
  if (typeof fromEnv === 'string' && fromEnv.trim() !== '') candidates.push(path.resolve(fromEnv));
  candidates.push(path.resolve(import.meta.dirname, '..'));
  candidates.push('/workspace/wasl-ai');
  for (const candidate of candidates) {
    if (looksLikeRepo(candidate)) return candidate;
  }
  throw new CostRefusal(`the root of the repository was not found (${candidates.join(', ')})`);
}

/**
 * ⭐ Strip the code that is not code: the comments, the strings and the
 *   templates ⇒ the braces that are counted are the braces of the
 *   program ⇒ the end of a block is the real one.
 */
export function stripNonCode(line: string): string {
  let out = '';
  let index = 0;
  while (index < line.length) {
    const character = line[index]!;
    if (character === '/' && line[index + 1] === '/') break;
    if (character === '/' && line[index + 1] === '*') {
      const end = line.indexOf('*/', index + 2);
      if (end < 0) break;
      index = end + 2;
      continue;
    }
    if (character === '"' || character === "'" || character === '`') {
      const quote = character;
      index += 1;
      while (index < line.length) {
        if (line[index] === '\\') {
          index += 2;
          continue;
        }
        if (line[index] === quote) {
          index += 1;
          break;
        }
        index += 1;
      }
      out += 'S';
      continue;
    }
    out += character;
    index += 1;
  }
  return out;
}

/** ⭐ One block of the top level of a file. */
export interface TopBlock {
  readonly name: string;
  readonly kind: 'function' | 'value' | 'type';
  readonly startLine: number;
  readonly endLine: number;
  readonly text: string;
}

/** ⭐ The declaration that opens a line of the top level. */
const DECLARATION = /^(?:export\s+)?(?:async\s+)?(function|const|let|class|interface|type)\s+([A-Za-z0-9_$]+)/;

/** ⭐ Every block of the top level of a file (a declaration and its body). */
export function topLevelBlocks(source: string): TopBlock[] {
  const lines = source.split('\n');
  const blocks: TopBlock[] = [];
  let index = 0;
  while (index < lines.length) {
    const declaration = DECLARATION.exec(lines[index] ?? '');
    if (declaration === null) {
      index += 1;
      continue;
    }
    const keyword = declaration[1] ?? '';
    const name = declaration[2] ?? '';
    const kind: TopBlock['kind'] =
      keyword === 'function' ? 'function' : keyword === 'const' || keyword === 'let' ? 'value' : 'type';
    const start = index;
    let depth = 0;
    let seen = false;
    let end = index;
    for (; end < lines.length; end += 1) {
      const text = stripNonCode(lines[end] ?? '');
      for (const character of text) {
        if (character === '{') {
          depth += 1;
          seen = true;
        } else if (character === '}') {
          depth -= 1;
        }
      }
      if (seen && depth <= 0) break;
    }
    if (seen && depth !== 0) {
      throw new CostRefusal(`the block ${name} does not close (the file cannot be measured)`);
    }
    blocks.push({
      name,
      kind,
      startLine: start + 1,
      endLine: end + 1,
      text: lines.slice(start, end + 1).join('\n'),
    });
    index = end + 1;
  }
  return blocks;
}

/** ⭐ The line of a source that reads a variable of the environment. */
const NAMED_ENV_READ = /(?:\bprocess\.env|\benv)\s*\[\s*'([^']+)'\s*\]/g;

/** ⭐ The line of a source that reads a variable of the environment by a name it holds. */
const DYNAMIC_ENV_READ = /(?:\bprocess\.env|\benv)\s*\[\s*([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)\s*\]/g;

/** ⭐ The kind of a door: a secret, a fingerprint, the path of the vault or anything else. */
export function kindOfDoor(name: string): DoorKind {
  if (/_FINGERPRINT$/i.test(name)) return 'fingerprint';
  if (/VAULT/i.test(name)) return 'vault_path';
  if (/PASSWORD|SECRET|TOKEN|CREDENTIAL|PASSCODE|PRIVATE_KEY|KEY|URL/i.test(name)) return 'secret';
  return 'other';
}

/** ⭐ The doors of a source: every variable of the environment that it reads. */
export function doorsOf(source: string): SecretDoor[] {
  const lines = source.split('\n');
  const doors: SecretDoor[] = [];
  const seen = new Set<string>();
  lines.forEach((line, index) => {
    const names = new Set<string>();
    for (const match of line.matchAll(NAMED_ENV_READ)) names.add(match[1] ?? '');
    for (const match of line.matchAll(DYNAMIC_ENV_READ)) {
      if (match[1] !== undefined) names.add(`<${match[1]}>`);
    }
    for (const name of names) {
      if (name === '') continue;
      const key = `${index}:${name}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const dynamic = name.startsWith('<');
      const plain = dynamic ? name.slice(1, -1) : name;
      doors.push({
        name,
        line: index + 1,
        bytes: bytesOf(line),
        kind: kindOfDoor(plain),
        dynamic,
      });
    }
  });
  return doors;
}

// ------------------------------------------------------------ the first measurement

/** ⭐ Copy a folder into another one (the copy is the only thing that is written). */
export function copyTree(from: string, to: string): void {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.cpSync(from, to, { recursive: true, dereference: false });
}

/** ⭐ The helper of the patched file that puts the table inside the page. */
const INJECTOR_SIGNATURE = 'function injectStringTable(html: string): string {';

/**
 * ⭐ Read the helper of the patched file and build it ⇒ the
 *   measurement follows the patch and it never repeats it by hand.
 */
export function buildInjector(
  patched: string,
  defaultLocale: string,
  table: unknown,
): (html: string) => string {
  const start = patched.indexOf(INJECTOR_SIGNATURE);
  if (start < 0) throw new CostRefusal('the patched file holds no injector of the table');
  const lines = patched.split('\n');
  const offset = patched.slice(0, start).split('\n').length - 1;
  let depth = 0;
  let seen = false;
  let end = offset;
  for (; end < lines.length; end += 1) {
    const text = stripNonCode(lines[end] ?? '');
    for (const character of text) {
      if (character === '{') {
        depth += 1;
        seen = true;
      } else if (character === '}') {
        depth -= 1;
      }
    }
    if (seen && depth <= 0) break;
  }
  if (!seen || depth !== 0) throw new CostRefusal('the injector of the table does not close');
  const body = lines.slice(offset, end + 1).join('\n').replace(INJECTOR_SIGNATURE, 'function injectStringTable(html) {');
  const factory = new Function('DEFAULT_LOCALE', 'STRINGS', `${body}; return injectStringTable;`);
  return factory(defaultLocale, table) as (html: string) => string;
}

/** ⭐ The number of the markers of the table that a page carries. */
export function markersOf(page: string): number {
  return (page.match(/data-i18n(?:-attr)?="/g) ?? []).length;
}

/**
 * ⭐ The first measurement: the bytes of every page before and after the
 *   wiring ⇒ the copy of the tree lives in `os.tmpdir()` and the
 *   repository is never written.
 */
export async function measureI18n(repoRoot: string): Promise<I18nMeasurement> {
  const generator = path.join(repoRoot, I18N_GENERATOR);
  if (!fs.existsSync(generator)) throw new CostRefusal(`the generator is not there: ${generator}`);
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-w97-i18n-'));
  try {
    copyTree(path.join(repoRoot, 'server'), path.join(scratch, 'server'));
    copyTree(path.join(repoRoot, 'src'), path.join(scratch, 'src'));
    const run = spawnSync('python3', [generator, '--repo', scratch, '--apply'], {
      cwd: repoRoot,
      encoding: 'utf8',
    });
    const exitCode = run.status ?? 2;
    const target = path.join(scratch, 'server', 'api', 'server.ts');
    if (!fs.existsSync(target)) throw new CostRefusal('the copy of the tree holds no file of the server');
    const patched = fs.readFileSync(target, 'utf8');
    const markersFound = I18N_MARKERS.filter((marker) => patched.includes(marker)).length;
    if (markersFound !== I18N_MARKERS.length) {
      const detail = (run.stderr ?? '').trim();
      throw new CostRefusal(`the wiring was refused (${exitCode}): ${detail}`);
    }
    const i18n = (await import(
      pathToFileURL(path.join(scratch, 'src', 'i18n', 'index.ts')).href
    )) as {
      renderPage: (source: string, table?: unknown) => string;
      DEFAULT_LOCALE: string;
    };
    const strings = (await import(
      pathToFileURL(path.join(scratch, 'src', 'i18n', 'strings.ts')).href
    )) as { STRINGS: unknown };
    const table = strings.STRINGS;
    const injector = buildInjector(patched, i18n.DEFAULT_LOCALE, table);
    const payload = JSON.stringify({ locale: i18n.DEFAULT_LOCALE, strings: table });
    const probe = injector('<body></body>');
    const injectedBlockBytes = bytesOf(probe) - bytesOf('<body>\n</body>');
    const uiDir = path.join(scratch, 'server', 'ui');
    const names = fs
      .readdirSync(uiDir)
      .filter((name) => name.endsWith('.html'))
      .sort();
    const pages: PageBytes[] = [];
    for (const name of names) {
      const text = fs.readFileSync(path.join(uiDir, name), 'utf8');
      const before = bytesOf(text);
      const rendered = i18n.renderPage(text, table);
      const renderedBytes = bytesOf(rendered);
      const after = bytesOf(injector(rendered));
      pages.push({
        page: name,
        before_bytes: before,
        rendered_bytes: renderedBytes,
        render_delta_bytes: renderedBytes - before,
        after_bytes: after,
        delta_bytes: after - before,
        markers: markersOf(text),
      });
    }
    if (pages.length === 0) throw new CostRefusal('the copy of the tree holds no page');
    const totalBefore = pages.reduce((sum, page) => sum + page.before_bytes, 0);
    const totalRendered = pages.reduce((sum, page) => sum + page.rendered_bytes, 0);
    const totalAfter = pages.reduce((sum, page) => sum + page.after_bytes, 0);
    return {
      generator: I18N_GENERATOR,
      scratch_tree: scratch,
      generator_exit_code: exitCode,
      markers_found: markersFound,
      string_table_bytes: bytesOf(payload),
      injected_block_bytes: injectedBlockBytes,
      pages,
      total_before_bytes: totalBefore,
      total_rendered_bytes: totalRendered,
      total_after_bytes: totalAfter,
      total_delta_bytes: totalAfter - totalBefore,
      total_render_delta_bytes: totalRendered - totalBefore,
    };
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
}

// ------------------------------------------------------------ the second measurement

/**
 * ⭐ Strip the comments of a text (the block comments and the line
 *   comments) ⇒ a word that is only written in a comment is not a
 *   word of the code.
 */
export function stripComments(text: string): string {
  const out: string[] = [];
  let inBlock = false;
  for (const line of text.split('\n')) {
    let working = line;
    if (inBlock) {
      const end = working.indexOf('*/');
      if (end < 0) {
        out.push('');
        continue;
      }
      working = working.slice(end + 2);
      inBlock = false;
    }
    let result = '';
    let index = 0;
    while (index < working.length) {
      const character = working[index]!;
      if (character === '/' && working[index + 1] === '/') break;
      if (character === '/' && working[index + 1] === '*') {
        const end = working.indexOf('*/', index + 2);
        if (end < 0) {
          inBlock = true;
          index = working.length;
          break;
        }
        index = end + 2;
        continue;
      }
      if (character === '"' || character === "'" || character === '`') {
        const quote = character;
        index += 1;
        while (index < working.length) {
          if (working[index] === '\\') {
            index += 2;
            continue;
          }
          if (working[index] === quote) {
            index += 1;
            break;
          }
          index += 1;
        }
        result += 'S';
        continue;
      }
      result += character;
      index += 1;
    }
    out.push(result);
  }
  return out.join('\n');
}

/** ⭐ The blocks of a source that open a door of the environment. */
export function blocksOfSource(source: string, doors: readonly SecretDoor[]): SecretBlock[] {
  const secretLines = new Set(
    doors.filter((door) => door.kind === 'secret').map((door) => door.line),
  );
  const vaultLines = new Set(doors.filter((door) => door.kind === 'vault_path').map((door) => door.line));
  const blocks: SecretBlock[] = [];
  for (const block of topLevelBlocks(source)) {
    const environmentDoor = block.text
      .split('\n')
      .some((_, index) => secretLines.has(block.startLine + index));
    const vaultReader =
      vaultLines.has(block.startLine) ||
      /\b(loadSecret|loadVaultFile|readVaultFile|resolveVaultSecret|vaultPathOf)\b/.test(block.text);
    const code = stripComments(block.text);
    const touchesValue =
      block.kind === 'function' &&
      /secret|password|credential|vault/i.test(block.name) &&
      /\bvalue\b/.test(code);
    if (!environmentDoor && !vaultReader && !touchesValue) continue;
    blocks.push({
      name: block.name,
      line: block.startLine,
      bytes: bytesOf(block.text),
      lines: block.text.split('\n').length,
      environment_door: environmentDoor,
      vault_reader: vaultReader,
      hands_out_secret: touchesValue,
    });
  }
  return blocks;
}

/** ⭐ One source of the secret vault: its fingerprint and its scrap. */
export function measureSecretSource(repoRoot: string, relative: string): SecretSource {
  const file = path.join(repoRoot, relative);
  if (!fs.existsSync(file)) throw new CostRefusal(`the source of the vault is not there: ${relative}`);
  const text = fs.readFileSync(file, 'utf8');
  const doors = doorsOf(text);
  const blocks = blocksOfSource(text, doors);
  const scrap = blocks.filter((block) => block.environment_door);
  const vault = blocks.filter((block) => block.vault_reader && !block.environment_door);
  const hands = blocks.filter((block) => block.hands_out_secret);
  return {
    path: relative.split(path.sep).join('/'),
    bytes: bytesOf(text),
    lines: text.split('\n').length,
    fingerprint: fingerprintOf(text),
    doors,
    blocks,
    scrap_bytes: scrap.reduce((sum, block) => sum + block.bytes, 0),
    scrap_lines: scrap.reduce((sum, block) => sum + block.lines, 0),
    scrap_blocks: scrap.length,
    doors_count: doors.length,
    vault_reader_bytes: vault.reduce((sum, block) => sum + block.bytes, 0),
    secret_value_bytes: hands.reduce((sum, block) => sum + block.bytes, 0),
  };
}

// ------------------------------------------------------------ the third measurement

/** ⭐ The files of TypeScript of a folder (the scan never reads the rest). */
export function listTypeScriptFiles(root: string, folders: readonly string[]): string[] {
  const files: string[] = [];
  const walk = (directory: string): void => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const full = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'node_modules' || entry.name === '.git') continue;
        walk(full);
        continue;
      }
      if (entry.isFile() && entry.name.endsWith('.ts')) files.push(full);
    }
  };
  for (const folder of folders) {
    const directory = path.join(root, folder);
    if (!fs.existsSync(directory)) continue;
    walk(directory);
  }
  return files.sort();
}

/** ⭐ A name of a database is an identifier of PostgreSQL. */
export function isDatabaseName(text: string): boolean {
  return /^[a-z_][a-z0-9_]*$/.test(text);
}

/** ⭐ The line that closes a list of names (the line opens with the bracket). */
const LIST_CLOSED = /^\s*\]/;

/**
 * ⭐ The name of a declaration that holds the name of a database
 *   (`DEFAULT_DB_NAME` · `SOURCE_DATABASE` · `databaseName`).
 */
const DATABASE_HOLDER = /(?:^|[_\s])(?:db|database)s?(?:[_\s]|[A-Z]|$)/i;

/** ⭐ The names of the databases that the lines of a file declare. */
export function declaredNamesOfFile(file: string, source: string): DeclaredDatabase[] {
  const lines = source.split('\n');
  const found: DeclaredDatabase[] = [];
  const push = (name: string, kind: 'exact' | 'prefix', line: number): void => {
    if (!isDatabaseName(name)) return;
    found.push({ name, kind, file, line });
  };
  lines.forEach((line, index) => {
    const declaration = /^\s*(?:export\s+)?const\s+([A-Za-z0-9_$]+)\s*[:=]/.exec(line);
    if (declaration === null) return;
    const holder = declaration[1] ?? '';
    if (!DATABASE_HOLDER.test(holder)) return;
    if (/=\s*(?:Object\.freeze\()?\s*\[/.test(line)) {
      for (let inner = index; inner < lines.length; inner += 1) {
        const current = lines[inner] ?? '';
        for (const match of current.matchAll(/'([a-z_][a-z0-9_]*)'/g)) {
          push(match[1] ?? '', 'exact', inner + 1);
        }
        if (LIST_CLOSED.test(current)) break;
      }
      return;
    }
    const template = /=\s*`([a-z_][a-z0-9_]*)\$\{/.exec(line);
    if (template !== null) {
      push(template[1] ?? '', 'prefix', index + 1);
      return;
    }
    const single = /=\s*'([a-z_][a-z0-9_]*)'/.exec(line);
    if (single !== null) {
      push(single[1] ?? '', 'exact', index + 1);
      return;
    }
    const fallback = /\?\?\s*'([a-z_][a-z0-9_]*)'/.exec(line);
    if (fallback !== null) {
      push(fallback[1] ?? '', 'exact', index + 1);
    }
  });
  return found;
}

/** ⭐ The names of the list that a file declares under a name. */
export function namesOfList(source: string, marker: string): string[] {
  const lines = source.split('\n');
  const index = lines.findIndex((line) => line.includes(marker));
  if (index < 0) return [];
  const found: string[] = [];
  for (let inner = index; inner < lines.length; inner += 1) {
    const line = lines[inner] ?? '';
    for (const match of line.matchAll(/'([a-z_][a-z0-9_]*)'/g)) {
      const name = match[1] ?? '';
      if (isDatabaseName(name)) found.push(name);
    }
    if (LIST_CLOSED.test(line)) break;
  }
  return found;
}

/** ⭐ The names of the databases that the repository declares. */
export function measureDatabases(repoRoot: string): DatabaseMeasurement {
  const closedListPath = path.join('tools', 'wasl-db-rebuild.ts');
  const closedListFile = path.join(repoRoot, closedListPath);
  if (!fs.existsSync(closedListFile)) {
    throw new CostRefusal(`the closed list of the rebuild is not there: ${closedListPath}`);
  }
  const rebuildSource = fs.readFileSync(closedListFile, 'utf8');
  const closedList = namesOfList(rebuildSource, 'REBUILD_ALLOWED_DATABASES');
  const closedBlock = topLevelBlocks(rebuildSource).find(
    (block) => block.name === 'REBUILD_ALLOWED_DATABASES',
  );
  const safetyFile = path.join(repoRoot, 'server', 'backup', 'safety.ts');
  const protectedNames = fs.existsSync(safetyFile)
    ? namesOfList(fs.readFileSync(safetyFile, 'utf8'), 'PROTECTED_DATABASE_NAMES')
    : [];
  const declared: DeclaredDatabase[] = [];
  for (const file of listTypeScriptFiles(repoRoot, DATABASE_FOLDERS)) {
    const relative = path.relative(repoRoot, file).split(path.sep).join('/');
    declared.push(...declaredNamesOfFile(relative, fs.readFileSync(file, 'utf8')));
  }
  const byName = new Map<string, DeclaredDatabase[]>();
  for (const entry of declared) {
    const list = byName.get(entry.name) ?? [];
    list.push(entry);
    byName.set(entry.name, list);
  }
  const verdicts: DatabaseVerdict[] = [];
  for (const name of [...byName.keys()].sort()) {
    const list = byName.get(name) ?? [];
    const kind = list.some((entry) => entry.kind === 'prefix') ? 'prefix' : 'exact';
    const inClosedList = closedList.includes(name);
    const isProtected = protectedNames.includes(name);
    verdicts.push({
      name,
      kind,
      in_closed_list: inClosedList,
      protected: isProtected,
      rebuild_accepts: inClosedList && !isProtected,
      declared_at: list.map((entry) => `${entry.file}:${entry.line}`).sort(),
    });
  }
  const refused = verdicts.filter((verdict) => !verdict.rebuild_accepts).map((verdict) => verdict.name);
  return {
    closed_list_path: closedListPath.split(path.sep).join('/'),
    closed_list: closedList,
    closed_list_bytes: closedBlock === undefined ? 0 : bytesOf(closedBlock.text),
    closed_list_lines: closedBlock === undefined ? 0 : closedBlock.text.split('\n').length,
    protected_names: protectedNames,
    declared,
    verdicts,
    refused_count: refused.length,
    refused,
  };
}

// ------------------------------------------------------------ the printing

/** ⭐ One line of a table of the tool. */
function row(cells: readonly string[]): string {
  return `| ${cells.join(' | ')} |`;
}

/** ⭐ Print the report of the three measurements. */
export function printReport(report: {
  readonly repo_root: string;
  readonly i18n: I18nMeasurement;
  readonly secrets: readonly SecretSource[];
  readonly databases: DatabaseMeasurement;
}): string {
  const lines: string[] = [];
  lines.push('WASL — the cost of the open decisions of the owner (wave 9 · w9-7)');
  lines.push('');
  lines.push(`the root of the repository: ${report.repo_root}`);
  lines.push('');
  lines.push('① the bytes of the wiring of the table of the strings, page by page');
  lines.push(row(['page', 'before', 'after the rendering', 'after the table', 'the delta', 'markers']));
  lines.push(row(['---', '---', '---', '---', '---', '---']));
  for (const page of report.i18n.pages) {
    lines.push(
      row([
        page.page,
        String(page.before_bytes),
        String(page.rendered_bytes),
        String(page.after_bytes),
        String(page.delta_bytes),
        String(page.markers),
      ]),
    );
  }
  lines.push(
    row([
      'the total',
      String(report.i18n.total_before_bytes),
      String(report.i18n.total_rendered_bytes),
      String(report.i18n.total_after_bytes),
      String(report.i18n.total_delta_bytes),
      '',
    ]),
  );
  lines.push(`the rendering alone (the bytes it takes from the pages): ${report.i18n.total_render_delta_bytes}`);
  lines.push(`the table of the strings (the JSON that is injected): ${report.i18n.string_table_bytes} bytes`);
  lines.push(`the block that is injected in every page: ${report.i18n.injected_block_bytes} bytes`);
  lines.push(`the generator: ${report.i18n.generator} (exit ${report.i18n.generator_exit_code})`);
  lines.push('');
  lines.push('② the scrap and the fingerprint of every source of the secret vault');
  lines.push(
    row(['source', 'bytes', 'lines', 'the door of the environment', 'its lines', 'its blocks', 'the path of the vault', 'the value of the secret']),
  );
  lines.push(row(['---', '---', '---', '---', '---', '---', '---', '---']));
  for (const source of report.secrets) {
    lines.push(
      row([
        source.path,
        String(source.bytes),
        String(source.lines),
        String(source.scrap_bytes),
        String(source.scrap_lines),
        String(source.scrap_blocks),
        String(source.vault_reader_bytes),
        String(source.secret_value_bytes),
      ]),
    );
  }
  for (const source of report.secrets) {
    lines.push(`the fingerprint of ${source.path}: ${source.fingerprint}`);
    for (const door of source.doors) {
      lines.push(`  the door ${door.name} (${door.kind}) at the line ${door.line}`);
    }
  }
  lines.push('');
  lines.push('③ the names of the databases that the repository declares');
  lines.push(`the closed list of the rebuild: ${report.databases.closed_list.join(', ')}`);
  lines.push(
    `the block of the closed list: ${report.databases.closed_list_bytes} bytes in ${report.databases.closed_list_lines} lines`,
  );
  lines.push(`the names that are never a target: ${report.databases.protected_names.join(', ')}`);
  lines.push(row(['name', 'kind', 'in the closed list', 'never a target', 'the rebuild accepts it']));
  lines.push(row(['---', '---', '---', '---', '---']));
  for (const verdict of report.databases.verdicts) {
    lines.push(
      row([
        verdict.name,
        verdict.kind,
        verdict.in_closed_list ? 'yes' : 'no',
        verdict.protected ? 'yes' : 'no',
        verdict.rebuild_accepts ? 'yes' : 'no',
      ]),
    );
  }
  lines.push(`the names that the rebuild refuses: ${report.databases.refused_count}`);
  for (const verdict of report.databases.verdicts) {
    lines.push(`  ${verdict.name}: declared at ${verdict.declared_at.join(', ')}`);
  }
  return `${lines.join('\n')}\n`;
}

// ------------------------------------------------------------ the command

/** ⭐ The options of the command line of the tool. */
export interface CostOptions {
  readonly repo: string | null;
  readonly json: boolean;
  readonly out: string | null;
}

/** ⭐ Read the command line of the tool. */
export function parseArgs(argv: readonly string[]): CostOptions {
  let repo: string | null = null;
  let json = false;
  let out: string | null = null;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index] ?? '';
    if (argument === '--repo') {
      const value = argv[index + 1];
      if (value === undefined) throw new CostRefusal('--repo needs a folder');
      repo = value;
      index += 1;
      continue;
    }
    if (argument.startsWith('--repo=')) {
      repo = argument.slice('--repo='.length);
      continue;
    }
    if (argument === '--out') {
      const value = argv[index + 1];
      if (value === undefined) throw new CostRefusal('--out needs a file');
      out = value;
      index += 1;
      continue;
    }
    if (argument.startsWith('--out=')) {
      out = argument.slice('--out='.length);
      continue;
    }
    if (argument === '--json') {
      json = true;
      continue;
    }
    if (argument === '--help' || argument === '-h') {
      throw new CostRefusal('usage: owner-choice-cost [--repo <dir>] [--json] [--out <file>]');
    }
    throw new CostRefusal(`the argument is not known: ${argument}`);
  }
  return { repo, json, out };
}

/** ⭐ Run the three measurements and return the machine table. */
export async function measureAll(repoRoot: string): Promise<{
  readonly repo_root: string;
  readonly i18n: I18nMeasurement;
  readonly secrets: readonly SecretSource[];
  readonly databases: DatabaseMeasurement;
}> {
  const i18n = await measureI18n(repoRoot);
  const secrets = SECRET_SOURCES.map((relative) => measureSecretSource(repoRoot, relative));
  const databases = measureDatabases(repoRoot);
  return { repo_root: repoRoot, i18n, secrets, databases };
}

/** ⭐ The main of the tool: it prints and it returns the exit code. */
export async function main(argv: readonly string[] = process.argv.slice(2)): Promise<number> {
  let options: CostOptions;
  try {
    options = parseArgs(argv);
  } catch (error) {
    process.stderr.write(`owner-choice-cost: ${(error as Error).message}\n`);
    return COST_EXIT_ERROR;
  }
  let report: Awaited<ReturnType<typeof measureAll>>;
  try {
    const repoRoot = resolveRepoRoot(options.repo);
    report = await measureAll(repoRoot);
  } catch (error) {
    process.stderr.write(`owner-choice-cost: ${(error as Error).message}\n`);
    return COST_EXIT_ERROR;
  }
  const machine = {
    schema: COST_SCHEMA,
    generated_by: 'tools/owner-choice-cost.ts',
    repo_root: report.repo_root,
    i18n: report.i18n,
    secrets: report.secrets,
    databases: report.databases,
  };
  const text = options.json ? `${JSON.stringify(machine, null, 2)}\n` : printReport(report);
  if (options.out !== null) fs.writeFileSync(path.resolve(options.out), text, 'utf8');
  process.stdout.write(text);
  return COST_EXIT_OK;
}

/**
 * ⭐ Is this file the entry of the run?
 * ⭐ The real paths are compared ⇒ ⇒ ⇒ the tool runs the same way when
 *   it is called by a relative path and by an absolute one (the tree
 *   of the workspace may be a link).
 */
export function isEntryModule(): boolean {
  const entry = process.argv[1];
  if (entry === undefined) return false;
  try {
    return fs.realpathSync(entry) === fs.realpathSync(import.meta.filename);
  } catch {
    return path.resolve(entry) === path.resolve(import.meta.filename);
  }
}

if (isEntryModule()) {
  process.exitCode = await main();
}
