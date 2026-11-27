// ============================================================
// WASL AI — wave 6 / w6-6 — the guard of the atomicity of the writes
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE DOES
//   It reads every `.ts` file of `server/` and of `src/` and finds
//   EVERY FUNCTION THAT WRITES (a statement whose text starts with
//   `insert` · `update` · `delete`).
//   For each of them it counts the writes of that ONE function and
//   it decides whether the writes belong to ONE transaction.
//
// ⭐⭐⭐ THE FOUR VERDICTS
//   ① `none`      the function writes nothing (no impact);
//   ② `single`    the function writes ONE statement (a single
//                  statement is atomic on its own);
//   ③ `atomic`    the function writes TWO statements or more and
//                  every one of them is inside ONE unit of work;
//   ④ `violation` the function writes TWO statements or more and at
//                  least one of them is OUTSIDE any unit of work ⇒
//                  ⇒ a throw between the two statements leaves half
//                  ⇒ the write behind (this is the defect).
//
// ⭐⭐⭐ THE BOUNDARY IS `server/db/unit-of-work.ts`
//   `UnitOfWork.run(pool, tenantId, fn)` opens ONE transaction
//   (`BEGIN` · `COMMIT` · `ROLLBACK`) and carries the tenant
//   context inside it. A write is "inside a unit of work" when:
//   ⭐ (a) the function TAKES a `UnitOfWork` as a parameter ⇒ the
//         parameter IS the transaction handle (the caller opens
//         the transaction and passes it in); or
//   ⭐ (b) the function OPENS a `UnitOfWork.run` itself ⇒ the
//         writes that sit inside the callback of that call are in
//         the transaction of that call; or
//   ⭐ (c) the function is NESTED inside a function that does (a)
//         or (b) ⇒ it inherits the transaction of its parent.
//
// ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT
//   0 = no write path with several statements outside a unit of
//       work · 1 = at least one such path · 2 = a bad call (a path
//       that does not exist).
//
// ⭐⭐⭐ THE LIMIT IS EXPLICIT
//   ⛔ A single `update` that sets four columns IS atomic (one
//      statement is one transaction in PostgreSQL).
//   ⛔ Two `update` statements in a row are NOT atomic (there is a
//      moment between them where the second one can fail).
//   ⛔ The guard counts the STATEMENTS OF ONE FUNCTION. A write
//      that another function performs (a call to a repository) is
//      counted in the repository, not here ⇒ the report names the
//      repository that holds the unit of work.
//
// ⭐⭐⭐ THE GUARD NEVER GUESSES
//   ⛔ It never opens a network, it never opens a database and it
//      NEVER writes a file of the repository (the patch is the
//      supervisor's job).
//   ⭐⭐ Every number it prints comes from a real file of the tree.
// ============================================================

import fs from 'node:fs';
import nodePath from 'node:path';

// ------------------------------------------------------------ the model

/** ⭐⭐ The verdict of one function (the four classes of the task). */
export type AtomicityVerdict = 'none' | 'single' | 'atomic' | 'violation';

/** ⭐⭐ One statement that writes (the text of the statement). */
export interface WriteStatement {
  /** ⭐ The line of the statement (1-based). */
  readonly line: number;
  /** ⭐ The kind of the statement. */
  readonly kind: 'insert' | 'update' | 'delete';
  /** ⭐ The text of the statement on one line. */
  readonly snippet: string;
  /** ⭐ Is the statement inside a unit of work? */
  readonly inUnitOfWork: boolean;
}

/** ⭐⭐ One function that writes. */
export interface FunctionSite {
  /** ⭐ The file, relative to the root that was scanned. */
  readonly file: string;
  /** ⭐ The line of the function (1-based). */
  readonly line: number;
  /** ⭐ The name of the function. */
  readonly function: string;
  /** ⭐ The number of the statements that write inside it. */
  readonly writes: number;
  /** ⭐ The verdict. */
  readonly verdict: AtomicityVerdict;
  /** ⭐ One sentence that says why the verdict is what it is. */
  readonly reason: string;
  /** ⭐ The statements that write, in the order of the file. */
  readonly statements: readonly WriteStatement[];
  /** ⭐ The number of the statements that are OUTSIDE a unit of work. */
  readonly outside: number;
}

/** ⭐⭐ The result of one run of the guard. */
export interface GuardReport {
  /** ⭐ The root that was scanned. */
  readonly root: string;
  /** ⭐ The folders that were scanned. */
  readonly folders: readonly string[];
  /** ⭐ The files that were read. */
  readonly files: number;
  /** ⭐ The functions that were found. */
  readonly functions: number;
  /** ⭐ The statements that write, in the whole tree. */
  readonly writes: number;
  /** ⭐ The sites, sorted by file then line. */
  readonly sites: readonly FunctionSite[];
  /** ⭐ The number of the sites per verdict. */
  readonly byVerdict: Readonly<Record<AtomicityVerdict, number>>;
  /** ⭐ The number of the paths that write several statements outside a unit of work. */
  readonly violations: number;
  /** ⭐⭐ The SQL that the modules hold as DATA (no function runs it where it stands). */
  readonly held: readonly HeldStatement[];
}

// ------------------------------------------------------------ the tokens

