// ============================================================
// WASL AI — wave 9 / w9-3 — the guard of the idempotency
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE DOES
//   It reads the routes of `server/api/server.ts` and it finds
//   EVERY WRITE PATH of the server, then it classifies each one:
//   ① `guaranteed`     the route converges when the request is
//                      repeated (a natural key, an explicit
//                      idempotency key, a version precondition, a
//                      convergent write, a guarded execution or a
//                      refusal of the domain);
//   ② `not-guaranteed`  the route does NOT converge: a repeated
//                      request can write a second time;
//   ③ `not-a-write`     the route writes no row of the business
//                      data (it reads, or it writes only the audit).
//
// ⭐⭐⭐ THE RULE OF THE GUARD
//   A mechanism that depends on a key the client MAY omit does
//   not prove anything: the server invents a random key when the
//   key is missing, and a random key never converges.
//   ⭐⭐⭐ So a key that carries a RANDOM fallback makes the
//   mechanism CONDITIONAL, and a conditional mechanism does not
//   make a route `guaranteed`.
//   ⭐⭐⭐ A key with no fallback is REQUIRED (the route refuses
//   the request without it) and a key with a CONSTANT fallback
//   is always the same ⇒ both of them converge.
//
// ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT
//   0 = no write path without a guarantee · 1 = at least one
//   write path without a guarantee · 2 = a bad call (the file of
//   the routes is not there).
//
// ⭐⭐⭐ THE LIMIT IS EXPLICIT
//   ⛔ The guard reads the SOURCE of the server: it never opens a
//      database and it never runs a request.
//   ⛔ A route that writes only the audit (`audit_events` and
//      `read_audit_events`) is NOT a write path of the business
//      data ⇒ it is reported as `not-a-write`.
//   ⛔ The tables of the audit are the trail of the attempts: a
//      second attempt MUST leave a second row there.
//
// ⭐⭐⭐ THE GUARD NEVER GUESSES
//   ⛔ It never writes a file of the repository (the patch is the
//      supervisor's job).
//   ⭐⭐ Every number it prints comes from a real file of the tree.
// ============================================================

import fs from 'node:fs';
import nodePath from 'node:path';

// ------------------------------------------------------------ the proposal

/** ⭐⭐⭐ THE PROPOSAL of the wave nine — the patch that makes the key of the idempotency mandatory. */
export const IDEMPOTENCY_PROPOSAL = nodePath.join('proposed', 'idempotency-key-required.patch');

/** ⭐⭐⭐ THE GENERATOR of the proposal — the script that rebuilds it from the file of today. */
export const IDEMPOTENCY_PROPOSAL_GENERATOR = nodePath.join('proposed', 'generate-idempotency-patch.mjs');

/** ⭐⭐⭐ THE STATE of a proposal against the tree that it was made for. */
export type ProposalState = 'applied' | 'open' | 'stale' | 'missing';

/** ⭐⭐⭐ WHAT THE GUARD READS OF A PROPOSAL. */
export interface ProposalReading {
  /** ⭐ The path of the proposal, relative to the root. */
  readonly proposal: string;
  /** ⭐ The file of the tree that the proposal changes. */
  readonly target: string;
  /** ⭐ The number of the lines that the proposal adds. */
  readonly added: number;
  /** ⭐ The number of the lines that the proposal removes. */
  readonly removed: number;
  /** ⭐ The state of the proposal against the tree of today. */
  readonly state: ProposalState;
  /** ⭐ The sentence that says what the state is. */
  readonly detail: string;
}

/** ⭐⭐⭐ WHAT THE GUARD READS OF THE GENERATOR of a proposal. */
export interface GeneratorReading {
  /** ⭐ The path of the generator, relative to the root. */
  readonly generator: string;
  /** ⭐ Does the generator name the file that the proposal changes? */
  readonly namesTarget: boolean;
  /** ⭐ Does the generator name the patch that the proposal is? */
  readonly namesPatch: boolean;
  /** ⭐ The sentence that says what the generator agrees with. */
  readonly detail: string;
}

/**
* ⭐⭐⭐ THE READING OF A PROPOSAL — a unified diff and the tree of today.
* ⭐⭐ WHY: ⭐⭐ a proposal is a promise about a file ⇒ ⭐⭐ and a promise
* ⭐⭐ that the file does not keep any more is a STALE proposal ⇒ ⭐⭐ and
* ⭐⭐ a stale proposal is a trap for the owner ⇒ ⭐⭐ so the guard reads
* ⭐⭐ the diff and the file and it says which of the three states it is:
* ⭐⭐   ① `applied` every line that the proposal adds is in the tree ⇒
* ⭐⭐      the change is already there ⇒
* ⭐⭐   ② `open`    every line that the proposal removes is still in the
* ⭐⭐      tree ⇒ the change is still to be made ⇒
* ⭐⭐   ③ `stale`   neither ⇒ the file moved and the proposal must be
* ⭐⭐      rebuilt by its generator ⇒
*/
export function readProposal(root: string, relative: string): ProposalReading {
  const absolute = nodePath.join(root, relative);
  if (!fs.existsSync(absolute)) {
    return {
      proposal: relative,
      target: '',
      added: 0,
      removed: 0,
      state: 'missing',
      detail: 'the proposal is not on the disk',
    };
  }
  const added: string[] = [];
  const removed: string[] = [];
  let target = '';
  for (const line of fs.readFileSync(absolute, 'utf8').split('\n')) {
    if (line.startsWith('--- a/')) {
      target = line.slice('--- a/'.length).trim();
      continue;
    }
    if (line.startsWith('+++ b/') || line.startsWith('@@')) continue;
    if (line.startsWith('+')) {
      const text = line.slice(1);
      if (text.trim() !== '') added.push(text);
      continue;
    }
    if (line.startsWith('-')) {
      const text = line.slice(1);
      if (text.trim() !== '') removed.push(text);
      continue;
    }
  }
  const targetFile = nodePath.join(root, target);
  if (target === '' || !fs.existsSync(targetFile)) {
    return {
      proposal: relative,
      target,
      added: added.length,
      removed: removed.length,
      state: 'stale',
      detail: `the file of the proposal (${target}) is not on the disk`,
    };
  }
  const text = fs.readFileSync(targetFile, 'utf8');
  const allAdded = added.length > 0 && added.every((line) => text.includes(line));
  const allRemoved = removed.length > 0 && removed.every((line) => text.includes(line));
  if (allAdded) {
    return {
      proposal: relative,
      target,
      added: added.length,
      removed: removed.length,
      state: 'applied',
      detail: `every line that the proposal adds (${added.length}) is in ${target}`,
    };
  }
  if (allRemoved) {
    return {
      proposal: relative,
      target,
      added: added.length,
      removed: removed.length,
      state: 'open',
      detail: `every line that the proposal removes (${removed.length}) is still in ${target}`,
    };
  }
  return {
    proposal: relative,
    target,
    added: added.length,
    removed: removed.length,
    state: 'stale',
    detail: `the file ${target} moved: the proposal must be rebuilt by its generator`,
  };
}

