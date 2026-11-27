// ============================================================
// WASL AI — wave 8 (w8-2) — the export bundle of the privacy
// ------------------------------------------------------------
// ⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ THE SPEC DECLARES EVERY FIELD THE BUNDLE SENDS:
//      the fields of the schema `ExportBundle` in
//      `docs/api/openapi.yaml` are the fields the server really
//      builds — ⭐⭐ no field is missing and no field is extra;
//   ② ⭐⭐⭐ THE SERVER SENDS WHAT ITS TYPE SAYS: the object
//      literal that `exportTenantData` returns carries the fields
//      of the interface `ExportBundle` — the type and the payload
//      agree with each other;
//   ③ ⭐⭐⭐ EVERY FIELD THE SERVER ALWAYS SENDS IS REQUIRED in
//      the spec — the required list IS the list of the fields;
//   ④ ⭐⭐⭐ THE ITEMS OF `retentionPolicies` ARE THE FIELDS THE
//      SERVER SENDS — the schema `RetentionPolicy` is camelCase;
//   ⑤ ⭐⭐⭐ A FIELD THAT THE SPEC DOES NOT DECLARE is reported
//      (the negative case) — and so is a field the server never
//      sends;
//   ⑥ ⭐⭐⭐ THE GUARD OF THE DOCUMENTATION STAYS GREEN on the
//      delivered spec (the command is run as a process).
// ⛔ Local files only (no database, no network, no server).
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** ⭐⭐⭐ The root that mirrors the repository — the delivered spec lives here. */
const MIRROR_ROOT = path.resolve(HERE, '..', '..');

const SERVER_RELATIVE = path.join('server', 'policy', 'retention.ts');
const SPEC_RELATIVE = path.join('docs', 'api', 'openapi.yaml');
const TOOL_RELATIVE = path.join('tools', 'api-spec-drift.ts');

// ============================================================
// PART 1 — THE ROOTS
// ------------------------------------------------------------
// ⭐ The spec is read beside the test (the mirror of the
//   repository) and the server is read from the repository that
//   owns `server/policy/retention.ts` ⭐⭐ so the test works in
//   the tree of the repository and in the folder of the delivery.
// ⭐ The variable `WASL_REPO_ROOT` names the repository when the
//   two are not in the same tree.
// ============================================================

function hasFile(root: string, relative: string): boolean {
  return fs.existsSync(path.join(root, relative));
}

function ancestorsOf(start: string): string[] {
  const out: string[] = [];
  let current = start;
  while (true) {
    out.push(current);
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return out;
}

/** ⭐⭐⭐ The root that owns the source of the server (the repository). */
function findServerRoot(): string {
  const candidates = [
    ...(process.env['WASL_REPO_ROOT'] ? [process.env['WASL_REPO_ROOT']!] : []),
    MIRROR_ROOT,
    process.cwd(),
    ...ancestorsOf(MIRROR_ROOT),
    ...ancestorsOf(process.cwd()),
  ];
  for (const candidate of candidates) {
    if (hasFile(candidate, SERVER_RELATIVE)) return candidate;
  }
  throw new Error(
    `the root that owns ${SERVER_RELATIVE} was not found (looked at ${candidates.join(' · ')})`,
  );
}

/** ⭐⭐⭐ The root that owns the spec under test. */
function findSpecRoot(serverRoot: string): string {
  if (hasFile(MIRROR_ROOT, SPEC_RELATIVE)) return MIRROR_ROOT;
  if (hasFile(serverRoot, SPEC_RELATIVE)) return serverRoot;
  throw new Error(`the root that owns ${SPEC_RELATIVE} was not found`);
}

// ============================================================
// PART 2 — THE FIELDS OF THE SERVER
// ------------------------------------------------------------
// ⭐ The fields of the bundle are read from the SOURCE of the
//   server — two places that must agree: the interface that
//   types the bundle and the object literal that the function
//   really returns ⭐⭐ and neither of them needs a database.
// ============================================================

/** ⭐⭐⭐ The body of a function — the braces of the strings do not count. */
function functionBody(source: string, name: string): string {
  const signature = new RegExp(`export\\s+async\\s+function\\s+${name}\\s*\\(`);
  const found = signature.exec(source);
  assert.ok(found, `the server has no function ${name}`);
  const open = source.indexOf('{', found.index + found[0].length);
  assert.ok(open > 0, `the body of the function ${name} was not found`);
  let depth = 0;
  let quote: string | null = null;
  for (let index = open; index < source.length; index += 1) {
    const ch = source[index]!;
    if (quote !== null) {
      if (ch === '\\' && quote === '"') {
        index += 1;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      continue;
    }
    if (ch === '/' && source[index + 1] === '/') {
      const end = source.indexOf('\n', index);
      index = end < 0 ? source.length : end;
      continue;
    }
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(open + 1, index);
    }
  }
  throw new Error(`the body of the function ${name} is not closed`);
}

/** ⭐⭐⭐ The fields of an interface of the server. */
function interfaceFields(source: string, name: string): string[] {
  const lines = source.split('\n');
  const start = lines.findIndex((line) => line.startsWith(`export interface ${name} {`));
  assert.ok(start >= 0, `the server has no interface ${name}`);
  const fields: string[] = [];
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index]!;
    if (line === '}') break;
    const match = /^\s+readonly\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*:/.exec(line);
    if (match) fields.push(match[1]!);
  }
  assert.ok(fields.length > 0, `the interface ${name} declares no field`);
  return fields;
}

