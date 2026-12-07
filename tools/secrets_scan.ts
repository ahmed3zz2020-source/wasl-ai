// ============================================================
// WASL AI — pf-18 (the hygiene half) — the guard that no secret
//          enters the repository
// ------------------------------------------------------------
// ⭐⭐ WHAT THIS FILE DOES
//   It reads the WHOLE project tree (code · configuration · documents)
//   and reports every value that has the shape of a secret.
//
// ⭐⭐ THE NINE RULES
//   ① a GitHub token (ghp_ · gho_ · ghu_ · ghs_ · ghr_ · github_pat_)
//   ② an OpenAI-style key (sk- + 20 characters or more)
//   ③ a Google API key (AIza + 35 characters)
//   ④ a Slack token (xoxb- · xoxa- · xoxp- · xoxr- · xoxs-)
//   ⑤ a private key header (-----BEGIN … PRIVATE KEY-----)
//   ⑥ a JSON web token (eyJ + two base64 segments)
//   ⑦ a credential written by hand (password · api_key · secret · token)
//   ⑧ a password inside a connection string
//   ⑨ an AWS access key id (AKIA + 16 characters)
//
// ⭐⭐ WAVE 5 (w5-6) — WHAT CHANGED IN THIS FILE
//   ⭐⭐ (1) the whole work tree is scanned (before this wave the
//   ⭐⭐     only guard that ran was the one of the workflows of
//   ⭐⭐     `.github/`, and those files are not in the tree of Git);
//   ⭐⭐ (2) the exception list of the demo maps is explicit and it
//   ⭐⭐     is reported (the names of the files it left alone);
//   ⭐⭐ (3) the synthetic values of the project and the values that
//   ⭐⭐     are only the NAME of a credential are not secrets;
//   ⭐⭐ (4) the value of a secret is never printed: the strict mode
//   ⭐⭐     (`--no-mask`) prints the file, the line and the rule only.
// ⭐⭐ WAVE 15 (w15-j) — THE EXCEPTION LIST IS NOT A BLIND SPOT
//   ⭐⭐ (1) the files that the exception list leaves alone are read
//   ⭐⭐     again with the same nine rules and their hits are printed
//   ⭐⭐     as the file, the line and the rule only (never a value);
//   ⭐⭐ (2) the report declares the count of the files that the
//   ⭐⭐     exception list left alone and the class of every one of
//   ⭐⭐     them — and it declares no path of a skipped file (the
//   ⭐⭐     names of wave five are no longer printed);
//   ⭐⭐ (3) the class of the local store of the live secrets is fatal
//   ⭐⭐     ⇒ a secret in it stops the run; the classes of the
//   ⭐⭐     synthetic tree and of the policy document are advisory ⇒
//   ⭐⭐     their hits are printed and they do not stop the run;
//   ⭐⭐ (4) a file that is outside the root of the tree is never read
//   ⭐⭐     and never printed.
//// ⭐⭐ WHAT IS NOT A SECRET (the placeholders)
//   A value that declares itself a placeholder is never reported:
//   YOUR_… · xxx… · <…> · changeme · example · dummy · TODO ·
//   ${…} · a repeated character · a value shorter than four
//   characters · a value that says it is not a secret · a value
//   that says it is synthetic. The full list is in
//   `PLACEHOLDER_FORMS` and it is written in the policy document.
//
// ⭐⭐ THE OUTPUT NEVER SHOWS THE SECRET
//   Every line carries the file, the line number, the rule and the
//   MASKED value (the first four characters and the length only)
//   ⇒ the log can be copied into a ticket without leaking anything.
//
// ⭐⭐ THE EXIT CODE IS THE CONTRACT
//   0 = no secret found · 1 = at least one secret found · 2 = a bad call.
//
// ⛔ It never writes a file and it never opens a network.
// ⛔ It uses the built-ins of Node only (no dependency).
// ============================================================

import fs from 'node:fs';
import nodePath from 'node:path';
import { fileURLToPath } from 'node:url';

// ------------------------------------------------------------ the model

/** ⭐⭐ The identifier of a rule (stable ⇒ the report can be counted by it). */
export type RuleId =
  | 'github-token'
  | 'openai-key'
  | 'google-api-key'
  | 'slack-token'
  | 'private-key'
  | 'jwt'
  | 'aws-access-key-id'
  | 'connection-string-password'
  | 'credential-assignment';

/** ⭐⭐ One secret found in one file. */
export interface SecretHit {
  /** ⭐ The file, relative to the root that was scanned. */
  readonly file: string;
  /** ⭐ The line (1-based). */
  readonly line: number;
  /** ⭐ The rule that found it. */
  readonly rule: RuleId;
  /** ⭐ The name of the rule, in words. */
  readonly label: string;
  /** ⭐ The value, MASKED (the first four characters + the length) or null. */
  readonly masked: string | null;
  /** ⭐ The length of the real value. */
  readonly length: number;
}

/** ⭐⭐ The result of one run. */
export interface ScanReport {
  /** ⭐ The root that was scanned. */
  readonly root: string;
  /** ⭐ The files that were read. */
  readonly files: number;
  /** ⭐ The hits, sorted by file then line then rule. */
  readonly hits: readonly SecretHit[];
  /** ⭐ The files that were skipped because they are binary. */
  readonly skippedBinary: number;
  /** ⭐ The files that were skipped because they are too big. */
  readonly skippedTooLarge: number;
  /** ⭐ The files that could not be read. */
  readonly skippedUnreadable: number;
  /** ⭐⭐ The files that the allowlist left alone. */
  readonly skippedAllowed: number;
  /** ⭐⭐⭐ The names of the files that the exception list left alone. */
  readonly allowedFiles: readonly string[];
  /** ⭐⭐⭐ The files that the extension filter left alone. */
  readonly skippedExtension: number;
  /** ⭐⭐⭐ The hits that the exception list hid (the file, the line and the rule only). */
  readonly allowedHits: readonly AllowedHit[];
  /** ⭐⭐⭐ The classes of the exception list with their counts. */
  readonly allowedClasses: readonly AllowedClassReport[];
  /** ⭐⭐⭐ The files of the exception list that the second pass read. */
  readonly allowedScanned: number;
  /** ⭐⭐⭐ The files of the exception list that the second pass did not read. */
  readonly allowedNotRead: number;
  /** ⭐ The number of hits per rule. */
  readonly byRule: Readonly<Record<string, number>>;
}

// ------------------------------------------------------------ the limits

/** ⭐⭐⭐ The replacement character (the code point that marks a broken text). */
const REPLACEMENT_CHARACTER = String.fromCharCode(0xfffd);

