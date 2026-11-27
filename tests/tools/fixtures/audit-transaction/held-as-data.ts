// ============================================================
// WASL AI — wave 8 / w8-8 — the fixture of the SQL that is held as DATA
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE IS
//   A scratch copy of the shape of `server/api/server.ts` ⇒ ⇒ ⇒ and
//   the statement of the trail is a VALUE of the module ⇒ ⇒ ⇒ and no
//   function runs it where it stands ⇒ ⇒ ⇒ and the guard cannot
//   follow it ⇒ ⇒ ⇒ and it must SHOW it and not hide it.
// ⛔ Every value here is FAKE: the names of the tables and of the
//   columns are invented ⇒ ⇒ ⇒ and no real data lives here.
// ⛔ The file is NEVER run: the guard reads its text and nothing else.
// ⛔ The file is never imported: the copy of the tree of the test
//   holds it as a text.
// ============================================================

/** ⭐⭐⭐ THE STATEMENT OF THE TRAIL, HELD AS A VALUE. */
export const FAKE_EVENT_SQL = `insert into audit_events (tenant_id, actor_id, operation, result)
  values ($1,$2,'fake.held','allowed')`;

/** ⭐⭐ The plan of the removal of the trail (a value too). */
export const FAKE_TRAIL_PLAN: readonly (readonly [string, string])[] = [
  ['audit_events', FAKE_EVENT_SQL],
];
