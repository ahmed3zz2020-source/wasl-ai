#!/usr/bin/env node
// ============================================================
// WASL AI — wave 9 / w9-3 — the generator of the patch of the idempotency
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE DOES
//   It reads the file of the routes of the server
//   (`server/api/server.ts`) and it produces ONE patch that makes the
//   key of the idempotency MANDATORY on the write routes that have
//   one.
//   ⭐⭐⭐ The patch is produced FROM THE FILE ITSELF: every change
//   is anchored on an exact text of the file ⇒ ⇒ ⇒ so the patch
//   applies cleanly on the file of the day and never on a copy of
//   yesterday.
//   ⛔ It never writes inside the repository: the patch goes to the
//   folder of the deliverable and the supervisor decides.
//   ⛔ It never opens a database and it never opens a network.
//
// ⭐⭐⭐ THE USAGE
//   node proposed/generate-idempotency-patch.mjs [--repo <dir>] [--out <file>]
//   ⭐⭐ The default of the repository is the working directory and the
//   default of the patch is the folder of this script.
// ============================================================

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROUTES_FILE = path.join('server', 'api', 'server.ts');

// ------------------------------------------------------------ the changes

/**
 * ⭐⭐⭐ THE CHANGES OF THE PATCH
 *   Each change is an anchor (an exact text of the file of the day)
 *   and its replacement.
 *   ⭐⭐ The anchor of a change MUST appear exactly once ⇒ the
 *   generator stops with an error when it does not ⇒ so a patch is
 *   never produced against a file that moved.
 */
const CHANGES = [
  {
    id: 'create-customer',
    anchor: "    const id = asString(body['id']) ?? `cus_${crypto.randomBytes(6).toString('hex')}`;",
    replacement: [
      "    const id = asString(body['id']);",
      '    if (!id) {',
      '      return {',
      '        status: 400,',
      "        body: { ok: false, error: { code: 'customer_id_required', message: 'id is required' } },",
      '      };',
      '    }',
    ].join('\n'),
  },
  {
    id: 'create-conversation',
    anchor: "    const ref = asString(body['conversation_ref']) ?? `conv_${crypto.randomBytes(6).toString('hex')}`;",
    replacement: [
      "    const ref = asString(body['conversation_ref']);",
      '    if (!ref) {',
      '      return {',
      '        status: 400,',
      "        body: { ok: false, error: { code: 'conversation_ref_required', message: 'conversation_ref is required' } },",
      '      };',
      '    }',
    ].join('\n'),
  },
  {
    id: 'append-message-validation',
    anchor: [
      '    if (!text) {',
      "      return { status: 400, body: { ok: false, error: { code: 'body_required', message: 'body is required' } } };",
      '    }',
      '    const bundle = this.#newBundle(context.session.tenantId);',
    ].join('\n'),
    replacement: [
      '    if (!text) {',
      "      return { status: 400, body: { ok: false, error: { code: 'body_required', message: 'body is required' } } };",
      '    }',
      "    const messageRef = asString(body['message_ref']);",
      '    if (!messageRef) {',
      '      return {',
      '        status: 400,',
      "        body: { ok: false, error: { code: 'message_ref_required', message: 'message_ref is required' } },",
      '      };',
      '    }',
      '    const bundle = this.#newBundle(context.session.tenantId);',
    ].join('\n'),
  },
  {
    id: 'append-message-key',
    anchor: '          message_ref: asString(body[\'message_ref\']) ?? `msg_${crypto.randomBytes(8).toString(\'hex\')}`,',
    replacement: '          message_ref: messageRef,',
  },
  {
    id: 'create-ticket',
    anchor: "    const ref = asString(body['ref']) ?? `tkt_${crypto.randomBytes(6).toString('hex')}`;",
    replacement: [
      "    const ref = asString(body['ref']);",
      '    if (!ref) {',
      '      return {',
      '        status: 400,',
      "        body: { ok: false, error: { code: 'ticket_ref_required', message: 'ref is required' } },",
      '      };',
      '    }',
    ].join('\n'),
  },
  {
    id: 'send-reply-validation',
    anchor: "    const clientRef = asString(body['client_message_ref']);",
    replacement: [
      "    const clientRef = asString(body['client_message_ref']);",
      '    if (!clientRef) {',
      '      return {',
      '        status: 400,',
      "        body: { ok: false, error: { code: 'client_message_ref_required', message: 'client_message_ref is required' } },",
      '      };',
      '    }',
    ].join('\n'),
  },
  {
    id: 'send-reply-key',
    anchor: '          message_ref: clientRef ?? `reply_${crypto.randomBytes(8).toString(\'hex\')}`,',
    replacement: '          message_ref: clientRef,',
  },
];

// ------------------------------------------------------------ the diff

/** ⭐⭐ The lines of a text (the line ending never counts). */
function linesOf(text) {
  return text.split('\n');
}

/** ⭐⭐ The number of the line where a text starts (1-based). */
function lineOf(text, index) {
  return text.slice(0, index).split('\n').length;
}