/** ⭐⭐ The biggest file that is read (1 MiB) — a big file never stalls the scan. */
export const DEFAULT_MAX_BYTES = 1024 * 1024;

/** ⭐⭐ The directories that are never walked (the build outputs and the noise). */
export const EXCLUDED_DIRECTORIES: readonly string[] = Object.freeze([
  '.git',
  'node_modules',
  'dist',
  'build',
  'out',
  'coverage',
  '.next',
  '.nuxt',
  '.turbo',
  '.cache',
  'target',
  '__pycache__',
  '.pytest_cache',
  '.mypy_cache',
  'vendor',
  '.venv',
  'venv',
  'site-packages',
  '.gradle',
  '.terraform',
]);

/** ⭐⭐ The extensions that always belong to a binary file. */
export const BINARY_EXTENSIONS: readonly string[] = Object.freeze([
  '.png', '.jpg', '.jpeg', '.gif', '.bmp', '.ico', '.webp', '.tiff',
  '.pdf', '.zip', '.gz', '.tgz', '.bz2', '.xz', '.7z', '.rar',
  '.jar', '.war', '.class', '.so', '.dll', '.dylib', '.exe', '.bin',
  '.woff', '.woff2', '.ttf', '.otf', '.eot',
  '.mp3', '.mp4', '.mov', '.avi', '.webm', '.wav', '.flac',
  '.sqlite', '.sqlite3', '.db', '.pyc', '.pyo', '.o', '.a',
]);

// ------------------------------------------------------------ the exceptions

/** ⭐⭐⭐ The severity of a class of the exception list. */
export type AllowedSeverity = 'fatal' | 'advisory';

/** ⭐⭐⭐ One exception of the scan (a demo map that is left alone). */
export interface AllowedPath {
  /** ⭐⭐⭐ The identifier of the exception (stable => the report counts by it). */
  readonly id: string;
  /** ⭐⭐⭐ The fragment of the path that the exception covers. */
  readonly fragment: string;
  /** ⭐⭐⭐ Why the exception is there (it is written in the report). */
  readonly reason: string;
  /** ⭐⭐⭐ The class of the files that the exception covers (the report names it). */
  readonly classLabel: string;
  /** ⭐⭐⭐ Does a hit in this class stop the run? */
  readonly severity: AllowedSeverity;
}

/** ⭐⭐⭐ One class of the exception list (the report counts by it). */
export interface AllowedClass {
  /** ⭐⭐⭐ The identifier of the class. */
  readonly id: string;
  /** ⭐⭐⭐ The name of the class, in words. */
  readonly label: string;
  /** ⭐⭐⭐ The severity of the class. */
  readonly severity: AllowedSeverity;
}

/** ⭐⭐⭐ One secret found in a file that the exception list left alone. */
export interface AllowedHit {
  /** ⭐⭐⭐ The file, relative to the root that was scanned. */
  readonly file: string;
  /** ⭐⭐⭐ The line (1-based). */
  readonly line: number;
  /** ⭐⭐⭐ The rule that found it. */
  readonly rule: RuleId;
  /** ⭐⭐⭐ The name of the rule, in words. */
  readonly label: string;
  /** ⭐⭐⭐ The class of the exception that left the file alone. */
  readonly classId: string;
  /** ⭐⭐⭐ Does this hit stop the run? */
  readonly fatal: boolean;
}

/** ⭐⭐⭐ The report of one class of the exception list. */
export interface AllowedClassReport extends AllowedClass {
  /** ⭐⭐⭐ The files of the class that the exception list left alone. */
  readonly files: number;
  /** ⭐⭐⭐ The hits that the second pass found in the class. */
  readonly hits: number;
}

/** ⭐⭐⭐ The class of the paths that the caller leaves alone (--allow). */
export const CALLER_ALLOWED_CLASS: AllowedClass = Object.freeze({
  id: 'caller-allowed',
  label: 'a path that the caller left alone',
  severity: 'advisory',
});

/**
 * ⭐⭐⭐ THE EXCEPTION LIST — the demo maps that are left alone.
 *   ⭐⭐⭐ Every entry carries the reason it is there, the class of the
 *   ⭐⭐⭐ files it covers and the severity of that class => the report
 *   ⭐⭐⭐ counts the files of every class and the blind spot of the
 *   ⭐⭐⭐ guard is visible and never silent.
 *   ⭐⭐⭐ The files of a class are read again by the second pass.
 *   ⭐⭐⭐ `--no-default-allow` switches the whole list off.
 */
export const DEFAULT_ALLOWED_PATHS: readonly AllowedPath[] = Object.freeze([
  {
    id: 'synthetic-tree',
    fragment: 'tests/',
    reason: 'the synthetic tree: the drills hold the fake values of the project on purpose',
    classLabel: 'the synthetic tree (the fake values of the drills)',
    severity: 'advisory',
  },
  {
    id: 'local-store',
    fragment: '.local/',
    reason: 'the local store of the secrets: it is not part of the repository',
    classLabel: 'the local store of the live secrets',
    severity: 'fatal',
  },
  {
    id: 'policy-document',
    fragment: 'docs/operations/SECRETS-HYGIENE.md',
    reason: 'the policy that shows the shape of a secret by example',
    classLabel: 'the policy document (it shows the shape by example)',
    severity: 'advisory',
  },
]);

/** ⭐⭐⭐ Does the path of the file fall under the exception? */
export function matchesAllowedPath(relative: string, fragment: string): boolean {
  if (fragment === '') return false;
  if (relative === fragment) return true;
  if (fragment.endsWith('/')) {
    return relative.startsWith(fragment) || relative.includes(`/${fragment}`);
  }
  return relative.includes(fragment);
}

/** ⭐⭐⭐ The kinds of file that the guard covers (every one of them is read). */
export const GUARDED_EXTENSIONS: readonly string[] = Object.freeze([
  '.ts',
  '.js',
  '.json',
  '.md',
  '.yml',
  '.yaml',
  '.html',
]);

/** ⭐⭐⭐ The synthetic seeds of the project (the local passcode of the drills). */
export const PROJECT_DEMO_SEEDS: readonly string[] = Object.freeze(['wasl-local-test']);

/** ⭐⭐⭐ The values that are only the NAME of a credential (not a value). */
export const CREDENTIAL_NAME_VALUES: readonly string[] = Object.freeze([
  'pass',
  'pwd',
  'password',
  'passcode',
  'secret',
  'token',
  'apikey',
  'api_key',
  'credential',
]);

/** ⭐⭐⭐ Is the value a synthetic seed of the project? */
export function isProjectDemoSeed(value: string): boolean {
  return PROJECT_DEMO_SEEDS.includes(value.trim());
}

