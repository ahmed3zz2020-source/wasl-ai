// ============================================================
// WASL AI — pf-32 — the guard of the API documentation
// ------------------------------------------------------------
// ⭐⭐ WHAT THIS FILE IS
//   ONE command that compares the published API documentation
//   (`docs/api/openapi.yaml`) with the routes the server really
//   registers (`server/api/server.ts`) ⇒ ⭐⭐ and it exits 1 with
//   a precise diff when the two disagree.
//
// ⭐ THE COMMANDS
//   node --experimental-strip-types tools/api-spec-drift.ts
//   node --experimental-strip-types tools/api-spec-drift.ts \
//        --spec docs/api/openapi.yaml --server server/api/server.ts
//
// ⭐⭐ THE FOUR DRIFTS IT REPORTS
//   ① a route the code registers and the spec does not declare;
//   ② a route the spec declares and the code no longer registers;
//   ③ a method that does not match on a path both sides know;
//   ④ an auth that does not match (none · bearer · bearer-or-anonymous).
//
// ⭐⭐ WHERE EVERYTHING COMES FROM (nothing is assumed)
//   ⭐ The ROUTES come from the SOURCE of the router: the tool reads
//     the `if (method === ...)` registrations of `#route` and the
//     `UI_FILES` allow list ⇒ ⭐⭐ so a route nobody documented is a
//     failure and never a silent omission.
//   ⭐ The AUTH comes from the same source: the position of every
//     registration against the line that resolves the session
//     (`#requestContext`) ⇒ ⭐⭐ so the spec cannot claim "public"
//     for a route that needs a bearer token.
//   ⭐ The SPEC is read with a SMALL FOCUSED READER (the first part of
//     this file) that understands exactly the YAML subset the spec
//     uses ⇒ ⭐⭐ and it refuses anything it does not understand ⇒ ⭐
//     a wrong reading is never silent.
//
// ⛔ No network. ⛔ No database. ⛔ Node built-ins only.
// ============================================================

import fs from 'node:fs';
import path from 'node:path';

export type AuthMode = 'none' | 'bearer' | 'bearer-or-anonymous';

export type DriftKind =
  | 'route-missing-from-spec'
  | 'route-not-in-code'
  | 'method-mismatch'
  | 'auth-mismatch';

export interface CodeRoute {
  readonly method: string;
  readonly path: string;
  readonly auth: AuthMode;
  readonly line: number;
  readonly file: string;
}

export interface SpecRoute {
  readonly method: string;
  readonly path: string;
  readonly auth: AuthMode | 'unknown';
  readonly security: string;
  readonly line: number;
}

export interface DriftFinding {
  readonly kind: DriftKind;
  readonly route: string;
  readonly detail: string;
}

export interface DriftReport {
  readonly ok: boolean;
  readonly codeRoutes: number;
  readonly specRoutes: number;
  readonly findings: DriftFinding[];
  readonly errors: string[];
}

// ============================================================
// PART 1 — THE FOCUSED YAML READER
// ------------------------------------------------------------
// ⭐ It understands the subset that `docs/api/openapi.yaml` uses:
//   block mappings · block sequences · plain / quoted scalars ·
//   empty flow (`[]` and `{}`) · simple flow collections · the
//   literal block scalar (`|`) and the folded one (`>`) · comments.
// ⛔ Anything else is an ERROR (never a silent misreading).
// ============================================================

export type YamlValue = string | number | boolean | null | YamlValue[] | YamlMapping;

export interface YamlMapping {
  readonly [key: string]: YamlValue;
}

class YamlError extends Error {
  line: number;
  constructor(message: string, line: number) {
    super(`${message} (line ${line})`);
    this.name = 'YamlError';
    this.line = line;
  }
}

interface YamlCursor {
  readonly lines: string[];
  index: number;
}

/** ⭐ Remove a trailing comment — a `#` that starts the line or follows a space. */
function stripComment(raw: string): string {
  let out = '';
  let quote: string | null = null;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i]!;
    if (quote !== null) {
      out += ch;
      if (ch === '\\' && quote === '"') {
        const next = raw[i + 1];
        if (next !== undefined) {
          out += next;
          i += 1;
        }
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      out += ch;
      continue;
    }
    if (ch === '#' && (i === 0 || raw[i - 1] === ' ' || raw[i - 1] === '\t')) break;
    out += ch;
  }
  return out;
}

/** ⭐ The next line that carries something (blank lines and comments are skipped). */
function peek(cursor: YamlCursor): { indent: number; text: string; number: number } | null {
  while (cursor.index < cursor.lines.length) {
    const raw = cursor.lines[cursor.index]!;
    const stripped = stripComment(raw);
    if (stripped.trim() === '') {
      cursor.index += 1;
      continue;
    }
    const indent = stripped.length - stripped.trimStart().length;
    return { indent, text: stripped.trim(), number: cursor.index + 1 };
  }
  return null;
}

