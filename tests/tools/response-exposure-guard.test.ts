// ============================================================
// WASL AI — wave 6 / w6-5 — the test of the guard of the exposure
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ THE REAL TREE IS CLEAN: the guard exits 0 on the tree
//      of the repository and it PRINTS the number of the sites of
//      the answer that it checked;
//   ② ⭐⭐⭐ AN UNJUSTIFIED LEAK BREAKS THE EXIT CODE: on a scratch
//      tree that the test writes by itself (a sensitive field with
//      no written reason) the guard exits 1;
//   ③ ⭐⭐⭐ THE PUBLIC FIELD IS NOT THE SENSITIVE FIELD: `id` and
//      `status` are `public_safe`, and `email` and `passcode_hash`
//      are not;
//   ④ ⭐⭐⭐ THE MACHINE TABLE ANSWERS THE SAME: the `--json` output
//      carries the class of every field, the file, the line and the
//      role that receives it.
// ⛔ Local files only (no database, no network, no server, no port).
// ⛔ The scratch tree lives INSIDE the folder of the test and it is
//    removed by the test itself.
// ⭐⭐⭐ EVERY VALUE IN THIS FILE IS FAKE: the names of the columns
//   and of the tables are invented, and no address of a person
//   lives here (the example address is `@example.invalid`).
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { FIELD_OWNERS, runGuard, type ExposureClass } from '../../tools/response-exposure-guard.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** ⭐⭐⭐ The tool, on the path that mirrors the repository. */
const TOOL = path.resolve(HERE, '..', '..', 'tools', 'response-exposure-guard.ts');

/**
 * ⭐⭐⭐ The root of the repository (the folder that holds
 *   `server/api/server.ts`) ⇒ ⇒ the test reads the real tree and
 *   ⭐⭐⭐ never writes inside it.
 */
function findRoot(): string {
  const candidates = [
    path.resolve(HERE, '..', '..'),
    path.resolve(HERE, '..', '..', '..'),
    process.cwd(),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate, 'server', 'api', 'server.ts'))) return candidate;
  }
  throw new Error('the root of the repository was not found');
}

const ROOT = findRoot();

// ------------------------------------------------------------ the helpers

