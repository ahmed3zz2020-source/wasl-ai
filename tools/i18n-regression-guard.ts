// ============================================================
// WASL — wave 5 (w5-3) — the guard of the localisation regression
// ------------------------------------------------------------
// WHAT THIS TOOL DOES
//   It proves that the pages of the interface never store a KEY of
//   the string table in the place of the Arabic text. That is the
//   regression of the fourth wave: the page was written with the key
//   and the user was going to read "inbox.quickReplies.title".
//   The four proofs:
//     ① no page holds a key as a visible text or as the value of an
//       attribute (the hooks data-i18n and data-i18n-attr are the only
//       places where a key is allowed),
//     ② every key of a hook exists in the table of the strings,
//     ③ the renderer (renderPage) keeps the spaces of the page and
//       replaces the value of the attribute (it never repeats it),
//     ④ the keys that no page uses are reported (a finding, not a
//       failure: a key can be ready before its page is wired).
// ⭐ EVERY FINDING NAMES ITS FILE AND ITS LINE.
// ⛔ It never writes a file and it never opens a network.
// ⛔ It never opens a database.
// ⭐ THE EXIT CODE IS PART OF THE CONTRACT:
//   0 => no violation of the three proofs (the dead keys do not fail),
//   1 => a violation of the first, the second or the third proof,
//   2 => the arguments or the files are wrong (nothing was read).
// ============================================================

import fs from 'node:fs';
import path from 'node:path';

import { STRINGS } from '../src/i18n/strings.ts';
import { renderPage, resetLocale } from '../src/i18n/index.ts';

// ------------------------------------------------------------ the model

/** ⭐ The kinds of a finding that make the tool fail. */
export type GuardKind =
  | 'key-in-text'
  | 'key-in-attribute'
  | 'missing-key'
  | 'renderer';

/** ⭐ One finding of the guard (it always names the file and the line). */
export interface GuardFinding {
  /** ⭐ What the tool found. */
  readonly kind: GuardKind;
  /** ⭐ The file, relative to the root of the project. */
  readonly file: string;
  /** ⭐ The line (1-based) — the line that holds the text. */
  readonly line: number;
  /** ⭐ The key of the table (empty when the finding is about the renderer). */
  readonly key: string;
  /** ⭐ The sentence that says what is wrong. */
  readonly detail: string;
}

/** ⭐ One key that no page uses (a finding, never a failure). */
export interface DeadKeyFinding {
  /** ⭐ The key of the table. */
  readonly key: string;
  /** ⭐ The sentence that says why it is dead. */
  readonly detail: string;
}

/** ⭐ One probe of the renderer (the third proof). */
export interface RendererProbe {
  /** ⭐ The name of the probe. */
  readonly name: string;
  /** ⭐ True when the renderer did what the proof asks. */
  readonly ok: boolean;
  /** ⭐ The sentence that says what happened. */
  readonly detail: string;
  /** ⭐ The file of the proof. */
  readonly file: string;
  /** ⭐ The line of the proof. */
  readonly line: number;
}

/** ⭐ The result of a whole run. */
export interface GuardReport {
  /** ⭐ The root of the project that was read. */
  readonly repoRoot: string;
  /** ⭐ The pages that were read (relative to the root). */
  readonly pages: readonly string[];
  /** ⭐ The findings that make the tool fail. */
  readonly findings: readonly GuardFinding[];
  /** ⭐ The probes of the renderer. */
  readonly probes: readonly RendererProbe[];
  /** ⭐ The keys that no page uses (never a failure). */
  readonly deadKeys: readonly DeadKeyFinding[];
  /** ⭐ The number of the keys of the table. */
  readonly tableKeys: number;
  /** ⭐ The number of the hooks that the pages carry. */
  readonly hooks: number;
}

// ------------------------------------------------------------ the table

/** ⭐ The shape of a table that the guard can read (any table). */
export type TableLike = Readonly<
  Record<string, Readonly<Record<string, { readonly ar: string; readonly en: string }>>>
>;

