// ============================================================
// WASL AI — wave 6 / w6-5 — the guard of the exposure of the responses
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE DOES
//   It reads the code that BUILDS the responses of the API and it
//   proves ONE question that nothing answered before:
//   ⭐⭐⭐ **which field reaches the browser, and to which role.**
//   ⭐ The log of `server/log.ts` hides 38 sensitive fields, but the log
//   ⭐ is NOT the response ⇒ ⇒ the field that reaches the browser does
//   ⭐ not pass through that layer ⇒ ⇒ the guard reads the BUILDERS.
//
// ⭐⭐⭐ THE FOUR CLASSES OF A FIELD
//   ① `public_safe`   the name is a general one (`id` · `status` · `ref`);
//   ② `role_scoped`   the field leaves inside a scope the code declares
//                      (the tenant of the session, and the agent only
//                      sees their own work) AND every role that reaches
//                      it holds the capability that owns the field;
//   ③ `leaked`        the field reaches a role that does NOT hold the
//                      capability that owns it;
//   ④ `leaked` + a WRITTEN justification ⇒ the case is recorded ⇒ it
//                      does not break the exit code, and it is printed
//                      with its reason.
//
// ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT
//   0 = no unjustified leak (a recorded leak is NOT a failure) ·
//   1 = at least one leak without a written justification ·
//   2 = a bad call (a path that does not exist · the list of the
//       sensitive fields is not there).
//
// ⭐⭐⭐ IT NEVER ASSUMES
//   ⭐ Every name in the report comes from the OUTPUT of this tool:
//   ⭐ the columns of a `select`, the keys of an object, the names of a
//   ⭐ `map`, the properties of a declared type, and the list of the
//   ⭐ sensitive fields that it READS from `server/log.ts` (it never
//   ⭐ copies that list ⇒ it never drifts).
//   ⭐⭐⭐ When a `select *` hides the columns, the guard resolves them
//   ⭐⭐⭐ from the SCHEMA that the migrations declare (and it says so)
//     ⭐⭐⭐ and when it cannot, it says `opaque` ⇒ it never guesses.
//
// ⛔ It never opens a network, it never opens a database and it never
//   writes a file.
// ⛔ It uses the built-ins of Node only (no dependency).
// ============================================================

import fs from 'node:fs';
import nodePath from 'node:path';

// ------------------------------------------------------------ the model

/** ⭐⭐⭐ The three classes of the task. */
export type ExposureClass = 'leaked' | 'role_scoped' | 'public_safe';

/** ⭐⭐⭐ Where the name of the field was found. */
export type FieldSource = 'envelope' | 'select' | 'map' | 'schema' | 'type';

/** ⭐⭐⭐ One field that reaches a response. */
export interface FieldExposure {
  /** ⭐ The name of the field, exactly as the code writes it. */
  readonly field: string;
  /** ⭐ The class of the field. */
  readonly classification: ExposureClass;
  /** ⭐ The file that DECLARES the field (relative to the root). */
  readonly file: string;
  /** ⭐ The line that declares it (1-based). */
  readonly line: number;
  /** ⭐ The handler of the API that builds the answer. */
  readonly handler: string;
  /** ⭐ The route that carries the answer (a label, never a proof). */
  readonly route: string;
  /** ⭐ The key of the body that carries the field. */
  readonly responseKey: string;
  /** ⭐ The roles that reach the field. */
  readonly roles: readonly string[];
  /** ⭐ The capability that OWNS the field. */
  readonly owningCapability: string;
  /** ⭐ The scope that bounds the answer. */
  readonly scope: string;
  /** ⭐ Why the class is what it is (one sentence). */
  readonly reason: string;
  /** ⭐⭐⭐ The WRITTEN justification of a leak (null when there is none). */
  readonly justification: string | null;
  /** ⭐⭐⭐ Is the justification an OPEN question for the owner? */
  readonly open: boolean;
  /** ⭐ Where the name was found. */
  readonly source: FieldSource;
}

/** ⭐⭐⭐ One deviation between the list of the log and the list of the guard. */
export interface DriftEntry {
  readonly field: string;
  readonly reason: string;
  readonly inLogList: boolean;
}

/** ⭐⭐⭐ The report of one tree. */
export interface ExposureReport {
  readonly root: string;
  readonly files: number;
  readonly buildSites: number;
  readonly fields: number;
  readonly exposures: readonly FieldExposure[];
  readonly byClass: Readonly<Record<ExposureClass, number>>;
  /** ⭐⭐⭐ The number of the leaks WITHOUT a written justification (the exit code). */
  readonly unjustified: number;
  readonly justified: number;
  readonly openItems: number;
  readonly drift: readonly DriftEntry[];
  readonly logSensitiveFields: readonly string[];
}

// ------------------------------------------------------------ the policy of the tool

/**
 * ⭐⭐⭐ THE CAPABILITY THAT OWNS EACH FIELD.
 *   ⭐ The table that says "the data of a field belongs to a capability"
 *   ⭐ ⇒ ⇒ the role that does not hold the capability must not receive
 *   ⭐ the field.
 *   ⭐ `never` = the field must NEVER reach a response (a credential).
 */
export const FIELD_OWNERS: Readonly<Record<string, string>> = Object.freeze({
  token: 'never',
  session_token: 'never',
  refresh_token: 'never',
  id_token: 'never',
  access_token: 'never',
  password: 'never',
  passwd: 'never',
  pwd: 'never',
  passcode: 'never',
  passcode_hash: 'never',
  secret: 'never',
  client_secret: 'never',
  api_key: 'never',
  apikey: 'never',
  authorization: 'never',
  auth: 'never',
  bearer: 'never',
  cookie: 'never',
  set_cookie: 'never',
  credential: 'never',
  credentials: 'never',
  private_key: 'never',
  token_hash: 'never',
  body: 'conversation.read',
  message: 'conversation.read',
  messages: 'conversation.read',
  content: 'conversation.read',
  text: 'conversation.read',
  prompt: 'conversation.read',
  reply: 'conversation.read',
  draft: 'conversation.read',
  note: 'conversation.read',
  attachment: 'conversation.read',
  attachments: 'conversation.read',
  sender: 'conversation.read',
  recipient: 'conversation.read',
  subject: 'conversation.read',
  description: 'conversation.read',
  last_message_body: 'conversation.read',
  customer_name: 'conversation.read',
  display_name: 'conversation.read',
  email: 'customer.manage',
  e_mail: 'customer.manage',
  phone: 'customer.manage',
  phone_number: 'customer.manage',
  address: 'customer.manage',
  reason: 'conversation.audit',
  detail: 'conversation.audit',
  session_id: 'session.manage',
});

/**
 * ⭐⭐⭐ THE FIELDS THAT THE LIST OF THE LOG DOES NOT CARRY.
 *   ⭐ The list of `server/log.ts` is the list of the LOG ⇒ ⇒ a field
 *   ⭐ that is sensitive in a RESPONSE but absent from it is a DEVIATION
 *   ⭐ ⇒ ⇒ the guard names it here and the report prints the deviation.
 */
export const RESPONSE_SENSITIVE_EXTRA: Readonly<Record<string, string>> = Object.freeze({
  passcode_hash: 'the hash of a passcode — it authenticates nobody, but it is a credential.',
  token_hash: 'the hash of a session token — it is a credential.',
  sender: 'the contact that sent a message (an address of a person).',
  recipient: 'the contact that received a message (an address of a person).',
  subject: 'the free text of a ticket — the words of the customer.',
  description: 'the free text of a ticket — the words of the customer.',
  last_message_body: 'the body of the last message — it carries `body` inside the name.',
  display_name: 'the name of a person (a customer or an employee).',
  session_id: 'the identifier of a live session — the log writes it, the response hands it over.',
});

/** ⭐⭐⭐ The written reason of a leak. */
export interface Justification {
  readonly file: string;
  readonly handler: string;
  readonly responseKey: string;
  readonly field: string;
  readonly open: boolean;
  readonly reason: string;
}

/**
 * ⭐⭐⭐ THE WRITTEN JUSTIFICATIONS OF THE LEAKS.
 *   ⭐ A leak that is here is PRINTED with its reason and it does not
 *   ⭐ break the exit code ⇒ ⇒ a leak that nobody wrote about DOES
 *   ⭐ break it ⇒ ⇒ the guard cannot be satisfied by silence.
 *   ⭐⭐⭐ The key is `file | handler | responseKey | field` ⇒ ⇒ a NEW
 *   ⭐⭐⭐ leak of the same field in another place is NOT covered ⇒ ⇒ a
 *   ⭐⭐⭐ justification can never hide a case that nobody looked at.
 */