function unquote(text: string): string {
  if (text.length >= 2 && text[0] === '"' && text[text.length - 1] === '"') {
    try {
      return JSON.parse(text) as string;
    } catch {
      return text.slice(1, -1);
    }
  }
  if (text.length >= 2 && text[0] === "'" && text[text.length - 1] === "'") {
    return text.slice(1, -1).replace(/''/g, "'");
  }
  return text;
}

/** ⭐ Split `key: value` — the separator is a colon that ends the line or follows a space. */
function splitKey(text: string, line: number): { key: string; rest: string } {
  let quote: string | null = null;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!;
    if (quote !== null) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === ':' && (i + 1 === text.length || text[i + 1] === ' ')) {
      return { key: unquote(text.slice(0, i).trim()), rest: text.slice(i + 1).trim() };
    }
  }
  throw new YamlError(`no key separator in "${text}"`, line);
}

function readQuoted(text: string, start: number, line: number): { value: string; end: number } {
  const quote = text[start]!;
  let out = '';
  let i = start + 1;
  while (i < text.length) {
    const ch = text[i]!;
    if (quote === '"' && ch === '\\') {
      const next = text[i + 1] ?? '';
      const escapes: Record<string, string> = {
        n: '\n',
        t: '\t',
        r: '\r',
        '"': '"',
        '\\': '\\',
        '/': '/',
      };
      out += escapes[next] ?? next;
      i += 2;
      continue;
    }
    if (ch === quote) {
      if (quote === "'" && text[i + 1] === "'") {
        out += "'";
        i += 2;
        continue;
      }
      return { value: out, end: i + 1 };
    }
    out += ch;
    i += 1;
  }
  throw new YamlError('an unterminated quoted string', line);
}

function parseScalar(text: string, line: number): YamlValue {
  const trimmed = text.trim();
  if (trimmed === '' || trimmed === 'null' || trimmed === '~') return null;
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;
  if (trimmed.startsWith('"') || trimmed.startsWith("'")) {
    const quoted = readQuoted(trimmed, 0, line);
    if (quoted.end !== trimmed.length) {
      throw new YamlError('a trailing text after the quoted scalar', line);
    }
    return quoted.value;
  }
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) return parseFlow(trimmed, line);
  if (/^-?\d+$/.test(trimmed)) return Number(trimmed);
  if (/^-?\d+\.\d+$/.test(trimmed)) return Number(trimmed);
  return trimmed;
}

/** ⭐ The flow collections: `[a, b]` and `{a: b}` (the reader of the spec uses them). */
function parseFlow(text: string, line: number): YamlValue {
  let pos = 0;
  const skipSpaces = (): void => {
    while (pos < text.length && /\s/.test(text[pos]!)) pos += 1;
  };
  const readKey = (): string => {
    skipSpaces();
    const ch = text[pos];
    if (ch === '"' || ch === "'") {
      const quoted = readQuoted(text, pos, line);
      pos = quoted.end;
      return quoted.value;
    }
    let end = pos;
    while (end < text.length && text[end] !== ':') end += 1;
    const key = text.slice(pos, end).trim();
    pos = end;
    return key;
  };
  const readValue = (): YamlValue => {
    skipSpaces();
    const ch = text[pos];
    if (ch === undefined) throw new YamlError('an unterminated flow collection', line);
    if (ch === '[') {
      pos += 1;
      const items: YamlValue[] = [];
      skipSpaces();
      if (text[pos] === ']') {
        pos += 1;
        return items;
      }
      while (true) {
        items.push(readValue());
        skipSpaces();
        if (text[pos] === ',') {
          pos += 1;
          continue;
        }
        if (text[pos] === ']') {
          pos += 1;
          return items;
        }
        throw new YamlError('a flow sequence needs a comma or a bracket', line);
      }
    }
    if (ch === '{') {
      pos += 1;
      const map: Record<string, YamlValue> = {};
      skipSpaces();
      if (text[pos] === '}') {
        pos += 1;
        return map;
      }
      while (true) {
        const key = readKey();
        skipSpaces();
        if (text[pos] !== ':') throw new YamlError('a flow mapping needs a colon', line);
        pos += 1;
        map[key] = readValue();
        skipSpaces();
        if (text[pos] === ',') {
          pos += 1;
          continue;
        }
        if (text[pos] === '}') {
          pos += 1;
          return map;
        }
        throw new YamlError('a flow mapping needs a comma or a brace', line);
      }
    }
    if (ch === '"' || ch === "'") {
      const quoted = readQuoted(text, pos, line);
      pos = quoted.end;
      return quoted.value;
    }
    let end = pos;
    while (end < text.length && !',]}'.includes(text[end]!)) end += 1;
    const plain = text.slice(pos, end).trim();
    pos = end;
    return parseScalar(plain, line);
  };
  const value = readValue();
  skipSpaces();
  if (pos !== text.length) throw new YamlError('a trailing text after the flow collection', line);
  return value;
}

