// ============================================================
// WASL AI — pf-18 (the hygiene half) — the guard of the secrets scanner
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE PROVES
//   ① ⭐⭐⭐ EVERY PATTERN IS FOUND: the nine rules of the scanner
//      each report their own secret, with the file and the line;
//   ② ⭐⭐⭐ A PLACEHOLDER IS NEVER FOUND: every documented form of
//      placeholder is silent, and the real value beside it is found;
//   ③ ⭐⭐⭐ THE VALUE IS MASKED: the output shows the first four
//      characters and the length, and never the whole value;
//   ④ ⭐⭐⭐ A BINARY FILE IS SKIPPED: a file that holds a zero byte
//      is not read, even when it holds a secret;
//   ⑤ ⭐⭐⭐ A BIG FILE IS SKIPPED: a file over the cap is not read,
//      and the report counts it;
//   ⑥ ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT: 1 with a secret · 0 on a
//      clean tree · 2 on a path that does not exist;
//   ⑦ ⭐⭐⭐ THE DOCUMENTS ARE SCANNED: a secret quoted in a document
//      is a secret too.
// ⛔ Local files only (no database, no network, no provider).
// ⭐⭐⭐ EVERY VALUE IN THIS FILE IS FAKE: it is built from a seed of
//   invented characters ⇒ no real secret lives in this file.
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  DEFAULT_MAX_BYTES,
  PLACEHOLDER_FORMS,
  hasCredentialShape,
  isCredentialKey,
  isPlaceholder,
  maskValue,
  placeholderFormOf,
  scanPath,
  scanText,
  type RuleId,
} from '../../tools/secrets_scan.ts';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TOOL = path.join(REPO, 'tools', 'secrets_scan.ts');

// ------------------------------------------------------------ the fake values

/** ⭐⭐⭐ The seed of every fake value (invented characters · no secret). */
const SEED = 'Zx8Kq2Lm7Np4Rt9Vw3Yb6Hd1Sf0Gj5';
/** ⭐⭐⭐ The seed of the values that must hold capitals and digits only. */
const SEED_CAPS = 'ZQW8KQ2LM7NP4RT9VW3YB6HD1';

/** ⭐⭐⭐ Build a fake value of the wanted length. */
function fake(length: number, seed: string = SEED): string {
  let out = '';
  while (out.length < length) out += seed[out.length % seed.length]!;
  return out.slice(0, length);
}

/** ⭐⭐⭐ The nine fake secrets and the rule that must find each of them. */
const FIXTURES: readonly { readonly file: string; readonly rule: RuleId; readonly text: string }[] = [
  { file: '01-github-token.txt', rule: 'github-token', text: `ghp_${fake(36)}` },
  { file: '02-github-fine-grained.txt', rule: 'github-token', text: `github_pat_${fake(30)}` },
  { file: '03-openai-key.txt', rule: 'openai-key', text: `sk-${fake(24)}` },
  { file: '04-google-api-key.txt', rule: 'google-api-key', text: `AIza${fake(35)}` },
  { file: '05-slack-token.txt', rule: 'slack-token', text: `xoxb-${fake(12)}-${fake(12)}-${fake(24)}` },
  { file: '06-private-key.txt', rule: 'private-key', text: '-----BEGIN RSA PRIVATE KEY-----' },
  { file: '07-json-web-token.txt', rule: 'jwt', text: `eyJ${fake(20)}.${fake(24)}.${fake(20)}` },
  { file: '08-aws-access-key.txt', rule: 'aws-access-key-id', text: `AKIA${fake(16, SEED_CAPS)}` },
  { file: '09-credential-assignment.txt', rule: 'credential-assignment', text: `password: "${fake(20)}"` },
  {
    file: '10-connection-string.txt',
    rule: 'connection-string-password',
    text: `postgres://wasl_owner:${fake(18)}@127.0.0.1:5432/wasl_local`,
  },
  { file: '11-the-document.md', rule: 'github-token', text: `the token of the guide is ghp_${fake(36)}` },
];

// ------------------------------------------------------------ the helpers

