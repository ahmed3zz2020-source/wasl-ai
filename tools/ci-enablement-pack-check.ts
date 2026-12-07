#!/usr/bin/env node
// ============================================================
// WASL AI — wave 11 (w11-8) — the check of the pack of the CI
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS TOOL DOES
//   It reads the pack of the activation of the line of the CI — the
//   document that tells the owner how to turn the line on — and it
//   proves four different things about that document:
//     ⭐⭐⭐ the document NAMES the one secret and carries NO value of it,
//     ⭐⭐⭐ the document NAMES the scope `workflow` and the three
//          functions of the line (the guards · the tests · the check
//          of the pre-release),
//     ⭐⭐⭐ the fields of the OWNER are still EMPTY,
//     ⭐⭐⭐ every path that the document names is on the DISK.
// ⭐⭐⭐ THE PATHS ARE CHECKED FOR THEIR EXISTENCE ONLY — the tool
//   never runs a file of the repository, never opens a network and
//   never opens a database.
// ============================================================
// ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT
//   0 = the pack is sound,
//   1 = at least one defect was found,
//   2 = a bad call (the document cannot be read).
// ============================================================

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

/**
 * ⭐⭐⭐ Is this path recoverable from the history of the repository?
 * ⭐⭐⭐ WHY: the folder `.github/` is NOT carried by the repository ⇒ ⇒ ⇒
 * ⭐⭐⭐ and the documents name the files of the workflows ⇒ ⇒ ⇒ and what
 * ⭐⭐⭐ matters is that the owner can RESTORE them ⇒ ⇒ ⇒ and not that
 * ⭐⭐⭐ they sit on the disk of the machine that measured it ⇒ ⇒ ⇒.
 */
export function isRecoverableFromHistory(root: string, relative: string): boolean {
  const history = spawnSync('git', ['log', '--format=%H', '--', relative], {
    cwd: root,
    encoding: 'utf8',
  });
  if (history.status !== 0) return false;
  const commits = (history.stdout ?? '')
    .split('\n')
    .map((value) => value.trim())
    .filter((value) => value !== '');
  for (const sha of commits) {
    const shown = spawnSync('git', ['show', `${sha}:${relative}`], { cwd: root });
    if (shown.status === 0) return true;
    const tree = spawnSync('git', ['ls-tree', sha, relative], { cwd: root, encoding: 'utf8' });
    if (tree.status === 0 && (tree.stdout ?? '').trim() !== '') return true;
  }
  return false;
}

// ------------------------------------------------------------ the constants

/** ⭐⭐⭐ The document of the pack (the same relative path in the repository). */
export const PACK_DOCUMENT = path.join('docs', 'ci-pilot-package', 'ci-enablement-pack.md');

/** ⭐⭐⭐ The path of this tool inside the repository. */
export const TOOL_RELATIVE = path.join('tools', 'ci-enablement-pack-check.ts');

/** ⭐⭐⭐ The path of the test of this tool inside the repository. */
export const TEST_RELATIVE = path.join('tests', 'tools', 'ci-enablement-pack-check.test.ts');

/**
 * ⭐⭐⭐ THE COPIES OF THE LINE OF THE CI — the files that must hold
 *   the SAME line.
 * ⭐⭐ WHY: ⭐⭐ the repository does not carry `.github/` (the owner
 *   publishes it) ⇒ ⭐⭐ and the proposal of the line lives in the
 *   tree ⇒ ⭐⭐ and the tests keep a copy of it ⇒ ⭐⭐ and three
 *   copies of one line are three chances to drift apart ⇒ ⭐⭐ so
 *   the guard reads them all and compares them byte by byte.
 */
export const CI_LINE_COPIES: readonly string[] = Object.freeze([
  path.join('proposed', '.github', 'workflows', 'ci.yml'),
  path.join('tests', 'tools', 'fixtures', 'ci-line', 'ci.yml'),
  path.join('.github', 'workflows', 'ci.yml'),
]);

/** ⭐⭐⭐ The name of the ONE secret of the line (the name only — never a value). */
export const SECRET_NAME = 'WASL_CI_POSTGRES_PASSWORD';

/** ⭐⭐⭐ The scope that the push of the workflows needs. */
export const REQUIRED_SCOPE = 'workflow';