/** ⭐ Every key of a table, with the group and the name. */
export function tableKeysOf(table: TableLike = STRINGS): string[] {
  const keys: string[] = [];
  for (const screen of Object.keys(table)) {
    for (const name of Object.keys(table[screen] ?? {})) {
      keys.push(`${screen}.${name}`);
    }
  }
  return keys;
}

/** ⭐ The keys of a table, as a set. */
export function tableKeySet(table: TableLike = STRINGS): Set<string> {
  return new Set(tableKeysOf(table));
}

/** ⭐ The Arabic values of a table (the texts the interface shows today). */
export function tableArabicValues(table: TableLike = STRINGS): string[] {
  const values: string[] = [];
  for (const screen of Object.keys(table)) {
    for (const entry of Object.values(table[screen] ?? {})) {
      values.push(entry.ar);
    }
  }
  return values;
}

/**
 * ⭐ True when the text holds at least one Arabic letter.
 *   The range of the block is read as numbers, so no Arabic letter is
 *   ever written as an escape sequence in this file.
 */
export function hasArabic(text: string): boolean {
  for (const character of text) {
    const point = character.codePointAt(0) ?? 0;
    if (point >= 0x0600 && point <= 0x06ff) return true;
  }
  return false;
}

/** ⭐ The summary of the table (the numbers of the first task). */
export interface TableSummary {
  /** ⭐ The number of the keys. */
  readonly keys: number;
  /** ⭐ The keys whose ar holds a text. */
  readonly withArabicText: number;
  /** ⭐ The keys whose ar holds a real Arabic letter. */
  readonly withRealArabic: number;
  /** ⭐ The keys whose en holds a text. */
  readonly withEnglishText: number;
  /** ⭐ The keys whose en holds no text (a hole in the English side). */
  readonly withoutEnglish: number;
  /** ⭐ The keys of every group (the name and the number). */
  readonly perScreen: ReadonlyArray<{ readonly screen: string; readonly keys: number }>;
}

/** ⭐ Read the table and count what it holds (the numbers are measured). */
export function summariseTable(table: TableLike = STRINGS): TableSummary {
  let keys = 0;
  let withArabicText = 0;
  let withRealArabic = 0;
  let withEnglishText = 0;
  let withoutEnglish = 0;
  const perScreen: Array<{ screen: string; keys: number }> = [];
  for (const screen of Object.keys(table)) {
    const entries = Object.entries(table[screen] ?? {});
    perScreen.push({ screen, keys: entries.length });
    keys += entries.length;
    for (const [, entry] of entries) {
      const arabic = typeof entry.ar === 'string' ? entry.ar : '';
      if (arabic.trim() !== '') withArabicText += 1;
      if (hasArabic(arabic)) withRealArabic += 1;
      const english = typeof entry.en === 'string' ? entry.en : '';
      if (english.trim() === '') withoutEnglish += 1;
      else withEnglishText += 1;
    }
  }
  return {
    keys,
    withArabicText,
    withRealArabic,
    withEnglishText,
    withoutEnglish,
    perScreen,
  };
}

// ------------------------------------------------------------ the pages

/** ⭐ The pages that the guard reads (relative to the root of the project). */
export function listGuardedPages(repoRoot: string): string[] {
  const found: string[] = [];
  const uiDir = path.join(repoRoot, 'server', 'ui');
  if (fs.existsSync(uiDir)) {
    for (const name of fs.readdirSync(uiDir).sort()) {
      if (name.endsWith('.html')) found.push(path.join('server', 'ui', name));
    }
  }
  const docsDir = path.join(repoRoot, 'docs');
  if (fs.existsSync(docsDir)) {
    for (const relative of walkHtml(docsDir)) {
      found.push(path.join('docs', relative));
    }
  }
  const standalone = path.join(repoRoot, 'wasl-standalone.html');
  if (fs.existsSync(standalone)) found.push('wasl-standalone.html');
  return found;
}

