// ============================================================
// WASL AI — wave 14 (w14-f) — the entry point of the fourteen tools
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES (for every one of the fourteen tools)
//   ① ⭐⭐⭐ THE TOOL KNOWS ITS OWN PATH: it is called with an
//      absolute path ⇒ and with a path that carries a `.` ⇒
//      and through a symbolic link ⇒ and it answers every time ⇒
//      ⇒ ⇒ so the tool never stays silent and exits zero;
//   ② ⭐⭐⭐ THE OLD COMPARISON WAS BLIND: the comparison of the text
//      (`import.meta.filename === process.argv[1]`) cannot see a link
//      ⇒ and cannot see a path that carries a `.` ⇒ ⇒ ⇒ the defect of
//      the wave is proved by the paths themselves;
//   ③ ⭐⭐⭐ THE TOOL NEVER ANSWERS WHEN IT IS ONLY IMPORTED: the path
//      of this file is not the path of the tool ⇒ ⇒ ⇒ so the import
//      does not run the main path of any tool;
//   ④ ⭐⭐⭐ THE COMPARISON OF THE TEXT IS GONE: no tool of the list
//      compares its own path as text any more.
// ⛔ NO DATABASE, NO SERVICE, NO NETWORK, NO COMMAND:
//   this file only IMPORTS the tools ⇒ and the main path of a tool is
//   guarded by its own entry point ⇒ ⇒ ⇒ so nothing of the fourteen is
//   executed here ⇒ ⇒ ⇒ and the tools that talk to the shared database
//   are never run.
// ⛔ The scratch of the links lives in the temporary directory ⇒ and it
//   is removed at the end of every proof.
// ============================================================

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

/** ⭐⭐⭐ The root of the tree (the folder that holds the tools). */
const ROOT = path.resolve(import.meta.dirname, '..', '..');

/** ⭐⭐⭐ The folder of the tools. */
const TOOLS_DIR = path.join(ROOT, 'tools');

/**
 * ⭐⭐⭐ THE FOURTEEN TOOLS OF THE WAVE.
 * ⭐ The file of the tool and the name of its module.
 */
const TOOLS: readonly (readonly [string, string])[] = [
  ['response-exposure-guard.ts', 'response-exposure-guard'],
  ['retention-plan.ts', 'retention-plan'],
  ['sql-safety-guard.ts', 'sql-safety-guard'],
  ['wasl-a11y-audit.ts', 'wasl-a11y-audit'],
  ['wasl-cost-tracker.ts', 'wasl-cost-tracker'],
  ['wasl-db-backup.ts', 'wasl-db-backup'],
  ['wasl-db-rebuild.ts', 'wasl-db-rebuild'],
  ['wasl-db-restore.ts', 'wasl-db-restore'],
  ['wasl-db-verify.ts', 'wasl-db-verify'],
  ['wasl-load-test.ts', 'wasl-load-test'],
  ['wasl-metrics.ts', 'wasl-metrics'],
  ['wasl-monitor-check.ts', 'wasl-monitor-check'],
  ['wasl-ops-check.ts', 'wasl-ops-check'],
  ['wave7-license-inventory.ts', 'wave7-license-inventory'],
];

/** ⭐⭐⭐ The comparison of the text — the defect of the wave, as a shape. */
const TEXT_COMPARISON = /import\.meta\.(?:filename|url)\s*===\s*process\.argv\[1\]/;

for (const [index, entry] of TOOLS.entries()) {
  const file = entry[0];
  const moduleName = entry[1];
  const otherFile = TOOLS[(index + 1) % TOOLS.length]![0];

  test(`⭐⭐⭐ the entry point of ${file}`, async () => {
    const toolPath = path.join(TOOLS_DIR, file);
    const otherPath = path.join(TOOLS_DIR, otherFile);
    assert.ok(fs.existsSync(toolPath), `⭐⭐⭐ the tool ${file} is not on the disk`);

    // ⭐⭐⭐ THE IMPORT: it must not run the main path of the tool.
    const tool = await import(`../../tools/${moduleName}.ts`);
    assert.equal(
      typeof tool.isEntryPoint,
      'function',
      `⭐⭐⭐ the tool ${file} has no isEntryPoint ⇒ the entry point is not detected`,
    );

    // ⭐⭐⭐ THE REAL PATH OF THE TOOL (this is what import.meta.filename holds).
    const realTool = fs.realpathSync(toolPath);

    const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-w14f-'));
    try {
      const link = path.join(scratch, `${file}.link`);
      fs.symlinkSync(toolPath, link);
      const dotted = `${TOOLS_DIR}${path.sep}.${path.sep}${file}`;

      // ⭐⭐⭐ ② THE OLD COMPARISON WAS BLIND: the text of the path is
      // ⭐⭐⭐ different ⇒ so the tool answered nothing and it exited zero.
      assert.notEqual(
        realTool,
        link,
        `⭐⭐⭐ the link is the real path ⇒ the old comparison could see it`,
      );
      assert.notEqual(
        realTool,
        dotted,
        `⭐⭐⭐ the dotted path is the real path ⇒ the old comparison could see it`,
      );

      // ⭐⭐⭐ ① THE TOOL KNOWS ITS OWN PATH — by every path that points at it.
      assert.equal(
        tool.isEntryPoint(toolPath),
        true,
        `⭐⭐⭐ the tool ${file} does not recognize its own path`,
      );
      assert.equal(
        tool.isEntryPoint(dotted),
        true,
        `⭐⭐⭐ the tool ${file} does not recognize a path that carries a dot`,
      );
      assert.equal(
        tool.isEntryPoint(link),
        true,
        `⭐⭐⭐ the tool ${file} does not recognize a link to itself`,
      );

      // ⭐⭐⭐ ③ THE TOOL NEVER ANSWERS FOR ANOTHER FILE AND NEVER
      // ⭐⭐⭐ ANSWERS WHEN IT IS ONLY IMPORTED.
      assert.equal(
        tool.isEntryPoint(otherPath),
        false,
        `⭐⭐⭐ the tool ${file} thinks that another file is it`,
      );
      assert.equal(
        tool.isEntryPoint(import.meta.filename),
        false,
        `⭐⭐⭐ the tool ${file} fires when it is only imported`,
      );
      assert.equal(
        tool.isEntryPoint(undefined),
        false,
        `⭐⭐⭐ the tool ${file} answers without an argument`,
      );
    } finally {
      fs.rmSync(scratch, { recursive: true, force: true });
    }

    // ⭐⭐⭐ ④ THE COMPARISON OF THE TEXT IS GONE.
    const source = fs.readFileSync(toolPath, 'utf8');
    assert.doesNotMatch(
      source,
      TEXT_COMPARISON,
      `⭐⭐⭐ the tool ${file} still compares its own path as text`,
    );
  });
}
