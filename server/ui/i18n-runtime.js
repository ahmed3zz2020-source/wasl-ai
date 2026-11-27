// ============================================================
// WASL — wave 6 (w6-4) — the runtime of the string table (browser)
// ------------------------------------------------------------
// ⭐ WHAT THIS FILE IS
//   The tiny runtime of the table of the strings for the pages of the
//   browser. It has no dependency, no framework and no side effect on
//   the load (it only publishes one object on `globalThis`).
// ⭐ THE CONTRACT (it is what makes the migration safe):
//   ① `t(key, fallback)` returns the text of the key when the table is
//     loaded, and the `fallback` (the Arabic of today) when it is not,
//   ② `t(key, fallback, vars)` replaces the {name} of the text with the
//     values of `vars` (the same way the loader of src/i18n/index.ts
//     does it),
//   ③ it NEVER throws: a broken table gives the fallback, never an
//     exception on the screen of the employee,
//   ④ the fallback of the call is the text of today, byte for byte ⇒
//     the output of the pages does NOT change while the table is not
//     loaded.
// ⭐ WHERE THE TABLE COMES FROM (the first one that exists wins):
//   ① `globalThis.WASL_I18N_TABLE` — an object the server can publish,
//   ② the `<script id="wasl-i18n-table" type="application/json">` of
//     the page (the JSON of the table),
//   ③ nothing ⇒ there is no table ⇒ every call returns its fallback.
// ⭐ THE SHAPE OF THE TABLE (the one of src/i18n/strings.ts):
//   { locale: 'ar', strings: { group: { name: { ar: '…', en: '…' } } } }
// ⛔ It never writes a file, never opens a network, never opens a
//   database.
// ============================================================

(function () {
  'use strict';

  const root = typeof globalThis !== 'undefined' ? globalThis : window;
  const TABLE_GLOBAL = 'WASL_I18N_TABLE';
  const TABLE_ELEMENT = 'wasl-i18n-table';
  const DEFAULT_LOCALE = 'ar';

  /** ⭐ The locale of the product today (Arabic). */
  let locale = DEFAULT_LOCALE;

  /** ⭐ The table that is loaded (null when there is none). */
  let table = null;

  /** ⭐ Read the table out of the page (JSON) — never throws. */
  function readTableFromThePage() {
    try {
      const element = root.document?.getElementById(TABLE_ELEMENT);
      if (!element || typeof element.textContent !== 'string') return null;
      if (element.textContent.trim() === '') return null;
      const parsed = JSON.parse(element.textContent);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null;
    }
  }

  /** ⭐ The table of the runtime (the first source that exists wins). */
  function loadTable() {
    try {
      const published = root[TABLE_GLOBAL];
      if (published && typeof published === 'object') return published;
      const fromPage = readTableFromThePage();
      if (fromPage) return fromPage;
      const already = root.WASL_I18N;
      if (already && already.table && typeof already.table === 'object') return already.table;
      return null;
    } catch {
      return null;
    }
  }

  /** ⭐ The text of a key in the table (undefined when it is not there). */
  function lookup(key) {
    try {
      if (!table) return undefined;
      const strings = table.strings && typeof table.strings === 'object' ? table.strings : table;
      const dot = String(key).indexOf('.');
      if (dot < 0) return undefined;
      const group = strings[String(key).slice(0, dot)];
      if (!group || typeof group !== 'object') return undefined;
      const message = group[String(key).slice(dot + 1)];
      if (!message || typeof message !== 'object') return undefined;
      const wanted = message[locale];
      if (typeof wanted === 'string' && wanted.trim() !== '') return wanted;
      const fallback = message.ar;
      if (typeof fallback === 'string' && fallback.trim() !== '') return fallback;
      return undefined;
    } catch {
      return undefined;
    }
  }

  /** ⭐ Replace the {name} of a text (a name that is missing stays). */
  function interpolate(text, vars) {
    if (!vars || typeof vars !== 'object') return text;
    return String(text).replace(/\{([a-zA-Z0-9_.]+)\}/g, (whole, name) => {
      const value = vars[name];
      if (value === undefined || value === null) return whole;
      return String(value);
    });
  }

  /**
   * ⭐⭐⭐ THE FUNCTION OF THE PAGE: the text of a key.
   *   It returns the text of the table when the table is loaded, and the
   *   `fallback` (the Arabic of today) when it is not ⇒ the output of the
   *   pages does NOT change while the table is not loaded.
   */
  function t(key, fallback, vars) {
    try {
      const safeFallback = typeof fallback === 'string' ? fallback : '';
      const found = lookup(key);
      const text = typeof found === 'string' ? found : safeFallback;
      return interpolate(text, vars);
    } catch {
      try {
        return typeof fallback === 'string' ? fallback : '';
      } catch {
        return '';
      }
    }
  }

  /** ⭐ Change the locale (the day the owner asks for another language). */
  function setLocale(next) {
    try {
      if (typeof next === 'string' && next.trim() !== '') locale = next;
      return locale;
    } catch {
      return locale;
    }
  }

  /** ⭐ The locale of the runtime, read as a function. */
  function getLocale() {
    return locale;
  }

  table = loadTable();
  if (table && typeof table.locale === 'string' && table.locale.trim() !== '') {
    locale = table.locale;
  }

  root.WASL_I18N = {
    t,
    setLocale,
    getLocale,
    lookup,
    table,
    version: 1,
  };
})();
