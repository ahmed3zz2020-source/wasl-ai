#!/usr/bin/env python3
# ============================================================
# WASL AI — wave 8 / w8-8 — the generator of the proposed patch
# ------------------------------------------------------------
# ⭐⭐⭐ WHAT THIS FILE DOES
#   It reads `server/api/server.ts` (READ ONLY — the repository is
#   never written) and it produces the unified diff of the proposed
#   fix of the boundary that the guard of the atomicity cannot see:
#   the event of the audit is written in ANOTHER transaction than the
#   write it records.
#
# ⭐⭐⭐ WHY A GENERATOR AND NOT A HAND-WRITTEN DIFF
#   The patch touches thirteen places of a file that belongs to the
#   supervisor ⇒ ⇒ ⇒ a diff that is written by hand drifts from the
#   file the moment the file moves ⇒ ⇒ ⇒ and the supervisor applies a
#   patch that does not apply ⇒ ⇒ ⇒ so the diff is produced from the
#   file itself ⇒ ⇒ ⇒ every time it is rebuilt.
#
# ⭐⭐⭐ WHERE THE EDITS COME FROM
#   The list of the edits is the proposal of the wave six
#   (`wave6/w6-6-atomicity/proposed/make-audit-patch.py`) ⇒ ⇒ ⇒ and
#   every one of them is checked against the file of today ⇒ ⇒ ⇒ (the
#   generator REFUSES to write a patch when an edit does not match
#   exactly one place ⇒ ⇒ ⇒ and it says which one).
#
# ⭐⭐⭐ THE RESULT
#   `proposed/audit-in-the-same-transaction.patch` — a unified diff
#   that applies against the root of the repository.
#
# ⭐⭐⭐ THE PROOF OF THE OUTPUT
#   The generator prints the number of the edits, the number of the
#   lines that are added and removed, and the fingerprint (SHA-256) of
#   the file it read and of the patch it wrote ⇒ ⇒ ⇒ so the report can
#   name the exact bytes that were measured.
#
# ⛔ It never writes a file of the repository.
# ⛔ It never opens a database and it never opens a network.
# ============================================================

import difflib
import hashlib
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve().parent
SOURCE = "server/api/server.ts"
TARGET = HERE / "audit-in-the-same-transaction.patch"

# ------------------------------------------------------------ the edits

EDITS: list[tuple[str, str, str]] = []


def edit(identifier: str, old: str, new: str) -> None:
    """⭐⭐ Register one edit (the old text must appear exactly once)."""
    EDITS.append((identifier, old, new))


# ① the helper that writes the event through the unit of work of the caller.
edit(
    "audit-helper",
    """  async #audit(
    tenantId: string,
    actorId: string,
    sessionId: string | null,
    operation: string,
    result: 'allowed' | 'denied',
    code: string | null,
    detail: Record<string, unknown>,
  ): Promise<void> {
    await UnitOfWork.run(this.#pool, tenantId, async (uow) => {
      await uow.query(
        `insert into audit_events (tenant_id, actor_id, session_id, operation, result, code, detail)
         values ($1,$2,$3,$4,$5,$6,$7::jsonb)`,
        [tenantId, actorId, sessionId, operation, result, code, JSON.stringify(detail)],
      );
    });
  }
""",
    """  async #audit(
    tenantId: string,
    actorId: string,
    sessionId: string | null,
    operation: string,
    result: 'allowed' | 'denied',
    code: string | null,
    detail: Record<string, unknown>,
  ): Promise<void> {
    await UnitOfWork.run(this.#pool, tenantId, async (uow) => {
      await this.#auditIn(uow, actorId, sessionId, operation, result, code, detail);
    });
  }

  /**
   * ⭐⭐⭐ WAVE 8 (w8-8) — THE AUDIT INSIDE THE TRANSACTION OF THE WRITE.
   * ⭐⭐ The same statement as `#audit`, but it writes through the unit
   * ⭐⭐ of work of the caller ⇒ ⇒ ⇒ the event and the write it records
   * ⭐⭐ commit together (or they roll back together).
   * ⛔ The tenant is the one of the unit of work ⇒ ⇒ ⇒ never the one
   * ⛔ that travelled with the event.
   * ⭐⭐⭐ The proposal of this change is the one of the wave six ⇒ ⇒ ⇒
   * ⭐⭐⭐ and the guard that measures it is `tools/audit-transaction-check.ts`.
   */
  async #auditIn(
    uow: UnitOfWork,
    actorId: string,
    sessionId: string | null,
    operation: string,
    result: 'allowed' | 'denied',
    code: string | null,
    detail: Record<string, unknown>,
  ): Promise<void> {
    await uow.query(
      `insert into audit_events (tenant_id, actor_id, session_id, operation, result, code, detail)
       values ($1,$2,$3,$4,$5,$6,$7::jsonb)`,
      [uow.tenantId, actorId, sessionId, operation, result, code, JSON.stringify(detail)],
    );
  }
""",
)

