#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""WASL - wave 8 (w8-3) - the generator of the patch that wires the string table.

   ⭐ WHAT THIS FILE IS
     The table of the strings is DATA today: `server/api/server.ts`
     serves `server/ui/*.html` as a static file (a byte-for-byte copy
     of the file on the disk) and it never passes the body of the page
     through `renderPage` (src/i18n/index.ts) ⇒ the page shows the
     Arabic that is written inside the HTML and the table is never
     read in the browser.
     ⭐⭐⭐ THIS SCRIPT IS THE PROPOSAL OF THE REPAIR OF THAT GAP.
     It touches ONE file (`server/api/server.ts`) and it does it in
     three moves:
       ① it imports `renderPage` and `STRINGS` from `src/i18n/`,
       ② it allows `/ui/i18n-runtime.js` in the list of the files that
          the server serves (`UI_FILES`) ⇒ the browser can fetch the
          runtime that reads the table,
       ③ it passes the body of the HTML through `renderPage` and it
          injects the JSON of the table inside the page that it serves.
     ⭐⭐⭐ IT DOES NOT TOUCH THE HTML FILES ON THE DISK ⇒ the
       injection happens on the BODY that the server serves, at the
       moment of the answer ⇒ the snapshot of `tests/tools/i18n.test.ts`
       (the page of today, byte for byte) does not change.

   ⭐ WHY IT IS A GENERATOR AND NOT A DIFF
     A diff that is written by hand drifts the day the file changes ⇒
     ⇒ this script READS `server/api/server.ts` and it BUILDS the
     difference from that very file ⇒ ⇒ ⇒ the patch can never differ
     from the file it is a patch of ⇒ ⇒ ⇒ and when the file changes
     the script REFUSES (the exit code is 1) instead of writing a
     wrong patch.

   ⭐ HOW TO USE IT (the supervisor applies it after the review)
       python3 proposed/wire-i18n-into-ui.py --check   # the default: it
                                                      # only REPORTS
       python3 proposed/wire-i18n-into-ui.py --apply   # it WRITES the
                                                      # patch (once)

   ⭐ THE EXIT CODE IS PART OF THE CONTRACT
       0 => the patch was built (and written when `--apply` is given),
       1 => the patch was REFUSED (the file already holds it, or an
            anchor of a move is missing, or the result is not sound),
       2 => the arguments or the file are wrong (nothing was read).

   ⭐ IT IS SAFE
     `--check` never writes a single byte.
     `--apply` writes ONE file and it takes a backup next to it
     (`.bak`) before it writes.
     ⛔ IT NEVER OPENS A DATABASE and it never touches the network.
     ⛔ IT NEVER READS ANY SECRET and it never writes one.
