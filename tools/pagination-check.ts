// ============================================================
// WASL AI — wave 9 / w9-5 — the contract of the pagination
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE DOES
//   It reads every `.ts` file of `server/` and of `src/` and it finds
//   EVERY PLACE THAT ANSWERS WITH A LIST. For each one it answers
//   TWO questions:
//   ⭐⭐⭐ IS THE LIST CAPPED BY A CEILING THAT THE CLIENT CANNOT PASS?
//   ⭐⭐⭐ IS THE ORDER OF THE LIST FIXED (a tiebreaker that does not move)?
//
// ⭐⭐⭐ THE FOUR VERDICTS
//   ① `bounded-ordered`   the list has a ceiling ≤ MAX_LIMIT and its
//                         order ends with a tiebreaker that the schema
//                         proves unique;
//   ② `bounded-unordered` the list has a ceiling ≤ MAX_LIMIT but its
//                         order is missing or its tiebreaker is not
//                         proved ⇒ a row may repeat or vanish
//                         between two pages;
//   ③ `unbounded`         the list has NO ceiling that the tool can
//                         read ⇒ the client may ask for everything;
//   ④ `unanalysable`      the text does not allow an answer ⇒ the
//                         site is SHOWN, never dropped from the report.
//
// ⭐⭐⭐ THE TWO FAMILIES OF LIST
//   ① `sql`    a statement of SQL that is run through `query(…)`;
//   ② `memory` a list that the core cuts in memory (a `slice(…)` that
//              takes a `limit`) ⇒ and the ceiling of the memory
//              family comes from the same reading of the code.
//
// ⭐⭐⭐ THE CEILING IS A CONSTANT OF THIS FILE
//   ⛔ `MAX_LIMIT` is written here ⇒ and it comes neither from a
//      free text, nor from a flag of the command line, nor from the
//      tree that is read ⇒ and a list whose ceiling is above it
//      is reported.
//
// ⭐⭐⭐ THE PROOF OF THE ORDER
//   The tool reads the migrations of `server/db/migrations/` ⇒ and
//   it knows the key of every table ⇒ and the isolation of every
//   table (the policy of the row level security pins the tenant of
//   every visible row) ⇒ and the last term of the `order by` is
//   proved unique when the key of the table is inside that term and
//   inside the column that the isolation pins.
//
// ⭐⭐⭐ THE LIMIT OF THE TOOL
//   ⛔ The tool reads the TEXT of the tree ⇒ and it does not run
//      the code ⇒ and a ceiling that the code builds through a
//      function that the file does not define is `unanalysable`;
//   ⛔ The tool does not follow the control flow between the branches
//      ⇒ and a ceiling that depends on a branch is the union of
//      the branches;
//   ⛔ The tiebreaker of a list of the memory is read from the
//      comparator ⇒ and the keys of the schema do not apply to
//      the rows of the memory ⇒ and the tool says which proof it
//      used in every line of its report.
//
// ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT
//   0 = every list of the tree is capped and ordered
//   1 = at least one list is reported
//   2 = a bad call (a path that does not exist, a bad argument)
//
// ⛔ It never opens a network, it never opens a database and it NEVER
//    writes a file of the tree.
// ⭐⭐ Every number it prints comes from a real file of the tree.
// ============================================================

import fs from 'node:fs';
import nodePath from 'node:path';

// ------------------------------------------------------------ the model

/** ⭐⭐ The verdict of one list. */
export type PaginationVerdict = 'bounded-ordered' | 'bounded-unordered' | 'unbounded' | 'unanalysable';

/** ⭐⭐ The family of one list (a statement of SQL or a list of the memory). */
export type ListFamily = 'sql' | 'memory';

/** ⭐⭐ One list that the tree answers with. */
export interface PaginationSite {
  /** ⭐ The file, relative to the root that was scanned. */
  readonly file: string;
  /** ⭐ The line of the site (1-based). */
  readonly line: number;
  /** ⭐ The family of the list. */
  readonly family: ListFamily;
  /** ⭐ The name of the function that holds the site. */
  readonly function: string;
  /** ⭐ The verdict. */
  readonly verdict: PaginationVerdict;
  /** ⭐ Is there a limit at all? */
  readonly limitPresent: boolean;
  /** ⭐ The ceiling that the tool proved (null when it proved none). */
  readonly limitCeiling: number | null;
  /** ⭐ Can the tool tell whether there is a ceiling? */
  readonly limitReadable: boolean;
  /** ⭐ Is the ceiling that the tool proved ≤ MAX_LIMIT? */
  readonly ceilingAccepted: boolean;
  /** ⭐ The order of the list as it is written (null when there is none). */
  readonly orderBy: string | null;
  /** ⭐ Is the tiebreaker of the order proved? */
  readonly orderProved: boolean;
  /** ⭐ One sentence that says why the verdict is what it is. */
  readonly reason: string;
}

/** ⭐⭐ The whole report of one run of the guard. */
export interface PaginationReport {
  /** ⭐ The root that was scanned. */
  readonly root: string;
  /** ⭐ The folders that were scanned. */
  readonly folders: readonly string[];
  /** ⭐ The files that were read. */
  readonly files: number;
  /** ⭐ The files that hold a list. */
  readonly filesWithList: number;
  /** ⭐ The files that hold a statement of SQL. */
  readonly sqlFiles: number;
  /** ⭐ The files that hold a list of the memory. */
  readonly memoryFiles: number;
  /** ⭐ The accepted ceiling (the constant of this file). */
  readonly maxLimit: number;
  /** ⭐ The sites, sorted by file then line. */
  readonly sites: readonly PaginationSite[];
  /** ⭐ The number of the sites per verdict. */
  readonly byVerdict: Readonly<Record<PaginationVerdict, number>>;
  /** ⭐ The number of the sites that are reported. */
  readonly violations: number;
  /** ⭐ The number of the sites whose ceiling is above the accepted one. */
  readonly aboveCeiling: number;
}

// ------------------------------------------------------------ the constants

/**
 * ⭐⭐⭐ THE ACCEPTED CEILING OF A LIST
 *   It is written here ⇒ and it is not read from the tree, not
 *   read from a flag, and not read from a file of the configuration
 *   ⇒ and every list of the tree must stay under it.
 */
export const MAX_LIMIT = 200;

/** ⭐⭐ The folders that the guard reads. */
export const SCANNED_FOLDERS: readonly string[] = Object.freeze(['server', 'src']);

/** ⭐⭐ The words that never name a table. */
const SQL_KEYWORDS: ReadonlySet<string> = new Set([
  'lateral', 'only', 'select', 'where', 'group', 'order', 'limit', 'offset',
  'having', 'window', 'union', 'intersect', 'except', 'on', 'using', 'as',
  'and', 'or', 'not', 'in', 'exists', 'from', 'join', 'left', 'right', 'inner',
  'outer', 'full', 'cross', 'natural', 'set', 'values', 'returning', 'for',
  'fetch', 'with', 'insert', 'update', 'delete', 'into', 'all', 'distinct',
]);

// ------------------------------------------------------------ the tokenizer

/** ⭐⭐ The kind of a token of the file. */
type TokenType = 'name' | 'num' | 'str' | 'tmpl' | 'punct';

/** ⭐⭐ One token of the file (the strings and the templates stay whole). */
interface Token {
  readonly type: TokenType;
  readonly value: string;
  readonly start: number;
  readonly end: number;
  /** ⭐⭐ The holes of a template (the expressions of `${ … }`). */
  readonly holes?: readonly string[];
}

/** ⭐⭐ The words after which a slash starts a regular expression. */
const KEYWORDS_BEFORE_REGEX: ReadonlySet<string> = new Set([
  'return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void',
  'await', 'do', 'else', 'case', 'yield', 'throw',
]);

/** ⭐⭐ The marker that replaces a hole of a template inside the SQL. */
const HOLE_MARK = '@@HOLE@@';

