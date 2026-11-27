// ============================================================
// WASL AI — الموجة السادسة (w6-3) — خردة التدقيق
// ------------------------------------------------------------
// ⭐ WHAT THIS FILE IS
//   a SCRAP: a tiny file that holds ONE error site whose message is
//   an expression that the audit does NOT know ⇒ the site has no
//   classification ⇒ the audit MUST refuse (exit 1) instead of
//   guessing the language of the text.
// ⛔ It is NOT part of the server and it is never imported by it.
//   It lives with the test that proves the refusal.
// ============================================================

export class Scrap {
  async #answer(value: string): Promise<{ status: number; body: unknown }> {
    return { status: 400, body: { ok: false, error: { code: 'scrap_code', message: value } } };
  }

  async #run(): Promise<{ status: number; body: unknown }> {
    const value = 'scrap';
    return this.#answer(value);
  }
}
