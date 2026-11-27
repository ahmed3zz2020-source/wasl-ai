// ============================================================
// WASL AI — wave 3 / b4 — the second accessibility pass (v2)
// ------------------------------------------------------------
// ⭐ WHAT THIS FILE DOES
//   It reads the interface files (HTML · CSS · JS) and reports the
//   accessibility defects that a STATIC read can PROVE, and it names
//   the place that proves them (the file and the line):
//     ① the language and the direction (lang · dir · the language of the text),
//     ② the landmarks (one <main> · one <h1> · the order of the headings),
//     ③ the images and the icons (the alt · the name of an icon control),
//     ④ the forms (the label · the required field · the error of a field),
//     ⑤ the tables (the caption · the scope of the header cells),
//     ⑥ the focus (the tabindex · the outline · the dialog),
//     ⑦ the live regions (the toast and the status),
//     ⑧ the contrast (the pairs that the CSS declares, really measured).
// ⭐ It is an EXTENSION of `tools/wasl-a11y-audit.ts` (the first pass):
//   every rule of the first pass is still here, and these are new.
// ⭐ The contrast is COMPUTED from the values that the CSS declares
//   (the real hexadecimal · the real variables · the real media query),
//   and the pairs that could NOT be computed are reported as such.
// ⛔ It NEVER writes a file and it NEVER opens a network.
// ⭐ It NEVER crashes on a page it cannot read: the page is reported.
// ============================================================

import fs from 'node:fs';
import nodePath from 'node:path';

// ------------------------------------------------------------ the model

/** ⭐ The severity of a finding (the order is the order of the output). */
export type A11ySeverity = 'high' | 'medium' | 'low';

/** ⭐ One proven defect, with the place that proves it. */
export interface A11yV2Finding {
  readonly severity: A11ySeverity;
  /** ⭐ The stable identifier of the rule (for the guard and the report). */
  readonly rule: string;
  /** ⭐ The file, relative to the root of the project. */
  readonly file: string;
  /** ⭐ The line (1-based) — the line that proves the defect. */
  readonly line: number;
  /** ⭐ What is missing, in one sentence. */
  readonly message: string;
  /** ⭐ The element the finding is about. */
  readonly element: string;
  /** ⭐ The second place that proves it (the script that writes it). */
  readonly evidence: string;
}

/** ⭐ A pair that could NOT be computed — it is NOT a defect, it is a gap. */
export interface A11yV2Unresolved {
  readonly file: string;
  readonly line: number;
  /** ⭐ What was being measured (the selector, the field, the element). */
  readonly subject: string;
  /** ⭐ Why it could not be computed. */
  readonly reason: string;
}

/** ⭐ The result of a whole run. */
export interface A11yV2Report {
  readonly files: number;
  readonly findings: readonly A11yV2Finding[];
  readonly unresolved: readonly A11yV2Unresolved[];
  readonly bySeverity: Readonly<Record<A11ySeverity, number>>;
  readonly byRule: Readonly<Record<string, number>>;
}

/** ⭐ The severity that makes the run fail. */
export const DEFAULT_FAIL_SEVERITY: A11ySeverity = 'high';

// ------------------------------------------------------------ the helpers

/** ⭐ The line of the source that holds the index (1-based). */
function lineOf(lineStarts: readonly number[], index: number): number {
  let low = 0;
  let high = lineStarts.length - 1;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if ((lineStarts[mid] ?? 0) <= index) low = mid;
    else high = mid - 1;
  }
  return low + 1;
}

/** ⭐ The place of every line (for the fast lookup of a line). */
function lineStartsOf(source: string): number[] {
  const out = [0];
  for (let i = 0; i < source.length; i += 1) {
    if (source.charCodeAt(i) === 10) out.push(i + 1);
  }
  return out;
}

// ------------------------------------------------------------ the HTML model

/** ⭐ The elements that never have a child. */
const VOID_TAGS: ReadonlySet<string> = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
  'link', 'meta', 'param', 'source', 'track', 'wbr',
]);

/** ⭐ One element of the document (the tree is built from the tokens). */
export interface HtmlNode {
  kind: 'open' | 'close';
  name: string;
  attrs: Record<string, string>;
  line: number;
  start: number;
  end: number;
  selfClosing: boolean;
  parent: HtmlNode | null;
  children: HtmlNode[];
  /** ⭐ The end of the closing tag (the end of the element). */
  closeEnd: number;
  /** ⭐ The raw text that follows the open tag (before the first child). */
  ownText: string;
}

/** ⭐ The parsed document. */
export interface HtmlDocument {
  readonly source: string;
  readonly lineStarts: readonly number[];
  readonly nodes: readonly HtmlNode[];
  readonly root: HtmlNode | null;
  /** ⭐ The text of the whole body (the script and the style are removed). */
  readonly visibleText: string;
}

/** ⭐ Read the attributes of a tag (the name is lower-cased). */
function parseAttrs(source: string, start: number): { name: string; attrs: Record<string, string>; end: number; selfClosing: boolean } {
  let j = start + 1;
  const nameStart = j;
  while (j < source.length && /[a-zA-Z0-9:_-]/.test(source[j] ?? '')) j += 1;
  const name = source.slice(nameStart, j).toLowerCase();
  const attrs: Record<string, string> = {};
  let selfClosing = false;
  while (j < source.length) {
    while (j < source.length && /\s/.test(source[j] ?? '')) j += 1;
    if (j >= source.length) break;
    if (source[j] === '>') {
      j += 1;
      break;
    }
    if (source[j] === '/' && source[j + 1] === '>') {
      selfClosing = true;
      j += 2;
      break;
    }
    if (source[j] === '/') {
      j += 1;
      continue;
    }
    const attrStart = j;
    while (j < source.length && !/[\s=>/]/.test(source[j] ?? '')) j += 1;
    const attrName = source.slice(attrStart, j).toLowerCase();
    if (attrName === '') {
      j += 1;
      continue;
    }
    let k = j;
    while (k < source.length && /\s/.test(source[k] ?? '')) k += 1;
    if (source[k] === '=') {
      k += 1;
      while (k < source.length && /\s/.test(source[k] ?? '')) k += 1;
      const quote = source[k];
      if (quote === '"' || quote === "'") {
        const close = source.indexOf(quote, k + 1);
        attrs[attrName] = close < 0 ? source.slice(k + 1) : source.slice(k + 1, close);
        j = close < 0 ? source.length : close + 1;
      } else {
        const valueStart = k;
        while (k < source.length && !/[\s>]/.test(source[k] ?? '')) k += 1;
        attrs[attrName] = source.slice(valueStart, k);
        j = k;
      }
    } else {
      attrs[attrName] = '';
    }
  }
  return { name, attrs, end: j, selfClosing };
}

/** ⭐ The text of a fragment, with the tags and the entities resolved. */
export function visibleTextOf(fragment: string): string {
  return fragment
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_match, digits: string) => String.fromCodePoint(Number(digits)))
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * ⭐ The parser of the HTML: a real tokenizer that knows the quoted
 *   attribute values (⇒ a `<` inside an attribute is NOT a tag).
 */
export function parseHtml(source: string): HtmlDocument {
  const lineStarts = lineStartsOf(source);
  const nodes: HtmlNode[] = [];
  let i = 0;
  while (i < source.length) {
    const lt = source.indexOf('<', i);
    if (lt < 0) break;
    if (source.startsWith('<!--', lt)) {
      const close = source.indexOf('-->', lt + 4);
      i = close < 0 ? source.length : close + 3;
      continue;
    }
    if (source.startsWith('<!', lt) || source.startsWith('<?', lt)) {
      const close = source.indexOf('>', lt);
      i = close < 0 ? source.length : close + 1;
      continue;
    }
    const next = source[lt + 1] ?? '';
    if (next === '/') {
      let j = lt + 2;
      const nameStart = j;
      while (j < source.length && /[a-zA-Z0-9:_-]/.test(source[j] ?? '')) j += 1;
      const name = source.slice(nameStart, j).toLowerCase();
      while (j < source.length && source[j] !== '>') j += 1;
      const end = j < source.length ? j + 1 : j;
      if (name !== '') {
        nodes.push({
          kind: 'close', name, attrs: {}, line: lineOf(lineStarts, lt),
          start: lt, end, selfClosing: false, parent: null, children: [], closeEnd: end, ownText: '',
        });
      }
      i = end;
      continue;
    }
    if (!/[a-zA-Z]/.test(next)) {
      i = lt + 1;
      continue;
    }
    const parsed = parseAttrs(source, lt);
    const node: HtmlNode = {
      kind: 'open', name: parsed.name, attrs: parsed.attrs, line: lineOf(lineStarts, lt),
      start: lt, end: parsed.end, selfClosing: parsed.selfClosing,
      parent: null, children: [], closeEnd: parsed.end, ownText: '',
    };
    nodes.push(node);
    i = parsed.end;
    // ⭐ The script and the style hold text, not tags.
    if ((parsed.name === 'script' || parsed.name === 'style') && !parsed.selfClosing) {
      const closePattern = new RegExp(`</${parsed.name}\\s*>`, 'i');
      const rest = source.slice(i);
      const match = closePattern.exec(rest);
      if (match) i += match.index + match[0].length;
    }
  }
  // ⭐ The tree: the stack of the open elements.
  const stack: HtmlNode[] = [];
  for (const node of nodes) {
    if (node.kind === 'open') {
      const parent = stack[stack.length - 1] ?? null;
      node.parent = parent;
      if (parent) parent.children.push(node);
      if (!node.selfClosing && !VOID_TAGS.has(node.name)) stack.push(node);
    } else {
      for (let index = stack.length - 1; index >= 0; index -= 1) {
        const open = stack[index];
        if (open && open.name === node.name) {
          open.closeEnd = node.start;
          stack.length = index;
          break;
        }
      }
    }
  }
  // ⭐ The text that follows every open tag.
  for (let index = 0; index < nodes.length; index += 1) {
    const node = nodes[index]!;
    if (node.kind !== 'open') continue;
    const next = nodes[index + 1];
    const stop = next ? next.start : source.length;
    node.ownText = source.slice(node.end, stop);
  }
  const root = nodes.find((node) => node.kind === 'open' && node.name === 'html') ?? null;
  const body = nodes.find((node) => node.kind === 'open' && node.name === 'body') ?? null;
  const title = nodes.find((node) => node.kind === 'open' && node.name === 'title');
  const titleText = title ? visibleTextOf(source.slice(title.end, title.closeEnd)) : '';
  const bodyText = body ? visibleTextOf(source.slice(body.start, body.closeEnd)) : '';
  return { source, lineStarts, nodes, root, visibleText: `${titleText} ${bodyText}`.trim() };
}

/** ⭐ The classes of an element. */
export function classesOf(node: HtmlNode): string[] {
  const raw = node.attrs['class'];
  if (!raw) return [];
  return raw.split(/\s+/).filter((value) => value !== '');
}

/** ⭐ The text of an element (the tags are removed). */
export function textOf(doc: HtmlDocument, node: HtmlNode): string {
  if (node.children.length === 0) return visibleTextOf(node.ownText);
  let out = visibleTextOf(node.ownText);
  for (const child of node.children) out += ` ${textOf(doc, child)}`;
  return out.trim();
}

/** ⭐ Every element of the document, in the order of the document. */
export function elementsOf(doc: HtmlDocument): HtmlNode[] {
  return doc.nodes.filter((node) => node.kind === 'open');
}

/** ⭐ The element that carries the id (the first one). */
export function elementById(doc: HtmlDocument, id: string): HtmlNode | null {
  for (const node of doc.nodes) {
    if (node.kind === 'open' && node.attrs['id'] === id) return node;
  }
  return null;
}
// ------------------------------------------------------------ the CSS model

/** ⭐ One declaration of a rule. */
export interface CssDecl {
  readonly prop: string;
  readonly value: string;
  readonly line: number;
}

/** ⭐ One rule (a selector and its declarations). */
export interface CssBlock {
  readonly selector: string;
  readonly decls: readonly CssDecl[];
  readonly line: number;
  /** ⭐ The media query that holds the rule (null = no media query). */
  readonly media: string | null;
}