export const JUSTIFICATIONS: readonly Justification[] = Object.freeze([
  {
    file: 'server/crm/queries.ts',
    handler: '#listCrmCustomers',
    responseKey: 'customers',
    field: 'email',
    open: true,
    reason:
      'the contact of a customer reaches every role that may READ a customer (the core has no `customer.read`), while the migration 007 says that the contact is shown only to the roles that may MANAGE a customer ⇒ ⇒ the owner must decide whether the viewer and the agent keep the address.',
  },
  {
    file: 'server/crm/queries.ts',
    handler: '#listCrmCustomers',
    responseKey: 'customers',
    field: 'phone',
    open: true,
    reason:
      'the same as the address: the core has no capability of its own for the contact ⇒ ⇒ the owner must decide whether the viewer and the agent keep the number.',
  },
  {
    file: 'server/crm/queries.ts',
    handler: '#readCrmCustomer',
    responseKey: 'customer',
    field: 'email',
    open: true,
    reason:
      'the profile of one customer hands the address to every role that may read a case ⇒ ⇒ the owner must decide (the migration 007 says that the contact belongs to `customer.manage`).',
  },
  {
    file: 'server/crm/queries.ts',
    handler: '#readCrmCustomer',
    responseKey: 'customer',
    field: 'phone',
    open: true,
    reason:
      'the profile of one customer hands the number to every role that may read a case ⇒ ⇒ the owner must decide (the migration 007 says that the contact belongs to `customer.manage`).',
  },
  {
    file: 'server/api/server.ts',
    handler: '#readAudit',
    responseKey: 'audit',
    field: 'session_id',
    open: true,
    reason:
      'the trail of the audit carries the identifier of the session of every employee, and every role may read the audit ⇒ ⇒ the owner must decide whether the identifier of a session stays in the answer of the audit.',
  },
]);

// ------------------------------------------------------------ the files of the tree

export const LOG_FILE = 'server/log.ts';
export const CAPABILITY_FILE = 'src/core/capability.ts';
export const AUTHORIZATION_FILE = 'src/core/authorization.ts';
export const TICKET_POLICY_FILE = 'server/tickets/policy.ts';
export const API_FILE = 'server/api/server.ts';
export const MIGRATIONS_FOLDER = 'server/db/migrations';
/** ⭐⭐⭐ The folders that the guard reads (the call graph of the builders). */
export const GRAPH_FOLDERS: readonly string[] = Object.freeze(['server', 'src/core']);

function readText(root: string, relative: string): string | null {
  try {
    return fs.readFileSync(nodePath.join(root, relative), 'utf8');
  } catch {
    return null;
  }
}

/** ⭐⭐⭐ Every `.ts` file of a folder (a tree, sorted). */
export function filesOf(root: string): string[] {
  const found: string[] = [];
  const walk = (directory: string): void => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(directory, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
      const full = nodePath.join(directory, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && entry.name.endsWith('.ts')) found.push(full);
    }
  };
  walk(root);
  return found.sort();
}

/** ⭐⭐⭐ The list of the sensitive fields, READ from `server/log.ts`. */
export function parseSensitiveFields(text: string): string[] {
  const start = text.indexOf('SENSITIVE_FIELDS');
  if (start === -1) return [];
  const open = text.indexOf('[', start);
  if (open === -1) return [];
  const close = text.indexOf(']', open);
  if (close === -1) return [];
  const names: string[] = [];
  const pattern = /'([^']+)'/g;
  const scope = text.slice(open + 1, close);
  let match = pattern.exec(scope);
  while (match !== null) {
    names.push(match[1]!);
    match = pattern.exec(scope);
  }
  return [...new Set(names)].sort();
}

/** ⭐⭐⭐ The table of the roles, READ from `src/core/capability.ts`. */
export function parseRoleCapabilities(text: string): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  const start = text.indexOf('ROLE_CAPABILITIES');
  if (start === -1) return result;
  const scope = text.slice(start);
  const pattern = /(owner|supervisor|agent|viewer)\s*:\s*Object\.freeze\(\[([^\]]*)\]\)/g;
  let match = pattern.exec(scope);
  while (match !== null) {
    const names: string[] = [];
    const inner = /'([^']+)'/g;
    let one = inner.exec(match[2]!);
    while (one !== null) {
      names.push(one[1]!);
      one = inner.exec(match[2]!);
    }
    result[match[1]!] = names;
    match = pattern.exec(scope);
  }
  return result;
}

/** ⭐⭐⭐ The map of the operations, READ from `src/core/authorization.ts`. */
export function parseAuthorizationOperations(text: string): Record<string, string> {
  const result: Record<string, string> = {};
  const start = text.indexOf('LOCAL_AUTHORIZATION_OPERATIONS');
  if (start === -1) return result;
  const scope = text.slice(start);
  const pattern = /'([^']+)'\s*:\s*([A-Za-z_][\w.]*)/g;
  let match = pattern.exec(scope);
  while (match !== null) {
    result[match[1]!] = match[2]!;
    match = pattern.exec(scope);
  }
  return result;
}

/**
 * ⭐⭐⭐ THE CONSTANTS OF THE CAPABILITIES.
 *   ⭐ The map of the operations of the core writes the NAME of a
 *   ⭐ constant (`CONVERSATION_LIST_CAPABILITY`) and not its value ⇒ ⇒
 *   ⭐ the guard reads the value of every constant of the core ⇒ ⇒ the
 *   ⭐ capability that it compares is the real one.
 */
export function parseConstants(files: readonly { readonly file: string; readonly text: string }[]): Record<string, string> {
  const result: Record<string, string> = {};
  for (const file of files) {
    const pattern = /export[ \t]+const[ \t]+([A-Za-z_][\w]*)[ \t]*(?::[^=]+)?=[ \t]*'([^']+)'/g;
    let match = pattern.exec(file.text);
    while (match !== null) {
      result[match[1]!] = match[2]!;
      match = pattern.exec(file.text);
    }
  }
  return result;
}

