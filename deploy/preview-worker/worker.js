// ═══════════════════════════════════════════════════════════
// WASl AI — بوابة المعاينة المحمية (preview worker)
// ───────────────────────────────────────────────────────────
// الغرض: يخدم نسخة الواجهة التفاعلية (معاينة مركز العمل) على رابط
//         محمي بكلمة سر، من غير ما أي حد يفتحها من غيرها.
//
// ⭐ المحتوى نفسه مش متخزّن جوه العامل (worker) — بيتقرأ وقت الطلب
//   من الريبو العام عند commit معيّن (SHA) ⇒ المحتوى مربوط برقم
//   معروف، والنسخة المقفولة (SHA) ما بتتغيّرش.
//
// ⭐ كلمة السر مش في الكود — جوه secret (سر) في حساب الاستضافة،
//   وال比較 (المقارنة) وقت مقارنة سِرّية (constant-time).
//
// ⭐ الجلسة (session) موقّعة بـ HMAC-SHA256 بمفتاح سرّي تاني،
//   في كوكي (cookie).HttpOnly + Secure + SameSite=Strict.
//
// ⭐ الأرقام والقواعد في السطر الأول من كل جزء (بلا نجوم ولا مربعات).
// ═══════════════════════════════════════════════════════════

const REPO = 'ahmed3zz2020-source/wasl-ai';
const PAGE_PATH = 'docs/wasl-workbench-interactive.html';
const COOKIE_NAME = 'wasl_gate';
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;
const ATTEMPT_WINDOW_MS = 10 * 60 * 1000;
const ATTEMPT_LIMIT = 12;

const ATTEMPTS = new Map();

// ── الحماية الثابتة (security headers) ───────────────────
function baseHeaders(extra) {
  return Object.assign(
    {
      'x-content-type-options': 'nosniff',
      'x-frame-options': 'DENY',
      'referrer-policy': 'no-referrer',
      'x-robots-tag': 'noindex, nofollow',
    },
    extra || {},
  );
}

// ── أدوات التوقيع (signature) ─────────────────────────────
function toBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function signPayload(env, payload) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(env.SESSION_KEY),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  return toBase64Url(new Uint8Array(mac));
}

function constantTimeEquals(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function hasValidSession(env, request) {
  const header = request.headers.get('Cookie') || '';
  const hit = header
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(COOKIE_NAME + '='));
  if (!hit) return false;
  const value = hit.slice(COOKIE_NAME.length + 1);
  const dot = value.indexOf('.');
  if (dot < 0) return false;
  const exp = value.slice(0, dot);
  const mac = value.slice(dot + 1);
  const expected = await signPayload(env, exp);
  if (!constantTimeEquals(mac, expected)) return false;
  const expMs = Number(exp);
  return Number.isFinite(expMs) && expMs > Date.now();
}