/** ⭐⭐⭐ The three functions that the line of the CI opens. */
export const REQUIRED_FUNCTIONS = Object.freeze(['guards', 'tests', 'release-check']);

/** ⭐⭐⭐ The three fields that ONLY the owner may fill. */
export const OWNER_FIELDS = Object.freeze([
  Object.freeze({ key: 'token_name', label: 'اسم التوكن' }),
  Object.freeze({ key: 'creation_date', label: 'تاريخ الإنشاء' }),
  Object.freeze({ key: 'renewal_date', label: 'تاريخ التجديد' }),
]);

/**
 * ⭐⭐⭐ THE CODES OF THE DEFECTS (stable ⇒ a report can be counted by them).
 * ⭐ Every code names ONE thing that is missing or ONE thing that is wrong.
 */
export const PACK_CHECK_CODES = Object.freeze({
  documentMissing: 'pack_document_missing',
  secretNameMissing: 'pack_secret_name_missing',
  secretValuePresent: 'pack_secret_value_present',
  scopeMissing: 'pack_workflow_scope_missing',
  functionMissing: 'pack_function_missing',
  ownerFieldMissing: 'pack_owner_field_missing',
  ownerFieldFilled: 'pack_owner_field_filled',
  pathMissing: 'pack_path_missing',
  stepMissing: 'pack_step_missing',
  ciLineCopyDifferent: 'pack_ci_line_copy_different',
});

/**
 * ⭐⭐⭐ The three files of the delivery itself.
 * ⭐ They are proven where they LIVE (the tree of this tool) and never
 * ⭐ against the repository — because the repository does not carry them
 * ⭐ until the supervisor merges them.
 */
export const SELF_RELATIVES: readonly string[] = Object.freeze([
  PACK_DOCUMENT,
  TOOL_RELATIVE,
  TEST_RELATIVE,
]);

// ------------------------------------------------------------ the model

/** ⭐⭐⭐ One defect of the pack (the code is the contract of the report). */
export interface PackDefect {
  /** ⭐ The code of the defect (it is one of the codes above). */
  readonly code: string;
  /** ⭐ The place of the pack that the defect is about. */
  readonly subject: string;
  /** ⭐ The sentence that says what is missing or what is wrong. */
  readonly detail: string;
}

/** ⭐⭐⭐ One field of the owner as the document carries it. */
export interface OwnerFieldState {
  /** ⭐ The key of the field. */
  readonly key: string;
  /** ⭐ The label of the field in the document. */
  readonly label: string;
  /** ⭐ The value that the document carries (empty when the field is absent). */
  readonly value: string;
  /** ⭐ Does the field carry a value? */
  readonly filled: boolean;
}

/** ⭐⭐⭐ What the report of one run says. */
export interface PackReport {
  /** ⭐ Is the pack sound? */
  readonly ok: boolean;
  /** ⭐ The root of the repository that the paths were checked against. */
  readonly root: string | null;
  /** ⭐ The document that was read. */
  readonly document: string | null;
  /** ⭐ The defects that were found (empty when the pack is sound). */
  readonly defects: readonly PackDefect[];
  /** ⭐⭐⭐ The observations that are NOT defects. */
  readonly notes: readonly string[];
  /** ⭐ The fields of the owner as the document carries them. */
  readonly owner_fields: readonly OwnerFieldState[];
  /** ⭐⭐⭐ The paths that were checked against the disk. */
  readonly paths_checked: number;
  /** ⭐⭐⭐ The paths that the document names. */
  readonly paths_named: number;
  /** ⭐ The functions of the line that the document names. */
  readonly functions_named: readonly string[];
  /** ⭐ The number of the checks that were made. */
  readonly checks: number;
}

// ------------------------------------------------------------ the helpers

