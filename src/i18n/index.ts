// ============================================================
// WASL — pf-28 — the loader of the string table
// ------------------------------------------------------------
// ⭐ WHAT THIS FILE IS
//   A tiny loader for the table of src/i18n/strings.ts. It has no
//   framework, no dependency and no side effect at the load:
//     t(key, vars)  ⇒ the text of the key in the current locale,
//     locale        ⇒ the current locale (it is "ar" by default),
//     setLocale()   ⇒ to change it (for the day the owner asks for
//                     another language).
// ⭐ THE RULES (they are the contract of the loader):
//   ① the locale is "ar" ⇒ the text that comes out is EXACTLY the
//     text that the interface shows today ⇒ the product does not
//     change because of this file,
//   ② a key that has no text in the current locale falls back to the
//     Arabic ⇒ the interface never shows a hole,
//   ③ a key that does not exist at all returns the key itself ⇒ a
//     missing key is visible in the interface, not hidden,
//   ④ the variables are written {name} and are replaced by the values.
// ⛔ No dependency, no framework, no file system, no network: this
//   file can run in the browser as it is.
// ============================================================

import { STRINGS, SCREEN_ORDER } from './strings.ts';
import type { Message, MessageGroup, Screen, StringKey } from './strings.ts';

export type { Message, MessageGroup, Screen, StringKey };

// ------------------------------------------------------------ the locale

/** ⭐ The locales that the table knows. */
export const SUPPORTED_LOCALES = ['ar', 'en'] as const;

export type Locale = (typeof SUPPORTED_LOCALES)[number];

/** ⭐ The locale of the product today: Arabic. */
export const DEFAULT_LOCALE: Locale = 'ar';

/** ⭐ The current locale (a live binding: an importer sees the change). */
export let locale: Locale = DEFAULT_LOCALE;

/** ⭐ The current locale, read as a function. */
export function getLocale(): Locale {
  return locale;
}

/** ⭐ Change the locale (the future: the day the owner asks for it). */
export function setLocale(next: Locale): void {
  locale = next;
}

/** ⭐ Put the locale back to the one of the product today. */
export function resetLocale(): void {
  locale = DEFAULT_LOCALE;
}

/** ⭐ True when the locale is one that the table knows. */
export function isLocale(value: string): value is Locale {
  return (SUPPORTED_LOCALES as readonly string[]).includes(value);
}

// ------------------------------------------------------------ the keys

/** ⭐ The variables of a message ({name} and its friends). */
export type Vars = Readonly<Record<string, string | number>>;

/** ⭐ The shape of a table that the loader can read. */
export type StringTable = Readonly<Record<string, MessageGroup>>;

/**
 * ⭐ Split a key: the group and the name ("inbox.pageTitle").
 *   The group is the part before the FIRST dot.
 */
export function splitKey(key: string): { screen: string; name: string } {
  const dot = key.indexOf('.');
  if (dot < 0) return { screen: '', name: key };
  return { screen: key.slice(0, dot), name: key.slice(dot + 1) };
}

/** ⭐ Find the message of a key (undefined when the key does not exist). */
export function lookup(table: StringTable, key: string): Message | undefined {
  const { screen, name } = splitKey(key);
  if (screen === '') return undefined;
  const group = table[screen];
  if (group === undefined) return undefined;
  return group[name];
}

/** ⭐ True when the key exists in the table. */
export function hasKey(key: string, table: StringTable = STRINGS): boolean {
  return lookup(table, key) !== undefined;
}

// ------------------------------------------------------------ the text

/** ⭐ Replace the {name} variables. A variable that is missing stays. */
export function interpolate(template: string, vars?: Vars): string {
  if (vars === undefined) return template;
  return template.replace(/\{([a-zA-Z0-9_.]+)\}/g, (whole, name: string) => {
    const value = vars[name];
    if (value === undefined || value === null) return whole;
    return String(value);
  });
}

/**
 * ⭐ The text of a key in a locale, with the rules of the loader:
 *   - the text of the locale when it exists,
 *   - the Arabic when the locale has no text (the fallback),
 *   - the key itself when the key does not exist at all.
 */
export function translate(
  table: StringTable,
  target: Locale,
  key: string,
  vars?: Vars,
): string {
  const entry = lookup(table, key);
  if (entry === undefined) return key;
  const localised = entry[target];
  const fallback = entry.ar;
  const text = typeof localised === 'string' && localised.trim() !== '' ? localised : fallback;
  if (typeof text !== 'string' || text.trim() === '') return key;
  return interpolate(text, vars);
}

/** ⭐ The text of a key in the current locale. */
export function t(key: string, vars?: Vars): string {
  return translate(STRINGS, locale, key, vars);
}

/** ⭐ Every key of the table, with the group ("inbox.pageTitle"). */
export function allKeys(table: StringTable = STRINGS): string[] {
  const keys: string[] = [];
  for (const screen of Object.keys(table)) {
    for (const name of Object.keys(table[screen] ?? {})) {
      keys.push(`${screen}.${name}`);
    }
  }
  return keys;
}

/** ⭐ The groups of the table, in the order of the screens. */
export function screens(): Screen[] {
  return [...SCREEN_ORDER];
}

// ------------------------------------------------------------ the page