# ② #createCustomer — the customer is written, then the event is written.
edit(
    "create-customer",
    """      return result.rows[0] ?? null;
    });
    await this.#audit(context.session.tenantId, context.session.actorId, context.session.sessionId, 'customer.create', 'allowed', null, { id });
""",
    """      await this.#auditIn(uow, context.session.actorId, context.session.sessionId, 'customer.create', 'allowed', null, { id });
      return result.rows[0] ?? null;
    });
""",
)

# ③ #createConversation — the conversation is written, then the event.
edit(
    "create-conversation",
    """          await persistBundle(uow, bundle);
        }
        return inserted.rows[0] ?? null;
      });
      await this.#audit(context.session.tenantId, context.session.actorId, context.session.sessionId, 'conversation.create', 'allowed', null, { ref });
""",
    """          await persistBundle(uow, bundle);
        }
        await this.#auditIn(uow, context.session.actorId, context.session.sessionId, 'conversation.create', 'allowed', null, { ref });
        return inserted.rows[0] ?? null;
      });
""",
)

# ④ #appendMessage — the two messages are written, then the event.
edit(
    "append-message",
    """        await persistBundle(uow, bundle);
        return { inbound: inbound.message, outbound: outbound.status === 'accepted' ? outbound.message : null };
      });
      await this.#audit(context.session.tenantId, context.session.actorId, context.session.sessionId, 'conversation.write', 'allowed', null, { target: ref });
""",
    """        await persistBundle(uow, bundle);
        await this.#auditIn(uow, context.session.actorId, context.session.sessionId, 'conversation.write', 'allowed', null, { target: ref });
        return { inbound: inbound.message, outbound: outbound.status === 'accepted' ? outbound.message : null };
      });
""",
)

# ⑤ #updateState — the state and its change log are written, then the event.
edit(
    "update-state",
    """          { reason: asString(body['reason']) ?? '', ...(memory ? { expectedVersion: memory.version } : {}) },
        );
        await persistBundle(uow, bundle);
        return updated;
      });
      await this.#audit(context.session.tenantId, context.session.actorId, context.session.sessionId, 'conversation.state.update', 'allowed', null, { target: ref, to });
""",
    """          { reason: asString(body['reason']) ?? '', ...(memory ? { expectedVersion: memory.version } : {}) },
        );
        await persistBundle(uow, bundle);
        await this.#auditIn(uow, context.session.actorId, context.session.sessionId, 'conversation.state.update', 'allowed', null, { target: ref, to });
        return updated;
      });
""",
)

# ⑥ #assign — the assignment and its change log are written, then the event.
edit(
    "assign",
    """          { reason: asString(body['reason']) ?? '' },
        );
        await persistBundle(uow, bundle);
        return updated;
      });
      await this.#audit(context.session.tenantId, context.session.actorId, context.session.sessionId, 'conversation.assign', 'allowed', null, { target: ref, assignee });
""",
    """          { reason: asString(body['reason']) ?? '' },
        );
        await persistBundle(uow, bundle);
        await this.#auditIn(uow, context.session.actorId, context.session.sessionId, 'conversation.assign', 'allowed', null, { target: ref, assignee });
        return updated;
      });
""",
)

# ⑦ #createTicket — the ticket and its change log are written, then the event.
edit(
    "create-ticket",
    """        const row = await readTicket(uow, context.session.tenantId, ref, this.#ticketScope(context));
        return { row, created: true };
      });
      await this.#audit(
        context.session.tenantId,
        context.session.actorId,
        context.session.sessionId,
        'ticket.create',
        'allowed',
        null,
        { ref },
      );
""",
    """        await this.#auditIn(uow, context.session.actorId, context.session.sessionId, 'ticket.create', 'allowed', null, { ref });
        const row = await readTicket(uow, context.session.tenantId, ref, this.#ticketScope(context));
        return { row, created: true };
      });
""",
)

# ⑧ #updateTicket — the ticket and its change log are written, then the event.
edit(
    "update-ticket",
    """        const row = await readTicket(uow, context.session.tenantId, ref, this.#ticketScope(context));
        return { kind: 'ok' as const, row };
      });
""",
    """        await this.#auditIn(uow, context.session.actorId, context.session.sessionId, operation, 'allowed', null, { ref });
        const row = await readTicket(uow, context.session.tenantId, ref, this.#ticketScope(context));
        return { kind: 'ok' as const, row };
      });
""",
)
edit(
    "update-ticket-audit-out",
    """      await this.#audit(
        context.session.tenantId,
        context.session.actorId,
        context.session.sessionId,
        operation,
        'allowed',
        null,
        { ref },
      );
      return { status: 200, body: { ok: true, ticket: outcome.row } };
""",
    """      return { status: 200, body: { ok: true, ticket: outcome.row } };
""",
)