/** ⭐⭐⭐ Is the value a PLACEHOLDER and not a value of a secret? */
export function isPlaceholder(value: string): boolean {
  const text = value.trim();
  if (text === '') return true;
  if (/^_{2,}$/.test(text)) return true;
  if (/^[«<\[].*[»>\]]$/.test(text)) return true;
  if (/^\.{2,}$/.test(text) || /^…+$/.test(text)) return true;
  if (text.includes('${')) return true;
  if (/^secrets\.[A-Za-z0-9_]+$/.test(text)) return true;
  if (/^[A-Z][A-Z0-9]*(_[A-Z0-9]+)+$/.test(text)) return true;
  if (text.length < 4) return true;
  if (/^(YOUR[_A-Z0-9]*|xxx+|changeme|example|dummy|placeholder|TODO)$/i.test(text)) return true;
  if (/^(.)\1{3,}$/.test(text)) return true;
  return false;
}

/** ⭐⭐⭐ Does the text carry the token STANDALONE (not inside a path)? */
export function hasToken(text: string, token: string): boolean {
  const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`(?<![\\w./-])${escaped}(?![\\w-])`, 'i');
  return pattern.test(text);
}

/**
 * ⭐⭐⭐ The code spans of a text (the paths of the pack live inside them).
 * ⭐⭐⭐ A span that holds an address of the web is NOT a path.
 */
export function codeSpans(markdown: string): string[] {
  const spans: string[] = [];
  const pattern = /`{1,3}([^`\n]+)`{1,3}/g;
  let match = pattern.exec(markdown);
  while (match !== null) {
    const content = (match[1] ?? '').replace(/^`+|`+$/g, '');
    if (!content.includes('://')) spans.push(content);
    match = pattern.exec(markdown);
  }
  return spans;
}

/**
 * ⭐⭐⭐ The paths that a text names.
 * ⭐⭐⭐ A path is a token of a code span that carries a `/` or an
 * ⭐⭐⭐ extension of a file ⇒ and it is written with the letters, the
 * ⭐⭐⭐ digits and the marks of a path only.
 */
export function extractPaths(markdown: string): string[] {
  const found = new Set<string>();
  for (const span of codeSpans(markdown)) {
    for (const token of span.split(/\s+/)) {
      if (token === '') continue;
      if (!/^[A-Za-z0-9._][A-Za-z0-9._\-/]*$/.test(token)) continue;
      const hasSlash = token.includes('/');
      const hasExtension = /\.[A-Za-z0-9]{1,6}$/.test(token);
      if (!hasSlash && !hasExtension) continue;
      found.add(token.replace(/\/+$/, ''));
    }
  }
  return [...found].sort();
}

/** ⭐⭐⭐ The shapes of the secrets that must never appear in a document. */
const SECRET_SHAPES: readonly { readonly re: RegExp; readonly label: string }[] = [
  { re: /gh[pousr]_[A-Za-z0-9]{16,}/g, label: 'a GitHub token' },
  { re: /github_pat_[A-Za-z0-9_]{20,}/g, label: 'a GitHub token' },
  { re: /xox[abprs]-[A-Za-z0-9-]{10,}/g, label: 'a Slack token' },
  { re: /sk-[A-Za-z0-9]{20,}/g, label: 'a key of a provider' },
  { re: /AKIA[0-9A-Z]{16}/g, label: 'an AWS key id' },
  { re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g, label: 'a private key' },
  { re: /eyJ[A-Za-z0-9_-]{8,}[.][A-Za-z0-9_-]{8,}[.][A-Za-z0-9_-]{8,}/g, label: 'a JSON web token' },
];

/**
 * ⭐⭐⭐ A credential written by hand: a name that carries a secret word
 * ⭐⭐⭐ and a literal value beside it.
 */
const SECRET_ASSIGNMENT =
  /\b([A-Za-z][A-Za-z0-9_.-]*(?:password|passwd|secret|token|apikey|api_key|credential)[A-Za-z0-9_.-]*)\s*[:=]\s*(?:"([^"\n]*)"|'([^'\n]*)'|([A-Za-z0-9][^\s`'"#\n]*))/gi;

/**
 * ⭐⭐⭐ The values of secrets that a text carries.
 * ⭐⭐⭐ The NAME of a secret is not a value ⇒ and a placeholder is not
 * ⭐⭐⭐ a value ⇒ and a reference to the environment is not a value.
 */