/** ⭐⭐ The kind of a token of the file. */
type TokenType = 'name' | 'num' | 'str' | 'tmpl' | 'punct';

/** ⭐⭐ One token of the file (the strings and the templates stay whole). */
interface Token {
  readonly type: TokenType;
  readonly value: string;
  readonly start: number;
  readonly end: number;
}

/** ⭐⭐ The words after which a slash starts a regular expression. */
const KEYWORDS_BEFORE_REGEX: ReadonlySet<string> = new Set([
  'return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void',
  'await', 'do', 'else', 'case', 'yield', 'throw',
]);

/**
 * ⭐⭐⭐ THE TOKENIZER OF THE GUARD
 *   It is local to this file on purpose: the guard of the atomicity
 *   must run ALONE (on a scratch tree, on a copy of the repository,
 *   or inside another project) without borrowing a file of another
 *   task. It cuts a file into tokens: the comments disappear, the
 *   strings and the templates stay whole (the text of a statement is
 *   read from them), and the positions of every token are exact
 *   (a line is a line of the real file).
 */
export function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;
  let previous: Token | null = null;

  const push = (type: TokenType, value: string, start: number, end: number): void => {
    const token: Token = { type, value, start, end };
    tokens.push(token);
    previous = token;
  };

  const regexAllowed = (): boolean => {
    if (previous === null) return true;
    if (previous.type === 'num' || previous.type === 'str' || previous.type === 'tmpl') return false;
    if (previous.type === 'name') return KEYWORDS_BEFORE_REGEX.has(previous.value);
    if (previous.type === 'punct') return previous.value !== ')' && previous.value !== ']';
    return true;
  };

  while (index < text.length) {
    const char = text[index]!;

    // ⭐ a line comment
    if (char === '/' && text[index + 1] === '/') {
      const end = text.indexOf('\n', index);
      index = end < 0 ? text.length : end;
      continue;
    }
    // ⭐ a block comment
    if (char === '/' && text[index + 1] === '*') {
      const end = text.indexOf('*/', index + 2);
      index = end < 0 ? text.length : end + 2;
      continue;
    }
    // ⭐ a white space
    if (/\s/.test(char)) {
      index += 1;
      continue;
    }
    // ⭐ a string
    if (char === "'" || char === '"') {
      const start = index;
      index += 1;
      let value = '';
      while (index < text.length) {
        const current = text[index]!;
        if (current === '\\') {
          value += text[index + 1] ?? '';
          index += 2;
          continue;
        }
        if (current === char) {
          index += 1;
          break;
        }
        value += current;
        index += 1;
      }
      push('str', value, start, index);
      continue;
    }
    // ⭐ a template
    if (char === '`') {
      const start = index;
      index += 1;
      while (index < text.length) {
        const current = text[index]!;
        if (current === '\\') {
          index += 2;
          continue;
        }
        if (current === '$' && text[index + 1] === '{') {
          index = skipHole(text, index + 2);
          continue;
        }
        if (current === '`') {
          index += 1;
          break;
        }
        index += 1;
      }
      push('tmpl', text.slice(start + 1, Math.max(start + 1, index - 1)), start, index);
      continue;
    }
    // ⭐ a regular expression
    if (char === '/' && regexAllowed()) {
      const start = index;
      index += 1;
      let inClass = false;
      while (index < text.length) {
        const current = text[index]!;
        if (current === '\\') {
          index += 2;
          continue;
        }
        if (current === '[') inClass = true;
        else if (current === ']') inClass = false;
        else if (current === '/' && !inClass) {
          index += 1;
          break;
        } else if (current === '\n') {
          break;
        }
        index += 1;
      }
      while (index < text.length && /[a-z]/.test(text[index]!)) index += 1;
      push('punct', text.slice(start, index), start, index);
      continue;
    }
    // ⭐ a number
    if (/[0-9]/.test(char)) {
      const start = index;
      while (index < text.length && /[0-9a-fA-FxXoObBeE._]/.test(text[index]!)) index += 1;
      push('num', text.slice(start, index), start, index);
      continue;
    }
    // ⭐ a name
    if (/[A-Za-z_$#]/.test(char)) {
      const start = index;
      while (index < text.length && /[A-Za-z0-9_$#]/.test(text[index]!)) index += 1;
      push('name', text.slice(start, index), start, index);
      continue;
    }
    // ⭐ a punctuation
    const three = text.slice(index, index + 3);
    const two = text.slice(index, index + 2);
    if (['===', '!==', '**=', '...'].includes(three)) {
      push('punct', three, index, index + 3);
      index += 3;
      continue;
    }
    if (
      [
        '==', '!=', '<=', '>=', '&&', '||', '??', '+=', '-=', '*=', '/=', '%=',
        '=>', '?.', '++', '--', '**', '>>', '<<',
      ].includes(two)
    ) {
      push('punct', two, index, index + 2);
      index += 2;
      continue;
    }
    push('punct', char, index, index + 1);
    index += 1;
  }
  return tokens;
}

/**
 * ⭐⭐ The end of a hole of a template (`${ … }`) ⇒ the index after its `}`.
 *   The hole may hold a string or a template of its own ⇒ the scan
 *   walks into them instead of stopping at their first bracket.
 */
function skipHole(text: string, from: number): number {
  let index = from;
  let depth = 1;
  while (index < text.length) {
    const current = text[index]!;
    if (current === '\\') {
      index += 2;
      continue;
    }
    if (current === '{') {
      depth += 1;
      index += 1;
      continue;
    }
    if (current === '}') {
      depth -= 1;
      index += 1;
      if (depth === 0) return index;
      continue;
    }
    if (current === "'" || current === '"') {
      index += 1;
      while (index < text.length) {
        const inner = text[index]!;
        if (inner === '\\') {
          index += 2;
          continue;
        }
        if (inner === current) {
          index += 1;
          break;
        }
        index += 1;
      }
      continue;
    }
    if (current === '`') {
      index += 1;
      while (index < text.length) {
        const inner = text[index]!;
        if (inner === '\\') {
          index += 2;
          continue;
        }
        if (inner === '$' && text[index + 1] === '{') {
          index = skipHole(text, index + 2);
          continue;
        }
        if (inner === '`') {
          index += 1;
          break;
        }
        index += 1;
      }
      continue;
    }
    index += 1;
  }
  return index;
}

/** ⭐⭐ The words that open a control block and NOT a function. */
const CONTROL_WORDS: ReadonlySet<string> = new Set([
  'if', 'for', 'while', 'switch', 'catch', 'do', 'else', 'try', 'finally',
  'function', 'class', 'const', 'let', 'var', 'return', 'typeof', 'new',
  'await', 'case', 'default', 'in', 'of', 'yield', 'throw', 'delete',
  'void', 'instanceof', 'import', 'export', 'extends', 'super', 'this',
  'async', 'satisfies',
]);

/** ⭐⭐ The name of the class that opens a transaction. */
export const UOW_CLASS = 'UnitOfWork';

/** ⭐⭐ The names of the static methods that open a transaction. */
export const UOW_METHODS: ReadonlySet<string> = new Set(['run', 'runAsOwner']);

// ------------------------------------------------------------ the helpers

/** ⭐⭐ The line of an offset (1-based). */
export function lineOf(text: string, offset: number): number {
  let line = 1;
  for (let index = 0; index < offset && index < text.length; index += 1) {
    if (text[index] === '\n') line += 1;
  }
  return line;
}

/** ⭐⭐ One line of a text (the white spaces become one space). */
export function oneLine(text: string, limit = 96): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length <= limit ? flat : `${flat.slice(0, limit - 1)}…`;
}

/** ⭐⭐ The pair of every bracket of a file (`(` ⇄ `)`, `[` ⇄ `]`, `{` ⇄ `}`). */
function matchBrackets(tokens: readonly Token[]): Map<number, number> {
  const pairs = new Map<number, number>();
  const stack: number[] = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]!;
    if (token.type !== 'punct') continue;
    if (token.value === '(' || token.value === '[' || token.value === '{') {
      stack.push(index);
      continue;
    }
    if (token.value === ')' || token.value === ']' || token.value === '}') {
      const open = stack.pop();
      if (open === undefined) continue;
      pairs.set(open, index);
      pairs.set(index, open);
    }
  }
  return pairs;
}