/**
* ⭐⭐⭐ THE READING OF THE GENERATOR of a proposal.
* ⭐⭐ WHY: ⭐⭐ the generator is the promise that the proposal can be
* ⭐⭐ rebuilt ⇒ ⭐⭐ and a generator that builds another patch is a
* ⭐⭐ generator that lies ⇒ ⭐⭐ so the guard reads it and it checks
* ⭐⭐ the two names that matter: the file it reads and the patch it
* ⭐⭐ writes.
*/
export function readGenerator(
  root: string,
  relative: string,
  proposal: ProposalReading,
): GeneratorReading {
  const absolute = nodePath.join(root, relative);
  if (!fs.existsSync(absolute)) {
    return {
      generator: relative,
      namesTarget: false,
      namesPatch: false,
      detail: 'the generator of the proposal is not on the disk',
    };
  }
  const text = fs.readFileSync(absolute, 'utf8');
  const namesTarget = proposal.target !== '' && text.includes(proposal.target);
  const namesPatch = text.includes(nodePath.basename(proposal.proposal));
  return {
    generator: relative,
    namesTarget,
    namesPatch,
    detail:
      namesTarget && namesPatch
        ? `it builds ${nodePath.basename(proposal.proposal)} from ${proposal.target}`
        : namesTarget
          ? `it names ${proposal.target} but not the patch of the proposal`
          : 'it does not name the file that the proposal changes',
  };
}
// ------------------------------------------------------------ the model

/** ⭐⭐ The class of one route (the three classes of the contract). */
export type IdempotencyClass = 'guaranteed' | 'not-guaranteed' | 'not-a-write';

/** ⭐⭐ The mechanism that makes a route converge. */
export type Mechanism =
  | 'natural-key'
  | 'explicit-key'
  | 'precondition'
  | 'convergent'
  | 'guarded-execution'
  | 'refusal';

/** ⭐⭐ One route of the server and what the guard found in it. */
export interface RouteFinding {
  /** ⭐ The file of the route, relative to the root that was scanned. */
  readonly file: string;
  /** ⭐ The line of the route (1-based). */
  readonly line: number;
  /** ⭐ The method of the route. */
  readonly method: string;
  /** ⭐ The path of the route (the parameters are `:name`). */
  readonly path: string;
  /** ⭐ The name of the handler that serves the route. */
  readonly handler: string;
  /** ⭐ The class of the route. */
  readonly klass: IdempotencyClass;
  /** ⭐ The mechanism that carries the guarantee (empty when there is none). */
  readonly mechanism: Mechanism | null;
  /** ⭐ The key of the mechanism (empty when the mechanism has no key). */
  readonly key: string;
  /** ⭐ The tables of the business data that the route writes. */
  readonly writes: readonly string[];
  /** ⭐ The sentence that says why the class is what it is. */
  readonly reason: string;
}

/** ⭐⭐ The result of one run of the guard. */
export interface GuardReport {
  /** ⭐ The root that was scanned. */
  readonly root: string;
  /** ⭐ The file of the routes, relative to the root. */
  readonly file: string;
  /** ⭐ Every route that the guard found. */
  readonly routes: number;
  /** ⭐ The routes of a method that may write. */
  readonly writeRoutes: number;
  /** ⭐ The number of the routes per class. */
  readonly byClass: Readonly<Record<IdempotencyClass, number>>;
  /** ⭐ The number of the write paths without a guarantee. */
  readonly notGuaranteed: number;
  /** ⭐ The routes whose handler the guard did not find (the tree is incomplete). */
  readonly unresolved: number;
  /** ⭐ The findings, in the order of the file. */
  readonly findings: readonly RouteFinding[];
  /** ⭐⭐⭐ The state of the proposal of the wave nine against the tree of today. */
  readonly proposal: ProposalReading;
  /** ⭐⭐⭐ What the generator of the proposal agrees with. */
  readonly generator: GeneratorReading;
}

// ------------------------------------------------------------ the tokens

/** ⭐⭐ The file that holds the routes of the server. */
export const SERVER_ROUTES_FILE = 'server/api/server.ts';

/** ⭐⭐ The tables of the audit: a trail of the attempts, not business data. */
export const AUDIT_TABLES: ReadonlySet<string> = new Set(['audit_events', 'read_audit_events']);

/** ⭐⭐ The methods that may write. */
export const WRITE_METHODS: ReadonlySet<string> = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** ⭐⭐ The refusal codes that the domain raises when it refuses a repeat. */
export const DOMAIN_REFUSALS: readonly string[] = [
  'assignment_unchanged',
  'transition_not_allowed',
  'transition_requires_assignee',
  'state_terminal',
];

/** ⭐⭐ The refusal codes that depend on a value the request may omit. */
export const CONDITIONAL_REFUSALS: readonly string[] = ['state_conflict'];

/** ⭐⭐ The refusal codes that the duplicate of a key raises. */
export const DUPLICATE_REFUSALS: readonly string[] = [
  'message_duplicate',
  'message_conflict',
  'conversation_exists',
];

/** ⭐⭐ The private methods of the server that never serve a route. */
const NOT_A_HANDLER: ReadonlySet<string> = new Set([
  'requestContext',
  'withTenantLock',
  'audit',
  'auditIn',
  'authorize',
  'authorizeTicket',
  'newBundle',
  'invalidate',
  'withinRoleScope',
  'ticketScope',
  'mayWriteTickets',
  'mayAssignTickets',
]);

/** ⭐⭐ The names of the code that are not a call to a function of the tree. */
const RESERVED: ReadonlySet<string> = new Set([
  'if',
  'for',
  'while',
  'switch',
  'catch',
  'return',
  'typeof',
  'await',
  'new',
  'function',
  'constructor',
  'require',
  'import',
  'as',
  'of',
  'in',
  'do',
  'else',
  'try',
  'throw',
  'case',
  'void',
  'delete',
  'instanceof',
  'yield',
  'super',
  'this',
]);

// ------------------------------------------------------------ the reading

/** ⭐⭐ Read a file of the tree and return its text (empty when it is not there). */
export function readText(file: string): string {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return '';
  }
}

