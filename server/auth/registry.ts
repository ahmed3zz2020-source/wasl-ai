// ============================================================
// WASL AI — FOUNDATION BUILD 01 — tenant identity mirror
// ------------------------------------------------------------
// ⭐ The database is the source of truth for who exists and with
//   which role. This module mirrors that state into the core's own
//   LocalIdentityRegistry, so the core keeps deciding.
// ⭐ The mirror is rebuilt whenever the membership set or a role
//   changes, which is what makes a role change effective on the very
//   next request (no stale role can survive).
// ⛔ The mirror never grants a role by itself: the role comes from
//   the membership row, and the core still checks the capability.
// ============================================================
// ⭐⭐⭐ W13 · R2-09 — انتهاء العضوية يُقرأ من القاعدة الآن
//   ⭐⭐⭐ العيب: `MembershipRow.expires_at` كان معلنًا في الواجهة
//   ⭐⭐⭐ ولم يكن له عمود في القاعدة ولا استعلام في الخادم ⇒ ⇒ ⇒
//   ⭐⭐⭐ الحقل يبقى `undefined` ⇒ ⇒ ⇒ ⇒ ⇒ وفحص الانتهاء في النواة
//   ⭐⭐⭐ (`src/core/identity.ts` · `isExpired`) يُرجع دائمًا `false`
//   ⭐⭐⭐ على مسار الخادم ⇒ ⇒ ⇒ ⇒ ⇒ فالفخّ موجود.
//   ⭐⭐⭐ الإصلاح (بإذن المالك · 2026-11-30): عمود + استعلام + رفض.
//   ⭐⭐⭐ ① العضوية المنتهية لا تُسجَّل في المرآة أصلًا ⇒ ⇒ ⇒ فولا
//   ⭐⭐⭐ اسم للدور ولا صلاحية ⇒ ⇒ ⇒ ⇒ فمسارها يُرفض.
//   ⭐⭐⭐ ② القيمة غير المقروءة تُعامَل «منتهية» (إغلاق آمن).
//   ⭐⭐⭐ ③ منطق التاريخ مُستعار من `server/auth/sessions.ts`.
// ============================================================

import {
  LocalIdentityRegistry,
  createLocalIdentitySources,
  type LocalIdentitySources,
  type TrustedRole,
} from '../../src/core/index.ts';
import { issueIdentityAdminAuthority } from '../../src/core/identity.ts';
// ⭐⭐⭐ منطق التاريخ لا يُكرَّر هنا: القارئ الوحيد هو وحدة الجلسات.
import { expiresAtMillis } from './sessions.ts';

export interface MembershipRow {
  readonly membership_id: string;
  readonly user_id: string;
  readonly role: TrustedRole;
  readonly status: string;
  /**
   * ⭐⭐⭐ W13 · R2-09: تاريخ انتهاء العضوية.
   * ⭐⭐⭐ القيم المحتملة: `undefined` أو `null` = بلا انتهاء ·
   * ⭐⭐⭐ نصّ (ISO) · كائن `Date` (وهو ما يُعيده السائق).
   * ⭐⭐⭐ سبب التوسّع: السطر الذي يضيفه صاحب `server/api/server.ts`
   * ⭐⭐⭐ هو `expires_at: row.expires_at ?? null` ⇒ ⇒ ⇒ وهو سطر
   * ⭐⭐⭐ واحد لا يُتغيّر.
   */
  readonly expires_at?: string | Date | null;
  /**
   * ⭐⭐⭐ w5-1: ⭐⭐⭐ the tenant that OWNS this membership row.
   * ⭐⭐⭐ It is OPTIONAL for one reason only: ⭐⭐⭐ the caller that
   * ⭐⭐⭐ reads the rows today does not select the column ⇒ ⭐⭐⭐ a
   * ⭐⭐⭐ missing value means "the caller already scoped the rows in
   * ⭐⭐⭐ its SQL" ⇒ ⭐⭐⭐ and a PRESENT value is CHECKED ⇒ ⭐⭐⭐ a
   * ⭐⭐⭐ row of another tenant is refused ⇒ ⭐⭐⭐ never registered.
   * ⭐⭐⭐ The companion patch that selects the column lives in
   * ⭐⭐⭐ `proposed/` (the file belongs to another assistant).
   */
  readonly tenant_id?: string;
}