/** ⭐⭐ Read a text and cut it into tokens. */
export function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;
  let previous: Token | null = null;

  const push = (type: TokenType, value: string, start: number, end: number, holes?: readonly string[]): void => {
    const token: Token = holes === undefined ? { type, value, start, end } : { type, value, start, end, holes };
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

    if (char === '/' && text[index + 1] === '/') {
      const end = text.indexOf('\n', index);
      index = end < 0 ? text.length : end;
      continue;
    }
    if (char === '/' && text[index + 1] === '*') {
      const end = text.indexOf('*/', index + 2);
      index = end < 0 ? text.length : end + 2;
      continue;
    }
    if (/\s/.test(char)) {
      index += 1;
      continue;
    }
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
    if (char === '`') {
      const start = index;
      index += 1;
      const holes: string[] = [];
      let value = '';
      while (index < text.length) {
        const current = text[index]!;
        if (current === '\\') {
          value += current + (text[index + 1] ?? '');
          index += 2;
          continue;
        }
        if (current === '$' && text[index + 1] === '{') {
          const hole = skipHole(text, index + 2);
          holes.push(text.slice(index + 2, hole - 1).trim());
          value += `${HOLE_MARK}${holes.length - 1}${HOLE_MARK}`;
          index = hole;
          continue;
        }
        if (current === '`') {
          index += 1;
          break;
        }
        value += current;
        index += 1;
      }
      push('tmpl', value, start, index, holes);
      continue;
    }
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
    if (/[0-9]/.test(char)) {
      const start = index;
      while (index < text.length && /[0-9a-fA-FxXoObBeE._]/.test(text[index]!)) index += 1;
      push('num', text.slice(start, index), start, index);
      continue;
    }
    if (/[A-Za-z_$#]/.test(char)) {
      const start = index;
      while (index < text.length && /[A-Za-z0-9_$#]/.test(text[index]!)) index += 1;
      push('name', text.slice(start, index), start, index);
      continue;
    }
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

/** ⭐⭐ The end of a hole of a template (`${ … }`) ⇒ the index after its `}`. */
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
export function oneLine(text: string, limit = 110): string {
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

// ------------------------------------------------------------ the scopes

interface FnScope {
  readonly id: number;
  readonly name: string;
  readonly kind: 'function' | 'method' | 'arrow';
  readonly bodyStart: number;
  readonly bodyEnd: number;
  parent: FnScope | null;
}

/** ⭐⭐ The words that open a control block and NOT a function. */
const CONTROL_WORDS: ReadonlySet<string> = new Set([
  'if', 'for', 'while', 'switch', 'catch', 'do', 'else', 'try', 'finally',
  'function', 'class', 'const', 'let', 'var', 'return', 'typeof', 'new',
  'await', 'case', 'default', 'in', 'of', 'yield', 'throw', 'delete',
  'void', 'instanceof', 'import', 'export', 'extends', 'super', 'this',
  'async', 'satisfies', 'interface', 'type', 'enum',
]);

/** ⭐⭐ The `{` that opens the body of a function, after its `)`. */
function bodyOpenAfter(tokens: readonly Token[], closeIndex: number): number | null {
  let index = closeIndex + 1;
  const first = tokens[index];
  if (first === undefined) return null;
  if (first.type === 'punct' && first.value === ':') {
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
          const inType = [':', '|', '&', ',', '=>', '<', '('].includes(previousValue);
          if (depth <= 0 && !inType) return index;
          depth += 1;
          previousValue = token.value;
          index += 1;
          continue;
        }
        // ⭐⭐⭐ THE BODY OF AN ARROW THAT GIVES ITS TYPE
        //   `(value: unknown): string => { … }` ⇒ and the type ends
        //   at the `=>` ⇒ and the body is the bracket that follows.
        if (token.value === '=>' && depth <= 0) {
          const next = tokens[index + 1];
          if (next !== undefined && next.type === 'punct' && next.value === '{') return index + 1;
          return null;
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

/** ⭐⭐ Cut the scopes of a file (the functions and the methods). */
function cutScopes(tokens: readonly Token[], pairs: Map<number, number>): FnScope[] {
  const scopes: FnScope[] = [];
  let counter = 0;
  const declared = new Set<number>();
  const push = (scope: Omit<FnScope, 'id' | 'parent'>): void => {
    counter += 1;
    scopes.push({ ...scope, id: counter, parent: null });
  };
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]!;

    if (token.type === 'name' && token.value === 'function') {
      let cursor = index + 1;
      if (tokens[cursor]?.type === 'punct' && tokens[cursor]!.value === '*') cursor += 1;
      const nameToken = tokens[cursor];
      const name = nameToken !== undefined && nameToken.type === 'name' ? nameToken.value : '<anonymous>';
      if (nameToken !== undefined) declared.add(cursor);
      if (tokens[cursor + 1]?.type === 'punct' && tokens[cursor + 1]!.value === '(') {
        cursor += 1;
      } else {
        while (cursor < tokens.length && !(tokens[cursor]!.type === 'punct' && tokens[cursor]!.value === '(')) cursor += 1;
      }
      const open = cursor;
      const close = pairs.get(open);
      if (close === undefined) continue;
      const bodyIndex = bodyOpenAfter(tokens, close);
      if (bodyIndex === null) continue;
      const bodyClose = pairs.get(bodyIndex);
      if (bodyClose === undefined) continue;
      push({
        name,
        kind: 'function',
        bodyStart: tokens[bodyIndex]!.start,
        bodyEnd: tokens[bodyClose]!.end,
      });
      continue;
    }

    if (token.type === 'punct' && token.value === '=>') {
      const next = tokens[index + 1];
      if (next === undefined || next.type !== 'punct' || next.value !== '{') continue;
      const bodyIndex = index + 1;
      const bodyClose = pairs.get(bodyIndex);
      if (bodyClose === undefined) continue;
      const assigned = assignedNameBefore(tokens, index);
      push({
        name: assigned ?? '<arrow>',
        kind: 'arrow',
        bodyStart: tokens[bodyIndex]!.start,
        bodyEnd: tokens[bodyClose]!.end,
      });
      continue;
    }

    if (token.type === 'name' && !CONTROL_WORDS.has(token.value) && !declared.has(index)) {
      const open = index + 1;
      if (tokens[open]?.type !== 'punct' || tokens[open]!.value !== '(') continue;
      const close = pairs.get(open);
      if (close === undefined) continue;
      const bodyIndex = bodyOpenAfter(tokens, close);
      if (bodyIndex === null) continue;
      const bodyClose = pairs.get(bodyIndex);
      if (bodyClose === undefined) continue;
      push({
        name: token.value,
        kind: 'method',
        bodyStart: tokens[bodyIndex]!.start,
        bodyEnd: tokens[bodyClose]!.end,
      });
    }
  }

  scopes.sort((left, right) => left.bodyStart - right.bodyStart || right.bodyEnd - left.bodyEnd);
  const stack: FnScope[] = [];
  for (const scope of scopes) {
    while (stack.length > 0 && stack[stack.length - 1]!.bodyEnd <= scope.bodyStart) stack.pop();
    scope.parent = stack.length > 0 ? stack[stack.length - 1]! : null;
    stack.push(scope);
  }
  return scopes;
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

/** ⭐⭐ The name that the reader sees for a scope. */
function displayNameOf(scope: FnScope | null): string {
  if (scope === null) return '<module>';
  if (scope.name !== '<arrow>') return scope.name;
  let parent = scope.parent;
  while (parent !== null && parent.name === '<arrow>') parent = parent.parent;
  return parent === null ? '<callback>' : `${parent.name} › <callback>`;
}

// ------------------------------------------------------------ the bindings

/** ⭐⭐ One value that the file binds to a name. */
interface Binding {
  readonly name: string;
  readonly tokens: readonly Token[];
  /** ⭐⭐ Where the declaration is (the offset of its name). */
  readonly offset: number;
}

/** ⭐⭐ One function that the file declares. */
interface LocalFunction {
  readonly name: string;
  readonly params: readonly string[];
  readonly returns: readonly (readonly Token[])[];
}

/** ⭐⭐ The names that the file imports (the tool cannot read them). */
function importedNames(text: string): Set<string> {
  const names = new Set<string>();
  const pattern = /import\s+(?:type\s+)?(?:[\w$]+\s*,?\s*)?(?:\{([^}]*)\}|[\w$]+)\s+from\s+['"][^'"]+['"]/gs;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    const braced = match[1];
    if (braced === undefined) {
      const whole = /import\s+(?:type\s+)?([\w$]+)\s+from/.exec(match[0]);
      if (whole !== null) names.add(whole[1]!);
      continue;
    }
    for (const spec of braced.split(',')) {
      const parts = spec.trim().split(/\s+as\s+/);
      const original = parts[0]?.trim();
      if (original === undefined || original.length === 0) continue;
      const alias = parts[1]?.trim();
      names.add(alias !== undefined && alias.length > 0 ? alias : original);
    }
  }
  return names;
}

/** ⭐⭐ The bindings of a file (the `const`, the `let` and the `var`). */
function bindingsOf(tokens: readonly Token[], text: string): Map<string, Binding[]> {
  const bindings = new Map<string, Binding[]>();
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]!;
    if (token.type !== 'name') continue;
    if (!['const', 'let', 'var'].includes(token.value)) continue;
    const nameToken = tokens[index + 1];
    if (nameToken === undefined || nameToken.type !== 'name') continue;
    // ⭐⭐ The type of the value may stand between the name and the `=`.
    let cursor = index + 2;
    let depth = 0;
    while (cursor < tokens.length) {
      const item = tokens[cursor]!;
      if (item.type === 'punct') {
        if (['<', '[', '(', '{'].includes(item.value)) depth += 1;
        else if (['>', ']', ')', '}'].includes(item.value)) depth -= 1;
        else if (item.value === '=' && depth === 0) break;
        else if (item.value === ';' && depth === 0) break;
      }
      cursor += 1;
    }
    if (tokens[cursor]?.value !== '=') continue;
    // ⭐⭐ The value ends at the `;` of the first level.
    let end = cursor + 1;
    let level = 0;
    while (end < tokens.length) {
      const item = tokens[end]!;
      if (item.type === 'punct') {
        if (['(', '[', '{'].includes(item.value)) level += 1;
        else if ([')', ']', '}'].includes(item.value)) level -= 1;
        else if (item.value === ';' && level === 0) break;
      }
      end += 1;
    }
    const value = tokens.slice(cursor + 1, end);
    if (value.length === 0) continue;
    const bucket = bindings.get(nameToken.value);
    const binding: Binding = { name: nameToken.value, tokens: value, offset: nameToken.start };
    if (bucket === undefined) bindings.set(nameToken.value, [binding]);
    else bucket.push(binding);
  }
  void text;
  return bindings;
}

/**
 * ⭐⭐⭐ THE BINDING THAT A SITE SEES
 *   A name may be bound twice in a file (two functions may bind it) ⇒
 *   ⇒ and the site reads the binding of ITS OWN scope ⇒ and the
 *   last one of the file is the fallback ⇒.
 */
function bindingOf(ctx: FileContext, name: string, scope: FnScope | null): Binding | undefined {
  const bucket = ctx.bindings.get(name);
  if (bucket === undefined || bucket.length === 0) return undefined;
  if (scope === null) return bucket[bucket.length - 1];
  let best: Binding | undefined;
  for (const binding of bucket) {
    if (binding.offset < scope.bodyStart || binding.offset > scope.bodyEnd) continue;
    if (best === undefined || binding.offset > best.offset) best = binding;
  }
  return best ?? bucket[bucket.length - 1];
}

/** ⭐⭐ The functions that the file declares (the returns are kept). */
function functionsOf(tokens: readonly Token[], pairs: Map<number, number>): Map<string, LocalFunction> {
  const functions = new Map<string, LocalFunction>();
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]!;
    if (token.type !== 'name') continue;
    if (token.value === 'function') {
      const nameToken = tokens[index + 1];
      if (nameToken === undefined || nameToken.type !== 'name') continue;
      const open = index + 2;
      if (tokens[open]?.value !== '(') continue;
      const close = pairs.get(open);
      if (close === undefined) continue;
      const bodyIndex = bodyOpenAfter(tokens, close);
      if (bodyIndex === null) continue;
      const bodyClose = pairs.get(bodyIndex);
      if (bodyClose === undefined) continue;
      const params = paramsBetween(tokens, open, close);
      const returns = returnsBetween(tokens, bodyIndex, bodyClose);
      functions.set(nameToken.value, { name: nameToken.value, params, returns });
      continue;
    }
    if (token.value === 'const' || token.value === 'let' || token.value === 'var') {
      const nameToken = tokens[index + 1];
      if (nameToken === undefined || nameToken.type !== 'name') continue;
      let cursor = index + 2;
      while (cursor < tokens.length && !(tokens[cursor]!.type === 'punct' && tokens[cursor]!.value === '=')) {
        if (tokens[cursor]!.type === 'punct' && tokens[cursor]!.value === ';') break;
        cursor += 1;
      }
      if (tokens[cursor]?.value !== '=') continue;
      const open = cursor + 1;
      if (tokens[open]?.value !== '(') continue;
      const close = pairs.get(open);
      if (close === undefined) continue;
      const bodyIndex = bodyOpenAfter(tokens, close);
      if (bodyIndex === null) continue;
      const bodyClose = pairs.get(bodyIndex);
      if (bodyClose === undefined) continue;
      const params = paramsBetween(tokens, open, close);
      const returns = returnsBetween(tokens, bodyIndex, bodyClose);
      functions.set(nameToken.value, { name: nameToken.value, params, returns });
    }
  }
  return functions;
}

