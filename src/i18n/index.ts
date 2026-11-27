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