/** ⭐⭐ Is the text a statement that writes? */
export function writeKindOf(sql: string): 'insert' | 'update' | 'delete' | null {
  const text = sql.trim();
  if (text.length === 0) return null;
  if (/^insert\s+into\b/i.test(text)) return 'insert';
  if (/^update\s+[A-Za-z_"`][A-Za-z0-9_."]*\s+set\b/i.test(text)) return 'update';
  if (/^delete\s+from\b/i.test(text)) return 'delete';
  // ⭐ A common table expression that writes (`with x as (…) insert …`).
  const cte = /^\s*with\b[\s\S]*?\b(insert\s+into|update\s+[A-Za-z_][A-Za-z0-9_.]*\s+set|delete\s+from)\b/i.exec(text);
  if (cte === null) return null;
  const rest = text.slice(cte.index);
  if (/^insert\s+into\b/i.test(rest)) return 'insert';
  if (/^update\s+[A-Za-z_][A-Za-z0-9_.]*\s+set\b/i.test(rest)) return 'update';
  return 'delete';
}

// ------------------------------------------------------------ the scopes

interface FnScope {
  readonly id: number;
  readonly name: string;
  readonly kind: 'function' | 'method' | 'arrow';
  readonly paramOpen: number | null;
  readonly paramClose: number | null;
  readonly bodyStart: number;
  readonly bodyEnd: number;
  parent: FnScope | null;
}