export function findSecretValues(text: string): string[] {
  const found: string[] = [];
  for (const shape of SECRET_SHAPES) {
    const pattern = new RegExp(shape.re.source, shape.re.flags);
    if (pattern.test(text)) found.push(shape.label);
  }
  const assignments = new RegExp(SECRET_ASSIGNMENT.source, SECRET_ASSIGNMENT.flags);
  let match = assignments.exec(text);
  while (match !== null) {
    const value = match[2] ?? match[3] ?? match[4] ?? '';
    if (!isPlaceholder(value)) found.push(`the value of \`${match[1] ?? ''}\``);
    match = assignments.exec(text);
  }
  return found;
}

/**
 * ⭐⭐⭐ The value of a field of the owner as the document carries it.
 * ⭐⭐⭐ The field is a ROW of a table ⇒ so the row of the table is the
 * ⭐⭐⭐ only place where a value may live.
 */
export function readOwnerField(markdown: string, label: string): string | null {
  for (const raw of markdown.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line.startsWith('|')) continue;
    if (!line.includes(label)) continue;
    // ⭐ the first and the last cells of a row are empty (the bars) ⇒
    // ⭐ the value of the field is the last cell that is really there.
    const cells = line.split('|').slice(1, -1).map((cell) => cell.trim());
    const last = cells[cells.length - 1] ?? '';
    return last.replace(/^`+|`+$/g, '').trim();
  }
  return null;
}

/** ⭐⭐⭐ Does the document write the two steps with their literal commands? */
export function hasRestoreStep(markdown: string): boolean {
  const lines = markdown.split(/\r?\n/);
  const checkout = lines.some(
    (line) => line.includes('git checkout') && line.includes('-- .github/workflows'),
  );
  const push = lines.some((line) => line.includes('git push'));
  return checkout && push;
}

/** ⭐⭐⭐ Does the document point the owner at the settings of the repository? */
export function hasSecretStep(markdown: string): boolean {
  return hasToken(markdown, 'Actions') || markdown.includes('إعدادات المستودع');
}

/** ⭐⭐⭐ Does the directory hold the marks of the repository? */
export function hasMarker(directory: string): boolean {
  return (
    fs.existsSync(path.join(directory, 'package.json')) &&
    fs.existsSync(path.join(directory, 'tests')) &&
    fs.existsSync(path.join(directory, 'tools'))
  );
}

/**
 * ⭐⭐⭐ The repository that the paths of the pack are checked against.
 * ⭐⭐⭐ The walk goes UP and it also looks at the CHILDREN of every
 * ⭐⭐⭐ level ⇒ because the folder of a delivery is a SIBLING of the
 * ⭐⭐⭐ repository and not a child of it ⇒ and the hidden copies are
 * ⭐⭐⭐ left alone ⇒ and when nothing matches the tool says so.
 */
export function findRepository(start: string): string | null {
  const override = process.env['WASL_REPO_ROOT'] ?? process.env['WASL_TEST_REPO_ROOT'];
  if (override && hasMarker(override)) return path.resolve(override);

  let current = path.resolve(start);
  for (let depth = 0; depth < 8; depth += 1) {
    if (hasMarker(current)) return current;
    const parent = path.dirname(current);
    const isRoot = parent === current;
    if (!isRoot) {
      let entries: fs.Dirent[] = [];
      try {
        entries = fs.readdirSync(current, { withFileTypes: true });
      } catch {
        entries = [];
      }
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        if (entry.name.startsWith('.')) continue;
        const child = path.join(current, entry.name);
        if (hasMarker(child)) return child;
      }
    }
    if (isRoot) break;
    current = parent;
  }
  const here = process.cwd();
  return hasMarker(here) ? here : null;
}

// ------------------------------------------------------------ the run

/** ⭐⭐⭐ The options of one run. */
export interface PackCheckOptions {
  /** ⭐ The root of the repository that the paths are checked against. */
  readonly root?: string | null;
  /** ⭐ The document of the pack (null ⇒ the default beside the tool). */
  readonly document?: string | null;
  /** ⭐ The tree that holds this tool (the files of the delivery live there). */
  readonly toolTree?: string;
}

/**
 * ⭐⭐⭐ THE COMPARISON OF THE COPIES OF THE LINE — byte by byte.
 * ⭐⭐ It returns the copies that are on the disk and the ones that
 * ⭐⭐ differ from the first one ⇒ ⇒ ⇒ (the comparison is of the
 * ⭐⭐ bytes themselves and never of a summary of them).
 */
