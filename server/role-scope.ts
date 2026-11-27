// ============================================================
// WASL AI — الموجة السادسة / w6-2 — نطاق الدور: القائمة المقفلة
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE IS
//   ⭐ The ONE place that holds the names of the column of the scope
//   ⭐ of the role.
//   ⭐ Every module of the queries imports the type from here, and the
//   ⭐ guard `tools/role-scope-guard.ts` reads this file.
// ⭐⭐⭐ WHY ONE FILE AND NOT TWO
//   ⭐ A list that is written twice is a list that drifts ⇒ ⇒ the name
//   ⭐ that the first list allows and the second forbids ⇒ ⇒ the guard
//   ⭐ would read one of them and the code would obey the other.
//   ⭐⇒ one list, one file, one truth.
// ⭐⭐⭐ THE CHECK OF THE RUNTIME (fail closed)
//   ⭐ The type stops the compiler; the check stops the rest ⇒ ⇒ a
//   ⭐ name that is not in the list throws a classified error
//   ⭐ (`role_scope_column_not_allowed`) BEFORE the text of a statement
//   ⭐ is built ⇒ ⇒ the name never reaches the database.
// ⭐⭐⭐ IT DECIDES NOTHING
//   ⭐ The scope of the role is the rule of the core work queue
//   ⭐ (`src/core/agent-queue.ts`): the agent reaches their own rows.
//   ⭐⇒ this file says WHICH NAMES may travel as text, nothing else.
// ⛔ It never opens a network and it never touches a database.
// ============================================================

/**
 * ⭐⭐⭐ THE CLOSED LIST of the names of the column of the scope of the role.
 * ⭐⭐⭐ They are the names as they appear in the text of a statement:
 * ⭐⭐⭐ the bare name, and the two qualified names of the tables of the
 * ⭐⭐⭐ queries (the alias of the table travels with the name).
 * ⭐⭐⭐ The list is closed: a name that is not here is refused.
 */
export const ROLE_SCOPE_COLUMNS = [
  'assignee_actor_id',
  'c.assignee_actor_id',
  't.assignee_actor_id',
] as const;

/**
 * ⭐⭐⭐ The closed type of the name of the column.
 * ⭐⭐⭐ The compiler refuses every name that is not in the list above.
 */
export type RoleScopeColumn = (typeof ROLE_SCOPE_COLUMNS)[number];

/** ⭐⭐⭐ The code of the error of a name that is not in the closed list. */
export const ROLE_SCOPE_COLUMN_NOT_ALLOWED = 'role_scope_column_not_allowed';

/**
 * ⭐⭐⭐ The error of a name that is not in the closed list.
 * ⭐⭐⭐ It carries its code ⇒ ⇒ the caller can tell this error from
 * ⭐⭐⭐ any other one without reading the text of the message.
 */
export class RoleScopeColumnNotAllowedError extends Error {
  readonly code = ROLE_SCOPE_COLUMN_NOT_ALLOWED;

  constructor(column: unknown) {
    super(`role_scope_column_not_allowed: the column '${String(column)}' is not in the closed list`);
    this.name = 'RoleScopeColumnNotAllowedError';
  }
}

/** ⭐⭐ Is the value one of the names of the closed list? */
export function isRoleScopeColumn(value: unknown): value is RoleScopeColumn {
  return typeof value === 'string' && (ROLE_SCOPE_COLUMNS as readonly string[]).includes(value);
}

/**
 * ⭐⭐⭐ THE CHECK OF THE RUNTIME (fail closed).
 * ⭐⭐ It gives the name back when the list allows it.
 * ⭐⭐ It throws the classified error when the list refuses it.
 * ⭐⭐⭐ No name that leaves the list ever reaches the text of a statement.
 */
export function assertRoleScopeColumn(value: unknown): RoleScopeColumn {
  if (!isRoleScopeColumn(value)) {
    throw new RoleScopeColumnNotAllowedError(value);
  }
  return value;
}
