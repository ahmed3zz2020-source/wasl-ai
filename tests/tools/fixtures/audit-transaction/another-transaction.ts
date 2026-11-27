// ============================================================
// WASL AI — wave 8 / w8-8 — the fixture of the event in ANOTHER transaction
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE IS
//   A scratch copy of the shape of `server/api/server.ts` ⇒ ⇒ ⇒ and
//   the event of the audit is written in a transaction of its own ⇒
//   ⇒ ⇒ and the write it documents is in another one ⇒ ⇒ ⇒ and the
//   guard must call this tree broken.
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

/** ⭐⭐⭐ THE RECORDER: it opens a transaction of its own. */
export async function recordFakeEvent(
  pool: FakePool,
  tenantId: string,
  actorId: string,
  operation: string,
  result: 'allowed' | 'denied',
): Promise<void> {
  await UnitOfWork.run(pool, tenantId, async (uow) => {
    await uow.query(
      `insert into audit_events (tenant_id, actor_id, operation, result, detail)
       values ($1,$2,$3,$4,'{}'::jsonb)`,
      [uow.tenantId, actorId, operation, result],
    );
  });
}

/** ⭐⭐⭐ THE WRITE, AND THEN THE EVENT (the defect of the wave). */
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
  });
  // ⭐⭐⭐ THE DEFECT: the event is written in ANOTHER transaction ⇒
  // ⭐⭐⭐ the write can roll back and the trail says that it happened.
  await recordFakeEvent(pool, tenantId, actorId, 'fake.create', 'allowed');
}