/** ⭐ Every HTML file under a folder (relative to that folder). */
function walkHtml(root: string): string[] {
  const found: string[] = [];
  const stack: string[] = [''];
  while (stack.length > 0) {
    const relative = stack.pop() ?? '';
    const absolute = path.join(root, relative);
    for (const entry of fs.readdirSync(absolute, { withFileTypes: true }).sort((a, b) =>
      a.name < b.name ? -1 : 1,
    )) {
      const child = path.join(relative, entry.name);
      if (entry.isDirectory()) {
        stack.push(child);
      } else if (entry.name.endsWith('.html')) {
        found.push(child);
      }
    }
  }
  return found.sort();
}

// ------------------------------------------------------------ the reader

/** ⭐ One piece of a page: a tag, a comment, a text or a raw block. */
export interface PageToken {
  readonly kind: 'tag' | 'text' | 'comment' | 'raw';
  readonly start: number;
  readonly body: string;
}

/** ⭐ The pattern that splits a page into its pieces. */
export const TOKEN_PATTERN =
  /<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>|<![^>]*>|<\/?[a-zA-Z][^>]*>|[^<]+/g;

/** ⭐ Split a page into its tags, its comments, its raw blocks and its texts. */
export function tokenize(source: string): PageToken[] {
  const pattern = new RegExp(TOKEN_PATTERN.source, 'g');
  const tokens: PageToken[] = [];
  let match = pattern.exec(source);
  while (match !== null) {
    const body = match[0];
    if (body.startsWith('<!--')) {
      tokens.push({ kind: 'comment', start: match.index, body });
    } else if (body.startsWith('<script') || body.startsWith('<style')) {
      tokens.push({ kind: 'raw', start: match.index, body });
    } else if (body.startsWith('<')) {
      tokens.push({ kind: 'tag', start: match.index, body });
    } else {
      tokens.push({ kind: 'text', start: match.index, body });
    }
    match = pattern.exec(source);
  }
  return tokens;
}

/** ⭐ One attribute of a tag (its name, its value and where the value starts). */
export interface PageAttribute {
  readonly name: string;
  readonly value: string;
  /** ⭐ The offset of the value inside the page (the whole file). */
  readonly valueStart: number;
}

/** ⭐ The attributes of a tag (the name and the value). */
export function attributesOf(tag: string, tagStart: number): PageAttribute[] {
  const pattern = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  const found: PageAttribute[] = [];
  let match = pattern.exec(tag);
  while (match !== null) {
    const name = (match[1] ?? '').toLowerCase();
    const doubleQuoted = match[2];
    const singleQuoted = match[3];
    const value = doubleQuoted ?? singleQuoted ?? '';
    const quote = doubleQuoted !== undefined ? '"' : "'";
    const quoteAt = match[0].lastIndexOf(quote);
    found.push({
      name,
      value,
      valueStart: tagStart + match.index + quoteAt + 1,
    });
    match = pattern.exec(tag);
  }
  return found;
}

/** ⭐ The lines of a page (the offsets of the line breaks). */
export class LineIndex {
  private readonly starts: number[] = [0];

  constructor(source: string) {
    for (let index = 0; index < source.length; index += 1) {
      if (source.charCodeAt(index) === 10) this.starts.push(index + 1);
    }
  }

  /** ⭐ The line of an offset (1-based). */
  lineAt(offset: number): number {
    let low = 0;
    let high = this.starts.length - 1;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if ((this.starts[middle] ?? 0) <= offset) low = middle;
      else high = middle - 1;
    }
    return low + 1;
  }
}

// ------------------------------------------------------------ the hooks

/** ⭐ One hook of a page (the key it points at). */
export interface PageHook {
  /** ⭐ The key of the table. */
  readonly key: string;
  /** ⭐ What the hook carries: the text of an element or an attribute. */
  readonly kind: 'text' | 'attribute';
  /** ⭐ The name of the attribute (only for the attribute hooks). */
  readonly attribute: string | null;
  /** ⭐ The line of the hook. */
  readonly line: number;
}