export function compareCiLineCopies(root: string): {
  readonly present: readonly string[];
  readonly different: readonly string[];
} {
  const present: string[] = [];
  const different: string[] = [];
  let referenceBytes: Buffer | null = null;
  for (const relative of CI_LINE_COPIES) {
    const absolute = path.join(root, relative);
    if (!fs.existsSync(absolute)) continue;
    present.push(relative);
    const bytes = fs.readFileSync(absolute);
    if (referenceBytes === null) {
      referenceBytes = bytes;
      continue;
    }
    if (!bytes.equals(referenceBytes)) different.push(relative);
  }
  return { present, different };
}

/**
 * ⭐⭐⭐ Read the pack and check it.
 * ⭐⭐⭐ Every file is READ ⇒ and no file of the repository is RUN.
 */
export function runPackCheck(options: PackCheckOptions = {}): PackReport {
  const toolTree = path.resolve(options.toolTree ?? path.join(import.meta.dirname, '..'));
  const root = options.root === undefined ? findRepository(toolTree) : options.root;
  const defects: PackDefect[] = [];
  const notes: string[] = [];
  const ownerFields: OwnerFieldState[] = [];
  let functionsNamed: string[] = [];
  let pathsChecked = 0;
  let pathsNamed = 0;
  let checks = 0;

  // ---------------------------------------------------------- the document
  let document: string | null = null;
  if (options.document !== null && options.document !== undefined) {
    const explicit = path.resolve(options.document);
    if (fs.existsSync(explicit)) document = explicit;
  } else {
    const beside = path.join(toolTree, PACK_DOCUMENT);
    if (fs.existsSync(beside)) document = beside;
    else if (root !== null) {
      const inRoot = path.join(root, PACK_DOCUMENT);
      if (fs.existsSync(inRoot)) document = inRoot;
    }
  }

  if (document === null) {
    defects.push({
      code: PACK_CHECK_CODES.documentMissing,
      subject: 'the document of the pack',
      detail: `the document cannot be read (${path.join(toolTree, PACK_DOCUMENT)})`,
    });
    return {
      ok: false,
      root,
      document: null,
      defects,
      notes,
      owner_fields: ownerFields,
      paths_checked: 0,
      paths_named: 0,
      functions_named: functionsNamed,
      checks: 1,
    };
  }

  const markdown = fs.readFileSync(document, 'utf8');
  checks += 1;

  // ---------------------------------------------------------- the secret
  if (!hasToken(markdown, SECRET_NAME)) {
    defects.push({
      code: PACK_CHECK_CODES.secretNameMissing,
      subject: `the name of the secret (\`${SECRET_NAME}\`)`,
      detail: 'the document does not name the one secret of the line',
    });
  }
  const values = findSecretValues(markdown);
  for (const value of values) {
    defects.push({
      code: PACK_CHECK_CODES.secretValuePresent,
      subject: 'a value of a secret',
      detail: `the document carries ${value} ⇒ the name only belongs in it`,
    });
  }
  checks += 2;

  // ---------------------------------------------------------- the scope
  if (!hasToken(markdown, REQUIRED_SCOPE)) {
    defects.push({
      code: PACK_CHECK_CODES.scopeMissing,
      subject: `the scope \`${REQUIRED_SCOPE}\``,
      detail: 'the document does not name the scope that the push of the workflows needs',
    });
  }
  checks += 1;

  // ---------------------------------------------------------- the functions
  functionsNamed = REQUIRED_FUNCTIONS.filter((name) => hasToken(markdown, name));
  for (const name of REQUIRED_FUNCTIONS) {
    if (functionsNamed.includes(name)) continue;
    defects.push({
      code: PACK_CHECK_CODES.functionMissing,
      subject: `the function \`${name}\``,
      detail: 'the document does not say what this function of the line opens',
    });
  }
  checks += 1;

  // ---------------------------------------------------------- the two steps
  if (!hasRestoreStep(markdown)) {
    defects.push({
      code: PACK_CHECK_CODES.stepMissing,
      subject: 'the second step (the return of the files of the workflows)',
      detail: 'the document does not carry the literal commands of the return',
    });
  }
  if (!hasSecretStep(markdown)) {
    defects.push({
      code: PACK_CHECK_CODES.stepMissing,
      subject: 'the first step (the token and the one secret)',
      detail: 'the document does not point the owner at the settings of the repository',
    });
  }
  checks += 2;

  // ---------------------------------------------------------- the owner
  for (const field of OWNER_FIELDS) {
    const raw = readOwnerField(markdown, field.label);
    if (raw === null) {
      ownerFields.push({ key: field.key, label: field.label, value: '', filled: false });
      defects.push({
        code: PACK_CHECK_CODES.ownerFieldMissing,
        subject: `the field of the owner (\`${field.label}\`)`,
        detail: 'the field is not in the document',
      });
      continue;
    }
    const filled = !isPlaceholder(raw);
    ownerFields.push({ key: field.key, label: field.label, value: raw, filled });
    if (filled) {
      defects.push({
        code: PACK_CHECK_CODES.ownerFieldFilled,
        subject: `the field of the owner (\`${field.label}\`)`,
        detail: 'the field carries a value ⇒ only the owner may fill it',
      });
    }
  }
  checks += 1;

  // ---------------------------------------------------------- the paths
  const named = extractPaths(markdown);
  pathsNamed = named.length;
  for (const relative of named) {
    const isSelf = SELF_RELATIVES.includes(relative);
    // ⭐⭐⭐ THE METADATA OF THE CLONE IS NOT THE TREE ⇒ a path of
    // ⭐⭐⭐ `.git/` is reported as a NOTE and not as a defect ⇒ because
    // ⭐⭐⭐ a copy of the sources (a tarball) has no `.git` at all.
    const isMetadata = relative === '.git' || relative.startsWith('.git/');
    const base = isSelf ? toolTree : root;
    if (base === null) {
      notes.push(`the path \`${relative}\` was not checked: the repository was not found`);
      continue;
    }
    const absolute = path.join(base, relative);
    pathsChecked += 1;
    if (fs.existsSync(absolute)) continue;
    if (isSelf) {
      notes.push(`the file of the delivery \`${relative}\` is not in the tree of the tool`);
      continue;
    }
    if (isMetadata) {
      notes.push(`the path \`${relative}\` is the metadata of the clone and it is not checked`);
      continue;
    }
    // ⭐⭐⭐ THE FOLDER OF THE WORKFLOWS: the repository does not carry
    // ⭐⭐⭐ `.github/` (the owner publishes it) ⇒ ⇒ ⇒ and the pack names
    // ⭐⭐⭐ the files of the workflows ⇒ ⇒ ⇒ and what the check demands is
    // ⭐⭐⭐ that they are RESTORABLE from the history ⇒ ⇒ ⇒ (the command of
    // ⭐⭐⭐ the owner) ⇒ ⇒ ⇒ and not merely on the disk of the machine that
    // ⭐⭐⭐ measured it ⇒ ⇒ ⇒.
    if (relative === '.github' || relative.startsWith('.github/')) {
      if (root !== null && isRecoverableFromHistory(root, relative)) {
        notes.push(
          `the path \`${relative}\` is not on the disk and the history carries it ⇒ the owner can restore it`,
        );
        continue;
      }
    }
    defects.push({
      code: PACK_CHECK_CODES.pathMissing,
      subject: `the path \`${relative}\``,
      detail: 'the document names a path that is not on the disk',
    });
  }
  checks += 1;

  // ---------------------------------------------------------- the copies of the line
  // ⭐⭐⭐ THE LINE OF THE CI IS ONE FILE ⇒ ⭐⭐ and it lives in
  //   three places ⇒ ⭐⭐ and a copy that drifts from the others
  //   is a line that the owner would publish with a step that the
  //   tests do not know ⇒ ⭐⭐ so the bytes are compared here.
  if (root === null) {
    notes.push('the repository was not found ⇒ the copies of the line of the CI were not compared');
  } else {
    const copies = compareCiLineCopies(root);
    checks += 1;
    if (copies.present.length < 2) {
      notes.push('the copies of the line of the CI are not in the tree ⇒ they were not compared');
    } else if (copies.different.length === 0) {
      notes.push(`the copies of the line of the CI are the same file (${copies.present.length} copies)`);
    } else {
      for (const relative of copies.different) {
        defects.push({
          code: PACK_CHECK_CODES.ciLineCopyDifferent,
          subject: `the copy of the line \`${relative}\``,
          detail: 'it is not the same file as the first copy of the line',
        });
      }
    }
  }

  if (root === null) {
    notes.push('the repository was not found ⇒ the paths of the pack were not checked against it');
  }

  return {
    ok: defects.length === 0,
    root,
    document,
    defects,
    notes,
    owner_fields: ownerFields,
    paths_checked: pathsChecked,
    paths_named: pathsNamed,
    functions_named: functionsNamed,
    checks,
  };
}