/** ⭐ The literal (`|`) and the folded (`>`) block scalars. */
function readBlockScalar(cursor: YamlCursor, marker: string, parentIndent: number, line: number): string {
  const literal = marker[0] === '|';
  const chomp = marker.length > 1 ? marker[1] : '';
  const collected: string[] = [];
  let contentIndent = -1;
  while (cursor.index < cursor.lines.length) {
    const raw = cursor.lines[cursor.index]!;
    if (raw.trim() === '') {
      collected.push('');
      cursor.index += 1;
      continue;
    }
    const indent = raw.length - raw.trimStart().length;
    if (indent <= parentIndent) break;
    if (contentIndent < 0) contentIndent = indent;
    collected.push(raw.slice(contentIndent));
    cursor.index += 1;
  }
  let end = collected.length;
  while (end > 0 && collected[end - 1] === '') end -= 1;
  const trailing = collected.length - end;
  const body = collected.slice(0, end);
  let text: string;
  if (literal) {
    text = body.join('\n');
  } else {
    const folded: string[] = [];
    let buffer = '';
    for (const part of body) {
      if (part === '') {
        folded.push(buffer);
        buffer = '';
        folded.push('');
        continue;
      }
      buffer = buffer === '' ? part : `${buffer} ${part}`;
    }
    folded.push(buffer);
    text = folded.join('\n');
  }
  if (chomp === '-') return text;
  if (chomp === '+') return `${text}\n${'\n'.repeat(trailing)}`;
  return `${text}\n`;
}

function parseBlock(cursor: YamlCursor, indent: number): YamlValue {
  const head = peek(cursor);
  if (!head) return null;
  if (head.text === '-' || head.text.startsWith('- ')) return parseSequence(cursor, head.indent);
  return parseMapping(cursor, head.indent);
}

function parseMapping(cursor: YamlCursor, indent: number): YamlMapping {
  const map: Record<string, YamlValue> = {};
  while (true) {
    const head = peek(cursor);
    if (!head || head.indent < indent) break;
    if (head.indent > indent) {
      throw new YamlError(`an unexpected indentation (${head.indent} instead of ${indent})`, head.number);
    }
    if (head.text === '-' || head.text.startsWith('- ')) break;
    const split = splitKey(head.text, head.number);
    cursor.index += 1;
    map[split.key] = parseValue(cursor, split.rest, indent, head.number);
  }
  return map;
}

function parseSequence(cursor: YamlCursor, indent: number): YamlValue[] {
  const items: YamlValue[] = [];
  while (true) {
    const head = peek(cursor);
    if (!head || head.indent < indent) break;
    if (head.indent > indent) {
      throw new YamlError(`an unexpected indentation (${head.indent} instead of ${indent})`, head.number);
    }
    if (!(head.text === '-' || head.text.startsWith('- '))) break;
    const raw = cursor.lines[cursor.index]!;
    const dashColumn = raw.indexOf('-', indent);
    let contentColumn = dashColumn + 1;
    while (contentColumn < raw.length && raw[contentColumn] === ' ') contentColumn += 1;
    const content = raw.slice(contentColumn).trim();
    if (content === '') {
      cursor.index += 1;
      const next = peek(cursor);
      if (next && next.indent > indent) items.push(parseBlock(cursor, next.indent));
      else items.push(null);
      continue;
    }
    let isMapping = false;
    try {
      splitKey(content, head.number);
      isMapping = true;
    } catch {
      isMapping = false;
    }
    if (isMapping) {
      cursor.lines[cursor.index] = ' '.repeat(contentColumn) + content;
      items.push(parseMapping(cursor, contentColumn));
      continue;
    }
    cursor.index += 1;
    items.push(parseScalar(content, head.number));
  }
  return items;
}

function parseValue(cursor: YamlCursor, rest: string, parentIndent: number, line: number): YamlValue {
  if (rest === '') {
    const head = peek(cursor);
    if (head && head.indent > parentIndent) return parseBlock(cursor, head.indent);
    return null;
  }
  if (/^[|>][+-]?$/.test(rest)) return readBlockScalar(cursor, rest, parentIndent, line);
  return parseScalar(rest, line);
}

/** ⭐ Read a YAML document (the subset above). */
export function readYaml(source: string): YamlValue {
  const cursor: YamlCursor = { lines: source.split(/\r?\n/), index: 0 };
  const head = peek(cursor);
  if (!head) return null;
  return parseBlock(cursor, head.indent);
}