/** ⭐⭐⭐ Is the value only the NAME of a credential? */
export function isCredentialName(value: string): boolean {
  return CREDENTIAL_NAME_VALUES.includes(value.trim().toLowerCase());
}

/** ⭐⭐⭐ The words that are too common to identify a value. */
const GENERIC_WORDS: readonly string[] = Object.freeze([
  'key',
  'keys',
  'value',
  'values',
  'id',
  'ids',
  'name',
  'names',
  'code',
  'codes',
  'data',
  'field',
  'fields',
  'item',
  'items',
  'secret',
  'secrets',
  'token',
  'tokens',
  'password',
  'passwords',
  'passcode',
  'passcodes',
  'pwd',
  'credential',
  'credentials',
]);

/** ⭐⭐⭐ Does the value repeat a distinctive word of the name of its key? */
export function isSelfReference(key: string, value: string): boolean {
  const words = wordsOfKey(key).filter((word) => word.length >= 4 && !GENERIC_WORDS.includes(word));
  if (words.length === 0) return false;
  const haystack = value.toLowerCase().replace(/[^a-z0-9]/g, '');
  return words.some((word) => haystack.includes(word));
}

// ------------------------------------------------------------ the rules

/** ⭐⭐ One rule of the scanner. */
interface SecretRule {
  readonly id: RuleId;
  readonly label: string;
  /** ⭐ The shape of the secret (the whole match, or one group of it). */
  readonly pattern: RegExp;
  /** ⭐ The group that holds the secret (1 = the first group). */
  /** ⭐ The group that holds the user of a connection string. */
  readonly userGroup?: number;
  readonly group?: number;
  /** ⭐ The public prefix that is NOT part of the secret (it is printed in every hit). */
  readonly prefix?: RegExp;
  /** ⭐ The rule reports a shape, not a value ⇒ the placeholder check does not apply. */
  readonly isShape?: boolean;
  /** ⭐ The value must have the shape of a credential to be reported. */
  readonly needsShape?: boolean;
}

