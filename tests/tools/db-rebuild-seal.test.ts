// ============================================================
// WASL AI — WAVE 08 (w8-6) — the seal of the rebuild
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES (every proof is LOCAL — no database)
//   ① the refusal WITHOUT any consent: its code, its message, and the
//     exit code of the COMMAND itself,
//   ② the refusal with ONE consent (`--yes`): the code, the message
//     that NAMES the missing consent, and the exit code of the COMMAND
//     itself,
//   ③ the two consents OPEN the seal and NO deletion is executed: the
//     function that drops the database refuses while the second
//     consent is missing ⇒ it never opens a connection,
//   ④ the FAIL-CLOSED order: the consent is checked BEFORE the DROP
//     (the source of the tool proves the order),
//   ⑤ the LOCK of the name of the database: a free value of the
//     environment is refused and the closed list is the only door,
//   ⑥ the exit codes are DERIVED from the tool (the test reads the
//     codes of the tool and uses them — they are never written twice).
//
// ⛔ NO DATABASE · NO SERVER · NO NETWORK.
// ⛔ The test never executes a deletion: the command is started with
//   ONE consent only (it refuses before it touches anything), and the
//   function that drops the database is never called with the two
//   consents.
//
// ⭐⭐ THE PATHS OF THE TEST
//   ⭐ `TOOLS_DIR` is a CONSTANT of the test ⇒ the folder of the
//     tools is never written as a path of the project.
//   ⭐ The test runs inside the repository (the file of the tool is
//     beside it) and, when it runs outside, it falls back to the
//     read-only checkout of the project (`WASL_REPO_ROOT` or the
//     sibling `wasl-ai`).
// ============================================================

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import {
  REBUILD_ALLOW_LIVE_FLAG,
  REBUILD_ALLOWED_DATABASES,
  REBUILD_CODES,
  REBUILD_EXIT_CODES,
  REBUILD_YES_FLAG,
  RebuildRefusalError,
  assertRebuildAllowed,
  parseRebuildCli,
  quoteIdent,
  rebuildDatabase,
  rebuildExitCodeOf,
  rebuildHintOf,
} from '../../tools/wasl-db-rebuild.ts';

// ⭐⭐⭐ THE PATHS (a constant of the test — never a path of the project).
const TOOLS_DIR = 'tools';
const TOOL_FILE = 'wasl-db-rebuild.ts';
const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..');
const TOOL_PATH = path.join(REPO_ROOT, TOOLS_DIR, TOOL_FILE);

/** ⭐⭐ The file of the repository when the test runs beside it. */
function repoFileOf(relative: string): string | null {
  const candidates = [
    path.join(REPO_ROOT, relative),
    path.join(process.env['WASL_REPO_ROOT'] ?? '', relative),
    path.resolve(REPO_ROOT, '..', '..', 'wasl-ai', relative),
  ];
  for (const candidate of candidates) {
    if (candidate !== '' && fs.existsSync(candidate)) return candidate;
  }
  return null;
}

/** ⭐⭐ The source of the tool (the test READS the tool). */
const SOURCE = fs.readFileSync(TOOL_PATH, 'utf8');

/** ⭐⭐⭐ Run the command of the tool and give the result back. */
function runTool(...args: string[]): { readonly status: number | null; readonly stderr: string } {
  const result = spawnSync(process.execPath, ['--experimental-strip-types', TOOL_PATH, ...args], {
    encoding: 'utf8',
    env: { ...process.env },
  });
  return { status: result.status, stderr: result.stderr };
}