/** ⭐⭐⭐ Run the tool as a process ⇒ the exit code is OBSERVED. */
function runTool(args: readonly string[]): {
  readonly status: number;
  readonly stdout: string;
  readonly stderr: string;
} {
  try {
    const stdout = execFileSync(
      process.execPath,
      ['--experimental-strip-types', TOOL, ...args],
      { encoding: 'utf8', cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] },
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

/** ⭐⭐⭐ The report of the tool, read from its `--json` output. */
interface Exposure {
  readonly field: string;
  readonly classification: ExposureClass;
  readonly file: string;
  readonly line: number;
  readonly roles: readonly string[];
  readonly reason: string;
}

function readReport(root: string): {
  readonly status: number;
  readonly stdout: string;
  readonly exposures: readonly Exposure[];
  readonly buildSites: number;
} {
  const run = runTool(['--root', root, '--json']);
  let parsed: {
    readonly buildSites?: number;
    readonly exposures?: readonly Exposure[];
  } = {};
  try {
    parsed = JSON.parse(run.stdout) as { readonly buildSites?: number; readonly exposures?: readonly Exposure[] };
  } catch {
    parsed = {};
  }
  return {
    status: run.status,
    stdout: run.stdout,
    exposures: parsed.exposures ?? [],
    buildSites: parsed.buildSites ?? 0,
  };
}

// ------------------------------------------------------------ the scratch tree

/** ⭐⭐⭐ The list of the sensitive fields of the scratch tree (fake). */
const SCRATCH_LOG = `// scratch · the list of the sensitive fields (fake).
export const SENSITIVE_FIELDS: ReadonlySet<string> = new Set(['email']);
`;

/** ⭐⭐⭐ The roles of the scratch tree (fake · the capability of the contact). */
const SCRATCH_CAPABILITY = `// scratch · the capabilities of the roles (fake).
export const CONVERSATION_LIST_CAPABILITY = 'conversation.read';

export const ROLE_CAPABILITIES = {
  owner: Object.freeze(['conversation.read', 'customer.manage']),
  viewer: Object.freeze(['conversation.read']),
};
`;

/** ⭐⭐⭐ The operations of the scratch tree (fake · the same shape as the core). */
const SCRATCH_AUTHORIZATION = `// scratch · the map of the operations (fake).
export const LOCAL_AUTHORIZATION_OPERATIONS: Readonly<Record<string, string>> = Object.freeze({
  'conversation.list': CONVERSATION_LIST_CAPABILITY,
});
`;

/**
 * ⭐⭐⭐ The query of the scratch tree.
 *   ⭐⭐⭐ It carries a PUBLIC column (`id` · `status`), a SENSITIVE
 *   ⭐⭐⭐ column (`email`) and a CREDENTIAL (`passcode_hash`).
 */
const SCRATCH_QUERY = `// scratch · the rows that the answer carries (fake).
export interface CustomerRow {
  readonly id: string;
  readonly email: string | null;
  readonly status: string;
  readonly passcode_hash: string | null;
}

export async function listCustomers(
  uow: UnitOfWork,
  tenantId: string,
): Promise<{ readonly rows: readonly CustomerRow[] }> {
  const result = await uow.query(
    \`select id, email, status, passcode_hash from customers where tenant_id = $1\`,
    [tenantId],
  );
  return { rows: result.rows as readonly CustomerRow[] };
}
`;

/** ⭐⭐⭐ The API of the scratch tree (fake). */
const SCRATCH_API = `// scratch · the API that builds the answers (fake).
export class Server {
  async #readCustomers(context: RequestContext): Promise<JsonResponse> {
    const decision = this.#authorize(context, 'conversation.list');
    if (!decision.allowed) {
      return { status: 403, body: { ok: false, error: { code: decision.code } } };
    }
    const rows = await UnitOfWork.run(this.#pool, context.session.tenantId, (uow) =>
      listCustomers(uow, context.session.tenantId),
    );
    return { status: 200, body: { ok: true, customers: rows.rows } };
  }
}
`;

/** ⭐⭐⭐ Write the scratch tree and run the test on it. */
function withScratchTree(run: (root: string) => void): void {
  const scratch = fs.mkdtempSync(path.join(HERE, '.exposure-'));
  try {
    const files: readonly (readonly [string, string])[] = [
      ['server/log.ts', SCRATCH_LOG],
      ['src/core/capability.ts', SCRATCH_CAPABILITY],
      ['src/core/authorization.ts', SCRATCH_AUTHORIZATION],
      ['server/crm/queries.ts', SCRATCH_QUERY],
      ['server/api/server.ts', SCRATCH_API],
    ];
    for (const [relative, content] of files) {
      const full = path.join(scratch, relative);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, content, 'utf8');
    }
    run(scratch);
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
}

// ------------------------------------------------------------ the tests

test('w6-5) the guard of the exposure of the responses', async (t) => {
  await t.test('⭐⭐⭐ ⑴ the real tree is clean and the count of the sites is printed', () => {
    const run = runTool(['--root', ROOT]);
    assert.equal(run.status, 0, `the tree of the repository must be clean:\n${run.stdout}\n${run.stderr}`);
    const counted = /(\d+) build sites/.exec(run.stdout);
    assert.notEqual(counted, null, `the output does not count the sites:\n${run.stdout}`);
    const sites = Number(counted![1]);
    assert.ok(sites > 0, `the count of the sites is not a positive number: ${sites}`);
    assert.ok(
      run.stdout.includes(`${sites} build sites`),
      `the output does not print the count of the sites: ${run.stdout}`,
    );
    assert.ok(
      run.stdout.includes('fields'),
      `the output does not count the fields:\n${run.stdout}`,
    );
  });

  await t.test('⭐⭐⭐ ⑵ a sensitive field without a written reason breaks the exit code', () => {
    withScratchTree((scratch) => {
      const run = runTool(['--root', scratch]);
      assert.equal(run.status, 1, `the unjustified leak must break the exit code:\n${run.stdout}`);
      assert.match(run.stdout, /leaked/, 'the output names the class of the leak');
      assert.match(run.stdout, /email/, 'the output names the field that leaks');
      assert.match(
        run.stdout,
        /server[\\/]crm[\\/]queries\.ts:\d+/,
        `the output names the file and the line of the leak:\n${run.stdout}`,
      );
      assert.match(
        run.stdout,
        /the role\(s\) .* reach the field without holding/,
        `the output names the role that receives the field without the capability:\n${run.stdout}`,
      );
      assert.doesNotMatch(
        run.stdout,
        /the written reason/,
        'a leak without a written reason carries NO written reason',
      );
      assert.match(
        run.stdout,
        /unjustified/,
        `the output counts the unjustified leaks:\n${run.stdout}`,
      );
    });
  });

  await t.test('⭐⭐⭐ ⑶ the public field is told from the sensitive field', () => {
    withScratchTree((scratch) => {
      const report = readReport(scratch);
      assert.equal(report.status, 1, 'the scratch tree carries an unjustified leak');
      const classOf = (field: string): ExposureClass | undefined =>
        report.exposures.find((entry) => entry.field === field)?.classification;
      assert.equal(classOf('id'), 'public_safe', 'the identifier is a public field');
      assert.equal(classOf('status'), 'public_safe', 'the state is a public field');
      assert.equal(classOf('email'), 'leaked', 'the address of a person is not a public field');
      assert.equal(classOf('passcode_hash'), 'leaked', 'the hash of a passcode is not a public field');
      // ⭐⭐⭐ the class of the tool is the class of the table of the owners.
      assert.equal(FIELD_OWNERS['email'], 'customer.manage', 'the address belongs to the contact');
      assert.equal(FIELD_OWNERS['passcode_hash'], 'never', 'a credential never reaches an answer');
      assert.equal(FIELD_OWNERS['id'], undefined, 'the identifier has no owner');
    });
  });

  await t.test('⭐⭐⭐ ⑷ the machine table answers the same as the text', () => {
    const report = readReport(ROOT);
    assert.equal(report.status, 0, 'the tree of the repository is clean');
    assert.ok(report.buildSites > 0, 'the machine table counts the sites');
    for (const entry of report.exposures) {
      assert.ok(entry.file !== '', 'every entry names the file that declares the field');
      assert.ok(entry.line > 0, 'every entry names the line that declares the field');
      assert.ok(entry.reason !== '', 'every entry carries the reason of its class');
      assert.ok(
        ['leaked', 'role_scoped', 'public_safe'].includes(entry.classification),
        `the class of the entry is one of the three: ${entry.classification}`,
      );
    }
    const email = report.exposures.filter((entry) => entry.field === 'email');
    assert.ok(email.length > 0, 'the address of a customer reaches an answer of the real tree');
    for (const entry of email) {
      assert.notEqual(entry.classification, 'public_safe', 'the address is never a public field');
      assert.ok(entry.roles.length > 0, 'the entry names the role that receives the field');
    }
  });

  await t.test('⭐⭐⭐ ⑸ the exit code is the contract of the tool', () => {
    const clean = runGuard(['--root', ROOT]);
    assert.equal(clean, 0, 'the tree of the repository is clean');
    const missing = runGuard(['--root', path.join(HERE, 'a-path-that-is-not-here')]);
    assert.equal(missing, 2, 'a path that does not exist is the exit code 2');
    const unknown = runGuard(['--not-an-argument']);
    assert.equal(unknown, 2, 'an argument that the tool does not know is the exit code 2');
  });
});