/** ⭐⭐⭐ The keys of the object literal that the function returns. */
function returnedKeys(body: string): string[] {
  const lines = body.split('\n');
  const start = lines.findIndex((line) => /^\s*return\s*\{\s*$/.test(line));
  assert.ok(start >= 0, 'the function returns no object literal');
  const keys: string[] = [];
  let indent = -1;
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index]!;
    if (/^\s*\}\s*;?\s*$/.test(line)) break;
    const match = /^(\s+)([A-Za-z_$][A-Za-z0-9_$]*)\s*(?::|,|$)/.exec(line);
    if (!match) continue;
    const width = match[1]!.length;
    if (indent < 0) indent = width;
    if (width !== indent) continue;
    keys.push(match[2]!);
  }
  assert.ok(keys.length > 0, 'the object literal of the return carries no key');
  return keys;
}

// ============================================================
// PART 3 — THE FIELDS OF THE SPEC
// ------------------------------------------------------------
// ⭐ The spec is read with a small focused reader that knows the
//   subset of YAML the spec uses ⭐⭐ and it refuses anything it
//   does not understand ⇒ a wrong reading is never silent.
// ============================================================

/** ⭐⭐⭐ The block of one schema of the spec. */
function schemaBlock(specText: string, name: string): string[] {
  const lines = specText.split('\n');
  const start = lines.findIndex((line) => line === `    ${name}:`);
  assert.ok(start >= 0, `the spec has no schema ${name}`);
  const block: string[] = [];
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index]!;
    if (/^ {4}\S/.test(line)) break;
    block.push(line);
  }
  assert.ok(block.length > 0, `the schema ${name} of the spec is empty`);
  return block;
}

/** ⭐⭐⭐ The list of the required fields of a schema. */
function requiredOf(block: string[]): string[] {
  const line = block.find((item) => /^\s*required:\s*\[/.test(item));
  assert.ok(line, 'the schema declares no required list');
  const inner = /\[([^\]]*)\]/.exec(line)![1]!;
  const fields = inner
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
  assert.ok(fields.length > 0, 'the required list of the schema is empty');
  return fields;
}

/** ⭐⭐⭐ The names of the properties of a schema. */
function propertiesOf(block: string[]): string[] {
  const index = block.findIndex((item) => /^\s*properties:\s*$/.test(item));
  assert.ok(index >= 0, 'the schema declares no properties');
  const keys: string[] = [];
  for (let at = index + 1; at < block.length; at += 1) {
    const line = block[at]!;
    const match = /^ {8}([A-Za-z_][A-Za-z0-9_]*):\s*$/.exec(line);
    if (match) {
      keys.push(match[1]!);
      continue;
    }
    if (/^ {6}\S/.test(line)) break;
  }
  assert.ok(keys.length > 0, 'the schema declares no property');
  return keys;
}