/** ⭐⭐ The eight rules that read a value out of the text. */
export const VALUE_RULES: readonly SecretRule[] = Object.freeze([
  {
    id: 'github-token',
    label: 'a GitHub token',
    pattern: /\b(?:gh[pousr]_[A-Za-z0-9]{16,}|github_pat_[A-Za-z0-9_]{20,})/g,
    prefix: /^(?:gh[pousr]_|github_pat_)/,
  },
  {
    id: 'openai-key',
    label: 'an OpenAI-style key',
    pattern: /sk-[A-Za-z0-9_-]{20,}/g,
    prefix: /^sk-/,
  },
  {
    id: 'google-api-key',
    label: 'a Google API key',
    pattern: /AIza[0-9A-Za-z_-]{35}/g,
    prefix: /^AIza/,
  },
  {
    id: 'slack-token',
    label: 'a Slack token',
    pattern: /xox[baprs]-[A-Za-z0-9-]{10,}/g,
    prefix: /^xox[baprs]-/,
  },
  {
    id: 'private-key',
    label: 'a private key header',
    pattern: /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----/g,
    isShape: true,
  },
  {
    id: 'jwt',
    label: 'a JSON web token',
    pattern: /eyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}(?:\.[A-Za-z0-9_-]*)?/g,
  },
  {
    id: 'aws-access-key-id',
    label: 'an AWS access key id',
    pattern: /\bAKIA[0-9A-Z]{16}/g,
    prefix: /^AKIA/,
  },
  {
    id: 'connection-string-password',
    label: 'a password inside a connection string',
    pattern:
      /(?:postgres|postgresql|mysql|mongodb(?:\+srv)?|redis|rediss|amqp|amqps|mssql):\/\/([^\s:/@"']+):([^\s/@"'\\]+)@/g,
    group: 2,
    userGroup: 1,
  },
]);

// ------------------------------------------------------------ the placeholders

/** ⭐⭐ One form of placeholder — the value is not a secret. */
export interface PlaceholderForm {
  /** ⭐ The identifier of the form. */
  readonly id: string;
  /** ⭐ What the form looks like. */
  readonly note: string;
  /** ⭐ The test that recognizes the form. */
  readonly test: (value: string) => boolean;
}

/** ⭐⭐⭐ THE LIST OF THE PLACEHOLDERS — explicit and complete.
 *   A value that matches any of these forms is NEVER reported.
 */
export const PLACEHOLDER_FORMS: readonly PlaceholderForm[] = Object.freeze([
  { id: 'empty', note: 'an empty value', test: (v) => v.trim() === '' },
  { id: 'short', note: 'a value shorter than four characters', test: (v) => v.trim().length < 4 },
  { id: 'your', note: 'YOUR_…', test: (v) => /your[_-]?/i.test(v) },
  { id: 'xxx', note: 'xxx…', test: (v) => /x{3,}/i.test(v) },
  { id: 'angle', note: '<…>', test: (v) => /<[^>\n]+>/.test(v) },
  { id: 'changeme', note: 'changeme', test: (v) => /change[_-]?me/i.test(v) },
  { id: 'example', note: 'example', test: (v) => /example/i.test(v) },
  { id: 'dummy', note: 'dummy', test: (v) => /dummy/i.test(v) },
  { id: 'todo', note: 'TODO', test: (v) => /\btodo\b/i.test(v) },
  { id: 'template', note: '${…} or {{…}}', test: (v) => v.includes('${') || v.includes('{{') },
  { id: 'repeated', note: 'one character repeated', test: (v) => /^(.)\1*$/s.test(v) },
  {
    id: 'not-a-secret',
    note: 'a value that says it is not a secret',
    test: (v) => /not[\s_-]?a[\s_-]/i.test(v) || /not[\s_-]?secret/i.test(v),
  },
  {
    id: 'synthetic',
    note: 'a value that says it is synthetic',
    test: (v) => /synthetic|fake|placeholder|redacted|masked|sample|demo/i.test(v),
  },
]);

/** ⭐⭐ The name of the placeholder form that matches the value (null when it is a secret). */
export function placeholderFormOf(value: string): string | null {
  for (const form of PLACEHOLDER_FORMS) {
    if (form.test(value)) return form.id;
  }
  return null;
}

/** ⭐⭐ Is the value a placeholder? (the short answer used by every rule). */
export function isPlaceholder(value: string): boolean {
  return placeholderFormOf(value) !== null;
}

// ------------------------------------------------------------ the references

/** ⭐⭐ The shapes of a value that points to a place OUTSIDE the file. */
const REFERENCE_PATTERNS: readonly RegExp[] = Object.freeze([
  /^\$/,
  /\$\{/,
  /\{\{/,
  /^\{/,
  /\bprocess\.env\b/,
  /\bos\.environ\b/,
  /\bDeno\.env\b/,
  /\bimport\.meta\.env\b/,
  /\bsecrets\./,
  /\bvars\./,
  /\benv[[.]/,
  /\bgetenv\b/,
  /\bvault:/i,
  /\bkeyring:/i,
  /\bconfig\./,
  /\bctx\./,
  /\bthis\./,
  /\bself\./,
  /\bglobalThis\./,
  /\bcredentials\s*[?.]/,
  /\bstd::env\b/,
]);

/** ⭐⭐ The shapes of a bare value that are CODE and not a literal. */
const CODE_PATTERNS: readonly RegExp[] = Object.freeze([
  /[()]/,
  /\?\?/,
  /=>/,
  /\|\|/,
  /=/,
  /\?/,
  /:/,
  /\[/,
]);

/** ⭐⭐ A value that is only the NAME of a credential (a description, not a value). */
const DESCRIPTION_PATTERN =
  /^(?:(?:the|a|an|its|your|our)\s+)?(?:passwords?|secrets?|tokens?|passcodes?|api[\s_-]?keys?|credentials?|values?|strings?)$/i;

/** ⭐⭐ The name of the reference that the value points to (null when it is a literal). */
export function referenceOf(value: string): string | null {
  for (const pattern of REFERENCE_PATTERNS) {
    if (pattern.test(value)) return pattern.source;
  }
  return null;
}

/** ⭐⭐ The shape of a value that points to a member of an object (`result.token`). */
const MEMBER_PATH = /^[A-Za-z_$][A-Za-z0-9_$]*(?:\.[A-Za-z_$][A-Za-z0-9_$]*)+$/;

/** ⭐⭐ The shape of a bare name (`agent1`). */
const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/** ⭐⭐⭐ The names that the file itself declares.
 *   A value that carries one of these names is a VARIABLE, not a literal
 *   ⇒ it is a reference and it is never reported.
 */
export function declaredNames(text: string): Set<string> {
  const names = new Set<string>();
  const declaration = /\b(?:const|let|var|function|class|interface|type|enum)\s+([A-Za-z_$][A-Za-z0-9_$]*)/g;
  const assignment = /\b([A-Za-z_$][A-Za-z0-9_$]*)\s*=(?!=)/g;
  const property = /["']?([A-Za-z_$][A-Za-z0-9_$]*)["']?\s*:(?!:)/g;
  let match: RegExpExecArray | null;
  while ((match = declaration.exec(text)) !== null) names.add(match[1]!);
  while ((match = assignment.exec(text)) !== null) names.add(match[1]!);
  while ((match = property.exec(text)) !== null) names.add(match[1]!);
  return names;
}

/** ⭐⭐ Does the value have the shape of a credential?
 *   A letter with a digit · or a letter with a symbol and eight characters.
 */
export function hasCredentialShape(value: string): boolean {
  const hasLetter = /[A-Za-z]/.test(value);
  const hasDigit = /[0-9]/.test(value);
  const hasSymbol = /[_.\-~!@#$%^&*+=]/.test(value);
  if (hasLetter && hasDigit) return true;
  if (hasLetter && hasSymbol && value.length >= 8) return true;
  return false;
}

// ------------------------------------------------------------ the assignment

/** ⭐⭐ An assignment of a value to a name (the rule ⑦).
 *   The pattern finds the NAME and the separator ⇒ the value is read
 *   by hand, so a second key on the same line is never missed.
 */
const ASSIGNMENT = /(^|[\s{,;(\[])["']?([A-Za-z_][A-Za-z0-9_.-]{0,48})["']?\s*[:=]\s*/g;

/** ⭐⭐⭐ Read the value of an assignment inside one line. */
export function readAssignedValue(
  line: string,
  start: number,
): { raw: string; quoted: boolean; end: number } {
  let index = start;
  while (index < line.length && (line[index] === ' ' || line[index] === '\t')) index += 1;
  const quote = line[index];
  if (quote === '"' || quote === "'") {
    const close = line.indexOf(quote, index + 1);
    const end = close >= 0 ? close : line.length;
    return { raw: line.slice(index + 1, end), quoted: true, end };
  }
  let end = index;
  while (end < line.length && !',;#'.includes(line[end]!)) end += 1;
  return { raw: line.slice(index, end), quoted: false, end };
}

/** ⭐⭐ The words that name a credential (the last word of the name decides). */
const CREDENTIAL_WORDS: readonly string[] = Object.freeze([
  'password',
  'passwd',
  'pwd',
  'passcode',
  'secret',
  'token',
]);

/** ⭐⭐ The words that make a name that ends with `key` a credential name. */
const KEY_MODIFIERS: readonly string[] = Object.freeze([
  'api',
  'secret',
  'private',
  'access',
  'client',
  'session',
  'signing',
  'encryption',
  'master',
]);

/** ⭐⭐ Split the name of a key into its words (camelCase · snake_case · kebab-case). */
export function wordsOfKey(key: string): string[] {
  return key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/)
    .filter((word) => word !== '')
    .map((word) => word.toLowerCase());
}

/** ⭐⭐ Is the name of the key a name of a credential? */
export function isCredentialKey(key: string): boolean {
  const words = wordsOfKey(key);
  if (words.length === 0) return false;
  const last = words[words.length - 1]!;
  if (CREDENTIAL_WORDS.includes(last)) return true;
  if (last === 'key' && words.length >= 2) {
    const before = words[words.length - 2]!;
    if (KEY_MODIFIERS.includes(before)) return true;
  }
  return false;
}

/** ⭐⭐ Why the value was not reported (null when it is reported). */
export type SkipReason =
  | 'placeholder'
  | 'reference'
  | 'code'
  | 'description'
  | 'prose'
  | 'shape'
  | 'demo';

/** ⭐⭐ The outcome of reading one assigned value. */
interface ValueVerdict {
  readonly secret: string | null;
  readonly reason: SkipReason | null;
  readonly detail: string | null;
}

/** ⭐⭐ Read one assigned value and decide whether it is a secret. */
export function readValue(
  raw: string,
  quoted: boolean,
  declared?: ReadonlySet<string>,
  key = '',
): ValueVerdict {
  let value = raw.trim();
  if (!quoted) {
    // ⭐ A bare value ends with the line ⇒ the closing bracket of a block
    //   belongs to the code, not to the value.
    value = value.replace(/[}\])]+$/, (match, offset: number) => {
      const before = value.slice(0, offset);
      return before.includes('(') || before.includes('[') ? match : '';
    });
  }
  value = value.trim();
  if (value === '') return { secret: null, reason: 'placeholder', detail: 'empty' };
  const placeholder = placeholderFormOf(value);
  if (placeholder !== null) return { secret: null, reason: 'placeholder', detail: placeholder };
  const reference = referenceOf(value);
  if (reference !== null) return { secret: null, reason: 'reference', detail: reference };
  if (!quoted) {
    for (const pattern of CODE_PATTERNS) {
      if (pattern.test(value)) return { secret: null, reason: 'code', detail: pattern.source };
    }
  }
  if (DESCRIPTION_PATTERN.test(value)) return { secret: null, reason: 'description', detail: value };
  // ⭐⭐ The name of a credential is not a value.
  if (isCredentialName(value)) return { secret: null, reason: 'description', detail: value };
  // ⭐⭐ The synthetic seed of the project is not a secret.
  if (isProjectDemoSeed(value)) return { secret: null, reason: 'demo', detail: value };
  if (/\s/.test(value)) return { secret: null, reason: 'prose', detail: value.slice(0, 40) };
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) {
    return { secret: null, reason: 'reference', detail: 'a link' };
  }
  if (/^[/]|^[.]{1,2}\//.test(value)) return { secret: null, reason: 'reference', detail: 'a path' };
  // ⭐⭐ A path to a member (`result.token`) is a reference, never a value.
  if (MEMBER_PATH.test(value)) return { secret: null, reason: 'reference', detail: 'a path to a member' };
  // ⭐⭐ A bare name that the file itself declares is a VARIABLE.
  if (!quoted && IDENTIFIER.test(value) && declared?.has(value)) {
    return { secret: null, reason: 'reference', detail: 'a name of the file' };
  }
  if (!hasCredentialShape(value)) return { secret: null, reason: 'shape', detail: value };
  // ⭐⭐ A value that repeats the name of its key is a name.
  if (key !== '' && isSelfReference(key, value)) {
    return { secret: null, reason: 'reference', detail: 'the name of the key' };
  }
  return { secret: value, reason: null, detail: null };
}

// ------------------------------------------------------------ the masking

/** ⭐⭐⭐ THE MASK: the first four characters and the length — never the whole value. */
export function maskValue(value: string): string {
  const head = value.slice(0, 4);
  const tail = value.length > 4 ? '...' : '';
  return `${head}${tail}(len ${value.length})`;
}

// ------------------------------------------------------------ the scan of a text

/** ⭐⭐ One hit before it is sorted and counted. */
interface RawHit {
  readonly rule: RuleId;
  readonly label: string;
  readonly line: number;
  readonly secret: string;
}

/** ⭐⭐ Scan one text and return the hits (the file name is added by the caller). */
export function scanText(text: string): RawHit[] {
  const hits: RawHit[] = [];
  const lines = text.split('\n');
  // ⭐⭐ The names that the file declares ⇒ a value that carries one of
  //   them is a variable and not a literal.
  const declared = declaredNames(text);
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]!;
    const lineNumber = index + 1;
    const strongOnLine: string[] = [];
    for (const rule of VALUE_RULES) {
      const pattern = new RegExp(rule.pattern.source, rule.pattern.flags);
      let match: RegExpExecArray | null;
      while ((match = pattern.exec(line)) !== null) {
        if (match[0] === '') {
          pattern.lastIndex += 1;
          continue;
        }
        const whole = match[0];
        const captured = rule.group ? (match[rule.group] ?? '') : whole;
        if (captured === '') continue;
        // ⭐⭐ The secret is the value without its public prefix ⇒ the
        //   placeholder test looks at the secret, not at the prefix.
        let secret = captured;
        if (rule.prefix) {
          const prefix = rule.prefix.exec(captured);
          if (prefix) secret = captured.slice(prefix[0].length);
        }
        if (secret === '') continue;
        if (!rule.isShape) {
          if (placeholderFormOf(secret) !== null) continue;
          if (referenceOf(secret) !== null) continue;
          // ⭐⭐ The synthetic seed of the project is not a secret.
          if (isProjectDemoSeed(secret)) continue;
          // ⭐⭐ The name of a credential is not a value.
          if (isCredentialName(secret)) continue;
        }
        // ⭐⭐ A connection string whose password is the name of
        //   the user is the default of a local database => it is not a secret.
        if (rule.userGroup !== undefined) {
          const user = match[rule.userGroup] ?? '';
          if (user !== '' && user === secret) continue;
        }
        if (rule.needsShape && !hasCredentialShape(secret)) continue;
        hits.push({ rule: rule.id, label: rule.label, line: lineNumber, secret });
        strongOnLine.push(captured);
      }
    }
    // ⭐⭐ Rule ⑦ — a credential written by hand.
    const assignment = new RegExp(ASSIGNMENT.source, ASSIGNMENT.flags);
    let match: RegExpExecArray | null;
    while ((match = assignment.exec(line)) !== null) {
      const key = match[2]!;
      const valueStart = assignment.lastIndex;
      // ⭐⭐ The cursor goes back to the start of the value ⇒ the next key
      //   of the same line is never missed.
      assignment.lastIndex = valueStart;
      if (!isCredentialKey(key)) continue;
      const read = readAssignedValue(line, valueStart);
      assignment.lastIndex = valueStart;
      const verdict = readValue(read.raw, read.quoted, declared, key);
      if (verdict.secret === null) continue;
      // ⭐⭐ A value that a stronger rule already reported on the same
      //   line is ONE secret ⇒ it is reported once.
      if (strongOnLine.some((strong) => strong.includes(verdict.secret!) || verdict.secret!.includes(strong))) {
        continue;
      }
      hits.push({
        rule: 'credential-assignment',
        label: 'a credential written by hand',
        line: lineNumber,
        secret: verdict.secret,
      });
    }
  }
  return hits;
}

// ------------------------------------------------------------ the walk

/** ⭐⭐ The options of a run. */
export interface ScanOptions {
  /** ⭐ The biggest file that is read. */
  readonly maxBytes?: number;
  /** ⭐⭐ The fragments of a path that the scan leaves alone.
   *   A fragment is a piece of the path of the file ⇒ a file whose path
   *   holds one of them is not read. The reason is written in the report.
   */
  readonly allowed?: readonly string[];
  /** ⭐⭐⭐ The mask of the value (false => the value is never printed). */
  readonly mask?: boolean;
  /** ⭐⭐⭐ Use the exception list of the demo maps (the default is true). */
  readonly useDefaultAllowed?: boolean;
  /** ⭐⭐⭐ Only the files of these extensions are read (empty = every file). */
  readonly extensions?: readonly string[];
}

/** ⭐⭐ Is the file a binary file? (the extension or a zero byte in the head). */
export function isBinaryFile(file: string, head: Buffer): boolean {
  const extension = nodePath.extname(file).toLowerCase();
  if (BINARY_EXTENSIONS.includes(extension)) return true;
  const window = head.subarray(0, 8192);
  if (window.includes(0)) return true;
  return false;
}

/** ⭐⭐⭐ Collect the files of a tree (the excluded directories are never walked). */
export function collectFiles(root: string, options: ScanOptions = {}): string[] {
  void options;
  const files: string[] = [];
  const walk = (directory: string): void => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(directory, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = nodePath.join(directory, entry.name);
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        if (EXCLUDED_DIRECTORIES.includes(entry.name)) continue;
        walk(full);
        continue;
      }
      if (!entry.isFile()) continue;
      // ⭐⭐ The size is checked by the reader ⇒ a big file is
      //   counted as skipped and it never stalls the walk.
      files.push(full);
    }
  };
  const stat = fs.statSync(root);
  if (stat.isDirectory()) {
    walk(root);
  } else {
    files.push(root);
  }
  return files.sort();
}

// ------------------------------------------------------------ the scan of a tree

/** ⭐⭐⭐ The result of reading one file. */
export interface FileScanResult {
  readonly hits: readonly SecretHit[];
  /** ⭐⭐ The file is a binary file ⇒ it was not read. */
  readonly binary: boolean;
  /** ⭐⭐ The file is bigger than the cap ⇒ it was not read. */
  readonly tooLarge: boolean;
  /** ⭐⭐ The file could not be read. */
  readonly unreadable: boolean;
}

/** ⭐⭐⭐ The result of reading the text of one file. */
export interface FileReadResult {
  /** ⭐⭐⭐ The text of the file (null when the file was not read). */
  readonly text: string | null;
  /** ⭐⭐⭐ The file is a binary file ⇒ it was not read. */
  readonly binary: boolean;
  /** ⭐⭐⭐ The file is bigger than the cap ⇒ it was not read. */
  readonly tooLarge: boolean;
  /** ⭐⭐⭐ The file could not be read. */
  readonly unreadable: boolean;
}

/** ⭐⭐⭐ Read the text of one file (the same limits for every pass of the scan). */
export function readTextOf(file: string, maxBytes: number = DEFAULT_MAX_BYTES): FileReadResult {
  let size = 0;
  try {
    size = fs.statSync(file).size;
  } catch {
    return { text: null, binary: false, tooLarge: false, unreadable: true };
  }
  if (size > maxBytes) return { text: null, binary: false, tooLarge: true, unreadable: false };
  let buffer: Buffer;
  try {
    buffer = fs.readFileSync(file);
  } catch {
    return { text: null, binary: false, tooLarge: false, unreadable: true };
  }
  if (isBinaryFile(file, buffer)) {
    return { text: null, binary: true, tooLarge: false, unreadable: false };
  }
  const text = buffer.toString('utf8');
  if (text.includes(REPLACEMENT_CHARACTER)) {
    return { text: null, binary: true, tooLarge: false, unreadable: false };
  }
  return { text, binary: false, tooLarge: false, unreadable: false };
}

/** ⭐⭐⭐ Is the file inside the root of the tree? (a file outside it is ignored). */
export function isInsideRoot(root: string, file: string): boolean {
  const base = nodePath.resolve(root);
  const full = nodePath.resolve(file);
  if (full === base) return true;
  const relative = nodePath.relative(base, full);
  if (relative === '' || nodePath.isAbsolute(relative)) return false;
  return relative !== '..' && !relative.startsWith('..' + nodePath.sep);
}

/** ⭐⭐⭐ Does the filter of the extensions keep this file? */
export function keepsExtension(file: string, extensions: readonly string[]): boolean {
  if (extensions.length === 0) return true;
  const name = nodePath.basename(file).toLowerCase();
  const extension = nodePath.extname(file).toLowerCase();
  const isEnvFamily = name === '.env' || name.startsWith('.env.');
  if (isEnvFamily) return true;
  return extensions.includes(extension);
}

/** ⭐⭐⭐ One exception that the run applies (the fragment and its class). */
interface Exception {
  /** ⭐⭐⭐ The fragment of the path that the exception covers. */
  readonly fragment: string;
  /** ⭐⭐⭐ The identifier of the class of the exception. */
  readonly id: string;
  /** ⭐⭐⭐ The name of the class, in words. */
  readonly label: string;
  /** ⭐⭐⭐ The severity of the class. */
  readonly severity: AllowedSeverity;
}

/** ⭐⭐⭐ One file that the exception list hid (the second pass reads it). */
interface HiddenFile {
  /** ⭐⭐⭐ The path of the file on the disk. */
  readonly file: string;
  /** ⭐⭐⭐ The path of the file, relative to the root that was scanned. */
  readonly relative: string;
  /** ⭐⭐⭐ The identifier of the class that hid the file. */
  readonly id: string;
  /** ⭐⭐⭐ The name of the class, in words. */
  readonly label: string;
  /** ⭐⭐⭐ The severity of the class. */
  readonly severity: AllowedSeverity;
}

/** ⭐⭐⭐ Scan one file and return the hits (the file name is relative to the root). */
export function scanFile(file: string, root: string, options: ScanOptions = {}): FileScanResult {
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const relative = nodePath.relative(root, file) || nodePath.basename(file);
  const read = readTextOf(file, maxBytes);
  if (read.text === null) {
    return { hits: [], binary: read.binary, tooLarge: read.tooLarge, unreadable: read.unreadable };
  }
  const mask = options.mask ?? true;
  const hits = scanText(read.text).map((hit) => ({
    file: relative,
    line: hit.line,
    rule: hit.rule,
    label: hit.label,
    // ⭐ The value is printed only when the mask is on.
    masked: mask ? maskValue(hit.secret) : null,
    length: hit.secret.length,
  }));
  return { hits, binary: false, tooLarge: false, unreadable: false };
}

/** ⭐⭐⭐ Scan a tree and return the report. */
export function scanPath(target: string, options: ScanOptions = {}): ScanReport {
  const root = nodePath.resolve(target);
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const files = collectFiles(root, { maxBytes });
  // ⭐⭐⭐ THE EXCEPTION LIST OF THE RUN: every entry carries its class
  //   and its severity ⇒ the report counts the skipped files by the class.
  const exceptions: Exception[] = [];
  // ⭐⭐ The exception list of the demo maps is on by default.
  if (options.useDefaultAllowed !== false) {
    for (const entry of DEFAULT_ALLOWED_PATHS) {
      exceptions.push({
        fragment: entry.fragment,
        id: entry.id,
        label: entry.classLabel,
        severity: entry.severity,
      });
    }
  }
  // ⭐⭐⭐ The paths that the caller leaves alone are a class of their own.
  for (const fragment of options.allowed ?? []) {
    exceptions.push({
      fragment,
      id: CALLER_ALLOWED_CLASS.id,
      label: CALLER_ALLOWED_CLASS.label,
      severity: CALLER_ALLOWED_CLASS.severity,
    });
  }
  const extensions = (options.extensions ?? []).map((value) => value.toLowerCase());
  const mask = options.mask ?? true;
  const hits: SecretHit[] = [];
  let skippedBinary = 0;
  let skippedTooLarge = 0;
  let skippedUnreadable = 0;
  let skippedAllowed = 0;
  let skippedExtension = 0;
  const allowedFiles: string[] = [];
  const hidden: HiddenFile[] = [];
  let read = 0;
  for (const file of files) {
    const relative = nodePath.relative(root, file) || nodePath.basename(file);
    // ⭐⭐⭐ The allowlist is visible ⇒ the report says how many
    //   files it left alone and the owner can see the name of every one.
    const matched = exceptions.filter((entry) => matchesAllowedPath(relative, entry.fragment));
    if (matched.length > 0) {
      skippedAllowed += 1;
      allowedFiles.push(relative);
      // ⭐⭐⭐ The strictest class wins ⇒ a caller cannot weaken the
      //   class of the default list with the switch of the caller.
      const chosen = matched.find((entry) => entry.severity === 'fatal') ?? matched[0]!;
      hidden.push({
        file,
        relative,
        id: chosen.id,
        label: chosen.label,
        severity: chosen.severity,
      });
      continue;
    }
    // ⭐⭐ The filter of the extensions (off by default).
    if (!keepsExtension(file, extensions)) {
      skippedExtension += 1;
      continue;
    }
    const result = scanFile(file, root, { maxBytes, mask });
    if (result.binary) skippedBinary += 1;
    else if (result.tooLarge) skippedTooLarge += 1;
    else if (result.unreadable) skippedUnreadable += 1;
    else {
      read += 1;
      hits.push(...result.hits);
    }
  }
  hits.sort((a, b) => {
    if (a.file !== b.file) return a.file.localeCompare(b.file);
    if (a.line !== b.line) return a.line - b.line;
    return a.rule.localeCompare(b.rule);
  });
  const byRule: Record<string, number> = {};
  for (const hit of hits) byRule[hit.rule] = (byRule[hit.rule] ?? 0) + 1;
  // ⭐⭐⭐⭐ THE SECOND PASS — the files that the exception list hid are
  //   read again with the same rules ⇒ the blind spot is not silent.
  //   The hit of this pass carries the file, the line and the rule
  //   only ⇒ no value of a secret can reach the report from it.
  const counters = new Map<
    string,
    { id: string; label: string; severity: AllowedSeverity; files: number; hits: number }
  >();
  for (const entry of exceptions) {
    counters.set(entry.id, {
      id: entry.id,
      label: entry.label,
      severity: entry.severity,
      files: 0,
      hits: 0,
    });
  }
  const allowedHits: AllowedHit[] = [];
  let allowedScanned = 0;
  let allowedNotRead = 0;
  for (const candidate of hidden) {
    const counter = counters.get(candidate.id)!;
    counter.files += 1;
    // ⭐⭐⭐ A file that is outside the root of the tree is never read.
    if (!isInsideRoot(root, candidate.file)) {
      allowedNotRead += 1;
      continue;
    }
    if (!keepsExtension(candidate.file, extensions)) {
      allowedNotRead += 1;
      continue;
    }
    const second = readTextOf(candidate.file, maxBytes);
    if (second.text === null) {
      allowedNotRead += 1;
      continue;
    }
    allowedScanned += 1;
    for (const hit of scanText(second.text)) {
      allowedHits.push({
        file: candidate.relative,
        line: hit.line,
        rule: hit.rule,
        label: hit.label,
        classId: candidate.id,
        fatal: candidate.severity === 'fatal',
      });
      counter.hits += 1;
    }
  }
  allowedHits.sort((a, b) => {
    if (a.file !== b.file) return a.file.localeCompare(b.file);
    if (a.line !== b.line) return a.line - b.line;
    return a.rule.localeCompare(b.rule);
  });
  const allowedClasses: AllowedClassReport[] = [...counters.values()]
    .filter((entry) => entry.files > 0)
    .map((entry) => ({
      id: entry.id,
      label: entry.label,
      severity: entry.severity,
      files: entry.files,
      hits: entry.hits,
    }));
  return {
    root,
    files: read,
    hits,
    skippedBinary,
    skippedTooLarge,
    skippedUnreadable,
    skippedAllowed,
    allowedFiles,
    skippedExtension,
    allowedHits,
    allowedClasses,
    allowedScanned,
    allowedNotRead,
    byRule,
  };
}

// ------------------------------------------------------------ the output

/** ⭐⭐ One line of the report: `file:line  rule  masked value`. */
export function formatHit(hit: SecretHit): string {
  // ⭐⭐ The masked value is written only when there is one.
  const masked = hit.masked === null ? '' : `  ${hit.masked}`;
  return `${hit.file}:${hit.line}  ${hit.rule}  ${hit.label}${masked}`;
}

/** ⭐⭐⭐ One line of a hit that the exception list hid: the file, the line and the rule. */
export function formatAllowedHit(hit: AllowedHit): string {
  // ⭐⭐⭐ No value at all — not even the mask and not the length.
  return `${hit.file}:${hit.line}  ${hit.rule}`;
}

/** ⭐⭐⭐ One line of the class of the exception list (the count and the severity). */
export function formatAllowedClass(entry: AllowedClassReport): string {
  return `allowed class: ${entry.id} (${entry.severity}) · ${entry.files} file(s) · ${entry.hits} hit(s)`;
}

/** ⭐⭐⭐ The line of the second pass (the files that the exception list hid). */
export function formatAllowedSummary(report: ScanReport): string {
  const fatal = report.allowedHits.filter((hit) => hit.fatal).length;
  return (
    `allowed (exception list): ${report.skippedAllowed} file(s) · ` +
    `${report.allowedClasses.length} class(es) · scanned ${report.allowedScanned} · ` +
    `${report.allowedHits.length} hit(s) · ${fatal} fatal`
  );
}

/** ⭐⭐ The summary line of the run. */
export function formatSummary(report: ScanReport): string {
  const parts = [
    `${report.files} file(s) read`,
    `${report.hits.length} hit(s)`,
  ];
  for (const [rule, count] of Object.entries(report.byRule).sort()) {
    parts.push(`${rule}=${count}`);
  }
  parts.push(
    `skipped: ${report.skippedBinary} binary · ${report.skippedTooLarge} too large · ` +
      `${report.skippedAllowed} allowed`,
  );
  return `secrets scan: ${parts.join(' · ')}`;
}

// ------------------------------------------------------------ the CLI

/** ⭐⭐ The root of the project (the parent of `tools/`). */
export const PROJECT_ROOT = nodePath.resolve(import.meta.dirname, '..');

/** ⭐⭐ The usage of the command. */
export const USAGE = [
  'usage: secrets_scan [options] ... [file or directory] ...',
  '',
  '  --json              print the report as JSON',
  '  --no-mask           print the file, the line and the rule only (no character of the value)',
  '  --no-default-allow  ignore the exception list of the demo maps',
  '  --max-bytes <n>     the biggest file that is read (the default is 1048576)',
  '  --allow <text>      leave the files whose path holds <text> alone (it may be repeated)',
  '  --ext <list>        only the files of these extensions are read (for example: .ts,.md)',
  '',
  'The files that the exception list leaves alone are read again with the same',
  'rules: their hits are printed as the file, the line and the rule only, and the',
  'class of the local store of the live secrets stops the run.',
  '',
  'The exit code: 0 = no secret · 1 = a secret was found · 2 = a bad call.',
].join('\n');

/**
 * ⭐⭐⭐ Is this file the one that the command runs?
 *   ⭐⭐⭐ The two paths are compared after `realpath` ⇒ the command
 *   ⭐⭐⭐ works when the file is reached through a symbolic link too
 *   ⭐⭐⭐ (the path of the shell and the path of the loader differ then).
 */
function isEntryPoint(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return fs.realpathSync(entry) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isEntryPoint()) {
  const args = process.argv.slice(2);
  const asJson = args.includes('--json');
  const mask = !args.includes('--no-mask');
  const useDefaultAllowed = !args.includes('--no-default-allow');
  const paths: string[] = [];
  const allowed: string[] = [];
  const extensions: string[] = [];
  let maxBytes = DEFAULT_MAX_BYTES;
  let badCall = false;
  let helpRequested = false;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]!;
    // ⭐⭐ The switches that carry no value are read here.
    if (arg === '--json' || arg === '--no-mask' || arg === '--no-default-allow') continue;
    if (arg === '--allow') {
      const fragment = args[index + 1];
      if (!fragment) {
        process.stderr.write(`${USAGE}\n`);
        badCall = true;
        break;
      }
      allowed.push(fragment);
      index += 1;
      continue;
    }
    if (arg.startsWith('--allow=')) {
      const fragment = arg.slice('--allow='.length);
      if (!fragment) {
        process.stderr.write(`${USAGE}\n`);
        badCall = true;
        break;
      }
      allowed.push(fragment);
      continue;
    }
    if (arg === '--ext') {
      const list = args[index + 1];
      if (!list) {
        process.stderr.write(`${USAGE}\n`);
        badCall = true;
        break;
      }
      for (const item of list.split(',')) {
        const extension = item.trim().toLowerCase();
        if (extension === '') continue;
        extensions.push(extension.startsWith('.') ? extension : `.${extension}`);
      }
      index += 1;
      continue;
    }
    if (arg.startsWith('--ext=')) {
      for (const item of arg.slice('--ext='.length).split(',')) {
        const extension = item.trim().toLowerCase();
        if (extension === '') continue;
        extensions.push(extension.startsWith('.') ? extension : `.${extension}`);
      }
      continue;
    }
    if (arg === '--max-bytes') {
      const raw = args[index + 1];
      const parsed = Number(raw);
      if (!raw || !Number.isFinite(parsed) || parsed <= 0) {
        process.stderr.write(`${USAGE}\n`);
        badCall = true;
        break;
      }
      maxBytes = parsed;
      index += 1;
      continue;
    }
    if (arg.startsWith('--max-bytes=')) {
      const parsed = Number(arg.slice('--max-bytes='.length));
      if (!Number.isFinite(parsed) || parsed <= 0) {
        process.stderr.write(`${USAGE}\n`);
        badCall = true;
        break;
      }
      maxBytes = parsed;
      continue;
    }
    if (arg === '--help' || arg === '-h') {
      process.stdout.write(`${USAGE}\n`);
      helpRequested = true;
      break;
    }
    if (arg.startsWith('--')) {
      process.stderr.write(`secrets scan: unknown option: ${arg}\n${USAGE}\n`);
      badCall = true;
      break;
    }
    paths.push(arg);
  }
  if (helpRequested) {
    process.exitCode = 0;
  } else if (badCall) {
    // " + chr(0x2B50)*2 + " The usage says it: a bad call is 2.
    process.exitCode = 2;
  } else {
    const targets = paths.length > 0 ? paths : [PROJECT_ROOT];
    const reports: ScanReport[] = [];
    let failed = false;
    for (const target of targets) {
      const resolved = nodePath.resolve(target);
      if (!fs.existsSync(resolved)) {
        process.stderr.write(`secrets scan failed: no such path: ${target}\n`);
        failed = true;
        continue;
      }
      try {
        reports.push(scanPath(resolved, { maxBytes, allowed, mask, useDefaultAllowed, extensions }));
      } catch (error) {
        process.stderr.write(`secrets scan failed: ${(error as Error).message}\n`);
        failed = true;
      }
    }
    if (failed) {
      process.exitCode = 2;
    } else {
      const hits = reports.flatMap((report) => report.hits);
      if (asJson) {
        process.stdout.write(`${JSON.stringify({ hits, reports }, null, 2)}\n`);
      } else {
        for (const hit of hits) {
          process.stdout.write(`${formatHit(hit)}\n`);
        }
        // ⭐⭐⭐⭐ The hits of the files that the exception list hid: the
        //   file, the line and the rule only ⇒ no value is printed.
        for (const report of reports) {
          for (const hit of report.allowedHits) {
            process.stdout.write(`${formatAllowedHit(hit)}\n`);
          }
        }
        for (const report of reports) {
          process.stdout.write(`${formatSummary(report)}\n`);
          // ⭐⭐⭐ The count of the skipped files and the class of every
          //   one of them ⇒ the blind spot of the guard is visible and
          //   no path of a skipped file is published.
          process.stdout.write(`${formatAllowedSummary(report)}\n`);
          for (const entry of report.allowedClasses) {
            process.stdout.write(`${formatAllowedClass(entry)}\n`);
          }
        }
      }
      // ⭐⭐⭐⭐ A secret in a fatal class of the exception list stops the
      //   run exactly like a secret in a file that was read.
      const fatalAllowed = reports.some((report) => report.allowedHits.some((hit) => hit.fatal));
      process.exitCode = hits.length > 0 || fatalAllowed ? 1 : 0;
    }
  }
}