/** ⭐⭐⭐ A temporary directory that the test creates and removes by itself. */
function withTempDir(run: (dir: string) => void): void {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-secrets-'));
  try {
    run(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** ⭐⭐⭐ Write the files of a case and run the scanner on them. */
function scanFiles(
  files: readonly { readonly name: string; readonly content: string | Buffer }[],
  options: { readonly maxBytes?: number } = {},
): ReturnType<typeof scanPath> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-secrets-'));
  try {
    for (const file of files) {
      fs.writeFileSync(path.join(dir, file.name), file.content);
    }
    return scanPath(dir, options);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** ⭐⭐⭐ Run the command as a process ⇒ the exit code is observed, not assumed. */
function runTool(args: readonly string[], cwd: string): { code: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync(
      process.execPath,
      ['--experimental-strip-types', TOOL, ...args],
      { encoding: 'utf8', cwd, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    return { code: 0, stdout, stderr: '' };
  } catch (error) {
    const failure = error as { status?: number; stdout?: string; stderr?: string };
    return {
      code: failure.status ?? 1,
      stdout: failure.stdout ?? '',
      stderr: failure.stderr ?? '',
    };
  }
}

// ------------------------------------------------------------ the tests

test('pf-18) the guard of the secrets scanner', async (t) => {
  await t.test('⭐⭐⭐ ① every pattern is found with its file and its line', () => {
    const files = FIXTURES.map((fixture) => ({ name: fixture.file, content: `${fixture.text}\n` }));
    const report = scanFiles(files);
    assert.equal(report.hits.length, FIXTURES.length, 'every fixture is reported exactly once');
    for (const fixture of FIXTURES) {
      const hit = report.hits.find((candidate) => candidate.file === fixture.file);
      assert.ok(hit !== undefined, `the file ${fixture.file} is reported`);
      assert.equal(hit.rule, fixture.rule, `the rule of ${fixture.file} is the one of the pattern`);
      assert.equal(hit.line, 1, `the line of ${fixture.file} is the line of the value`);
    }
  });

  await t.test('⭐⭐⭐ ② a placeholder is never found, and the real value beside it is', () => {
    // ⭐⭐⭐ Each form of placeholder beside a real value of the same shape.
    const forms: readonly { readonly id: string; readonly placeholder: string }[] = [
      { id: 'empty', placeholder: '' },
      { id: 'short', placeholder: 'ab' },
      { id: 'your', placeholder: 'YOUR_PASSWORD_HERE' },
      { id: 'xxx', placeholder: 'xxxxxxxxxx' },
      { id: 'angle', placeholder: '<the-password>' },
      { id: 'changeme', placeholder: 'changeme-please' },
      { id: 'example', placeholder: 'example-password' },
      { id: 'dummy', placeholder: 'dummy-password' },
      { id: 'todo', placeholder: 'TODO-fill-me' },
      { id: 'template', placeholder: '${MY_PASSWORD}' },
      { id: 'repeated', placeholder: 'zzzzzzzzzz' },
      { id: 'not-a-secret', placeholder: 'not-a-real-password' },
      { id: 'synthetic', placeholder: 'synthetic-password' },
    ];
    // ⭐⭐⭐ The list of the placeholders holds every form the policy names.
    const documented = PLACEHOLDER_FORMS.map((form) => form.id);
    for (const form of forms) {
      assert.ok(documented.includes(form.id), `the form ${form.id} is documented`);
    }
    const real = fake(20);
    const files = forms.map((form) => ({
      name: `${form.id}.txt`,
      content: `password: "${form.placeholder}"\npassword: "${real}"\n`,
    }));
    const report = scanFiles(files);
    assert.equal(report.hits.length, forms.length, 'only the real values are reported');
    for (const form of forms) {
      const hit = report.hits.find((candidate) => candidate.file === `${form.id}.txt`);
      assert.ok(hit !== undefined, `the real value of ${form.id} is reported`);
      assert.equal(hit.line, 2, `the placeholder of ${form.id} on line 1 is silent`);
      assert.equal(hit.length, real.length, 'the reported value is the real one');
    }
  });

  await t.test('⭐⭐⭐ ③ the value is masked in the output', () => {
    const token = `ghp_${fake(36)}`;
    // ⭐⭐⭐ The public prefix is not part of the secret ⇒ the mask shows
    //   the first four characters of the secret and the length of it.
    const secretPart = token.slice('ghp_'.length);
    const password = fake(20);
    withTempDir((dir) => {
      fs.writeFileSync(path.join(dir, 'the-secret.txt'), `const token = "${token}";\n`);
      fs.writeFileSync(path.join(dir, 'the-password.txt'), `password: "${password}"\n`);
      const run = runTool([dir], dir);
      assert.equal(run.code, 1, 'the exit code is 1 when a secret is found');
      assert.match(run.stdout, /the-secret\.txt:1/, 'the line names the file and the line');
      assert.match(run.stdout, /github-token/, 'the line names the rule');
      assert.ok(
        run.stdout.includes(maskValue(secretPart)),
        `the line carries the masked value (${maskValue(secretPart)})`,
      );
      assert.ok(
        run.stdout.includes(maskValue(password)),
        `the line carries the masked password (${maskValue(password)})`,
      );
      assert.ok(!run.stdout.includes(token), 'the whole token never appears in the output');
      assert.ok(!run.stdout.includes(password), 'the whole password never appears in the output');
      assert.ok(!run.stderr.includes(token), 'the whole token never appears in the errors');
      // ⭐⭐⭐ The mask holds the first four characters of the secret and the
      //   length only ⇒ nothing else of the value is ever printed.
      assert.equal(
        maskValue(password),
        `${password.slice(0, 4)}...(len ${password.length})`,
        'the mask is exact',
      );
      assert.ok(!maskValue(password).includes(password.slice(4)), 'the mask holds no other character');
      assert.ok(
        !maskValue(secretPart).includes(secretPart.slice(4)),
        'the mask of the token holds no other character',
      );
    });
  });

  await t.test('⭐⭐⭐ ④ a binary file is skipped', () => {
    const secret = `ghp_${fake(36)}`;
    const binary = Buffer.concat([Buffer.from([0x00, 0x01, 0x02]), Buffer.from(secret), Buffer.from([0x00])]);
    const report = scanFiles([
      { name: 'clean.txt', content: 'nothing to hide here\n' },
      { name: 'blob.dat', content: binary },
    ]);
    assert.equal(report.hits.length, 0, 'the secret inside the binary file is not reported');
    assert.equal(report.skippedBinary, 1, 'the report counts the binary file as skipped');
    assert.equal(report.files, 1, 'only the text file was read');
  });

  await t.test('⭐⭐⭐ ⑤ a file over the size cap is skipped', () => {
    const secret = `ghp_${fake(36)}`;
    const big = Buffer.concat([
      Buffer.from(`${secret}\n`),
      Buffer.alloc(DEFAULT_MAX_BYTES + 1024, 0x20),
    ]);
    const report = scanFiles([
      { name: 'clean.txt', content: 'nothing to hide here\n' },
      { name: 'huge.txt', content: big },
    ]);
    assert.equal(report.hits.length, 0, 'the secret inside the big file is not reported');
    assert.equal(report.skippedTooLarge, 1, 'the report counts the big file as skipped');
    assert.equal(report.files, 1, 'only the small file was read');
    // ⭐⭐⭐ The cap is a number that the caller can change.
    const small = scanFiles([{ name: 'medium.txt', content: `${secret}\n` }], { maxBytes: 16 });
    assert.equal(small.hits.length, 0, 'the file over the small cap is skipped');
    assert.equal(small.skippedTooLarge, 1, 'the report counts it as skipped');
  });

  await t.test('⭐⭐⭐ ⑥ the exit code is the contract', () => {
    withTempDir((dir) => {
      fs.writeFileSync(path.join(dir, 'clean.txt'), 'nothing to hide here\n');
      const clean = runTool([dir], dir);
      assert.equal(clean.code, 0, 'the exit code is 0 when the tree is clean');
      fs.writeFileSync(path.join(dir, 'dirty.txt'), `ghp_${fake(36)}\n`);
      const dirty = runTool([dir], dir);
      assert.equal(dirty.code, 1, 'the exit code is 1 when a secret is found');
      const missing = runTool([path.join(dir, 'no-such-path')], dir);
      assert.equal(missing.code, 2, 'the exit code is 2 when the path does not exist');
    });
  });

  await t.test('⭐⭐⭐ ⑦ the documents are scanned', () => {
    const secret = `ghp_${fake(36)}`;
    const report = scanFiles([
      { name: 'the-guide.md', content: `# The guide\n\nthe token of the guide is ${secret}\n` },
    ]);
    assert.equal(report.hits.length, 1, 'the secret of the document is found');
    assert.equal(report.hits[0]!.file, 'the-guide.md', 'the document is named');
    assert.equal(report.hits[0]!.rule, 'github-token', 'the rule is the one of the pattern');
  });

  await t.test('⭐⭐⭐ ⑧ the helper rules behave as the policy says', () => {
    // ⭐⭐⭐ The name of the key decides.
    assert.equal(isCredentialKey('WASL_PG_OWNER_PASSWORD'), true, 'a name that ends with a credential word');
    assert.equal(isCredentialKey('apiKey'), true, 'the name of an API key');
    assert.equal(isCredentialKey('pass_rate'), false, 'a word that holds a credential word is not a credential');
    assert.equal(isCredentialKey('SECRET_PATTERNS'), false, 'a name that goes on is not a credential');
    assert.equal(isCredentialKey('sortKey'), false, 'a name that ends with a word is not a credential');
    // ⭐⭐⭐ The shape of a credential.
    assert.equal(hasCredentialShape('Zx8Kq2Lm'), true, 'a letter with a digit');
    assert.equal(hasCredentialShape('Zx8Kq-Lm9'), true, 'a letter with a symbol');
    assert.equal(hasCredentialShape('postgres'), false, 'a plain word is not the shape of a credential');
    // ⭐⭐⭐ The placeholders.
    assert.equal(isPlaceholder('YOUR_PASSWORD'), true, 'a placeholder is a placeholder');
    assert.equal(isPlaceholder('${THE_PASSWORD}'), true, 'a template is a placeholder');
    assert.equal(placeholderFormOf('xxxxx'), 'xxx', 'the form is named');
    assert.equal(placeholderFormOf('Zx8Kq2Lm7Np4Rt9'), null, 'a real value is not a placeholder');
  });

  await t.test('⭐⭐⭐ ⑨ the scanner reads one text and reports one hit per line', () => {
    const hits = scanText(`const token = "ghp_${fake(36)}";\n`);
    assert.equal(hits.length, 1, 'the value is reported once and not twice');
    assert.equal(hits[0]!.rule, 'github-token', 'the rule is the one of the pattern');
    assert.equal(hits[0]!.line, 1, 'the line is the line of the value');
  });
});