// ============================================================
// PART 2 — THE ROUTES OF THE CODE
// ------------------------------------------------------------
// ⭐ The reader of the router: it finds the body of `#route`, walks
//   the `if (method === ...)` registrations, and rebuilds the path of
//   every one of them from the segments of the router.
// ⛔ It never guesses: a registration whose shape it does not know is
//   an ERROR, so a new route can never pass unseen.
// ============================================================

const HTTP_METHODS = ['get', 'put', 'post', 'delete', 'patch', 'head', 'options', 'trace'];

interface IfFrame {
  line: number;
  method: string | null;
  literalPaths: string[] | null;
  uiFiles: boolean;
  segments: Map<number, string>;
  params: Set<number>;
  length: number | null;
  depthBefore: number;
  bodyStart: number;
  bodyEnd: number;
  parent: IfFrame | null;
  /** ⭐ The names of the parameters that THIS frame declares. */
  paramNames: Map<number, string>;
}

/** ⭐ The braces of a line, ignoring the strings and the comments. */
function braceDelta(raw: string): number {
  let delta = 0;
  let quote: string | null = null;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i]!;
    if (quote !== null) {
      if (ch === '\\' && quote === '"') {
        i += 1;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      continue;
    }
    if (ch === '/' && raw[i + 1] === '/') break;
    if (ch === '{') delta += 1;
    else if (ch === '}') delta -= 1;
  }
  return delta;
}

/** ⭐ The body of a method: from the `{` that opens it to the `}` that closes it. */
function methodBody(source: string, signature: RegExp): { text: string; startLine: number } {
  const found = signature.exec(source);
  if (!found) throw new Error('the router was not found in this file');
  const open = source.indexOf('{', found.index + found[0].length);
  if (open < 0) throw new Error('the body of the router was not found');
  let depth = 0;
  let quote: string | null = null;
  for (let i = open; i < source.length; i += 1) {
    const ch = source[i]!;
    if (quote !== null) {
      if (ch === '\\' && quote === '"') {
        i += 1;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      continue;
    }
    if (ch === '/' && source[i + 1] === '/') {
      const end = source.indexOf('\n', i);
      i = end < 0 ? source.length : end;
      continue;
    }
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        const text = source.slice(open + 1, i);
        const startLine = source.slice(0, open).split('\n').length;
        return { text, startLine };
      }
    }
  }
  throw new Error('the body of the router is not closed');
}

/** ⭐ The allow list of the console files (`UI_FILES`). */
function uiFilePaths(source: string): string[] {
  const found = /const\s+UI_FILES[^=]*=\s*Object\.freeze\(\s*\{/.exec(source);
  if (!found) return [];
  const open = source.indexOf('{', found.index + found[0].length - 1);
  let depth = 0;
  for (let i = open; i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) {
        const body = source.slice(open + 1, i);
        const paths: string[] = [];
        const pattern = /'([^']+)'\s*:\s*\{\s*file\s*:/g;
        let match = pattern.exec(body);
        while (match) {
          paths.push(match[1]!);
          match = pattern.exec(body);
        }
        return paths;
      }
    }
  }
  return [];
}

/** ⭐ Parse the condition of a registration. */
function parseCondition(condition: string): {
  method: string | null;
  literalPaths: string[] | null;
  uiFiles: boolean;
  segments: Map<number, string>;
  params: Set<number>;
  length: number | null;
} {
  const methodMatch = /method\s*===\s*'([A-Z]+)'/.exec(condition);
  const literalPaths: string[] = [];
  const pathPattern = /path\s*===\s*'([^']*)'/g;
  let pathMatch = pathPattern.exec(condition);
  while (pathMatch) {
    literalPaths.push(pathMatch[1]!);
    pathMatch = pathPattern.exec(condition);
  }
  const segments = new Map<number, string>();
  const segmentPattern = /segments\[(\d+)\]\s*===\s*'([^']*)'/g;
  let segmentMatch = segmentPattern.exec(condition);
  while (segmentMatch) {
    segments.set(Number(segmentMatch[1]), segmentMatch[2]!);
    segmentMatch = segmentPattern.exec(condition);
  }
  const params = new Set<number>();
  const paramPattern = /segments\[(\d+)\](?!\s*===)/g;
  let paramMatch = paramPattern.exec(condition);
  while (paramMatch) {
    params.add(Number(paramMatch[1]));
    paramMatch = paramPattern.exec(condition);
  }
  const lengthMatch = /segments\.length\s*===\s*(\d+)/.exec(condition);
  return {
    method: methodMatch ? methodMatch[1]! : null,
    literalPaths: literalPaths.length > 0 ? literalPaths : null,
    uiFiles: /UI_FILES\s*\[/.test(condition),
    segments,
    params,
    length: lengthMatch ? Number(lengthMatch[1]) : null,
  };
}

