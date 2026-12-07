// ============================================================
// WASL AI — THE ASSET MAP (routes · tables · tests)
// ------------------------------------------------------------
// ⭐⭐⭐ WHY THIS TOOL EXISTS
//   There was NO map of the system: which route belongs to which
//   table, which route has a test, which table is used by which
//   code. Every past defect came from a gap in exactly this map.
//
//   ⭐ The trap of M-81 was REAL and it is of THIS shape: a test
//     file that was WRITTEN but never LISTED in `package.json` ⇒
//     ⇒ it never ran ⇒ ⇒ ⇒ its "success" was published as if it
//     ⇒ ⇒ ⇒ existed. A map that is not derived from the code is
//     ⇒ ⇒ ⇒ a second copy of the same lie.
//
// ⭐⭐⭐ WHAT THIS TOOL IS
//   A READER of the repository. It derives everything from the
//   artifacts that already exist:
//     ⭐ the route registrations   (`server/api/server.ts`)
//     ⭐ the SQL statements         (`server/**/*.ts`)
//     ⭐ the migrations             (`server/db/migrations/*.sql`)
//     ⭐ the scripts                (`package.json`)
//     ⭐ the test files             (`tests/**/*.test.ts`)
//
// ⛔ IT NEVER TOUCHES THE DATABASE AND NEVER THE NETWORK.
//   It reads files and writes ONE json file. That is all.
//
// ⭐⭐⭐ WHAT IT REFUSES (the exit code)
//   0  no gap was found
//   1  at least one gap was found (and the map was still written)
//   2  the tool could not read the repository at all
//
// ⭐⭐⭐ THE FOUR GAPS (the ones of the task)
//   1) a route with NO test
//   2) a table with NO test
//   3) a test file on the disk that is NOT listed in `npm test`
//   4) a test file listed in `package.json` that does NOT exist
//      on the disk
//
// ⭐ Every claim of the map carries a `file:line` ⇒ ⭐ so a reader
//   can check every line of it without trusting the tool.
//
// ⭐⭐⭐ THE ROOT OF THE MAP (it is RELATIVE)
//   ⭐⭐⭐ The map travels inside a public repository ⇒ ⇒ ⇒ and the
//     old code wrote the absolute path of the machine that ran the
//     tool ⇒ ⇒ ⇒ so the path of the environment travelled with the
//     map ⇒ ⇒ ⇒ and every path of the map is relative to the tree
//     that was read ⇒ ⇒ ⇒ so the root is written as `.` ⇒ ⇒ ⇒ and
//     the machine never shows up in the published file ⇒ ⇒ ⇒.
//   ⭐⭐⭐ The commit is the anchor of the snapshot ⇒ ⇒ ⇒ and a
//     worktree keeps its `.git` as a file that carries the path of
//     the git directory ⇒ ⇒ ⇒ and the branch of the worktree lives
//     in the common directory ⇒ ⇒ ⇒ so the commit is read from the
//     two of them ⇒ ⇒ ⇒ (before this it was `null` in every
//     worktree ⇒ ⇒ ⇒ and a map without a commit cannot be tied to a
//     state of the code ⇒ ⇒ ⇒).
//
// ⭐⭐⭐ THE USAGE
//   node --experimental-strip-types tools/asset-map.ts
//   node --experimental-strip-types tools/asset-map.ts --root <dir>
//   node --experimental-strip-types tools/asset-map.ts --out <file>
//   node --experimental-strip-types tools/asset-map.ts --quiet
//
// ⛔ NO RUNTIME DEPENDENCY: only the built-ins of Node.
// ============================================================

import fs from 'node:fs';
import path from 'node:path';

// ------------------------------------------------------------
// the small helpers
// ------------------------------------------------------------

const SKIP_DIRS = new Set([
  '.git',
  'node_modules',
  'repo-copy',
  'dist',
  'build',
  '.local',
  'logs',
  'coverage',
]);

interface StringPart {
  readonly kind: 'text' | 'expr';
  readonly value: string;
}

interface StringLiteral {
  readonly start: number;
  readonly end: number;
  readonly line: number;
  readonly quote: string;
  readonly parts: readonly StringPart[];
  readonly raw: string;
}

interface MaskResult {
  /** The text with the strings and the comments replaced by spaces. */
  readonly masked: string;
  /** The string literals with their position. */
  readonly literals: readonly StringLiteral[];
}

