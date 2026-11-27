// ============================================================
// WASL AI — wave 8 / w8-8 — the fixture of the event INSIDE the transaction
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE IS
//   A scratch copy of the shape of `server/api/server.ts` ⇒ ⇒ ⇒ and
//   the event of the audit is written THROUGH the unit of work of the
//   caller ⇒ ⇒ ⇒ and the event and the write it documents commit
//   together ⇒ ⇒ ⇒ and the guard must call this tree clean.
// ⛔ Every value here is FAKE: the names of the tables and of the
//   columns are invented ⇒ ⇒ ⇒ and no real data lives here.
// ⛔ The file is NEVER run: the guard reads its text and nothing else.
// ⛔ The file is never imported: the copy of the tree of the test
//   holds it as a text.
// ============================================================

/** ⭐⭐ The pool of the fixture (fake ⇒ the file is never run). */
export interface FakePool {
  connect(): Promise<unknown>;
}

/** ⭐⭐ The unit of work of the fixture (fake ⇒ the file is never run). */
export interface FakeUnitOfWork {
  readonly tenantId: string;
  query(text: string, values?: readonly unknown[]): Promise<{ rows: unknown[] }>;
}

/** ⭐⭐⭐ THE RECORDER: it writes through the unit of work of the caller. */
export async function recordFakeEvent(
  uow: FakeUnitOfWork,
  actorId: string,
  operation: string,
  result: 'allowed' | 'denied',
): Promise<void> {
  await uow.query(
    `insert into audit_events (tenant_id, actor_id, operation, result, detail)
     values ($1,$2,$3,$4,'{}'::jsonb)`,
    [uow.tenantId, actorId, operation, result],
  );
}

/** ⭐⭐⭐ THE WRITE AND ITS EVENT, IN ONE TRANSACTION. */
export async function saveFakeThing(
  pool: FakePool,
  tenantId: string,
  actorId: string,
): Promise<void> {
  await UnitOfWork.run(pool, tenantId, async (uow) => {
    await uow.query(
      `insert into fake_things (id, tenant_id) values ($1,$2)`,
      ['thing_1', tenantId],
    );
    await recordFakeEvent(uow, actorId, 'fake.create', 'allowed');
  });
}
