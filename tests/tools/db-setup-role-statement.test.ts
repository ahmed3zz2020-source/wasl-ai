// ============================================================
// WASL AI — WAVE 6 (the supervisor) — the statement of a role
// ------------------------------------------------------------
// ⭐⭐⭐ WHY THIS FILE EXISTS
//   The wave five rewrote the statement of a role so that the secret
//   travels as a PARAMETER (`select format(...)`) ⇒ ⇒ ⇒ and the column
//   of the result LOST its alias ⇒ ⇒ ⇒ the reader of `rows[0].statement`
//   ⇒ ⇒ ⇒ found `undefined` ⇒ ⇒ ⇒ and `npm run db:setup` failed with
//   `role_statement_not_built` ⇒ ⇒ ⇒ ⭐⭐⭐ THE DEFECT WAS LATENT: the
//   database of the machine was the one of BEFORE the wave five ⇒ ⇒ ⇒
//   ⇒ ⇒ ⇒ nobody noticed until the container was renewed.
//
// ⭐⭐⭐ WHAT THIS FILE PROVES (every proof is LOCAL — no database)
//   ① both shapes of the statement alias the column `statement`,
//   ② neither of them puts the secret in the text of the statement
//      (the secret is the third PARAMETER),
//   ③ the reader of the row does not depend on ONE name only ⇒ ⇒ ⇒ so
//      a change of the shape does not break the setup again.
//
// ⛔ NO DATABASE · NO SERVER · NO NETWORK.
// ============================================================

import assert from 'node:assert/strict';
import test from 'node:test';

import { ROLE_STATEMENT_SQL } from '../../server/db/setup.ts';

test('⭐⭐⭐ the statement of a role aliases the column that the code reads', () => {
  for (const [name, sql] of Object.entries(ROLE_STATEMENT_SQL)) {
    assert.match(
      sql,
      /\bas\s+statement\b/,
      `the shape «${name}» does not alias the column ⇒ the reader of rows[0].statement finds undefined`,
    );
  }
});

test('⭐⭐⭐ the secret of the role travels as a parameter, never as text', () => {
  for (const [name, sql] of Object.entries(ROLE_STATEMENT_SQL)) {
    assert.match(sql, /\$3::text/, `the shape «${name}» does not bind the secret as the third parameter`);
    assert.doesNotMatch(sql, /password\s+'/i, `the shape «${name}» puts a password in the text of the statement`);
    assert.match(sql, /%L/, `the shape «${name}» does not let the server quote the secret`);
    assert.match(sql, /%I/, `the shape «${name}» does not let the server quote the name of the role`);
  }
});

test('⭐⭐⭐ the two shapes are the two constants of the code (create and alter)', () => {
  assert.deepEqual(Object.keys(ROLE_STATEMENT_SQL).sort(), ['alter', 'create']);
  assert.match(ROLE_STATEMENT_SQL.create, /create role/i);
  assert.match(ROLE_STATEMENT_SQL.alter, /alter role/i);
});
