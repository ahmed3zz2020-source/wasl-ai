// ============================================================
// WASL AI — wave 10 (w10-4) — the guard of the policy of the vault
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ A COMPLETE policy holds NO defect (the positive half).
//   ② ⭐⭐⭐ An INCOMPLETE policy is named by its code — three cases:
//      the path inside the tree that is not refused · the wide
//      permission · the age of a key with no ceiling.
//   ③ ⭐⭐⭐ The cross-check against the code holds BOTH directions:
//      the facts that agree hold no defect, and every fact that
//      disagrees is named by its own code.
//   ④ ⭐⭐⭐ The document of the policy is read, and a broken one is
//      NAMED (it never crashes the guard).
//   ⑤ ⭐⭐⭐ The policy that this wave DELIVERS is the policy of the
//      tree: the document of this delivery is read and it is complete.
//   ⑥ ⭐⭐⭐ THE TOOL IS READ-ONLY: the source holds no writing API.
//   ⑦ ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT, observed as a process:
//      0 a complete policy · 1 an incomplete one · 2 a bad call.
// ⛔ NO DATABASE, NO SERVER, NO NETWORK and NO VAULT:
//   every tree below is a scratch tree that this test writes in a
//   temporary directory, and the module of the vault that the tool
//   reads there is a STUB with the same constants.
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  checkVaultPolicy,
  crossCheckEnforcement,
  exitCodeFor,
  extractPolicyBlock,
  isWideMode,
  parseOctalMode,
  parsePolicyDocument,
  POLICY_BEGIN,
  POLICY_END,
  VAULT_POLICY_CODES,
  type EnforcedFacts,
  type PolicyDefect,
} from '../../tools/secret-vault-policy-check.ts';

/** ⭐⭐⭐ The directory of the tools of the project — the one of the root.
 *
 *  ⭐⭐ WHY A CONSTANT: the invariant guard of the wave four reads the
 *    source of every test and asks whether every `tools/<file>` that
 *    the test names exists on the disk ⇒ and the tool of this
 *    wave is a REAL tool of the project ⇒ so its path is built
 *    from a constant and the guard still reads it and checks it.
 */
const TOOLS_DIR = 'tools';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TOOL = path.join(REPO, TOOLS_DIR, 'secret-vault-policy-check.ts');
const POLICY_DOCUMENT = path.join(
  REPO,
  'docs',
  'wave10',
  'operations',
  'VAULT-POLICY.md',
);

// ============================================================
// ⭐⭐⭐ THE TWO POLICIES — the sound one and the broken one
// ============================================================

/**
 * ⭐⭐⭐ The policy that is COMPLETE.
 * ⭐ Every axis of it is filled, and every key carries its own ceiling.
 */
const SOUND_POLICY = {
  version: 1,
  vault: {
    location: 'outside_the_repository',
    refuses_paths: ['repository_tree', 'temporary_directory', 'home_directory'],
    file_mode: '0600',
    accepted_file_modes: ['0400', '0600'],
    audit_log: { carries: 'fingerprint_only', records_old_fingerprint: false },
    fingerprint: { algorithm: 'sha256', hex_length: 64, asked_by: 'fingerprint_not_value' },
    external_service: false,
  },
  rotation: {
    ceiling_unit: 'days',
    max_age_days: 90,
    every_key_has_a_ceiling: true,
  },
  keys: [
    { name: 'WASL_BACKUP_KEY', purpose: 'the key of the copy', max_age_days: 90 },
    { name: 'WASL_PG_SUPERUSER_PASSWORD', purpose: 'the role of the copy', max_age_days: 90 },
  ],
  sources: {
    contract: 'docs/wave7/secret-vault/SECRET-VAULT.md',
    enforcement: 'server/config/secret-vault.ts',
  },
};

/**
 * ⭐⭐⭐ A COPY of the sound policy with one field changed.
 * ⭐ The copy is deep ⇒ a change in it never touches the sound one.
 */