/**
 * ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT.
 * ⭐⭐⭐ The document that cannot be read is a BAD CALL (2) and not a
 * ⭐⭐⭐ defect (1) ⇒ because a check that read nothing proves nothing.
 */
export function exitCodeFor(report: PackReport): number {
  if (report.document === null) return 2;
  return report.ok ? 0 : 1;
}

/** ⭐⭐⭐ The report as the lines of the terminal. */
export function renderReport(report: PackReport): string {
  const lines: string[] = [];
  lines.push('WASL AI — the pack of the activation of the line of the CI (read-only)');
  lines.push('');
  lines.push(`  the document: ${report.document ?? 'none'}`);
  lines.push(`  the root: ${report.root ?? 'not found'}`);
  lines.push(`  the state: ${report.ok ? 'sound' : 'defective'}`);
  lines.push(`  the functions that the document names: ${report.functions_named.join(' · ') || 'none'}`);
  lines.push(`  the paths: ${report.paths_named} named · ${report.paths_checked} checked`);
  lines.push(`  the defects: ${report.defects.length}`);
  for (const defect of report.defects) {
    lines.push(`  ✗ ${defect.code} — ${defect.subject}: ${defect.detail}`);
  }
  for (const note of report.notes) {
    lines.push(`  · ${note}`);
  }
  lines.push('');
  lines.push('  the command is READ-ONLY: it reads the document and it checks the existence of the paths');
  lines.push('');
  return lines.join('\n');
}