/**
 * ⭐⭐ Find the closing brace of the block that opens at `open`.
 *   The scanner knows the strings and the comments ⇒ a brace of a
 *   text is never counted as a brace of the code.
 */
export function matchBrace(text: string, open: number): number {
  let depth = 0;
  let index = open;
  let inSingle = false;
  let inDouble = false;
  let inBacktick = false;
  let inLineComment = false;
  let inBlockComment = false;
  while (index < text.length) {
    const character = text[index]!;
    const next = text[index + 1];
    if (inLineComment) {
      if (character === '\n') inLineComment = false;
      index += 1;
      continue;
    }
    if (inBlockComment) {
      if (character === '*' && next === '/') {
        inBlockComment = false;
        index += 2;
        continue;
      }
      index += 1;
      continue;
    }
    if (inSingle) {
      if (character === '\\') {
        index += 2;
        continue;
      }
      if (character === "'") inSingle = false;
      index += 1;
      continue;
    }
    if (inDouble) {
      if (character === '\\') {
        index += 2;
        continue;
      }
      if (character === '"') inDouble = false;
      index += 1;
      continue;
    }
    if (inBacktick) {
      if (character === '\\') {
        index += 2;
        continue;
      }
      if (character === '`') {
        inBacktick = false;
        index += 1;
        continue;
      }
      if (character === '$' && next === '{') {
        const end = matchBrace(text, index + 1);
        if (end < 0) return -1;
        index = end + 1;
        continue;
      }
      index += 1;
      continue;
    }
    if (character === '/' && next === '/') {
      inLineComment = true;
      index += 2;
      continue;
    }
    if (character === '/' && next === '*') {
      inBlockComment = true;
      index += 2;
      continue;
    }
    if (character === "'") {
      inSingle = true;
      index += 1;
      continue;
    }
    if (character === '"') {
      inDouble = true;
      index += 1;
      continue;
    }
    if (character === '`') {
      inBacktick = true;
      index += 1;
      continue;
    }
    if (character === '{') {
      depth += 1;
      index += 1;
      continue;
    }
    if (character === '}') {
      depth -= 1;
      if (depth === 0) return index;
      index += 1;
      continue;
    }
    index += 1;
  }
  return -1;
}

/**
 * ⭐⭐ The brace that opens the body of a function.
 *   ⭐⭐⭐ The signature may hold braces of its own (a destructured
 *   parameter) ⇒ the scanner closes the list of the parameters
 *   first and only then looks for the brace of the body.
 */
export function bodyBrace(text: string, from: number): number {
  let index = from;
  let depth = 0;
  let started = false;
  let inSingle = false;
  let inDouble = false;
  let inBacktick = false;
  while (index < text.length) {
    const character = text[index]!;
    const next = text[index + 1];
    if (inSingle) {
      if (character === '\\') {
        index += 2;
        continue;
      }
      if (character === "'") inSingle = false;
      index += 1;
      continue;
    }
    if (inDouble) {
      if (character === '\\') {
        index += 2;
        continue;
      }
      if (character === '"') inDouble = false;
      index += 1;
      continue;
    }
    if (inBacktick) {
      if (character === '\\') {
        index += 2;
        continue;
      }
      if (character === '`') inBacktick = false;
      index += 1;
      continue;
    }
    if (character === '/' && next === '/') {
      const end = text.indexOf('\n', index);
      index = end < 0 ? text.length : end;
      continue;
    }
    if (character === '/' && next === '*') {
      const end = text.indexOf('*/', index);
      index = end < 0 ? text.length : end + 2;
      continue;
    }
    if (character === "'") {
      inSingle = true;
      index += 1;
      continue;
    }
    if (character === '"') {
      inDouble = true;
      index += 1;
      continue;
    }
    if (character === '`') {
      inBacktick = true;
      index += 1;
      continue;
    }
    if (character === '(') {
      depth += 1;
      started = true;
      index += 1;
      continue;
    }
    if (character === ')') {
      depth -= 1;
      if (started && depth === 0) {
        // ⭐⭐ The parameters are closed: the body opens after them.
        let scan = index + 1;
        while (scan < text.length && text[scan] !== '{') {
          if (text[scan] === ';') return -1;
          scan += 1;
        }
        return scan;
      }
      index += 1;
      continue;
    }
    index += 1;
  }
  return -1;
}

/** ⭐⭐ The body of a function: the text between the braces of its signature. */
export function functionBody(text: string, name: string): { body: string; line: number } | null {
  const patterns = name.startsWith('#')
    ? [new RegExp(`(?<![.\\w])(?:async\\s+)?${name}\\s*\\(`)]
    : [
        new RegExp(`(?:export\\s+)?(?:async\\s+)?function\\s+${name}\\s*\\(`),
        new RegExp(`(?:export\\s+)?const\\s+${name}\\s*=\\s*(?:async\\s*)?\\(`),
      ];
  for (const pattern of patterns) {
    const match = pattern.exec(text);
    if (!match) continue;
    const open = bodyBrace(text, match.index + match[0].length - 1);
    if (open < 0) continue;
    const close = matchBrace(text, open);
    if (close < 0) continue;
    return { body: text.slice(open + 1, close), line: text.slice(0, match.index).split('\n').length };
  }
  return null;
}

/** ⭐⭐ The imports of a file: the local name and the file that carries it. */
export function parseImports(text: string, folder: string): Map<string, string> {
  const map = new Map<string, string>();
  const pattern = /import\s+(?:type\s+)?\{([^}]*)\}\s*from\s*'([^']+)'/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    const names = match[1] ?? '';
    const source = match[2] ?? '';
    if (!source.startsWith('.')) continue;
    const file = nodePath.resolve(folder, source);
    for (const piece of names.split(',')) {
      const entry = piece.trim();
      if (entry.length === 0) continue;
      if (entry.startsWith('type ')) continue;
      const parts = entry.split(/\s+as\s+/);
      const local = (parts[1] ?? parts[0] ?? '').trim();
      if (local.length === 0) continue;
      map.set(local, file);
    }
  }
  return map;
}

// ------------------------------------------------------------ the routes

/** ⭐⭐ One route, before the guard looks at its body. */
export interface RawRoute {
  readonly method: string;
  readonly path: string;
  readonly line: number;
  readonly handler: string;
  readonly handlerKind: 'private' | 'imported';
}

/** ⭐⭐ A condition on a segment of the path, with the depth that holds it. */
interface SegmentCondition {
  readonly depth: number;
  readonly index: number;
  readonly value: string;
}

/** ⭐⭐ A parameter of the path, with the depth that holds it. */
interface ParameterBinding {
  readonly depth: number;
  readonly index: number;
  readonly name: string;
}