/** ⭐⭐ The `{` that opens the body of a function, after its `)`. */
function bodyOpenAfter(tokens: readonly Token[], closeIndex: number): number | null {
  let index = closeIndex + 1;
  const first = tokens[index];
  if (first === undefined) return null;
  if (first.type === 'punct' && first.value === ':') {
    // ⭐ The type of the return comes before the body: it is skipped.
    index += 1;
    let depth = 0;
    let previousValue = ':';
    while (index < tokens.length) {
      const token = tokens[index]!;
      if (token.type === 'punct') {
        if (['<', '[', '('].includes(token.value)) {
          depth += 1;
          previousValue = token.value;
          index += 1;
          continue;
        }
        if (['>', ']', ')'].includes(token.value)) {
          depth -= 1;
          previousValue = token.value;
          index += 1;
          continue;
        }
        if (token.value === '{') {
          // ⭐⭐ A `{` at the first level is the body of the function ⇔
          //   ⇔ unless the type is an object type (`): { a: string } {`)
          //   ⇔ ⇔ and then it opens a bracket of the type.
          const inType = [':', '|', '&', ',', '=>', '<', '('].includes(previousValue);
          if (depth <= 0 && !inType) return index;
          depth += 1;
          previousValue = token.value;
          index += 1;
          continue;
        }
        if (['}', ')'].includes(token.value)) {
          depth -= 1;
          previousValue = token.value;
          index += 1;
          continue;
        }
        if (depth <= 0) {
          if (['=', ';', ',', '=>'].includes(token.value)) return null;
        }
        previousValue = token.value;
        index += 1;
        continue;
      }
      if (token.type === 'name' || token.type === 'str' || token.type === 'num') {
        previousValue = token.type;
        index += 1;
        continue;
      }
      return null;
    }
    return null;
  }
  if (first.type === 'punct' && first.value === '{') return index;
  return null;
}

/** ⭐⭐ The `(` of the parameters of an arrow function (the one before the `=>`). */
function paramOpenBefore(tokens: readonly Token[], arrowIndex: number): number | null {
  let depth = 0;
  for (let index = arrowIndex - 1; index >= 0; index -= 1) {
    const token = tokens[index]!;
    if (token.type !== 'punct') continue;
    if (token.value === ')' || token.value === ']' || token.value === '}') {
      depth += 1;
      continue;
    }
    if (token.value === '(' || token.value === '[' || token.value === '{') {
      if (depth === 0) return token.value === '(' ? index : null;
      depth -= 1;
    }
  }
  return null;
}

/** ⭐⭐ The name that a value is given (`const fn = …` ⇒ `fn`). */
function assignedNameBefore(tokens: readonly Token[], fromIndex: number): string | null {
  for (let index = fromIndex - 1; index >= 0; index -= 1) {
    const token = tokens[index]!;
    if (token.type === 'punct' && [';', '{', '}', ')', '(', '[', ','].includes(token.value)) break;
    if (token.type === 'punct' && token.value === '=') {
      const name = tokens[index - 1];
      if (name !== undefined && name.type === 'name' && !['const', 'let', 'var', 'return', 'await', 'async'].includes(name.value)) {
        return name.value;
      }
      break;
    }
  }
  return null;
}

// ------------------------------------------------------------ the file

/** ⭐⭐ One file of the tree, read and cut into scopes. */
interface FileScan {
  readonly file: string;
  readonly text: string;
  readonly tokens: readonly Token[];
  readonly pairs: Map<number, number>;
  readonly scopes: readonly FnScope[];
  readonly uowNames: ReadonlySet<string>;
  readonly writes: readonly { offset: number; kind: 'insert' | 'update' | 'delete'; sql: string }[];
}

/** ⭐⭐ The local names of the class `UnitOfWork` inside a file. */
export function uowNamesOf(text: string): Set<string> {
  const names = new Set<string>([UOW_CLASS]);
  const pattern = /import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+['"][^'"]+['"]/gs;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    for (const spec of match[1]!.split(',')) {
      const parts = spec.trim().split(/\s+as\s+/);
      const original = parts[0]!.trim();
      if (original !== UOW_CLASS) continue;
      const alias = parts[1]?.trim();
      names.add(alias !== undefined && alias.length > 0 ? alias : UOW_CLASS);
    }
  }
  return names;
}