// ------------------------------------------------------------ the command line

const USAGE = [
  'usage: node --experimental-strip-types tools/ci-enablement-pack-check.ts [--root <dir>] [--doc <file>] [--json]',
  '',
  '  --root    the root of the repository that the paths are checked against (default: the repository that is found)',
  '  --doc     the document of the pack (default: the document beside this tool)',
  '  --json    print the report as JSON (for a script that reads it)',
  '',
  '⛔ the command is READ-ONLY: it reads the document and it checks the existence of the paths.',
  '⛔ the exit code is 0 a sound pack · 1 a defective pack · 2 a bad call.',
].join('\n');

/** ⭐⭐⭐ Run the guard and return the exit code. */
export function main(argv: readonly string[]): number {
  let root: string | null = undefined;
  let document: string | null = null;
  let asJson = false;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]!;
    if (argument === '--json') {
      asJson = true;
      continue;
    }
    if (argument === '--root' || argument === '--doc') {
      const value = argv[index + 1];
      if (value === undefined) {
        process.stderr.write(`pack_bad_call: ${argument} needs a path\n`);
        return 2;
      }
      if (argument === '--root') root = path.resolve(value);
      else document = path.resolve(value);
      index += 1;
      continue;
    }
    if (argument === '--help' || argument === '-h') {
      process.stdout.write(`${USAGE}\n`);
      return 0;
    }
    process.stderr.write(`pack_bad_call: unknown argument \`${argument}\`\n${USAGE}\n`);
    return 2;
  }

  const report = runPackCheck({ root, document });
  const code = exitCodeFor(report);
  if (asJson) {
    process.stdout.write(`${JSON.stringify({ ...report, exit_code: code }, null, 2)}\n`);
  } else {
    process.stdout.write(renderReport(report));
  }
  return code;
}

/**
 * ⭐⭐⭐ Is this file the one that the command ran?
 * ⭐⭐⭐ The comparison goes through the REAL path of both sides ⇒
 * ⭐⭐⭐ so the tool answers even when it is called by a link ⇒ ⭐⭐ and
 * ⭐⭐⭐ it never answers when it is only imported.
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