export interface TenantIdentityMirror {
  readonly tenantId: string;
  readonly registry: LocalIdentityRegistry;
  readonly sources: LocalIdentitySources;
  readonly ownerMembershipId: string;
  readonly signature: string;
  /**
   * ⭐⭐⭐ w5-1: how many rows were REFUSED because they belong to
   * ⭐⭐⭐ another tenant ⇒ ⭐⭐⭐ zero in a healthy request ⇒ ⭐⭐⭐ a
   * ⭐⭐⭐ number that is not zero is a fact the owner wants to see.
   */
  readonly refusedRows: number;
  /**
   * ⭐⭐⭐ W13 · R2-09: كم صفًّا لم يُسجَّل لأنه منتهي.
   * ⭐⭐⭐ صفر في طلب سليم ⇒ ⇒ ⇒ ⇒ رقم غير صفر هو حقيقة يراها المالك.
   */
  readonly expiredRows: number;
}

/**
 * ⭐⭐⭐ W13 · R2-09: تاريخ الانتهاء في شكله الموحّد (ISO).
 * ⭐⭐⭐ `null` = لا تاريخ (بلا انتهاء) · أو قيمة لا تُقرأ.
 */
export function normalizeMembershipExpiry(
  value: string | Date | null | undefined,
): string | null {
  if (value === undefined || value === null) return null;
  if (value instanceof Date) {
    const millis = value.getTime();
    return Number.isFinite(millis) ? value.toISOString() : null;
  }
  const millis = expiresAtMillis(value);
  if (millis === null) return null;
  return new Date(millis).toISOString();
}

/**
 * ⭐⭐⭐ W13 · R2-09: هل انتهت العضوية عند لحظة معيّنة؟
 * ⭐⭐⭐ الدالة نقية (لا ساعة داخلية) ⇒ ⇒ ⇒ فيمكن اختبارها وحدها.
 * ⭐⭐⭐ ① بلا تاريخ ⇒ ⇒ ⇒ ليست منتهية (العضوية تعيش حتى تُلغى).
 * ⭐⭐⭐ ② تاريخ في الماضي أو الآن ⇒ ⇒ ⇒ منتهية.
 * ⭐⭐⭐ ③ تاريخ لا يُقرأ ⇒ ⇒ ⇒ **منتهية** (إغلاق آمن) ⇒ ⇒ ⇒ فالقيمة
 * ⭐⭐⭐    التالفة أو غير المعروفة لا تُبقي العضوية حيّة.
 */
export function isMembershipExpired(row: MembershipRow, nowMs: number): boolean {
  const raw = row.expires_at;
  if (raw === undefined || raw === null) return false;
  const millis = expiresAtMillis(raw);
  if (millis === null) return true;
  return millis <= nowMs;
}

/**
 * ⭐⭐⭐ W13 · R2-09: بصمة مجموعة العضويات.
 * ⭐⭐⭐ ⭐⭐⭐ صار التاريخ جزءًا من البصمة ⇒ ⇒ ⇒ ⇒ فأي تغيّر في
 * ⭐⭐⭐ ⭐⭐⭐ `expires_at` يبني المرآة من جديد ⇒ ⇒ ⇒ ⇒ ⇒ (ولولا ذلك
 * ⭐⭐⭐ ⭐⭐⭐ لبقيت مرآة الخادم المخزَّنة تحمل عضوًا منتهيًا).
 */
export function membershipSignature(tenantId: string, rows: readonly MembershipRow[]): string {
  return (
    rows
      .map(
        (row) =>
          `${row.membership_id}:${row.role}:${row.status}:${row.tenant_id ?? ''}:${
            normalizeMembershipExpiry(row.expires_at) ?? ''
          }`,
      )
      .sort()
      .join('|') + `#${tenantId}`
  );
}