/** ⭐⭐ The names of the parameters between two brackets. */
function paramsBetween(tokens: readonly Token[], open: number, close: number): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = open + 1;
  for (let index = open + 1; index < close; index += 1) {
    const token = tokens[index]!;
    if (token.type !== 'punct') continue;
    if (['(', '[', '{'].includes(token.value)) depth += 1;
    else if ([')', ']', '}'].includes(token.value)) depth -= 1;
    else if (token.value === ',' && depth === 0) {
      const raw = tokens.slice(start, index);
      const name = raw.find((item) => item.type === 'name');
      if (name !== undefined) parts.push(name.value);
      start = index + 1;
    }
  }
  const raw = tokens.slice(start, close);
  const name = raw.find((item) => item.type === 'name');
  if (name !== undefined) parts.push(name.value);
  return parts;
}

/** ⭐⭐ The expressions that a body returns. */
function returnsBetween(tokens: readonly Token[], bodyIndex: number, bodyClose: number): Token[][] {
  const returns: Token[][] = [];
  for (let index = bodyIndex; index < bodyClose; index += 1) {
    if (tokens[index]!.value !== 'return') continue;
    if (index > bodyIndex && tokens[index - 1]!.type === 'punct' && tokens[index - 1]!.value === '.') continue;
    let end = index + 1;
    let level = 0;
    while (end < bodyClose) {
      const item = tokens[end]!;
      if (item.type === 'punct') {
        if (['(', '[', '{'].includes(item.value)) level += 1;
        else if ([')', ']', '}'].includes(item.value)) level -= 1;
        else if (item.value === ';' && level === 0) break;
      }
      end += 1;
    }
    const expression = tokens.slice(index + 1, end);
    if (expression.length > 0) returns.push(expression);
  }
  return returns;
}

// ------------------------------------------------------------ the ranges

/**
 * ⭐⭐ The range of a value ⇒ and the tool needs only its ceiling.
 *   `hi` is the ceiling ⇒ and `null` means that the tool cannot
 *   tell it ⇒ and `+Infinity` means that the value is not capped.
 */
interface Range {
  readonly lo: number;
  readonly hi: number | null;
}

/** ⭐⭐ A value that is not capped at all. */
const UNBOUNDED: Range = { lo: -Infinity, hi: Infinity };

/** ⭐⭐ A value that the tool cannot bound. */
const UNKNOWN: Range = { lo: -Infinity, hi: null };

/** ⭐⭐ The union of two ranges (the branches of a condition). */
function unionOf(left: Range, right: Range): Range {
  if (left.hi === null || right.hi === null) return { lo: Math.min(left.lo, right.lo), hi: null };
  return { lo: Math.min(left.lo, right.lo), hi: Math.max(left.hi, right.hi) };
}

/** ⭐⭐ The context of the reading of one file. */
interface FileContext {
  readonly file: string;
  readonly text: string;
  readonly tokens: readonly Token[];
  readonly pairs: Map<number, number>;
  readonly scopes: readonly FnScope[];
  readonly bindings: Map<string, Binding[]>;
  readonly functions: Map<string, LocalFunction>;
  readonly imports: ReadonlySet<string>;
}

/** ⭐⭐ Read a file and cut it into everything the guard needs. */
function readContext(root: string, absolute: string): FileContext {
  const text = fs.readFileSync(absolute, 'utf8');
  const tokens = tokenize(text);
  const pairs = matchBrackets(tokens);
  return {
    file: nodePath.relative(root, absolute).split(nodePath.sep).join('/'),
    text,
    tokens,
    pairs,
    scopes: cutScopes(tokens, pairs),
    bindings: bindingsOf(tokens, text),
    functions: functionsOf(tokens, pairs),
    imports: importedNames(text),
  };
}

/**
 * ⭐⭐⭐ THE CEILING OF AN EXPRESSION
 *   The tool reads the code ⇒ and it never runs it ⇒ and a
 *   `Math.min(x, N)` caps the value at N ⇒ and the ceiling of the
 *   tool is the SMALLEST of those caps.
 */
function rangeOf(
  tokens: readonly Token[],
  ctx: FileContext,
  env: Map<string, Range>,
  depth: number,
  scope: FnScope | null,
): Range {
  if (tokens.length === 0) return UNKNOWN;
  if (depth > 12) return UNKNOWN;
  const parsed = parseExpression(tokens, 0, ctx, env, depth, scope);
  if (parsed === null) return UNKNOWN;
  return parsed.range;
}

interface Parsed {
  readonly range: Range;
  readonly next: number;
}

/** ⭐⭐ The words that open a binary operation that the tool cannot read. */
const BINARY_WORDS: ReadonlySet<string> = new Set(['+', '-', '*', '/', '%', '**']);

/** ⭐⭐ Parse an expression and return its range. */
function parseExpression(
  tokens: readonly Token[],
  start: number,
  ctx: FileContext,
  env: Map<string, Range>,
  depth: number,
  scope: FnScope | null,
): Parsed | null {
  let index = start;
  let left = parseUnary(tokens, index, ctx, env, depth, scope);
  if (left === null) return null;
  index = left.next;

  // ⭐⭐ A condition (`c ? a : b`) ⇒ the range is the union.
  if (tokens[index]?.value === '?') {
    const middle = parseExpression(tokens, index + 1, ctx, env, depth + 1, scope);
    if (middle === null) return null;
    let cursor = middle.next;
    if (tokens[cursor]?.value !== ':') return { range: unionOf(left.range, middle.range), next: cursor };
    const right = parseExpression(tokens, cursor + 1, ctx, env, depth + 1, scope);
    if (right === null) return null;
    return { range: unionOf(left.range, right.range), next: right.next };
  }

  // ⭐⭐ A binary operation ⇒ the tool does not read the arithmetic
  // ⭐⭐ of a value that it cannot bound.
  const operator = tokens[index]?.value;
  if (operator !== undefined && BINARY_WORDS.has(operator)) {
    const right = parseExpression(tokens, index + 1, ctx, env, depth + 1, scope);
    if (right === null) return { range: UNBOUNDED, next: index + 1 };
    return { range: UNBOUNDED, next: right.next };
  }
  if (operator === '&&' || operator === '||' || operator === '??') {
    const right = parseExpression(tokens, index + 1, ctx, env, depth + 1, scope);
    if (right === null) return { range: unionOf(left.range, UNKNOWN), next: index + 1 };
    return { range: unionOf(left.range, right.range), next: right.next };
  }
  return left;
}

/** ⭐⭐ Parse one term of an expression. */
function parseUnary(
  tokens: readonly Token[],
  start: number,
  ctx: FileContext,
  env: Map<string, Range>,
  depth: number,
  scope: FnScope | null,
): Parsed | null {
  const token = tokens[start];
  if (token === undefined) return null;

  if (token.type === 'num') {
    const value = Number(token.value);
    if (!Number.isFinite(value)) return { range: UNBOUNDED, next: start + 1 };
    return { range: { lo: value, hi: value }, next: start + 1 };
  }

  if (token.type === 'punct' && token.value === '-') {
    const inner = parseUnary(tokens, start + 1, ctx, env, depth, scope);
    if (inner === null) return null;
    const hi = inner.range.hi;
    return {
      range: { lo: -inner.range.lo, hi: hi === null ? null : -hi },
      next: inner.next,
    };
  }

  if (token.type === 'punct' && token.value === '(') {
    const inner = parseExpression(tokens, start + 1, ctx, env, depth, scope);
    if (inner === null) return null;
    let cursor = inner.next;
    let level = 1;
    while (cursor < tokens.length && level > 0) {
      const item = tokens[cursor]!;
      if (item.type === 'punct') {
        if (['(', '[', '{'].includes(item.value)) level += 1;
        else if ([')', ']', '}'].includes(item.value)) level -= 1;
      }
      cursor += 1;
    }
    return { range: inner.range, next: cursor };
  }

  if (token.type === 'name') {
    const name = token.value;
    // ⭐⭐⭐ A CALL OF A MEMBER (`Math.min(…)`).
    //   The name of the member is the name of the call ⇒ and the
    //   tool reads the members of the namespace of the maths.
    if (
      tokens[start + 1]?.value === '.' &&
      tokens[start + 2]?.type === 'name' &&
      tokens[start + 3]?.value === '('
    ) {
      const member = tokens[start + 2]!.value;
      const call = parseCall(`${name}.${member}`, tokens, start + 2, ctx, env, depth, scope);
      if (call === null) return null;
      let cursor = call.next;
      if (tokens[cursor]?.value === '.' || tokens[cursor]?.value === '[') {
        return { range: UNBOUNDED, next: cursor + 1 };
      }
      return call;
    }
    // ⭐⭐ A call.
    if (tokens[start + 1]?.value === '(') {
      const call = parseCall(name, tokens, start, ctx, env, depth, scope);
      if (call === null) return null;
      let cursor = call.next;
      // ⭐⭐ A property or an index after the call ⇒ the tool does
      // ⭐⭐ not read it.
      if (tokens[cursor]?.value === '.' || tokens[cursor]?.value === '[') {
        return { range: UNBOUNDED, next: cursor + 1 };
      }
      return call;
    }
    // ⭐⭐ A name that the environment binds (a parameter of a function).
    if (env.has(name)) return { range: env.get(name)!, next: start + 1 };
    // ⭐⭐ A name that the file binds.
    const binding = bindingOf(ctx, name, scope);
    if (binding !== undefined) {
      const range = rangeOf(binding.tokens, ctx, env, depth + 1, scope);
      return { range, next: start + 1 };
    }
    // ⭐⭐ A name that the file imports ⇒ the tool does not read the
    // ⭐⭐ other module ⇒ and it cannot tell.
    if (ctx.imports.has(name)) return { range: UNKNOWN, next: start + 1 };
    // ⭐⭐ A name that is a parameter of the caller ⇒ the value
    // ⭐⭐ comes from the outside ⇒ and it is not capped.
    if (ctx.functions.has(name)) return { range: UNKNOWN, next: start + 1 };
    return { range: UNBOUNDED, next: start + 1 };
  }

  if (token.type === 'str' || token.type === 'tmpl') {
    return { range: UNKNOWN, next: start + 1 };
  }
  return null;
}