/** ⭐⭐ Turn a name of a variable into the name of a parameter (camel to snake). */
function parameterName(name: string): string {
  return name.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
}

/**
 * ⭐⭐⭐ FIND EVERY ROUTE OF THE SERVER
 *   The routes live in the method `#route` of the server: every one
 *   of them is an `if` that tests the method of the request.
 *   ⭐⭐ The path is built from the conditions on the segments: the
 *   literal segments (`segments[1] === 'tickets'`) and the dynamic
 *   ones (`const ref = decodeURIComponent(segments[2])`).
 */
export function extractRoutes(text: string, imports?: Map<string, string>): RawRoute[] {
  const known = imports ?? new Map<string, string>();
  // ⭐⭐ The DEFINITION of the method (the call site comes first in the file).
  const definition = /async\s+#route\s*\(/.exec(text);
  if (!definition) return [];
  const signature = definition.index + definition[0].length - 1;
  const open = text.indexOf('{', signature);
  if (open < 0) return [];
  const close = matchBrace(text, open);
  if (close < 0) return [];
  const body = text.slice(open + 1, close);
  const bodyStart = open + 1;
  const lines = body.split('\n');
  const routes: RawRoute[] = [];
  const segments: SegmentCondition[] = [];
  const parameters: ParameterBinding[] = [];
  let depth = 0;

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    while (segments.length > 0 && depth < (segments[segments.length - 1] as SegmentCondition).depth) {
      segments.pop();
    }
    while (parameters.length > 0 && depth < (parameters[parameters.length - 1] as ParameterBinding).depth) {
      parameters.pop();
    }

    const lineSegments: SegmentCondition[] = [];
    const segmentPattern = /segments\[(\d+)\]\s*===\s*'([^']+)'/g;
    let segmentMatch: RegExpExecArray | null;
    while ((segmentMatch = segmentPattern.exec(line)) !== null) {
      lineSegments.push({
        depth: depth + 1,
        index: Number(segmentMatch[1]),
        value: segmentMatch[2] ?? '',
      });
    }
    const binding = /const\s+(\w+)\s*=\s*decodeURIComponent\(\s*segments\[(\d+)\]\s*\)/.exec(line);
    if (binding) {
      // ⭐⭐ The binding lives in the block of the line: a line that
      // opens a block holds it in the block that it opens.
      parameters.push({
        depth: line.includes('{') ? depth + 1 : depth,
        index: Number(binding[2]),
        name: parameterName(binding[1] ?? 'id'),
      });
    }

    const method = /method\s*===\s*'(GET|POST|PUT|PATCH|DELETE)'/.exec(line);
    if (method) {
      const literal = /path\s*===\s*'([^']+)'/.exec(line);
      const length = /segments\.length\s*===\s*(\d+)/.exec(line);
      let path = literal ? (literal[1] ?? '/') : buildPath(segments, parameters, lineSegments, length);
      path = path.replace(/\/+$/, '') || '/';
      const block = blockOf(lines, index);
      const handler = findHandler(block, known);
      routes.push({
        method: method[1] ?? 'GET',
        path,
        line: text.slice(0, bodyStart).split('\n').length + index,
        handler: handler.name,
        handlerKind: handler.kind,
      });
    }

    for (const condition of lineSegments) segments.push(condition);
    depth += braceDelta(line);
  }
  return routes;
}

/** ⭐⭐ The net number of the braces of a line (the strings do not count). */
function braceDelta(line: string): number {
  let delta = 0;
  let inSingle = false;
  let inDouble = false;
  let inBacktick = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index]!;
    if (inSingle) {
      if (character === "'") inSingle = false;
      continue;
    }
    if (inDouble) {
      if (character === '"') inDouble = false;
      continue;
    }
    if (inBacktick) {
      if (character === '`') inBacktick = false;
      continue;
    }
    if (character === '/' && line[index + 1] === '/') break;
    if (character === "'") {
      inSingle = true;
      continue;
    }
    if (character === '"') {
      inDouble = true;
      continue;
    }
    if (character === '`') {
      inBacktick = true;
      continue;
    }
    if (character === '{') delta += 1;
    else if (character === '}') delta -= 1;
  }
  return delta;
}

/** ⭐⭐ The text of the block that opens on the line (the block of the route). */
function blockOf(lines: string[], start: number): string {
  let depth = 0;
  const parts: string[] = [];
  for (let index = start; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    parts.push(line);
    depth += braceDelta(line);
    if (depth <= 0 && index > start) break;
    if (depth <= 0 && index === start && line.includes('}')) break;
  }
  return parts.join('\n');
}

/** ⭐⭐ Build the path of a route from the conditions on the segments. */
function buildPath(
  segments: SegmentCondition[],
  parameters: ParameterBinding[],
  lineSegments: SegmentCondition[],
  length: RegExpExecArray | null,
): string {
  const literals = new Map<number, string>();
  for (const condition of [...segments, ...lineSegments]) literals.set(condition.index, condition.value);
  const names = new Map<number, string>();
  for (const binding of parameters) names.set(binding.index, binding.name);
  const indexes = [...literals.keys(), ...names.keys()];
  const count = length ? Number(length[1]) : indexes.length > 0 ? Math.max(...indexes) + 1 : 1;
  const parts = ['api'];
  for (let index = 1; index < count; index += 1) {
    const literal = literals.get(index);
    const parameter = names.get(index);
    parts.push(literal ?? (parameter ? `:${parameter}` : ':id'));
  }
  return `/${parts.join('/')}`;
}

