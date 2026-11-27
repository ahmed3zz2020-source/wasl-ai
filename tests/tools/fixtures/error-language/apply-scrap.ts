// ============================================================
// WASL AI — الموجة السادسة (w6-3) — خردة أداة التطبيق
// ------------------------------------------------------------
// ⭐ WHAT THIS FILE IS
//   a SCRAP: a tiny file that stands for `server/api/server.ts`
//   when the apply tool is tested on a copy (never on the server).
//   It holds ONE error site whose message is an English text.
// ⛔ It is NOT part of the server and it is never imported by it.
// ============================================================

export class ApplyScrap {
  async #answer(): Promise<{ status: number; body: unknown }> {
    return { status: 400, body: { ok: false, error: { code: 'scrap_code', message: 'the scrap is required' } } };
  }
}