/** ⭐⭐⭐ Remove one property of a schema — the field nobody declared. */
function removeProperty(specText: string, schemaName: string, property: string): string {
  const lines = specText.split('\n');
  const start = lines.findIndex((line) => line === `    ${schemaName}:`);
  assert.ok(start >= 0, `the spec has no schema ${schemaName}`);
  const propertyLine = lines.findIndex(
    (line, at) => at > start && line === `        ${property}:`,
  );
  assert.ok(propertyLine >= 0, `the schema ${schemaName} has no property ${property}`);
  let end = propertyLine + 1;
  while (end < lines.length) {
    const line = lines[end]!;
    if (line === '') {
      end += 1;
      continue;
    }
    if (/^ {8}\S/.test(line)) break;
    if (/^ {4}\S/.test(line)) break;
    end += 1;
  }
  lines.splice(propertyLine, end - propertyLine);
  return lines.join('\n');
}

/** ⭐⭐⭐ Add one property that the server never sends. */
function addProperty(specText: string, schemaName: string, property: string): string {
  const lines = specText.split('\n');
  const start = lines.findIndex((line) => line === `    ${schemaName}:`);
  assert.ok(start >= 0, `the spec has no schema ${schemaName}`);
  const propertiesLine = lines.findIndex(
    (line, at) => at > start && line === '      properties:',
  );
  assert.ok(propertiesLine >= 0, `the schema ${schemaName} declares no properties`);
  lines.splice(
    propertiesLine + 1,
    0,
    `        ${property}:`,
    '          type: array',
    '          items:',
    '            type: object',
    '            additionalProperties: true',
  );
  return lines.join('\n');
}

// ============================================================
// PART 4 — THE COMPARISON
// ============================================================

export interface BundleDifference {
  /** ⭐ the fields the server sends and the spec does not declare. */
  readonly missing: string[];
  /** ⭐ the fields the spec declares and the server never sends. */
  readonly extra: string[];
  /** ⭐ the fields the server always sends and the spec does not require. */
  readonly notRequired: string[];
  /** ⭐ the fields the spec requires and the server never sends. */
  readonly requiredNotSent: string[];
}

/** ⭐⭐⭐ The difference between the fields of the spec and the fields of the server. */
export function compareBundle(
  properties: readonly string[],
  required: readonly string[],
  sent: readonly string[],
): BundleDifference {
  const specProperties = new Set(properties);
  const specRequired = new Set(required);
  const serverFields = new Set(sent);
  return {
    missing: [...serverFields].filter((field) => !specProperties.has(field)).sort(),
    extra: [...specProperties].filter((field) => !serverFields.has(field)).sort(),
    notRequired: [...serverFields].filter((field) => !specRequired.has(field)).sort(),
    requiredNotSent: [...specRequired].filter((field) => !serverFields.has(field)).sort(),
  };
}

/** ⭐⭐⭐ A difference with a readable sentence. */
function sentences(difference: BundleDifference): string[] {
  return [
    ...difference.missing.map((field) => `the server sends ${field} and the spec does not declare it`),
    ...difference.extra.map((field) => `the spec declares ${field} and the server never sends it`),
    ...difference.notRequired.map((field) => `the server always sends ${field} and the spec does not require it`),
    ...difference.requiredNotSent.map((field) => `the spec requires ${field} and the server never sends it`),
  ];
}

// ============================================================
// PART 5 — THE COMMAND OF THE GUARD
// ============================================================