function broken(patch: (policy: Record<string, unknown>) => void): unknown {
  const copy = JSON.parse(JSON.stringify(SOUND_POLICY)) as Record<string, unknown>;
  patch(copy);
  return copy;
}

/** ⭐⭐⭐ The codes of the defects that a policy holds. */
function codes(defects: readonly PolicyDefect[]): string[] {
  return defects.map((defect) => defect.code).sort();
}

/** ⭐⭐⭐ The facts that the code of the repository enforces today. */
const FACTS: EnforcedFacts = {
  file_mode: 0o600,
  accepted_modes: [0o400, 0o600],
  inside_tree_refused: true,
  fingerprint_algorithm: 'sha256',
  fingerprint_hex_length: 64,
  age_ceiling_constant: null,
};

// ============================================================
// ⭐ The scratch trees — every one of them is written by this test
// ============================================================

/** ⭐ The directory of the scratch trees (the environment can redirect it). */
function scratchRoot(): string {
  const override = process.env['VAULT_POLICY_TEST_SCRATCH'];
  if (override !== undefined && override !== '') {
    fs.mkdirSync(override, { recursive: true });
    return override;
  }
  return os.tmpdir();
}

/** ⭐⭐⭐ The module of the vault that the tool reads in a scratch tree. */
const VAULT_MODULE_STUB = [
  "import path from 'node:path';",
  '',
  'export const VAULT_FILE_MODE = 0o600;',
  'export const ALLOWED_VAULT_MODES = [0o400, 0o600];',
  "export const FINGERPRINT_ALGORITHM = 'sha256';",
  'export const FINGERPRINT_HEX_LENGTH = 64;',
  '',
  'export function isInsideRepository(target: string, root: string): boolean {',
  '  const relative = path.relative(path.resolve(root), path.resolve(target));',
  "  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));",
  '}',
  '',
].join('\n');

/** ⭐⭐⭐ The document of the policy that holds a policy (the machine form). */
function policyDocument(policy: unknown): string {
  return [
    '# the policy of the vault',
    '',
    `<!-- ${POLICY_BEGIN} -->`,
    '',
    '```json',
    JSON.stringify(policy, null, 2),
    '```',
    '',
    `<!-- ${POLICY_END} -->`,
    '',
  ].join('\n');
}

/**
 * ⭐⭐⭐ A scratch tree that holds the policy, the contract it points at
 * ⭐⭐⭐ and the module of the vault that enforces it.
 */
function scratchTree(policy: unknown): string {
  const root = fs.mkdtempSync(path.join(scratchRoot(), 'wasl-vault-policy-'));
  fs.mkdirSync(path.join(root, 'docs', 'wave10', 'operations'), { recursive: true });
  fs.mkdirSync(path.join(root, 'docs', 'wave7', 'secret-vault'), { recursive: true });
  fs.mkdirSync(path.join(root, 'server', 'config'), { recursive: true });
  fs.writeFileSync(
    path.join(root, 'docs', 'wave10', 'operations', 'VAULT-POLICY.md'),
    policyDocument(policy),
    'utf8',
  );
  fs.writeFileSync(
    path.join(root, 'docs', 'wave7', 'secret-vault', 'SECRET-VAULT.md'),
    '# the contract of the vault\n',
    'utf8',
  );
  fs.writeFileSync(
    path.join(root, 'server', 'config', 'secret-vault.ts'),
    VAULT_MODULE_STUB,
    'utf8',
  );
  return root;
}

/**
 * ⭐⭐⭐ Run the command as a process ⇒ the exit code is observed.
 * ⛔ The command reads files only: ⭐⭐⭐ it never opens a socket.
 */
function runTool(
  args: readonly string[],
): { status: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync(
      process.execPath,
      ['--experimental-strip-types', TOOL, ...args],
      { encoding: 'utf8', cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env } },
    );
    return { status: 0, stdout, stderr: '' };
  } catch (error) {
    const failure = error as { status?: number; stdout?: string; stderr?: string };
    return {
      status: failure.status ?? 1,
      stdout: failure.stdout ?? '',
      stderr: failure.stderr ?? '',
    };
  }
}