/** ⭐ The hooks of a page (the keys the page points at). */
export function findHooks(source: string, index: LineIndex): PageHook[] {
  const hooks: PageHook[] = [];
  for (const token of tokenize(source)) {
    if (token.kind !== 'tag') continue;
    for (const attribute of attributesOf(token.body, token.start)) {
      const line = index.lineAt(attribute.valueStart);
      if (attribute.name === 'data-i18n') {
        hooks.push({ key: attribute.value, kind: 'text', attribute: null, line });
      } else if (attribute.name === 'data-i18n-attr') {
        const colon = attribute.value.indexOf(':');
        const name = colon < 0 ? '' : attribute.value.slice(0, colon);
        const key = colon < 0 ? '' : attribute.value.slice(colon + 1);
        hooks.push({ key, kind: 'attribute', attribute: name, line });
      }
    }
  }
  return hooks;
}

// ------------------------------------------------------------ the keys

/** ⭐ The characters that can sit next to a key inside a text. */
const KEY_CHAR = /[A-Za-z0-9._]/;

/**
 * ⭐ The key of the table that a text holds (null when it holds none).
 *   The key must stand alone: a letter or a dot next to it means that
 *   the text is another word and not the key.
 */
export function keyInside(text: string, keys: readonly string[]): string | null {
  for (const key of keys) {
    let from = 0;
    for (;;) {
      const at = text.indexOf(key, from);
      if (at < 0) break;
      const before = at > 0 ? text[at - 1] ?? '' : '';
      const after = at + key.length < text.length ? text[at + key.length] ?? '' : '';
      if (!KEY_CHAR.test(before) && !KEY_CHAR.test(after)) return key;
      from = at + key.length;
    }
  }
  return null;
}

// ------------------------------------------------------------ the proofs

/**
 * ⭐ The first proof: no page holds a key as a visible text or as the
 *   value of an attribute. The hooks are the only place a key is allowed.
 */
export function findKeysInPage(
  source: string,
  file: string,
  index: LineIndex,
  keys: readonly string[],
): GuardFinding[] {
  const findings: GuardFinding[] = [];
  for (const token of tokenize(source)) {
    if (token.kind === 'text') {
      const trimmed = token.body.trim();
      if (trimmed === '') continue;
      const key = keyInside(trimmed, keys);
      if (key === null) continue;
      const firstChar = token.body.search(/\S/);
      findings.push({
        kind: 'key-in-text',
        file,
        line: index.lineAt(token.start + Math.max(firstChar, 0)),
        key,
        detail:
          `the text holds the key ${key} instead of the text of the table ` +
          `(the user would read the key)`,
      });
      continue;
    }
    if (token.kind !== 'tag') continue;
    for (const attribute of attributesOf(token.body, token.start)) {
      // ⭐ the hooks are the only place where a key is allowed.
      if (attribute.name === 'data-i18n' || attribute.name === 'data-i18n-attr') continue;
      if (attribute.value.trim() === '') continue;
      const key = keyInside(attribute.value, keys);
      if (key === null) continue;
      findings.push({
        kind: 'key-in-attribute',
        file,
        line: index.lineAt(attribute.valueStart),
        key,
        detail:
          `the attribute ${attribute.name} holds the key ${key} instead of the text of the table ` +
          `(the user would read the key)`,
      });
    }
  }
  return findings;
}

/**
 * ⭐ The second proof: every key of a hook exists in the table.
 */
export function findMissingKeys(
  source: string,
  file: string,
  index: LineIndex,
  known: ReadonlySet<string>,
): GuardFinding[] {
  const findings: GuardFinding[] = [];
  for (const hook of findHooks(source, index)) {
    if (hook.key === '') {
      findings.push({
        kind: 'missing-key',
        file,
        line: hook.line,
        key: '',
        detail: 'the hook is empty (it points at nothing)',
      });
      continue;
    }
    if (known.has(hook.key)) continue;
    findings.push({
      kind: 'missing-key',
      file,
      line: hook.line,
      key: hook.key,
      detail: `the hook points at the key ${hook.key} and the table does not hold it`,
    });
  }
  return findings;
}

// ------------------------------------------------------------ the renderer