# ⑨ #updateCrmCustomer — the customer is written, then the event.
edit(
    "update-crm-customer",
    """    const outcome = await UnitOfWork.run(this.#pool, context.session.tenantId, (uow) =>
      updateCustomer(uow, context.session.tenantId, customerId, patch),
    );
""",
    """    const outcome = await UnitOfWork.run(this.#pool, context.session.tenantId, async (uow) => {
      const written = await updateCustomer(uow, context.session.tenantId, customerId, patch);
      if (written.status === 'updated') {
        await this.#auditIn(uow, context.session.actorId, context.session.sessionId, 'crm.customer.update', 'allowed', null, { target: customerId, fields: changed });
      }
      return written;
    });
""",
)
edit(
    "update-crm-customer-audit-out",
    """    await this.#audit(
      context.session.tenantId,
      context.session.actorId,
      context.session.sessionId,
      'crm.customer.update',
      'allowed',
      null,
      { target: customerId, fields: changed },
    );
    return { status: 200, body: { ok: true, customer: outcome.customer, changed: changed } };
""",
    """    return { status: 200, body: { ok: true, customer: outcome.customer, changed: changed } };
""",
)

# ⑩ #sendReply — the reply is written, then the event.
edit(
    "send-reply",
    """        await persistBundle(uow, bundle);
        return outcome.message;
      });
      await this.#audit(
        context.session.tenantId,
        context.session.actorId,
        context.session.sessionId,
        'inbox.reply',
        'allowed',
        null,
        { target: ref },
      );
""",
    """        await persistBundle(uow, bundle);
        await this.#auditIn(uow, context.session.actorId, context.session.sessionId, 'inbox.reply', 'allowed', null, { target: ref });
        return outcome.message;
      });
""",
)

# ⑪ #writeRetention — the policy is written, then the event.
edit(
    "write-retention",
    """    const policy = await UnitOfWork.run(this.#pool, context.session.tenantId, async (uow) =>
      upsertRetentionPolicy(uow, context.session.tenantId, {
        dataClass: asString(body['data_class']) as DataClass,
        retentionDays: Number(body['retention_days'] ?? 0),
        onCancel: body['on_cancel'] === 'delete' ? 'delete' : 'retain',
      }),
    );
    await this.#audit(context.session.tenantId, context.session.actorId, context.session.sessionId, 'retention.write', 'allowed', null, { data_class: policy.dataClass });
""",
    """    const policy = await UnitOfWork.run(this.#pool, context.session.tenantId, async (uow) => {
      const written = await upsertRetentionPolicy(uow, context.session.tenantId, {
        dataClass: asString(body['data_class']) as DataClass,
        retentionDays: Number(body['retention_days'] ?? 0),
        onCancel: body['on_cancel'] === 'delete' ? 'delete' : 'retain',
      });
      await this.#auditIn(uow, context.session.actorId, context.session.sessionId, 'retention.write', 'allowed', null, { data_class: written.dataClass });
      return written;
    });
""",
)

# ⑫ #previewDeletion — the request of the deletion is written, then the event.
edit(
    "preview-deletion",
    """    const preview = await UnitOfWork.run(this.#pool, context.session.tenantId, (uow) =>
      previewDeletion(uow, context.session.tenantId, context.session.actorId, scope),
    );
    await this.#audit(context.session.tenantId, context.session.actorId, context.session.sessionId, 'privacy.delete.preview', 'allowed', null, { scope });
""",
    """    const preview = await UnitOfWork.run(this.#pool, context.session.tenantId, async (uow) => {
      const counted = await previewDeletion(uow, context.session.tenantId, context.session.actorId, scope);
      await this.#auditIn(uow, context.session.actorId, context.session.sessionId, 'privacy.delete.preview', 'allowed', null, { scope });
      return counted;
    });
""",
)

# ------------------------------------------------------------ the run


def main() -> int:
    repo = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/workspace/wasl-ai")
    source_path = repo / SOURCE
    if not source_path.exists():
        print(f"the file {source_path} does not exist", file=sys.stderr)
        return 2
    original = source_path.read_text(encoding="utf-8")
    patched = original
    for identifier, old, new in EDITS:
        count = patched.count(old)
        if count != 1:
            print(
                f"the edit `{identifier}` matches {count} times (it must match exactly one)",
                file=sys.stderr,
            )
            return 1
        patched = patched.replace(old, new, 1)
    diff = list(
        difflib.unified_diff(
            original.splitlines(keepends=True),
            patched.splitlines(keepends=True),
            fromfile=f"a/{SOURCE}",
            tofile=f"b/{SOURCE}",
            n=3,
        )
    )
    if not diff:
        print("the patch is empty", file=sys.stderr)
        return 1
    TARGET.write_text("".join(diff), encoding="utf-8")
    added = sum(1 for line in diff if line.startswith("+") and not line.startswith("+++"))
    removed = sum(1 for line in diff if line.startswith("-") and not line.startswith("---"))
    source_hash = hashlib.sha256(original.encode("utf-8")).hexdigest()
    patch_hash = hashlib.sha256("".join(diff).encode("utf-8")).hexdigest()
    print(f"the patch is written: {TARGET}")
    print(f"the source: {source_path}")
    print(f"the edits: {len(EDITS)} · the lines added: {added} · the lines removed: {removed}")
    print(f"the sha256 of the source: {source_hash}")
    print(f"the sha256 of the patch: {patch_hash}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