/**
 * ⭐ Build (or rebuild) the mirror for one tenant.
 * ⭐ The first registered identity must be the owner (core rule), so
 *   the owner is registered first and then issues the authority for
 *   the rest of the tenant members.
 * ⭐⭐⭐ w5-1: ⭐⭐⭐ THE ROWS MUST BELONG TO THIS TENANT ⇒ ⭐⭐⭐ a row
 *   ⭐⭐⭐ of another tenant is REFUSED (it is never registered) ⇒ ⭐⭐⭐ the
 *   ⭐⭐⭐ mirror never grants a role to an actor of another company ⇒ ⭐⭐⭐
 *   ⭐⭐⭐ the owner is chosen among the rows of THIS tenant only ⇒
 *   ⭐⭐⭐ ⭐⭐⭐ (the old code chose it among all the rows ⇒ ⭐⭐⭐ the
 *   ⭐⭐⭐ ⭐⭐⭐ authority of a foreign owner could have been issued
 *   ⭐⭐⭐ ⭐⭐⭐ for this tenant).
 * ⭐⭐⭐ W13 · R2-09: ⭐⭐⭐ the row that is FINISHED is not registered
 *   ⭐⭐⭐ at all ⇒ ⭐⭐⭐ no role and no capability for it ⇒ ⭐⭐⭐ ⇒
 *   ⭐⭐⭐ its path is refused (403) ⇒ ⇒ ⇒ ⇒ (the core answers
 *   ⭐⭐⭐ `identity_unknown` ⇒ ⇒ ⇒ ⇒ because the identity is absent
 *   ⭐⭐⭐ from the registry).
 * ⭐⭐⭐ the OWNER that is finished ⇒ ⇒ ⇒ ⇒ the tenant has no owner
 *   ⭐⭐⭐ ⇒ ⇒ ⇒ ⇒ the mirror is null ⇒ ⇒ ⇒ ⇒ ⇒ the answer is 403
 *   ⭐⭐⭐ (the same answer as a tenant without an active owner).
 */
export function buildMirror(
  tenantId: string,
  rows: readonly MembershipRow[],
  nowMs: number = Date.now(),
): TenantIdentityMirror | null {
  // ⭐⭐⭐ w5-1: ⭐⭐⭐ the filter of the tenant comes FIRST ⇒ ⭐⭐⭐
  //   ⭐⭐⭐ everything below (the owner, the authority, the registry)
  //   ⭐⭐⭐ sees the members of THIS tenant and nothing else.
  const own = rows.filter((row) => row.tenant_id === undefined || row.tenant_id === tenantId);
  const refusedRows = rows.length - own.length;

  // ⭐⭐⭐ W13 · R2-09: ⭐⭐⭐ الصفوف المنتهية تُحذف من المرآة ⇒ ⇒ ⇒
  //   ⭐⭐⭐ ⇒ ⇒ تُحذف قبل اختيار المالك ⇒ ⇒ ⇒ ⇒ ⇒ (فلا يُطالَب مالك
  //   ⭐⭐⭐ ⇒ ⇒ منتهي بصلاحية الإدارة) ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
  const live = own.filter((row) => !isMembershipExpired(row, nowMs));
  const expiredRows = own.length - live.length;

  const owner = live.find((row) => row.role === 'owner' && row.status === 'active');
  if (!owner) return null;

  const registry = new LocalIdentityRegistry();
  // The authority must be issued by the core (a forged object is refused
  // by the core itself), and it is issued for the owner of this tenant.
  const authority = issueIdentityAdminAuthority({
    identity_id: owner.membership_id,
    tenant_id: tenantId,
    actor_id: owner.user_id,
    role: 'owner',
    status: 'active',
    expires_at: normalizeMembershipExpiry(owner.expires_at),
  });
  registry.register(
    {
      identity_id: owner.membership_id,
      tenant_id: tenantId,
      actor_id: owner.user_id,
      role: 'owner',
      expires_at: normalizeMembershipExpiry(owner.expires_at),
    },
    authority,
  );

  for (const row of live) {
    if (row.membership_id === owner.membership_id) continue;
    if (row.status !== 'active') continue;
    try {
      registry.register(
        {
          identity_id: row.membership_id,
          tenant_id: tenantId,
          actor_id: row.user_id,
          role: row.role,
          expires_at: normalizeMembershipExpiry(row.expires_at),
        },
        authority,
      );
    } catch {
      // A rejected registration means the row is not usable as an
      // identity (bad shape or expired). It simply stays unknown.
    }
  }

  const sources = createLocalIdentitySources(registry);
  return {
    tenantId,
    registry,
    sources,
    ownerMembershipId: owner.membership_id,
    signature: membershipSignature(tenantId, rows),
    refusedRows,
    expiredRows,
  };
}