/** ⭐ The path of a registration, rebuilt from the segments of the router. */
function buildPath(frame: IfFrame, base: string): string | null {
  const chain: IfFrame[] = [];
  let cursor: IfFrame | null = frame;
  while (cursor) {
    chain.unshift(cursor);
    cursor = cursor.parent;
  }
  const segments = new Map<number, string>();
  const params = new Set<number>();
  let length: number | null = null;
  for (const item of chain) {
    for (const [index, value] of item.segments) segments.set(index, value);
    for (const index of item.params) params.add(index);
    if (item.length !== null) length = length === null ? item.length : Math.max(length, item.length);
  }
  let maxIndex = -1;
  for (const index of segments.keys()) maxIndex = Math.max(maxIndex, index);
  for (const index of params) maxIndex = Math.max(maxIndex, index);
  const total = length ?? maxIndex + 1;
  const parts: string[] = [base];
  for (let index = 1; index < total; index += 1) {
    if (segments.has(index)) {
      parts.push(`/${segments.get(index)}`);
      continue;
    }
    if (!params.has(index)) return null;
    // ⭐ The name of the parameter belongs to the frame that DECLARES it
    //   (the innermost one that mentions it) ⇒ two branches may use the
    //   same position for two different parameters.
    let name = 'param';
    for (const item of chain.slice().reverse()) {
      if (!item.params.has(index)) continue;
      const found = item.paramNames.get(index);
      if (found !== undefined) {
        name = found;
        break;
      }
    }
    parts.push(`/{${name}}`);
  }
  return parts.join('');
}