/** ⭐⭐ Cut the scopes of a text (the functions and the methods). */
function cutScopes(tokens: readonly Token[], pairs: Map<number, number>): FnScope[] {
  const scopes: FnScope[] = [];
  let counter = 0;
  const push = (scope: Omit<FnScope, 'id' | 'parent'>): void => {
    counter += 1;
    scopes.push({ ...scope, id: counter, parent: null });
  };
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]!;

    // ① a declared function (`function name(…) {`)
    if (token.type === 'name' && token.value === 'function') {
      let cursor = index + 1;
      if (tokens[cursor]?.type === 'punct' && tokens[cursor]!.value === '*') cursor += 1;
      const nameToken = tokens[cursor];
      const name = nameToken !== undefined && nameToken.type === 'name' ? nameToken.value : '<anonymous>';
      if (tokens[cursor + 1]?.type === 'punct' && tokens[cursor + 1]!.value === '(') {
        cursor += 1;
      } else {
        // ⭐ `function <T>(…)` ⇒ the generics come between the name and the `(`.
        while (cursor < tokens.length && !(tokens[cursor]!.type === 'punct' && tokens[cursor]!.value === '(')) cursor += 1;
      }
      const open = cursor;
      const close = pairs.get(open);
      if (close === undefined) continue;
      const bodyIndex = bodyOpenAfter(tokens, close);
      if (bodyIndex === undefined) continue;
      const bodyClose = pairs.get(bodyIndex);
      if (bodyClose === undefined) continue;
      push({
        name,
        kind: 'function',
        paramOpen: open,
        paramClose: close,
        bodyStart: tokens[bodyIndex]!.start,
        bodyEnd: tokens[bodyClose]!.end,
      });
      continue;
    }

    // ② an arrow function (`… ⇒ {`)
    if (token.type === 'punct' && token.value === '=>') {
      const next = tokens[index + 1];
      if (next === undefined || next.type !== 'punct' || next.value !== '{') continue;
      const bodyIndex = index + 1;
      const bodyClose = pairs.get(bodyIndex);
      if (bodyClose === undefined) continue;
      const open = paramOpenBefore(tokens, index);
      const close = open !== null ? pairs.get(open) : undefined;
      const assigned = open !== null ? assignedNameBefore(tokens, open) : assignedNameBefore(tokens, index);
      push({
        name: assigned ?? '<arrow>',
        kind: 'arrow',
        paramOpen: open,
        paramClose: close ?? null,
        bodyStart: tokens[bodyIndex]!.start,
        bodyEnd: tokens[bodyClose]!.end,
      });
      continue;
    }

    // ③ a method (`name(…) {` and `async name(…) {`)
    if (token.type === 'name' && !CONTROL_WORDS.has(token.value)) {
      const open = index + 1;
      if (tokens[open]?.type !== 'punct' || tokens[open]!.value !== '(') continue;
      const close = pairs.get(open);
      if (close === undefined) continue;
      const bodyIndex = bodyOpenAfter(tokens, close);
      if (bodyIndex === undefined) continue;
      const bodyClose = pairs.get(bodyIndex);
      if (bodyClose === undefined) continue;
      push({
        name: token.value,
        kind: 'method',
        paramOpen: open,
        paramClose: close,
        bodyStart: tokens[bodyIndex]!.start,
        bodyEnd: tokens[bodyClose]!.end,
      });
    }
  }

  // ⭐ The scopes are sorted by their body, so a parent is always before its child.
  scopes.sort((left, right) => left.bodyStart - right.bodyStart || right.bodyEnd - left.bodyEnd);
  const stack: FnScope[] = [];
  for (const scope of scopes) {
    while (stack.length > 0 && stack[stack.length - 1]!.bodyEnd <= scope.bodyStart) stack.pop();
    scope.parent = stack.length > 0 ? stack[stack.length - 1]! : null;
    stack.push(scope);
  }
  return scopes;
}

/** ⭐⭐ Read a text and cut it into scopes and writes. */
function scanSource(text: string, file: string): FileScan {
  const tokens = tokenize(text);
  const pairs = matchBrackets(tokens);
  const scopes = cutScopes(tokens, pairs);
  const writes: { offset: number; kind: 'insert' | 'update' | 'delete'; sql: string }[] = [];
  for (const token of tokens) {
    if (token.type !== 'str' && token.type !== 'tmpl') continue;
    const kind = writeKindOf(token.value);
    if (kind === null) continue;
    writes.push({ offset: token.start, kind, sql: token.value });
  }
  return { file, text, tokens, pairs, scopes, uowNames: uowNamesOf(text), writes };
}

// ------------------------------------------------------------ the proof

/** ⭐⭐ The parameters of a scope, split at the commas of the first level. */
function paramsOf(scan: FileScan, scope: FnScope): string[] {
  if (scope.paramOpen === null || scope.paramClose === null) return [];
  const parts: string[] = [];
  let depth = 0;
  let start = scope.paramOpen + 1;
  for (let index = scope.paramOpen + 1; index < scope.paramClose; index += 1) {
    const token = scan.tokens[index]!;
    if (token.type !== 'punct') continue;
    if (['(', '[', '{'].includes(token.value)) depth += 1;
    else if ([')', ']', '}'].includes(token.value)) depth -= 1;
    else if (token.value === ',' && depth === 0) {
      parts.push(scan.text.slice(scan.tokens[start]!.start, token.start));
      start = index + 1;
    }
  }
  const last = scan.text.slice(scan.tokens[start]!.start, scan.tokens[scope.paramClose]!.start);
  if (last.trim().length > 0) parts.push(last);
  return parts;
}

/** ⭐⭐ The type of a parameter (the part after the `:` and before the `=`). */
function typeOfParameter(raw: string): string {
  const withoutDefault = raw.split('=')[0] ?? '';
  const colon = withoutDefault.indexOf(':');
  if (colon < 0) return withoutDefault.trim();
  return withoutDefault.slice(colon + 1).trim();
}

/** ⭐⭐ Does the scope take a unit of work as a parameter? */
export function takesUowParam(scan: FileScan, scope: FnScope): boolean {
  for (const raw of paramsOf(scan, scope)) {
    const type = typeOfParameter(raw);
    if (type.length === 0) continue;
    for (const name of scan.uowNames) {
      if (new RegExp(`\\b${name}\\b`).test(type)) return true;
    }
  }
  return false;
}

/** ⭐⭐ The calls that open a transaction inside a scope (`UnitOfWork.run(…)`). */
function uowCallsOf(scan: FileScan, scope: FnScope): { open: number; close: number }[] {
  const calls: { open: number; close: number }[] = [];
  for (let index = 0; index < scan.tokens.length; index += 1) {
    const token = scan.tokens[index]!;
    if (token.type !== 'name' || !scan.uowNames.has(token.value)) continue;
    if (scan.tokens[index + 1]?.value !== '.') continue;
    const method = scan.tokens[index + 2];
    if (method === undefined || method.type !== 'name' || !UOW_METHODS.has(method.value)) continue;
    const open = index + 3;
    if (scan.tokens[open]?.value !== '(') continue;
    const close = scan.pairs.get(open);
    if (close === undefined) continue;
    calls.push({ open, close });
  }
  return calls.filter(
    (call) => scan.tokens[call.open]!.start >= scope.bodyStart && scan.tokens[call.close]!.end <= scope.bodyEnd,
  );
}