// ⭐⭐⭐ ① the tool and its contract are on the disk
test('⭐⭐⭐ the tool is on the disk and it declares its own contract', () => {
  assert.ok(fs.existsSync(TOOL_PATH), 'the tool of the rebuild must be on the disk');
  assert.match(SOURCE, /export const REBUILD_EXIT_CODES/);
  assert.match(SOURCE, /export const REBUILD_CODES/);
  assert.match(SOURCE, /export const REBUILD_ALLOWED_DATABASES: readonly string\[\] = Object\.freeze\(\[/);
});

// ⭐⭐⭐ ② the refusal WITHOUT any consent
test('⭐⭐⭐ without any consent the rebuild refuses and it names the first consent', () => {
  let refusal: unknown = null;
  try {
    assertRebuildAllowed({ yes: false, allowLive: false });
  } catch (error) {
    refusal = error;
  }
  assert.ok(refusal instanceof RebuildRefusalError, 'the refusal must be a thrown error with a code');
  assert.equal(refusal.code, REBUILD_CODES.needsYes);
  assert.equal(rebuildExitCodeOf(refusal), REBUILD_EXIT_CODES.missingFirstConsent);
  const hint = rebuildHintOf(refusal);
  assert.ok(hint !== null && hint.includes(REBUILD_YES_FLAG), 'the message must name the consent that is missing');
});

// ⭐⭐⭐ ③ the refusal with ONE consent (the second one is missing)
test('⭐⭐⭐ with one consent the rebuild refuses and it names the second consent', () => {
  let refusal: unknown = null;
  try {
    assertRebuildAllowed({ yes: true, allowLive: false });
  } catch (error) {
    refusal = error;
  }
  assert.ok(refusal instanceof RebuildRefusalError);
  assert.equal(refusal.code, REBUILD_CODES.needsAllowLive);
  assert.equal(rebuildExitCodeOf(refusal), REBUILD_EXIT_CODES.missingSecondConsent);
  const hint = rebuildHintOf(refusal);
  assert.ok(
    hint !== null && hint.includes(REBUILD_ALLOW_LIVE_FLAG),
    'the message must name the second consent that is missing',
  );
});

// ⭐⭐⭐ ④ the two consents OPEN the seal
test('⭐⭐⭐ with the two consents the seal opens', () => {
  assert.doesNotThrow(() => assertRebuildAllowed({ yes: true, allowLive: true }));
});

// ⭐⭐⭐ ⑤ the exit codes of the COMMAND itself (the codes are derived)
test('⭐⭐⭐ the command refuses without a consent and its exit code is its own', () => {
  const withoutConsent = runTool();
  assert.equal(withoutConsent.status, REBUILD_EXIT_CODES.missingFirstConsent);
  assert.match(withoutConsent.stderr, new RegExp(REBUILD_CODES.needsYes));
  assert.match(withoutConsent.stderr, new RegExp(REBUILD_YES_FLAG));

  const oneConsent = runTool(REBUILD_YES_FLAG);
  assert.equal(oneConsent.status, REBUILD_EXIT_CODES.missingSecondConsent);
  assert.match(oneConsent.stderr, new RegExp(REBUILD_CODES.needsAllowLive));
  assert.match(oneConsent.stderr, new RegExp(REBUILD_ALLOW_LIVE_FLAG));
});

// ⭐⭐⭐ ⑥ a typo of the second consent is never a silent refusal
test('⭐⭐⭐ a flag that the tool does not know is reported', () => {
  const cli = parseRebuildCli([REBUILD_YES_FLAG, '--allow-lve']);
  assert.equal(cli.allowLive, false, 'a typo must not open the seal');
  assert.deepEqual([...cli.unknownFlags], ['--allow-lve']);

  const command = runTool(REBUILD_YES_FLAG, '--allow-lve');
  assert.equal(command.status, REBUILD_EXIT_CODES.unknownFlag);
  assert.match(command.stderr, new RegExp(REBUILD_CODES.unknownFlag));
});

// ⭐⭐⭐ ⑦ the FAIL-CLOSED order (the consent is checked before the DROP)
test('⭐⭐⭐ the consent is checked before the drop and before any connection', () => {
  const start = SOURCE.indexOf('export async function rebuildDatabase');
  assert.ok(start > 0, 'the tool must declare the function that drops the database');
  const body = SOURCE.slice(start, SOURCE.indexOf('\n}\n', start));
  const consentAt = body.indexOf('assertRebuildAllowed(options)');
  const connectionAt = body.indexOf('createPool(');
  const dropAt = body.indexOf('drop database');
  assert.ok(consentAt > 0, 'the function that drops the database must check the consent');
  assert.ok(connectionAt > 0 && dropAt > 0, 'the function must open a connection and drop the database');
  assert.ok(consentAt < connectionAt, 'the consent must be checked BEFORE the first connection');
  assert.ok(consentAt < dropAt, 'the consent must be checked BEFORE the drop');
});

// ⭐⭐⭐ ⑧ the function that drops the database refuses WITHOUT a connection
test('⭐⭐⭐ the function that drops the database refuses while the second consent is missing', async () => {
  await assert.rejects(
    () => rebuildDatabase({ yes: true, allowLive: false }),
    (error: unknown) => {
      assert.ok(error instanceof RebuildRefusalError);
      assert.equal(error.code, REBUILD_CODES.needsAllowLive);
      return true;
    },
    'the function must refuse before it opens a connection',
  );
});

// ⭐⭐⭐ ⑨ the LOCK of the name of the database
test('⭐⭐⭐ the name of the database is locked: a free value of the environment is refused', () => {
  assert.equal(quoteIdent('wasl_local'), '"wasl_local"');
  for (const name of ['wasl_staging', 'postgres', 'wasl_local_evil', 'other']) {
    assert.throws(
      () => quoteIdent(name),
      (error: unknown) => {
        assert.ok(error instanceof RebuildRefusalError);
        assert.equal(error.code, REBUILD_CODES.databaseNameNotAllowed);
        return true;
      },
      `the name «${name}» must be refused`,
    );
  }
  assert.throws(() => quoteIdent('evil"; drop database postgres; --'));
});

// ⭐⭐⭐ ⑩ the closed list is the only door (and it holds the declared names)
test('⭐⭐⭐ the closed list holds the names that the project declares', () => {
  const config = repoFileOf('server/config.ts');
  const safety = repoFileOf('server/backup/safety.ts');
  assert.ok(config !== null, 'the configuration of the server must be reachable');
  assert.ok(safety !== null, 'the policy of the backup must be reachable');

  const defaultName = fs.readFileSync(config, 'utf8').match(/DEFAULT_DB_NAME\s*=\s*'([a-z0-9_]+)'/)?.[1];
  const scratchName = fs
    .readFileSync(safety, 'utf8')
    .match(/DEFAULT_SCRATCH_DATABASE\s*=\s*'([a-z0-9_]+)'/)?.[1];
  assert.ok(defaultName !== undefined, 'the default name of the application must be declared');
  assert.ok(scratchName !== undefined, 'the name of the drills must be declared');
  assert.ok(
    REBUILD_ALLOWED_DATABASES.includes(defaultName),
    'the closed list must hold the default name of the application',
  );
  assert.ok(
    REBUILD_ALLOWED_DATABASES.includes(scratchName),
    'the closed list must hold the name of the drills',
  );
});

// ⭐⭐⭐ ⑪ the exit codes are distinct (a refusal is never a success)
test('⭐⭐⭐ every refusal has its own exit code', () => {
  const codes = [
    REBUILD_EXIT_CODES.ok,
    REBUILD_EXIT_CODES.failed,
    REBUILD_EXIT_CODES.missingFirstConsent,
    REBUILD_EXIT_CODES.missingSecondConsent,
    REBUILD_EXIT_CODES.unknownFlag,
    REBUILD_EXIT_CODES.databaseNameNotAllowed,
  ];
  assert.equal(new Set(codes).size, codes.length, 'two refusals must not share an exit code');
  assert.equal(REBUILD_EXIT_CODES.ok, 0);
  assert.notEqual(REBUILD_EXIT_CODES.missingSecondConsent, REBUILD_EXIT_CODES.failed);
});