/**
 * ⭐ The marker of the TEXT of an element: `data-i18n="screen.key"`.
 *   The element carries the KEY in the place of the text ⇒ the renderer
 *   swaps the key for the text of the table ⇒ the spaces around the text
 *   do not move at all ⇒ the page that comes out is the page of today.
 */
export const TEXT_MARKER = 'data-i18n';

/**
 * ⭐ The marker of the VALUE of an attribute: `data-i18n-attr="name:screen.key"`.
 *   The renderer takes the marker away and writes `name="the text of the key"`
 *   in its place ⇒ the attribute of the page of today comes back as it was.
 */
export const ATTRIBUTE_MARKER = 'data-i18n-attr';

/** ⭐ The opening tag of an element that carries the marker of a text. */
const TEXT_MARKER_PATTERN =
  /<([a-zA-Z][a-zA-Z0-9]*)\b([^>]*?)\s+data-i18n="([A-Za-z0-9_.]+)"([^>]*?)>([\s\S]*?)<\/\1>/g;

/** ⭐ The marker of an attribute (the name of the attribute and the key). */
const ATTRIBUTE_MARKER_PATTERN = /\s+data-i18n-attr="([A-Za-z0-9_-]+):([A-Za-z0-9_.]+)"/g;

/** ⭐ One marker of a page (the key it points at and what it carries). */
export interface PageMarker {
  /** ⭐ The key of the table (the group and the name). */
  readonly key: string;
  /** ⭐ What the marker carries: the text of an element or an attribute. */
  readonly kind: 'text' | 'attribute';
  /** ⭐ The name of the attribute (only for the attribute markers). */
  readonly attribute: string | null;
}

/** ⭐ The text of a key in the HTML (the characters that HTML keeps for itself). */
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * ⭐ Every marker of a page (the keys the page points at).
 *   It is the reading of the page that the renderer does, so the test can
 *   see the markers without rendering them.
 */
export function findMarkers(source: string): PageMarker[] {
  const found: PageMarker[] = [];
  for (const match of source.matchAll(TEXT_MARKER_PATTERN)) {
    found.push({ key: match[3] ?? '', kind: 'text', attribute: null });
  }
  for (const match of source.matchAll(ATTRIBUTE_MARKER_PATTERN)) {
    found.push({ key: match[2] ?? '', kind: 'attribute', attribute: match[1] ?? '' });
  }
  return found;
}

/**
 * ⭐⭐⭐ The renderer of a page: it writes the text of the table in the
 *   place of every marker.
 *   ⭐ THE CONTRACT (it is what makes the migration safe):
 *     ① the text of the key is the text of today, byte for byte,
 *     ② the marker is taken away ⇒ the page of today comes back as it was,
 *     ③ a key that does not exist returns itself ⇒ the hole is visible.
 */
export function renderPage(source: string, table: StringTable = STRINGS): string {
  // ⭐⭐⭐ D-087 (the supervisor's repair): ⭐⭐⭐ the page KEEPS its own
  //   Arabic (it is the fallback ⇒ the product never shows a key) ⇒ ⇒⇒
  //   ⇒ the renderer REPLACES the text of the element with the text of
  //   the table and it KEEPS the spaces around it ⇒ ⇒⇒ ⇒ the page of
  //   today comes back byte for byte (that is the contract of ⑭).
  //   ⭐⭐⭐ the same for the attributes: the attribute of today is
  //   REPLACED (not duplicated) and the marker is taken away.
  const withAttributes = source.replace(
    /<([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>/g,
    (whole: string, tag: string, attributes: string) => {
      const marker = /\s+data-i18n-attr="([A-Za-z0-9_-]+):([A-Za-z0-9_.]+)"/.exec(attributes);
      if (!marker) return whole;
      const name = marker[1] ?? '';
      const key = marker[2] ?? '';
      const text = escapeHtml(translate(table, locale, key));
      const withoutMarker = attributes.replace(marker[0], '');
      const attribute = new RegExp(`(\\s${name}=")[^"]*(")`);
      const next = attribute.test(withoutMarker)
        ? withoutMarker.replace(attribute, `$1${text}$2`)
        : `${withoutMarker} ${name}="${text}"`;
      return `<${tag}${next}>`;
    },
  );
  return withAttributes.replace(
    TEXT_MARKER_PATTERN,
    (_whole: string, tag: string, before: string, key: string, after: string, content: string) => {
      const text = escapeHtml(translate(table, locale, key));
      // ⭐ the spaces around the text belong to the page ⇒ they stay.
      const lead = /^\s*/.exec(content)?.[0] ?? '';
      const trail = /\s*$/.exec(content)?.[0] ?? '';
      const middle = content.slice(lead.length, content.length - trail.length);
      // ⭐⭐⭐ the key sits in the place of the text ⇒ only it is swapped;
      // ⭐⭐⭐ if the page already holds the text (the fallback) ⇒ it is
      // ⭐⭐⭐ replaced by the text of the locale ⇒ ⇒⇒ the Arabic stays
      // ⭐⭐⭐ the Arabic and the English becomes the English.
      const next = middle.includes(key) ? middle.replace(key, text) : text;
      return `<${tag}${before}${after}>${lead}${next}${trail}</${tag}>`;
    },
  );
}