// ── صفحة الدخول ──────────────────────────────────────────
function loginPage(message) {
  const note = message ? '<p class="bad">' + message + '</p>' : '';
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>WASL AI — بوابة المعاينة</title>
<style>
  :root { --bg:#0e1117; --panel:#161b22; --line:#2a323d; --ink:#e6edf3; --muted:#9aa7b4; --accent:#4c8dff; --bad:#f85149; }
  * { box-sizing: border-box; }
  body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center;
         background:var(--bg); color:var(--ink);
         font-family:"Segoe UI", Tahoma, Arial, sans-serif; line-height:1.7; }
  main { width:min(420px, 92vw); background:var(--panel); border:1px solid var(--line);
         border-radius:14px; padding:28px; }
  h1 { font-size:21px; margin:0 0 6px; }
  p { color:var(--muted); font-size:14px; margin:8px 0; }
  form { margin:18px 0 6px; display:flex; gap:8px; flex-wrap:wrap; }
  input { flex:1 1 180px; padding:11px 12px; border-radius:9px; border:1px solid var(--line);
          background:#0d1117; color:var(--ink); font-size:15px; }
  input:focus { outline:2px solid var(--accent); border-color:var(--accent); }
  button { padding:11px 20px; border-radius:9px; border:0; background:var(--accent);
           color:#04101f; font-size:15px; font-weight:700; cursor:pointer; }
  .bad { color:var(--bad); font-size:14px; }
  .tag { display:inline-block; border:1px solid var(--line); border-radius:999px;
         padding:3px 11px; font-size:12px; color:var(--muted); margin-top:14px; }
</style>
</head>
<body>
<main>
  <h1>WASL AI — بوابة المعاينة</h1>
  <p>المعاينة دي بتتفتح بكلمة سر بس. من غيرها الصفحة مش بتظهر.</p>
  ${note}
  <form method="post" action="/login">
    <input type="password" name="pw" placeholder="كلمة السر" autocomplete="current-password" required>
    <button type="submit">دخول</button>
  </form>
  <p>النسخة دي فيها بيانات اصطناعية للتدريب — مفيش أي بيانات عميل حقيقي.</p>
  <span class="tag">معاينة داخلية · مش دومين إنتاج</span>
</main>
</body>
</html>`;
}

// ── صفحة الخطأ ────────────────────────────────────────────
function errorPage(title, detail) {
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>WASL AI — ${title}</title>
<style>
 body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center;
        background:#0e1117; color:#e6edf3; font-family:"Segoe UI", Tahoma, Arial, sans-serif; }
 main { width:min(560px,92vw); background:#161b22; border:1px solid #2a323d; border-radius:14px; padding:26px; }
 h1 { font-size:20px; margin:0 0 8px; } p { color:#9aa7b4; font-size:14px; line-height:1.8; }
 code { color:#e6edf3; background:#0d1117; padding:2px 6px; border-radius:6px; }
</style></head>
<body><main><h1>${title}</h1><p>${detail}</p></main></body></html>`;
}

// ── عدّاد المحاولات ──────────────────────────────────────
function tooManyAttempts(ip) {
  const now = Date.now();
  const entry = ATTEMPTS.get(ip);
  if (!entry || now - entry.first > ATTEMPT_WINDOW_MS) {
    ATTEMPTS.set(ip, { count: 1, first: now });
    return false;
  }
  entry.count += 1;
  ATTEMPTS.set(ip, entry);
  return entry.count > ATTEMPT_LIMIT;
}

// ── خدمة صفحة المعاينة ───────────────────────────────────
async function servePreview(env) {
  const sha = env.PAGE_SHA;
  if (!sha) {
    return new Response(
      errorPage('المعاينة مش متظبطة', 'رقم النسخة (SHA) مش متظبط في إعدادات العامل.'),
      { status: 500, headers: baseHeaders({ 'content-type': 'text/html; charset=utf-8' }) },
    );
  }
  const url = 'https://raw.githubusercontent.com/' + REPO + '/' + sha + '/' + PAGE_PATH;
  let body = null;
  try {
    const res = await fetch(url, {
      headers: { 'user-agent': 'wasl-preview' },
      cf: { cacheTtl: 3600 },
    });
    if (res.ok) body = await res.text();
  } catch (err) {
    body = null;
  }
  if (!body) {
    return new Response(
      errorPage(
        'المعاينة مرفوضة مؤقتاً',
        'النسخة بتاعتنا من الريبو ما رجعتش دلوقتي. جرّب تاني بعد شوية.',
      ),
      { status: 502, headers: baseHeaders({ 'content-type': 'text/html; charset=utf-8' }) },
    );
  }
  return new Response(body, {
    status: 200,
    headers: baseHeaders({
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'content-security-policy':
        "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'self'",
    }),
  });
}

// ── العامل نفسه ──────────────────────────────────────────
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === '/robots.txt') {
      return new Response('User-agent: *\nDisallow: /\n', {
        status: 200,
        headers: baseHeaders({ 'content-type': 'text/plain; charset=utf-8' }),
      });
    }

    if (path === '/login' && request.method === 'POST') {
      if (!env.PREVIEW_PASSWORD || !env.SESSION_KEY) {
        return new Response(
          errorPage('البوابة مش متظبطة', 'سرّ المعاينة ناقص في إعدادات الحساب.'),
          { status: 503, headers: baseHeaders({ 'content-type': 'text/html; charset=utf-8' }) },
        );
      }
      const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
      if (tooManyAttempts(ip)) {
        return new Response(
          errorPage('محاولات كتير', 'استنى شوية وبعدين جرّب تاني.'),
          { status: 429, headers: baseHeaders({ 'content-type': 'text/html; charset=utf-8' }) },
        );
      }
      let form;
      try {
        form = await request.formData();
      } catch (err) {
        form = null;
      }
      const given = form ? String(form.get('pw') || '') : '';
      if (!constantTimeEquals(given, env.PREVIEW_PASSWORD)) {
        return new Response(loginPage('كلمة السر غلط — جرّب تاني.'), {
          status: 401,
          headers: baseHeaders({
            'content-type': 'text/html; charset=utf-8',
            'cache-control': 'no-store',
          }),
        });
      }
      const exp = String(Date.now() + SESSION_TTL_SECONDS * 1000);
      const mac = await signPayload(env, exp);
      const cookie =
        COOKIE_NAME + '=' + exp + '.' + mac + '; Path=/; Max-Age=' + SESSION_TTL_SECONDS +
        '; HttpOnly; Secure; SameSite=Strict';
      ATTEMPTS.delete(ip);
      return new Response(null, {
        status: 302,
        headers: baseHeaders({
          location: '/',
          'set-cookie': cookie,
          'cache-control': 'no-store',
        }),
      });
    }

    if (path === '/logout') {
      const expired =
        COOKIE_NAME + '=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict';
      return new Response(null, {
        status: 302,
        headers: baseHeaders({ location: '/', 'set-cookie': expired, 'cache-control': 'no-store' }),
      });
    }

    if (path === '/' || path === '/index.html') {
      if (await hasValidSession(env, request)) return servePreview(env);
      return new Response(loginPage(''), {
        status: 401,
        headers: baseHeaders({
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'no-store',
        }),
      });
    }

    return new Response(errorPage('الصفحة مش موجودة', 'الرابط ده مش موجود في المعاينة.'), {
      status: 404,
      headers: baseHeaders({ 'content-type': 'text/html; charset=utf-8' }),
    });
  },
};