/** ⭐⭐⭐ The map of the operations of a ticket, READ from `server/tickets/policy.ts`. */
export function parseTicketOperations(text: string): Record<string, string> {
  const result: Record<string, string> = {};
  const start = text.indexOf('TICKET_OPERATIONS');
  if (start === -1) return result;
  const scope = text.slice(start);
  const pattern = /'([^']+)'\s*:\s*'([^']+)'/g;
  let match = pattern.exec(scope);
  while (match !== null) {
    result[match[1]!] = match[2]!;
    match = pattern.exec(scope);
  }
  return result;
}

// ------------------------------------------------------------ the declared schema

export type Schema = Readonly<Record<string, readonly string[]>>;

/** ⭐⭐⭐ READ THE SCHEMA FROM THE MIGRATIONS. */
export function parseSchema(files: readonly { readonly name: string; readonly text: string }[]): Schema {
  const tables: Record<string, string[]> = {};
  for (const file of files) {
    const create = /create\s+table\s+(?:if\s+not\s+exists\s+)?([A-Za-z_][\w]*)\s*\(/gi;
    let match = create.exec(file.text);
    while (match !== null) {
      const name = match[1]!;
      const columns: string[] = [];
      const body = file.text.slice(match.index + match[0].length);
      let depth = 1;
      let index = 0;
      while (index < body.length && depth > 0) {
        const character = body[index]!;
        if (character === '(') depth += 1;
        else if (character === ')') {
          depth -= 1;
          if (depth === 0) break;
        } else if (character === '\n' && depth === 1) {
          const end = body.indexOf('\n', index + 1);
          const line = body.slice(index + 1, end === -1 ? body.length : end).trim();
          const head = line.split(/\s+/)[0] ?? '';
          if (/^[A-Za-z_][\w]*$/.test(head) && !/^(constraint|primary|unique|foreign|check)$/i.test(head)) {
            columns.push(head);
          }
        }
        index += 1;
      }
      tables[name] = columns;
      match = create.exec(file.text);
    }
    const alter = /alter\s+table\s+([A-Za-z_][\w]*)\s+add\s+column\s+(?:if\s+not\s+exists\s+)?([A-Za-z_][\w]*)/gi;
    match = alter.exec(file.text);
    while (match !== null) {
      const table = tables[match[1]!];
      if (table !== undefined && !table.includes(match[2]!)) table.push(match[2]!);
      match = alter.exec(file.text);
    }
  }
  return tables;
}

// ------------------------------------------------------------ the mask of the code

/** ⭐⭐⭐ MASK THE STRINGS AND THE COMMENTS (the length never changes). */
export function maskCode(text: string): string {
  const out = text.split('');
  let index = 0;
  const blank = (from: number, to: number): void => {
    for (let at = from; at < to; at += 1) {
      if (out[at] !== '\n') out[at] = ' ';
    }
  };
  while (index < text.length) {
    const character = text[index]!;
    if (character === '/' && text[index + 1] === '/') {
      const end = text.indexOf('\n', index);
      const stop = end === -1 ? text.length : end;
      blank(index, stop);
      index = stop;
      continue;
    }
    if (character === '/' && text[index + 1] === '*') {
      const end = text.indexOf('*/', index + 2);
      const stop = end === -1 ? text.length : end + 2;
      blank(index, stop);
      index = stop;
      continue;
    }
    if (character === "'" || character === '"') {
      const start = index;
      index += 1;
      while (index < text.length) {
        if (text[index] === '\\') {
          index += 2;
          continue;
        }
        if (text[index] === character) {
          index += 1;
          break;
        }
        if (text[index] === '\n') break;
        index += 1;
      }
      blank(start + 1, index - 1);
      continue;
    }
    if (character === '`') {
      const start = index;
      index += 1;
      while (index < text.length) {
        if (text[index] === '\\') {
          index += 2;
          continue;
        }
        if (text[index] === '`') {
          index += 1;
          break;
        }
        if (text[index] === '$' && text[index + 1] === '{') {
          out[index] = '$';
          out[index + 1] = '{';
          index += 2;
          let depth = 1;
          while (index < text.length && depth > 0) {
            if (text[index] === '{') depth += 1;
            else if (text[index] === '}') depth -= 1;
            index += 1;
          }
          continue;
        }
        index += 1;
      }
      for (let at = start + 1; at < index - 1; at += 1) {
        if (out[at] !== '$' && out[at] !== '{' && out[at] !== '}' && out[at] !== '\n') out[at] = ' ';
      }
      continue;
    }
    index += 1;
  }
  return out.join('');
}

/** ⭐⭐⭐ The line of an offset (1-based). */
export function lineOf(text: string, offset: number): number {
  let line = 1;
  const stop = Math.min(offset, text.length);
  for (let index = 0; index < stop; index += 1) {
    if (text[index] === '\n') line += 1;
  }
  return line;
}

/** ⭐⭐⭐ The matching closing brace. */
export function matchingBrace(masked: string, open: number): number {
  let depth = 0;
  for (let index = open; index < masked.length; index += 1) {
    const character = masked[index]!;
    if (character === '{') depth += 1;
    else if (character === '}') {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return masked.length - 1;
}

// ------------------------------------------------------------ the functions and the types

/** ⭐⭐⭐ One function (or method) of the tree. */
interface FuncDef {
  readonly name: string;
  readonly file: string;
  readonly line: number;
  readonly start: number;
  readonly end: number;
  readonly returnType: string;
}

const KEYWORDS = new Set([
  'if', 'for', 'while', 'switch', 'catch', 'return', 'function', 'await', 'new',
  'typeof', 'do', 'else', 'try', 'throw', 'case', 'super', 'this', 'void',
]);

/** ⭐⭐⭐ The matching closing parenthesis. */
export function matchingParen(masked: string, open: number): number {
  let depth = 0;
  for (let index = open; index < masked.length; index += 1) {
    const character = masked[index]!;
    if (character === '(') depth += 1;
    else if (character === ')') {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return masked.length - 1;
}

/** ⭐⭐⭐ Extract the functions and the methods of a file. */
export function parseFunctions(text: string, masked: string, file: string): FuncDef[] {
  const found: FuncDef[] = [];
  const pattern =
    /(?:^|\n)[ \t]*(?:export[ \t]+)?(?:async[ \t]+)?(?:function[ \t]+([A-Za-z_$][\w$]*)|#([A-Za-z_$][\w$]*)|([A-Za-z_$][\w$]*))[ \t]*(?:<[^>]*>)?[ \t]*\(/g;
  let match = pattern.exec(masked);
  while (match !== null) {
    const name = match[1] ?? match[2] ?? match[3] ?? '';
    const isPrivate = match[2] !== undefined;
    const openParen = masked.indexOf('(', match.index);
    const closeParen = openParen === -1 ? -1 : matchingParen(masked, openParen);
    // ⭐⭐⭐ THE SIGNATURE OF A DEFINITION ends with `:` (a return type)
    // ⭐⭐⭐ or `{` (the body) ⇒ ⇒ a CALL (which ends with `,` or `)`)
    // ⭐⭐⭐ is never a definition ⇒ ⇒ the table of the tree stays true.
    let after = closeParen === -1 ? -1 : closeParen + 1;
    while (after !== -1 && after < masked.length && /\s/.test(masked[after]!)) after += 1;
    const isSignature =
      after !== -1 && (masked[after] === ':' || masked[after] === '{' || masked[after] === '=');
    if (isPrivate && KEYWORDS.has(name)) {
      match = pattern.exec(masked);
      continue;
    }
    if (!isSignature) {
      match = pattern.exec(masked);
      continue;
    }
    const open = bodyBrace(masked, closeParen, match.index);
    if (open !== -1 && openParen !== -1 && open > openParen) {
      const close = matchingBrace(masked, open);
      const signature = masked.slice(match.index, open);
      found.push({
        name: isPrivate ? `#${name}` : name,
        file,
        line: lineOf(masked, match.index + 1),
        start: open + 1,
        end: close,
        returnType: returnTypeOf(signature),
      });
    }
    match = pattern.exec(masked);
  }
  return found;
}

/**
 * ⭐⭐⭐ FIX (w6-5): the brace that opens the BODY.
 *   ⭐ The return type may carry an object type (`Promise<{ readonly
 *   ⭐ rows: Row[] }>`) ⇒ the first `{` after the name is NOT the body
 *   ⭐ ⇒ ⇒ the body is the first `{` that is OUTSIDE a generic (`<…>`).
 */
function bodyBrace(masked: string, closeParen: number, fallbackFrom: number): number {
  if (closeParen !== -1) {
    let angle = 0;
    for (let index = closeParen + 1; index < masked.length; index += 1) {
      const character = masked[index]!;
      if (character === '<') {
        angle += 1;
        continue;
      }
      if (character === '>') {
        if (angle > 0) angle -= 1;
        continue;
      }
      if (character === '{' && angle === 0) return index;
      if (character === ';' && angle === 0) break;
    }
  }
  return masked.indexOf('{', fallbackFrom);
}

/** ⭐⭐⭐ The return type that a signature declares. */
function returnTypeOf(signature: string): string {
  const close = signature.lastIndexOf(')');
  if (close === -1) return '';
  const after = signature.slice(close + 1);
  const colon = after.indexOf(':');
  if (colon === -1) return '';
  const brace = after.indexOf('{');
  const type = (brace === -1 ? after.slice(colon + 1) : after.slice(colon + 1, brace)).trim();
  return type.replace(/\s+/g, ' ');
}

/** ⭐⭐⭐ One property of a declared type. */
interface PropType {
  readonly name: string;
  readonly type: string;
}

/** ⭐⭐⭐ One declared type (an interface or a type alias). */
interface TypeDef {
  readonly name: string;
  readonly file: string;
  readonly line: number;
  readonly props: readonly PropType[];
}

/** ⭐⭐⭐ READ THE DECLARED TYPES (the shapes that reach a response). */
export function parseTypes(text: string, masked: string, file: string): TypeDef[] {
  const found: TypeDef[] = [];
  const interfaces = /(?:^|\n)[ \t]*export[ \t]+interface[ \t]+([A-Za-z_][\w]*)[^{]*\{/g;
  let match = interfaces.exec(masked);
  while (match !== null) {
    const open = masked.indexOf('{', match.index + match[0].length - 1);
    const close = matchingBrace(masked, open);
    found.push({
      name: match[1]!,
      file,
      line: lineOf(masked, match.index + 1),
      props: propertiesOf(text.slice(open + 1, close)),
    });
    match = interfaces.exec(masked);
  }
  const aliases = /(?:^|\n)[ \t]*export[ \t]+type[ \t]+([A-Za-z_][\w]*)[ \t]*=[ \t]*([\s\S]*?);\n/g;
  match = aliases.exec(masked);
  while (match !== null) {
    const props: PropType[] = [];
    const groups = /\{([^{}]*)\}/g;
    let group = groups.exec(match[2]!);
    while (group !== null) {
      for (const property of propertiesOf(group[1]!)) props.push(property);
      group = groups.exec(match[2]!);
    }
    found.push({
      name: match[1]!,
      file,
      line: lineOf(masked, match.index + 1),
      props,
    });
    match = aliases.exec(masked);
  }
  return found;
}

/** ⭐⭐⭐ The properties of the body of a type. */
function propertiesOf(body: string): PropType[] {
  const props: PropType[] = [];
  const pattern = /(?:readonly[ \t]+)?([A-Za-z_][\w]*)[ \t]*\??[ \t]*:[ \t]*([^;]+);/g;
  let match = pattern.exec(body);
  while (match !== null) {
    props.push({ name: match[1]!, type: match[2]!.replace(/\s+/g, ' ').trim() });
    match = pattern.exec(body);
  }
  return props;
}

// ------------------------------------------------------------ the context of the scan

interface SourceFile {
  readonly text: string;
  readonly masked: string;
}

interface ScanContext {
  readonly files: Map<string, SourceFile>;
  readonly functions: Map<string, FuncDef>;
  readonly types: Map<string, TypeDef>;
  readonly schema: Schema;
}

/** ⭐⭐⭐ One field, with the place that declares it. */
interface FieldOrigin {
  readonly name: string;
  readonly file: string;
  readonly line: number;
  readonly source: FieldSource;
}

/** ⭐⭐⭐ A set of fields (the content of a row or of a value). */
interface Fields {
  readonly names: readonly FieldOrigin[];
  readonly opaque: boolean;
}

/** ⭐⭐⭐ An object: its named properties and its fallback (a row). */
interface Props {
  readonly props: Map<string, Fields>;
  readonly fallback: Fields | null;
}

const EMPTY_FIELDS: Fields = { names: [], opaque: false };

function emptyProps(): Props {
  return { props: new Map(), fallback: null };
}

function fieldsOf(props: Props): Fields {
  if (props.fallback !== null) return props.fallback;
  const names: FieldOrigin[] = [];
  let opaque = false;
  for (const value of props.props.values()) {
    for (const name of value.names) names.push(name);
    if (value.opaque) opaque = true;
  }
  return { names, opaque };
}

// ------------------------------------------------------------ the low-level readers

/** ⭐⭐⭐ The literals of a region (the strings and the templates). */
function literalsOf(masked: string, from: number, to: number): { start: number; end: number }[] {
  const found: { start: number; end: number }[] = [];
  let index = from;
  while (index < to) {
    const character = masked[index]!;
    if (character === "'" || character === '"' || character === '`') {
      let end = index + 1;
      while (end < to && masked[end] !== character) end += 1;
      found.push({ start: index, end });
      index = end + 1;
      continue;
    }
    index += 1;
  }
  return found;
}

/** ⭐⭐⭐ The columns of a select (the text between `select` and `from`). */
function columnsOf(selectText: string): { readonly items: readonly string[]; readonly opaque: boolean } {
  const lower = selectText.toLowerCase();
  const start = lower.indexOf('select');
  if (start === -1) return { items: [], opaque: false };
  let depth = 0;
  let end = -1;
  for (let index = start + 6; index < selectText.length; index += 1) {
    const character = selectText[index]!;
    if (character === '(') depth += 1;
    else if (character === ')') depth -= 1;
    else if (depth === 0 && lower.startsWith('from', index) && /\s/.test(selectText[index - 1] ?? ' ')) {
      end = index;
      break;
    }
  }
  const list = end === -1 ? selectText.slice(start + 6) : selectText.slice(start + 6, end);
  const items: string[] = [];
  let depthInner = 0;
  let current = '';
  for (const character of list) {
    if (character === '(') depthInner += 1;
    if (character === ')') depthInner -= 1;
    if (character === ',' && depthInner === 0) {
      items.push(current);
      current = '';
      continue;
    }
    current += character;
  }
  if (current.trim() !== '') items.push(current);
  let opaque = false;
  for (const item of items) {
    if (item.trim() === '*' || /\.\s*\*$/.test(item.trim())) opaque = true;
  }
  return { items, opaque };
}

/** ⭐⭐⭐ The name that a column of a select carries into the row. */
export function nameOfColumn(item: string): string | null {
  const text = item.trim().replace(/\s+/g, ' ');
  if (text === '') return null;
  const alias = /\bas\s+([A-Za-z_][\w]*)\s*$/i.exec(text);
  if (alias !== null) return alias[1]!;
  if (text === '*') return '*';
  const qualified = /^([A-Za-z_][\w]*)\.([A-Za-z_][\w]*)$/.exec(text);
  if (qualified !== null) return qualified[2]!;
  if (/^[A-Za-z_][\w]*$/.test(text)) return text;
  const call = /^([A-Za-z_][\w]*)\s*\(/.exec(text);
  if (call !== null) return call[1]!;
  return null;
}

/** ⭐⭐⭐ The table that a select reads. */
function tableOf(selectText: string): string | null {
  const lower = selectText.toLowerCase();
  const start = lower.indexOf('select');
  if (start === -1) return null;
  let depth = 0;
  for (let index = start + 6; index < selectText.length; index += 1) {
    const character = selectText[index]!;
    if (character === '(') depth += 1;
    else if (character === ')') depth -= 1;
    else if (depth === 0 && lower.startsWith('from', index) && /\s/.test(selectText[index - 1] ?? ' ')) {
      const rest = selectText.slice(index + 4).trim();
      const match = /^([A-Za-z_][\w]*)/.exec(rest);
      return match === null ? null : match[1]!;
    }
  }
  return null;
}

/** ⭐⭐⭐ The fields of ONE select statement (the offsets are absolute). */
function selectFields(
  text: string,
  masked: string,
  file: string,
  literalStart: number,
  literalEnd: number,
  schema: Schema,
): Fields {
  const value = text.slice(literalStart + 1, literalEnd);
  const line = lineOf(masked, literalStart);
  if (!/^\s*select\b/i.test(value)) return EMPTY_FIELDS;
  const { items, opaque } = columnsOf(value);
  const names: FieldOrigin[] = [];
  for (const item of items) {
    const name = nameOfColumn(item);
    if (name === null || name === '*') continue;
    names.push({ name, file, line, source: 'select' });
  }
  let isOpaque = false;
  if (opaque) {
    const table = tableOf(value);
    const declared = table === null ? undefined : schema[table];
    if (declared === undefined) {
      isOpaque = true;
    } else {
      for (const column of declared) {
        names.push({ name: column, file, line, source: 'schema' });
      }
    }
  }
  return { names, opaque: isOpaque };
}

// ------------------------------------------------------------ the object literals

/** ⭐⭐⭐ One key of an object literal. */
interface BodyKey {
  readonly name: string;
  readonly line: number;
  readonly value: string;
  readonly valueOffset: number;
}

/** ⭐⭐⭐ The keys of an object literal (the recursive walk). */
export function objectKeys(text: string, masked: string, open: number, close: number): BodyKey[] {
  const keys: BodyKey[] = [];
  let index = open + 1;
  let depth = 0;
  let expectKey = true;
  while (index < close) {
    const character = masked[index]!;
    if (character === '{' || character === '[' || character === '(') {
      depth += 1;
      index += 1;
      continue;
    }
    if (character === '}' || character === ']' || character === ')') {
      depth -= 1;
      index += 1;
      continue;
    }
    if (depth === 0 && character === ',') {
      expectKey = true;
      index += 1;
      continue;
    }
    if (depth === 0 && expectKey) {
      if (/\s/.test(character)) {
        index += 1;
        continue;
      }
      const keyMatch = /^([A-Za-z_$][\w$]*|'[^']*'|"[^"]*")\s*(:?)/.exec(masked.slice(index));
      if (keyMatch === null) {
        index += 1;
        continue;
      }
      const name = keyMatch[1]!.replace(/^['"]|['"]$/g, '');
      // ⭐⭐⭐ FIX (w6-5): a QUOTED key is blanked by `maskCode` ⇒ the name
      // ⭐⭐⭐ must be read from the ORIGINAL text (the offsets are equal).
      const rawKey = text.slice(index, index + keyMatch[1]!.length);
      const realName = /^['"]/.test(rawKey) ? rawKey.replace(/^['"]|['"]$/g, '') : name;
      const afterKey = index + keyMatch[0].length;
      let valueEnd = afterKey;
      let valueDepth = 0;
      while (valueEnd < close) {
        const inner = masked[valueEnd]!;
        if (inner === '{' || inner === '[' || inner === '(') valueDepth += 1;
        else if (inner === '}' || inner === ']' || inner === ')') {
          if (valueDepth === 0) break;
          valueDepth -= 1;
        } else if (inner === ',' && valueDepth === 0) break;
        valueEnd += 1;
      }
      keys.push({
        name: realName,
        line: lineOf(masked, index),
        value: text.slice(afterKey, valueEnd).trim(),
        valueOffset: afterKey,
      });
      index = valueEnd;
      expectKey = false;
      continue;
    }
    index += 1;
  }
  return keys;
}

/** ⭐⭐⭐ The returns of a region (the absolute offsets). */
function findReturns(
  text: string,
  masked: string,
  from: number,
  to: number,
): { readonly object: boolean; readonly at: number; readonly expression: string }[] {
  const found: { object: boolean; at: number; expression: string }[] = [];
  const pattern = /\breturn\b/g;
  const scope = masked.slice(from, to);
  let match = pattern.exec(scope);
  while (match !== null) {
    const at = from + match.index + match[0].length;
    let index = at;
    while (index < to && /\s/.test(masked[index]!)) index += 1;
    if (masked[index] === '{') {
      found.push({ object: true, at: index, expression: '' });
    } else {
      let end = index;
      let depth = 0;
      while (end < to) {
        const character = masked[end]!;
        if (character === '(' || character === '[') depth += 1;
        else if (character === ')' || character === ']') depth -= 1;
        else if (character === ';' && depth === 0) break;
        else if (character === '\n' && depth === 0) break;
        end += 1;
      }
      found.push({ object: false, at: index, expression: text.slice(index, end).trim() });
    }
    match = pattern.exec(scope);
  }
  return found;
}

// ------------------------------------------------------------ the resolver

/** ⭐⭐⭐ The local variable of a region (`const NAME = …`). */
function localAssignment(
  masked: string,
  from: number,
  to: number,
  name: string,
): { start: number; end: number } | null {
  const pattern = new RegExp(`(?:^|[\\s;{(])(?:const|let|var)[ \\t]+${name}[ \\t]*(?::[^=;]*?)?=`, 'g');
  const scope = masked.slice(from, to);
  let match = pattern.exec(scope);
  while (match !== null) {
    const at = from + match.index + match[0].length;
    let depth = 0;
    let index = at;
    while (index < to) {
      const character = masked[index]!;
      if (character === '{' || character === '[' || character === '(') depth += 1;
      else if (character === '}' || character === ']' || character === ')') {
        if (depth === 0) break;
        depth -= 1;
      } else if (character === ';' && depth === 0) break;
      index += 1;
    }
    return { start: at, end: index };
  }
  return null;
}

/** ⭐⭐⭐ The path of an import, relative to the root. */
function resolveImport(from: string, specifier: string): string {
  if (!specifier.startsWith('.')) return specifier;
  const folder = nodePath.dirname(from);
  return nodePath.join(folder, specifier).split(nodePath.sep).join('/');
}

/** ⭐⭐⭐ Find a function of the tree (by the file and the name). */
function findFunction(ctx: ScanContext, file: string, name: string, visited: Set<string>): FuncDef | undefined {
  const direct = ctx.functions.get(`${file}#${name}`);
  if (direct !== undefined) return direct;
  const source = ctx.files.get(file);
  if (source === undefined) return undefined;
  const key = `${file}#${name}`;
  if (visited.has(key)) return undefined;
  visited.add(key);
  const barrel = new RegExp(
    `export\\s*\\{[^}]*\\b${name}\\b[^}]*\\}\\s*from\\s*'([^']+)'`,
  ).exec(source.text);
  if (barrel !== null) {
    const found = findFunction(ctx, resolveImport(file, barrel[1]!), name, visited);
    if (found !== undefined) return found;
  }
  const imported = new RegExp(
    `import\\s*\\{[^}]*\\b${name}\\b[^}]*\\}\\s*from\\s*'([^']+)'`,
  ).exec(source.text);
  if (imported !== null) {
    const found = findFunction(ctx, resolveImport(file, imported[1]!), name, visited);
    if (found !== undefined) return found;
  }
  return undefined;
}

/** ⭐⭐⭐ Every function of the tree that carries a name (the last resort). */
function functionsNamed(ctx: ScanContext, name: string): FuncDef[] {
  const found: FuncDef[] = [];
  for (const [key, definition] of ctx.functions) {
    if (key.endsWith(`#${name}`)) found.push(definition);
  }
  return found;
}

/**
 * ⭐⭐⭐ FIX (w6-5): a CAST (`row as Record<string, unknown> | undefined`)
 *   ⭐⭐⭐ hides the value from the resolver ⇒ ⇒ the cast is stripped.
 *   ⭐⭐⭐ The stripped text is a PREFIX of the original ⇒ the offsets
 *   ⭐⭐⭐ of the file stay exact.
 */
export function stripCast(text: string): string {
  const masked = maskCode(text);
  let depth = 0;
  for (let index = 0; index + 4 <= masked.length; index += 1) {
    const character = masked[index]!;
    if (character === '(' || character === '[' || character === '{') depth += 1;
    else if (character === ')' || character === ']' || character === '}') depth -= 1;
    else if (
      depth === 0 &&
      masked.startsWith(' as ', index) &&
      /[A-Za-z_$(]/.test(masked[index + 4] ?? '')
    ) {
      return text.slice(0, index).trim();
    }
  }
  return text;
}

/**
 * ⭐⭐⭐ RESOLVE AN EXPRESSION INTO THE FIELDS THAT IT CARRIES.
 *   ⭐ The resolution follows the VALUE (a variable, a property, a call)
 *   ⭐ and, when the value is not visible, the TYPE that the code
 *   ⭐ declares ⇒ ⇒ the tool never invents a field.
 *   ⭐ `exprOffset` is the offset of the expression in the file ⇒ the
 *   ⭐ offsets of the sub-expressions are exact.
 */
function resolveExpr(
  ctx: ScanContext,
  expr: string,
  exprOffset: number,
  file: string,
  regionFrom: number,
  regionTo: number,
  visited: Set<string>,
): Props {
  const text = expr.trim();
  if (text === '') return emptyProps();
  const source = ctx.files.get(file);
  if (source === undefined) return emptyProps();
  const offset = exprOffset + (expr.length - expr.trimStart().length);
  // ⭐⭐⭐ FIX (w6-5): a CAST (`row as Record<string, unknown> | undefined`)
  // ⭐⭐⭐ hides the value from the resolver ⇒ ⇒ the cast is stripped.
  // ⭐⭐⭐ The stripped text is a PREFIX of the original ⇒ the offsets stay.
  const bare = stripCast(text);
  const value0 = bare === text ? text : bare;
  const offset0 = offset + (text.length - value0.length);

  // ⭐⭐⭐ an object literal (the answer of a function).
  if (value0.startsWith('{')) {
    const open = offset0;
    const close = matchingBrace(source.masked, open);
    const keys = objectKeys(source.text, source.masked, open, close);
    const props = new Map<string, Fields>();
    for (const key of keys) {
      props.set(
        key.name,
        fieldsOf(resolveExpr(ctx, key.value, key.valueOffset, file, regionFrom, regionTo, visited)),
      );
    }
    return { props, fallback: null };
  }

  // ⭐⭐⭐ a property path (`detail.customer` · `page.rows`).
  // ⭐⭐⭐ FIX (w6-5): an INDEX is allowed (`customer.rows[0]`) ⇒ ⇒ the
  // ⭐⭐⭐ element of a list of rows carries the fields of the row.
  const path = /^(?:await\s+)?([A-Za-z_$][\w$]*)((?:\.[A-Za-z_$][\w$]*)+)(?:\[\d+\])?$/.exec(value0);
  if (path !== null) {
    const root = resolveName(ctx, path[1]!, file, regionFrom, regionTo, visited);
    let current = root;
    for (const step of path[2]!.split('.').filter((part) => part !== '')) {
      if (current.props.has(step)) {
        current = { props: new Map([[step, current.props.get(step)!]]), fallback: current.fallback };
      } else {
        current =
          current.fallback === null
            ? emptyProps()
            : { props: new Map(), fallback: current.fallback };
        break;
      }
    }
    return current;
  }

  // ⭐⭐⭐ a bare name (a local variable).
  if (/^[A-Za-z_$][\w$]*$/.test(value0)) {
    return resolveName(ctx, value0, file, regionFrom, regionTo, visited);
  }

  // ⭐⭐⭐ a call.
  const call = /^(?:await\s+)?([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)\s*(?:<[^>]*>)?\s*\(([\s\S]*)\)$/.exec(value0);
  if (call !== null) {
    const argsOffset = offset0 + value0.indexOf(call[2]!);
    return resolveCall(ctx, call[1]!, call[2]!, argsOffset, file, regionFrom, regionTo, visited);
  }

  // ⭐⭐⭐ a literal that is a select (written in place).
  const literal = literalsOf(source.masked, offset0, offset0 + value0.length)[0];
  if (literal !== undefined) {
    const fields = selectFields(source.text, source.masked, file, literal.start, literal.end, ctx.schema);
    if (fields.names.length > 0) return { props: new Map(), fallback: fields };
  }
  return emptyProps();
}

/** ⭐⭐⭐ Resolve a name (a local variable, then a declared type). */
function resolveName(
  ctx: ScanContext,
  name: string,
  file: string,
  regionFrom: number,
  regionTo: number,
  visited: Set<string>,
): Props {
  const source = ctx.files.get(file);
  if (source === undefined) return emptyProps();
  const assignment = localAssignment(source.masked, regionFrom, regionTo, name);
  if (process.env['W6_DEBUG'] !== undefined) {
    process.stderr.write(`DEBUG · name ${name} · in ${file} · found=${assignment === null ? 'NO' : 'YES'}\n`);
  }
  if (assignment !== null) {
    const value = source.text.slice(assignment.start, assignment.end);
    const resolved = resolveExpr(ctx, value, assignment.start, file, regionFrom, regionTo, visited);
    if (resolved.fallback !== null || resolved.props.size > 0) return resolved;
  }
  const type = ctx.types.get(name);
  if (type !== undefined) {
    return { props: new Map(), fallback: typeFields(ctx, type, visited) };
  }
  return emptyProps();
}

/** ⭐⭐⭐ Resolve a call (a query, a transaction, or a function of the tree). */
function resolveCall(
  ctx: ScanContext,
  calleePath: string,
  args: string,
  argsOffset: number,
  file: string,
  regionFrom: number,
  regionTo: number,
  visited: Set<string>,
): Props {
  const source = ctx.files.get(file);
  if (source === undefined) return emptyProps();
  const simple = calleePath.split('.').pop() ?? calleePath;

  if (simple === 'query') {
    const maskedArgs = maskCode(args);
    const literal = literalsOf(maskedArgs, 0, maskedArgs.length)[0];
    if (literal !== undefined) {
      const value = args.slice(literal.start + 1, literal.end);
      if (/^\s*select\b/i.test(value)) {
        return {
          props: new Map(),
          fallback: selectFields(
            source.text,
            source.masked,
            file,
            argsOffset + literal.start,
            argsOffset + literal.end,
            ctx.schema,
          ),
        };
      }
    }
    return emptyProps();
  }

  if (simple === 'run') {
    const maskedArgs = maskCode(args);
    // ⭐⭐⭐ the arrow of a block (`async (uow) => { … }`).
    const block = /async\s*\([^)]*\)\s*=>\s*\{/.exec(maskedArgs);
    if (block !== null) {
      const open = block.index + block[0].length - 1;
      const close = matchingBrace(maskedArgs, open);
      const definition: FuncDef = {
        name: '<arrow>',
        file,
        line: lineOf(source.masked, argsOffset + open),
        start: argsOffset + open + 1,
        end: argsOffset + close,
        returnType: '',
      };
      return propsOfBody(ctx, definition, visited);
    }
    // ⭐⭐⭐ the arrow of an expression (`(uow) => listCustomers(…)`).
    const arrows = /(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>\s*/g;
    let last: { at: number; length: number } | null = null;
    let arrow = arrows.exec(maskedArgs);
    while (arrow !== null) {
      last = { at: arrow.index + arrow[0].length, length: arrow[0].length };
      arrow = arrows.exec(maskedArgs);
    }
    if (last !== null) {
      const end = expressionEnd(maskedArgs, last.at);
      const value = args.slice(last.at, end).trim();
      if (value !== '') {
        return resolveExpr(ctx, value, argsOffset + last.at, file, regionFrom, regionTo, visited);
      }
    }
    return emptyProps();
  }

  const definition = findFunction(ctx, file, simple, visited);
  if (process.env['W6_DEBUG'] !== undefined) {
    process.stderr.write(`DEBUG · call ${calleePath} · in ${file} · simple=${simple} · found=${JSON.stringify(definition === undefined ? null : { file: definition.file, name: definition.name, line: definition.line })}\n`);
  }
  if (definition !== undefined) {
    const key = `${definition.file}#${definition.name}`;
    if (visited.has(key)) return emptyProps();
    visited.add(key);
    return propsOfBody(ctx, definition, visited);
  }

  // ⭐⭐⭐ the last resort: a function of the same name somewhere in the tree.
  for (const candidate of functionsNamed(ctx, simple)) {
    const key = `${candidate.file}#${candidate.name}`;
    if (visited.has(key)) continue;
    visited.add(key);
    const resolved = propsOfBody(ctx, candidate, visited);
    const fields = fieldsOf(resolved);
    if (fields.names.length > 0) return resolved;
  }

  const type = ctx.types.get(simple);
  if (type !== undefined) return { props: new Map(), fallback: typeFields(ctx, type, visited) };
  return emptyProps();
}

/** ⭐⭐⭐ The properties of the body of a function (the value that it returns). */
function propsOfBody(ctx: ScanContext, definition: FuncDef, visited: Set<string>): Props {
  const source = ctx.files.get(definition.file);
  if (source === undefined) return emptyProps();
  const returns = findReturns(source.text, source.masked, definition.start, definition.end);

  // ⭐⭐⭐ FIX (w6-5): a function may return in SEVERAL branches ⇒ ⇒
  // ⭐⭐⭐ every object return is read and the props are MERGED ⇒ ⇒ the
  // ⭐⭐⭐ table holds the UNION of what can reach the response.
  // ⭐⭐⭐ (before the fix the FIRST return won ⇒ ⇒ an early guard
  // ⭐⭐⭐ return (`{ customer: null }`) hid the real shape of the body).
  const props = new Map<string, Fields>();
  for (const returned of returns) {
    if (!returned.object) continue;
    const close = matchingBrace(source.masked, returned.at);
    const keys = objectKeys(source.text, source.masked, returned.at, close);
    // ⭐⭐⭐ each return is resolved on its own copy of the visited set
    // ⭐⭐⭐ ⇒ ⇒ one branch cannot hide the fields of another branch.
    const branch = new Set(visited);
    for (const key of keys) {
      const resolved = fieldsOf(
        resolveExpr(
          ctx,
          key.value,
          key.valueOffset,
          definition.file,
          definition.start,
          definition.end,
          branch,
        ),
      );
      const existing = props.get(key.name);
      if (existing === undefined || (existing.names.length === 0 && resolved.names.length > 0)) {
        props.set(key.name, resolved);
      }
    }
  }
  if (props.size > 0) return { props, fallback: null };

  for (const returned of returns) {
    if (returned.expression === '') continue;
    const resolved = resolveExpr(
      ctx,
      returned.expression,
      returned.at,
      definition.file,
      definition.start,
      definition.end,
      visited,
    );
    if (resolved.fallback !== null || resolved.props.size > 0) return resolved;
  }

  if (definition.returnType !== '') {
    const fields = typeTextFields(ctx, definition.returnType, visited);
    if (fields.names.length > 0) return { props: new Map(), fallback: fields };
  }

  // ⭐⭐⭐ the fallback: the selects of the body and the `map` functions.
  const names: FieldOrigin[] = [];
  let opaque = false;
  for (const literal of literalsOf(source.masked, definition.start, definition.end)) {
    const value = source.text.slice(literal.start + 1, literal.end);
    if (!/^\s*select\b/i.test(value)) continue;
    const fields = selectFields(
      source.text,
      source.masked,
      definition.file,
      literal.start,
      literal.end,
      ctx.schema,
    );
    for (const name of fields.names) names.push(name);
    if (fields.opaque) opaque = true;
  }
  for (const mapName of mapCallsOf(source.masked.slice(definition.start, definition.end))) {
    const callee = findFunction(ctx, definition.file, mapName, new Set(visited));
    if (callee === undefined) continue;
    const inner = ctx.files.get(callee.file);
    if (inner === undefined) continue;
    for (const returned of findReturns(inner.text, inner.masked, callee.start, callee.end)) {
      if (!returned.object) continue;
      const close = matchingBrace(inner.masked, returned.at);
      for (const key of objectKeys(inner.text, inner.masked, returned.at, close)) {
        if (key.name.startsWith('...')) continue;
        names.push({ name: key.name, file: callee.file, line: key.line, source: 'map' });
      }
    }
  }
  if (names.length === 0) return emptyProps();
  return { props: new Map(), fallback: { names, opaque } };
}

/** ⭐⭐⭐ The end of an expression (the place where the value stops). */
function expressionEnd(masked: string, from: number): number {
  let depth = 0;
  for (let index = from; index < masked.length; index += 1) {
    const character = masked[index]!;
    if (character === '(' || character === '[' || character === '{') depth += 1;
    else if (character === ')' || character === ']' || character === '}') {
      if (depth === 0) return index;
      depth -= 1;
    } else if (character === ',' && depth === 0) return index;
    else if (character === ';' && depth === 0) return index;
  }
  return masked.length;
}

/** ⭐⭐⭐ The names that a body passes to a `map`. */
function mapCallsOf(maskedBody: string): string[] {
  const found: string[] = [];
  const pattern = /\.map\s*\(\s*([A-Za-z_$][\w$]*)\s*\)/g;
  let match = pattern.exec(maskedBody);
  while (match !== null) {
    found.push(match[1]!);
    match = pattern.exec(maskedBody);
  }
  return found;
}

/** ⭐⭐⭐ The fields of a declared type. */
function typeFields(ctx: ScanContext, type: TypeDef, visited: Set<string>): Fields {
  const names: FieldOrigin[] = [];
  for (const property of type.props) {
    const inner = typeTextFields(ctx, property.type, visited);
    for (const name of inner.names) names.push(name);
  }
  return { names, opaque: false };
}

/** ⭐⭐⭐ The fields of a type that a declaration writes. */
function typeTextFields(ctx: ScanContext, typeText: string, visited: Set<string>): Fields {
  const text = typeText.trim();
  if (text === '') return EMPTY_FIELDS;
  const promise = /^Promise<([\s\S]*)>$/.exec(text);
  const inner = promise === null ? text : promise[1]!.trim();
  const array = /^(?:readonly[ \t]+)?([A-Za-z_][\w]*)\[\]$/.exec(inner);
  if (array !== null) {
    const target = ctx.types.get(array[1]!);
    return target === undefined ? EMPTY_FIELDS : typeFields(ctx, target, visited);
  }
  if (inner.startsWith('{')) {
    const names: FieldOrigin[] = [];
    for (const property of propertiesOf(inner)) {
      for (const name of typeTextFields(ctx, property.type, visited).names) names.push(name);
    }
    return { names, opaque: false };
  }
  const identifier = /^([A-Za-z_][\w]*)$/.exec(inner);
  if (identifier !== null) {
    const target = ctx.types.get(identifier[1]!);
    if (target === undefined) return EMPTY_FIELDS;
    const key = `${target.file}#${target.name}`;
    if (visited.has(key)) return EMPTY_FIELDS;
    visited.add(key);
    const names: FieldOrigin[] = [];
    for (const property of target.props) {
      for (const name of typeTextFields(ctx, property.type, visited).names) {
        names.push({ ...name, file: target.file, line: target.line, source: 'type' });
      }
    }
    return { names, opaque: false };
  }
  return EMPTY_FIELDS;
}

// ------------------------------------------------------------ the scan of the API

/** ⭐⭐⭐ The route that a handler answers (a label read from the table of the routes). */
function routeOf(routeText: string, maskedRoute: string, handler: string): string {
  const escaped = handler.replace('#', '\\#');
  const call = new RegExp(`this\\.${escaped}\\s*\\(`).exec(maskedRoute);
  if (call === null) return '';
  const before = routeText.slice(0, call.index);
  const patterns = [
    /path === '([^']+)'/g,
    /segments\[1\] === '([^']+)'/g,
    /segments\[2\] === '([^']+)'/g,
    /segments\[3\] === '([^']+)'/g,
  ];
  let best = '';
  let bestAt = -1;
  for (const pattern of patterns) {
    let match = pattern.exec(before);
    while (match !== null) {
      if (match.index > bestAt) {
        bestAt = match.index;
        best = match[1]!;
      }
      match = pattern.exec(before);
    }
  }
  return best;
}

/** ⭐⭐⭐ The operation that a handler authorizes (the gate of the core). */
function operationOf(text: string): string | null {
  const pattern = /#authorize(?:Ticket)?\s*\(\s*context\s*,\s*'([^']+)'/g;
  const match = pattern.exec(text);
  return match === null ? null : match[1]!;
}

/** ⭐⭐⭐ Is the handler the answer of the authentication? */
function isAuthAnswer(text: string): boolean {
  return /\blogin\s*\(/.test(text);
}

/** ⭐⭐⭐ The scope that bounds the answer of a handler. */
function scopeOf(text: string, masked: string): { readonly scope: string; readonly hasScope: boolean } {
  const own =
    /assignee_actor_id\s*=/.test(text) ||
    /roleScopeClause\s*\(/.test(text) ||
    /scopeClause\s*\(/.test(text) ||
    /scopeIsOwnOnly\s*\(/.test(text) ||
    /roleIsOwnOnly\s*\(/.test(text) ||
    /role\s*!==?\s*'agent'/.test(text);
  // ⭐⭐⭐ the tenant of the answer: the predicate of the statement, or the
  // ⭐⭐⭐ tenant of the session (the context) — either way the answer
  // ⭐⭐⭐ never leaves the company of the caller.
  const tenant = /tenant_id/.test(text) || /tenantId/.test(masked) || /tenant_id/.test(masked);
  if (tenant && own) return { scope: 'tenant+own', hasScope: true };
  if (tenant) return { scope: 'tenant', hasScope: true };
  if (own) return { scope: 'own', hasScope: true };
  return { scope: 'none', hasScope: false };
}

/** ⭐⭐⭐ The roles that hold a capability. */
export function rolesOf(roles: Record<string, string[]>, capability: string): string[] {
  const holding: string[] = [];
  for (const [role, capabilities] of Object.entries(roles)) {
    if (capabilities.includes(capability)) holding.push(role);
  }
  return holding;
}

/** ⭐⭐⭐ The scan of one tree. */
export function scanRoot(root: string): ExposureReport {
  const logText = readText(root, LOG_FILE);
  if (logText === null) {
    throw new Error(`the list of the sensitive fields is not there: ${LOG_FILE}`);
  }
  const logSensitiveFields = parseSensitiveFields(logText);
  const roles = parseRoleCapabilities(readText(root, CAPABILITY_FILE) ?? '');
  const operations = parseAuthorizationOperations(readText(root, AUTHORIZATION_FILE) ?? '');
  const ticketOperations = parseTicketOperations(readText(root, TICKET_POLICY_FILE) ?? '');

  const migrationFiles: { name: string; text: string }[] = [];
  try {
    const folder = nodePath.join(root, MIGRATIONS_FOLDER);
    for (const name of fs.readdirSync(folder).sort()) {
      if (!name.endsWith('.sql')) continue;
      migrationFiles.push({ name, text: fs.readFileSync(nodePath.join(folder, name), 'utf8') });
    }
  } catch {
    // ⭐ the folder is not there ⇒ the schema stays empty ⇒ a `select *` stays opaque.
  }
  const schema = parseSchema(migrationFiles);

  const files = new Map<string, SourceFile>();
  const functions = new Map<string, FuncDef>();
  const types = new Map<string, TypeDef>();
  const constantSources: { file: string; text: string }[] = [];
  for (const folder of GRAPH_FOLDERS) {
    for (const full of filesOf(nodePath.join(root, folder))) {
      const relative = nodePath.relative(root, full).split(nodePath.sep).join('/');
      let text: string;
      try {
        text = fs.readFileSync(full, 'utf8');
      } catch {
        continue;
      }
      const masked = maskCode(text);
      files.set(relative, { text, masked });
      constantSources.push({ file: relative, text });
      for (const definition of parseFunctions(text, masked, relative)) {
        functions.set(`${relative}#${definition.name}`, definition);
      }
      for (const type of parseTypes(text, masked, relative)) {
        types.set(type.name, type);
      }
    }
  }
  const constants = parseConstants(constantSources);
  const ctx: ScanContext = { files, functions, types, schema };

  const api = files.get(API_FILE);
  const raw: RawExposure[] = [];
  let buildSites = 0;

  if (api !== undefined) {
    const routeStart = api.masked.indexOf('#route');
    const routeEnd = routeStart === -1 ? 0 : api.masked.indexOf('{', routeStart);
    const routeText = routeStart === -1 ? '' : api.text.slice(0, routeEnd);
    const routeMasked = routeStart === -1 ? '' : api.masked.slice(0, routeEnd);

    const handlerPattern = /(?:^|\n)[ \t]{2}(?:async[ \t]+)?#([A-Za-z_$][\w$]*)[ \t]*\(/g;
    let match = handlerPattern.exec(api.masked);
    while (match !== null) {
      const name = `#${match[1]!}`;
      const open = api.masked.indexOf('{', match.index);
      if (open !== -1) {
        const close = matchingBrace(api.masked, open);
        const body = api.text.slice(open + 1, close);
        const maskedBody = api.masked.slice(open + 1, close);
        const operation = operationOf(body);
        const declared =
          operation === null ? null : ticketOperations[operation] ?? operations[operation] ?? null;
        // ⭐⭐⭐ the map of the operations writes the NAME of a constant ⇒
        // ⭐⭐⭐ the guard reads the value of the constant.
        const capability = declared === null ? null : constants[declared] ?? declared;
        const reaching = capability === null ? [] : rolesOf(roles, capability);
        const route = routeOf(routeText, routeMasked, name);
        const scope = scopeOf(body, maskedBody);
        const auth = isAuthAnswer(body);

        for (const site of findBodies(api.text, api.masked, open + 1, close)) {
          buildSites += 1;
          const siteRoles = auth ? ['the caller that authenticated'] : reaching;
          for (const key of site.keys) {
            const visited = new Set<string>([`${API_FILE}#${name}`]);
            const resolved = resolveExpr(
              ctx,
              key.value,
              key.valueOffset,
              API_FILE,
              open + 1,
              close,
              visited,
            );
            const fields = fieldsOf(resolved);
            if (process.env['W6_DEBUG'] !== undefined) {
              process.stderr.write(
                `DEBUG · site · handler=${name} · key=${key.name} · names=${
                  fields.names.length === 0
                    ? '—'
                    : fields.names.map((one) => `${one.name}@${one.file}:${one.line}`).join(',')
                }\n`,
              );
            }
            if (fields.names.length === 0) {
              raw.push({
                field: key.name,
                file: API_FILE,
                line: key.line,
                handler: name,
                route,
                responseKey: key.name,
                roles: siteRoles,
                capability,
                owningCapability: '—',
                scope: scope.scope,
                reason: '',
                source: 'envelope',
              });
              continue;
            }
            for (const origin of fields.names) {
              raw.push({
                field: origin.name,
                file: origin.file,
                line: origin.line,
                handler: name,
                route,
                responseKey: key.name,
                roles: siteRoles,
                capability,
                owningCapability: '—',
                scope: scope.scope,
                reason: '',
                source: origin.source,
              });
            }
          }
        }
      }
      match = handlerPattern.exec(api.masked);
    }
  }

  return assemble(root, files.size, buildSites, raw, logSensitiveFields, roles);
}

/** ⭐⭐⭐ The bodies that a handler builds (the sites of a response). */
function findBodies(
  text: string,
  masked: string,
  from: number,
  to: number,
): { keys: readonly BodyKey[] }[] {
  const found: { keys: readonly BodyKey[] }[] = [];
  const pattern = /\bbody\s*:/g;
  const scope = masked.slice(from, to);
  let match = pattern.exec(scope);
  while (match !== null) {
    const open = from + match.index;
    // ⭐⭐⭐ FIX (w6-5): the `body:` must OPEN the object ⇒ it must be
    // ⭐⭐⭐ followed by `{`. Without this a type annotation (`body:
    // ⭐⭐⭐ unknown` in the signature of `#send`) grabbed the NEXT `{`
    // ⭐⭐⭐ of the file ⇒ the headers of the HTTP were counted as the
    // ⭐⭐⭐ fields of the body.
    let brace = open + match[0].length;
    while (brace < to && /\s/.test(masked[brace]!)) brace += 1;
    if (brace < to && masked[brace] === '{') {
      const close = matchingBrace(masked, brace);
      found.push({ keys: objectKeys(text, masked, brace, close) });
    }
    match = pattern.exec(scope);
  }
  return found;
}

// ------------------------------------------------------------ the classification

interface RawExposure {
  readonly field: string;
  readonly file: string;
  readonly line: number;
  readonly handler: string;
  readonly route: string;
  readonly responseKey: string;
  readonly roles: readonly string[];
  readonly capability: string | null;
  readonly owningCapability: string;
  readonly scope: string;
  readonly reason: string;
  readonly source: FieldSource;
}

/** ⭐⭐⭐ The written reason of a leak (when there is one). */
export function justificationOf(
  justifications: readonly Justification[],
  file: string,
  handler: string,
  responseKey: string,
  field: string,
): Justification | undefined {
  return justifications.find(
    (entry) =>
      entry.file === file &&
      entry.handler === handler &&
      entry.responseKey === responseKey &&
      entry.field === field,
  );
}

function assemble(
  root: string,
  files: number,
  buildSites: number,
  raw: readonly RawExposure[],
  logSensitiveFields: readonly string[],
  roles: Record<string, string[]>,
): ExposureReport {
  const sensitive = new Set<string>([...logSensitiveFields, ...Object.keys(RESPONSE_SENSITIVE_EXTRA)]);
  const exposures: FieldExposure[] = [];
  const byClass: Record<ExposureClass, number> = { leaked: 0, role_scoped: 0, public_safe: 0 };
  let unjustified = 0;
  let justified = 0;
  let openItems = 0;
  const seen = new Set<string>();

  for (const entry of raw) {
    const signature = `${entry.file}|${entry.handler}|${entry.responseKey}|${entry.field}`;
    if (seen.has(signature)) continue;
    seen.add(signature);
    const owner = FIELD_OWNERS[entry.field];
    let classification: ExposureClass;
    let reason: string;
    // ⭐⭐⭐ the export of the privacy IS the declared purpose of handing
    // ⭐⭐⭐ the data of the tenant over ⇒ ⇒ the capability of the export
    // ⭐⭐⭐ owns every field that it carries.
    const owning =
      entry.capability === 'privacy.export'
        ? 'privacy.export'
        : owner ?? '—';
    let justification: string | null = null;
    let open = false;

    if (!sensitive.has(entry.field)) {
      classification = 'public_safe';
      reason = 'the name is a general one (it is not on the list of the sensitive fields).';
    } else if (owner === 'never') {
      if (entry.roles.includes('the caller that authenticated') && entry.field === 'token') {
        classification = 'role_scoped';
        reason =
          'the token IS the answer of the authentication: it is delivered once to the caller that just proved its passcode, and only its hash is stored.';
      } else {
        classification = 'leaked';
        reason = 'a credential must never reach a response.';
      }
    } else if (entry.scope === 'none') {
      classification = 'leaked';
      reason = 'the field leaves without a declared scope (no tenant predicate was found).';
    } else if (entry.roles.length === 0) {
      classification = 'leaked';
      reason = 'the answer carries no session ⇒ nobody is authorized to receive the field.';
    } else {
      const holding = entry.roles.filter((role) => (roles[role] ?? []).includes(owning));
      if (holding.length === entry.roles.length) {
        classification = 'role_scoped';
        reason = `every role that reaches it holds \`${owning}\` ⇒ ⇒ it leaves inside the scope of the code (${entry.scope}).`;
      } else {
        classification = 'leaked';
        reason = `the role(s) ${entry.roles
          .filter((role) => !holding.includes(role))
          .join(', ')} reach the field without holding \`${owning}\`.`;
      }
    }

    if (classification === 'leaked') {
      const found = justificationOf(
        JUSTIFICATIONS,
        entry.file,
        entry.handler,
        entry.responseKey,
        entry.field,
      );
      if (found !== undefined) {
        justification = found.reason;
        open = found.open;
        justified += 1;
        if (open) openItems += 1;
      } else {
        unjustified += 1;
      }
    }
    byClass[classification] += 1;
    exposures.push({
      field: entry.field,
      classification,
      file: entry.file,
      line: entry.line,
      handler: entry.handler,
      route: entry.route,
      responseKey: entry.responseKey,
      roles: entry.roles,
      owningCapability: owning,
      scope: entry.scope,
      reason,
      justification,
      open,
      source: entry.source,
    });
  }

  exposures.sort((left, right) => {
    if (left.file !== right.file) return left.file < right.file ? -1 : 1;
    if (left.line !== right.line) return left.line - right.line;
    if (left.handler !== right.handler) return left.handler < right.handler ? -1 : 1;
    if (left.responseKey !== right.responseKey) return left.responseKey < right.responseKey ? -1 : 1;
    return left.field < right.field ? -1 : left.field > right.field ? 1 : 0;
  });

  const drift: DriftEntry[] = Object.entries(RESPONSE_SENSITIVE_EXTRA)
    .filter(([field]) => !logSensitiveFields.includes(field))
    .map(([field, reason]) => ({ field, reason, inLogList: false }))
    .sort((left, right) => (left.field < right.field ? -1 : 1));

  return {
    root,
    files,
    buildSites,
    fields: exposures.length,
    exposures,
    byClass,
    unjustified,
    justified,
    openItems,
    drift,
    logSensitiveFields,
  };
}

// ------------------------------------------------------------ the output

/** ⭐⭐⭐ The report as a text that a human reads. */
export function formatReport(report: ExposureReport): string {
  const lines: string[] = [];
  lines.push(
    `response-exposure-guard · ${report.files} files · ${report.buildSites} build sites · ${report.fields} fields`,
  );
  lines.push(
    `leaked ${report.byClass.leaked} (${report.justified} recorded · ${report.unjustified} unjustified · ${report.openItems} open) · role_scoped ${report.byClass.role_scoped} · public_safe ${report.byClass.public_safe}`,
  );
  lines.push(
    `the list of the log: ${report.logSensitiveFields.length} sensitive fields (read from ${LOG_FILE})`,
  );
  if (report.drift.length > 0) {
    lines.push('');
    lines.push(`the deviation between the list of the log and the list of the guard: ${report.drift.length}`);
    for (const entry of report.drift) {
      lines.push(`  ${entry.field}  ${entry.reason}`);
    }
  }
  const interesting = report.exposures.filter((entry) => entry.classification === 'leaked');
  if (interesting.length > 0) {
    lines.push('');
    lines.push('the leaks:');
    for (const entry of interesting) {
      lines.push(
        `${entry.file}:${entry.line}  ${entry.classification}  ${entry.field}  [${entry.handler}]  ${entry.route}`,
      );
      lines.push(
        `  key: ${entry.responseKey} · roles: ${entry.roles.length === 0 ? '—' : entry.roles.join(', ')} · owns: ${entry.owningCapability} · scope: ${entry.scope}`,
      );
      lines.push(`  ${entry.reason}`);
      if (entry.justification !== null) {
        lines.push(
          `  the written reason (${entry.open ? 'open — the owner must decide' : 'accepted'}): ${entry.justification}`,
        );
      }
    }
  }
  return lines.join('\n');
}

// ------------------------------------------------------------ the command

/** ⭐⭐⭐ Run the guard as a command and return the exit code. */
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
      process.stdout.write('usage: response-exposure-guard [--json] [--root <dir>]\n');
      return 0;
    }
    if (argument === '--root') {
      const value = argv[index + 1];
      if (value === undefined) {
        process.stderr.write('response-exposure-guard: --root needs a directory\n');
        return 2;
      }
      root = nodePath.resolve(process.cwd(), value);
      index += 1;
      continue;
    }
    process.stderr.write(`response-exposure-guard: unknown argument \`${argument}\`\n`);
    return 2;
  }
  if (!fs.existsSync(root)) {
    process.stderr.write(`response-exposure-guard: the path \`${root}\` does not exist\n`);
    return 2;
  }
  let report: ExposureReport;
  try {
    report = scanRoot(root);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`response-exposure-guard: ${message}\n`);
    return 2;
  }
  if (json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    process.stdout.write(`${formatReport(report)}\n`);
  }
  return report.unjustified > 0 ? 1 : 0;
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
    return nodePath.resolve(entry) === nodePath.resolve(import.meta.filename);
  }
}

if (isEntryPoint()) {
  // ⭐ The code is set and not `process.exit` ⇒ the output is never cut.
  process.exitCode = runGuard(process.argv.slice(2));
}