/** ⭐⭐ The arguments of a call, split at the commas of the first level. */
function argumentsOf(tokens: readonly Token[], open: number, close: number): Token[][] {
  const args: Token[][] = [];
  let depth = 0;
  let current: Token[] = [];
  for (let index = open + 1; index < close; index += 1) {
    const token = tokens[index]!;
    if (token.type === 'punct') {
      if (['(', '[', '{'].includes(token.value)) depth += 1;
      else if ([')', ']', '}'].includes(token.value)) depth -= 1;
      else if (token.value === ',' && depth === 0) {
        args.push(current);
        current = [];
        continue;
      }
    }
    current.push(token);
  }
  if (current.length > 0) args.push(current);
  return args;
}

/**
 * ⭐⭐⭐ THE BRACKET THAT MATCHES AN OPENING ONE
 *   The walk counts the brackets ⇒ and it does not use the pairs
 *   of the file ⇒ and it works on a slice of the tokens too (the
 *   value of a binding is a slice).
 */
function matchingClose(tokens: readonly Token[], open: number): number | null {
  let depth = 0;
  for (let index = open; index < tokens.length; index += 1) {
    const token = tokens[index]!;
    if (token.type !== 'punct') continue;
    if (['(', '[', '{'].includes(token.value)) depth += 1;
    else if ([')', ']', '}'].includes(token.value)) {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return null;
}

/** ⭐⭐ Parse a call and return the range of its answer. */
function parseCall(
  name: string,
  tokens: readonly Token[],
  start: number,
  ctx: FileContext,
  env: Map<string, Range>,
  depth: number,
  scope: FnScope | null,
): Parsed | null {
  const open = start + 1;
  const close = matchingClose(tokens, open);
  if (close === undefined || close === null) return null;
  const args = argumentsOf(tokens, open, close);
  const next = close + 1;

  if (name === 'Math.min' || name === 'Math.max') {
    const ranges = args.map((arg) => rangeOf(arg, ctx, env, depth + 1, scope));
    if (ranges.length === 0) return { range: UNKNOWN, next };
    if (name === 'Math.min') {
      const known = ranges.map((item) => item.hi ?? Infinity);
      const lo = Math.min(...ranges.map((item) => item.lo));
      const hi = Math.min(...known);
      return { range: { lo, hi: hi === Infinity && ranges.every((item) => item.hi === null) ? null : hi }, next };
    }
    if (ranges.some((item) => item.hi === null)) {
      return { range: { lo: Math.min(...ranges.map((item) => item.lo)), hi: null }, next };
    }
    return {
      range: { lo: Math.min(...ranges.map((item) => item.lo)), hi: Math.max(...ranges.map((item) => item.hi!)) },
      next,
    };
  }

  if (['Math.floor', 'Math.ceil', 'Math.round', 'Math.trunc', 'Math.abs'].includes(name)) {
    if (args.length === 0) return { range: UNKNOWN, next };
    return { range: rangeOf(args[0]!, ctx, env, depth + 1, scope), next };
  }

  if (['Number', 'parseInt', 'parseFloat'].includes(name)) {
    if (args.length === 0) return { range: UNKNOWN, next };
    return { range: rangeOf(args[0]!, ctx, env, depth + 1, scope), next };
  }

  // ⭐⭐ A function that the file declares.
  const local = ctx.functions.get(name);
  if (local !== undefined) {
    // ⭐⭐⭐ THE TRANSPARENT BINDER
    //   A function that returns a string (a placeholder of a parameter)
    //   does not change the value ⇒ and the ceiling of the call is
    //   the ceiling of its argument ⇒ and the tool says so.
    if (local.returns.length > 0 && local.returns.every((item) => isStringish(item))) {
      if (args.length === 0) return { range: UNKNOWN, next };
      return { range: rangeOf(args[0]!, ctx, env, depth + 1, scope), next };
    }
    if (local.returns.length === 0) return { range: UNKNOWN, next };
    const inner = new Map<string, Range>();
    local.params.forEach((param, position) => {
      inner.set(param, args[position] !== undefined ? rangeOf(args[position]!, ctx, env, depth + 1, scope) : UNKNOWN);
    });
    let union: Range | null = null;
    for (const expression of local.returns) {
      const range = rangeOf(expression, ctx, inner, depth + 1, scope);
      union = union === null ? range : unionOf(union, range);
    }
    return { range: union ?? UNKNOWN, next };
  }

  // ⭐⭐ A call that the tool does not know ⇒ and it cannot tell.
  return { range: UNKNOWN, next };
}

/** ⭐⭐ Does the expression give a string? */
function isStringish(tokens: readonly Token[]): boolean {
  for (const token of tokens) {
    if (token.type === 'str' || token.type === 'tmpl') return true;
  }
  return false;
}

/**
 * ⭐⭐⭐ THE CEILING THAT A BINDING GIVES
 *   The tool reads the value that the name holds ⇒ and it returns
 *   the range of that value ⇒ and `null` when the name is not a
 *   value at all.
 */
function ceilingOfTokens(tokens: readonly Token[], ctx: FileContext, scope: FnScope | null = null): Range | null {
  if (tokens.length === 0) return null;
  return rangeOf(tokens, ctx, new Map<string, Range>(), 0, scope);
}

// ------------------------------------------------------------ the schema

/** ⭐⭐ One table of the schema. */
interface SchemaTable {
  readonly name: string;
  /** ⭐⭐ The keys of the table (the primary key and the unique keys). */
  readonly keys: ReadonlySet<string>;
  /** ⭐⭐ The column that the isolation of the table pins. */
  readonly pinned: string | null;
}

/** ⭐⭐ The schema that the migrations declare. */
export interface Schema {
  readonly tables: ReadonlyMap<string, SchemaTable>;
  /** ⭐⭐ Every column that is alone inside a key of a table. */
  readonly keyColumns: ReadonlySet<string>;
}

/** ⭐⭐ Read the migrations and build the schema. */
export function readSchema(root: string): Schema {
  const tables = new Map<string, SchemaTable>();
  const keyColumns = new Set<string>();
  const directory = nodePath.join(root, 'server', 'db', 'migrations');
  if (!fs.existsSync(directory)) return { tables, keyColumns };

  const files = fs.readdirSync(directory).filter((name: string) => name.endsWith('.sql')).sort();
  const bodies = new Map<string, string>();
  const enabled = new Set<string>();
  const forced = new Set<string>();
  const policies = new Map<string, string>();

  for (const name of files) {
    const text = fs.readFileSync(nodePath.join(directory, name), 'utf8');
    const create = /create\s+table\s+(?:if\s+not\s+exists\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*\(/gi;
    let match: RegExpExecArray | null;
    while ((match = create.exec(text)) !== null) {
      const table = match[1]!.toLowerCase();
      const open = match.index + match[0].length - 1;
      let depth = 0;
      let end = open;
      for (; end < text.length; end += 1) {
        if (text[end] === '(') depth += 1;
        else if (text[end] === ')') {
          depth -= 1;
          if (depth === 0) break;
        }
      }
      bodies.set(table, text.slice(open + 1, end));
    }
    const alter = /alter\s+table\s+(?:if\s+exists\s+)?([A-Za-z_][A-Za-z0-9_]*)\s+(enable|force)\s+row\s+level\s+security/gi;
    while ((match = alter.exec(text)) !== null) {
      const table = match[1]!.toLowerCase();
      if (match[2]!.toLowerCase() === 'enable') enabled.add(table);
      else forced.add(table);
    }
    const policy = /create\s+policy\s+[A-Za-z_][A-Za-z0-9_]*\s+on\s+([A-Za-z_][A-Za-z0-9_]*)\s+using\s*\(\s*([A-Za-z_][A-Za-z0-9_]*)\s*=/gi;
    while ((match = policy.exec(text)) !== null) {
      policies.set(match[1]!.toLowerCase(), match[2]!.toLowerCase());
    }
  }

  for (const [table, body] of bodies) {
    const keys = new Set<string>();
    const inline = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s+[^,()]*\bprimary\s+key\b/gim;
    let match: RegExpExecArray | null;
    while ((match = inline.exec(body)) !== null) keys.add(match[1]!.toLowerCase());
    const composite = /\bprimary\s+key\s*\(([^)]*)\)/gi;
    while ((match = composite.exec(body)) !== null) {
      keys.add(match[1]!.split(',').map((item) => item.trim().replace(/["'`]/g, '').toLowerCase()).join(','));
    }
    const unique = /\bunique\s*\(([^)]*)\)/gi;
    while ((match = unique.exec(body)) !== null) {
      keys.add(match[1]!.split(',').map((item) => item.trim().replace(/["'`]/g, '').toLowerCase()).join(','));
    }
    const pinned = enabled.has(table) && forced.has(table) ? policies.get(table) ?? null : null;
    const table_: SchemaTable = { name: table, keys, pinned };
    tables.set(table, table_);
    for (const key of keys) {
      const columns = key.split(',');
      if (columns.length === 1) keyColumns.add(columns[0]!);
    }
  }
  return { tables, keyColumns };
}

// ------------------------------------------------------------ the SQL

/** ⭐⭐ One table that the statement reads. */
interface SqlTable {
  readonly table: string;
  readonly alias: string | null;
}

/** ⭐⭐ The pieces of a statement of SQL. */
interface SqlStatement {
  readonly kind: 'select' | 'with' | 'write' | 'other';
  readonly where: string | null;
  readonly orderBy: string | null;
  readonly limit: string | null;
  readonly tables: readonly SqlTable[];
  readonly singleRow: boolean;
}

/** ⭐⭐ The depth of every character of a text (the brackets). */
function depthsOf(text: string): number[] {
  const depths = new Array<number>(text.length).fill(0);
  let depth = 0;
  for (let index = 0; index < text.length; index += 1) {
    depths[index] = depth;
    if (text[index] === '(') depth += 1;
    else if (text[index] === ')') depth = Math.max(0, depth - 1);
  }
  return depths;
}

/** ⭐⭐ The first word of the first level that matches. */
function topLevel(text: string, depths: readonly number[], pattern: RegExp): { index: number; length: number } | null {
  const regex = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`);
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    if (depths[match.index] === 0) return { index: match.index, length: match[0].length };
  }
  return null;
}

/** ⭐⭐ The text that follows a word, until the next word of the first level. */
function clauseAfter(
  text: string,
  depths: readonly number[],
  from: number,
  stop: RegExp,
): string {
  const regex = new RegExp(stop.source, stop.flags.includes('g') ? stop.flags : `${stop.flags}g`);
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    if (match.index < from) continue;
    if (depths[match.index] !== 0) continue;
    return text.slice(from, match.index);
  }
  return text.slice(from);
}

/** ⭐⭐ Parse a statement of SQL (the holes of a template stay as they are). */
export function parseSql(sql: string): SqlStatement {
  const depths = depthsOf(sql);
  const head = sql.trimStart();
  const kind: SqlStatement['kind'] = /^(select|with)\b/i.test(head)
    ? (/^select\b/i.test(head) ? 'select' : 'with')
    : /^(insert|update|delete)\b/i.test(head)
      ? 'write'
      : 'other';

  const whereMatch = topLevel(sql, depths, /\bwhere\b/i);
  const orderMatch = topLevel(sql, depths, /\border\s+by\b/i);
  const limitMatch = topLevel(sql, depths, /\blimit\b/i);

  const where = whereMatch === null
    ? null
    : clauseAfter(sql, depths, whereMatch.index + whereMatch.length, /\b(group\s+by|order\s+by|limit|offset|having|window|union|intersect|except|fetch|for)\b|;/i);

  const orderBy = orderMatch === null
    ? null
    : clauseAfter(sql, depths, orderMatch.index + orderMatch.length, /\b(limit|offset|fetch|for|window|union|intersect|except)\b|;/i);

  const limit = limitMatch === null
    ? null
    : clauseAfter(sql, depths, limitMatch.index + limitMatch.length, /\b(offset|fetch|for)\b|;/i);

  // ⭐⭐ The tables of the first level (the `from` and the `join`).
  const tables: SqlTable[] = [];
  const join = /\b(from|join)\s+([A-Za-z_][A-Za-z0-9_]*)/gi;
  let match: RegExpExecArray | null;
  while ((match = join.exec(sql)) !== null) {
    if (depths[match.index] !== 0) continue;
    const name = match[2]!.toLowerCase();
    if (SQL_KEYWORDS.has(name)) continue;
    let alias: string | null = null;
    const after = sql.slice(match.index + match[0].length);
    const aliasMatch = /^\s+(?:as\s+)?([A-Za-z_][A-Za-z0-9_]*)/i.exec(after);
    if (aliasMatch !== null) {
      const candidate = aliasMatch[1]!.toLowerCase();
      if (!SQL_KEYWORDS.has(candidate)) alias = candidate;
    }
    tables.push({ table: name, alias });
  }

  const singleRow =
    limit !== null && /^\s*1\s*$/i.test(limit) ||
    /\bfetch\s+first\s+1\s+row\s+only\b/i.test(sql);

  return { kind, where, orderBy, limit, tables, singleRow };
}

// ------------------------------------------------------------ the tiebreaker

/** ⭐⭐ The last term of an order by (the tiebreaker). */
export function tiebreakerOf(clause: string): string | null {
  const terms: string[] = [];
  let depth = 0;
  let current = '';
  for (const character of clause) {
    if (character === '(') depth += 1;
    if (character === ')') depth -= 1;
    if (character === ',' && depth === 0) {
      terms.push(current);
      current = '';
      continue;
    }
    current += character;
  }
  terms.push(current);
  const last = terms[terms.length - 1]?.trim() ?? '';
  if (last.length === 0) return null;
  const cleaned = last
    .replace(/\s+nulls\s+(first|last)$/i, '')
    .replace(/\s+(asc|desc)$/i, '')
    .trim();
  return cleaned.length === 0 ? null : cleaned;
}

/**
 * ⭐⭐⭐ IS THE TIEBREAKER PROVED?
 *   The key of the table must be inside the term and inside the column
 *   that the isolation of the table pins ⇒ and then no two rows of
 *   the answer can share that term ⇒ and the order does not move
 *   between two pages.
 */
export function tiebreakerIsUnique(
  term: string,
  tables: readonly SqlTable[],
  schema: Schema,
): { proved: boolean; reason: string } {
  if (term.includes('(')) {
    return { proved: false, reason: 'the last term of the order is a call and the tool does not read it' };
  }
  const parts = term.split('.').map((item) => item.trim().toLowerCase());
  const column = parts[parts.length - 1]!;
  const alias = parts.length > 1 ? parts[parts.length - 2]! : null;

  let table: SchemaTable | null = null;
  if (alias !== null) {
    const found = tables.find((item) => item.alias === alias);
    if (found === undefined) {
      return { proved: false, reason: `the alias \`${alias}\` is not a table of the first level that the tool reads` };
    }
    table = schema.tables.get(found.table) ?? null;
    if (table === null) {
      return { proved: false, reason: `the table \`${found.table}\` is not in the migrations that the tool reads` };
    }
  } else {
    if (tables.length !== 1) {
      return { proved: false, reason: 'the last term of the order has no alias and the statement reads more than one table' };
    }
    table = schema.tables.get(tables[0]!.table) ?? null;
    if (table === null) {
      return { proved: false, reason: `the table \`${tables[0]!.table}\` is not in the migrations that the tool reads` };
    }
  }

  const held = new Set<string>([column]);
  if (table.pinned !== null) held.add(table.pinned);
  for (const key of table.keys) {
    const columns = key.split(',');
    if (columns.every((item) => held.has(item))) {
      return {
        proved: true,
        reason: `the key (${key}) of \`${table.name}\` is inside the term and inside the column that the isolation pins`,
      };
    }
  }
  return {
    proved: false,
    reason: `no key of \`${table.name}\` is inside the term \`${term}\` ⇒ the tool cannot prove that the order does not move`,
  };
}

// ------------------------------------------------------------ the report of a file

/** ⭐⭐ The place of a call of `query(…)`. */
interface QueryCall {
  readonly offset: number;
  readonly sqlToken: Token | null;
  readonly firstArgName: string | null;
  readonly argsOpen: number;
  readonly argsClose: number;
  readonly binding: string | null;
}

/** ⭐⭐ The calls of `query(…)` of a file. */
function queryCallsOf(ctx: FileContext): QueryCall[] {
  const calls: QueryCall[] = [];
  for (let index = 0; index < ctx.tokens.length; index += 1) {
    const token = ctx.tokens[index]!;
    if (token.type !== 'name' || token.value !== 'query') continue;
    let open = index + 1;
    if (ctx.tokens[open]?.value === '<') {
      let depth = 0;
      while (open < ctx.tokens.length) {
        const item = ctx.tokens[open]!;
        if (item.type === 'punct') {
          if (item.value === '<') depth += 1;
          else if (item.value === '>') {
            depth -= 1;
            if (depth === 0) {
              open += 1;
              break;
            }
          }
          // ⭐⭐⭐ THE LEXER READS `>>` AS ONE TOKEN ⇒ ⇒ ⇒ and the closing of
          //   ⭐⭐⭐ a nested type argument (`Record<string, unknown>`) is
          //   ⭐⭐⭐ exactly that ⇒ ⇒ ⇒ ⇒ so the depth falls by TWO ⇒ ⇒ ⇒ ⇒
          //   ⭐⭐⭐ and without this the guard does NOT see the call at all
          //   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ and the list goes missing from the report.
          else if (item.value === '>>') {
            depth -= 2;
            if (depth <= 0) {
              open += 1;
              break;
            }
          }
        }
        open += 1;
      }
    }
    if (ctx.tokens[open]?.value !== '(') continue;
    const close = ctx.pairs.get(open);
    if (close === undefined) continue;
    const first = ctx.tokens[open + 1];
    const sqlToken = first !== undefined && (first.type === 'str' || first.type === 'tmpl') ? first : null;
    const firstArgName = first !== undefined && first.type === 'name' ? first.value : null;
    calls.push({
      offset: token.start,
      sqlToken,
      firstArgName,
      argsOpen: open,
      argsClose: close,
      binding: bindingBefore(ctx, index),
    });
  }
  return calls;
}

/**
 * ⭐⭐⭐ THE SQL THAT A FILE HOLDS AS DATA
 *   A statement may live inside a table of the file (an array of the
 *   tuples of a loop) ⇒ and the tool reads it there ⇒ and it
 *   reads EVERY statement of that table ⇒ (the worst one is the
 *   verdict of the site).
 */
export function dataHeldSql(ctx: FileContext, name: string): string[] | null {
  for (let index = 0; index < ctx.tokens.length; index += 1) {
    const token = ctx.tokens[index]!;
    if (token.type !== 'name' || token.value !== 'for') continue;
    if (ctx.tokens[index + 1]?.value !== '(') continue;
    if (ctx.tokens[index + 2]?.value !== 'const') continue;
    if (ctx.tokens[index + 3]?.value !== '[') continue;
    const close = ctx.pairs.get(index + 3);
    if (close === undefined) continue;
    const names: string[] = [];
    for (let cursor = index + 4; cursor < close; cursor += 1) {
      const item = ctx.tokens[cursor]!;
      if (item.type === 'name') names.push(item.value);
    }
    const position = names.indexOf(name);
    if (position < 0) continue;
    if (ctx.tokens[close + 1]?.value !== 'of') continue;
    const arrayName = ctx.tokens[close + 2];
    if (arrayName === undefined || arrayName.type !== 'name') continue;
    const binding = bindingOf(ctx, arrayName.value, null);
    if (binding === undefined) return null;
    const rows = tuplesOf(binding.tokens);
    if (rows === null) return null;
    const statements: string[] = [];
    for (const row of rows) {
      const cell = row[position];
      if (cell === undefined) return null;
      if (cell.type !== 'str' && cell.type !== 'tmpl') return null;
      statements.push(cell.value);
    }
    return statements;
  }
  return null;
}

/** ⭐⭐ The tuples of an array literal (the cells of every tuple). */
function tuplesOf(tokens: readonly Token[]): Token[][] | null {
  if (tokens.length < 2 || tokens[0]!.value !== '[') return null;
  const close = matchingClose(tokens, 0);
  if (close === null) return null;
  const rows: Token[][] = [];
  let depth = 0;
  let current: Token[] = [];
  for (let index = 1; index < close; index += 1) {
    const token = tokens[index]!;
    if (token.type === 'punct') {
      if (['(', '[', '{'].includes(token.value)) depth += 1;
      else if ([')', ']', '}'].includes(token.value)) depth -= 1;
      else if (token.value === ',' && depth === 0) {
        rows.push(current);
        current = [];
        continue;
      }
    }
    current.push(token);
  }
  if (current.length > 0) rows.push(current);
  const tuples: Token[][] = [];
  for (const row of rows) {
    // ⭐⭐ The brackets of the tuple itself do not hide its commas.
    const inner = row.length > 1 && row[0]!.value === '[' && row[row.length - 1]!.value === ']'
      ? row.slice(1, row.length - 1)
      : row;
    const cells: Token[] = [];
    let level = 0;
    let cell: Token[] = [];
    for (const token of inner) {
      if (token.type === 'punct') {
        if (['(', '[', '{'].includes(token.value)) level += 1;
        else if ([')', ']', '}'].includes(token.value)) level -= 1;
        else if (token.value === ',' && level === 0) {
          cells.push(cell[0]!);
          cell = [];
          continue;
        }
      }
      cell.push(token);
    }
    if (cell.length > 0) cells.push(cell[0]!);
    tuples.push(cells);
  }
  return tuples;
}

/** ⭐⭐ The name that the answer of the call is bound to. */
function bindingBefore(ctx: FileContext, index: number): string | null {
  let cursor = index - 1;
  // ⭐⭐ The receiver of the call (`uow`, `this.#pool`, `client`) is not
  // ⭐⭐ the name of the answer ⇒ and the walk passes it.
  while (cursor >= 0) {
    const token = ctx.tokens[cursor]!;
    if (token.type === 'punct' && token.value === '.') {
      cursor -= 1;
      continue;
    }
    if (token.type === 'name' && token.value !== 'await') {
      cursor -= 1;
      continue;
    }
    break;
  }
  if (ctx.tokens[cursor]?.value === 'await') cursor -= 1;
  if (ctx.tokens[cursor]?.value !== '=') return null;
  const name = ctx.tokens[cursor - 1];
  if (name === undefined || name.type !== 'name') return null;
  return name.value;
}

/** ⭐⭐ How the answer of a query is used. */
type Consumption = 'list' | 'one-row' | 'unknown';

/** ⭐⭐ The methods that take the whole collection of the rows. */
const COLLECTION_METHODS: ReadonlySet<string> = new Set([
  'map', 'filter', 'slice', 'forEach', 'some', 'every', 'find', 'findIndex',
  'sort', 'reduce', 'flatMap', 'concat', 'join', 'reverse',
]);

/** ⭐⭐ Read the way the rows of the answer are consumed. */
function consumptionOf(ctx: FileContext, call: QueryCall): Consumption {
  const binding = call.binding;
  if (binding === null) return 'unknown';
  const scope = scopeAt(ctx.scopes, call.offset);
  const from = scope === null ? 0 : scope.bodyStart;
  const to = scope === null ? ctx.text.length : scope.bodyEnd;

  let list = false;
  let oneRow = false;
  for (let index = 0; index < ctx.tokens.length; index += 1) {
    const token = ctx.tokens[index]!;
    if (token.type !== 'name' || token.value !== binding) continue;
    if (token.start < from || token.start > to) continue;
    if (ctx.tokens[index + 1]?.value !== '.') continue;
    const member = ctx.tokens[index + 2];
    if (member === undefined || member.type !== 'name') continue;

    if (member.value === 'rowCount') {
      // ⭐⭐ The code only counts the rows ⇒ and it does not read
      // ⭐⭐ the collection of the rows.
      oneRow = true;
      continue;
    }
    if (member.value !== 'rows') continue;

    const after = ctx.tokens[index + 3];
    if (after !== undefined && after.type === 'punct' && after.value === '[') {
      oneRow = true;
      continue;
    }
    if (after !== undefined && after.type === 'punct' && after.value === '.') {
      const method = ctx.tokens[index + 4];
      if (method === undefined || method.type !== 'name') continue;
      if (method.value === 'at') {
        oneRow = true;
        continue;
      }
      if (COLLECTION_METHODS.has(method.value)) {
        list = true;
        continue;
      }
      if (method.value === 'length') {
        // ⭐⭐ The code only COUNTS the rows ⇒ and a collection that
        // ⭐⭐ it walks or maps is a list (and that proof comes first).
        oneRow = true;
        continue;
      }
      // ⭐⭐ The other members do not tell that the answer is a list ⇒
      // ⭐⭐ ⇒ and they are not a signal.
      continue;
    }
    // ⭐⭐ The rows are used as a value (they are returned or they are
    // ⭐⭐ given to another function) ⇒ and that is a list.
    // ⭐⭐ The `of` of a `for` is the same proof.
    const before = ctx.tokens[index - 1]?.value;
    if (before === 'of') {
      list = true;
      continue;
    }
    list = true;
  }
  if (list) return 'list';
  if (oneRow) return 'one-row';
  return 'unknown';
}

// ------------------------------------------------------------ the ceiling of a statement

/** ⭐⭐ The answer of the ceiling of a limit of a statement. */
interface Ceiling {
  readonly present: boolean;
  readonly value: number | null;
  readonly readable: boolean;
  readonly source: string;
}

/** ⭐⭐ The ceiling of the limit of a statement. */
function ceilingOfLimit(
  limit: string | null,
  ctx: FileContext,
  holes: readonly string[],
  scope: FnScope | null = null,
): Ceiling {
  if (limit === null) {
    return { present: false, value: Infinity, readable: true, source: 'the statement has no limit' };
  }
  const text = limit.trim();
  if (text.length === 0) {
    return { present: true, value: null, readable: false, source: 'the limit of the statement is empty' };
  }
  // ⭐⭐ A number that the statement writes.
  const literal = /^(\d+)$/.exec(text);
  if (literal !== null) {
    const value = Number(literal[1]);
    return { present: true, value, readable: true, source: 'a number in the statement' };
  }
  // ⭐⭐ A hole of the template (the code that builds the limit).
  const hole = new RegExp(`${HOLE_MARK}(\\d+)${HOLE_MARK}`).exec(text);
  if (hole !== null) {
    const expression = holes[Number(hole[1])] ?? '';
    const range = ceilingOfExpression(expression, ctx, scope);
    if (range === null) {
      return { present: true, value: null, readable: false, source: `the code of the limit (\`${oneLine(expression)}\`) is not a value that the tool reads` };
    }
    return {
      present: true,
      value: range.hi === null ? null : range.hi,
      readable: range.hi !== null,
      source: `the code of the limit (\`${oneLine(expression)}\`)`,
    };
  }
  // ⭐⭐ A parameter of the statement (`limit $3`).
  const placeholder = /^\$(\d+)$/.exec(text);
  if (placeholder !== null) {
    return {
      present: true,
      value: null,
      readable: false,
      source: `the limit is the parameter ${placeholder[0]} and the tool does not read the values of the statement`,
    };
  }
  return { present: true, value: null, readable: false, source: `the limit \`${oneLine(text)}\` is not a value that the tool reads` };
}

/** ⭐⭐ The ceiling of an expression of the code (the name it holds). */
function ceilingOfExpression(expression: string, ctx: FileContext, scope: FnScope | null = null): Range | null {
  const text = expression.trim();
  if (text.length === 0) return null;
  if (/^\d+$/.test(text)) {
    const value = Number(text);
    return { lo: value, hi: value };
  }
  const binding = bindingOf(ctx, text, scope);
  if (binding !== undefined) return ceilingOfTokens(binding.tokens, ctx, scope);
  return null;
}

// ------------------------------------------------------------ the memory lists

/** ⭐⭐ One cut of a list of the memory. */
interface MemoryCall {
  readonly offset: number;
  readonly collection: string;
  readonly limitName: string;
}

/** ⭐⭐ The cuts of a list of the memory (the `slice(…)` that take a limit). */
function memoryCallsOf(ctx: FileContext): MemoryCall[] {
  const calls: MemoryCall[] = [];
  for (let index = 0; index < ctx.tokens.length; index += 1) {
    const token = ctx.tokens[index]!;
    if (token.type !== 'name' || token.value !== 'slice') continue;
    if (ctx.tokens[index - 1]?.value !== '.') continue;
    const open = index + 1;
    if (ctx.tokens[open]?.value !== '(') continue;
    const close = ctx.pairs.get(open);
    if (close === undefined) continue;
    const args = argumentsOf(ctx.tokens, open, close);
    if (args.length < 2) continue;
    const limitToken = args[1]!.find((item) => item.type === 'name' && item.value === 'limit');
    if (limitToken === undefined) continue;
    // ⭐⭐ The collection is the text that stands before the `.slice(`.
    const receiver: Token[] = [];
    let cursor = index - 2;
    while (cursor >= 0) {
      const item = ctx.tokens[cursor]!;
      if (item.type === 'punct' && [';', '{', '}', ')', '(', '[', ',', '=', '=>'].includes(item.value)) break;
      receiver.unshift(item);
      cursor -= 1;
    }
    // ⭐⭐ The words that stand before the collection are not a part of
    // ⭐⭐ it (`return all.slice(…)` ⇒ the collection is `all`).
    while (receiver.length > 0 && receiver[0]!.type === 'name' && ['return', 'await', 'yield'].includes(receiver[0]!.value)) {
      receiver.shift();
    }
    const collection = receiver.map((item) => item.value).join(' ').trim();
    if (collection.length === 0) continue;
    calls.push({ offset: token.start, collection, limitName: 'limit' });
  }
  return calls;
}

/** ⭐⭐ The comparator that the list of the memory uses (when there is one). */
function comparatorOf(ctx: FileContext, call: MemoryCall): string | null {
  const scope = scopeAt(ctx.scopes, call.offset);
  const from = scope === null ? 0 : scope.bodyStart;
  const to = scope === null ? ctx.text.length : scope.bodyEnd;

  // ⭐⭐① THE COLLECTION IS SORTED WHERE IT IS BUILT
  //   `const all = … .sort(compareSummaries)` ⇒ and the comparator
  //   is the name that the call of the sort carries.
  const binding = bindingOf(ctx, call.collection, scope);
  if (binding !== undefined) {
    for (let index = 0; index < binding.tokens.length; index += 1) {
      const token = binding.tokens[index]!;
      if (token.type !== 'name' || token.value !== 'sort') continue;
      if (binding.tokens[index - 1]?.value !== '.') continue;
      if (binding.tokens[index + 1]?.value !== '(') continue;
      const name = binding.tokens[index + 2];
      if (name !== undefined && name.type === 'name') return name.value;
    }
  }

  // ⭐⭐② THE COLLECTION IS SORTED BY A STATEMENT OF THE SCOPE
  //   `items.sort(compareItems)` ⇒ and the sort must come before
  //   the cut of the page.
  for (let index = 0; index < ctx.tokens.length; index += 1) {
    const token = ctx.tokens[index]!;
    if (token.type !== 'name' || token.value !== 'sort') continue;
    if (token.start < from || token.start > to) continue;
    if (token.start > call.offset) continue;
    if (ctx.tokens[index - 1]?.value !== '.') continue;
    const receiver = ctx.tokens[index - 2];
    if (receiver === undefined || receiver.type !== 'name') continue;
    if (receiver.value !== call.collection) continue;
    if (ctx.tokens[index + 1]?.value !== '(') continue;
    const name = ctx.tokens[index + 2];
    if (name !== undefined && name.type === 'name') return name.value;
  }
  return null;
}

/** ⭐⭐ The fields that the comparator compares (the last one is the tiebreaker). */
export function comparedFields(ctx: FileContext, comparator: string): string[] {
  const local = ctx.functions.get(comparator);
  if (local === undefined) return [];
  const fields: string[] = [];
  for (const expression of local.returns) {
    for (let index = 0; index < expression.length - 1; index += 1) {
      const token = expression[index]!;
      if (token.type !== 'name') continue;
      if (expression[index + 1]?.value !== '.') continue;
      const field = expression[index + 2];
      if (field === undefined || field.type !== 'name') continue;
      fields.push(field.value);
    }
  }
  return fields;
}

/** ⭐⭐ Is the field an identity of a row (a key of the schema)? */
export function fieldIsIdentity(field: string, schema: Schema): boolean {
  const name = field.toLowerCase();
  if (schema.keyColumns.has(name)) return true;
  if (!name.endsWith('_ref')) return false;
  const prefix = name.slice(0, -'_ref'.length);
  for (const table of schema.tables.values()) {
    if (table.name !== `${prefix}s` && table.name !== prefix) continue;
    for (const key of table.keys) {
      const columns = key.split(',');
      if (columns.includes('ref')) return true;
    }
  }
  return false;
}

// ------------------------------------------------------------ the scan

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
          if (entry.name === 'node_modules') continue;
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

/** ⭐⭐⭐ THE SCAN OF THE TREE. */
export function scanRoot(root: string, folders: readonly string[] = SCANNED_FOLDERS): PaginationReport {
  const schema = readSchema(root);
  const sites: PaginationSite[] = [];
  let sqlFiles = 0;
  let memoryFiles = 0;

  const files = filesOf(root, folders);
  for (const absolute of files) {
    const ctx = readContext(root, absolute);
    const calls = queryCallsOf(ctx);
    const memories = memoryCallsOf(ctx);
    if (calls.length > 0) sqlFiles += 1;
    if (memories.length > 0) memoryFiles += 1;

    for (const call of calls) {
      const site = sqlSiteOf(ctx, call, schema);
      if (site !== null) sites.push(site);
    }
    for (const call of memories) {
      sites.push(memorySiteOf(ctx, call, schema));
    }
  }

  sites.sort((left, right) => left.file.localeCompare(right.file) || left.line - right.line || left.family.localeCompare(right.family));

  const byVerdict: Record<PaginationVerdict, number> = {
    'bounded-ordered': 0,
    'bounded-unordered': 0,
    unbounded: 0,
    unanalysable: 0,
  };
  for (const site of sites) byVerdict[site.verdict] += 1;

  const violations = sites.filter((site) => site.verdict !== 'bounded-ordered' || !site.ceilingAccepted).length;
  const aboveCeiling = sites.filter(
    (site) =>
      site.limitReadable &&
      site.limitCeiling !== null &&
      Number.isFinite(site.limitCeiling) &&
      site.limitCeiling > MAX_LIMIT,
  ).length;

  return {
    root,
    folders: [...folders],
    files: files.length,
    filesWithList: new Set(sites.map((site) => site.file)).size,
    sqlFiles,
    memoryFiles,
    maxLimit: MAX_LIMIT,
    sites,
    byVerdict,
    violations,
    aboveCeiling,
  };
}

/** ⭐⭐ The site of a statement of SQL (null when it does not answer with a list). */
function sqlSiteOf(ctx: FileContext, call: QueryCall, schema: Schema): PaginationSite | null {
  const scope = scopeAt(ctx.scopes, call.offset);
  const functionName = displayNameOf(scope);
  const line = lineOf(ctx.text, call.offset);

  // ⭐⭐ An answer that nobody binds is an answer that nobody reads
  // ⭐⭐ ⇒ and it cannot be a list of the code.
  if (call.binding === null) return null;
  const consumption = consumptionOf(ctx, call);
  if (consumption === 'one-row') return null;

  // ⭐⭐⭐ THE STATEMENTS THAT THE SITE MAY RUN.
  const candidates: { sql: string; holes: readonly string[] }[] = [];
  if (call.sqlToken !== null) {
    candidates.push({ sql: call.sqlToken.value, holes: call.sqlToken.holes ?? [] });
  } else if (call.firstArgName !== null) {
    const held = dataHeldSql(ctx, call.firstArgName);
    if (held !== null) {
      for (const statement of held) candidates.push({ sql: statement, holes: [] });
    }
  }

  if (candidates.length === 0) {
    return {
      file: ctx.file,
      line,
      family: 'sql',
      function: functionName,
      verdict: 'unanalysable',
      limitPresent: false,
      limitCeiling: null,
      limitReadable: false,
      ceilingAccepted: false,
      orderBy: null,
      orderProved: false,
      reason: 'the statement is not a literal of the file ⇒ the tool cannot read it.',
    };
  }

  const verdicts: PaginationVerdict[] = [];
  let ceiling: Ceiling = { present: false, value: null, readable: true, source: 'the statement has no limit' };
  let order: OrderInfo | null = null;
  let list = false;

  for (const candidate of candidates) {
    const statement = parseSql(candidate.sql);
    // ⭐⭐ A write returns one row (`returning`) ⇒ and it is not a list.
    if (statement.kind === 'write' || statement.kind === 'other') continue;
    // ⭐⭐ A statement that reads no table gives one row.
    if (statement.tables.length === 0) continue;
    // ⭐⭐ A statement that takes one row is not a list.
    if (statement.singleRow) continue;
    list = true;
    const limit = ceilingOfLimit(statement.limit, ctx, candidate.holes, scope);
    const readOrder = orderOf(ctx, statement, candidate.holes, schema, scope);
    if (!limit.readable || limit.value === null) {
      verdicts.push('unanalysable');
      ceiling = limit;
      continue;
    }
    if (limit.value === Infinity) {
      verdicts.push('unbounded');
      ceiling = limit;
      continue;
    }
    ceiling = limit;
    if (readOrder === null) {
      verdicts.push('bounded-unordered');
      continue;
    }
    if (!readOrder.proved) {
      verdicts.push('bounded-unordered');
      order = readOrder;
      continue;
    }
    order = readOrder;
    verdicts.push('bounded-ordered');
  }

  if (!list) return null;
  if (verdicts.length === 0) {
    verdicts.push('unanalysable');
  }

  const worst = verdicts.reduce((left, right) => (rankOf(right) > rankOf(left) ? right : left));
  const accepted = ceiling.readable && ceiling.value !== null && ceiling.value <= MAX_LIMIT;
  const reason = reasonOf(worst, ceiling, order, ctx);

  return {
    file: ctx.file,
    line,
    family: 'sql',
    function: functionName,
    verdict: worst,
    limitPresent: ceiling.present,
    limitCeiling:
      ceiling.readable && ceiling.value !== null && Number.isFinite(ceiling.value) ? ceiling.value : null,
    limitReadable: ceiling.readable,
    ceilingAccepted: accepted,
    orderBy: order === null ? null : order.clause,
    orderProved: order !== null && order.proved,
    reason,
  };
}

/** ⭐⭐ The rank of a verdict (the worst one wins). */
function rankOf(verdict: PaginationVerdict): number {
  if (verdict === 'bounded-ordered') return 0;
  if (verdict === 'bounded-unordered') return 1;
  if (verdict === 'unbounded') return 2;
  return 3;
}

/** ⭐⭐ The sentence that says why the verdict is what it is. */
function reasonOf(verdict: PaginationVerdict, ceiling: Ceiling, order: OrderInfo | null, ctx: FileContext): string {
  if (verdict === 'unanalysable') {
    if (!ceiling.readable) {
      return `the tool cannot read the ceiling of the list (${ceiling.source}) ⇒ and it cannot prove that the list is bounded.`;
    }
    if (order !== null && !order.proved) {
      return `the order of the list ends with \`${order.term}\` ⇒ ${order.reason}`;
    }
    return 'the tool cannot answer for this list ⇒ and it cannot prove that the list is bounded and ordered.';
  }
  if (verdict === 'unbounded') {
    return 'the list has no ceiling that the code reads ⇒ the client may ask for every row.';
  }
  if (verdict === 'bounded-unordered') {
    if (!ceiling.readable || ceiling.value === null) {
      return 'the list has a ceiling that the tool cannot read ⇒ the order is reported apart.';
    }
    if (ceiling.value > MAX_LIMIT) {
      return `the ceiling of the list is ${ceiling.value} and it is above the accepted ceiling ${MAX_LIMIT} ⇒ the list is reported.`;
    }
    if (order === null) {
      return 'the list has no order ⇒ the rows may move between two pages.';
    }
    return `the order of the list ends with \`${order.term}\` ⇒ ${order.reason}`;
  }
  if (ceiling.value !== null && ceiling.value > MAX_LIMIT) {
    return `the ceiling of the list is ${ceiling.value} and it is above the accepted ceiling ${MAX_LIMIT} ⇒ the list is reported.`;
  }
  return `the ceiling of the list is ${ceiling.value} and the order ends with a tiebreaker that the schema proves unique ⇒ the list is bounded and ordered.`;
}

/** ⭐⭐ The order of a statement (the clause and the proof of the tiebreaker). */
interface OrderInfo {
  readonly clause: string;
  readonly term: string | null;
  readonly proved: boolean;
  readonly reason: string;
}

/** ⭐⭐ Read the order of a statement and prove its tiebreaker. */
function orderOf(
  ctx: FileContext,
  statement: SqlStatement,
  holes: readonly string[],
  schema: Schema,
  scope: FnScope | null,
): OrderInfo | null {
  if (statement.orderBy === null) return null;
  const clause = statement.orderBy.trim();
  if (clause.length === 0) return null;

  const alternatives = orderAlternatives(ctx, clause, holes, scope);
  if (alternatives === null) {
    return { clause: oneLine(clause), term: null, proved: false, reason: 'the tool cannot read the order that the code builds' };
  }
  const shown = alternatives
    .map((item) => item.replace(new RegExp(`${HOLE_MARK}(\\d+)${HOLE_MARK}`, 'g'), (_all, index: string) => holes[Number(index)] ?? '?'))
    .join(' | ');

  let proved = false;
  let reason = '';
  let term: string | null = null;
  for (const alternative of alternatives) {
    const last = tiebreakerOf(alternative);
    if (last === null) {
      return { clause: oneLine(shown), term: null, proved: false, reason: 'the order has no term' };
    }
    term = last;
    const proof = tiebreakerIsUnique(last, statement.tables, schema);
    if (!proof.proved) {
      return { clause: oneLine(shown), term: last, proved: false, reason: proof.reason };
    }
    proved = true;
    reason = proof.reason;
  }
  return { clause: oneLine(shown), term, proved, reason };
}

/** ⭐⭐ The alternatives of an order that the code builds. */
function orderAlternatives(
  ctx: FileContext,
  clause: string,
  holes: readonly string[],
  scope: FnScope | null,
): string[] | null {
  const hole = new RegExp(`${HOLE_MARK}(\\d+)${HOLE_MARK}`).exec(clause);
  if (hole === null) return [clause];
  const expression = holes[Number(hole[1])] ?? '';
  const name = expression.trim();
  const binding = bindingOf(ctx, name, scope);
  if (binding === undefined) return null;
  const alternatives: string[] = [];
  for (let index = 0; index < binding.tokens.length; index += 1) {
    const token = binding.tokens[index]!;
    if (token.type !== 'str' && token.type !== 'tmpl') continue;
    const before = binding.tokens[index - 1]?.value;
    if (before !== '?' && before !== ':' && before !== '=') continue;
    alternatives.push(token.value);
  }
  if (alternatives.length === 0) return null;
  return alternatives;
}

/** ⭐⭐ The site of a list of the memory. */
function memorySiteOf(ctx: FileContext, call: MemoryCall, schema: Schema): PaginationSite {
  const scope = scopeAt(ctx.scopes, call.offset);
  const functionName = displayNameOf(scope);
  const line = lineOf(ctx.text, call.offset);
  const binding = bindingOf(ctx, call.limitName, scope);
  const range = binding === undefined ? null : ceilingOfTokens(binding.tokens, ctx, scope);

  const comparator = comparatorOf(ctx, call);
  const fields = comparator === null ? [] : comparedFields(ctx, comparator);
  const tiebreaker = fields.length > 0 ? fields[fields.length - 1]! : null;
  const identity = tiebreaker !== null && fieldIsIdentity(tiebreaker, schema);

  const accepted = range !== null && range.hi !== null && range.hi <= MAX_LIMIT;

  let verdict: PaginationVerdict;
  let reason: string;
  if (range === null) {
    verdict = 'unanalysable';
    reason = `the code of the limit is not a value that the tool reads ⇒ and it cannot prove that the list is bounded.`;
  } else if (range.hi === null) {
    verdict = 'unanalysable';
    reason = 'the tool cannot tell the ceiling of the list ⇒ and it cannot prove that the list is bounded.';
  } else if (range.hi === Infinity) {
    verdict = 'unbounded';
    reason = 'the list has no ceiling that the code reads ⇒ the client may ask for every row.';
  } else if (!accepted) {
    verdict = 'bounded-unordered';
    reason = `the ceiling of the list is ${range.hi} and it is above the accepted ceiling ${MAX_LIMIT} ⇒ the list is reported.`;
  } else if (comparator === null) {
    verdict = 'bounded-unordered';
    reason = 'the collection is not sorted before the cut ⇒ the rows may move between two pages.';
  } else if (!identity) {
    verdict = 'bounded-unordered';
    reason = `the comparator \`${comparator}\` does not end with a key that the schema proves unique ⇒ the tool cannot prove that the order does not move.`;
  } else {
    verdict = 'bounded-ordered';
    reason = `the ceiling of the list is ${range.hi} and the comparator \`${comparator}\` ends with \`${tiebreaker}\` that the schema proves an identity ⇒ the list is bounded and ordered.`;
  }

  return {
    file: ctx.file,
    line,
    family: 'memory',
    function: functionName,
    verdict,
    limitPresent: true,
    limitCeiling:
      range !== null && range.hi !== null && Number.isFinite(range.hi) ? range.hi : null,
    limitReadable: range !== null && range.hi !== null,
    ceilingAccepted: accepted,
    orderBy: comparator,
    orderProved: comparator !== null && identity,
    reason,
  };
}

// ------------------------------------------------------------ the report

/** ⭐⭐ The report as text (one block per site). */
export function formatReport(report: PaginationReport): string {
  const lines: string[] = [];
  lines.push(
    `pagination-check · ${report.files} files read · ${report.filesWithList} files with a list · ${report.sqlFiles} files with a statement of SQL · ${report.memoryFiles} files with a list of the memory`,
  );
  lines.push(
    `bounded-ordered ${report.byVerdict['bounded-ordered']} · bounded-unordered ${report.byVerdict['bounded-unordered']}` +
      ` · unbounded ${report.byVerdict.unbounded} · unanalysable ${report.byVerdict.unanalysable}` +
      ` · the ceiling above the accepted one (${report.maxLimit}): ${report.aboveCeiling}`,
  );
  for (const site of report.sites) {
    lines.push('');
    lines.push(`${site.file}:${site.line}  ${site.function}  ${site.family}  ${site.verdict.toUpperCase()}`);
    lines.push(`  ${site.reason}`);
    const limit = !site.limitPresent
      ? '(no limit)'
      : !site.limitReadable
        ? '(the tool cannot read it)'
        : site.limitCeiling === null
          ? '(no ceiling)'
          : String(site.limitCeiling);
    lines.push(
      `  the limit: ${limit} · the ceiling is accepted: ${site.ceilingAccepted ? 'yes' : 'no'}` +
        ` · the order: ${site.orderBy ?? '(no order)'}`,
    );
  }
  return lines.join('\n');
}

// ------------------------------------------------------------ the command

/** ⭐⭐ Is this file the one that was asked for on the command line? */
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
      process.stdout.write('usage: pagination-check [--json] [--root <dir>] [--folders a,b]\n');
      return 0;
    }
    if (argument === '--root') {
      const value = argv[index + 1];
      if (value === undefined) {
        process.stderr.write('pagination-check: --root needs a directory\n');
        return 2;
      }
      root = nodePath.resolve(process.cwd(), value);
      index += 1;
      continue;
    }
    if (argument === '--folders') {
      const value = argv[index + 1];
      if (value === undefined) {
        process.stderr.write('pagination-check: --folders needs a list\n');
        return 2;
      }
      folders = value.split(',').map((item) => item.trim()).filter((item) => item.length > 0);
      index += 1;
      continue;
    }
    process.stderr.write(`pagination-check: unknown argument \`${argument}\n`);
    return 2;
  }
  if (!fs.existsSync(root)) {
    process.stderr.write(`pagination-check: the path \`${root}\` does not exist\n`);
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