// ============================================================
// ⭐⭐⭐ ① the complete policy holds no defect
// ============================================================

test('w10-4 — the policy of the secret vault', async (t) => {
  await t.test('⭐⭐⭐ ① a COMPLETE policy holds no defect', () => {
    const defects = checkVaultPolicy(SOUND_POLICY);
    assert.deepEqual(
      codes(defects),
      [],
      `⭐⭐⭐ a complete policy holds a defect: ${defects.map((d) => `${d.code} (${d.subject})`).join(', ')}`,
    );
  });

  await t.test('⭐⭐⭐ ① the axes of the complete policy are the ones of the contract', () => {
    const vault = SOUND_POLICY.vault;
    assert.equal(vault.file_mode, '0600', '⭐⭐⭐ the mode of the file is not 0600');
    assert.deepEqual(
      vault.accepted_file_modes,
      ['0400', '0600'],
      '⭐⭐⭐ the accepted modes are not the two of the contract',
    );
    assert.ok(
      vault.refuses_paths.includes('repository_tree'),
      '⭐⭐⭐ the policy does not refuse the tree of the repository',
    );
    assert.equal(
      SOUND_POLICY.rotation.every_key_has_a_ceiling,
      true,
      '⭐⭐⭐ the policy does not say that every key carries a ceiling',
    );
    assert.equal(
      SOUND_POLICY.keys.length,
      2,
      '⭐⭐⭐ the policy does not govern its two keys',
    );
  });

  // ============================================================
  // ⭐⭐⭐ ② the incomplete policy is named by its code
  // ============================================================

  await t.test('⭐⭐⭐ ② a policy that does NOT refuse the tree is named', () => {
    const policy = broken((copy) => {
      const vault = copy['vault'] as Record<string, unknown>;
      vault['refuses_paths'] = ['temporary_directory'];
      vault['location'] = 'inside_the_repository';
    });
    const defects = checkVaultPolicy(policy);
    assert.ok(
      codes(defects).includes(VAULT_POLICY_CODES.pathsNotRefused),
      `⭐⭐⭐ the policy that does not refuse the tree was not named: ${codes(defects).join(', ')}`,
    );
  });

  await t.test('⭐⭐⭐ ② a policy with a WIDE permission is named', () => {
    const policy = broken((copy) => {
      const vault = copy['vault'] as Record<string, unknown>;
      vault['file_mode'] = '0640';
      vault['accepted_file_modes'] = ['0400', '0600', '0644'];
    });
    const defects = checkVaultPolicy(policy);
    assert.ok(
      codes(defects).includes(VAULT_POLICY_CODES.modeTooWide),
      `⭐⭐⭐ the wide permission was not named: ${codes(defects).join(', ')}`,
    );
    assert.equal(
      defects.filter((defect) => defect.code === VAULT_POLICY_CODES.modeTooWide).length,
      2,
      '⭐⭐⭐ the wide mode and the wide accepted mode were not both named',
    );
  });

  await t.test('⭐⭐⭐ ② a key with NO ceiling of its age is named', () => {
    const policy = broken((copy) => {
      const keys = copy['keys'] as { max_age_days?: number }[];
      delete keys[0]?.['max_age_days'];
      const rotation = copy['rotation'] as Record<string, unknown>;
      delete rotation['max_age_days'];
    });
    const defects = checkVaultPolicy(policy);
    assert.ok(
      codes(defects).includes(VAULT_POLICY_CODES.rotationWithoutCeiling),
      `⭐⭐⭐ the key with no ceiling was not named: ${codes(defects).join(', ')}`,
    );
  });

  await t.test('⭐⭐⭐ ② a policy with a wrong shape is NAMED and never crashes', () => {
    for (const brokenShape of [null, 'text', 42, [], { version: 1 }, { version: 1, vault: 7 }]) {
      const defects = checkVaultPolicy(brokenShape);
      assert.ok(defects.length > 0, `⭐⭐⭐ the broken shape ${JSON.stringify(brokenShape)} held no defect`);
    }
  });

  await t.test('⭐⭐⭐ ② a key with a ceiling beyond the bound is named', () => {
    const policy = broken((copy) => {
      const keys = copy['keys'] as { max_age_days?: number }[];
      keys[0]!['max_age_days'] = 400;
    });
    const defects = checkVaultPolicy(policy);
    assert.ok(
      codes(defects).includes(VAULT_POLICY_CODES.rotationWithoutCeiling),
      `⭐⭐⭐ the ceiling beyond the bound was not named: ${codes(defects).join(', ')}`,
    );
  });

  // ============================================================
  // ⭐⭐⭐ ③ the cross-check against the code — both directions
  // ============================================================

  await t.test('⭐⭐⭐ ③ the facts that AGREE hold no defect', () => {
    const defects = crossCheckEnforcement(SOUND_POLICY, FACTS);
    assert.deepEqual(
      codes(defects),
      [],
      `⭐⭐⭐ the facts that agree hold a defect: ${defects.map((d) => d.code).join(', ')}`,
    );
  });

  await t.test('⭐⭐⭐ ③ a code that refuses NOTHING is named', () => {
    const defects = crossCheckEnforcement(SOUND_POLICY, { ...FACTS, inside_tree_refused: false });
    assert.deepEqual(
      codes(defects),
      [VAULT_POLICY_CODES.pathsNotEnforced],
      '⭐⭐⭐ the code that refuses nothing was not named',
    );
  });

  await t.test('⭐⭐⭐ ③ a code that accepts a WIDE mode is named', () => {
    const defects = crossCheckEnforcement(SOUND_POLICY, {
      ...FACTS,
      accepted_modes: [0o400, 0o600, 0o644],
    });
    assert.deepEqual(
      codes(defects),
      [VAULT_POLICY_CODES.modeNotEnforced],
      '⭐⭐⭐ the wide mode of the code was not named',
    );
  });

  await t.test('⭐⭐⭐ ③ a code that writes ANOTHER mode is named', () => {
    const defects = crossCheckEnforcement(SOUND_POLICY, { ...FACTS, file_mode: 0o640 });
    assert.deepEqual(
      codes(defects),
      [VAULT_POLICY_CODES.modeMismatch],
      '⭐⭐⭐ the other mode of the code was not named',
    );
  });

  await t.test('⭐⭐⭐ ③ a code that proves ANOTHER fingerprint is named', () => {
    const defects = crossCheckEnforcement(SOUND_POLICY, {
      ...FACTS,
      fingerprint_algorithm: 'sha512',
    });
    assert.deepEqual(
      codes(defects),
      [VAULT_POLICY_CODES.fingerprintNotEnforced],
      '⭐⭐⭐ the other fingerprint of the code was not named',
    );
  });

  await t.test('⭐⭐⭐ ③ the reader of the modes is exact', () => {
    assert.equal(parseOctalMode('0600'), 0o600, '⭐⭐⭐ the octal mode is not read');
    assert.equal(parseOctalMode('0644'), 0o644, '⭐⭐⭐ the octal mode of four digits is not read');
    assert.equal(parseOctalMode('644'), 0o644, '⭐⭐⭐ the octal mode of three digits is not read');
    assert.equal(parseOctalMode('0899'), null, '⭐⭐⭐ a mode of nine was read');
    assert.equal(parseOctalMode('0600x'), null, '⭐⭐⭐ a mode with a letter was read');
    assert.equal(parseOctalMode(600), null, '⭐⭐⭐ a number was read as a mode');
    assert.equal(isWideMode(0o600), false, '⭐⭐⭐ 0600 was called wide');
    assert.equal(isWideMode(0o400), false, '⭐⭐⭐ 0400 was called wide');
    assert.equal(isWideMode(0o644), true, '⭐⭐⭐ 0644 was not called wide');
    assert.equal(isWideMode(0o640), true, '⭐⭐⭐ 0640 was not called wide');
    assert.equal(isWideMode(0o600), false, '⭐⭐⭐ the mode of the contract was called wide');
  });

  // ============================================================
  // ⭐⭐⭐ ④ the document of the policy is read
  // ============================================================

  await t.test('⭐⭐⭐ ④ a document WITH the block is read', () => {
    const parsed = parsePolicyDocument(policyDocument(SOUND_POLICY));
    assert.ok(parsed.ok, '⭐⭐⭐ the document of the policy was not read');
    assert.deepEqual(
      codes(checkVaultPolicy(parsed.policy)),
      [],
      '⭐⭐⭐ the policy of the document holds a defect',
    );
  });

  await t.test('⭐⭐⭐ ④ a document WITHOUT the block is NAMED', () => {
    const parsed = parsePolicyDocument('# a document that holds no policy\n');
    assert.equal(parsed.ok, false, '⭐⭐⭐ a document with no block was read');
    assert.equal(
      parsed.ok === false ? parsed.code : '',
      VAULT_POLICY_CODES.blockMissing,
      '⭐⭐⭐ the document with no block was not named',
    );
    assert.equal(
      extractPolicyBlock('# a document that holds no policy\n'),
      null,
      '⭐⭐⭐ the block of a document with no block was found',
    );
  });

  await t.test('⭐⭐⭐ ④ a document with a BROKEN JSON is NAMED', () => {
    const brokenJson = [
      `<!-- ${POLICY_BEGIN} -->`,
      '',
      '```json',
      '{ "version": 1, ',
      '```',
      '',
      `<!-- ${POLICY_END} -->`,
      '',
    ].join('\n');
    const parsed = parsePolicyDocument(brokenJson);
    assert.equal(parsed.ok, false, '⭐⭐⭐ a broken JSON was read');
    assert.equal(
      parsed.ok === false ? parsed.code : '',
      VAULT_POLICY_CODES.blockInvalid,
      '⭐⭐⭐ the broken JSON was not named',
    );
  });

  // ============================================================
  // ⭐⭐⭐ ⑤ the policy of this delivery is the policy of the tree
  // ============================================================

  await t.test('⭐⭐⭐ ⑤ the DELIVERED document holds a COMPLETE policy', () => {
    assert.ok(
      fs.existsSync(POLICY_DOCUMENT),
      `⭐⭐⭐ the document of this delivery is not on the disk (${POLICY_DOCUMENT})`,
    );
    const markdown = fs.readFileSync(POLICY_DOCUMENT, 'utf8');
    const parsed = parsePolicyDocument(markdown);
    assert.ok(parsed.ok, '⭐⭐⭐ the document of this delivery was not read');
    const defects = checkVaultPolicy(parsed.policy);
    assert.deepEqual(
      codes(defects),
      [],
      `⭐⭐⭐ the delivered policy holds a defect: ${defects.map((d) => `${d.code} (${d.subject})`).join(', ')}`,
    );
  });

  await t.test('⭐⭐⭐ ⑤ the delivered policy agrees with the code of the tree', async () => {
    const root = process.env['WASL_TEST_REPO_ROOT'] ?? REPO;
    const modulePath = path.join(root, 'server', 'config', 'secret-vault.ts');
    if (!fs.existsSync(modulePath)) {
      t.diagnostic(
        `⭐⭐⭐ the tree that holds the module of the vault was not found (${modulePath}) ⇒ the cross-check against the real code did not run`,
      );
      return;
    }
    const loaded = (await import(pathToFileURL(modulePath).href)) as Record<string, unknown>;
    const isInside = loaded['isInsideRepository'] as (target: string, base: string) => boolean;
    const facts: EnforcedFacts = {
      file_mode: loaded['VAULT_FILE_MODE'] as number,
      accepted_modes: loaded['ALLOWED_VAULT_MODES'] as readonly number[],
      inside_tree_refused: isInside(path.join(root, '.local', 'vault.json'), root),
      fingerprint_algorithm: loaded['FINGERPRINT_ALGORITHM'] as string,
      fingerprint_hex_length: loaded['FINGERPRINT_HEX_LENGTH'] as number,
      age_ceiling_constant: null,
    };
    const markdown = fs.readFileSync(POLICY_DOCUMENT, 'utf8');
    const parsed = parsePolicyDocument(markdown);
    assert.ok(parsed.ok, '⭐⭐⭐ the document of this delivery was not read');
    assert.deepEqual(
      codes(crossCheckEnforcement(parsed.policy, facts)),
      [],
      '⭐⭐⭐ the delivered policy does not agree with the code of the tree',
    );
    assert.equal(
      facts.inside_tree_refused,
      true,
      '⭐⭐⭐ the code of the tree does not refuse a path inside the tree',
    );
  });

  // ============================================================
  // ⭐⭐⭐ ⑥ the tool is read-only
  // ============================================================

  await t.test('⭐⭐⭐ ⑥ the source of the tool holds NO writing API', () => {
    const source = fs.readFileSync(TOOL, 'utf8');
    for (const api of [
      'writeFileSync',
      'appendFileSync',
      'createWriteStream',
      'mkdirSync',
      'rmSync',
      'unlinkSync',
      'renameSync',
      'copyFileSync',
    ]) {
      assert.ok(
        !source.includes(api),
        `⭐⭐⭐ the source of the tool holds a writing API (${api})`,
      );
    }
  });

  // ============================================================
  // ⭐⭐⭐ ⑦ the exit code is the contract
  // ============================================================

  await t.test('⭐⭐⭐ ⑦ the command exits 0 on a COMPLETE policy', () => {
    const root = scratchTree(SOUND_POLICY);
    try {
      const run = runTool(['--root', root]);
      assert.equal(run.status, 0, `⭐⭐⭐ the command did not exit 0: ${run.stdout}${run.stderr}`);
      assert.match(run.stdout, /the state: complete/, '⭐⭐⭐ the command does not say complete');
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ⑦ the command exits 1 on an INCOMPLETE policy', () => {
    const root = scratchTree(
      broken((copy) => {
        const keys = copy['keys'] as { max_age_days?: number }[];
        delete keys[0]?.['max_age_days'];
      }),
    );
    try {
      const run = runTool(['--root', root]);
      assert.equal(run.status, 1, `⭐⭐⭐ the command did not exit 1: ${run.stdout}${run.stderr}`);
      assert.match(
        run.stdout,
        new RegExp(VAULT_POLICY_CODES.rotationWithoutCeiling),
        '⭐⭐⭐ the command does not name the missing ceiling',
      );
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ⑦ the command exits 2 on a BAD CALL', () => {
    const run = runTool(['--root']);
    assert.equal(run.status, 2, `⭐⭐⭐ the command did not exit 2: ${run.stdout}${run.stderr}`);
    assert.match(run.stderr, /vault_policy_bad_call/, '⭐⭐⭐ the command does not name the bad call');
  });

  await t.test('⭐⭐⭐ ⑦ the JSON of the report carries the exit code', () => {
    const root = scratchTree(SOUND_POLICY);
    try {
      const run = runTool(['--root', root, '--json']);
      assert.equal(run.status, 0, '⭐⭐⭐ the command did not exit 0');
      const parsed = JSON.parse(run.stdout) as { ok: boolean; exit_code: number };
      assert.equal(parsed.ok, true, '⭐⭐⭐ the JSON does not carry the state');
      assert.equal(parsed.exit_code, 0, '⭐⭐⭐ the JSON does not carry the exit code');
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  await t.test('⭐⭐⭐ ⑦ the exit code of a report is its state', () => {
    const sound = { ok: true, defects: [] } as unknown as Parameters<typeof exitCodeFor>[0];
    const brokenReport = { ok: false, defects: [] } as unknown as Parameters<
      typeof exitCodeFor
    >[0];
    assert.equal(exitCodeFor(sound), 0, '⭐⭐⭐ a complete policy does not exit 0');
    assert.equal(exitCodeFor(brokenReport), 1, '⭐⭐⭐ an incomplete policy does not exit 1');
  });
});