/** ⭐⭐ The body of the callback of a call that opens a transaction. */
function uowBodyRanges(scan: FileScan, scope: FnScope): { start: number; end: number }[] {
  const ranges: { start: number; end: number }[] = [];
  for (const call of uowCallsOf(scan, scope)) {
    const from = scan.tokens[call.open]!.end;
    const to = scan.tokens[call.close]!.start;
    for (const inner of scan.scopes) {
      if (inner.id === scope.id) continue;
      if (inner.bodyStart >= from && inner.bodyEnd <= to) {
        ranges.push({ start: inner.bodyStart, end: inner.bodyEnd });
      }
    }
  }
  return ranges;
}

/** ⭐⭐ The ranges of a scope that are inside a unit of work. */
function coverageOf(
  scan: FileScan,
  scope: FnScope,
  cache: Map<number, { start: number; end: number }[]>,
): { start: number; end: number }[] {
  const cached = cache.get(scope.id);
  if (cached !== undefined) return cached;
  const ranges: { start: number; end: number }[] = [];
  if (takesUowParam(scan, scope)) {
    ranges.push({ start: scope.bodyStart, end: scope.bodyEnd });
  } else {
    ranges.push(...uowBodyRanges(scan, scope));
  }
  if (scope.parent !== null) ranges.push(...coverageOf(scan, scope.parent, cache));
  cache.set(scope.id, ranges);
  return ranges;
}

/** ⭐⭐ The scope that holds an offset (the innermost one). */
function scopeAt(scopes: readonly FnScope[], offset: number): FnScope | null {
  let found: FnScope | null = null;
  for (const scope of scopes) {
    if (scope.bodyStart <= offset && offset <= scope.bodyEnd) {
      if (found === null || scope.bodyStart >= found.bodyStart) found = scope;
    }
  }
  return found;
}

/**
 * ⭐⭐⭐ THE NAME THAT THE READER SEES
 *   A callback that the code does not name (`async (uow) => { … }`) is
 *   shown with the name of the function that holds it ⇒ ⇒ ⇒ the table
 *   of the report points at a place a human can open.
 */
function displayNameOf(scope: FnScope | null): string {
  if (scope === null) return '<module>';
  if (scope.name !== '<arrow>') return scope.name;
  let parent = scope.parent;
  while (parent !== null && parent.name === '<arrow>') parent = parent.parent;
  return parent === null ? '<callback>' : `${parent.name} › <callback>`;
}

// ------------------------------------------------------------ the sites

/** ⭐⭐ The verdict of one function. */
function decide(writes: number, outside: number): AtomicityVerdict {
  if (writes === 0) return 'none';
  if (writes === 1) return 'single';
  if (outside === 0) return 'atomic';
  return 'violation';
}

/** ⭐⭐ The reason of one verdict. */
function reasonOf(verdict: AtomicityVerdict, writes: number, outside: number, scope: FnScope | null, scan: FileScan): string {
  if (verdict === 'none') return 'the function writes nothing.';
  if (verdict === 'single') {
    return outside === 0
      ? 'one statement ⇒ one transaction in PostgreSQL ⇒ atomic on its own.'
      : 'one statement ⇒ atomic on its own (it is not in a unit of work, and it does not need to be).';
  }
  if (verdict === 'atomic') {
    if (scope !== null && takesUowParam(scan, scope)) {
      return `it takes a unit of work as a parameter ⇒ all ${writes} statements share the transaction of the caller.`;
    }
    if (scope !== null && uowBodyRanges(scan, scope).length > 0) {
      return `it opens a unit of work ⇒ all ${writes} statements are inside the callback of that transaction.`;
    }
    return `it is nested in a function that holds a unit of work ⇒ all ${writes} statements share that transaction.`;
  }
  return `${outside} of the ${writes} statements are outside any unit of work ⇒ a throw between them leaves half of the write behind.`;
}

/** ⭐⭐⭐ A SQL statement that the module holds as DATA (no function runs it where it stands). */
export interface HeldStatement {
  /** ⭐ The file that holds it. */
  readonly file: string;
  /** ⭐ The line of the statement. */
  readonly line: number;
  /** ⭐ The kind of the statement. */
  readonly kind: 'insert' | 'update' | 'delete';
  /** ⭐ The first line of the statement. */
  readonly snippet: string;
}