/** ⭐ The name of a path parameter, read from the line that decodes it. */
function paramNamesOf(bodyLines: string[]): Map<number, string> {
  const names = new Map<number, string>();
  const text = bodyLines.join('\n');
  const pattern = /const\s+([A-Za-z_][A-Za-z0-9_]*)\s*=\s*decodeURIComponent\(\s*segments\[(\d+)\]/g;
  let match = pattern.exec(text);
  while (match) {
    names.set(Number(match[2]), match[1]!);
    match = pattern.exec(text);
  }
  return names;
}

/** ⭐ The routes the code really registers. */
export function extractRoutesFromSource(source: string, file: string): {
  routes: CodeRoute[];
  errors: string[];
} {
  const errors: string[] = [];
  let body: { text: string; startLine: number };
  try {
    body = methodBody(source, /async\s+#route\s*\(/);
  } catch (error) {
    return { routes: [], errors: [(error as Error).message] };
  }
  const bodyLines = body.text.split('\n');
  const frames: IfFrame[] = [];
  const stack: IfFrame[] = [];
  let depth = 0;
  for (let index = 0; index < bodyLines.length; index += 1) {
    const raw = bodyLines[index]!;
    const text = raw.trim();
    const conditionMatch = /^if\s*\((.*)\)\s*\{$/.exec(text);
    let frame: IfFrame | null = null;
    if (conditionMatch) {
      const parsed = parseCondition(conditionMatch[1]!);
      frame = {
        line: body.startLine + index,
        method: parsed.method,
        literalPaths: parsed.literalPaths,
        uiFiles: parsed.uiFiles,
        segments: parsed.segments,
        params: parsed.params,
        length: parsed.length,
        depthBefore: depth,
        bodyStart: index + 1,
        bodyEnd: index + 1,
        parent: stack.length > 0 ? stack[stack.length - 1]! : null,
        paramNames: new Map<number, string>(),
      };
      stack.push(frame);
      frames.push(frame);
    }
    depth += braceDelta(raw);
    if (frame) frame.bodyStart = index + 1;
    while (stack.length > 0 && stack[stack.length - 1]!.depthBefore >= depth) {
      const closed = stack.pop()!;
      closed.bodyEnd = index;
    }
  }

  const registrations = frames.filter((frame) => frame.method !== null);
  const methodOccurrences = (body.text.match(/method\s*===\s*'[A-Z]+'/g) ?? []).length;
  if (methodOccurrences !== registrations.length) {
    errors.push(
      `the router has ${methodOccurrences} registrations of a method but the reader found ${registrations.length} ⇒ the shape of the router changed and the reader must be taught the new shape`,
    );
  }

  const baseMatch = /segments\[0\]\s*!==\s*'([^']+)'/.exec(body.text);
  const base = baseMatch ? `/${baseMatch[1]}` : '/api';

  const sessionMatch = /const\s+context\s*=\s*await\s+this\.#requestContext\(req\)/.exec(body.text);
  if (!sessionMatch) {
    errors.push('the line that resolves the session was not found ⇒ the auth of the routes is unknown');
  }
  const sessionLine = sessionMatch
    ? body.startLine + body.text.slice(0, sessionMatch.index).split('\n').length - 1
    : Number.POSITIVE_INFINITY;

  const routes: CodeRoute[] = [];
  const uiPaths = uiFilePaths(source);
  // ⭐ The name of every parameter (read from the line that decodes it).
  //   The frame that DECLARES a parameter is the one that holds the line.
  for (const frame of frames) {
    frame.paramNames = paramNamesOf(bodyLines.slice(frame.bodyStart, frame.bodyEnd + 1));
  }
  const seen = new Set<string>();
  for (const frame of registrations) {
    const method = frame.method!;
    const bodyText = bodyLines.slice(frame.bodyStart, frame.bodyEnd + 1).join('\n');
    let auth: AuthMode;
    if (bodyText.includes('#requestContext')) auth = 'bearer-or-anonymous';
    else if (frame.line < sessionLine) auth = 'none';
    else auth = 'bearer';

    let paths: string[];
    if (frame.uiFiles) {
      paths = uiPaths;
    } else if (frame.literalPaths) {
      paths = frame.literalPaths;
    } else {
      const built = buildPath(frame, base);
      if (built === null) {
        errors.push(`the registration at line ${frame.line} has a shape the reader does not understand`);
        continue;
      }
      paths = [built];
    }
    for (const raw of paths) {
      // ⭐ The router removes the trailing slash ⇒ two spellings of one path
      //   are ONE route (the reader keeps the first one it saw).
      const normalized = raw.length > 1 ? raw.replace(/\/+$/, '') : raw;
      const key = `${method} ${normalized}`;
      if (seen.has(key)) continue;
      seen.add(key);
      routes.push({ method, path: normalized, auth, line: frame.line, file });
    }
  }
  routes.sort((left, right) =>
    left.path === right.path
      ? left.method.localeCompare(right.method)
      : left.path.localeCompare(right.path),
  );
  return { routes, errors };
}

// ============================================================
// PART 3 — THE ROUTES OF THE SPEC
// ============================================================

/** ⭐ The auth that a `security` entry declares. */
export function authOfSecurity(security: YamlValue): { mode: AuthMode | 'unknown'; raw: string } {
  if (!Array.isArray(security)) return { mode: 'unknown', raw: JSON.stringify(security) };
  const required = security.filter(
    (entry) =>
      entry !== null &&
      typeof entry === 'object' &&
      !Array.isArray(entry) &&
      Object.keys(entry).length > 0,
  );
  const anonymous = security.some(
    (entry) =>
      entry !== null &&
      typeof entry === 'object' &&
      !Array.isArray(entry) &&
      Object.keys(entry).length === 0,
  );
  if (required.length === 0 && !anonymous) return { mode: 'none', raw: '[]' };
  if (required.length === 1) {
    const keys = Object.keys(required[0] as YamlMapping);
    if (keys.length === 1 && keys[0] === 'bearerAuth') {
      return anonymous
        ? { mode: 'bearer-or-anonymous', raw: JSON.stringify(security) }
        : { mode: 'bearer', raw: JSON.stringify(security) };
    }
  }
  return { mode: 'unknown', raw: JSON.stringify(security) };
}

/** ⭐ The line of a path key inside the spec (for the report). */
function lineOfPathKey(specText: string, pathKey: string): number {
  const lines = specText.split(/\r?\n/);
  const index = lines.findIndex((line) => {
    const trimmed = line.trim();
    return trimmed === `${pathKey}:` || trimmed === `"${pathKey}":` || trimmed === `'${pathKey}':`;
  });
  return index >= 0 ? index + 1 : 0;
}

/** ⭐ Every `$ref` of the document must point at something that exists. */
export function findBrokenRefs(document: YamlValue): string[] {
  const broken: string[] = [];
  const walk = (node: YamlValue): void => {
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    if (node === null || typeof node !== 'object') return;
    const mapping = node as YamlMapping;
    for (const [key, value] of Object.entries(mapping)) {
      if (key === '$ref' && typeof value === 'string' && value.startsWith('#/')) {
        if (!resolvePointer(document, value)) broken.push(value);
        continue;
      }
      walk(value);
    }
  };
  walk(document);
  return broken;
}

/** ⭐ Follow a JSON pointer inside the document. */
function resolvePointer(document: YamlValue, pointer: string): YamlValue | undefined {
  const parts = pointer.slice(2).split('/');
  let cursor: YamlValue = document;
  for (const raw of parts) {
    if (cursor === null || typeof cursor !== 'object' || Array.isArray(cursor)) return undefined;
    const key = raw.replace(/~1/g, '/').replace(/~0/g, '~');
    cursor = (cursor as YamlMapping)[key];
    if (cursor === undefined) return undefined;
  }
  return cursor;
}

/** ⭐ The routes the spec declares. */
export function extractRoutesFromSpec(specText: string): {
  routes: SpecRoute[];
  errors: string[];
} {
  const errors: string[] = [];
  let document: YamlValue;
  try {
    document = readYaml(specText);
  } catch (error) {
    return { routes: [], errors: [`the spec could not be read: ${(error as Error).message}`] };
  }
  if (document === null || typeof document !== 'object' || Array.isArray(document)) {
    return { routes: [], errors: ['the spec is empty or it is not a mapping'] };
  }
  const root = document as YamlMapping;
  const version = root['openapi'];
  if (typeof version !== 'string' || !version.startsWith('3.1')) {
    errors.push(`the spec does not declare an OpenAPI 3.1 version (it declares ${JSON.stringify(version)})`);
  }
  for (const broken of findBrokenRefs(document)) {
    errors.push(`the spec points at "${broken}" and that target does not exist`);
  }
  const paths = root['paths'];
  if (paths === null || paths === undefined || typeof paths !== 'object' || Array.isArray(paths)) {
    errors.push('the spec has no paths');
    return { routes: [], errors };
  }
  const globalSecurity = root['security'];
  const routes: SpecRoute[] = [];
  for (const [pathKey, item] of Object.entries(paths as YamlMapping)) {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) {
      errors.push(`the path ${pathKey} is not a mapping`);
      continue;
    }
    const operations = item as YamlMapping;
    for (const method of HTTP_METHODS) {
      const operation = operations[method];
      if (operation === null || operation === undefined) continue;
      const operationObject =
        typeof operation === 'object' && !Array.isArray(operation)
          ? (operation as YamlMapping)
          : ({} as YamlMapping);
      const declared = operationObject['security'];
      const security = declared !== undefined && declared !== null ? declared : globalSecurity ?? [];
      const auth = authOfSecurity(security);
      routes.push({
        method: method.toUpperCase(),
        path: pathKey,
        auth: auth.mode,
        security: auth.raw,
        line: lineOfPathKey(specText, pathKey),
      });
    }
  }
  routes.sort((left, right) =>
    left.path === right.path
      ? left.method.localeCompare(right.method)
      : left.path.localeCompare(right.path),
  );
  return { routes, errors };
}