/** ⭐ The line number (1 based) of a character index. */
export function lineAt(text: string, index: number): number {
  let line = 1;
  const limit = Math.min(index, text.length);
  for (let i = 0; i < limit; i += 1) {
    if (text.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

/** ⭐ Read a file, or return null when it cannot be read. */
export function readFileSafe(file: string): string | null {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
}

/** ⭐ Every file of a directory, as paths relative to the root. */
export function walk(root: string, sub: string): string[] {
  const base = path.join(root, sub);
  const found: string[] = [];
  const visit = (dir: string): void => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (entry.name.startsWith('.') && entry.name !== '.github') continue;
      if (SKIP_DIRS.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        visit(full);
      } else if (entry.isFile()) {
        found.push(path.relative(root, full).split(path.sep).join('/'));
      }
    }
  };
  visit(base);
  return found;
}

/**
 * ⭐⭐⭐ THE MASKER.
 *   It replaces every string and every comment by spaces (the length
 *   is kept) ⇒ ⭐ so the brace matching can NEVER be fooled by a
 *   brace inside a string or inside a comment.
 *
 *   ⭐ It also collects the string literals with their position ⇒ ⭐
 *   that is where the SQL is found.
 */
export function maskSource(text: string, mode: 'ts' | 'sql' = 'ts'): MaskResult {
  const out = text.split('');
  const literals: StringLiteral[] = [];
  let i = 0;
  const n = text.length;

  const blank = (from: number, to: number): void => {
    for (let k = from; k < to && k < n; k += 1) {
      if (out[k] !== '\n') out[k] = ' ';
    }
  };

  /** ⭐ Is a `/` the start of a regular expression? (the usual heuristic) */
  const regexPosition = (index: number): boolean => {
    for (let k = index - 1; k >= 0; k -= 1) {
      const ch = text[k];
      if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') continue;
      return '(,=:[!&|?{};+-*%~^'.includes(ch) || 'returntypeofinstanceofnew'.includes(ch);
    }
    return true;
  };

  while (i < n) {
    const ch = text[i];

    // ⭐ a line comment of SQL (`--`) — ⭐ it is NOT a comment of
    //   TypeScript (there `--` is the decrement) ⇒ ⭐ so the mode
    //   decides.
    if (mode === 'sql' && ch === '-' && text[i + 1] === '-') {
      let end = text.indexOf('\n', i);
      if (end === -1) end = n;
      blank(i, end);
      i = end;
      continue;
    }

    // ⭐ a line comment
    if (ch === '/' && text[i + 1] === '/') {
      let end = text.indexOf('\n', i);
      if (end === -1) end = n;
      blank(i, end);
      i = end;
      continue;
    }

    // ⭐ a block comment
    if (ch === '/' && text[i + 1] === '*') {
      let end = text.indexOf('*/', i + 2);
      end = end === -1 ? n : end + 2;
      blank(i, end);
      i = end;
      continue;
    }

    // ⭐ a regular expression literal
    if (ch === '/' && regexPosition(i)) {
      let k = i + 1;
      let closed = false;
      let inClass = false;
      while (k < n) {
        const c = text[k];
        if (c === '\\') {
          k += 2;
          continue;
        }
        if (c === '\n') break;
        if (c === '[') inClass = true;
        else if (c === ']') inClass = false;
        else if (c === '/' && !inClass) {
          closed = true;
          break;
        }
        k += 1;
      }
      if (closed) {
        blank(i, k + 1);
        i = k + 1;
        continue;
      }
    }

    // ⭐ a quoted string
    if (ch === "'" || ch === '"') {
      const start = i;
      let k = i + 1;
      let value = '';
      while (k < n) {
        const c = text[k];
        if (c === '\\') {
          value += text[k + 1] ?? '';
          k += 2;
          continue;
        }
        if (c === ch) {
          k += 1;
          break;
        }
        if (c === '\n') break;
        value += c;
        k += 1;
      }
      blank(start, k);
      literals.push({
        start,
        end: k,
        line: lineAt(text, start),
        quote: ch,
        parts: [{ kind: 'text', value }],
        raw: text.slice(start, k),
      });
      i = k;
      continue;
    }

    // ⭐ a template literal (with its interpolations)
    if (ch === '`') {
      const start = i;
      const parts: StringPart[] = [];
      let buffer = '';
      let k = i + 1;
      while (k < n) {
        const c = text[k];
        if (c === '\\') {
          buffer += text[k + 1] ?? '';
          k += 2;
          continue;
        }
        if (c === '`') {
          k += 1;
          break;
        }
        if (c === '$' && text[k + 1] === '{') {
          parts.push({ kind: 'text', value: buffer });
          buffer = '';
          const exprStart = k + 2;
          let depth = 1;
          let m = exprStart;
          while (m < n && depth > 0) {
            const d = text[m];
            if (d === '{') depth += 1;
            else if (d === '}') depth -= 1;
            else if (d === "'" || d === '"' || d === '`') {
              const q = d;
              m += 1;
              while (m < n && text[m] !== q) {
                if (text[m] === '\\') m += 1;
                m += 1;
              }
            }
            m += 1;
          }
          parts.push({ kind: 'expr', value: text.slice(exprStart, m - 1).trim() });
          k = m;
          continue;
        }
        buffer += c;
        k += 1;
      }
      parts.push({ kind: 'text', value: buffer });
      blank(start, k);
      literals.push({
        start,
        end: k,
        line: lineAt(text, start),
        quote: '`',
        parts,
        raw: text.slice(start, k),
      });
      i = k;
      continue;
    }

    i += 1;
  }

  return { masked: out.join(''), literals };
}

/** ⭐ The index of the `}` that closes the `{` at `open`. */
export function matchingBrace(masked: string, open: number): number {
  let depth = 0;
  for (let i = open; i < masked.length; i += 1) {
    const ch = masked[i];
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/**
 * ⭐⭐⭐ THE BODY OF A DECLARATION.
 *   The `{` of the body is NOT always the first `{` after the
 *   signature: a return type may carry braces
 *   (`Promise<{ rows: X[] }> { ... }`).
 *   ⭐ The rule: the body is the first `{` whose matching `}` is NOT
 *   followed by the body of a type (a `{` or a `=>`).
 */
export function bodyBrace(masked: string, from: number): number {
  let i = from;
  let depth = 0;
  while (i < masked.length) {
    const ch = masked[i];
    if (ch === '(' || ch === '[') {
      depth += 1;
      i += 1;
      continue;
    }
    if (ch === ')' || ch === ']') {
      depth -= 1;
      i += 1;
      continue;
    }
    if (ch === '}') {
      i += 1;
      continue;
    }
    if (ch === '{') {
      if (depth > 0) {
        i += 1;
        continue;
      }
      const end = matchingBrace(masked, i);
      if (end === -1) return -1;
      let after = end + 1;
      while (after < masked.length && /\s/.test(masked[after] ?? '')) after += 1;
      const next = masked[after] ?? '';
      const next2 = masked[after + 1] ?? '';
      // ⭐⭐⭐ A group of braces that is followed by `|`, `&`, `>` or by
      //   another `{` is a TYPE (the body of a declaration) ⇒ ⭐ and
      //   the body of the declaration is the NEXT group.
      const isType =
        next === '|' ||
        next === '&' ||
        next === '>' ||
        next === '{' ||
        (next === '=' && next2 === '>');
      if (isType) {
        i = end + 1;
        continue;
      }
      return i;
    }
    i += 1;
  }
  return -1;
}

/** ⭐ Remove the outer parentheses of a text. */
export function stripOuterParens(text: string): string {
  let value = text.trim();
  while (value.startsWith('(') && value.endsWith(')')) {
    const inner = value.slice(1, -1);
    let depth = 0;
    let balanced = true;
    for (let i = 0; i < inner.length; i += 1) {
      const ch = inner[i];
      if (ch === '(') depth += 1;
      else if (ch === ')') {
        depth -= 1;
        if (depth === 0 && i !== inner.length - 1) {
          balanced = false;
          break;
        }
      }
    }
    if (!balanced) break;
    value = inner.trim();
  }
  return value;
}

// ------------------------------------------------------------
// THE CODE UNITS (the functions and the methods) AND THE CALLS
// ------------------------------------------------------------

export interface CodeUnit {
  readonly name: string;
  readonly file: string;
  readonly kind: 'function' | 'method' | 'const';
  readonly startLine: number;
  readonly endLine: number;
  readonly bodyStart: number;
  readonly bodyEnd: number;
  readonly calls: readonly string[];
}

const JS_KEYWORDS = new Set([
  'if', 'for', 'while', 'switch', 'catch', 'do', 'else', 'try', 'finally',
  'function', 'return', 'typeof', 'new', 'delete', 'void', 'await', 'yield',
  'super', 'this', 'class', 'extends', 'import', 'export', 'default', 'const',
  'let', 'var', 'in', 'of', 'instanceof', 'throw', 'case', 'break', 'continue',
  'async', 'get', 'set', 'static', 'readonly', 'public', 'private', 'protected',
  'override', 'declare', 'interface', 'type', 'enum', 'namespace', 'as', 'from',
  'with', 'assert', 'satisfies', 'keyof', 'infer', 'is',
]);

/** ⭐ The calls that a body makes. */
export function extractCalls(maskedBody: string): string[] {
  const calls: string[] = [];
  const re = /(?:\bthis\s*\.\s*)?(#?[A-Za-z_$][\w$]*)\s*\(/g;
  let match = re.exec(maskedBody);
  while (match !== null) {
    const name = match[1] ?? '';
    if (!JS_KEYWORDS.has(name) && !calls.includes(name)) calls.push(name);
    match = re.exec(maskedBody);
  }
  return calls;
}

const FN_DECL = /(?:^|\n)[ \t]*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/g;
const ARROW_DECL = /(?:^|\n)[ \t]*(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\b[^=;]*=\s*(?:async\s+)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*(?::[^=]*?)?=>/g;
const METHOD_DECL = /(?:^|\n)[ \t]*(?:(?:public|private|protected|static|readonly|override|async)\s+)*(#?[A-Za-z_$][\w$]*)\s*\([^;{]*\)\s*(?::[^;]*?)?\{/g;

/** ⭐ Every function and every method of a file, with their bodies. */
export function indexUnits(file: string, text: string): CodeUnit[] {
  const { masked, literals } = maskSource(text);
  const units: CodeUnit[] = [];
  const seen = new Set<string>();

  const add = (
    name: string,
    kind: CodeUnit['kind'],
    declIndex: number,
    fromIndex: number,
  ): void => {
    if (JS_KEYWORDS.has(name)) return;
    const brace = bodyBrace(masked, fromIndex);
    if (brace === -1) return;
    const key = `${name}@${brace}`;
    if (seen.has(key)) return;
    seen.add(key);
    const end = matchingBrace(masked, brace);
    if (end === -1) return;
    units.push({
      name,
      file,
      kind,
      startLine: lineAt(text, declIndex),
      endLine: lineAt(text, end),
      bodyStart: brace,
      bodyEnd: end,
      calls: extractCalls(masked.slice(brace, end + 1)),
    });
  };

  FN_DECL.lastIndex = 0;
  let m = FN_DECL.exec(masked);
  while (m !== null) {
    const name = m[1] ?? '';
    add(name, 'function', m.index, m.index + m[0].length - 1);
    m = FN_DECL.exec(masked);
  }

  ARROW_DECL.lastIndex = 0;
  m = ARROW_DECL.exec(masked);
  while (m !== null) {
    const name = m[1] ?? '';
    const arrow = masked.indexOf('=>', m.index);
    add(name, 'const', m.index, arrow === -1 ? m.index : arrow + 2);
    m = ARROW_DECL.exec(masked);
  }

  METHOD_DECL.lastIndex = 0;
  m = METHOD_DECL.exec(masked);
  while (m !== null) {
    const name = m[1] ?? '';
    add(name, 'method', m.index, m.index + m[0].length - 1);
    m = METHOD_DECL.exec(masked);
  }

  // ⭐ The literals of the file are kept for the SQL reader.
  void literals;
  return units;
}

/** ⭐ The imports of a file: the name of the import -> the file of the import. */
export function indexImports(file: string, text: string): Map<string, string> {
  const map = new Map<string, string>();
  const dir = path.posix.dirname(file);
  const re = /import\s+(?:type\s+)?([\s\S]*?)\s+from\s+['"]([^'"]+)['"]/g;
  let m = re.exec(text);
  while (m !== null) {
    const clause = m[1] ?? '';
    const source = m[2] ?? '';
    if (!source.startsWith('.')) {
      m = re.exec(text);
      continue;
    }
    const target = path.posix.normalize(path.posix.join(dir, source));
    const named = /\{([\s\S]*?)\}/.exec(clause);
    if (named) {
      for (const piece of (named[1] ?? '').split(',')) {
        const clean = piece.replace(/\btype\b/g, '').trim();
        if (!clean) continue;
        const alias = clean.split(/\s+as\s+/);
        const name = (alias[1] ?? alias[0] ?? '').trim();
        if (name) map.set(name, target);
      }
    }
    const defaultName = clause.replace(/\{[\s\S]*?\}/g, '').replace(/\*\s+as\s+[A-Za-z_$][\w$]*/, '').trim();
    if (defaultName && /^[A-Za-z_$][\w$]*$/.test(defaultName)) map.set(defaultName, target);
    const namespace = /\*\s+as\s+([A-Za-z_$][\w$]*)/.exec(clause);
    if (namespace) map.set(namespace[1] ?? '', target);
    m = re.exec(text);
  }
  return map;
}

// ------------------------------------------------------------
// THE SQL
// ------------------------------------------------------------

const SQL_START = /^\s*(select\b|insert\s+into\b|update\s+[a-z_][\w$]*\s+set\b|delete\s+from\b|with\s+[a-z_][\w$]*\s+as\s*\()/i;

const SQL_NOISE = new Set([
  'select', 'values', 'exists', 'unnest', 'generate_series', 'jsonb_array_elements',
  'jsonb_array_elements_text', 'jsonb_each', 'jsonb_each_text', 'lateral', 'only',
  'table', 'returning', 'set', 'from', 'where', 'group', 'order', 'limit', 'offset',
  'union', 'intersect', 'except', 'with', 'insert', 'update', 'delete', 'into',
  'and', 'or', 'not', 'null', 'true', 'false', 'as', 'on', 'using', 'case', 'when',
  'then', 'else', 'end', 'distinct', 'all', 'any', 'some', 'between', 'like',
  'ilike', 'in', 'is', 'asc', 'desc', 'for', 'of', 'primary', 'key', 'unique',
  'check', 'default', 'references', 'constraint', 'foreign', 'conflict', 'do',
  'nothing', 'first', 'last', 'row', 'rows', 'over', 'partition', 'by', 'filter',
  'within', 'at', 'time', 'zone', 'interval', 'now', 'current_date',
  'current_timestamp', 'localtimestamp', 'nulls', 'first_', 'last_',
]);

export interface SqlStatement {
  readonly file: string;
  readonly line: number;
  readonly text: string;
  readonly tables: readonly string[];
  readonly dynamic: readonly { readonly expr: string; readonly tables: readonly string[] }[];
  readonly verbs: readonly string[];
}

/** ⭐ The text of a literal, with the interpolations marked. */
export function literalText(literal: StringLiteral): string {
  let out = '';
  literal.parts.forEach((part, index) => {
    if (part.kind === 'text') out += part.value;
    else out += `__expr${index}__`;
  });
  return out;
}

/** ⭐ The names of the tables of a SQL text. */
export function sqlTables(sql: string): { tables: string[]; dynamic: { expr: string; at: number }[] } {
  const cteNames = new Set<string>();
  const cteRe = /\bwith\s+([a-z_][\w$]*)\s+as\s*\(/gi;
  let cte = cteRe.exec(sql);
  while (cte !== null) {
    cteNames.add((cte[1] ?? '').toLowerCase());
    cte = cteRe.exec(sql);
  }
  const cteListRe = /,\s*([a-z_][\w$]*)\s+as\s*\(/gi;
  cte = cteListRe.exec(sql);
  while (cte !== null) {
    cteNames.add((cte[1] ?? '').toLowerCase());
    cte = cteListRe.exec(sql);
  }

  const tables: string[] = [];
  const dynamic: { expr: string; at: number }[] = [];
  // ⭐ `from` and `join` may carry a FUNCTION (`from wasl_receipt_v1($1)`)
  //   ⇒ ⭐ only there the name that is followed by `(` is not a table.
  const patterns: { re: RegExp; allowsFunction: boolean }[] = [
    { re: /\bfrom\s+([a-z_][\w$]*)/gi, allowsFunction: true },
    { re: /\bjoin\s+([a-z_][\w$]*)/gi, allowsFunction: true },
    { re: /\binsert\s+into\s+([a-z_][\w$]*)/gi, allowsFunction: false },
    { re: /\bupdate\s+([a-z_][\w$]*)\s+set\b/gi, allowsFunction: false },
    { re: /\bdelete\s+from\s+([a-z_][\w$]*)/gi, allowsFunction: false },
    { re: /\btruncate\s+(?:table\s+)?([a-z_][\w$]*)/gi, allowsFunction: false },
  ];
  for (const pattern of patterns) {
    const re = new RegExp(pattern.re.source, pattern.re.flags);
    let m = re.exec(sql);
    while (m !== null) {
      const name = (m[1] ?? '').toLowerCase();
      const dynamicMatch = /^__expr(\d+)__$/.exec(name);
      if (dynamicMatch) {
        dynamic.push({ expr: String(Number(dynamicMatch[1])), at: m.index });
      } else if (name && !SQL_NOISE.has(name) && !cteNames.has(name) && !tables.includes(name)) {
        let isCall = false;
        if (pattern.allowsFunction) {
          let after = m.index + m[0].length;
          while (after < sql.length && /\s/.test(sql[after] ?? '')) after += 1;
          isCall = sql[after] === '(';
        }
        if (!isCall) tables.push(name);
      }
      m = re.exec(sql);
    }
  }
  return { tables, dynamic };
}

/** ⭐ The verbs of a SQL text: `read` and/or `write`. */
export function sqlVerbs(sql: string): string[] {
  const verbs: string[] = [];
  if (/^\s*select\b/i.test(sql) || /\bselect\b/i.test(sql)) verbs.push('read');
  if (/\binsert\s+into\b/i.test(sql)) verbs.push('write');
  if (/\bupdate\s+[a-z_][\w$]*\s+set\b/i.test(sql)) verbs.push('write');
  if (/\bdelete\s+from\b/i.test(sql)) verbs.push('write');
  if (verbs.length === 0) verbs.push('read');
  return Array.from(new Set(verbs));
}

/** ⭐ The string literals of a file that carry SQL, with their position. */
export function sqlLiterals(file: string, text: string): { literal: StringLiteral; sql: string }[] {
  const { literals } = maskSource(text);
  const found: { literal: StringLiteral; sql: string }[] = [];
  for (const literal of literals) {
    const sql = literalText(literal);
    if (!SQL_START.test(sql)) continue;
    found.push({ literal, sql });
  }
  void file;
  return found;
}

/** ⭐ Resolve a `const NAME = [ 'a', 'b' ]` of a file. */
export function resolveConstArray(text: string, name: string): string[] {
  const { masked, literals } = maskSource(text);
  const re = new RegExp(`(?:^|\\n)[ \\t]*(?:export\\s+)?(?:const|let|var)\\s+${name}\\b[^=;]*=\\s*\\[`, 'g');
  const m = re.exec(masked);
  if (m === null) return [];
  const open = masked.indexOf('[', m.index);
  const close = matchingBrace(masked.replace(/\[/g, '{').replace(/\]/g, '}'));
  void close;
  // ⭐ The array ends at the first `]` that closes the one that opened.
  let depth = 0;
  let end = -1;
  for (let i = open; i < masked.length; i += 1) {
    const ch = masked[i];
    if (ch === '[') depth += 1;
    else if (ch === ']') {
      depth -= 1;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  if (end === -1) return [];
  const values: string[] = [];
  for (const literal of literals) {
    if (literal.start >= open && literal.end <= end && literal.parts.length === 1) {
      values.push(literal.parts[0]?.value ?? '');
    }
  }
  return values;
}

/** ⭐ Resolve the tables of a dynamic `${...}` in a table position. */
export function resolveDynamicTables(
  text: string,
  expr: string,
): { tables: string[]; site: string } {
  const trimmed = expr.trim();
  // ⭐ `for (const table of tables)` ⇒ the name of the array.
  const loopRe = new RegExp(`for\\s*\\(\\s*(?:const|let|var)\\s+${trimmed}\\b[^)]*of\\s+([A-Za-z_$][\\w$]*)`, 'g');
  const loop = loopRe.exec(text);
  if (loop) {
    const values = resolveConstArray(text, loop[1] ?? '');
    if (values.length > 0) {
      const site = `loop over ${loop[1]} (line ${lineAt(text, loop.index)})`;
      return { tables: values.map((value) => value.toLowerCase()), site };
    }
  }
  const values = resolveConstArray(text, trimmed);
  if (values.length > 0) {
    return {
      tables: values.map((value) => value.toLowerCase()),
      site: `const ${trimmed} (line ${lineAt(text, text.indexOf(trimmed))})`,
    };
  }
  return { tables: [], site: 'unresolved' };
}

// ------------------------------------------------------------
// THE ROUTES
// ------------------------------------------------------------

export interface RouteFacts {
  readonly method: string;
  readonly path: string;
  readonly family: 'api' | 'probe' | 'ui' | 'static';
  readonly routeSite: string;
  readonly handler: string;
  readonly handlerSite: string | null;
  readonly conditions: readonly string[];
  readonly source: string;
  readonly expression: string;
  readonly tenantLock: boolean;
  readonly block: string;
}

interface ReturnSite {
  readonly conditions: readonly string[];
  readonly expression: string;
  readonly index: number;
  readonly blockStart: number;
}

/** ⭐ Split a text on an operator that is NOT inside parentheses. */
export function splitTopLevel(text: string, operator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '(' || ch === '[' || ch === '{') depth += 1;
    else if (ch === ')' || ch === ']' || ch === '}') depth -= 1;
    if (depth === 0 && text.startsWith(operator, i)) {
      parts.push(current);
      current = '';
      i += operator.length - 1;
      continue;
    }
    current += ch;
  }
  parts.push(current);
  return parts.map((part) => part.trim()).filter((part) => part.length > 0);
}

const WORD_AT = (masked: string, index: number, word: string): boolean =>
  masked.startsWith(word, index) &&
  !/[A-Za-z0-9_$]/.test(masked[index - 1] ?? ' ') &&
  !/[A-Za-z0-9_$]/.test(masked[index + word.length] ?? ' ');

/** ⭐ The `return` statements of a block, with the chain of their conditions. */
function scanReturns(
  masked: string,
  original: string,
  from: number,
  to: number,
  conditions: readonly string[],
  blockStart: number,
  out: ReturnSite[],
): void {
  let i = from;
  while (i < to) {
    if (WORD_AT(masked, i, 'if')) {
      const open = masked.indexOf('(', i);
      if (open !== -1) {
        let depth = 0;
        let close = -1;
        for (let k = open; k < masked.length; k += 1) {
          if (masked[k] === '(') depth += 1;
          else if (masked[k] === ')') {
            depth -= 1;
            if (depth === 0) {
              close = k;
              break;
            }
          }
        }
        const brace = close === -1 ? -1 : masked.indexOf('{', close);
        if (brace !== -1 && brace < to) {
          const end = matchingBrace(masked, brace);
          const condition = original.slice(open + 1, close).trim();
          scanReturns(
            masked,
            original,
            brace + 1,
            end === -1 ? to : end,
            [...conditions, condition],
            brace + 1,
            out,
          );
          i = end === -1 ? to : end + 1;
          continue;
        }
      }
    }
    if (WORD_AT(masked, i, 'try')) {
      const brace = masked.indexOf('{', i);
      if (brace !== -1 && brace < to) {
        const end = matchingBrace(masked, brace);
        scanReturns(masked, original, brace + 1, end === -1 ? to : end, conditions, brace + 1, out);
        i = end === -1 ? to : end + 1;
        continue;
      }
    }
    if (WORD_AT(masked, i, 'catch')) {
      const open = masked.indexOf('(', i);
      const brace = open === -1 ? -1 : masked.indexOf('{', open);
      if (brace !== -1 && brace < to) {
        const end = matchingBrace(masked, brace);
        scanReturns(masked, original, brace + 1, end === -1 ? to : end, conditions, brace + 1, out);
        i = end === -1 ? to : end + 1;
        continue;
      }
    }
    if (WORD_AT(masked, i, 'return')) {
      let depth = 0;
      let end = to;
      for (let k = i + 6; k < to; k += 1) {
        const ch = masked[k];
        if (ch === '(' || ch === '[' || ch === '{') depth += 1;
        else if (ch === ')' || ch === ']' || ch === '}') depth -= 1;
        else if (ch === ';' && depth === 0) {
          end = k;
          break;
        }
      }
      out.push({
        conditions,
        expression: original.slice(i + 6, end).trim(),
        index: i,
        blockStart,
      });
      i = end + 1;
      continue;
    }
    i += 1;
  }
}

interface ConditionFacts {
  method: string | null;
  pathLiterals: string[];
  segmentLiterals: Map<number, string>;
  segmentDynamic: Set<number>;
  lengthExact: number | null;
  maxIndex: number;
  usesUiFiles: boolean;
  negativeSegments: number[];
}

function readCondition(condition: string): ConditionFacts {
  const facts: ConditionFacts = {
    method: null,
    pathLiterals: [],
    segmentLiterals: new Map<number, string>(),
    segmentDynamic: new Set<number>(),
    lengthExact: null,
    maxIndex: -1,
    usesUiFiles: false,
    negativeSegments: [],
  };
  for (const atom of splitTopLevel(condition, '&&')) {
    // ⭐⭐⭐ The parentheses of the atom are removed FIRST ⇒ ⭐ then the
    //   `||` of the group is at the top level ⇒ ⭐ and the alternatives
    //   are read one by one (`(path === '/a' || path === '/b')`).
    for (const alternative of splitTopLevel(stripOuterParens(atom), '||')) {
      const text = alternative.trim();
      let m = /^method\s*===\s*'([A-Za-z]+)'$/.exec(text);
      if (m) {
        facts.method = (m[1] ?? '').toUpperCase();
        continue;
      }
      m = /^path\s*===\s*'([^']*)'$/.exec(text);
      if (m) {
        facts.pathLiterals.push(m[1] ?? '');
        continue;
      }
      m = /^segments\[(\d+)\]\s*===\s*'([^']*)'$/.exec(text);
      if (m) {
        const index = Number(m[1]);
        facts.segmentLiterals.set(index, m[2] ?? '');
        facts.maxIndex = Math.max(facts.maxIndex, index);
        continue;
      }
      m = /^segments\[(\d+)\]\s*!==\s*'([^']*)'$/.exec(text);
      if (m) {
        facts.negativeSegments.push(Number(m[1]));
        continue;
      }
      m = /^segments\.length\s*===\s*(\d+)$/.exec(text);
      if (m) {
        facts.lengthExact = Number(m[1]);
        facts.maxIndex = Math.max(facts.maxIndex, facts.lengthExact - 1);
        continue;
      }
      m = /^segments\[(\d+)\]$/.exec(text);
      if (m) {
        const index = Number(m[1]);
        facts.segmentDynamic.add(index);
        facts.maxIndex = Math.max(facts.maxIndex, index);
        continue;
      }
      if (/^UI_FILES\[path\]$/.test(text)) {
        facts.usesUiFiles = true;
        continue;
      }
    }
  }
  return facts;
}

/** ⭐ The handler of a `return` (the call that does the work). */
function handlerOf(expression: string, before: string): string | null {
  const thisCalls = [...expression.matchAll(/this\s*\.\s*(#[A-Za-z_$][\w$]*)\s*\(/g)].map((m) => m[1] ?? '');
  if (thisCalls.length > 0) return thisCalls[thisCalls.length - 1] ?? null;
  const bare = [...expression.matchAll(/(?:await\s+)?([A-Za-z_$][\w$]*)\s*\(/g)]
    .map((m) => m[1] ?? '')
    .filter((name) => !JS_KEYWORDS.has(name) && name !== 'locked' && name !== 'status');
  if (bare.length > 0) return bare[0] ?? null;
  const previous = [...before.matchAll(/(?:await\s+|this\s*\.\s*)([A-Za-z_$#][\w$]*)\s*\(/g)].map((m) => m[1] ?? '');
  const filtered = previous.filter((name) => !JS_KEYWORDS.has(name) && name !== 'locked');
  if (filtered.length > 0) return filtered[filtered.length - 1] ?? null;
  return null;
}

/** ⭐ Parse the routes of a repository. */
export function parseRoutes(root: string): { routes: RouteFacts[]; file: string } {
  const candidates = walk(root, 'server')
    .filter((file) => file.endsWith('.ts'))
    .filter((file) => {
      const text = readFileSafe(path.join(root, file));
      if (text === null) return false;
      return text.includes('segments[') && text.includes('method ===');
    });
  let best = '';
  let bestCount = 0;
  for (const file of candidates) {
    const text = readFileSafe(path.join(root, file));
    if (text === null) continue;
    const count = (text.match(/method\s*===\s*'/g) ?? []).length;
    if (count > bestCount) {
      bestCount = count;
      best = file;
    }
  }
  if (best === '') return { routes: [], file: '' };

  const text = readFileSafe(path.join(root, best));
  if (text === null) return { routes: [], file: best };
  const { masked } = maskSource(text);
  const units = indexUnits(best, text);
  const dispatcher = units.find((unit) => {
    const body = masked.slice(unit.bodyStart, unit.bodyEnd + 1);
    return body.includes('segments[');
  });
  if (!dispatcher) return { routes: [], file: best };

  const bodyMasked = masked.slice(dispatcher.bodyStart, dispatcher.bodyEnd + 1);
  const bodyOriginal = text.slice(dispatcher.bodyStart, dispatcher.bodyEnd + 1);
  const bodyBase = dispatcher.bodyStart;

  // ⭐ The guard of the prefix `/api`: the routes that come after it.
  const guardAt = bodyMasked.indexOf("segments[0] !== 'api'");
  let apiScopeStart = 0;
  if (guardAt !== -1) {
    let open = -1;
    for (let k = guardAt; k >= 0; k -= 1) {
      if (bodyMasked[k] === '(') {
        open = k;
        break;
      }
    }
    if (open !== -1) {
      let depth = 0;
      let close = -1;
      for (let k = open; k < bodyMasked.length; k += 1) {
        if (bodyMasked[k] === '(') depth += 1;
        else if (bodyMasked[k] === ')') {
          depth -= 1;
          if (depth === 0) {
            close = k;
            break;
          }
        }
      }
      const brace = close === -1 ? -1 : bodyMasked.indexOf('{', close);
      if (brace !== -1) {
        const end = matchingBrace(bodyMasked, brace);
        apiScopeStart = end === -1 ? 0 : end + 1;
      }
    }
  }

  const sites: ReturnSite[] = [];
  scanReturns(bodyMasked, bodyOriginal, 0, bodyMasked.length, [], 0, sites);

  const routes: RouteFacts[] = [];
  const seen = new Map<string, RouteFacts>();

  for (const site of sites) {
    // ⭐ The fall-through of the dispatch is NOT a route.
    if (site.expression.includes('route_not_found')) continue;

    const merged = { method: null as string | null, pathLiterals: [] as string[], segmentLiterals: new Map<number, string>(), segmentDynamic: new Set<number>(), lengthExact: null as number | null, maxIndex: -1, usesUiFiles: false, negativeSegments: [] as number[] };
    for (const condition of site.conditions) {
      const facts = readCondition(condition);
      if (facts.method) merged.method = facts.method;
      merged.pathLiterals.push(...facts.pathLiterals);
      for (const [key, value] of facts.segmentLiterals) merged.segmentLiterals.set(key, value);
      for (const value of facts.segmentDynamic) merged.segmentDynamic.add(value);
      if (facts.lengthExact !== null) merged.lengthExact = facts.lengthExact;
      merged.maxIndex = Math.max(merged.maxIndex, facts.maxIndex);
      merged.usesUiFiles = merged.usesUiFiles || facts.usesUiFiles;
      merged.negativeSegments.push(...facts.negativeSegments);
    }

    if (merged.usesUiFiles && merged.pathLiterals.length === 0 && merged.segmentLiterals.size === 0) {
      // ⭐ The static files of the interface: the registry carries them.
      const registry = /const UI_FILES[^=]*=\s*Object\.freeze\(\{([\s\S]*?)\}\)/.exec(text);
      const entries = registry ? [...registry[1].matchAll(/'([^']+)'\s*:/g)].map((m) => m[1] ?? '') : [];
      for (const entry of entries) {
        const key = `GET ${entry}`;
        if (seen.has(key)) continue;
        const route: RouteFacts = {
          method: 'GET',
          path: entry,
          family: 'ui',
          routeSite: `${best}:${lineAt(text, bodyBase + site.index)}`,
          handler: 'UI_FILES',
          handlerSite: `${best}:${lineAt(text, text.indexOf('const UI_FILES'))}`,
          conditions: site.conditions,
          source: 'static file registry',
          expression: site.expression,
          tenantLock: false,
          block: '',
        };
        seen.set(key, route);
        routes.push(route);
      }
      continue;
    }

    const paths: string[] = [];
    if (merged.pathLiterals.length > 0) {
      for (const literal of merged.pathLiterals) {
        const clean = literal.length > 1 ? literal.replace(/\/+$/, '') : literal;
        paths.push(clean === '' ? '/' : clean);
      }
    } else {
      const length = merged.lengthExact ?? merged.maxIndex + 1;
      const parts: string[] = [];
      for (let index = 0; index < length; index += 1) {
        const literal = merged.segmentLiterals.get(index);
        if (literal !== undefined) parts.push(literal);
        else if (merged.segmentDynamic.has(index)) parts.push(':param');
        else if (index === 0 && site.index >= apiScopeStart) parts.push('api');
        else parts.push(':param');
      }
      paths.push(`/${parts.join('/')}`);
    }

    const before = bodyOriginal.slice(site.blockStart, site.index);
    const handler = handlerOf(site.expression, before) ?? 'inline';

    for (const path of paths) {
      const method = merged.method ?? 'GET';
      const key = `${method} ${path}`;
      const family: RouteFacts['family'] = merged.usesUiFiles
        ? 'ui'
        : path.startsWith('/api')
          ? 'api'
          : path === '/' || path === '/health' || path === '/ready'
            ? 'probe'
            : 'static';
      const existing = seen.get(key);
      if (existing) continue;
      const route: RouteFacts = {
        method,
        path,
        family,
        routeSite: `${best}:${lineAt(text, bodyBase + site.index)}`,
        handler,
        handlerSite: null,
        conditions: site.conditions,
        source: 'route dispatch',
        expression: site.expression,
        tenantLock: /locked\(|withTenantLock\(/.test(site.expression),
        block: bodyOriginal.slice(site.blockStart, site.index),
      };
      seen.set(key, route);
      routes.push(route);
    }
  }

  return { routes, file: best };
}

// ------------------------------------------------------------
// THE MIGRATIONS (the tables and their columns)
// ------------------------------------------------------------

export interface ColumnDef {
  readonly name: string;
  readonly type: string;
  readonly line: number;
  readonly source: 'create' | 'alter';
}

export interface TableDef {
  readonly name: string;
  readonly migration: string;
  readonly createdSite: string;
  readonly columns: ColumnDef[];
  readonly rlsEnabled: boolean;
  readonly rlsForced: boolean;
  readonly policy: string | null;
  readonly policySite: string | null;
  readonly indexes: readonly string[];
}

const CONSTRAINT_WORDS = new Set([
  'primary', 'unique', 'check', 'foreign', 'constraint', 'key', 'exclude',
  'like', 'references', 'default', 'collate',
]);

/** ⭐ Parse the migrations of a repository. */
export function parseMigrations(root: string): Map<string, TableDef> {
  const tables = new Map<string, TableDef>();
  const files = walk(root, 'server/db/migrations').filter((file) => file.endsWith('.sql'));
  for (const file of files) {
    const text = readFileSafe(path.join(root, file));
    if (text === null) continue;
    const { masked } = maskSource(text, 'sql');

    const createRe = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([a-z_][\w$]*)\s*\(/gi;
    let m = createRe.exec(text);
    while (m !== null) {
      const name = (m[1] ?? '').toLowerCase();
      const open = text.indexOf('(', m.index);
      let depth = 0;
      let close = -1;
      for (let k = open; k < masked.length; k += 1) {
        if (masked[k] === '(') depth += 1;
        else if (masked[k] === ')') {
          depth -= 1;
          if (depth === 0) {
            close = k;
            break;
          }
        }
      }
      const columns: ColumnDef[] = [];
      if (close !== -1) {
        // ⭐⭐⭐ The body is read from the MASKED text ⇒ ⭐ the commas
        //   that live inside a comment (or inside a string) never cut
        //   a column in half ⇒ ⭐ and the mask keeps the length ⇒ ⭐
        //   so the line of every column is still exact.
        const bodyStart = open + 1;
        const maskedBody = masked.slice(bodyStart, close);
        let cursor = 0;
        for (const piece of splitTopLevel(maskedBody, ',')) {
          const at = maskedBody.indexOf(piece, cursor);
          if (at !== -1) cursor = at + piece.length;
          const columnMatch = /^\s*([a-z_][\w$]*)\s+([a-z_][\w$]*)/i.exec(piece);
          if (!columnMatch) continue;
          const columnName = (columnMatch[1] ?? '').toLowerCase();
          if (CONSTRAINT_WORDS.has(columnName)) continue;
          columns.push({
            name: columnName,
            type: (columnMatch[2] ?? '').toLowerCase(),
            line: lineAt(text, bodyStart + (at === -1 ? 0 : at)),
            source: 'create',
          });
        }
      }
      tables.set(name, {
        name,
        migration: file,
        createdSite: `${file}:${lineAt(text, m.index)}`,
        columns,
        rlsEnabled: false,
        rlsForced: false,
        policy: null,
        policySite: null,
        indexes: [],
      });
      m = createRe.exec(text);
    }

    const alterRe = /ALTER\s+TABLE\s+([a-z_][\w$]*)([\s\S]{0,400}?);/gi;
    m = alterRe.exec(masked);
    while (m !== null) {
      const name = (m[1] ?? '').toLowerCase();
      const body = m[2] ?? '';
      const table = tables.get(name);
      if (table) {
        const addRe = /ADD\s+COLUMN\s+(?:IF\s+NOT\s+EXISTS\s+)?([a-z_][\w$]*)\s+([a-z_][\w$]*)/i;
        const add = addRe.exec(body);
        if (add && !table.columns.some((column) => column.name === (add[1] ?? '').toLowerCase())) {
          table.columns.push({
            name: (add[1] ?? '').toLowerCase(),
            type: (add[2] ?? '').toLowerCase(),
            line: lineAt(text, m.index),
            source: 'alter',
          });
        }
      }
      m = alterRe.exec(masked);
    }

    const rlsRe = /ALTER\s+TABLE\s+([a-z_][\w$]*)\s+(ENABLE|FORCE)\s+ROW\s+LEVEL\s+SECURITY/gi;
    m = rlsRe.exec(text);
    while (m !== null) {
      const table = tables.get((m[1] ?? '').toLowerCase());
      if (table) {
        if ((m[2] ?? '').toUpperCase() === 'ENABLE') table.rlsEnabled = true;
        else table.rlsForced = true;
      }
      m = rlsRe.exec(text);
    }

    const policyRe = /CREATE\s+POLICY\s+([a-z_][\w$]*)\s+ON\s+([a-z_][\w$]*)/gi;
    m = policyRe.exec(text);
    while (m !== null) {
      const table = tables.get((m[2] ?? '').toLowerCase());
      if (table) {
        table.policy = (m[1] ?? '').toLowerCase();
        table.policySite = `${file}:${lineAt(text, m.index)}`;
      }
      m = policyRe.exec(text);
    }

    const indexRe = /CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?:IF\s+NOT\s+EXISTS\s+)?([a-z_][\w$]*)\s+ON\s+([a-z_][\w$]*)/gi;
    m = indexRe.exec(text);
    while (m !== null) {
      const table = tables.get((m[2] ?? '').toLowerCase());
      if (table) table.indexes.push((m[1] ?? '').toLowerCase());
      m = indexRe.exec(text);
    }
  }
  return tables;
}

/** ⭐ The SQL functions that the migrations create. */
export interface SqlFunction {
  readonly name: string;
  readonly migration: string;
  readonly site: string;
  readonly parameters: readonly string[];
}

/** ⭐ Parse the functions of the migrations. */
export function parseSqlFunctions(root: string): SqlFunction[] {
  const functions: SqlFunction[] = [];
  const files = walk(root, 'server/db/migrations').filter((file) => file.endsWith('.sql'));
  for (const file of files) {
    const text = readFileSafe(path.join(root, file));
    if (text === null) continue;
    const re = /CREATE\s+OR\s+REPLACE\s+FUNCTION\s+([a-z_][\w$]*)\s*\(([^)]*)\)/gi;
    let m = re.exec(text);
    while (m !== null) {
      functions.push({
        name: (m[1] ?? '').toLowerCase(),
        migration: file,
        site: `${file}:${lineAt(text, m.index)}`,
        parameters: (m[2] ?? '')
          .split(',')
          .map((piece) => piece.trim())
          .filter((piece) => piece.length > 0),
      });
      m = re.exec(text);
    }
  }
  return functions;
}

// ------------------------------------------------------------
// THE CODE INDEX (the units, the imports, the SQL)
// ------------------------------------------------------------

export interface FileIndex {
  readonly file: string;
  readonly text: string;
  readonly masked: string;
  readonly units: readonly CodeUnit[];
  readonly imports: Map<string, string>;
  readonly sql: readonly { line: number; sql: string; exprs: readonly string[] }[];
  readonly moduleLiterals: readonly { name: string; line: number; sql: string; exprs: readonly string[] }[];
}

export function buildCodeIndex(root: string): Map<string, FileIndex> {
  const index = new Map<string, FileIndex>();
  const files = [
    ...walk(root, 'server').filter((file) => file.endsWith('.ts')),
    ...walk(root, 'src').filter((file) => file.endsWith('.ts')),
    ...walk(root, 'tools').filter((file) => file.endsWith('.ts')),
  ];
  for (const file of files) {
    const text = readFileSafe(path.join(root, file));
    if (text === null) continue;
    const { masked, literals } = maskSource(text);
    const units = indexUnits(file, text);
    const imports = indexImports(file, text);

    const insideUnit = (offset: number): boolean =>
      units.some((unit) => offset >= unit.bodyStart && offset <= unit.bodyEnd);

    const sql: { line: number; sql: string; exprs: string[] }[] = [];
    const moduleLiterals: { name: string; line: number; sql: string; exprs: string[] }[] = [];
    for (const literal of literals) {
      const sqlText = literalText(literal);
      if (!SQL_START.test(sqlText)) continue;
      const exprs = literal.parts
        .filter((part) => part.kind === 'expr')
        .map((part) => part.value);
      if (insideUnit(literal.start)) {
        sql.push({ line: literal.line, sql: sqlText, exprs });
      } else {
        const before = text.slice(Math.max(0, literal.start - 200), literal.start);
        const nameMatch = /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*$/.exec(before);
        moduleLiterals.push({
          name: nameMatch ? (nameMatch[1] ?? '') : '',
          line: literal.line,
          sql: sqlText,
          exprs,
        });
      }
    }

    index.set(file, { file, text, masked, units, imports, sql, moduleLiterals });
  }
  return index;
}

/** ⭐ Resolve a name that is called from a file. */
export function resolveUnit(
  index: Map<string, FileIndex>,
  file: string,
  name: string,
): { file: string; unit: CodeUnit } | null {
  const source = index.get(file);
  if (!source) return null;
  const local = source.units.find((unit) => unit.name === name);
  if (local) return { file, unit: local };
  const target = source.imports.get(name);
  if (target) {
    const imported = index.get(target);
    if (imported) {
      const unit = imported.units.find((candidate) => candidate.name === name);
      if (unit) return { file: target, unit };
    }
  }
  return null;
}

/** ⭐ The units that a unit reaches (the call graph, breadth first). */
export function reachableUnits(
  index: Map<string, FileIndex>,
  start: { file: string; unit: CodeUnit },
  maxDepth = 8,
): { file: string; unit: CodeUnit }[] {
  const seen = new Set<string>();
  const found: { file: string; unit: CodeUnit }[] = [];
  let frontier = [start];
  let depth = 0;
  while (frontier.length > 0 && depth < maxDepth) {
    const next: { file: string; unit: CodeUnit }[] = [];
    for (const node of frontier) {
      const key = `${node.file}#${node.unit.name}@${node.unit.bodyStart}`;
      if (seen.has(key)) continue;
      seen.add(key);
      found.push(node);
      for (const call of node.unit.calls) {
        const resolved = resolveUnit(index, node.file, call);
        if (resolved) next.push(resolved);
      }
    }
    frontier = next;
    depth += 1;
  }
  return found;
}

/** ⭐ The SQL that the reachable units carry, with its position. */
export function sqlOfUnits(
  index: Map<string, FileIndex>,
  nodes: readonly { file: string; unit: CodeUnit }[],
): { file: string; line: number; sql: string; exprs: readonly string[] }[] {
  const found: { file: string; line: number; sql: string; exprs: readonly string[] }[] = [];
  for (const node of nodes) {
    const file = index.get(node.file);
    if (!file) continue;
    for (const statement of file.sql) {
      if (statement.line >= node.unit.startLine && statement.line <= node.unit.endLine) {
        found.push({ file: node.file, line: statement.line, sql: statement.sql, exprs: statement.exprs });
      }
    }
    const body = file.masked.slice(node.unit.bodyStart, node.unit.bodyEnd + 1);
    for (const literal of file.moduleLiterals) {
      if (literal.name !== '' && body.includes(literal.name)) {
        found.push({ file: node.file, line: literal.line, sql: literal.sql, exprs: literal.exprs });
      }
    }
  }
  return found;
}

// ------------------------------------------------------------
// THE TESTS
// ------------------------------------------------------------

export const TEST_GROUPS = ['unit', 'integration', 'security', 'recovery'] as const;

export interface TestFileInfo {
  readonly path: string;
  readonly group: string | null;
  readonly groups: readonly string[];
  readonly listedInNpmTest: boolean;
  readonly lines: number;
}

export interface ScriptInfo {
  readonly scripts: Map<string, string>;
  readonly npmTestFiles: readonly string[];
  readonly groupFiles: Map<string, readonly string[]>;
}

/** ⭐ Read the scripts of the package. */
export function readScripts(root: string): ScriptInfo {
  const text = readFileSafe(path.join(root, 'package.json'));
  const scripts = new Map<string, string>();
  if (text === null) {
    return { scripts, npmTestFiles: [], groupFiles: new Map() };
  }
  let parsed: { scripts?: Record<string, string> } = {};
  try {
    parsed = JSON.parse(text) as { scripts?: Record<string, string> };
  } catch {
    parsed = {};
  }
  for (const [name, command] of Object.entries(parsed.scripts ?? {})) scripts.set(name, command);
  const filesOf = (command: string | undefined): string[] =>
    (command ?? '').split(/\s+/).filter((token) => token.endsWith('.test.ts'));
  const groupFiles = new Map<string, readonly string[]>();
  for (const group of TEST_GROUPS) {
    groupFiles.set(group, filesOf(scripts.get(`test:${group}`)));
  }
  return { scripts, npmTestFiles: filesOf(scripts.get('test')), groupFiles };
}

/** ⭐ Every test file of the disk, with the group it belongs to. */
export function readTestFiles(root: string, info: ScriptInfo): TestFileInfo[] {
  const onDisk = walk(root, 'tests').filter((file) => file.endsWith('.test.ts'));
  const npmTest = new Set(info.npmTestFiles);
  const owner = new Map<string, string[]>();
  for (const group of TEST_GROUPS) {
    for (const file of info.groupFiles.get(group) ?? []) {
      const list = owner.get(file) ?? [];
      list.push(group);
      owner.set(file, list);
    }
  }
  return onDisk.map((file) => {
    const text = readFileSafe(path.join(root, file));
    const groups = owner.get(file) ?? [];
    return {
      path: file,
      group: groups.length > 0 ? (groups[0] ?? null) : null,
      groups,
      listedInNpmTest: npmTest.has(file),
      lines: text === null ? 0 : text.split('\n').length,
    };
  });
}

export interface TestPathHit {
  readonly raw: string;
  readonly path: string;
  readonly method: string | null;
  readonly line: number;
}

/** ⭐ The paths that a test file uses (and the method when it is next to them). */
export function testPaths(text: string): TestPathHit[] {
  const { literals } = maskSource(text);
  const markers: { index: number; method: string }[] = [];
  const markerRe = /method\s*[:=]+\s*'([A-Z]+)'/g;
  let marker = markerRe.exec(text);
  while (marker !== null) {
    markers.push({ index: marker.index, method: (marker[1] ?? '').toUpperCase() });
    marker = markerRe.exec(text);
  }

  const hits: TestPathHit[] = [];
  const seen = new Set<string>();
  for (const literal of literals) {
    let raw = '';
    for (const part of literal.parts) {
      raw += part.kind === 'text' ? part.value : '${...}';
    }
    const trimmed = raw.trim();
    if (!trimmed.includes('/')) continue;

    // ⭐⭐⭐ The candidates of a path INSIDE the literal.
    //   A test may build the path in a bigger text (a script that is
    //   sent to the browser, for example) ⇒ ⭐ so the literal is
    //   searched and not only read.
    const candidateRe = /\/[A-Za-z0-9_$.\-]+(?:\$[A-Za-z0-9_$.\-]*)?(?:\/[A-Za-z0-9_$.\-]*(?:\$[A-Za-z0-9_$.\-]*)?)*/g;
    const candidates: string[] = [];
    const whole = trimmed.startsWith('/') ? trimmed : '';
    if (whole !== '') candidates.push(whole);
    let found = candidateRe.exec(trimmed);
    while (found !== null) {
      candidates.push(found[0]);
      found = candidateRe.exec(trimmed);
    }

    for (const candidate of candidates) {
      if (candidate.includes('://')) continue;
      const withoutQuery = candidate.split('?')[0] ?? '';
      if (withoutQuery.length < 2) continue;
      const clean = withoutQuery.length > 1 ? withoutQuery.replace(/\/+$/, '') : withoutQuery;
      if (clean === '') continue;
      const key = `${clean}@${literal.line}`;
      if (seen.has(key)) continue;
      seen.add(key);
      let method: string | null = null;
      for (const candidateMarker of markers) {
        if (candidateMarker.index < literal.start && literal.start - candidateMarker.index < 400) {
          method = candidateMarker.method;
        }
      }
      // ⭐⭐⭐ The method can be WRITTEN IN THE SAME TEXT
      //   (`'POST /api/customers'`) ⇒ ⭐ and then the method of the
      //   test is known even without a `method:` beside the path.
      if (method === null) {
        const at = trimmed.indexOf(candidate);
        const before = at === -1 ? '' : trimmed.slice(Math.max(0, at - 12), at);
        const inline = /\b(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+$/.exec(before);
        if (inline) method = (inline[1] ?? '').toUpperCase();
      }
      hits.push({ raw: candidate, path: clean, method, line: literal.line });
    }
  }
  return hits;
}

/** ⭐ Normalize a path of a test: the dynamic parts become `:param`. */
export function normalizePath(path: string): string[] {
  return path
    .split('/')
    .filter((part) => part.length > 0)
    .map((part) => {
      if (part.includes('${')) return ':param';
      if (/^[a-z][a-z0-9_]*:/i.test(part)) return ':param';
      return part;
    });
}

/** ⭐ Does a path of a test match the template of a route? */
export function pathMatches(routePath: string, testPath: string): boolean {
  const route = normalizePath(routePath);
  const test = normalizePath(testPath);
  if (route.length !== test.length) return false;
  for (let i = 0; i < route.length; i += 1) {
    const left = route[i] ?? '';
    const right = test[i] ?? '';
    if (left === ':param') {
      if (right.length === 0) return false;
      continue;
    }
    if (left !== right) return false;
  }
  return true;
}

/** ⭐ How many segments of a route are fixed (the specificity). */
export function specificity(routePath: string): number {
  return normalizePath(routePath).filter((part) => part !== ':param').length;
}

// ------------------------------------------------------------
// THE COMMIT (read from the files of `.git`, no subprocess)
// ------------------------------------------------------------

export function readCommit(root: string): string | null {
  // ⭐⭐⭐ THE GIT DIRECTORY OF A TREE.
  //   A plain checkout carries a FOLDER `.git` ⇒ ⇒ ⇒ and a worktree
  //   carries a FILE `.git` that points at the real directory ⇒ ⇒ ⇒
  //   and the pointer is the ONLY thing that tells the two apart ⇒ ⇒ ⇒
  //   ⇒ ⇒ ⇒ so the reader asks the pointer first ⇒ ⇒ ⇒.
  const gitDir = readGitDir(root);
  if (gitDir === null) return null;
  const head = readFileSafe(path.join(gitDir, 'HEAD'));
  if (head === null) return null;
  const trimmed = head.trim();
  if (!trimmed.startsWith('ref: ')) return trimmed.length > 0 ? trimmed : null;
  const ref = trimmed.slice(5).trim();
  // ⭐⭐⭐ THE REF OF A WORKTREE LIVES IN THE COMMON DIRECTORY
  //   ⇒ ⇒ ⇒ so the loose ref and the packed one are looked for in
  //   ⇒ ⇒ ⇒ both places ⇒ ⇒ ⇒ and the loose ref wins
  //   ⇒ ⇒ ⇒ (as git itself does).
  for (const dir of refDirs(gitDir)) {
    const loose = readFileSafe(path.join(dir, ref));
    if (loose !== null) return loose.trim();
  }
  for (const dir of refDirs(gitDir)) {
    const packed = readFileSafe(path.join(dir, 'packed-refs'));
    if (packed === null) continue;
    for (const line of packed.split('\n')) {
      const parts = line.trim().split(/\s+/);
      if (parts.length >= 2 && parts[1] === ref) return parts[0] ?? null;
    }
  }
  return null;
}

/** ⭐⭐⭐ WHERE A REF MAY LIVE.
 *  ⭐⭐⭐ A worktree keeps its own `HEAD` ⇒ ⇒ ⇒ but the branches live
 *  ⭐⭐⭐ in the common directory of the repository ⇒ ⇒ ⇒ and the file
 *  ⭐⭐⭐ `commondir` says where that is ⇒ ⇒ ⇒ so both places are
 *  ⭐⭐⭐ looked in ⇒ ⇒ ⇒ and a plain checkout has no
 *  ⭐⭐⭐ `commondir` ⇒ ⇒ ⇒ and it keeps one place only ⇒ ⇒ ⇒.
 */
export function refDirs(gitDir: string): string[] {
  const dirs = [gitDir];
  const common = readFileSafe(path.join(gitDir, 'commondir'));
  if (common === null) return dirs;
  const target = common.trim();
  if (target.length === 0) return dirs;
  const resolved = path.isAbsolute(target) ? target : path.resolve(gitDir, target);
  if (!dirs.includes(resolved)) dirs.push(resolved);
  return dirs;
}

/** ⭐⭐⭐ WHERE THE GIT OF A TREE LIVES. */
export function readGitDir(root: string): string | null {
  const dotGit = path.join(root, '.git');
  let stats: fs.Stats | null = null;
  try {
    stats = fs.statSync(dotGit);
  } catch {
    stats = null;
  }
  if (stats !== null && stats.isDirectory()) return dotGit;
  // ⭐⭐⭐ A WORKTREE: the `.git` is a file that carries `gitdir: <path>`
  //   ⇒ ⇒ ⇒ and the path may be absolute or relative to the tree ⇒ ⇒ ⇒
  //   ⇒ ⇒ ⇒ and a broken pointer means no commit ⇒ ⇒ ⇒ (not a lie).
  const pointer = readFileSafe(dotGit);
  if (pointer === null) return null;
  const match = /^gitdir:\s*(.+)$/m.exec(pointer);
  if (match === null) return null;
  const target = (match[1] ?? '').trim();
  if (target.length === 0) return null;
  return path.isAbsolute(target) ? target : path.resolve(root, target);
}

// ------------------------------------------------------------
// THE MAP
// ------------------------------------------------------------

/** ⭐⭐⭐ THE ROOT OF THE MAP IS WRITTEN RELATIVE.
 *  ⭐⭐⭐ The map is published inside a public repository ⇒ ⇒ ⇒ and the
 *  ⭐⭐⭐ absolute path of the machine that ran the tool is a secret
 *  ⭐⭐⭐ of the environment ⇒ ⇒ ⇒ so it never travels with the map
 *  ⭐⭐⭐ ⇒ ⇒ ⇒ and the root of the map is the tree that was read
 *  ⭐⭐⭐ ⇒ ⇒ ⇒ and every path of the map is relative to it
 *  ⭐⭐⭐ ⇒ ⇒ ⇒ so the root is written as `.` ⇒ ⇒ ⇒ (the same
 *  ⭐⭐⭐ convention as the ledger of the guards) ⇒ ⇒ ⇒.
 */
export const RELATIVE_ROOT = '.';

export interface AssetMap {
  readonly schema: string;
  readonly generated_at: string;
  readonly root: string;
  readonly commit: string | null;
  readonly counts: Readonly<Record<string, number>>;
  readonly routes: readonly unknown[];
  readonly tables: readonly unknown[];
  readonly test_files: readonly unknown[];
  readonly gaps: readonly unknown[];
  readonly observations: readonly unknown[];
  readonly rules: readonly unknown[];
}

interface Gap {
  readonly kind: string;
  readonly subject: string;
  readonly detail: string;
  readonly site: string | null;
}

/** ⭐ Build the whole map of a repository. */
export function buildMap(root: string): AssetMap {
  const startedAt = new Date().toISOString();
  const gaps: Gap[] = [];
  const observations: string[] = [];

  const info = readScripts(root);
  const testFiles = readTestFiles(root, info);
  const codeIndex = buildCodeIndex(root);
  const migrations = parseMigrations(root);
  const { routes: rawRoutes, file: routeFile } = parseRoutes(root);

  // ------------------------------------------------------------
  // 1) the routes: the handler, the tables, the tests
  // ------------------------------------------------------------
  const routeFileText = routeFile ? readFileSafe(path.join(root, routeFile)) ?? '' : '';
  const contextLine = routeFileText.split('\n').findIndex((line) =>
    /const\s+context\s*=\s*await\s+this\.#requestContext\(/.test(line),
  );
  const requestContextDef = routeFileText
    .split('\n')
    .findIndex((line) => /async\s+#requestContext\(/.test(line));

  const setConfigSite = (() => {
    for (const file of codeIndex.keys()) {
      const fileIndex = codeIndex.get(file);
      if (!fileIndex) continue;
      const at = fileIndex.text.indexOf("set_config('app.tenant_id'");
      if (at !== -1) return `${file}:${lineAt(fileIndex.text, at)}`;
    }
    return null;
  })();

  const coreDecisionSite = (() => {
    for (const file of codeIndex.keys()) {
      const fileIndex = codeIndex.get(file);
      if (!fileIndex) continue;
      const at = fileIndex.text.indexOf('authorizeLocalRequest(');
      if (at !== -1) return `${file}:${lineAt(fileIndex.text, at)}`;
    }
    return null;
  })();

  const sqlFunctionNames = parseSqlFunctions(root).map((definition) => definition.name);

  const testHits = new Map<string, TestPathHit[]>();
  for (const testFile of testFiles) {
    const text = readFileSafe(path.join(root, testFile.path));
    if (text === null) continue;
    testHits.set(testFile.path, testPaths(text));
  }

  const routes = rawRoutes.map((route) => {
    const routeLine = Number(route.routeSite.split(':').pop() ?? '0');
    const sessionRequired = routeLine > contextLine + 1;
    const asksForSession =
      sessionRequired || /this\.#requestContext\(/.test(route.block);

    // ⭐ the handler and the code it reaches
    let handlerUnit: { file: string; unit: CodeUnit } | null = null;
    if (route.handler !== 'inline') {
      handlerUnit = resolveUnit(codeIndex, routeFile, route.handler);
    }
    const nodes = handlerUnit ? reachableUnits(codeIndex, handlerUnit) : [];

    // ⭐⭐⭐ The session itself is a table: the route that asks for a
    //   session reads the row of the session ⇒ ⭐ and that row belongs
    //   to the tenant ⇒ ⭐ so it is part of the tables of the route.
    if (asksForSession) {
      const sessionUnit = resolveUnit(codeIndex, routeFile, '#requestContext');
      if (sessionUnit) {
        for (const node of reachableUnits(codeIndex, sessionUnit)) {
          if (!nodes.some((known) => known.file === node.file && known.unit.name === node.unit.name)) {
            nodes.push(node);
          }
        }
      }
    }

    const statements = sqlOfUnits(codeIndex, nodes);

    const tables = new Set<string>();
    const tableSites: Record<string, string> = {};
    for (const statement of statements) {
      const found = sqlTables(statement.sql);
      for (const table of found.tables) {
        tables.add(table);
        tableSites[table] = `${statement.file}:${statement.line}`;
      }
      for (const dynamic of found.dynamic) {
        const expr = statement.exprs[Number(dynamic.expr)] ?? '';
        const fileIndex = codeIndex.get(statement.file);
        if (!fileIndex) continue;
        const resolved = resolveDynamicTables(fileIndex.text, expr);
        for (const table of resolved.tables) {
          tables.add(table);
          tableSites[table] = `${statement.file}:${statement.line}`;
        }
      }
    }

    // ⭐ the tests that reach the path of the route (the assignment of
    //   the hits to the routes is done BELOW, once every route is known)
    const tests: { file: string; line: number; method: string | null }[] = [];
    const pathTests: { file: string; line: number; method: string | null }[] = [];

    // ⭐ the SQL functions that the route calls
    const functions: string[] = [];
    for (const statement of statements) {
      const lower = statement.sql.toLowerCase();
      for (const name of sqlFunctionNames) {
        if (lower.includes(`${name}(`) && !functions.includes(name)) functions.push(name);
      }
    }

    // ⭐ the tenant scoping
    const handlerCalls = new Set<string>();
    for (const node of nodes) for (const call of node.unit.calls) handlerCalls.add(call);
    const handlerBody = handlerUnit
      ? (codeIndex.get(handlerUnit.file)?.masked.slice(
          handlerUnit.unit.bodyStart,
          handlerUnit.unit.bodyEnd + 1,
        ) ?? '')
      : '';
    const coreDecides =
      handlerCalls.has('authorizeLocalRequest') ||
      handlerCalls.has('assertCapability') ||
      handlerCalls.has('coreOperationOf') ||
      /this\.#authorize\(/.test(handlerBody);
    const sessionOptional = !sessionRequired && asksForSession;

    return {
      method: route.method,
      path: route.path,
      family: route.family,
      route_site: route.routeSite,
      handler: route.handler,
      handler_site: handlerUnit ? `${handlerUnit.file}:${handlerUnit.unit.startLine}` : null,
      source: route.source,
      tenant_scoping: {
        mode: sessionRequired ? 'session' : sessionOptional ? 'session-or-receipt' : 'public',
        session_required: sessionRequired,
        session_optional: sessionOptional,
        tenant_source: sessionRequired || sessionOptional ? 'session.tenant_id' : 'none',
        tenant_proof_site:
          requestContextDef === -1 ? null : `${routeFile}:${requestContextDef + 1}`,
        rls_context_site: setConfigSite,
        core_decides_capability: coreDecides,
        core_decision_site: coreDecides ? coreDecisionSite : null,
        tenant_lock: route.tenantLock,
      },
      tables: Array.from(tables).sort(),
      functions,
      table_sites: tableSites,
      tests,
      path_tests: pathTests,
    };
  });

  // ------------------------------------------------------------
  // 1b) THE ASSIGNMENT: which test exercises which route
  // ------------------------------------------------------------
  // ⭐⭐⭐ A path may match SEVERAL routes (`/api/tickets/export` and
  //   `/api/tickets/:ref`) ⇒ ⭐ so the hit is given to the MOST
  //   SPECIFIC one (the route with the most fixed parts) ⇒ ⭐ and
  //   the method of the test decides between two routes of the same
  //   path ⇒ ⭐ so a `GET` never proves a `POST`.
  const assignments = new Map<number, { file: string; line: number; method: string | null }[]>();
  const pathAssignments = new Map<number, { file: string; line: number; method: string | null }[]>();
  for (let index = 0; index < routes.length; index += 1) {
    assignments.set(index, []);
    pathAssignments.set(index, []);
  }
  for (const [file, hits] of testHits) {
    for (const hit of hits) {
      const candidates: number[] = [];
      for (let index = 0; index < routes.length; index += 1) {
        const route = routes[index] as (typeof routes)[number];
        if (pathMatches(route.path, hit.path)) candidates.push(index);
      }
      if (candidates.length === 0) continue;
      for (const index of candidates) {
        pathAssignments.get(index)?.push({ file, line: hit.line, method: hit.method });
      }
      let pool = candidates;
      if (hit.method !== null) {
        const byMethod = candidates.filter((index) => {
          const route = routes[index] as (typeof routes)[number];
          return route.method === hit.method;
        });
        if (byMethod.length > 0) pool = byMethod;
      }
      let best = pool[0] as number;
      for (const index of pool) {
        const route = routes[index] as (typeof routes)[number];
        const current = routes[best] as (typeof routes)[number];
        if (specificity(route.path) > specificity(current.path)) best = index;
      }
      assignments.get(best)?.push({ file, line: hit.line, method: hit.method });
    }
  }
  for (let index = 0; index < routes.length; index += 1) {
    const route = routes[index] as (typeof routes)[number];
    route.tests.push(...(assignments.get(index) ?? []));
    route.path_tests.push(...(pathAssignments.get(index) ?? []));
  }

  // ⭐⭐⭐ THE ALIASES: ONE return site may answer to MORE THAN ONE
  //   path (`path === '/ready' || path === '/api/ready'`) ⇒ ⇒ ⇒ and the
  //   code behind them is ONE thing ⇒ ⇒ ⇒ so a test that reaches one
  //   of them reaches the other ⇒ ⇒ ⇒ and the alias is NOT a gap.
  // ⭐⭐⭐ WITHOUT THIS RULE THE ALIAS WAS A FALSE ALARM: the map
  //   reported `GET /api/ready` as a route with no test ⇒ ⇒ ⇒ while the
  //   handler `#ready` was covered by three test files ⇒ ⇒ ⇒ ⇒ and the
  //   alarm lived in the committed map since the wave three.
  // ⭐⭐⭐ THE GROUP IS THE RETURN SITE + THE METHOD ⇒ ⇒ ⇒ because two
  //   paths of ONE condition are ONE endpoint ⇒ ⇒ ⇒ and the entries of
  //   the registry of the static files are NOT a group ⇒ ⇒ ⇒ (they
  //   share one site but they are many different files).
  const aliasGroups = new Map<string, number[]>();
  for (let index = 0; index < routes.length; index += 1) {
    const route = routes[index] as (typeof routes)[number];
    if (route.source !== 'route dispatch') continue;
    const key = `${route.route_site}|${route.method}`;
    const group = aliasGroups.get(key) ?? [];
    group.push(index);
    aliasGroups.set(key, group);
  }
  for (const group of aliasGroups.values()) {
    if (group.length < 2) continue;
    const shared = group.flatMap((index) => (routes[index] as (typeof routes)[number]).tests);
    if (shared.length === 0) continue;
    const sharedPaths = group.flatMap(
      (index) => (routes[index] as (typeof routes)[number]).path_tests,
    );
    for (const index of group) {
      const route = routes[index] as (typeof routes)[number];
      route.tests.length = 0;
      route.tests.push(...shared);
      route.path_tests.length = 0;
      route.path_tests.push(...sharedPaths);
    }
  }

  // ------------------------------------------------------------
  // 2) the tables: the code that reads and writes them
  // ------------------------------------------------------------
  const tableUsage = new Map<
    string,
    { read: { file: string; line: number }[]; write: { file: string; line: number }[] }
  >();
  for (const file of codeIndex.keys()) {
    const fileIndex = codeIndex.get(file);
    if (!fileIndex) continue;
    const all = [
      ...fileIndex.sql.map((statement) => ({ ...statement, module: false })),
      ...fileIndex.moduleLiterals.map((statement) => ({ ...statement, module: true })),
    ];
    for (const statement of all) {
      const found = sqlTables(statement.sql);
      const names = [...found.tables];
      for (const dynamic of found.dynamic) {
        const expr = statement.exprs[Number(dynamic.expr)] ?? '';
        const resolved = resolveDynamicTables(fileIndex.text, expr);
        names.push(...resolved.tables);
      }
      for (const name of names) {
        const usage = tableUsage.get(name) ?? { read: [], write: [] };
        const verbs = sqlVerbs(statement.sql);
        if (verbs.includes('write')) usage.write.push({ file, line: statement.line });
        if (verbs.includes('read')) usage.read.push({ file, line: statement.line });
        tableUsage.set(name, usage);
      }
    }
  }

  const tables = Array.from(migrations.entries())
    .map(([name, definition]) => {
      const usage = tableUsage.get(name) ?? { read: [], write: [] };
      const runtimeRead = usage.read.filter((entry) => entry.file.startsWith('server/'));
      const runtimeWrite = usage.write.filter((entry) => entry.file.startsWith('server/'));
      const tests: { file: string; line: number }[] = [];
      for (const testFile of testFiles) {
        const text = readFileSafe(path.join(root, testFile.path));
        if (text === null) continue;
        const lines = text.split('\n');
        // ⭐⭐⭐ The name of the table must NOT be a part of a path
        //   (`/api/customers` is a ROUTE, not the table `customers`)
        //   ⇒ ⭐ so the name that is preceded by a `/` does not count.
        const nameRe = new RegExp(`(?<![A-Za-z0-9_/])${name}(?![A-Za-z0-9_])`, 'i');
        for (let i = 0; i < lines.length; i += 1) {
          const line = lines[i] ?? '';
          if (nameRe.test(line)) {
            tests.push({ file: testFile.path, line: i + 1 });
            break;
          }
        }
      }
      return {
        name,
        migration: definition.migration,
        created_site: definition.createdSite,
        columns: definition.columns.map((column) => ({
          name: column.name,
          type: column.type,
          line: column.line,
          source: column.source,
        })),
        rls: {
          enabled: definition.rlsEnabled,
          forced: definition.rlsForced,
          policy: definition.policy,
          policy_site: definition.policySite,
        },
        indexes: definition.indexes,
        read_by: usage.read,
        written_by: usage.write,
        runtime_read_by: runtimeRead,
        runtime_written_by: runtimeWrite,
        in_the_request_path: runtimeRead.length > 0 || runtimeWrite.length > 0,
        tests,
      };
    })
    .sort((a, b) => (a.name < b.name ? -1 : 1));

  // ------------------------------------------------------------
  // 3) the gaps
  // ------------------------------------------------------------
  for (const route of routes) {
    if (route.family !== 'api') continue;
    if (route.tests.length === 0) {
      gaps.push({
        kind: 'route_without_test',
        subject: `${route.method} ${route.path}`,
        detail:
          route.path_tests.length === 0
            ? 'no test file uses this path'
            : 'no test file uses this path WITH this method',
        site: route.route_site,
      });
    }
  }
  for (const table of tables) {
    if (!table.in_the_request_path) continue;
    if (table.tests.length === 0) {
      const used = [...table.runtime_read_by, ...table.runtime_written_by]
        .map((entry) => `${entry.file}:${entry.line}`)
        .slice(0, 5)
        .join(', ');
      gaps.push({
        kind: 'table_without_test',
        subject: table.name,
        detail: `no test file names this table (the request path uses it at ${used || 'unknown'})`,
        site: table.created_site,
      });
    }
  }
  for (const testFile of testFiles) {
    if (!testFile.listedInNpmTest) {
      gaps.push({
        kind: 'test_file_not_listed',
        subject: testFile.path,
        detail: 'the file is on the disk and NOT in `npm test` (it never runs)',
        site: testFile.path,
      });
    }
  }
  const onDisk = new Set(testFiles.map((testFile) => testFile.path));
  for (const listed of info.npmTestFiles) {
    if (!onDisk.has(listed)) {
      gaps.push({
        kind: 'test_file_listed_but_missing',
        subject: listed,
        detail: 'the file is listed in `npm test` and does NOT exist on the disk',
        site: 'package.json',
      });
    }
  }
  for (const testFile of testFiles) {
    if (testFile.groups.length === 0) {
      observations.push(`the test file ${testFile.path} is in no group of package.json`);
    } else if (testFile.groups.length > 1) {
      observations.push(`the test file ${testFile.path} is in the groups ${testFile.groups.join(', ')}`);
    }
  }
  const npmTestSet = new Set(info.npmTestFiles);
  for (const group of TEST_GROUPS) {
    for (const file of info.groupFiles.get(group) ?? []) {
      if (!npmTestSet.has(file)) {
        observations.push(`the file ${file} is in the group ${group} and not in \`npm test\``);
      }
    }
  }

  // ------------------------------------------------------------
  // 2b) the SQL FUNCTIONS of the request path
  // ------------------------------------------------------------
  const sqlFunctions = parseSqlFunctions(root).map((definition) => {
    const usedBy: { file: string; line: number }[] = [];
    for (const file of codeIndex.keys()) {
      const fileIndex = codeIndex.get(file);
      if (!fileIndex) continue;
      const re = new RegExp(`\\b${definition.name}\\s*\\(`, 'gi');
      let m = re.exec(fileIndex.text);
      while (m !== null) {
        usedBy.push({ file, line: lineAt(fileIndex.text, m.index) });
        m = re.exec(fileIndex.text);
      }
    }
    return {
      name: definition.name,
      migration: definition.migration,
      site: definition.site,
      parameters: definition.parameters,
      used_by: usedBy,
    };
  });

  const counts = {
    routes: routes.length,
    api_routes: routes.filter((route) => route.family === 'api').length,
    tables: tables.length,
    tables_in_the_request_path: tables.filter((table) => table.in_the_request_path).length,
    test_files: testFiles.length,
    test_files_in_npm_test: testFiles.filter((testFile) => testFile.listedInNpmTest).length,
    npm_test_files: info.npmTestFiles.length,
    test_files_by_group: Object.fromEntries(
      TEST_GROUPS.map((group) => [
        group,
        testFiles.filter((testFile) => testFile.groups.includes(group)).length,
      ]),
    ),
    gaps: gaps.length,
  };

  const rules = [
    'a route is read from the dispatch of the HTTP server (the `if` chain of the method and the path)',
    'the tables of a route are the tables of the SQL that the handler reaches through the calls',
    'a table is read from the migrations (the columns and the policy of the row level security)',
    'a test file belongs to a group when package.json lists it in `test:unit`, `test:integration`, `test:security` or `test:recovery`',
    'a test exercises a route when the path of the route matches a path of the test (the fixed parts must be equal and the dynamic parts accept any value)',
    'the tenant of a request is the tenant of the session of the database; the row level security decides the rows',
    'the tool reads the files only: it never opens the database and never touches the network',
    'the root of the map is the tree that was read: it is written as `.` and the absolute path of the machine never travels with the map',
  ];

  return {
    schema: 'wasl.asset-map/2',
    generated_at: startedAt,
    // ⭐⭐⭐ THE ROOT IS RELATIVE ⇒ ⇒ ⇒ and the absolute path of the
    //   machine that ran the tool is never written ⇒ ⇒ ⇒.
    root: RELATIVE_ROOT,
    commit: readCommit(root),
    counts,
    routes,
    tables,
    functions: sqlFunctions,
    test_files: testFiles.map((testFile) => {
      const hits = testHits.get(testFile.path) ?? [];
      const paths = Array.from(new Set(hits.map((hit) => hit.path))).sort();
      const tableNames = new Set<string>();
      for (const table of tables) {
        if (table.tests.some((test) => test.file === testFile.path)) tableNames.add(table.name);
      }
      return {
        path: testFile.path,
        group: testFile.group,
        groups: testFile.groups,
        listed_in_npm_test: testFile.listedInNpmTest,
        lines: testFile.lines,
        paths: paths,
        tables: Array.from(tableNames).sort(),
      };
    }),
    gaps,
    observations,
    rules,
  };
}

// ------------------------------------------------------------
// THE COMMAND LINE
// ------------------------------------------------------------

export interface Cli {
  readonly root: string;
  readonly out: string;
  readonly quiet: boolean;
}

export function parseCli(argv: readonly string[]): Cli {
  let root = path.resolve(import.meta.dirname, '..');
  let out: string | null = null;
  let quiet = false;
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i] ?? '';
    if (token === '--root') {
      root = path.resolve(argv[i + 1] ?? root);
      i += 1;
    } else if (token.startsWith('--root=')) {
      root = path.resolve(token.slice('--root='.length));
    } else if (token === '--out') {
      out = path.resolve(argv[i + 1] ?? '');
      i += 1;
    } else if (token.startsWith('--out=')) {
      out = path.resolve(token.slice('--out='.length));
    } else if (token === '--quiet') {
      quiet = true;
    }
  }
  if (out === null) out = path.join(root, 'docs', 'asset-map', 'asset-map.json');
  return { root, out, quiet };
}

export function main(argv: readonly string[]): number {
  const cli = parseCli(argv);
  if (!fs.existsSync(path.join(cli.root, 'package.json'))) {
    process.stderr.write(`⛔ the root ${cli.root} carries no package.json\n`);
    return 2;
  }
  const map = buildMap(cli.root);
  fs.mkdirSync(path.dirname(cli.out), { recursive: true });
  fs.writeFileSync(cli.out, `${JSON.stringify(map, null, 2)}\n`, 'utf8');

  if (!cli.quiet) {
    process.stdout.write(`ASSET MAP\n`);
    process.stdout.write(`  root       ${RELATIVE_ROOT} (the tree that was read)\n`);
    // ⭐⭐⭐ THE PATH OF THE FILE IS RELATIVE WHEN IT IS INSIDE THE
    //   TREE ⇒ ⇒ ⇒ so the machine never shows up in the log ⇒ ⇒ ⇒.
    const inside = path.relative(cli.root, cli.out);
    const written = inside === '' || inside.startsWith('..') ? cli.out : inside;
    process.stdout.write(`  written    ${written}\n`);
    process.stdout.write(
      `  routes     ${map.counts['routes']} (${map.counts['api_routes']} of the API)\n`,
    );
    process.stdout.write(
      `  tables     ${map.counts['tables']} (${map.counts['tables_in_the_request_path']} in the request path)\n`,
    );
    process.stdout.write(
      `  tests      ${map.counts['test_files']} on the disk, ${map.counts['test_files_in_npm_test']} listed in npm test\n`,
    );
    for (const gap of map.gaps as readonly Gap[]) {
      process.stdout.write(`  ⛔ ${gap.kind}: ${gap.subject} — ${gap.detail}\n`);
    }
    process.stdout.write(
      map.gaps.length === 0
        ? 'ASSET MAP OK — no gap was found\n'
        : `ASSET MAP GAPS — ${map.gaps.length}\n`,
    );
  }
  return map.gaps.length === 0 ? 0 : 1;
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

const invokedDirectly = isEntryPoint();
if (invokedDirectly) {
  process.exitCode = main(process.argv.slice(2));
}