/** ⭐⭐ The places where an anchor appears (an empty list when it is not there). */
function placesOf(text, anchor) {
  const places = [];
  let from = 0;
  for (;;) {
    const index = text.indexOf(anchor, from);
    if (index < 0) break;
    places.push(index);
    from = index + 1;
  }
  return places;
}

/** ⭐⭐ One hunk of the patch. */
function hunk(oldStart, newStart, oldBlock, newBlock, before, after) {
  const head = [];
  const tail = [];
  for (const line of before) head.push(` ${line}`);
  for (const line of after) tail.push(` ${line}`);
  const body = [];
  for (const line of oldBlock) body.push(`-${line}`);
  for (const line of newBlock) body.push(`+${line}`);
  return {
    head: `@@ -${oldStart},${before.length + oldBlock.length + after.length} +${newStart},${before.length + newBlock.length + after.length} @@`,
    lines: [...head, ...body, ...tail],
  };
}

/** ⭐⭐ Build the unified diff of the changes (the patch of one file). */
function buildPatch(original, changes) {
  const oldLines = linesOf(original);
  const edits = [];
  let working = original;
  let offset = 0;
  for (const change of changes) {
    const places = placesOf(working, change.anchor);
    if (places.length !== 1) {
      throw new Error(
        `the anchor of "${change.id}" appears ${places.length} times in the file of the routes (it must appear once)`,
      );
    }
    const index = places[0];
    const oldBlock = change.anchor.split('\n');
    const newBlock = change.replacement.split('\n');
    // ⭐⭐ The line of the change in the ORIGINAL text and in the
    // text that is built: the lines that the earlier changes added
    // are the difference between the two.
    const oldStart = lineOf(working, index) - offset;
    const newStart = lineOf(working, index);
    edits.push({ oldStart, newStart, oldBlock, newBlock });
    working = working.slice(0, index) + change.replacement + working.slice(index + change.anchor.length);
    offset += newBlock.length - oldBlock.length;
  }
  edits.sort((left, right) => left.oldStart - right.oldStart);
  const hunks = [];
  for (const edit of edits) {
    const beforeCount = Math.min(3, Math.max(0, edit.oldStart - 1));
    const before = oldLines.slice(edit.oldStart - 1 - beforeCount, edit.oldStart - 1);
    const after = oldLines.slice(
      edit.oldStart - 1 + edit.oldBlock.length,
      edit.oldStart - 1 + edit.oldBlock.length + 3,
    );
    hunks.push(
      hunk(
        edit.oldStart - beforeCount,
        edit.newStart - beforeCount,
        edit.oldBlock,
        edit.newBlock,
        before,
        after,
      ),
    );
  }
  const relative = ROUTES_FILE.split(path.sep).join('/');
  const lines = [`diff --git a/${relative} b/${relative}`, `--- a/${relative}`, `+++ b/${relative}`];
  for (const piece of hunks) {
    lines.push(piece.head);
    for (const line of piece.lines) lines.push(line);
  }
  return { patch: `${lines.join('\n')}\n`, working, hunks: hunks.length };
}

// ------------------------------------------------------------ the command

/** ⭐⭐ Run the generator and return the exit code. */
export function run(argv) {
  let repo = process.cwd();
  let out = path.join(HERE, 'idempotency-key-required.patch');
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--repo') {
      const value = argv[index + 1];
      if (value === undefined) {
        process.stderr.write('generate-idempotency-patch: --repo needs a directory\n');
        return 2;
      }
      repo = path.resolve(process.cwd(), value);
      index += 1;
      continue;
    }
    if (argument === '--out') {
      const value = argv[index + 1];
      if (value === undefined) {
        process.stderr.write('generate-idempotency-patch: --out needs a file\n');
        return 2;
      }
      out = path.resolve(process.cwd(), value);
      index += 1;
      continue;
    }
    if (argument === '--help' || argument === '-h') {
      process.stdout.write('usage: generate-idempotency-patch [--repo <dir>] [--out <file>]\n');
      return 0;
    }
    process.stderr.write(`generate-idempotency-patch: unknown argument \`${argument}\`\n`);
    return 2;
  }
  const file = path.join(repo, ROUTES_FILE);
  if (!fs.existsSync(file)) {
    process.stderr.write(`generate-idempotency-patch: the file of the routes is not there: ${file}\n`);
    return 2;
  }
  const original = fs.readFileSync(file, 'utf8');
  let built;
  try {
    built = buildPatch(original, CHANGES);
  } catch (error) {
    process.stderr.write(`generate-idempotency-patch: ${error instanceof Error ? error.message : String(error)}\n`);
    return 2;
  }
  fs.writeFileSync(out, built.patch, 'utf8');
  process.stdout.write(
    `the patch is written: ${out} · ${built.hunks} hunks · ${CHANGES.length} changes · the file of the routes is untouched\n`,
  );
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  process.exitCode = run(process.argv.slice(2));
}