// ============================================================
// PART 4 — THE COMPARISON
// ============================================================

/** ⭐ The comparison key: the trailing slash and the name of the parameter do not matter. */
export function normalizePath(path: string): string {
  const trimmed = path.length > 1 ? path.replace(/\/+$/, '') : path;
  return trimmed.replace(/\{[^}]*\}/g, '{}');
}

function groupByPath(routes: readonly { path: string }[]): Map<string, typeof routes> {
  const groups = new Map<string, typeof routes>();
  for (const route of routes) {
    const key = normalizePath(route.path);
    const bucket = groups.get(key);
    if (bucket) bucket.push(route);
    else groups.set(key, [route]);
  }
  return groups;
}

/** ⭐ The diff between the code and the spec. */
export function compareRoutes(
  codeRoutes: readonly CodeRoute[],
  specRoutes: readonly SpecRoute[],
): DriftFinding[] {
  const findings: DriftFinding[] = [];
  const codeByPath = groupByPath(codeRoutes);
  const specByPath = groupByPath(specRoutes);

  for (const [key, codeGroup] of codeByPath) {
    const specGroup = specByPath.get(key);
    if (!specGroup) {
      for (const route of codeGroup) {
        findings.push({
          kind: 'route-missing-from-spec',
          route: `${route.method} ${route.path}`,
          detail: `the code registers it at ${route.file}:${route.line} but the spec has no path for it`,
        });
      }
      continue;
    }
    const codeMethods = new Map(codeGroup.map((route) => [route.method, route]));
    const specMethods = new Map(specGroup.map((route) => [route.method, route]));
    for (const [method, route] of codeMethods) {
      const spec = specMethods.get(method);
      if (!spec) {
        const others = [...specMethods.keys()].join(', ') || 'none';
        findings.push({
          kind: 'method-mismatch',
          route: `${route.method} ${route.path}`,
          detail: `the code registers it at ${route.file}:${route.line} but the spec declares only ${others} on this path`,
        });
        continue;
      }
      if (route.auth !== spec.auth) {
        findings.push({
          kind: 'auth-mismatch',
          route: `${route.method} ${route.path}`,
          detail: `the code needs "${route.auth}" but the spec declares "${spec.auth}" (${spec.security})`,
        });
      }
    }
    for (const [method, spec] of specMethods) {
      if (codeMethods.has(method)) continue;
      const others = [...codeMethods.keys()].join(', ') || 'none';
      findings.push({
        kind: 'method-mismatch',
        route: `${method} ${spec.path}`,
        detail: `the spec declares it but the code registers only ${others} on this path`,
      });
    }
  }

  for (const [key, specGroup] of specByPath) {
    if (codeByPath.has(key)) continue;
    for (const route of specGroup) {
      findings.push({
        kind: 'route-not-in-code',
        route: `${route.method} ${route.path}`,
        detail:
          route.line > 0
            ? `the spec declares it at line ${route.line} but the code does not register it`
            : 'the spec declares it but the code does not register it',
      });
    }
  }
  return findings;
}