/** ⭐ The parsed stylesheet. */
export interface CssFile {
  readonly blocks: readonly CssBlock[];
  /** ⭐ Every definition of every variable (the name → the places). */
  readonly vars: ReadonlyMap<string, readonly { value: string; line: number; media: string | null }[]>;
}

/** ⭐ The media queries that the stylesheet uses. */
export function mediaContextsOf(css: CssFile): string[] {
  const out = new Set<string>();
  for (const block of css.blocks) {
    if (block.media) out.add(block.media);
  }
  return [...out].sort();
}

/** ⭐ Read one declaration (the text between two `;`). */
function parseDecl(text: string, line: number): CssDecl | null {
  const raw = text.trim();
  if (raw === '') return null;
  const index = raw.indexOf(':');
  if (index < 0) return null;
  const prop = raw.slice(0, index).trim().toLowerCase();
  const value = raw.slice(index + 1).trim();
  if (prop === '') return null;
  return { prop, value, line };
}

/**
 * ⭐ The parser of the CSS: the rules and the variables, with the line
 *   of every one of them, and the media query that holds each rule.
 */
export function parseCss(source: string, baseLine = 1): CssFile {
  const blocks: CssBlock[] = [];
  // ⭐ The comments are emptied (the lines of the file do not move).
  const clean = source.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ' '));
  const vars = new Map<string, { value: string; line: number; media: string | null }[]>();
  interface Frame {
    selector: string;
    media: string | null;
    line: number;
    decls: CssDecl[];
  }
  const stack: Frame[] = [];
  let buf = '';
  let bufLine = baseLine;
  let line = baseLine;
  const flush = (frame: Frame): void => {
    const decl = parseDecl(buf, bufLine);
    buf = '';
    if (!decl) return;
    frame.decls.push(decl);
    if (decl.prop.startsWith('--')) {
      const list = vars.get(decl.prop) ?? [];
      list.push({ value: decl.value, line: decl.line, media: frame.media });
      vars.set(decl.prop, list);
    }
  };
  for (const ch of clean) {
    if (ch === '\n') line += 1;
    if (ch === '{') {
      const selector = buf.trim();
      const parent = stack[stack.length - 1];
      const isMedia = /^@media\b/i.test(selector);
      const media = isMedia ? selector.replace(/^@media\s*/i, '').trim() : (parent ? parent.media : null);
      stack.push({ selector, media, line: bufLine, decls: [] });
      buf = '';
      bufLine = line + 1;
      continue;
    }
    if (ch === '}') {
      const frame = stack.pop();
      if (frame) {
        flush(frame);
        blocks.push({ selector: frame.selector, decls: frame.decls, line: frame.line, media: frame.media });
      }
      buf = '';
      bufLine = line + 1;
      continue;
    }
    if (ch === ';') {
      const frame = stack[stack.length - 1];
      if (frame) flush(frame);
      buf = '';
      bufLine = line + 1;
      continue;
    }
    // ⭐ The line of a rule (and of a declaration) is the line of its first real character.
    if (buf.trim() === '' && !/\s/.test(ch)) bufLine = line;
    buf += ch;
  }
  return { blocks, vars };
}

// ------------------------------------------------------------ the colors

/** ⭐ One color (the channels and the alpha). */
export interface Rgb {
  readonly r: number;
  readonly g: number;
  readonly b: number;
  readonly a: number;
}

/** ⭐ The names of the colors that the tool understands. */
const NAMED_COLORS: Readonly<Record<string, string>> = Object.freeze({
  white: '#ffffff', black: '#000000', red: '#ff0000', green: '#008000',
  blue: '#0000ff', gray: '#808080', grey: '#808080', silver: '#c0c0c0',
  transparent: '#00000000',
});

/** ⭐ Read a hexadecimal color. */
function parseHexColor(value: string): Rgb | null {
  const hex = value.slice(1);
  const expand = (part: string): number => parseInt(part.length === 1 ? part + part : part, 16);
  if (hex.length === 3 || hex.length === 4) {
    return {
      r: expand(hex[0] ?? '0'), g: expand(hex[1] ?? '0'), b: expand(hex[2] ?? '0'),
      a: hex.length === 4 ? expand(hex[3] ?? '0') / 255 : 1,
    };
  }
  if (hex.length === 6 || hex.length === 8) {
    return {
      r: expand(hex.slice(0, 2)), g: expand(hex.slice(2, 4)), b: expand(hex.slice(4, 6)),
      a: hex.length === 8 ? expand(hex.slice(6, 8)) / 255 : 1,
    };
  }
  return null;
}

/** ⭐ Read an `rgb()` or an `rgba()`. */
function parseRgbFunction(value: string): Rgb | null {
  const match = /^rgba?\(([^)]*)\)$/i.exec(value.trim());
  if (!match) return null;
  const parts = (match[1] ?? '').split(/[\s,/]+/).filter((part) => part !== '');
  if (parts.length < 3) return null;
  const channel = (raw: string): number => {
    const trimmed = raw.trim();
    if (trimmed.endsWith('%')) return (parseFloat(trimmed) / 100) * 255;
    return parseFloat(trimmed);
  };
  const alphaRaw = parts[3];
  let alpha = 1;
  if (alphaRaw !== undefined) {
    alpha = alphaRaw.endsWith('%') ? parseFloat(alphaRaw) / 100 : parseFloat(alphaRaw);
  }
  const r = channel(parts[0] ?? '0');
  const g = channel(parts[1] ?? '0');
  const b = channel(parts[2] ?? '0');
  if ([r, g, b].some((value) => !Number.isFinite(value))) return null;
  return { r, g, b, a: Number.isFinite(alpha) ? alpha : 1 };
}

/** ⭐ The result of the reading of a color. */
export type ColorResult =
  | { readonly ok: true; readonly rgb: Rgb }
  | { readonly ok: false; readonly reason: string };

/** ⭐ Read a color, with the variables of the stylesheet. */
export function readColor(
  value: string,
  lookup: (name: string) => string | null,
  depth = 0,
): ColorResult {
  const raw = value.trim().toLowerCase();
  if (raw === '') return { ok: false, reason: 'the value is empty' };
  if (depth > 6) return { ok: false, reason: 'the variable is circular' };
  if (raw.startsWith('var(')) {
    const match = /^var\(\s*(--[\w-]+)\s*(,([\s\S]*))?\)$/.exec(raw);
    if (!match) return { ok: false, reason: 'the variable has no name' };
    const name = match[1] ?? '';
    const fallback = match[3] ?? null;
    const resolved = lookup(name);
    if (resolved === null) {
      if (fallback !== null) return readColor(fallback, lookup, depth + 1);
      return { ok: false, reason: `the variable \`${name}\` is not defined in this file` };
    }
    return readColor(resolved, lookup, depth + 1);
  }
  if (raw.startsWith('#')) {
    const rgb = parseHexColor(raw);
    if (!rgb) return { ok: false, reason: 'the hexadecimal color cannot be read' };
    return { ok: true, rgb };
  }
  if (raw.startsWith('rgb')) {
    const rgb = parseRgbFunction(raw);
    if (!rgb) return { ok: false, reason: 'the color function cannot be read' };
    return { ok: true, rgb };
  }
  if (raw === 'currentcolor' || raw === 'inherit' || raw === 'initial' || raw === 'unset') {
    return { ok: false, reason: `the color is \`${raw}\` ⇒ it depends on the cascade` };
  }
  if (raw.startsWith('color-mix')) {
    return { ok: false, reason: 'the color is a `color-mix()` ⇒ the tool cannot mix it' };
  }
  const named = NAMED_COLORS[raw];
  if (named) {
    const rgb = parseHexColor(named);
    if (rgb) return { ok: true, rgb };
  }
  return { ok: false, reason: 'the color is not a value the tool can read' };
}