/** ⭐⭐ The sites of the functions that write inside one file. */
function sitesOf(scan: FileScan): FunctionSite[] {
  const cache = new Map<number, { start: number; end: number }[]>();
  const grouped = new Map<FnScope | null, { offset: number; kind: 'insert' | 'update' | 'delete'; sql: string }[]>();
  for (const write of scan.writes) {
    const scope = scopeAt(scan.scopes, write.offset);
    const bucket = grouped.get(scope ?? null);
    if (bucket === undefined) grouped.set(scope ?? null, [write]);
    else bucket.push(write);
  }
  const sites: FunctionSite[] = [];
  for (const [scope, group] of grouped) {
    if (scope === null) {
      // ⭐⭐⭐ THE SQL THAT THE MODULE HOLDS AS DATA (the defect of the
      // ⭐⭐⭐ guard that the wave six found on the tree of the repository):
      // ⭐⭐⭐ a statement that NO function holds cannot be a write path
      // ⭐⭐⭐ ⇒ ⇒ ⇒ it is data ⇒ ⇒ ⇒ and it is reported, not hidden.
      continue;
    }
    const coverage = coverageOf(scan, scope, cache);
    const statements: WriteStatement[] = group.map((write) => ({
      line: lineOf(scan.text, write.offset),
      kind: write.kind,
      snippet: oneLine(write.sql),
      inUnitOfWork: coverage.some((range) => range.start <= write.offset && write.offset <= range.end),
    }));
    const outside = statements.filter((statement) => !statement.inUnitOfWork).length;
    const verdict = decide(statements.length, outside);
    sites.push({
      file: scan.file,
      line: scope === null ? 1 : lineOf(scan.text, scope.bodyStart),
      function: displayNameOf(scope),
      writes: statements.length,
      verdict,
      reason: reasonOf(verdict, statements.length, outside, scope, scan),
      statements,
      outside,
    });
  }
  sites.sort((left, right) => left.line - right.line || left.function.localeCompare(right.function));
  return sites;
}

/** ⭐⭐⭐ The SQL that the module holds as DATA (no function runs it where it stands). */
export function heldOf(scan: FileScan): HeldStatement[] {
  const held: HeldStatement[] = [];
  for (const write of scan.writes) {
    if (scopeAt(scan.scopes, write.offset) !== null) continue;
    held.push({
      file: scan.file,
      line: lineOf(scan.text, write.offset),
      kind: write.kind,
      snippet: oneLine(write.sql),
    });
  }
  held.sort((left, right) => left.line - right.line || left.snippet.localeCompare(right.snippet));
  return held;
}

// ------------------------------------------------------------ the scan

/** ⭐⭐ The folders that the guard reads. */
export const SCANNED_FOLDERS: readonly string[] = Object.freeze(['server', 'src']);

/** ⭐⭐ The files of a folder (the `.ts` files only). */
export function filesOf(root: string, folders: readonly string[]): string[] {
  const files: string[] = [];
  for (const folder of folders) {
    const base = nodePath.join(root, folder);
    if (!fs.existsSync(base)) continue;
    const walk = (directory: string): void => {
      for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
        const absolute = nodePath.join(directory, entry.name);
        if (entry.isDirectory()) {
          if (entry.name === 'node_modules' || entry.name === 'migrations') continue;
          walk(absolute);
          continue;
        }
        if (entry.isFile() && entry.name.endsWith('.ts')) files.push(absolute);
      }
    };
    walk(base);
  }
  return files.sort();
}

/** ⭐⭐ Scan one text and return the sites of the functions that write. */
export function scanText(text: string, file: string): FunctionSite[] {
  return sitesOf(scanSource(text, file));
}

/** ⭐⭐ Scan a root and return the report. */
export function scanRoot(root: string, folders: readonly string[] = SCANNED_FOLDERS): GuardReport {
  const scans: FileScan[] = [];
  for (const absolute of filesOf(root, folders)) {
    const relative = nodePath.relative(root, absolute).split(nodePath.sep).join('/');
    const text = fs.readFileSync(absolute, 'utf8');
    scans.push(scanSource(text, relative));
  }

  const sites: FunctionSite[] = [];
  const held: HeldStatement[] = [];
  let functions = 0;
  let writes = 0;
  for (const scan of scans) {
    functions += scan.scopes.length;
    const part = heldOf(scan);
    held.push(...part);
    // ⭐⭐⭐ `writes` counts the statements that a FUNCTION runs ⇒ ⇒ ⇒
    // ⭐⭐⭐ and the SQL that the modules hold as data is counted apart.
    writes += scan.writes.length - part.length;
    sites.push(...sitesOf(scan));
  }

  sites.sort((left, right) =>
    left.file.localeCompare(right.file) || left.line - right.line || left.function.localeCompare(right.function),
  );

  const byVerdict: Record<AtomicityVerdict, number> = { none: 0, single: 0, atomic: 0, violation: 0 };
  for (const site of sites) byVerdict[site.verdict] += 1;

  return {
    root,
    folders: [...folders],
    files: scans.length,
    functions,
    writes,
    sites,
    byVerdict,
    violations: byVerdict.violation,
    held,
  };
}