// ============================================================
// PART 5 — THE COMMAND
// ============================================================

export interface DriftOptions {
  readonly root?: string;
  readonly specPath?: string;
  readonly serverPath?: string;
}

export const DEFAULT_SPEC_PATH = 'docs/api/openapi.yaml';
export const DEFAULT_SERVER_PATH = 'server/api/server.ts';

/** ⭐ The whole check: read the two files, compare them, and report. */
export function runDriftCheck(options: DriftOptions = {}): DriftReport {
  const root = options.root ?? path.resolve(import.meta.dirname, '..');
  const specPath = options.specPath ?? path.join(root, DEFAULT_SPEC_PATH);
  const serverPath = options.serverPath ?? path.join(root, DEFAULT_SERVER_PATH);
  const errors: string[] = [];

  let specText = '';
  try {
    specText = fs.readFileSync(specPath, 'utf8');
  } catch (error) {
    errors.push(`the spec could not be read (${specPath}): ${(error as Error).message}`);
  }
  let serverText = '';
  try {
    serverText = fs.readFileSync(serverPath, 'utf8');
  } catch (error) {
    errors.push(`the server could not be read (${serverPath}): ${(error as Error).message}`);
  }
  if (errors.length > 0) {
    return { ok: false, codeRoutes: 0, specRoutes: 0, findings: [], errors };
  }

  const serverLabel = path.relative(root, serverPath) || serverPath;
  const code = extractRoutesFromSource(serverText, serverLabel);
  const spec = extractRoutesFromSpec(specText);
  const findings = compareRoutes(code.routes, spec.routes);
  const allErrors = [...code.errors, ...spec.errors];
  return {
    ok: findings.length === 0 && allErrors.length === 0,
    codeRoutes: code.routes.length,
    specRoutes: spec.routes.length,
    findings,
    errors: allErrors,
  };
}

/** ⭐ The report, as it is printed. */
export function formatReport(report: DriftReport): string {
  const lines: string[] = [];
  for (const error of report.errors) lines.push(`  ⛔ ${error}`);
  for (const finding of report.findings) {
    lines.push(`  ⛔ [${finding.kind}] ${finding.route} — ${finding.detail}`);
  }
  if (report.ok) {
    lines.push(
      `✅ the documentation matches the code — ${report.codeRoutes} routes in the code · ${report.specRoutes} in the spec · 0 drift`,
    );
    return lines.join('\n');
  }
  lines.push(
    `⛔ the documentation drifted from the code — ${report.findings.length} findings · ${report.codeRoutes} routes in the code · ${report.specRoutes} in the spec`,
  );
  return lines.join('\n');
}

function parseArgs(argv: readonly string[]): { options: DriftOptions; quiet: boolean; help: boolean } {
  const options: { root?: string; specPath?: string; serverPath?: string } = {};
  let quiet = false;
  let help = false;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]!;
    if (argument === '--quiet') quiet = true;
    else if (argument === '--help' || argument === '-h') help = true;
    else if (argument === '--root') options.root = argv[++index];
    else if (argument === '--spec') options.specPath = argv[++index];
    else if (argument === '--server') options.serverPath = argv[++index];
    else throw new Error(`an unknown argument: ${argument}`);
  }
  return { options, quiet, help };
}

function main(argv: readonly string[]): number {
  let parsed: { options: DriftOptions; quiet: boolean; help: boolean };
  try {
    parsed = parseArgs(argv);
  } catch (error) {
    process.stderr.write(`⛔ ${(error as Error).message}\n`);
    return 2;
  }
  if (parsed.help) {
    process.stdout.write(
      [
        'the guard of the API documentation',
        '',
        '  node --experimental-strip-types tools/api-spec-drift.ts [--root <dir>] [--spec <file>] [--server <file>] [--quiet]',
        '',
        `  the default spec:   ${DEFAULT_SPEC_PATH}`,
        `  the default server: ${DEFAULT_SERVER_PATH}`,
        '',
        '  the exit code: 0 (the documentation matches) · 1 (a drift) · 2 (the check could not run)',
        '',
      ].join('\n'),
    );
    return 0;
  }
  const report = runDriftCheck(parsed.options);
  if (parsed.quiet) {
    if (!report.ok) {
      for (const error of report.errors) process.stderr.write(`⛔ ${error}\n`);
      for (const finding of report.findings) {
        process.stderr.write(`⛔ [${finding.kind}] ${finding.route} — ${finding.detail}\n`);
      }
    }
  } else {
    process.stdout.write(`${formatReport(report)}\n`);
  }
  if (report.errors.length > 0) return 2;
  return report.ok ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  process.exit(main(process.argv.slice(2)));
}