/** ⭐⭐ The name of the handler that serves a route. */
function findHandler(block: string, imports: Map<string, string>): { name: string; kind: 'private' | 'imported' } {
  // ⭐⭐ The answer of the route is the one of the MAIN path: the
  // block of the `catch` belongs to the failure, not to the route.
  const main = block.split(/\bcatch\b/)[0] ?? block;
  const privateCalls = [...main.matchAll(/this\.(#\w+)\s*\(/g)].map((match) => match[1] ?? '');
  const candidates = privateCalls.filter((name) => !NOT_A_HANDLER.has(name.replace('#', '')));
  if (candidates.length > 0) {
    return { name: candidates[candidates.length - 1] as string, kind: 'private' };
  }
  const called = [...main.matchAll(/(?:^|[^\w.#$])([a-z][A-Za-z0-9_]*)\s*\(/g)].map((match) => match[1] ?? '');
  for (const name of called) {
    if (NOT_A_HANDLER.has(name)) continue;
    if (imports.has(name)) return { name, kind: 'imported' };
  }
  return { name: '', kind: 'private' };
}

// ------------------------------------------------------------ the evidence

/** ⭐⭐ One key that the request may carry. */
interface KeyEvidence {
  readonly name: string;
  /** ⭐⭐ The server invents a random key when the client omits it. */
  readonly randomFallback: boolean;
  /** ⭐⭐ The server invents the same key every time when the client omits it. */
  readonly constantFallback: boolean;
}

/** ⭐⭐ One statement that writes. */
interface WriteEvidence {
  readonly kind: 'insert' | 'update' | 'delete';
  readonly table: string;
  readonly text: string;
  /** ⭐⭐ The columns of the `on conflict` clause (empty when there is none). */
  readonly conflict: readonly string[];
  /** ⭐⭐ What the conflict clause does: `nothing` or `update`. */
  readonly conflictAction: string;
  /** ⭐⭐ The statement converges on the rows that are not written yet. */
  readonly convergent: boolean;
  /** ⭐⭐ The statement writes only when the version has not moved. */
  readonly versionGuard: boolean;
}

/** ⭐⭐ Everything that the guard found in the chain of one route. */
interface ChainEvidence {
  readonly writes: readonly WriteEvidence[];
  readonly keys: readonly KeyEvidence[];
  readonly codes: readonly string[];
  readonly guardedExecution: boolean;
}

/** ⭐⭐ The tables that the audit writes (they are not business data). */
function isAuditTable(table: string): boolean {
  return AUDIT_TABLES.has(table);
}

/** ⭐⭐ Find the statements of SQL that a text holds (the strings of the code). */
export function sqlStatements(text: string): WriteEvidence[] {
  const found: WriteEvidence[] = [];
  let index = 0;
  while (index < text.length) {
    const character = text[index]!;
    if (character !== '`' && character !== "'") {
      index += 1;
      continue;
    }
    const quote = character;
    let end = index + 1;
    let content = '';
    while (end < text.length) {
      const inner = text[end]!;
      if (inner === '\\') {
        content += text.slice(end, end + 2);
        end += 2;
        continue;
      }
      if (inner === quote) break;
      content += inner;
      end += 1;
    }
    const statement = content.trim();
    const kind = writeKindOf(statement);
    if (kind) {
      const table = tableOf(statement, kind);
      found.push({
        kind,
        table,
        text: statement,
        conflict: conflictColumns(statement),
        conflictAction: conflictAction(statement),
        convergent: /\band\s+[a-z_][a-z0-9_]*\s+is\s+null\b/i.test(statement),
        versionGuard: /\band\s+version\s*=\s*(?:\$\d+|\$\{)/i.test(statement),
      });
    }
    index = end + 1;
  }
  return found;
}

/** ⭐⭐ The kind of a statement of SQL (empty when it does not write). */
export function writeKindOf(statement: string): 'insert' | 'update' | 'delete' | null {
  const text = statement.trim().toLowerCase();
  if (/^insert\s+into\s+[a-z_]/.test(text)) return 'insert';
  if (/^update\s+[a-z_]/.test(text)) return 'update';
  if (/^delete\s+from\s+[a-z_]/.test(text)) return 'delete';
  return null;
}

/** ⭐⭐ The table that a statement of SQL writes. */
function tableOf(statement: string, kind: 'insert' | 'update' | 'delete'): string {
  const text = statement.trim().toLowerCase();
  const pattern =
    kind === 'insert' ? /^insert\s+into\s+([a-z_][a-z0-9_.]*)/ : kind === 'update' ? /^update\s+([a-z_][a-z0-9_.]*)/ : /^delete\s+from\s+([a-z_][a-z0-9_.]*)/;
  const match = pattern.exec(text);
  return match ? (match[1] ?? '') : '';
}

/** ⭐⭐ The columns of the `on conflict` clause of a statement. */
export function conflictColumns(statement: string): string[] {
  const match = /on\s+conflict\s*\(([^)]*)\)/i.exec(statement);
  if (!match) return [];
  return (match[1] ?? '')
    .split(',')
    .map((column) => column.trim().toLowerCase())
    .filter((column) => column.length > 0);
}

/** ⭐⭐ The action of the `on conflict` clause of a statement. */
export function conflictAction(statement: string): string {
  const match = /on\s+conflict\s*\([^)]*\)\s*do\s+(nothing|update)/i.exec(statement);
  return match ? (match[1] ?? '').toLowerCase() : '';
}

/** ⭐⭐ The keys that the request carries, and the fallback of each one. */
export function keysOf(text: string): KeyEvidence[] {
  const keys = new Map<string, { random: boolean; constant: boolean }>();
  const bodyPattern = /body\['([a-z_][a-z0-9_]*)'\]/g;
  let match: RegExpExecArray | null;
  while ((match = bodyPattern.exec(text)) !== null) {
    const name = match[1] ?? '';
    if (!keys.has(name)) keys.set(name, { random: false, constant: false });
  }
  // ⭐⭐⭐ The fallback of a key lives in two places:
  //   ① in the statement of the assignment (`const ref = asString(body['ref']) ?? …`);
  //   ② in the place that uses the variable (`message_ref: clientRef ?? …`).
  const variablePattern = /(?:const|let|var)\s+(\w+)\s*=\s*(?:asString\(\s*)?body\['([a-z_][a-z0-9_]*)'\]/g;
  const variables = new Map<string, string>();
  while ((match = variablePattern.exec(text)) !== null) {
    const variable = match[1] ?? '';
    const key = match[2] ?? '';
    variables.set(variable, key);
    if (!keys.has(key)) keys.set(key, { random: false, constant: false });
    const statement = text.slice(match.index, match.index + 240);
    const end = statement.indexOf(';');
    const assignment = end >= 0 ? statement.slice(0, end) : statement;
    const entry = keys.get(key);
    if (!entry) continue;
    if (/\?\?/.test(assignment) && /randomBytes/.test(assignment)) entry.random = true;
    else if (/\?\?/.test(assignment)) entry.constant = true;
  }
  // ⭐⭐ The use of a variable in a property (`message_ref: clientRef ?? …`).
  for (const [variable, key] of variables) {
    const use = new RegExp(`${variable}\\s*\\?\\?[\\s\\S]{0,140}?randomBytes`).exec(text);
    if (use) {
      const entry = keys.get(key);
      if (entry) entry.random = true;
    }
  }
  // ⭐⭐ The fallback that stands next to the key itself.
  for (const [key, entry] of keys) {
    const fallback = new RegExp(`body\\['${key}'\\]\\s*\\)?\\s*\\?\\?\\s*[^;\\n]*`).exec(text);
    if (fallback && /randomBytes/.test(fallback[0])) entry.random = true;
    else if (fallback && fallback[0].length > 0) entry.constant = true;
  }
  return [...keys.entries()].map(([name, entry]) => ({
    name,
    randomFallback: entry.random,
    constantFallback: entry.constant,
  }));
}

/** ⭐⭐ The codes that the chain of a route carries. */
function codesOf(text: string): string[] {
  const codes = new Set<string>();
  for (const code of [...DOMAIN_REFUSALS, ...DUPLICATE_REFUSALS]) {
    if (text.includes(code)) codes.add(code);
  }
  return [...codes];
}

// ------------------------------------------------------------ the chain

/**
 * ⭐⭐ The file that DEFINES a name.
 *   ⭐⭐⭐ The file may re-export the name (`export { x } from './y.ts'`)
 *   and then the definition lives further away ⇒ the guard follows
 *   the re-export instead of stopping at the door.
 */
export function resolveDefinition(file: string, name: string, depth = 0): string | null {
  if (depth > 3) return null;
  const text = readText(file);
  if (text.length === 0) return null;
  if (functionBody(text, name)) return file;
  const imports = parseImports(text, nodePath.dirname(file));
  const imported = imports.get(name);
  if (imported) {
    return fs.existsSync(imported) ? resolveDefinition(imported, name, depth + 1) : null;
  }
  const reExport = new RegExp(`export\\s*\\{[^}]*\\b${name}\\b[^}]*\\}\\s*from\\s*'([^']+)'`).exec(text);
  if (reExport) {
    const target = nodePath.resolve(nodePath.dirname(file), reExport[1] ?? '');
    if (fs.existsSync(target)) return resolveDefinition(target, name, depth + 1);
  }
  return null;
}

/** ⭐⭐ The text of the chain of a route: the handler and the functions it calls. */
export function chainOf(root: string, file: string, handler: string, kind: 'private' | 'imported'): string {
  const text = readText(file);
  if (text.length === 0) return '';
  let chain = '';
  const visited = new Set<string>();
  const walk = (body: string, current: string, depth: number): void => {
    chain += `\n${body}`;
    if (depth > 3) return;
    const called = new Set<string>();
    const pattern = /(?:^|[^\w.#$])([a-z][A-Za-z0-9_]*)\s*\(/g;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(body)) !== null) {
      const name = match[1] ?? '';
      if (name.length > 1 && !RESERVED.has(name)) called.add(name);
    }
    for (const name of called) {
      const target = resolveDefinition(current, name);
      if (!target) continue;
      const marker = `${target}#${name}`;
      if (visited.has(marker)) continue;
      visited.add(marker);
      const found = functionBody(readText(target), name);
      if (found) walk(found.body, target, depth + 1);
    }
  };
  if (kind === 'private') {
    const found = functionBody(text, handler.startsWith('#') ? handler : `#${handler}`);
    if (found) walk(found.body, file, 0);
  } else {
    // ⭐⭐ The imported handler lives in the file that the routes file imports.
    const target = resolveDefinition(file, handler);
    if (target) {
      const found = functionBody(readText(target), handler);
      if (found) walk(found.body, target, 0);
    }
  }
  return chain;
}

// ------------------------------------------------------------ the class

/** ⭐⭐ Does the column of a conflict match the name of a key? */
function columnMatches(column: string, key: string): boolean {
  if (column === key) return true;
  if (column === 'ref') return key === 'ref' || key.endsWith('_ref');
  if (column === 'message_ref') return key.endsWith('message_ref');
  if (column === 'id') return key === 'id';
  if (column === 'version') return key === 'version' || key === 'expected_version';
  if (column === 'data_class') return key === 'data_class';
  if (column === 'request_id') return key === 'request_id';
  return false;
}

/**
 * ⭐⭐ The key that feeds a column of a conflict.
 *   ⭐⭐⭐ The best key wins: the exact name first, and then the
 *   shortest one (the ticket reads both `ref` and
 *   `conversation_ref`, and only `ref` is the key of the ticket).
 */
function bestKeyFor(column: string, keys: readonly KeyEvidence[]): KeyEvidence | undefined {
  const candidates = keys.filter((key) => columnMatches(column, key.name));
  if (candidates.length <= 1) return candidates[0];
  const exact = candidates.find((key) => key.name === column);
  if (exact) return exact;
  return [...candidates].sort((left, right) => left.name.length - right.name.length)[0];
}

/** ⭐⭐ The parameters that the path of a route carries. */
function parametersOf(path: string): string[] {
  return [...path.matchAll(/:([a-z_][a-z0-9_]*)/g)].map((match) => match[1] ?? '');
}

/** ⭐⭐ Classify one route and say why. */
export function classifyRoute(
  route: RawRoute,
  chain: string,
): { klass: IdempotencyClass; mechanism: Mechanism | null; key: string; writes: string[]; reason: string } {
  const statements = sqlStatements(chain).filter((statement) => !isAuditTable(statement.table));
  const writes = [...new Set(statements.map((statement) => statement.table))].filter((table) => table.length > 0);
  if (writes.length === 0) {
    return {
      klass: 'not-a-write',
      mechanism: null,
      key: '',
      writes: [],
      reason: 'the route reads the data and writes no row of the business tables',
    };
  }

  const keys = keysOf(chain);
  const codes = codesOf(chain);
  const parameters = parametersOf(route.path);
  const guardedExecution = chain.includes('alreadyExecuted');
  const carriesVersion = keys.some((key) => key.name === 'version' || key.name === 'expected_version');

  // ⭐⭐ The mechanisms of the ROUTE: they stop the request before
  // any write, so they cover every write of the route.
  const routeMechanisms: { mechanism: Mechanism; key: string }[] = [];
  const conditional: { mechanism: Mechanism; key: string }[] = [];

  for (const code of DOMAIN_REFUSALS) {
    if (codes.includes(code)) routeMechanisms.push({ mechanism: 'refusal', key: code });
  }
  for (const code of CONDITIONAL_REFUSALS) {
    if (!codes.includes(code)) continue;
    const version = keys.find((candidate) => candidate.name === 'expected_version' || candidate.name === 'version');
    if (version && version.randomFallback) conditional.push({ mechanism: 'precondition', key: version.name });
    else routeMechanisms.push({ mechanism: 'precondition', key: version ? version.name : code });
  }
  for (const code of DUPLICATE_REFUSALS) {
    if (!codes.includes(code)) continue;
    const message = code.includes('message');
    const key = keys.find((candidate) =>
      message ? candidate.name.endsWith('message_ref') : candidate.name.endsWith('conversation_ref'),
    );
    const mechanism: Mechanism = message ? 'explicit-key' : 'natural-key';
    if (key && key.randomFallback) conditional.push({ mechanism, key: key.name });
    else routeMechanisms.push({ mechanism, key: key ? key.name : code });
  }
  if (guardedExecution) {
    // ⭐⭐⭐ THE RULE OF THE GUARD IS THE SAME FOR EVERY MECHANISM: a key
    //   ⭐⭐⭐ that the client MAY omit does not prove anything ⇒ ⇒ ⇒ and a
    //   ⭐⭐⭐ RANDOM fallback makes the mechanism CONDITIONAL ⇒ ⇒ ⇒ ⇒ so a
    //   ⭐⭐⭐ guarded execution whose request id is invented is reported
    //   ⭐⭐⭐ as NOT-GUARANTEED (the record of the execution is written
    //   ⭐⭐⭐ under a new id every time ⇒ ⇒ ⇒ the repeat never finds it).
    const requestKey = keys.find((candidate) => candidate.name === 'request_id');
    if (requestKey && requestKey.randomFallback) {
      conditional.push({ mechanism: 'guarded-execution', key: 'request_id' });
    } else {
      routeMechanisms.push({ mechanism: 'guarded-execution', key: 'request_id' });
    }
  }

  // ⭐⭐ The coverage of EVERY write of the route.
  //   ⭐⭐⭐ A write that converges is a STOP: when the request is
  //   repeated, the write touches nothing and the route sees it ⇒ ⇒ ⇒
  //   the writes that come after it are never reached.
  const statementMechanisms: { mechanism: Mechanism; key: string }[] = [];
  let allCovered = true;
  let versionGuard = false;
  let stopped = false;
  const checksTheRows = chain.includes('rowCount === 0');
  for (const statement of statements) {
    if (stopped) {
      // ⭐⭐ The write is after the stop: the repeat never reaches it.
      continue;
    }
    let covered = false;
    if (statement.convergent) {
      covered = true;
      statementMechanisms.push({ mechanism: 'convergent', key: statement.table });
    } else if (statement.versionGuard && carriesVersion) {
      // ⭐⭐⭐ The guard of the version is the precondition of the
      // WHOLE route: the repeat is refused before the other writes
      // of the same request are reached.
      covered = true;
      versionGuard = true;
      statementMechanisms.push({ mechanism: 'precondition', key: 'version' });
    } else if (statement.conflict.length > 0) {
      // ⭐⭐⭐ The columns of the conflict are read one by one: the
      // tenant is never a key of the client ⇒ it is skipped, and the
      // column that carries the identity of the row is the one that
      // decides.
      let present = '';
      let optional = '';
      for (const column of statement.conflict) {
        const inPath = parameters.find((name) => columnMatches(column, name));
        if (inPath) {
          present = inPath;
          break;
        }
        const bodyKey = bestKeyFor(column, keys);
        if (!bodyKey) continue;
        if (bodyKey.randomFallback) {
          optional = optional || bodyKey.name;
          continue;
        }
        present = bodyKey.name;
        break;
      }
      if (present) {
        if (statement.conflictAction === 'update' || checksTheRows) {
          covered = true;
          statementMechanisms.push({ mechanism: 'natural-key', key: present });
          stopped = true;
        }
      } else if (optional) {
        conditional.push({ mechanism: 'natural-key', key: optional });
      }
    }
    if (!covered) allCovered = false;
  }
  if (versionGuard) routeMechanisms.unshift({ mechanism: 'precondition', key: 'version' });

  const unconditional = [...routeMechanisms, ...statementMechanisms];
  if (allCovered || routeMechanisms.length > 0) {
    const mechanism = bestMechanism(unconditional);
    if (mechanism) {
      return {
        klass: 'guaranteed',
        mechanism: mechanism.mechanism,
        key: mechanism.key,
        writes,
        reason: guaranteeReason(mechanism.mechanism, mechanism.key, route),
      };
    }
  }
  if (conditional.length > 0) {
    const mechanism = conditional[0] as { mechanism: Mechanism; key: string };
    return {
      klass: 'not-guaranteed',
      mechanism: mechanism.mechanism,
      key: mechanism.key,
      writes,
      reason: conditionalReason(mechanism.mechanism, mechanism.key, route, writes),
    };
  }
  return {
    klass: 'not-guaranteed',
    mechanism: null,
    key: '',
    writes,
    reason: `the route carries no mechanism of convergence: the request carries no key and the server invents one that is new every time, so a repeated request writes again (${writes.join(', ')})`,
  };
}

/** ⭐⭐ The order of the mechanisms: the first one names the route. */
const MECHANISM_ORDER: readonly Mechanism[] = [
  'precondition',
  'guarded-execution',
  'refusal',
  'explicit-key',
  'natural-key',
  'convergent',
];

/** ⭐⭐ The mechanism that names the route (the strongest one). */
function bestMechanism(
  mechanisms: readonly { mechanism: Mechanism; key: string }[],
): { mechanism: Mechanism; key: string } | null {
  for (const candidate of MECHANISM_ORDER) {
    const found = mechanisms.find((entry) => entry.mechanism === candidate);
    if (found) return found;
  }
  return mechanisms[0] ?? null;
}

/** ⭐⭐ The sentence that says why a route converges. */
function guaranteeReason(mechanism: Mechanism, key: string, route: RawRoute): string {
  switch (mechanism) {
    case 'natural-key':
      return `the write converges on the natural key "${key}": the request always carries it, so a repeated request writes the same row`;
    case 'explicit-key':
      return `the request carries the idempotency key "${key}" and the duplicate is refused, so a repeated request writes nothing`;
    case 'precondition':
      return 'the request carries the version that it read, so a repeated request is refused with a conflict';
    case 'convergent':
      return 'the write touches only the rows that the first write did not touch, so a repeated request changes nothing';
    case 'guarded-execution':
      return 'the request id records the execution, so a repeated request returns the first outcome';
    case 'refusal':
      return `the domain refuses the repeated operation (${key}), so a repeated request writes nothing`;
    default:
      return `the route converges (${route.path})`;
  }
}
/** ⭐⭐ The sentence that says why a route does not converge. */
function conditionalReason(
  mechanism: Mechanism,
  key: string,
  route: RawRoute,
  writes: readonly string[],
): string {
  const table = writes.length > 0 ? ` (${writes.join(', ')})` : '';
  if (mechanism === 'natural-key' || mechanism === 'explicit-key') {
    return `the key "${key}" is optional: when the client omits it the server invents a random one, so a repeated request that omits it writes a second time${table}`;
  }
  if (mechanism === 'guarded-execution') {
    return `the key "${key}" is optional: when the client omits it the server invents a random one, so the record of the execution is written under a new id every time and a repeated request runs the whole thing again${table}`;
  }
  return `the route does not converge (${route.path})${table}`;
}

// ------------------------------------------------------------ the report

/** ⭐⭐ Scan the tree of the server and classify every route. */
export function scanRoot(root: string): GuardReport {
  const file = nodePath.join(root, SERVER_ROUTES_FILE);
  const text = readText(file);
  const relative = SERVER_ROUTES_FILE;
  if (text.length === 0) {
    throw new Error(`the file of the routes is not there: ${relative}`);
  }
  const routes = extractRoutes(text, parseImports(text, nodePath.dirname(file)));
  const findings: RouteFinding[] = [];
  let unresolved = 0;
  for (const route of routes) {
    const chain = chainOf(root, file, route.handler, route.handlerKind);
    // ⭐⭐⭐ A route without a handler serves a declared answer (the
    // health, the session): it is not an unresolved route.
    const found = route.handler.length === 0 || chain.trim().length > 0;
    if (!found) unresolved += 1;
    const verdict = classifyRoute(route, chain);
    findings.push({
      file: relative,
      line: route.line,
      method: route.method,
      path: route.path,
      handler: route.handler,
      klass: verdict.klass,
      mechanism: verdict.mechanism,
      key: verdict.key,
      writes: verdict.writes,
      reason: found
        ? verdict.reason
        : `the handler of the route was not found in the tree (${route.handler}), so the guard cannot judge it`,
    });
  }
  const byClass: Record<IdempotencyClass, number> = {
    guaranteed: 0,
    'not-guaranteed': 0,
    'not-a-write': 0,
  };
  for (const finding of findings) byClass[finding.klass] += 1;
  const writeRoutes = findings.filter((finding) => WRITE_METHODS.has(finding.method)).length;
  // ⭐⭐⭐ THE PROPOSAL OF THE WAVE NINE ⇒ ⇒ ⇒ the guard reads it and
  //   it says whether the change it proposes is in the tree or is
  //   still to be made ⇒ ⇒ ⇒ (the owner must know it before he
  //   decides ⇒ ⇒ ⇒ and a proposal that drifted is a trap).
  const proposal = readProposal(root, IDEMPOTENCY_PROPOSAL);
  const generator = readGenerator(root, IDEMPOTENCY_PROPOSAL_GENERATOR, proposal);
  return {
    root,
    file: relative,
    routes: findings.length,
    writeRoutes,
    byClass,
    notGuaranteed: byClass['not-guaranteed'],
    unresolved,
    findings,
    proposal,
    generator,
  };
}

/** ⭐⭐ The text of the report (the same numbers that `--json` gives). */
export function formatReport(report: GuardReport): string {
  const lines: string[] = [];
  lines.push(
    `idempotency-check · ${report.routes} routes · ${report.writeRoutes} write routes · ` +
      `guaranteed ${report.byClass.guaranteed} · not guaranteed ${report.byClass['not-guaranteed']} · not a write ${report.byClass['not-a-write']}` +
      (report.unresolved > 0 ? ` · unresolved ${report.unresolved}` : ''),
  );
  // ⭐⭐⭐ THE PROPOSAL AND THE TREE — the state of the proposal of
  //   the wave nine against the tree of today ⇒ ⇒ ⇒ and the verdict
  //   of the guard against it ⇒ ⇒ ⇒ (the two must agree).
  const agreement =
    report.proposal.state === 'applied' && report.notGuaranteed === 0
      ? 'the tree holds the change of the proposal and the guard finds no path that needs it'
      : report.proposal.state === 'open' && report.notGuaranteed > 0
        ? `the proposal is still open and the guard finds ${report.notGuaranteed} path(s) that need it`
        : 'the proposal and the tree do not agree';
  lines.push('');
  lines.push(`the proposal of the wave nine (${report.proposal.proposal}): ${report.proposal.state} — ${report.proposal.detail}`);
  lines.push(`the generator of the proposal (${report.generator.generator}): ${report.generator.detail}`);
  lines.push(`the proposal and the tree: ${agreement}`);
  for (const finding of report.findings) {
    if (finding.klass === 'not-a-write' && finding.reason.includes('was not found')) continue;
    if (finding.klass === 'not-a-write') continue;
    lines.push('');
    lines.push(
      `${finding.file}:${finding.line}  ${finding.method} ${finding.path}  ${finding.handler}  ${finding.klass.toUpperCase()}`,
    );
    lines.push(`  ${finding.reason}`);
    if (finding.writes.length > 0) lines.push(`  writes: ${finding.writes.join(', ')}`);
  }
  const unresolved = report.findings.filter((finding) => finding.reason.includes('was not found'));
  if (unresolved.length > 0) {
    lines.push('');
    lines.push(`the routes whose handler was not found (${unresolved.length}) — the tree is incomplete:`);
    for (const finding of unresolved) {
      lines.push(`  ${finding.file}:${finding.line}  ${finding.method} ${finding.path}  ${finding.handler}`);
    }
  }
  return lines.join('\n');
}

// ------------------------------------------------------------ the command

/**
 * ⭐⭐ Is this file the one that was asked for on the command line?
 *   The two paths are compared AFTER their real path ⇒ the guard
 *   answers the same when the tool is called through a symbolic
 *   link and when it is called with its own path.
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
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]!;
    if (argument === '--json') {
      json = true;
      continue;
    }
    if (argument === '--help' || argument === '-h') {
      process.stdout.write('usage: idempotency-check [--json] [--root <dir>]\n');
      return 0;
    }
    if (argument === '--root') {
      const value = argv[index + 1];
      if (value === undefined) {
        process.stderr.write('idempotency-check: --root needs a directory\n');
        return 2;
      }
      root = nodePath.resolve(process.cwd(), value);
      index += 1;
      continue;
    }
    process.stderr.write(`idempotency-check: unknown argument \`${argument}\`\n`);
    return 2;
  }
  if (!fs.existsSync(root)) {
    process.stderr.write(`idempotency-check: the path \`${root}\` does not exist\n`);
    return 2;
  }
  let report: GuardReport;
  try {
    report = scanRoot(root);
  } catch (error) {
    process.stderr.write(`idempotency-check: ${error instanceof Error ? error.message : String(error)}\n`);
    return 2;
  }
  if (json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    process.stdout.write(`${formatReport(report)}\n`);
  }
  return report.notGuaranteed > 0 ? 1 : 0;
}

if (isMainModule()) {
  // ⭐ The code is set and not `process.exit` ⇒ the output is never cut.
  process.exitCode = runGuard(process.argv.slice(2));
}