/** ⭐⭐ The report as text (one line per function that writes). */
export function formatReport(report: GuardReport): string {
  const lines: string[] = [];
  lines.push(
    `atomicity-guard · ${report.files} files · ${report.functions} functions · ${report.writes} writes` +
      (report.held.length > 0 ? ` (+${report.held.length} held as data)` : ''),
  );
  lines.push(
    `single ${report.byVerdict.single} · atomic ${report.byVerdict.atomic} · violation ${report.byVerdict.violation}`,
  );
  if (report.held.length > 0) {
    lines.push('');
    lines.push(
      `the SQL that the modules hold as DATA (${report.held.length}) — it is not a write path, and the guard cannot follow it into the function that runs it:`,
    );
    for (const item of report.held) {
      lines.push(`  ${item.file}:${item.line}  ${item.kind}  ${item.snippet}`);
    }
  }
  for (const site of report.sites) {
    lines.push('');
    lines.push(`${site.file}:${site.line}  ${site.function}  writes=${site.writes}  ${site.verdict.toUpperCase()}`);
    lines.push(`  ${site.reason}`);
    for (const statement of site.statements) {
      lines.push(
        `  line ${statement.line}  ${statement.kind}  ${statement.inUnitOfWork ? 'in-unit-of-work' : 'OUTSIDE'}  ${statement.snippet}`,
      );
    }
  }
  return lines.join('\n');
}

// ------------------------------------------------------------ the plan

/** ⭐⭐ The public shape of one scope of a file (the plan tool reads it). */
export interface FunctionScopeInfo {
  /** ⭐ The name of the function. */
  readonly name: string;
  /** ⭐ The line of the function (1-based). */
  readonly line: number;
  /** ⭐ The first offset of the body. */
  readonly start: number;
  /** ⭐ The last offset of the body. */
  readonly end: number;
  /** ⭐ The number of the statements that write inside it. */
  readonly writes: number;
}

/**
 * ⭐⭐⭐ THE SCOPES OF A TEXT
 *   The plan tool needs to know where a function ends and where the
 *   callback of a transaction begins ⇒ ⇒ ⇒ the two are exported
 *   ⇒ ⇒ ⇒ and there is ONE implementation of the analysis.
 *   ⭐⭐ The count of the writes of a scope INCLUDES the writes of
 *   ⭐⭐ the scopes that are nested in it ⇒ ⇒ ⇒ a method that writes
 *   ⭐⭐ through a callback of a transaction really holds a write.
 */
export function scopesOf(text: string): FunctionScopeInfo[] {
  const scan = scanSource(text, 'text.ts');
  return scan.scopes.map((scope) => ({
    name: scope.name,
    line: lineOf(scan.text, scope.bodyStart),
    start: scope.bodyStart,
    end: scope.bodyEnd,
    writes: scan.writes.filter((write) => scope.bodyStart <= write.offset && write.offset <= scope.bodyEnd).length,
  }));
}

/**
 * ⭐⭐⭐ THE BODIES OF THE CALLBACKS OF THE TRANSACTIONS
 *   Every write that sits inside one of these ranges belongs to the
 *   transaction of that call ⇒ ⇒ ⇒ a write that sits OUTSIDE of all
 *   of them is a write of its own transaction.
 */
export function uowCallbackRanges(text: string): { start: number; end: number }[] {
  const scan = scanSource(text, 'text.ts');
  const ranges: { start: number; end: number }[] = [];
  for (const scope of scan.scopes) {
    ranges.push(...uowBodyRanges(scan, scope));
  }
  return ranges;
}

// ------------------------------------------------------------ the command

/**
 * ⭐⭐ Is this file the one that was asked for on the command line?
 *   The two paths are compared AFTER their real path ⇒ ⇒ ⇒ the guard
 *   answers the same when the tool is called through a symbolic link
 *   (the workspace of a sandbox is one) ⇒ ⇒ ⇒ and when it is called
 *   with its own path.
 */
export function isMainModule(): boolean {
  const entry = process.argv[1];
  if (entry === undefined) return false;
  try {
    return fs.realpathSync(entry) === fs.realpathSync(import.meta.filename);
  } catch {
    return false;
  }
}

/** ⭐⭐ Run the guard as a command and return the exit code. */
export function runGuard(argv: readonly string[]): number {
  let root = process.cwd();
  let json = false;
  let folders: string[] = [...SCANNED_FOLDERS];
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]!;
    if (argument === '--json') {
      json = true;
      continue;
    }
    if (argument === '--help' || argument === '-h') {
      process.stdout.write('usage: atomicity-guard [--json] [--root <dir>] [--folders a,b]\n');
      return 0;
    }
    if (argument === '--root') {
      const value = argv[index + 1];
      if (value === undefined) {
        process.stderr.write('atomicity-guard: --root needs a directory\n');
        return 2;
      }
      root = nodePath.resolve(process.cwd(), value);
      index += 1;
      continue;
    }
    if (argument === '--folders') {
      const value = argv[index + 1];
      if (value === undefined) {
        process.stderr.write('atomicity-guard: --folders needs a list\n');
        return 2;
      }
      folders = value.split(',').map((item) => item.trim()).filter((item) => item.length > 0);
      index += 1;
      continue;
    }
    process.stderr.write(`atomicity-guard: unknown argument \`${argument}\`\n`);
    return 2;
  }
  if (!fs.existsSync(root)) {
    process.stderr.write(`atomicity-guard: the path \`${root}\` does not exist\n`);
    return 2;
  }
  const report = scanRoot(root, folders);
  if (json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    process.stdout.write(`${formatReport(report)}\n`);
  }
  return report.violations > 0 ? 1 : 0;
}

if (isMainModule()) {
  // ⭐ The code is set and not `process.exit` ⇒ the output is never cut.
  process.exitCode = runGuard(process.argv.slice(2));
}