/** ⭐ The table of the probes (it does not depend on the real table). */
export const PROBE_TABLE = {
  probe: {
    greet: { ar: 'مرحبا', en: 'Hello' },
    ph: { ar: 'اكتب هنا', en: 'Type here' },
  },
} as const;

/** ⭐ The renderer of the project (it is the one of src/i18n/index.ts). */
export type Renderer = (source: string, table?: TableLike) => string;

/** ⭐ The line of the renderer inside its file. */
export function lineOfRenderer(source: string): number {
  const lines = source.split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    if ((lines[index] ?? '').includes('export function renderPage')) return index + 1;
  }
  return 0;
}

/**
 * ⭐ The third proof: the renderer keeps the spaces of the page and
 *   replaces the value of the attribute (it never repeats it).
 */
export function probeRenderer(
  renderer: Renderer,
  rendererFile: string,
  rendererLine: number,
): RendererProbe[] {
  resetLocale();
  const probes: RendererProbe[] = [];
  const add = (name: string, ok: boolean, detail: string): void => {
    probes.push({ name, ok, detail, file: rendererFile, line: rendererLine });
  };

  // ⭐ 1: the spaces around the text belong to the page and they stay.
  const spaced = renderer('<p data-i18n="probe.greet">  مرحبا  </p>', PROBE_TABLE);
  add(
    'the spaces of the page stay around the text',
    spaced === '<p>  مرحبا  </p>',
    `the renderer wrote «${spaced}» and the page had «  مرحبا  »`,
  );

  // ⭐ 2: the key that stands in the place of the text is replaced.
  const stored = renderer('<p data-i18n="probe.greet">probe.greet</p>', PROBE_TABLE);
  add(
    'the key that stands in the place of the text is replaced by the text',
    stored === '<p>مرحبا</p>' && !stored.includes('probe.greet'),
    `the renderer wrote «${stored}» and the user must not read the key`,
  );

  // ⭐ 3: the value of the attribute is replaced and not repeated.
  const attribute = renderer(
    '<input id="a" data-i18n-attr="placeholder:probe.ph" placeholder="OLD" />',
    PROBE_TABLE,
  );
  const once = (attribute.match(/placeholder="/g) ?? []).length;
  add(
    'the value of the attribute is replaced and not repeated',
    once === 1 && attribute.includes('placeholder="اكتب هنا"') && !attribute.includes('OLD'),
    `the renderer wrote «${attribute}» and the attribute must appear once with the text`,
  );

  // ⭐ 4: the attribute is added when the page does not have it.
  const added = renderer('<input id="b" data-i18n-attr="placeholder:probe.ph" />', PROBE_TABLE);
  const addedOnce = (added.match(/placeholder="/g) ?? []).length;
  add(
    'the attribute is written when the page does not have it',
    addedOnce === 1 && added.includes('placeholder="اكتب هنا"'),
    `the renderer wrote «${added}» and the attribute must appear once with the text`,
  );

  // ⭐ 5: the markers are taken away.
  const clean = renderer('<p data-i18n="probe.greet">مرحبا</p>', PROBE_TABLE);
  add(
    'the marker is taken away from the page',
    !clean.includes('data-i18n'),
    `the renderer wrote «${clean}» and the marker must be gone`,
  );

  return probes;
}

// ------------------------------------------------------------ the dead keys

/**
 * ⭐ The fourth proof (a report, never a failure): the keys that no
 *   page uses. A key is used when a hook points at it or when its text
 *   is written in a page (the page keeps its own Arabic).
 */
export function findDeadKeys(
  table: TableLike,
  usedKeys: ReadonlySet<string>,
  usedTexts: ReadonlySet<string>,
): DeadKeyFinding[] {
  const dead: DeadKeyFinding[] = [];
  for (const screen of Object.keys(table)) {
    for (const [name, entry] of Object.entries(table[screen] ?? {})) {
      const key = `${screen}.${name}`;
      if (usedKeys.has(key)) continue;
      const arabic = typeof entry.ar === 'string' ? entry.ar.trim() : '';
      if (arabic !== '' && usedTexts.has(arabic)) continue;
      dead.push({
        key,
        detail: 'no hook points at this key and its text is written in no page',
      });
    }
  }
  return dead;
}

// ------------------------------------------------------------ the guard

/** ⭐ Read one page and check the first two proofs. */
function readPage(
  repoRoot: string,
  relative: string,
  keys: readonly string[],
  known: ReadonlySet<string>,
): {
  readonly source: string;
  readonly findings: readonly GuardFinding[];
  readonly hooks: readonly PageHook[];
  readonly texts: readonly string[];
} {
  const source = fs.readFileSync(path.join(repoRoot, relative), 'utf8');
  const index = new LineIndex(source);
  const findings = [
    ...findKeysInPage(source, relative, index, keys),
    ...findMissingKeys(source, relative, index, known),
  ];
  const texts: string[] = [];
  for (const token of tokenize(source)) {
    if (token.kind === 'text') {
      const trimmed = token.body.trim();
      if (trimmed !== '') texts.push(trimmed);
      continue;
    }
    if (token.kind !== 'tag') continue;
    for (const attribute of attributesOf(token.body, token.start)) {
      if (attribute.name === 'data-i18n' || attribute.name === 'data-i18n-attr') continue;
      const trimmed = attribute.value.trim();
      if (trimmed !== '') texts.push(trimmed);
    }
  }
  return { source, findings, hooks: findHooks(source, index), texts };
}

/**
 * ⭐⭐⭐ The guard: it reads the pages, it proves the four points and it
 *   returns the report. The dead keys never make it fail.
 */
export function guardRepo(repoRoot: string, table: TableLike = STRINGS): GuardReport {
  const keys = tableKeysOf(table);
  const known = new Set(keys);
  const pages = listGuardedPages(repoRoot);
  const findings: GuardFinding[] = [];
  const probes: RendererProbe[] = [];
  const usedKeys = new Set<string>();
  const usedTexts = new Set<string>();
  let hooks = 0;

  for (const relative of pages) {
    const page = readPage(repoRoot, relative, keys, known);
    findings.push(...page.findings);
    for (const hook of page.hooks) {
      hooks += 1;
      if (hook.key !== '') usedKeys.add(hook.key);
    }
    for (const text of page.texts) usedTexts.add(text);

    // ⭐⭐⭐ and the page: no marker may survive the renderer (a marker
    // ⭐⭐⭐ that the renderer cannot read is a page that shows a key).
    const rendered = renderPage(page.source, table);
    const at = rendered.search(/data-i18n(-attr)?=/);
    if (at < 0) continue;
    probes.push({
      name: `no marker survives the renderer (${relative})`,
      ok: false,
      detail: 'the renderer left a marker in the page (the page cannot be translated)',
      file: relative,
      line: new LineIndex(rendered).lineAt(at),
    });
  }

  // ⭐ the third proof: the probes of the renderer.
  const toolRoot = path.resolve(import.meta.dirname, '..');
  const rendererPath = path.join(toolRoot, 'src', 'i18n', 'index.ts');
  const rendererFile = path.relative(toolRoot, rendererPath);
  const rendererSource = fs.existsSync(rendererPath)
    ? fs.readFileSync(rendererPath, 'utf8')
    : '';
  const rendererLine = lineOfRenderer(rendererSource);
  probes.unshift(...probeRenderer(renderPage as Renderer, rendererFile, rendererLine));

  const deadKeys = findDeadKeys(table, usedKeys, usedTexts);

  return {
    repoRoot,
    pages,
    findings,
    probes,
    deadKeys,
    tableKeys: keys.length,
    hooks,
  };
}

/** ⭐⭐⭐ The exit code of a report (the contract of the tool). */
export function exitCodeFor(report: GuardReport): number {
  if (report.findings.length > 0) return 1;
  if (report.probes.some((probe) => !probe.ok)) return 1;
  return 0;
}

// ------------------------------------------------------------ the report

/** ⭐ The report as text (the human reading). */
export function formatReport(report: GuardReport, quiet: boolean = false): string {
  const lines: string[] = [];
  const failedProbes = report.probes.filter((probe) => !probe.ok);
  lines.push('i18n regression guard — the pages must never store a key of the table');
  lines.push(`repo: ${report.repoRoot}`);
  lines.push('');

  if (!quiet) {
    lines.push(`  pages read : ${report.pages.length}`);
    for (const page of report.pages) lines.push(`    ${page}`);
    lines.push('');
    lines.push(`  keys of the table : ${report.tableKeys}`);
    lines.push(`  hooks of the pages : ${report.hooks}`);
    lines.push('');
  }

  if (report.findings.length > 0) {
    lines.push('--- the violations');
    for (const finding of report.findings) {
      lines.push(`  ${finding.file}:${finding.line} — ${finding.kind} — ${finding.detail}`);
    }
    lines.push('');
  } else if (!quiet) {
    lines.push('  ok   no page holds a key as a text or as the value of an attribute');
    lines.push('  ok   every hook of the pages points at a key of the table');
  }

  if (!quiet) {
    lines.push('');
    lines.push('--- the renderer');
    for (const probe of report.probes) {
      const mark = probe.ok ? 'ok  ' : 'FAIL';
      lines.push(`  ${mark} ${probe.name} (${probe.file}:${probe.line}) — ${probe.detail}`);
    }
  } else {
    for (const probe of report.probes) {
      if (probe.ok) continue;
      lines.push(`  FAIL ${probe.name} (${probe.file}:${probe.line}) — ${probe.detail}`);
    }
  }

  if (!quiet) {
    lines.push('');
    lines.push(`--- the dead keys (${report.deadKeys.length}) — a finding, not a failure`);
    for (const dead of report.deadKeys) lines.push(`  ${dead.key} — ${dead.detail}`);
  }

  lines.push('');
  lines.push(
    `TOTAL — ${report.findings.length} violation(s) · ${failedProbes.length} failed probe(s) · ` +
      `${report.deadKeys.length} dead key(s) · ${report.tableKeys} key(s) · ${report.hooks} hook(s)`,
  );
  return `${lines.join('\n')}\n`;
}

// ------------------------------------------------------------ the CLI

/** ⭐⭐⭐ The CLI — ⭐⭐⭐ a correct exit code is part of the contract. */
export function main(argv: readonly string[]): number {
  let repoRoot = path.resolve(import.meta.dirname, '..');
  let asJson = false;
  let quiet = false;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--repo') {
      const next = argv[index + 1];
      if (next === undefined) {
        process.stderr.write('i18n regression guard refused: --repo needs a path\n');
        return 2;
      }
      repoRoot = path.resolve(next);
      index += 1;
    } else if (arg === '--json') {
      asJson = true;
    } else if (arg === '--quiet') {
      quiet = true;
    } else if (arg === '--help' || arg === '-h') {
      process.stdout.write(
        'usage: node --experimental-strip-types tools/i18n-regression-guard.ts ' +
          '[--repo <path>] [--json] [--quiet]\n',
      );
      return 0;
    } else {
      process.stderr.write(`i18n regression guard refused: unknown argument ${arg}\n`);
      return 2;
    }
  }

  if (!fs.existsSync(repoRoot)) {
    process.stderr.write(`i18n regression guard refused: no such folder ${repoRoot}\n`);
    return 2;
  }
  const pages = listGuardedPages(repoRoot);
  if (pages.length === 0) {
    process.stderr.write(`i18n regression guard refused: no page under ${repoRoot}\n`);
    return 2;
  }

  const report = guardRepo(repoRoot);
  const summary = summariseTable();
  if (asJson) {
    process.stdout.write(`${JSON.stringify({ ...report, table: summary }, null, 2)}\n`);
  } else {
    process.stdout.write(formatReport(report, quiet));
  }
  // ⭐⭐⭐ 1 ⇒ a violation of the first, the second or the third proof.
  return exitCodeFor(report);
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
    return path.resolve(entry) === path.resolve(import.meta.filename);
  }
}

if (isEntryPoint()) {
  process.exitCode = main(process.argv.slice(2));
}