/** ⭐⭐⭐ Run the guard of the documentation as a process ⇒ the exit code is observed. */
function runGuard(tool: string, serverRoot: string, specPath: string): {
  status: number;
  stdout: string;
  stderr: string;
} {
  const args = [
    '--experimental-strip-types',
    tool,
    '--root',
    serverRoot,
    '--spec',
    specPath,
    '--server',
    path.join(serverRoot, 'server', 'api', 'server.ts'),
  ];
  try {
    const stdout = execFileSync(process.execPath, args, {
      encoding: 'utf8',
      cwd: serverRoot,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { status: 0, stdout, stderr: '' };
  } catch (error) {
    const failure = error as { status?: number; stdout?: string; stderr?: string };
    return { status: failure.status ?? 1, stdout: failure.stdout ?? '', stderr: failure.stderr ?? '' };
  }
}

// ============================================================
// PART 6 — THE TRAINING
// ============================================================

test('w8-2) the export bundle of the privacy and the spec that describes it', async (t) => {
  const serverRoot = findServerRoot();
  const specRoot = findSpecRoot(serverRoot);
  const serverSource = fs.readFileSync(path.join(serverRoot, SERVER_RELATIVE), 'utf8');
  const specText = fs.readFileSync(path.join(specRoot, SPEC_RELATIVE), 'utf8');

  // ⭐⭐⭐ the fields the server really builds.
  const sent = returnedKeys(functionBody(serverSource, 'exportTenantData'));
  const typed = interfaceFields(serverSource, 'ExportBundle');

  // ⭐⭐⭐ the fields the spec declares.
  const bundle = schemaBlock(specText, 'ExportBundle');
  const properties = propertiesOf(bundle);
  const required = requiredOf(bundle);

  await t.test('⭐⭐⭐ ① the spec declares every field the bundle sends', () => {
    const difference = compareBundle(properties, required, sent);
    assert.deepEqual(
      sentences(difference),
      [],
      'the spec must declare exactly the fields the bundle sends',
    );
    assert.deepEqual(difference.missing, [], 'no field of the bundle may be missing');
    assert.deepEqual(difference.extra, [], 'no field of the spec may be extra');
  });

  await t.test('⭐⭐⭐ ② the server sends what its type says', () => {
    assert.deepEqual(
      [...sent].sort(),
      [...typed].sort(),
      'the object literal and the interface must carry the same fields',
    );
  });

  await t.test('⭐⭐⭐ ③ every field the bundle sends is required in the spec', () => {
    const difference = compareBundle(properties, required, sent);
    assert.deepEqual(difference.notRequired, [], 'every field of the bundle must be required');
    assert.deepEqual(difference.requiredNotSent, [], 'the spec must require nothing else');
    assert.deepEqual(
      [...required].sort(),
      [...sent].sort(),
      'the required list IS the list of the fields',
    );
  });

  await t.test('⭐⭐⭐ ④ the items of the retention policies are the fields the server sends', () => {
    const policies = schemaBlock(specText, 'RetentionPolicy');
    const declared = propertiesOf(policies);
    const requiredPolicies = requiredOf(policies);
    const built = interfaceFields(serverSource, 'RetentionPolicy');
    assert.deepEqual(
      [...declared].sort(),
      [...built].sort(),
      'the schema of the policy must carry the fields the server sends',
    );
    assert.deepEqual(
      [...requiredPolicies].sort(),
      [...built].sort(),
      'every field of the policy must be required',
    );
  });

  await t.test('⭐⭐⭐ ⑤ a field the spec does not declare is reported', () => {
    const broken = removeProperty(specText, 'ExportBundle', 'deletionRequests');
    const block = schemaBlock(broken, 'ExportBundle');
    const difference = compareBundle(
      propertiesOf(block),
      requiredOf(block),
      sent,
    );
    assert.deepEqual(
      difference.missing,
      ['deletionRequests'],
      'the missing field must be named',
    );
    assert.ok(
      sentences(difference).some((line) => line.includes('deletionRequests')),
      'the report must name the field that the spec does not declare',
    );
  });

  await t.test('⭐⭐⭐ ⑥ a field the server never sends is reported', () => {
    const broken = addProperty(specText, 'ExportBundle', 'aFieldThatTheServerNeverSends');
    const block = schemaBlock(broken, 'ExportBundle');
    const difference = compareBundle(
      propertiesOf(block),
      requiredOf(block),
      sent,
    );
    assert.deepEqual(
      difference.extra,
      ['aFieldThatTheServerNeverSends'],
      'the extra field must be named',
    );
  });

  await t.test('⭐⭐⭐ ⑦ the guard of the documentation stays green on this spec', () => {
    const tool = path.join(serverRoot, TOOL_RELATIVE);
    assert.ok(fs.existsSync(tool), `the guard ${TOOL_RELATIVE} must exist`);
    const result = runGuard(tool, serverRoot, path.join(specRoot, SPEC_RELATIVE));
    assert.equal(
      result.status,
      0,
      `the guard must exit with 0 on the delivered spec (${result.stdout}${result.stderr})`,
    );
    assert.ok(
      result.stdout.includes('0 drift'),
      `the guard must report no drift: ${result.stdout}`,
    );
  });
});
