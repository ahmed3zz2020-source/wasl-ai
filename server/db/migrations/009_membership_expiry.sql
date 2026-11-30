-- ============================================================
-- WASL AI — FOUNDATION BUILD 01 / WAVE 13 (R2-09)
-- 009_membership_expiry.sql
-- ------------------------------------------------------------
-- ⛔ LOCAL ONLY: synthetic tenants/users only.
-- ⛔ Idempotent by design: safe to run again.
--
-- ⭐⭐ WHY THIS MIGRATION EXISTS
--   The expiry of a membership was DECLARED in the interface of the
--   mirror (`server/auth/registry.ts` · `MembershipRow.expires_at`) and
--   was NEVER LOADED from the database ⇒ ⇒ the column did not exist
--   ⇒ ⇒ the check of the core (`src/core/identity.ts` · `isExpired`)
--   could only answer `false` on the path of the server.
--   ⭐⭐ THE TRAP: a reader of the interface would believe the expiry
--   of a membership is enforced on the path of the server, and it was
--   not (the finding R2-09 of the review of the wave three).
--   ⭐⭐ THE OWNER DECIDED (2026-11-30): the column is added.
--
-- ⭐⭐ WHAT THIS MIGRATION ADDS
--   ONE column: `memberships.expires_at` (a timestamp with time zone)
--   ⇒ ⇒ null = the membership has no expiry (it lives until it is
--   revoked) ⇒ ⇒ a value in the past = the membership is finished
--   ⇒ ⇒ ⇒ and the mirror does not register it ⇒ ⇒ ⇒ its path is
--   ⇒ ⇒ ⇒ refused (403).
--
-- ⛔ THE OLD SCHEMA IS FROZEN
--   `001_foundation.sql` is NOT modified: the old schemas are frozen.
--
-- ⭐⭐ THE ISOLATION DOES NOT MOVE
--   The column belongs to the table `memberships` ⇒ ⇒ the policy of the
--   table (the tenant context) still decides the rows ⇒ ⇒ a membership
--   of another company is still invisible.
--   ⭐ The grant of the request role is on the TABLE ⇒ ⇒ the new column
--   is readable by the request path without a new grant.
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- 1) the expiry of a membership
-- ------------------------------------------------------------
-- ⭐⭐⭐ THE TRUTH OF THE DATABASE: the expiry lives with the row ⇒ ⇒
--   ⇒ the mirror reads it ⇒ ⇒ and the mirror refuses a row that is
--   ⇒ ⇒ finished (the rule of W13 · the fix of R2-09).
ALTER TABLE memberships
  ADD COLUMN IF NOT EXISTS expires_at timestamptz;

COMMENT ON COLUMN memberships.expires_at IS
  'The expiry of the membership: null = no expiry, a value in the past = the membership is finished';

INSERT INTO wasl_schema_migrations (version) VALUES ('009_membership_expiry')
  ON CONFLICT (version) DO NOTHING;

COMMIT;