"""

import argparse
import difflib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_REPO = '/workspace/wasl-ai'
TARGET = os.path.join('server', 'api', 'server.ts')

# ------------------------------------------------------------ the three moves

# ⭐ ① the import of the renderer and of the table.
IMPORT_ANCHOR = "import type { ServerConfig, ServerProfile } from '../config.ts';"

IMPORT_MOVE = IMPORT_ANCHOR + """
// ⭐⭐⭐ wave 8 (w8-3): the renderer of the table of the strings and the table.
import { DEFAULT_LOCALE, renderPage } from '../../src/i18n/index.ts';
import { STRINGS } from '../../src/i18n/strings.ts';"""

# ⭐ ② the runtime of the table joins the files that the server serves.
FILES_ANCHOR = "  '/ui/app.js': { file: 'app.js', type: 'text/javascript; charset=utf-8' },"

FILES_MOVE = FILES_ANCHOR + """
  // ⭐⭐⭐ wave 8 (w8-3): the runtime of the table of the strings (the browser reads the table).
  '/ui/i18n-runtime.js': { file: 'i18n-runtime.js', type: 'text/javascript; charset=utf-8' },"""

# ⭐ ③ the body of the HTML goes through the renderer and the table.
ROUTE_OLD = """    if (method === 'GET' && UI_FILES[path]) {
      const entry = UI_FILES[path]!;
      const content = fs.readFileSync(nodePath.join(UI_DIR, entry.file));
      return {
        status: 200,
        body: withoutLocalPasscode(content.toString('utf8'), entry.type, this.#config.profile),
        contentType: entry.type,
      };
    }"""

ROUTE_NEW = """    if (method === 'GET' && UI_FILES[path]) {
      const entry = UI_FILES[path]!;
      const content = fs.readFileSync(nodePath.join(UI_DIR, entry.file));
      const served = withoutLocalPasscode(content.toString('utf8'), entry.type, this.#config.profile);
      return {
        status: 200,
        body: entry.type.includes('text/html')
          ? injectStringTable(renderPage(served, STRINGS))
          : served,
        contentType: entry.type,
      };
    }"""

# ⭐ the helper that injects the table into the body that the server serves.
#   ⭐⭐⭐ the `<` of the JSON is written as `<\/` ⇒ the block can never
#   ⭐⭐⭐ close the script tag of the page ⇒ the table is safe inside it.
HELPER = r'''
/**
 * ⭐⭐⭐ wave 8 (w8-3): put the table of the strings inside the page.
 *   The body that the server serves carries the JSON of the table and
 *   the runtime that reads it ⇒ the page of the browser can ask the
 *   table for the text of a key.
 *   ⭐⭐⭐ the ORDER matters: the JSON comes BEFORE the runtime ⇒ the
 *   runtime finds the table on the page when it loads.
 *   ⭐⭐⭐ the HTML files on the disk are NOT touched ⇒ the injection
 *   happens on the body that the server serves.
 */
function injectStringTable(html: string): string {
  const payload = JSON.stringify({ locale: DEFAULT_LOCALE, strings: STRINGS }).replace(/</g, '<\\/');
  const block = [
    `<script id="wasl-i18n-table" type="application/json">${payload}</script>`,
    '<script src="/ui/i18n-runtime.js"></script>',
  ].join('\n');
  const anchor = html.indexOf('<script src=');
  if (anchor < 0) return html.replace('</body>', () => `${block}\n</body>`);
  return `${html.slice(0, anchor)}${block}\n${html.slice(anchor)}`;
}
'''

# ⭐ the anchor of the helper: the interface that follows the two helpers.
HELPER_ANCHOR = "export interface ApiServerOptions {"

# ⭐ the three markers that the result must hold (one per move).
MARKERS = (
    "import { DEFAULT_LOCALE, renderPage } from '../../src/i18n/index.ts';",
    "'/ui/i18n-runtime.js': { file: 'i18n-runtime.js'",
    "injectStringTable(renderPage(served, STRINGS))",
)

# ⭐ the marker that proves that the patch is already inside the file.
ALREADY_MARKER = "function injectStringTable(html: string): string {"


class Refusal(Exception):
    """⭐ The patch refused to write (the exit code is 1)."""


def apply_moves(source: str) -> str:
    """⭐ The three moves (it refuses a file that already holds them)."""
    if ALREADY_MARKER in source:
        raise Refusal('the patch refused: the file ALREADY holds the patch')
    if IMPORT_ANCHOR not in source:
        raise Refusal('the patch refused: the anchor of the import is not found')
    if FILES_ANCHOR not in source:
        raise Refusal('the patch refused: the anchor of the list of the files is not found')
    if ROUTE_OLD not in source:
        raise Refusal('the patch refused: the anchor of the route of the files is not found')
    if HELPER_ANCHOR not in source:
        raise Refusal('the patch refused: the anchor of the helper is not found')
    out = source.replace(IMPORT_ANCHOR, IMPORT_MOVE, 1)
    out = out.replace(FILES_ANCHOR, FILES_MOVE, 1)
    out = out.replace(ROUTE_OLD, ROUTE_NEW, 1)
    out = out.replace(HELPER_ANCHOR, HELPER + "\n" + HELPER_ANCHOR, 1)
    verify_moves(out)
    return out


def verify_moves(patched: str) -> None:
    """⭐ The result must hold the three markers, each of them once."""
    for marker in MARKERS:
        found = patched.count(marker)
        if found != 1:
            raise Refusal(
                'the patch refused: the result holds the marker %d time(s): %s' % (found, marker)
            )


def build_diff(original: str, patched: str) -> str:
    """⭐ The difference between the file on the disk and the file of the patch."""
    return ''.join(
        difflib.unified_diff(
            original.splitlines(keepends=True),
            patched.splitlines(keepends=True),
            fromfile='a/' + TARGET,
            tofile='b/' + TARGET,
        )
    )


def main() -> int:
    parser = argparse.ArgumentParser(
        description='the generator of the patch that wires the table of the strings'
    )
    parser.add_argument('--repo', default=DEFAULT_REPO, help='the root of the repository')
    parser.add_argument('--check', action='store_true', help='report only (the default)')
    parser.add_argument('--apply', action='store_true', help='write the patch (the default: report only)')
    args = parser.parse_args()

    target = os.path.join(args.repo, TARGET)
    if not os.path.isfile(target):
        sys.stderr.write('the patch refused: %s does not exist\n' % target)
        return 2
    with open(target, encoding='utf-8') as handle:
        original = handle.read()

    try:
        patched = apply_moves(original)
    except Refusal as error:
        sys.stderr.write('%s\n' % error)
        return 1

    diff = build_diff(original, patched)
    if not diff:
        sys.stderr.write('the patch refused: the difference is empty\n')
        return 1

    sys.stdout.write(diff)
    sys.stdout.write('\n⭐ the patch touches ONE file: %s\n' % TARGET)
    sys.stdout.write('⭐ it does NOT touch the HTML files on the disk\n')
    sys.stdout.write('⭐ the three moves, in the order of the diff:\n')
    for index, marker in enumerate(MARKERS, start=1):
        sys.stdout.write('   %d) %s\n' % (index, marker))

    if not args.apply:
        sys.stdout.write('⭐ nothing was written (the default) ⇒ `--apply` writes it\n')
        return 0

    backup = target + '.bak'
    with open(backup, 'w', encoding='utf-8') as handle:
        handle.write(original)
    with open(target, 'w', encoding='utf-8') as handle:
        handle.write(patched)
    sys.stdout.write('⭐ the patch was written ⇒ the backup is %s\n' % backup)
    return 0


if __name__ == '__main__':
    sys.exit(main())