/** ⭐ The relative luminance of a color (the formula of the WCAG). */
export function luminanceOf(rgb: Rgb): number {
  const channel = (value: number): number => {
    const v = value / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
}

/** ⭐ The contrast ratio between two colors (the formula of the WCAG). */
export function contrastRatio(a: Rgb, b: Rgb): number {
  const one = luminanceOf(a);
  const two = luminanceOf(b);
  const light = Math.max(one, two);
  const dark = Math.min(one, two);
  return (light + 0.05) / (dark + 0.05);
}

/** ⭐ Put a translucent color on top of another one. */
function compositeOver(top: Rgb, bottom: Rgb): Rgb {
  if (top.a >= 1) return top;
  const mix = (a: number, b: number): number => a * top.a + b * (1 - top.a);
  return { r: mix(top.r, bottom.r), g: mix(top.g, bottom.g), b: mix(top.b, bottom.b), a: 1 };
}

// ------------------------------------------------------------ the selectors

/** ⭐ One compound selector (the tag and the classes of one element). */
interface Compound {
  tag: string | null;
  id: string | null;
  classes: string[];
  attrs: [string, string | null][];
}

/** ⭐ One part of a selector (the compounds of a descendant chain). */
interface SelectorPart {
  compounds: Compound[];
}

/** ⭐ Read the parts of a selector. */
export function parseSelector(selector: string): SelectorPart[] {
  const out: SelectorPart[] = [];
  for (const raw of selector.split(',')) {
    const part = raw.trim();
    if (part === '') continue;
    const compounds: Compound[] = [];
    for (const piece of part.split(/\s+/)) {
      if (piece === '') continue;
      const compound: Compound = { tag: null, id: null, classes: [], attrs: [] };
      let rest = piece;
      const tagMatch = /^([a-zA-Z][\w-]*)/.exec(rest);
      if (tagMatch) {
        compound.tag = (tagMatch[1] ?? '').toLowerCase();
        rest = rest.slice(tagMatch[0].length);
      }
      while (rest !== '') {
        if (rest.startsWith('#')) {
          const idMatch = /^#([\w-]+)/.exec(rest);
          if (!idMatch) break;
          compound.id = idMatch[1] ?? null;
          rest = rest.slice(idMatch[0].length);
          continue;
        }
        if (rest.startsWith('.')) {
          const clsMatch = /^\.([\w-]+)/.exec(rest);
          if (!clsMatch) break;
          compound.classes.push(clsMatch[1] ?? '');
          rest = rest.slice(clsMatch[0].length);
          continue;
        }
        if (rest.startsWith('[')) {
          const attrMatch = /^\[([\w-]+)(?:([~|^$*]?=)\s*"?'?([^"'\]]*)"?'?)?\]/.exec(rest);
          if (!attrMatch) break;
          compound.attrs.push([attrMatch[1] ?? '', attrMatch[3] === undefined ? null : attrMatch[3]]);
          rest = rest.slice(attrMatch[0].length);
          continue;
        }
        if (rest.startsWith(':')) {
          const pseudoMatch = /^::?([a-zA-Z-]+)/.exec(rest);
          if (!pseudoMatch) break;
          const name = (pseudoMatch[1] ?? '').toLowerCase();
          if (name === 'root') compound.tag = 'html';
          rest = rest.slice(pseudoMatch[0].length);
          continue;
        }
        rest = rest.slice(1);
      }
      compounds.push(compound);
    }
    if (compounds.length > 0) out.push({ compounds });
  }
  return out;
}

/** ⭐ Does the compound match the element? */
function compoundMatches(compound: Compound, node: HtmlNode): boolean {
  if (compound.tag && compound.tag !== node.name) return false;
  if (compound.id && node.attrs['id'] !== compound.id) return false;
  if (compound.classes.length > 0) {
    const classes = classesOf(node);
    for (const wanted of compound.classes) {
      if (!classes.includes(wanted)) return false;
    }
  }
  for (const [name, value] of compound.attrs) {
    const actual = node.attrs[name];
    if (actual === undefined) return false;
    if (value !== null && actual !== value) return false;
  }
  return true;
}

/** ⭐ Does the part of the selector match the element? */
function partMatches(part: SelectorPart, node: HtmlNode): boolean {
  const compounds = part.compounds;
  const last = compounds[compounds.length - 1];
  if (!last) return false;
  if (!compoundMatches(last, node)) return false;
  let ancestor = node.parent;
  for (let index = compounds.length - 2; index >= 0; index -= 1) {
    const compound = compounds[index];
    if (!compound) return false;
    let found = false;
    let current = ancestor;
    while (current) {
      if (compoundMatches(compound, current)) {
        found = true;
        ancestor = current.parent;
        break;
      }
      current = current.parent;
    }
    if (!found) return false;
  }
  return true;
}

/** ⭐ Does the selector match the element? */
export function selectorMatches(selector: string, node: HtmlNode): boolean {
  for (const part of parseSelector(selector)) {
    if (partMatches(part, node)) return true;
  }
  return false;
}

/** ⭐ The weight of a selector (the ids · the classes · the tags). */
function specificityOf(selector: string): number {
  let score = 0;
  for (const part of parseSelector(selector)) {
    let partScore = 0;
    for (const compound of part.compounds) {
      if (compound.id) partScore += 100;
      partScore += compound.classes.length * 10;
      partScore += compound.attrs.length * 10;
      if (compound.tag) partScore += 1;
    }
    score = Math.max(score, partScore);
  }
  return score;
}
// ------------------------------------------------------------ the contrast

/** ⭐ The variant of the stylesheet (the base or one media query). */
interface Variant {
  readonly media: string | null;
  readonly label: string;
}

/** ⭐ The background of an element (the color and the rule that gave it). */
interface BackgroundHit {
  readonly rgb: Rgb;
  readonly source: string;
}

/** ⭐ The result of the reading of the background of a rule. */
type OwnBackground =
  | { readonly kind: 'none' }
  | { readonly kind: 'solid'; readonly rgb: Rgb; readonly value: string }
  | { readonly kind: 'unresolved'; readonly reason: string };

/** ⭐ The value of a variable of the stylesheet, under one variant. */
export function lookupVariable(
  css: CssFile,
  name: string,
  media: string | null,
): string | null {
  const definitions = css.vars.get(name);
  if (!definitions || definitions.length === 0) return null;
  if (media !== null) {
    for (const definition of definitions) {
      if (definition.media === media) return definition.value;
    }
  }
  for (const definition of definitions) {
    if (definition.media === null) return definition.value;
  }
  return null;
}

/** ⭐ The background that a rule declares (the last declaration wins). */
function ownBackgroundOf(block: CssBlock, lookup: (name: string) => string | null): OwnBackground {
  let candidate: CssDecl | null = null;
  for (const decl of block.decls) {
    if (decl.prop === 'background-color') candidate = decl;
    else if (decl.prop === 'background') candidate = decl;
  }
  if (!candidate) return { kind: 'none' };
  const value = candidate.value.trim().toLowerCase();
  if (value === 'none' || value === 'transparent' || value === 'initial' || value === 'inherit') {
    return { kind: 'none' };
  }
  if (/gradient|url\(|image-set|conic/i.test(value)) {
    return { kind: 'unresolved', reason: 'the background is a gradient or an image' };
  }
  const color = readColor(candidate.value, lookup);
  if (!color.ok) return { kind: 'unresolved', reason: color.reason };
  return { kind: 'solid', rgb: color.rgb, value: candidate.value.trim() };
}

/** ⭐ Does the selector describe a state (⇒ it is not the resting look)? */
function isStateSelector(selector: string): boolean {
  return /:(hover|focus|focus-visible|focus-within|active|visited|target|checked|disabled)\b/i.test(selector);
}

/** ⭐ The background of an element (its own rule, then its ancestors). */
function backgroundOfElement(
  node: HtmlNode,
  blocks: readonly CssBlock[],
  media: string | null,
  lookup: (name: string) => string | null,
): BackgroundHit | null {
  let current: HtmlNode | null = node;
  while (current) {
    let winner: CssBlock | null = null;
    let winnerScore = -1;
    for (const block of blocks) {
      if (block.media !== null && block.media !== media) continue;
      if (isStateSelector(block.selector)) continue;
      if (ownBackgroundOf(block, lookup).kind === 'none') continue;
      if (!selectorMatches(block.selector, current)) continue;
      const score = specificityOf(block.selector);
      if (score >= winnerScore) {
        winner = block;
        winnerScore = score;
      }
    }
    if (winner) {
      const own = ownBackgroundOf(winner, lookup);
      if (own.kind === 'solid') return { rgb: own.rgb, source: winner.selector };
      if (own.kind === 'unresolved') {
        // ⭐ A translucent or a gradient background shows the parent ⇒ keep walking up.
        current = current.parent;
        continue;
      }
    }
    current = current.parent;
  }
  return null;
}

/** ⭐ The background of the page (the `body` or the `html`, then `--bg`). */
function pageBackgroundOf(
  css: CssFile,
  blocks: readonly CssBlock[],
  media: string | null,
  lookup: (name: string) => string | null,
): BackgroundHit {
  for (const block of blocks) {
    if (block.media !== null && block.media !== media) continue;
    if (!/^(html|body)\b/i.test(block.selector.trim())) continue;
    const own = ownBackgroundOf(block, lookup);
    if (own.kind === 'solid') return { rgb: own.rgb, source: block.selector };
  }
  for (const name of ['--bg', '--background', '--panel', '--card']) {
    const value = lookupVariable(css, name, media);
    if (value !== null) {
      const color = readColor(value, lookup);
      if (color.ok) return { rgb: color.rgb, source: `the variable \`${name}\`` };
    }
  }
  return { rgb: { r: 255, g: 255, b: 255, a: 1 }, source: 'the default white' };
}

/** ⭐ The ratio that the text of a rule needs (the size of the font). */
function requiredRatioOf(block: CssBlock): number {
  let size = 16;
  let weight = 400;
  for (const decl of block.decls) {
    if (decl.prop === 'font-size') {
      const match = /(-?[\d.]+)\s*(px|pt|em|rem|%)?/.exec(decl.value.trim());
      if (match) {
        const value = parseFloat(match[1] ?? '16');
        const unit = (match[2] ?? 'px').toLowerCase();
        if (unit === 'pt') size = value * 1.333;
        else if (unit === 'em' || unit === 'rem') size = value * 16;
        else if (unit === '%') size = (value / 100) * 16;
        else size = value;
      }
    }
    if (decl.prop === 'font-weight') {
      const match = /(\d+)|(bold|bolder)/i.exec(decl.value.trim());
      if (match) weight = match[1] ? parseInt(match[1], 10) : 700;
    }
  }
  if (size >= 24) return 3;
  if (size >= 18.66 && weight >= 700) return 3;
  return 4.5;
}

/** ⭐ The rules of a stylesheet that apply under one variant. */
function blocksOf(css: CssFile, media: string | null): CssBlock[] {
  return css.blocks.filter((block) => block.media === null || block.media === media);
}

/**
 * ⭐ The pairs of a stylesheet: the rules that declare a color, and the
 *   background that really sits behind them (the rule itself, then the
 *   document, then the page).
 */
export interface ContrastPair {
  readonly block: CssBlock;
  readonly fgValue: string;
  readonly fg: Rgb;
  readonly bg: BackgroundHit;
  readonly ratio: number;
  readonly required: number;
  readonly confidence: 'certain' | 'inherited';
  /** ⭐ The variant of the stylesheet that produced this pair. */
  readonly variant: string;
}

export interface ContrastResult {
  readonly pairs: readonly ContrastPair[];
  readonly unresolved: readonly { block: CssBlock; subject: string; reason: string }[];
}

/** ⭐ A node that the script builds (the tag and the classes). */
export function syntheticNode(tag: string, classes: readonly string[]): HtmlNode {
  return {
    kind: 'open', name: tag, attrs: classes.length > 0 ? { class: classes.join(' ') } : {},
    line: 0, start: 0, end: 0, selfClosing: true, parent: null, children: [], closeEnd: 0, ownText: '',
  };
}

/**
 * ⭐ Build the tree of the elements that the script builds, and hang them
 *   on the page: the list that the script fills becomes the parent of the
 *   rows that it writes.
 */
export function buildSyntheticTree(nodes: readonly JsNode[], doc: HtmlDocument): HtmlNode[] {
  const byName = new Map<string, HtmlNode>();
  for (const node of nodes) byName.set(node.name, syntheticNode(node.tag, node.classes));
  const roots: HtmlNode[] = [];
  for (const node of nodes) {
    const built = byName.get(node.name);
    if (!built) continue;
    let parent: HtmlNode | null = null;
    if (node.parentName) {
      parent = byName.get(node.parentName) ?? null;
      if (!parent && node.parentId) parent = elementById(doc, node.parentId);
    }
    built.parent = parent;
    if (parent) parent.children.push(built);
    else roots.push(built);
  }
  return roots;
}

/** ⭐ Measure the contrast of a stylesheet against a document. */
export function measureContrast(
  css: CssFile,
  docs: readonly HtmlDocument[],
  variants: readonly Variant[],
  extraElements: readonly HtmlNode[] = [],
): ContrastResult {
  const collected = new Map<string, ContrastPair>();
  const unresolved: { block: CssBlock; subject: string; reason: string }[] = [];
  const elements: HtmlNode[] = [];
  for (const doc of docs) {
    for (const node of doc.nodes) {
      if (node.kind !== 'open') continue;
      elements.push(node);
      // ⭐ The elements that the script hangs on the page are here too.
      elements.push(...descendantsOf(node));
    }
  }
  elements.push(...extraElements);
  const add = (pair: ContrastPair, blockIndex: number): void => {
    const key = `${blockIndex}|${pair.fg.r},${pair.fg.g},${pair.fg.b}|${pair.bg.rgb.r},${pair.bg.rgb.g},${pair.bg.rgb.b}|${pair.required}`;
    if (collected.has(key)) return;
    collected.set(key, pair);
  };
  for (const variant of variants) {
    const lookup = (name: string): string | null => lookupVariable(css, name, variant.media);
    const blocks = blocksOf(css, variant.media);
    for (const [blockIndex, block] of css.blocks.entries()) {
      if (block.media !== null && block.media !== variant.media) continue;
      let colorDecl: CssDecl | null = null;
      for (const decl of block.decls) {
        if (decl.prop === 'color') colorDecl = decl;
      }
      if (!colorDecl) continue;
      const fgColor = readColor(colorDecl.value, lookup);
      if (!fgColor.ok) {
        unresolved.push({
          block,
          subject: `${block.selector} { color: ${colorDecl.value} }`,
          reason: fgColor.reason,
        });
        continue;
      }
      const required = requiredRatioOf(block);
      const own = ownBackgroundOf(block, lookup);
      if (own.kind === 'unresolved') {
        unresolved.push({
          block,
          subject: `${block.selector} { color: ${colorDecl.value} }`,
          reason: `the background of the rule cannot be read (${own.reason})`,
        });
        continue;
      }
      if (own.kind === 'solid') {
        const page = pageBackgroundOf(css, blocks, variant.media, lookup);
        const bg = own.rgb.a >= 1 ? own.rgb : compositeOver(own.rgb, page.rgb);
        const fg = fgColor.rgb.a >= 1 ? fgColor.rgb : compositeOver(fgColor.rgb, bg);
        add({
          block,
          fgValue: colorDecl.value.trim(),
          fg,
          bg: { rgb: bg, source: 'the rule itself' },
          ratio: contrastRatio(fg, bg),
          required,
          confidence: 'certain',
          variant: variant.label,
        }, blockIndex);
        continue;
      }
      // ⭐ No background in the rule ⇒ the document decides where the text sits.
      const matches = elements.filter((node) => selectorMatches(block.selector, node));
      const hits = new Map<string, BackgroundHit>();
      for (const node of matches) {
        const hit = backgroundOfElement(node, blocks, variant.media, lookup);
        if (hit) hits.set(`${hit.source}|${hit.rgb.r},${hit.rgb.g},${hit.rgb.b}`, hit);
      }
      if (hits.size === 0) {
        // ⭐ The pair cannot be computed ⇒ it is reported, not guessed.
        unresolved.push({
          block,
          subject: `${block.selector} { color: ${colorDecl.value} }`,
          reason: matches.length === 0
            ? 'the rule matches no element of the document ⇒ the background behind the text is unknown'
            : 'no rule gives the elements that match the rule a background ⇒ the background behind the text is unknown',
        });
        continue;
      }
      const page = pageBackgroundOf(css, blocks, variant.media, lookup);
      for (const hit of hits.values()) {
        const bg = hit.rgb.a >= 1 ? hit.rgb : compositeOver(hit.rgb, page.rgb);
        const fg = fgColor.rgb.a >= 1 ? fgColor.rgb : compositeOver(fgColor.rgb, bg);
        add({
          block,
          fgValue: colorDecl.value.trim(),
          fg,
          bg: { rgb: bg, source: `${hit.source} (the element that matches the rule)` },
          ratio: contrastRatio(fg, bg),
          required,
          confidence: 'inherited',
          variant: variant.label,
        }, blockIndex);
      }
    }
  }
  return { pairs: [...collected.values()], unresolved };
}

// ------------------------------------------------------------ the focus rules

/** ⭐ Does the stylesheet declare a state of focus? */
export function hasFocusRule(css: CssFile): boolean {
  return css.blocks.some((block) => /:focus(-visible)?\b/i.test(block.selector));
}

/** ⭐ The rules that remove the outline of the focus. */
export function outlineNoneRules(css: CssFile): CssBlock[] {
  const out: CssBlock[] = [];
  for (const block of css.blocks) {
    for (const decl of block.decls) {
      if (decl.prop !== 'outline') continue;
      const value = decl.value.trim().toLowerCase();
      if (value === 'none' || value === '0' || value === '0px' || value === '0 0') {
        out.push(block);
        break;
      }
    }
  }
  return out;
}

/** ⭐ Does the rule replace the outline with another sign of focus? */
export function hasFocusReplacement(block: CssBlock): boolean {
  let replaced = false;
  for (const decl of block.decls) {
    if (decl.prop === 'outline') {
      const value = decl.value.trim().toLowerCase();
      if (value !== 'none' && value !== '0' && value !== '0px') replaced = true;
    }
    if (decl.prop === 'box-shadow' && decl.value.trim().toLowerCase() !== 'none') replaced = true;
    if (decl.prop === 'border' || decl.prop === 'border-color' || decl.prop === 'border-width') replaced = true;
    if (decl.prop === 'background' || decl.prop === 'background-color') replaced = true;
    if (decl.prop === 'text-decoration' || decl.prop === 'text-decoration-line') replaced = true;
  }
  return replaced;
}
// ------------------------------------------------------------ the JS analysis

/** ⭐ One place where the script writes text into an element. */
export interface JsSink {
  readonly id: string;
  readonly file: string;
  readonly line: number;
  readonly how: string;
}

/** ⭐ What the script says about the dialogs, the focus and the content. */
export interface JsAnalysis {
  readonly sinks: readonly JsSink[];
  readonly htmlFragments: readonly { file: string; line: number; text: string }[];
  readonly cssFragments: readonly { file: string; line: number; text: string }[];
  /** ⭐ Does the script close a dialog with the Escape key? */
  readonly handlesEscape: boolean;
  /** ⭐ Does the script trap the focus inside a dialog? */
  readonly trapsFocus: boolean;
  /** ⭐ How the script opens the dialogs. */
  readonly dialogOpenings: readonly { file: string; line: number; kind: string }[];
  /** ⭐ The elements that the script builds (the tag, the classes, the parent). */
  readonly syntheticNodes: readonly JsNode[];
}

/** ⭐ One element that the script builds (and where it hangs). */
export interface JsNode {
  /** ⭐ The name of the variable that holds the element. */
  readonly name: string;
  /** ⭐ The tag of the element. */
  readonly tag: string;
  /** ⭐ The classes of the element. */
  readonly classes: string[];
  /** ⭐ The variable that holds the parent of the element. */
  readonly parentName: string | null;
  /** ⭐ The id of the element of the page that holds it. */
  readonly parentId: string | null;
}

/** ⭐ One string of the source (and the place it starts). */
interface Literal {
  readonly text: string;
  readonly line: number;
}

/** ⭐ Escape the characters of a name for the regular expressions. */
function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** ⭐ Read every string of the source (and skip the comments and the regexes). */
export function scanLiterals(source: string): Literal[] {
  const out: Literal[] = [];
  const lineStarts = lineStartsOf(source);
  let i = 0;
  let previous = '';
  while (i < source.length) {
    const ch = source[i] ?? '';
    if (ch === '/' && source[i + 1] === '/') {
      const close = source.indexOf('\n', i);
      i = close < 0 ? source.length : close;
      continue;
    }
    if (ch === '/' && source[i + 1] === '*') {
      const close = source.indexOf('*/', i + 2);
      i = close < 0 ? source.length : close + 2;
      continue;
    }
    if (ch === '/' && /[(,=:[!&|?{};+\-*<>]/.test(previous)) {
      // ⭐ A regular expression (not a division) ⇒ it is skipped as a whole.
      let j = i + 1;
      let inClass = false;
      while (j < source.length) {
        const c = source[j] ?? '';
        if (c === '\\') {
          j += 2;
          continue;
        }
        if (c === '[') inClass = true;
        else if (c === ']') inClass = false;
        else if (c === '/' && !inClass) break;
        else if (c === '\n') break;
        j += 1;
      }
      i = j + 1;
      previous = '/';
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch;
      let j = i + 1;
      let text = '';
      while (j < source.length) {
        const c = source[j] ?? '';
        if (c === '\\') {
          text += source[j + 1] ?? '';
          j += 2;
          continue;
        }
        if (c === quote) break;
        if (quote === '`' && c === '$' && source[j + 1] === '{') {
          let depth = 1;
          j += 2;
          while (j < source.length && depth > 0) {
            const inner = source[j] ?? '';
            if (inner === '{') depth += 1;
            else if (inner === '}') depth -= 1;
            j += 1;
          }
          // ⭐ The interpolation stands for content ⇒ it is a word, not an empty hole.
          text += 'x';
          continue;
        }
        text += c;
        j += 1;
      }
      out.push({ text, line: lineOf(lineStarts, i) });
      i = j + 1;
      previous = quote;
      continue;
    }
    if (!/\s/.test(ch)) previous = ch;
    i += 1;
  }
  return out;
}

/** ⭐ The id of an element that an expression reaches. */
function idInExpression(expression: string): string | null {
  const patterns = [
    /\$\(\s*['"]#?([\w-]+)['"]\s*\)/,
    /getElementById\(\s*['"]#?([\w-]+)['"]\s*\)/,
    /querySelector(?:All)?\(\s*['"]#([\w-]+)['"]\s*\)/,
  ];
  for (const pattern of patterns) {
    const match = pattern.exec(expression);
    if (match) return match[1] ?? null;
  }
  return null;
}

/** ⭐ The body of a function (the text between the braces). */
function bodyAfter(source: string, braceIndex: number): string {
  let depth = 0;
  let i = braceIndex;
  while (i < source.length) {
    const ch = source[i];
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(braceIndex + 1, i);
    }
    i += 1;
  }
  return source.slice(braceIndex + 1);
}

/** ⭐ Read what the script does: the writes, the fragments, the dialogs. */
export function analyzeScript(source: string, file: string): JsAnalysis {
  const lineStarts = lineStartsOf(source);
  const sinks: JsSink[] = [];
  const seen = new Set<string>();
  const pushSink = (id: string, index: number, how: string): void => {
    if (id === '') return;
    const key = `${id}|${index}`;
    if (seen.has(key)) return;
    seen.add(key);
    sinks.push({ id, file, line: lineOf(lineStarts, index), how });
  };
  // ① the direct writes: `$('id').textContent = …`
  const direct = [
    /\$\(\s*['"]#?([\w-]+)['"]\s*\)\s*\.\s*(textContent|innerHTML|innerText)\s*=(?!=)/g,
    /getElementById\(\s*['"]#?([\w-]+)['"]\s*\)\s*\.\s*(textContent|innerHTML|innerText)\s*=(?!=)/g,
    /querySelector(?:All)?\(\s*['"]#([\w-]+)['"]\s*\)\s*\.\s*(textContent|innerHTML|innerText)\s*=(?!=)/g,
  ];
  for (const pattern of direct) {
    let match = pattern.exec(source);
    while (match !== null) {
      pushSink(match[1] ?? '', match.index, `.${match[2]}`);
      match = pattern.exec(source);
    }
  }
  // ② the aliases: `const notice = $('login-notice'); … notice.textContent = …`
  const aliasPattern = /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*([^;\n]{0,240});/g;
  const aliases = new Map<string, string>();
  let aliasMatch = aliasPattern.exec(source);
  while (aliasMatch !== null) {
    const id = idInExpression(aliasMatch[2] ?? '');
    if (id !== null) aliases.set(aliasMatch[1] ?? '', id);
    aliasMatch = aliasPattern.exec(source);
  }
  for (const [name, id] of aliases) {
    const write = new RegExp(`\\b${escapeRegExp(name)}\\s*\\.\\s*(textContent|innerHTML|innerText)\\s*=(?!=)`).exec(source);
    if (write) pushSink(id, write.index, `.${write[1]} (through \`${name}\`)`);
  }
  // ③ the helper functions: `function log(target, …) { node.textContent = … }`
  const functionPattern = /(?:function\s+([A-Za-z_$][\w$]*)\s*\(([^)]*)\)|(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:function\s*)?\(([^)]*)\)\s*(?:=>\s*)?\{)/g;
  let functionMatch = functionPattern.exec(source);
  const helperNames = new Set<string>();
  while (functionMatch !== null) {
    const name = functionMatch[1] ?? functionMatch[3] ?? '';
    const params = (functionMatch[2] ?? functionMatch[4] ?? '').split(',').map((part) => part.trim().split(/\s*=\s*/)[0] ?? '').filter((part) => part !== '');
    const braceIndex = source.indexOf('{', functionMatch.index + functionMatch[0].length - 1);
    if (name !== '' && params[0] && braceIndex >= 0) {
      const body = bodyAfter(source, braceIndex);
      const bodyAlias = /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*([^;\n]{0,240});/g;
      let bodyMatch = bodyAlias.exec(body);
      let writes = false;
      while (bodyMatch !== null) {
        const alias = bodyMatch[1] ?? '';
        const right = bodyMatch[2] ?? '';
        if (right.includes(params[0] ?? '\u0000')) {
          const write = new RegExp(`\\b${escapeRegExp(alias)}\\s*\\.\\s*(textContent|innerHTML|innerText)\\s*=(?!=)`).test(body);
          if (write) writes = true;
        }
        bodyMatch = bodyAlias.exec(body);
      }
      if (writes) helperNames.add(name);
    }
    functionMatch = functionPattern.exec(source);
  }
  for (const name of helperNames) {
    const callPattern = new RegExp(`\\b${escapeRegExp(name)}\\s*\\(\\s*['"]([\\w-]+)['"]`, 'g');
    let call = callPattern.exec(source);
    while (call !== null) {
      pushSink(call[1] ?? '', call.index, `the helper \`${name}()\``);
      call = callPattern.exec(source);
    }
  }
  // ④ the fragments: the HTML and the CSS that the script builds.
  const htmlFragments: { file: string; line: number; text: string }[] = [];
  const cssFragments: { file: string; line: number; text: string }[] = [];
  for (const literal of scanLiterals(source)) {
    if (literal.text.length < 4) continue;
    if (/<[a-zA-Z/][^<>]*>/.test(literal.text)) {
      htmlFragments.push({ file, line: literal.line, text: literal.text });
      continue;
    }
    if (/[^{}]+\{[^{}]*:[^{}]*\}/.test(literal.text) && /[a-zA-Z.#][^{}]*\{/.test(literal.text)) {
      cssFragments.push({ file, line: literal.line, text: literal.text });
    }
  }
  // ⑤ the dialogs and the focus.
  const handlesEscape = /Escape/.test(source) && /(keydown|keyup|keypress)/i.test(source);
  const trapsFocus = /focusin/.test(source) || (/\bTab\b/.test(source) && /(keydown)/i.test(source));
  const dialogOpenings: { file: string; line: number; kind: string }[] = [];
  const openingPattern = /\.showModal\s*\(|\.show\s*\(|\.setAttribute\(\s*['"]open['"]/g;
  let opening = openingPattern.exec(source);
  while (opening !== null) {
    const kind = opening[0].includes('showModal')
      ? 'showModal()'
      : opening[0].includes('.show')
        ? 'show()'
        : 'the attribute `open`';
    dialogOpenings.push({ file, line: lineOf(lineStarts, opening.index), kind });
    opening = openingPattern.exec(source);
  }
  // ⑥ The elements that the script builds ⇒ the rules that style them.
  const tags = new Map<string, string>();
  const createPattern = /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*document\.createElement\(\s*['"]([a-zA-Z][\w-]*)['"]\s*\)/g;
  let create = createPattern.exec(source);
  while (create !== null) {
    tags.set(create[1] ?? '', create[2] ?? 'div');
    create = createPattern.exec(source);
  }
  const classesOf = new Map<string, string[]>();
  const classPatterns = [
    /([A-Za-z_$][\w$]*)\s*\.\s*className\s*=\s*['"]([^'"]*)['"]/g,
    /([A-Za-z_$][\w$]*)\s*\.\s*classList\s*\.\s*add\(\s*['"]([^'"]*)['"]\s*\)/g,
    /([A-Za-z_$][\w$]*)\s*\.\s*setAttribute\(\s*['"]class['"]\s*,\s*['"]([^'"]*)['"]\s*\)/g,
  ];
  for (const pattern of classPatterns) {
    let hit = pattern.exec(source);
    while (hit !== null) {
      const name = hit[1] ?? '';
      // ⭐ Only the literal part of the class counts (the rest is a variable).
      const literal = (hit[2] ?? '').split('+')[0] ?? '';
      const classes = literal.split(/\s+/).filter((value) => value !== '' && !value.includes('${'));
      if (classes.length > 0) {
        const list = classesOf.get(name) ?? [];
        for (const value of classes) {
          if (!list.includes(value)) list.push(value);
        }
        classesOf.set(name, list);
      }
      hit = pattern.exec(source);
    }
  }
  // ⭐ Where each element hangs: the container that the page gives, or another element.
  const containers = new Map<string, string>();
  const containerPattern = /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:\$\(\s*['"]([\w-]+)['"]\s*\)|document\.getElementById\(\s*['"]([\w-]+)['"]\s*\))/g;
  let containerMatch = containerPattern.exec(source);
  while (containerMatch !== null) {
    containers.set(containerMatch[1] ?? '', containerMatch[2] ?? containerMatch[3] ?? '');
    containerMatch = containerPattern.exec(source);
  }
  const parents = new Map<string, string>();
  const appendPattern = /([A-Za-z_$][\w$]*)\s*\.\s*(?:appendChild|append|prepend|insertBefore)\(\s*([A-Za-z_$][\w$]*)/g;
  let appendMatch = appendPattern.exec(source);
  while (appendMatch !== null) {
    parents.set(appendMatch[2] ?? '', appendMatch[1] ?? '');
    appendMatch = appendPattern.exec(source);
  }
  const names = new Set<string>([...tags.keys(), ...classesOf.keys(), ...parents.keys()]);
  const syntheticNodes: JsNode[] = [];
  for (const name of names) {
    const classes = classesOf.get(name) ?? [];
    if (classes.length === 0 && !parents.has(name)) continue;
    const parentName = parents.get(name) ?? null;
    syntheticNodes.push({
      name,
      tag: tags.get(name) ?? 'div',
      classes,
      parentName,
      parentId: parentName ? (containers.get(parentName) ?? null) : null,
    });
  }
  return {
    sinks, htmlFragments, cssFragments, handlesEscape, trapsFocus, dialogOpenings, syntheticNodes,
  };
}
// ------------------------------------------------------------ the HTML rules

/** ⭐ The names that mark an element as a status that the user must hear. */
const STATUS_VOCABULARY: RegExp =
  /(^|[\s_-])(toast|status|notice|notification|banner|live|alert|message|out|output|log)([\s_-]|$)/i;

/** ⭐ The names that mark an element as an error box. */
const ERROR_VOCABULARY: RegExp = /(^|[\s_-])(error|errors|err|invalid)([\s_-]|$)/i;

/** ⭐ The roles that announce a change without a focus. */
const LIVE_ROLES: ReadonlySet<string> = new Set(['status', 'alert', 'log', 'timer', 'marquee', 'statusbar']);

/** ⭐ The options of the audit of a page. */
export interface HtmlAuditOptions {
  /** ⭐ Is this file a whole page (and not a fragment that a script builds)? */
  readonly page: boolean;
  /** ⭐ The script of the page (the analysis of the JS file that it loads). */
  readonly script: { readonly file: string; readonly analysis: JsAnalysis } | null;
}

/** ⭐ The result of the audit of a page. */
export interface HtmlAuditResult {
  readonly findings: A11yV2Finding[];
  readonly unresolved: A11yV2Unresolved[];
}

/** ⭐ The ancestors of an element (the closest first). */
function ancestorsOf(node: HtmlNode): HtmlNode[] {
  const out: HtmlNode[] = [];
  let current = node.parent;
  while (current) {
    out.push(current);
    current = current.parent;
  }
  return out;
}

/** ⭐ The descendants of an element (the document order). */
function descendantsOf(node: HtmlNode): HtmlNode[] {
  const out: HtmlNode[] = [];
  const walk = (current: HtmlNode): void => {
    for (const child of current.children) {
      out.push(child);
      walk(child);
    }
  };
  walk(node);
  return out;
}

/** ⭐ Is the node inside the container? */
function isInside(node: HtmlNode, container: HtmlNode): boolean {
  let current: HtmlNode | null = node.parent;
  while (current) {
    if (current === container) return true;
    current = current.parent;
  }
  return false;
}

/** ⭐ The heading level of an element. */
function headingLevelOf(node: HtmlNode): number {
  const match = /^h([1-6])$/.exec(node.name);
  if (match) return Number(match[1] ?? '1');
  const aria = node.attrs['aria-level'];
  const parsed = aria ? Number(aria) : NaN;
  return Number.isFinite(parsed) && parsed >= 1 && parsed <= 6 ? parsed : 0;
}

/** ⭐ Is the element a form control that needs a name? */
function isFormControl(node: HtmlNode): boolean {
  if (node.name === 'select' || node.name === 'textarea') return true;
  if (node.name !== 'input') return false;
  const type = (node.attrs['type'] ?? 'text').toLowerCase();
  return !['hidden', 'submit', 'button', 'reset', 'image'].includes(type);
}

/** ⭐ Is the element a control that the user can press? */
function isPressable(node: HtmlNode): boolean {
  if (node.name === 'button') return true;
  if (node.name === 'a' && node.attrs['href'] !== undefined) return true;
  if (node.attrs['role'] === 'button') return true;
  if (node.name === 'input') {
    const type = (node.attrs['type'] ?? 'text').toLowerCase();
    return type === 'button' || type === 'submit' || type === 'reset';
  }
  return false;
}

/** ⭐ Does the element hold an icon? */
function isIconish(node: HtmlNode): boolean {
  if (['svg', 'i', 'use', 'path', 'img'].includes(node.name)) return true;
  const classes = classesOf(node).join(' ');
  return /(^|[\s_-])(icon|ico|glyph|symbol)([\s_-]|$)/i.test(classes);
}

/** ⭐ Is the text a symbol (and not a word)? */
function isSymbolOnly(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed === '') return false;
  if ([...trimmed].length > 2) return false;
  return !/[A-Za-z0-9\u0600-\u06FF]/.test(trimmed);
}

/** ⭐ The text of a control, without the icons. */
function controlTextOf(doc: HtmlDocument, node: HtmlNode): string {
  let out = visibleTextOf(node.ownText);
  for (const child of node.children) {
    if (isIconish(child)) continue;
    out += ` ${textOf(doc, child)}`;
  }
  return out.trim();
}

/** ⭐ Does the element announce a change by itself? */
function hasLiveSemantics(node: HtmlNode): boolean {
  const role = (node.attrs['role'] ?? '').toLowerCase();
  if (LIVE_ROLES.has(role)) return true;
  const live = (node.attrs['aria-live'] ?? '').toLowerCase();
  if (live !== '' && live !== 'off') return true;
  return false;
}

/** ⭐ Does the name of the element mark it as an error box? */
function isErrorElement(node: HtmlNode): boolean {
  const id = node.attrs['id'] ?? '';
  if (ERROR_VOCABULARY.test(id)) return true;
  return classesOf(node).some((name) => ERROR_VOCABULARY.test(name));
}

/** ⭐ The label of a control (the text of the label that names it). */
function labelTextOf(
  doc: HtmlDocument,
  control: HtmlNode,
  labelFor: ReadonlyMap<string, HtmlNode>,
): string {
  for (const ancestor of ancestorsOf(control)) {
    if (ancestor.name === 'label') return textOf(doc, ancestor);
  }
  const id = control.attrs['id'];
  if (id) {
    const label = labelFor.get(id);
    if (label) return textOf(doc, label);
  }
  return '';
}

/** ⭐ The name of a control (and the way it gets it). */
function accessibleNameOf(
  doc: HtmlDocument,
  control: HtmlNode,
  labelFor: ReadonlyMap<string, HtmlNode>,
): { ok: boolean; how: string } {
  const ariaLabel = (control.attrs['aria-label'] ?? '').trim();
  if (ariaLabel !== '') return { ok: true, how: '`aria-label`' };
  const labelledBy = (control.attrs['aria-labelledby'] ?? '').trim();
  if (labelledBy !== '') {
    const found = labelledBy.split(/\s+/).some((id) => elementById(doc, id) !== null);
    return found
      ? { ok: true, how: '`aria-labelledby`' }
      : { ok: false, how: '`aria-labelledby` points at an id that does not exist' };
  }
  const title = (control.attrs['title'] ?? '').trim();
  if (title !== '') return { ok: true, how: '`title`' };
  const id = control.attrs['id'];
  if (id && labelFor.has(id)) return { ok: true, how: '`<label for>`' };
  for (const ancestor of ancestorsOf(control)) {
    if (ancestor.name === 'label') return { ok: true, how: 'the wrapping `<label>`' };
  }
  return {
    ok: false,
    how: 'no `aria-label`, no `aria-labelledby`, no `<label for>` and no wrapping `<label`',
  };
}

/** ⭐ The container of a field (the label, the `.field`, or the parent). */
function fieldContainerOf(control: HtmlNode): HtmlNode | null {
  for (const ancestor of ancestorsOf(control)) {
    if (ancestor.name === 'label') return ancestor;
    if (classesOf(ancestor).some((name) => /field/i.test(name))) return ancestor;
  }
  return control.parent;
}

/** ⭐ The letters of the two scripts in the text of the page. */
function scriptCountsOf(doc: HtmlDocument): { readonly arabic: number; readonly latin: number } {
  const arabic = (doc.visibleText.match(/[\u0600-\u06FF]/g) ?? []).length;
  const latin = (doc.visibleText.match(/[A-Za-z]/g) ?? []).length;
  return { arabic, latin };
}

/** ⭐ The language of the text does not match the language that is declared. */
function languageMismatch(doc: HtmlDocument): boolean {
  const { arabic, latin } = scriptCountsOf(doc);
  return latin > 20 && latin > arabic * 2;
}

/**
 * ⭐ The text of the page is Arabic ⇒ a page that declares another
 *   language makes the screen reader read Arabic with a foreign voice.
 *   ⭐ This is the MIRROR of `languageMismatch` ⇒ the same threshold
 *   ⭐ and the same two scripts ⇒ the two rules are the two faces of
 *   ⭐ ONE truth ⇒ and neither of them accuses a page that tells the
 *   ⭐ truth about itself.
 */
export function arabicContentMismatch(doc: HtmlDocument): boolean {
  const { arabic, latin } = scriptCountsOf(doc);
  return arabic > 20 && arabic > latin * 2;
}

/**
 * ⭐ The audit of one page (or of one fragment that a script builds).
 *   Every finding carries the file, the line and the rule that fired.
 */
export function auditHtml(
  source: string,
  file: string,
  options: HtmlAuditOptions,
): HtmlAuditResult {
  const findings: A11yV2Finding[] = [];
  const unresolved: A11yV2Unresolved[] = [];
  let doc: HtmlDocument;
  try {
    doc = parseHtml(source);
  } catch (error) {
    findings.push({
      severity: 'medium',
      rule: 'page-unparsed',
      file,
      line: 1,
      message: `the page cannot be parsed (${(error as Error).message}) ⇒ it was not checked at all`,
      element: '<page>',
      evidence: '',
    });
    return { findings, unresolved };
  }
  const elements = elementsOf(doc);
  const push = (
    severity: A11ySeverity,
    rule: string,
    line: number,
    message: string,
    element: string,
    evidence = '',
  ): void => {
    findings.push({ severity, rule, file, line, message, element, evidence });
  };

  // ── the page itself: the language, the direction, the landmarks
  if (options.page) {
    const html = doc.root;
    if (!html) {
      push(
        'medium',
        'page-unparsed',
        1,
        'the file has no `<html>` ⇒ it cannot be parsed as a page ⇒ it was not checked at all',
        '<page>',
      );
      return { findings, unresolved };
    }
    const lang = html.attrs['lang'];
    if (lang === undefined) {
      push('high', 'html-missing-lang', html.line, 'the page has no `lang` ⇒ a screen reader cannot choose the voice of the content', '<html>');
    } else if (lang.trim().toLowerCase() !== 'ar' && arabicContentMismatch(doc)) {
      // ⭐⭐⭐ wave9/w9-2 — the rule asks the CONTENT before it reports.
      // ⭐⭐⭐ WHY: the old rule asked only for `lang="ar"` ⇒ it accused
      // ⭐⭐⭐ a page that declares `lang="en"` and writes in English ⇒
      // ⭐⭐⭐ and that page says the truth to the screen reader (WCAG
      // ⭐⭐⭐ 3.1.1) ⇒ and a rule that accuses a truthful page teaches
      // ⭐⭐⭐ the team to ignore it ⇒ BUT a page that declares
      // ⭐⭐⭐ `lang="en"` and writes in ARABIC is a real defect ⇒ and it
      // ⭐⭐⭐ is still reported ⇒ the rule got sharper, not weaker.
      push('medium', 'html-lang-not-arabic', html.line, `the page declares \`lang="${lang}"\` but its text is Arabic ⇒ the screen reader reads Arabic text with a foreign voice`, '<html>');
    }
    const dir = html.attrs['dir'];
    if (dir === undefined) {
      push('medium', 'html-missing-dir', html.line, 'the page has no `dir` ⇒ the direction of the text is not declared', '<html>');
    } else if (dir.trim().toLowerCase() !== 'rtl') {
      push('medium', 'html-dir-not-rtl', html.line, `the page declares \`dir="${dir}"\` ⇒ the product reads from the right`, '<html>');
    }
    if (lang !== undefined && lang.trim().toLowerCase() === 'ar' && languageMismatch(doc)) {
      push(
        'medium',
        'html-lang-content-mismatch',
        html.line,
        'the page declares `lang="ar"` but its text is Latin ⇒ the screen reader reads it with an Arabic voice',
        '<html>',
      );
    }
    const mains = elements.filter((node) => node.name === 'main' || node.attrs['role'] === 'main');
    const bodyNode = elements.find((node) => node.name === 'body');
    if (mains.length === 0) {
      push('high', 'missing-main', bodyNode?.line ?? 1, 'the page has no `<main>` ⇒ the keyboard and the screen reader have no landmark of the content', '<page>');
    } else if (mains.length > 1) {
      push('high', 'multiple-main', mains[1]!.line, `the page has ${mains.length} landmarks of the content ⇒ the second one is announced as «main» too`, '<main>');
    }
    const h1s = elements.filter((node) => headingLevelOf(node) === 1);
    if (h1s.length === 0) {
      push('high', 'missing-h1', bodyNode?.line ?? 1, 'the page has no `<h1>` ⇒ the screen reader has no title of the page', '<page>');
    } else if (h1s.length > 1) {
      push('medium', 'multiple-h1', h1s[1]!.line, `the page has ${h1s.length} titles of level 1 ⇒ the second one is announced as the title too`, '<h1>');
    }
    let previousLevel = 0;
    for (const heading of elements) {
      const level = headingLevelOf(heading);
      if (level === 0) continue;
      if (level > previousLevel + 1) {
        push(
          'medium',
          'heading-order-skip',
          heading.line,
          `the heading jumps from the level ${previousLevel === 0 ? 'none' : previousLevel} to the level ${level} ⇒ the outline of the page is broken`,
          `<h${level}>`,
        );
      }
      previousLevel = level;
    }
  }

  // ── the identifiers
  const seenIds = new Map<string, number>();
  for (const node of elements) {
    const id = node.attrs['id'];
    if (!id) continue;
    const first = seenIds.get(id);
    if (first === undefined) {
      seenIds.set(id, node.line);
      continue;
    }
    push('medium', 'duplicate-id', node.line, `the id \`${id}\` is used twice (the first one is on the line ${first}) ⇒ a label may point at the wrong element`, `#${id}`);
  }

  // ── the labels
  const labelFor = new Map<string, HtmlNode>();
  for (const node of elements) {
    if (node.name !== 'label') continue;
    const target = node.attrs['for'];
    if (!target) continue;
    labelFor.set(target, node);
    if (elementById(doc, target) === null) {
      push('medium', 'label-for-without-target', node.line, `the label points at \`#${target}\` and no element carries this id ⇒ the label names nothing`, `<label for="${target}">`);
    }
  }

  // ── the images
  for (const node of elements) {
    if (node.name !== 'img') continue;
    if (node.attrs['alt'] === undefined) {
      push('high', 'img-missing-alt', node.line, 'the image has no `alt` ⇒ a screen reader has nothing to announce', '<img>');
    }
  }

  // ── the controls
  const errorElements = elements.filter((node) => isErrorElement(node));
  for (const node of elements) {
    if (!isFormControl(node)) continue;
    const name = accessibleNameOf(doc, node, labelFor);
    if (!name.ok) {
      push('high', 'control-missing-label', node.line, `the field has no accessible name (${name.how}) ⇒ the screen reader announces it without a name`, `<${node.name}${node.attrs['id'] ? ` #${node.attrs['id']}` : ''}>`);
    }
    const labelText = labelTextOf(doc, node, labelFor);
    const marked = /(\*|مطلوب|إلزامي|required)/i.test(labelText);
    const announced = node.attrs['required'] !== undefined
      || (node.attrs['aria-required'] ?? '').toLowerCase() === 'true';
    if (marked && !announced) {
      push('medium', 'required-not-announced', node.line, 'the label of the field says that it is required but the field has no `required` ⇒ a screen reader does not say it', `<${node.name}${node.attrs['id'] ? ` #${node.attrs['id']}` : ''}>`);
    }
    const container = fieldContainerOf(node);
    const nearby = container
      ? errorElements.filter((error) => error !== node && isInside(error, container))
      : [];
    const described = (node.attrs['aria-describedby'] ?? '').split(/\s+/).filter((value) => value !== '');
    const errorMessage = node.attrs['aria-errormessage'];
    const invalid = (node.attrs['aria-invalid'] ?? '').toLowerCase() === 'true';
    if (nearby.length > 0) {
      const linked = nearby.some((error) => {
        const id = error.attrs['id'];
        if (!id) return false;
        return described.includes(id) || errorMessage === id;
      });
      if (!linked) {
        push('high', 'error-not-associated-with-field', node.line, 'the error of the field sits beside it but no `aria-describedby` points at it ⇒ the screen reader does not read the error with the field', `<${node.name}${node.attrs['id'] ? ` #${node.attrs['id']}` : ''}>`);
      }
    } else if (invalid && described.length === 0 && !errorMessage) {
      push('high', 'error-not-associated-with-field', node.line, 'the field is `aria-invalid` but nothing describes it ⇒ the screen reader does not read the error', `<${node.name}${node.attrs['id'] ? ` #${node.attrs['id']}` : ''}>`);
    }
  }

  // ── the error boxes
  const sinks = options.script?.analysis.sinks ?? [];
  for (const node of elements) {
    if (!isErrorElement(node)) continue;
    // ⭐ The text inside the box is not a box ⇒ the outer one is the defect.
    if (ancestorsOf(node).some((ancestor) => isErrorElement(ancestor))) continue;
    if (hasLiveSemantics(node)) continue;
    const id = node.attrs['id'];
    const sink = id ? sinks.find((entry) => entry.id === id) : undefined;
    const hidden = node.attrs['hidden'] !== undefined;
    if (!sink && !hidden) continue;
    push(
      'medium',
      'error-box-not-live',
      node.line,
      'the error box is shown later and it has no `role="alert"` ⇒ the message of the error passes silently',
      `<${node.name}${id ? ` #${id}` : ''}>`,
      sink ? `${sink.file}:${sink.line}` : '',
    );
  }

  // ── the live regions
  for (const node of elements) {
    if (isErrorElement(node)) continue;
    const id = node.attrs['id'] ?? '';
    const marked = STATUS_VOCABULARY.test(id) || classesOf(node).some((name) => STATUS_VOCABULARY.test(name));
    if (!marked) continue;
    const sink = sinks.find((entry) => entry.id === id);
    if (!sink) continue;
    if (hasLiveSemantics(node)) continue;
    push(
      'medium',
      'live-region-missing',
      node.line,
      'the script writes in this area and it has no `role="status"` and no `aria-live` ⇒ the change passes silently',
      `<${node.name}${id ? ` #${id}` : ''}>`,
      `${sink.file}:${sink.line}`,
    );
  }

  // ── the tables
  for (const node of elements) {
    if (node.name !== 'table') continue;
    const caption = descendantsOf(node).some((child) => child.name === 'caption');
    const named = (node.attrs['aria-label'] ?? '').trim() !== ''
      || (node.attrs['aria-labelledby'] ?? '').trim() !== '';
    if (!caption && !named) {
      push('medium', 'table-missing-caption', node.line, 'the table has no `<caption>` and no `aria-label` ⇒ the screen reader says only «table»', '<table>');
    }
  }
  for (const node of elements) {
    if (node.name !== 'th') continue;
    if (node.attrs['scope'] !== undefined) continue;
    push('medium', 'th-missing-scope', node.line, 'the header cell has no `scope` ⇒ the screen reader does not say whether it names a column or a row', '<th>');
  }

  // ── the focus
  for (const node of elements) {
    const value = node.attrs['tabindex'];
    if (value === undefined) continue;
    const parsed = Number(value.trim());
    if (Number.isFinite(parsed) && parsed > 0) {
      push('medium', 'positive-tabindex', node.line, `the tabindex is ${parsed} ⇒ the order of the focus is not the order of the page`, node.attrs['id'] ?? `<${node.name}>`);
    }
  }
  const focusableTags: ReadonlySet<string> = new Set(['a', 'button', 'input', 'select', 'textarea', 'area', 'summary']);
  for (const node of elements) {
    if ((node.attrs['aria-hidden'] ?? '').toLowerCase() !== 'true') continue;
    let focusable = focusableTags.has(node.name);
    if (node.name === 'a' && node.attrs['href'] === undefined) focusable = false;
    if (node.attrs['tabindex'] !== undefined) focusable = true;
    if (!focusable) continue;
    push('medium', 'aria-hidden-focusable', node.line, 'the element is hidden from the screen reader but it takes the focus ⇒ the keyboard goes into what nobody hears', `<${node.name}>`);
  }

  // ── the icon controls
  for (const node of elements) {
    if (!isPressable(node)) continue;
    const ariaLabel = (node.attrs['aria-label'] ?? '').trim();
    if (ariaLabel !== '') continue;
    const labelledBy = (node.attrs['aria-labelledby'] ?? '').trim();
    if (labelledBy !== '' && labelledBy.split(/\s+/).some((id) => elementById(doc, id) !== null)) continue;
    const title = (node.attrs['title'] ?? '').trim();
    if (title !== '') continue;
    const image = descendantsOf(node).find((child) => child.name === 'img' && (child.attrs['alt'] ?? '').trim() !== '');
    if (image) continue;
    const text = controlTextOf(doc, node);
    if (text !== '' && !isSymbolOnly(text)) continue;
    const icon = descendantsOf(node).find((child) => isIconish(child));
    push(
      'high',
      'icon-control-missing-name',
      node.line,
      icon
        ? 'the control holds only an icon and it has no accessible name ⇒ the screen reader announces «button» and nothing else'
        : 'the control has no text and no accessible name ⇒ the screen reader announces «button» and nothing else',
      `<${node.name}${node.attrs['id'] ? ` #${node.attrs['id']}` : ''}>`,
    );
  }

  // ── the dialogs
  const dialogs = elements.filter((node) => node.name === 'dialog' || node.attrs['role'] === 'dialog');
  if (dialogs.length > 0) {
    const script = options.script;
    if (!script) {
      unresolved.push({
        file,
        line: dialogs[0]!.line,
        subject: `<${dialogs[0]!.name}>`,
        reason: 'the script of the page was not found ⇒ the focus and the Escape key cannot be checked',
      });
    } else {
      for (const dialog of dialogs) {
        if (dialog.name === 'dialog') {
          const openings = script.analysis.dialogOpenings;
          if (openings.length > 0 && openings.every((opening) => opening.kind !== 'showModal()')) {
            push(
              'high',
              'dialog-not-modal',
              dialog.line,
              'the dialog is opened without `showModal()` ⇒ the focus is not trapped inside it and the Escape key does not close it',
              '<dialog>',
              `${script.file}:${openings[0]!.line}`,
            );
          }
          continue;
        }
        if (!script.analysis.handlesEscape) {
          push('high', 'dialog-missing-escape', dialog.line, 'the dialog has no `role="dialog"` that closes with the Escape key ⇒ the keyboard user cannot leave it', `<${dialog.name}>`, script.file);
        }
        if (!script.analysis.trapsFocus) {
          push('high', 'dialog-missing-focus-trap', dialog.line, 'the dialog does not trap the focus ⇒ the keyboard goes behind it', `<${dialog.name}>`, script.file);
        }
      }
    }
  }

  return { findings, unresolved };
}
// ------------------------------------------------------------ the JS rules

/** ⭐ The elements that the keyboard cannot reach on its own. */
const NON_INTERACTIVE_TAGS: readonly string[] = Object.freeze(['li', 'div', 'span', 'p', 'td']);

/**
 * ⭐ A click handler on an element that the keyboard cannot reach:
 *   the element is built with `createElement` (a `li` · a `div` · a `span`),
 *   it gets a click handler, and it never gets a `tabindex` · a role ·
 *   a key handler ⇒ a keyboard user can never open it.
 */
export function ruleClickOnlyElement(source: string, file: string): A11yV2Finding[] {
  const out: A11yV2Finding[] = [];
  const lineStarts = lineStartsOf(source);
  const pattern = /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*document\.createElement\(\s*['"]([a-zA-Z]+)['"]\s*\)/g;
  let match = pattern.exec(source);
  while (match !== null) {
    const name = match[1] ?? '';
    const tag = (match[2] ?? '').toLowerCase();
    if (!NON_INTERACTIVE_TAGS.includes(tag)) {
      match = pattern.exec(source);
      continue;
    }
    // ⭐ The window of the search: the handler of THIS element.
    const windowEnd = Math.min(source.length, match.index + 4000);
    const window = source.slice(match.index, windowEnd);
    const clickPattern = new RegExp(`${name}\\.addEventListener\\(\\s*['"]click['"]`);
    if (!clickPattern.test(window)) {
      match = pattern.exec(source);
      continue;
    }
    const reachable =
      new RegExp(`${name}\\.(tabIndex|tabindex)\\s*=`).test(window) ||
      new RegExp(`${name}\\.setAttribute\\(\\s*['"](?:tabindex|role)['"]`).test(window) ||
      new RegExp(`${name}\\.addEventListener\\(\\s*['"](?:keydown|keyup|keypress)['"]`).test(window) ||
      new RegExp(`${name}\\.setAttribute\\(\\s*['"]role['"]`).test(window);
    if (!reachable) {
      out.push({
        severity: 'high',
        rule: 'click-only-element',
        file,
        line: lineOf(lineStarts, match.index),
        message:
          `the <${tag}> \`${name}\` has a click handler and no \`tabindex\` · no role · no key handler `
          + '⇒ the keyboard can never open it',
        element: `<${tag}> ${name}`,
        evidence: '',
      });
    }
    match = pattern.exec(source);
  }
  return out;
}

/**
 * ⭐ A frame with no title: it is announced by its address only.
 */
export function ruleFrameTitle(source: string, file: string): A11yV2Finding[] {
  const out: A11yV2Finding[] = [];
  const lineStarts = lineStartsOf(source);
  const pattern = /<iframe\b[^>]*>/gi;
  let match = pattern.exec(source);
  while (match !== null) {
    if (!/\btitle\s*=/i.test(match[0])) {
      out.push({
        severity: 'medium',
        rule: 'frame-missing-title',
        file,
        line: lineOf(lineStarts, match.index),
        message: 'the frame has no `title` ⇒ it is announced by its address only',
        element: '<iframe>',
        evidence: '',
      });
    }
    match = pattern.exec(source);
  }
  return out;
}

// ------------------------------------------------------------ the runner

/** ⭐ The options of a run. */
export interface AuditOptions {
  /** ⭐ The root of the project (the paths of the report are relative to it). */
  readonly root?: string;
  /** ⭐ The severity that makes the run fail. */
  readonly failOn?: A11ySeverity;
}

/** ⭐ One file of the run. */
interface ScannedFile {
  readonly abs: string;
  readonly rel: string;
  readonly source: string;
}

/**
 * ⭐ The real path of a file or a directory (the symbolic links are
 *   resolved ⇒ the paths of the report stay relative to the root).
 */
function realPathOf(target: string): string {
  try {
    return fs.realpathSync(target);
  } catch {
    return target;
  }
}

/** ⭐ The files of a directory (recursive), sorted for a reproducible output. */
export function listFiles(target: string): string[] {
  const stat = fs.statSync(target);
  if (stat.isFile()) return [target];
  const out: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = nodePath.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
        walk(full);
      } else if (entry.isFile()) {
        out.push(full);
      }
    }
  };
  walk(target);
  return out;
}

/** ⭐ The label of a selector (one line, no comment). */
export function selectorLabel(selector: string): string {
  return selector.replace(/\s+/g, ' ').trim();
}

/** ⭐ The hexadecimal of a color (for the report). */
function hexOf(rgb: Rgb): string {
  const part = (value: number): string => Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, '0');
  return `#${part(rgb.r)}${part(rgb.g)}${part(rgb.b)}`;
}

/** ⭐ Join the analyses of the scripts of a page. */
function mergeAnalyses(list: readonly JsAnalysis[]): JsAnalysis {
  const sinks: JsSink[] = [];
  const htmlFragments: { file: string; line: number; text: string }[] = [];
  const cssFragments: { file: string; line: number; text: string }[] = [];
  const dialogOpenings: { file: string; line: number; kind: string }[] = [];
  const syntheticNodes: JsNode[] = [];
  let handlesEscape = false;
  let trapsFocus = false;
  for (const analysis of list) {
    sinks.push(...analysis.sinks);
    htmlFragments.push(...analysis.htmlFragments);
    cssFragments.push(...analysis.cssFragments);
    dialogOpenings.push(...analysis.dialogOpenings);
    syntheticNodes.push(...analysis.syntheticNodes);
    handlesEscape = handlesEscape || analysis.handlesEscape;
    trapsFocus = trapsFocus || analysis.trapsFocus;
  }
  return {
    sinks, htmlFragments, cssFragments, handlesEscape, trapsFocus, dialogOpenings, syntheticNodes,
  };
}

/** ⭐ The audit of the stylesheet of a file (the focus and the contrast). */
function auditStylesheet(
  css: CssFile,
  file: string,
  docs: readonly HtmlDocument[],
  findings: A11yV2Finding[],
  unresolved: A11yV2Unresolved[],
  extraElements: readonly HtmlNode[] = [],
): void {
  // ⭐ A variable that the rule uses and the file does not define.
  for (const block of css.blocks) {
    for (const decl of block.decls) {
      const used = /var\(\s*(--[\w-]+)\s*([,)])/.exec(decl.value);
      if (!used) continue;
      const name = used[1] ?? '';
      if (css.vars.has(name)) continue;
      if ((used[2] ?? '') === ',') continue;
      findings.push({
        severity: 'low',
        rule: 'undefined-css-variable',
        file,
        line: decl.line,
        message: `the rule uses \`${name}\` and the file never defines it ⇒ the browser drops the declaration and the text takes the color of its parent`,
        element: selectorLabel(block.selector),
        evidence: '',
      });
    }
  }
  for (const block of outlineNoneRules(css)) {
    if (hasFocusReplacement(block)) continue;
    findings.push({
      severity: 'high',
      rule: 'outline-none-without-replacement',
      file,
      line: block.line,
      message: 'the outline of the focus is removed and the rule has nothing that replaces it ⇒ the keyboard user loses the sign of where he is',
      element: selectorLabel(block.selector),
      evidence: hasFocusRule(css) ? 'the file has a `:focus` rule for other elements' : 'the file has no `:focus` rule at all',
    });
  }
  if (css.blocks.length > 0 && !hasFocusRule(css)) {
    findings.push({
      severity: 'low',
      rule: 'no-focus-style',
      file,
      line: css.blocks[0]!.line,
      message: 'the stylesheet has no `:focus` rule ⇒ the sign of the focus is only the default of the browser',
      element: '<stylesheet>',
      evidence: '',
    });
  }
  const variants: Variant[] = [{ media: null, label: 'the base stylesheet' }];
  for (const media of mediaContextsOf(css)) variants.push({ media, label: `@media ${media}` });
  const measured = measureContrast(css, docs, variants, extraElements);
  for (const pair of measured.pairs) {
    if (pair.ratio >= pair.required - 0.005) continue;
    const severity: A11ySeverity = pair.ratio < 3 ? 'high' : 'medium';
    findings.push({
      severity,
      rule: 'contrast-below-aa',
      file,
      line: pair.block.line,
      message:
        `the text \`${pair.fgValue}\` on \`${hexOf(pair.bg.rgb)}\` = ${pair.ratio.toFixed(2)}:1 `
        + `⇒ the AA needs ${pair.required}:1 (the background comes from ${pair.bg.source}`
        + `${pair.variant === 'the base stylesheet' ? '' : ` · ${pair.variant}`})`,
      element: selectorLabel(pair.block.selector),
      evidence: pair.confidence === 'certain'
        ? 'the rule declares the background itself'
        : 'the background is inherited (the tool resolved it from the document)',
    });
  }
  for (const gap of measured.unresolved) {
    unresolved.push({
      file,
      line: gap.block.line,
      subject: gap.subject.replace(/\s+/g, ' ').trim(),
      reason: gap.reason,
    });
  }
}

/**
 * ⭐ The audit of the inline styles of a page (the `style="…"` attributes):
 *   the color that the page writes on the element, against the background
 *   that really sits behind it.
 */
export function auditInlineStyles(
  doc: HtmlDocument,
  css: CssFile,
  file: string,
  findings: A11yV2Finding[],
  unresolved: A11yV2Unresolved[],
): void {
  const lookup = (name: string): string | null => lookupVariable(css, name, null);
  const page = pageBackgroundOf(css, css.blocks, null, lookup);
  for (const node of elementsOf(doc)) {
    const style = node.attrs['style'];
    if (!style) continue;
    const decls = style
      .split(';')
      .map((part) => parseDecl(part, node.line))
      .filter((decl): decl is CssDecl => decl !== null);
    let colorDecl: CssDecl | null = null;
    let backgroundDecl: CssDecl | null = null;
    let sizeDecl: CssDecl | null = null;
    for (const decl of decls) {
      if (decl.prop === 'color') colorDecl = decl;
      if (decl.prop === 'background' || decl.prop === 'background-color') backgroundDecl = decl;
      if (decl.prop === 'font-size') sizeDecl = decl;
    }
    if (!colorDecl) continue;
    const fgColor = readColor(colorDecl.value, lookup);
    if (!fgColor.ok) {
      unresolved.push({
        file,
        line: node.line,
        subject: `<${node.name}${node.attrs['id'] ? ` #${node.attrs['id']}` : ''} style="${style}">`,
        reason: fgColor.reason,
      });
      continue;
    }
    let bg: Rgb = page.rgb;
    let bgSource = `${page.source} (assumed)`;
    if (backgroundDecl) {
      const bgColor = readColor(backgroundDecl.value, lookup);
      if (!bgColor.ok) {
        unresolved.push({
          file,
          line: node.line,
          subject: `<${node.name} style="${style}">`,
          reason: `the background of the inline style cannot be read (${bgColor.reason})`,
        });
        continue;
      }
      bg = bgColor.rgb.a >= 1 ? bgColor.rgb : compositeOver(bgColor.rgb, page.rgb);
      bgSource = 'the inline style itself';
    } else {
      const hit = backgroundOfElement(node, css.blocks, null, lookup);
      if (hit) {
        bg = hit.rgb.a >= 1 ? hit.rgb : compositeOver(hit.rgb, page.rgb);
        bgSource = `${hit.source} (the element that carries the inline style)`;
      }
    }
    const fg = fgColor.rgb.a >= 1 ? fgColor.rgb : compositeOver(fgColor.rgb, bg);
    const ratio = contrastRatio(fg, bg);
    let required = 4.5;
    if (sizeDecl) {
      const match = /(-?[\d.]+)\s*(px|pt|em|rem)/.exec(sizeDecl.value);
      if (match) {
        const value = parseFloat(match[1] ?? '16');
        const unit = (match[2] ?? 'px').toLowerCase();
        const size = unit === 'pt' ? value * 1.333 : (unit === 'em' || unit === 'rem') ? value * 16 : value;
        if (size >= 24) required = 3;
      }
    }
    if (ratio >= required - 0.005) continue;
    findings.push({
      severity: ratio < 3 ? 'high' : 'medium',
      rule: 'contrast-below-aa',
      file,
      line: node.line,
      message:
        `the inline style writes the text \`${colorDecl.value.trim()}\` on \`${hexOf(bg)}\` = ${ratio.toFixed(2)}:1 `
        + `⇒ the AA needs ${required}:1 (the background comes from ${bgSource})`,
      element: `<${node.name}${node.attrs['id'] ? ` #${node.attrs['id']}` : ''}>`,
      evidence: 'the color comes from the `style` attribute of the element',
    });
  }
}

/** ⭐ The audit of the whole scope. */
export function auditPaths(targets: readonly string[], options: AuditOptions = {}): A11yV2Report {
  const root = realPathOf(options.root
    ? nodePath.resolve(options.root)
    : nodePath.resolve(nodePath.dirname(fs.realpathSync(import.meta.filename)), '..'));
  const findings: A11yV2Finding[] = [];
  const unresolved: A11yV2Unresolved[] = [];
  const files: ScannedFile[] = [];
  const seen = new Set<string>();
  for (const target of targets) {
    const absolute = realPathOf(nodePath.resolve(target));
    for (const file of listFiles(absolute)) {
      if (seen.has(file)) continue;
      if (!/\.(html?|css|js|mjs|ts)$/i.test(file)) continue;
      seen.add(file);
      const source = fs.readFileSync(file, 'utf8');
      files.push({ abs: file, rel: nodePath.relative(root, file).split(nodePath.sep).join('/'), source });
    }
  }
  files.sort((a, b) => a.rel.localeCompare(b.rel));
  const byAbs = new Map<string, ScannedFile>();
  for (const file of files) byAbs.set(file.abs, file);

  // ⭐ The analysis of every script (once for every script).
  const analyses = new Map<string, JsAnalysis>();
  for (const file of files) {
    if (!/\.(js|mjs|ts)$/i.test(file.abs)) continue;
    analyses.set(file.abs, analyzeScript(file.source, file.rel));
  }

  // ⭐ The pages: the rules of the HTML and the stylesheet that goes with them.
  for (const file of files) {
    if (!/\.(html?|htm)$/i.test(file.abs)) continue;
    const scripts: JsAnalysis[] = [];
    const inline = [...file.source.matchAll(/<script\b(?![^>]*\bsrc\s*=)[^>]*>([\s\S]*?)<\/script>/gi)];
    for (const match of inline) scripts.push(analyzeScript(match[1] ?? '', file.rel));
    for (const match of file.source.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi)) {
      const src = match[1] ?? '';
      const candidate = realPathOf(nodePath.join(nodePath.dirname(file.abs), nodePath.basename(src)));
      const found = byAbs.get(candidate);
      if (!found) continue;
      const analysis = analyses.get(found.abs);
      if (analysis) scripts.push(analysis);
    }
    const script = scripts.length > 0
      ? { file: scripts[0]?.sinks[0]?.file ?? file.rel, analysis: mergeAnalyses(scripts) }
      : null;
    const result = auditHtml(file.source, file.rel, { page: true, script });
    findings.push(...result.findings);
    unresolved.push(...result.unresolved);
    // ⭐ The style blocks that the page carries inside it.
    const doc = parseHtml(file.source);
    const siblingCss = byAbs.get(file.abs.replace(/\.html?$/i, '.css')) ?? null;
    const pageCss = siblingCss ? parseCss(siblingCss.source, 1) : parseCss('', 1);
    const stylePattern = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
    let styleMatch = stylePattern.exec(file.source);
    while (styleMatch !== null) {
      const contentIndex = styleMatch.index + styleMatch[0].indexOf('>') + 1;
      const contentLine = lineOf(lineStartsOf(file.source), contentIndex);
      auditStylesheet(parseCss(styleMatch[1] ?? '', contentLine), file.rel, [doc], findings, unresolved);
      styleMatch = stylePattern.exec(file.source);
    }
    auditInlineStyles(doc, pageCss, file.rel, findings, unresolved);
  }

  // ⭐ The page that loads each stylesheet (the `<link rel="stylesheet">`).
  const ownerOfCss = new Map<string, ScannedFile>();
  for (const file of files) {
    if (!/\.(html?|htm)$/i.test(file.abs)) continue;
    const links = [...file.source.matchAll(/<link\b[^>]*\bhref\s*=\s*["']([^"']+)["']/gi)];
    for (const link of links) {
      const href = link[1] ?? '';
      if (!/\.css$/i.test(href)) continue;
      const key = nodePath.basename(href);
      if (!ownerOfCss.has(key)) ownerOfCss.set(key, file);
    }
  }

  // ⭐ The stylesheets (the contrast needs the document that sits beside them).
  for (const file of files) {
    if (!/\.css$/i.test(file.abs)) continue;
    const css = parseCss(file.source, 1);
    const owner = ownerOfCss.get(nodePath.basename(file.abs))
      ?? byAbs.get(realPathOf(file.abs.replace(/\.css$/i, '.html')))
      ?? null;
    const sibling = owner;
    const docs = sibling ? [parseHtml(sibling.source)] : [];
    const siblingScript = byAbs.get(realPathOf(file.abs.replace(/\.css$/i, '.js'))) ?? null;
    const analysis = siblingScript ? analyses.get(siblingScript.abs) : undefined;
    // ⭐ The document is parsed ONCE: the rows that the script builds hang on it.
    const extra = docs.length > 0 && analysis
      ? buildSyntheticTree(analysis.syntheticNodes, docs[0]!)
      : [];
    auditStylesheet(css, file.rel, docs, findings, unresolved, extra);
  }

  // ⭐ The scripts: the fragments of HTML and of CSS that they build.
  for (const file of files) {
    if (!/\.(js|mjs|ts)$/i.test(file.abs)) continue;
    const analysis = analyses.get(file.abs);
    if (!analysis) continue;
    findings.push(...ruleClickOnlyElement(file.source, file.rel));
    findings.push(...ruleFrameTitle(file.source, file.rel));
    for (const fragment of analysis.htmlFragments) {
      const result = auditHtml(fragment.text, fragment.file, { page: false, script: null });
      for (const finding of result.findings) {
        findings.push({ ...finding, line: fragment.line });
      }
      unresolved.push(...result.unresolved);
    }
    for (const fragment of analysis.cssFragments) {
      const css = parseCss(fragment.text, fragment.line);
      const docs = analysis.htmlFragments.map((item) => parseHtml(item.text));
      const extra = docs.length > 0 ? buildSyntheticTree(analysis.syntheticNodes, docs[0]!) : [];
      auditStylesheet(css, fragment.file, docs, findings, unresolved, extra);
    }
  }

  findings.sort((a, b) => {
    if (a.file !== b.file) return a.file.localeCompare(b.file);
    if (a.line !== b.line) return a.line - b.line;
    return a.rule.localeCompare(b.rule);
  });
  const uniqueUnresolved: A11yV2Unresolved[] = [];
  const seenGaps = new Set<string>();
  for (const gap of unresolved) {
    const key = `${gap.file}|${gap.line}|${gap.subject}|${gap.reason}`;
    if (seenGaps.has(key)) continue;
    seenGaps.add(key);
    uniqueUnresolved.push(gap);
  }
  unresolved.length = 0;
  unresolved.push(...uniqueUnresolved);
  unresolved.sort((a, b) => {
    if (a.file !== b.file) return a.file.localeCompare(b.file);
    if (a.line !== b.line) return a.line - b.line;
    return a.subject.localeCompare(b.subject);
  });
  const bySeverity: Record<A11ySeverity, number> = { high: 0, medium: 0, low: 0 };
  const byRule: Record<string, number> = {};
  for (const finding of findings) {
    bySeverity[finding.severity] += 1;
    byRule[finding.rule] = (byRule[finding.rule] ?? 0) + 1;
  }
  return { files: files.length, findings, unresolved, bySeverity, byRule };
}

/** ⭐ One line of the human output: `severity  file:line  rule  message`. */
export function formatFinding(finding: A11yV2Finding): string {
  return `${finding.severity.toUpperCase().padEnd(6)} ${finding.file}:${finding.line}  ${finding.rule}  ${finding.message}`;
}

/** ⭐ One line of the pairs that could not be computed. */
export function formatUnresolved(gap: A11yV2Unresolved): string {
  return `SKIP   ${gap.file}:${gap.line}  ${gap.subject}  ⇒ ${gap.reason}`;
}

// ------------------------------------------------------------ the CLI

/** ⭐ The paths that are scanned when the command takes no path. */
export const DEFAULT_TARGETS: readonly string[] = Object.freeze(['server/ui', 'dashboard']);

/**
 * ⭐ Is this file the one that the command ran?
 *   ⭐ The real paths are compared (not the strings) ⇒ the command works
 *   ⭐ when the path of the tool goes through a symbolic link.
 */
function isTheCommand(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return fs.realpathSync(entry) === fs.realpathSync(import.meta.filename);
  } catch {
    return entry === import.meta.filename;
  }
}

if (isTheCommand()) {
  const args = process.argv.slice(2);
  const asJson = args.includes('--json');
  const rootIndex = args.indexOf('--root');
  const root = rootIndex >= 0 ? args[rootIndex + 1] : undefined;
  const failIndex = args.indexOf('--fail-on');
  const failOn = (failIndex >= 0 ? args[failIndex + 1] : 'low') as A11ySeverity;
  const paths = args.filter((arg, index) => {
    if (arg.startsWith('--')) return false;
    if (index === rootIndex + 1 || index === failIndex + 1) return false;
    return true;
  });
  if (paths.length === 0 && asJson) {
    process.stderr.write('usage: wasl-a11y-audit-v2 [--json] [--root <dir>] [--fail-on <severity>] <file or directory> ...\n');
    process.exitCode = 2;
  } else {
    const base = root ?? nodePath.resolve(nodePath.dirname(fs.realpathSync(import.meta.filename)), '..');
    const targets = paths.length > 0 ? paths : DEFAULT_TARGETS.map((target) => nodePath.join(base, target));
    try {
      const report = auditPaths(targets, { root: base, failOn });
      if (asJson) {
        process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
      } else {
        for (const finding of report.findings) {
          process.stdout.write(`${formatFinding(finding)}\n`);
        }
        for (const gap of report.unresolved) {
          process.stdout.write(`${formatUnresolved(gap)}\n`);
        }
        process.stdout.write(
          `a11y audit v2: ${report.files} file(s) · ${report.findings.length} finding(s) · `
            + `high=${report.bySeverity.high} medium=${report.bySeverity.medium} low=${report.bySeverity.low} · `
            + `${report.unresolved.length} pair(s) that could not be computed\n`,
        );
      }
      const order: Record<A11ySeverity, number> = { high: 0, medium: 1, low: 2 };
      const worst = report.findings.some((finding) => order[finding.severity] <= order[failOn]);
      process.exitCode = worst ? 1 : 0;
    } catch (error) {
      process.stderr.write(`a11y audit v2 failed: ${(error as Error).message}\n`);
      process.exitCode = 2;
    }
  }
}
