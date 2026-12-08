// ============================================================
// WASl AI — بوابة المعاينة المحمية + واجهة المشروع
// ------------------------------------------------------------
// الغرض: يخدم واجهة المشروع كاملة (شاشات مبنية + شاشات ناقصة
//        معلّمة "قيد التنفيذ") على رابط محمي بكلمة سر.
//
// ⭐ المحتوى نفسه مش متخزّن جوه العامل (worker):
//   ⭐ شاشات الواجهة الحقيقية بتتقرأ وقت الطلب من الريبو العام
//     عند commit معيّن (SHA) ⇒ ⇒ ⇒ والنسخة المقفولة ما بتتغيّرش.
//   ⭐ لوحة الإنجاز بتتقرأ من الريبو برضه ⇒ ⇒ ⇒ فالغلاف بيفرح في أي
//     ثانية ⇒ ⇒ ⇒ مفيش رقم مكتوب بإيدنا.
//
// ⭐ كلمة السر مش في الكود — جوه secret (سرّ) في حساب الاستضافة،
//   والمقارنة وقت مقارنة سِرّية (constant-time).
//
// ⭐ الجلسة (session) موقّعة بـ HMAC-SHA256 بمفتاح سرّي تاني،
//   في كوكي (cookie). HttpOnly + Secure + SameSite=Strict.
//
// ⭐ الدخول بضغطة: رابط فيه مفتاح (key) ⇒ يفتح من غير كلمة سر
//   وبيحفظ الجلسة سنة كاملة ⇒ ⇒ ⇒ بعد كده يفتح من المفضلة.
//
// ⭐ الـAPI هنا وهمية (بيانات اصطناعية) وبنفس shape الردود الحقيقية
//   ⇒ ⇒ ⇒ عشان الواجهة الحقيقية تشتغل زي ما هي.
// ============================================================

import { handleMockApi } from './mock-api.js';
import { guideHtml } from './guide.js';
import { shellHtml } from './shell.js';

const REPO = 'ahmed3zz2020-source/wasl-ai';
const PAGE_PATH = 'docs/wasl-workbench-interactive.html';
const OPEN_ITEMS_PATH = 'docs/open-items/open-items.json';
const COOKIE_NAME = 'wasl_gate';
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;
const REMEMBER_TTL_SECONDS = 365 * 24 * 60 * 60;
const ATTEMPT_WINDOW_MS = 10 * 60 * 1000;
const ATTEMPT_LIMIT = 12;

/** ⭐ ملفات الواجهة اللي بتتخدم من الريبو (قائمة مسموحة — مفيش مسار مفتوح). */
const UI_FILES = Object.freeze({
  '/ui/inbox.html': { path: 'server/ui/inbox.html', type: 'text/html; charset=utf-8' },
  '/ui/inbox.js': { path: 'server/ui/inbox.js', type: 'text/javascript; charset=utf-8' },
  '/ui/inbox.css': { path: 'server/ui/inbox.css', type: 'text/css; charset=utf-8' },
  '/ui/crm.html': { path: 'server/ui/crm.html', type: 'text/html; charset=utf-8' },
  '/ui/crm.js': { path: 'server/ui/crm.js', type: 'text/javascript; charset=utf-8' },
  '/ui/crm.css': { path: 'server/ui/crm.css', type: 'text/css; charset=utf-8' },
  '/ui/tickets.html': { path: 'server/ui/tickets.html', type: 'text/html; charset=utf-8' },
  '/ui/tickets.js': { path: 'server/ui/tickets.js', type: 'text/javascript; charset=utf-8' },
  '/ui/tickets.css': { path: 'server/ui/tickets.css', type: 'text/css; charset=utf-8' },
});

const ATTEMPTS = new Map();

// ── الحماية الثابتة (security headers) ───────────────────
function baseHeaders(extra) {
  return Object.assign(
    {
      'x-content-type-options': 'nosniff',
      'x-frame-options': 'SAMEORIGIN',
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

function sessionCookie(expMs, ttlSeconds) {
  return (
    COOKIE_NAME + '=' + expMs + '.' + '' + '; Path=/; Max-Age=' + ttlSeconds +
    '; HttpOnly; Secure; SameSite=Strict'
  );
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
  main { width:min(430px, 92vw); background:var(--panel); border:1px solid var(--line);
         border-radius:14px; padding:28px; }
  h1 { font-size:21px; margin:0 0 6px; }
  p { color:var(--muted); font-size:14px; margin:8px 0; }
  form { margin:18px 0 6px; display:flex; gap:8px; flex-wrap:wrap; }
  input[type=password] { flex:1 1 180px; padding:11px 12px; border-radius:9px; border:1px solid var(--line);
          background:#0d1117; color:var(--ink); font-size:15px; }
  input:focus { outline:2px solid var(--accent); border-color:var(--accent); }
  button { padding:11px 20px; border-radius:9px; border:0; background:var(--accent);
           color:#04101f; font-size:15px; font-weight:700; cursor:pointer; }
  label.keep { display:flex; align-items:center; gap:8px; font-size:13px; color:var(--muted); }
  .bad { color:var(--bad); font-size:14px; }
  .tag { display:inline-block; border:1px solid var(--line); border-radius:999px;
         padding:3px 11px; font-size:12px; color:var(--muted); margin-top:14px; }
  a { color:var(--accent); font-size:13px; }
</style>
</head>
<body>
<main>
  <h1>WASL AI — بوابة المعاينة</h1>
  <p>المعاينة دي بتتفتح بكلمة سر بس. من غيرها الصفحة مش بتظهر.</p>
  ${note}
  <form method="post" action="/login">
    <input type="password" name="pw" placeholder="كلمة السر" autocomplete="current-password" required>
    <input type="hidden" name="next" value="/">
    <button type="submit">دخول</button>
  </form>
  <label class="keep"><input type="checkbox" name="remember" value="1"> افتكرني على الجهاز ده (سنة كاملة)</label>
  <p>مش فاهم؟ <a href="/start">ابدأ من صفحة الشرح</a></p>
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
 a { color:#4c8dff; }
</style></head>
<body><main><h1>${title}</h1><p>${detail}</p><p><a href="/start">ارجع لصفحة الشرح</a></p></main></body></html>`;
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

// ── قراءة ملف من الريبو عند commit معيّن ─────────────────
// ⭐ الملفات المقفولة (SHA) ⇒ الكاش عادي (الملف ما بيتغيّرش).
// ⭐ الملفات الحيّة (فرع main) ⇒ الكاش بيتكسر ⇒ لأن الملف بيتحدّث
//   والنسخة القديمة ما تبغاش تتقفل في الكاش لساعتين.
async function fetchFromRepo(sha, path, live) {
  const url =
    'https://raw.githubusercontent.com/' + REPO + '/' + sha + '/' + path +
    (live ? '?v=' + Date.now() : '');
  const res = await fetch(url, {
    headers: { 'user-agent': 'wasl-preview' },
    cf: { cacheTtl: live ? 0 : 3600 },
  });
  if (!res.ok) return null;
  return await res.text();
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

    // ⭐ الدخول بضغطة: الرابط اللي فيه المفتاح ⇒ جلسة سنة.
    if (path === '/' && url.searchParams.get('k')) {
      const key = url.searchParams.get('k');
      if (!env.PREVIEW_KEY || !env.SESSION_KEY || !constantTimeEquals(key, env.PREVIEW_KEY)) {
        return new Response(errorPage('المفتاح مش صحيح', 'الرalink ده مش صالح للدخول.'), {
          status: 401,
          headers: baseHeaders({ 'content-type': 'text/html; charset=utf-8' }),
        });
      }
      const expMs = Date.now() + REMEMBER_TTL_SECONDS * 1000;
      const mac = await signPayload(env, String(expMs));
      const cookie =
        COOKIE_NAME + '=' + expMs + '.' + mac + '; Path=/; Max-Age=' + REMEMBER_TTL_SECONDS +
        '; HttpOnly; Secure; SameSite=Strict';
      return new Response(null, {
        status: 302,
        headers: baseHeaders({ location: '/', 'set-cookie': cookie, 'cache-control': 'no-store' }),
      });
    }

    // ⭐ صفحة الشرح (من غير بوابة — فيها تفسير مفيش فيه سر).
    if (path === '/start') {
      return new Response(guideHtml(), {
        status: 200,
        headers: baseHeaders({
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'no-store',
          'content-security-policy':
            "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'self'; frame-src 'self'",
        }),
      });
    }

    if (path === '/logout') {
      const expired = COOKIE_NAME + '=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict';
      return new Response(null, {
        status: 302,
        headers: baseHeaders({ location: '/start', 'set-cookie': expired, 'cache-control': 'no-store' }),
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
      let form = null;
      try {
        form = await request.formData();
      } catch (err) {
        form = null;
      }
      const given = form ? String(form.get('pw') || '') : '';
      const next = form ? String(form.get('next') || '/') : '/';
      const remember = form ? form.get('remember') !== null : false;
      if (!constantTimeEquals(given, env.PREVIEW_PASSWORD)) {
        return new Response(loginPage('كلمة السر غلط — جرّب تاني.'), {
          status: 401,
          headers: baseHeaders({
            'content-type': 'text/html; charset=utf-8',
            'cache-control': 'no-store',
          }),
        });
      }
      const ttl = remember ? REMEMBER_TTL_SECONDS : SESSION_TTL_SECONDS;
      const expMs = Date.now() + ttl * 1000;
      const mac = await signPayload(env, String(expMs));
      const cookie =
        COOKIE_NAME + '=' + expMs + '.' + mac + '; Path=/; Max-Age=' + ttl +
        '; HttpOnly; Secure; SameSite=Strict';
      ATTEMPTS.delete(ip);
      return new Response(null, {
        status: 302,
        headers: baseHeaders({
          location: next.startsWith('/') ? next : '/',
          'set-cookie': cookie,
          'cache-control': 'no-store',
        }),
      });
    }

    // ⭐ الـAPI الوهمية (نفس shape الردود الحقيقية).
    if (path.startsWith('/api/')) {
      const answer = await handleMockApi(request, url);
      if (answer && answer.text !== undefined) {
        return new Response(answer.text, {
          status: answer.status,
          headers: baseHeaders({
            'content-type': 'text/csv; charset=utf-8',
            'content-disposition': 'attachment; filename="tickets.csv"',
          }),
        });
      }
      if (answer) {
        return new Response(JSON.stringify(answer.body), {
          status: answer.status,
          headers: baseHeaders({
            'content-type': 'application/json; charset=utf-8',
            'cache-control': 'no-store',
          }),
        });
      }
      return new Response(JSON.stringify({ ok: false, error: { code: 'route_not_found', message: path } }), {
        status: 404,
        headers: baseHeaders({ 'content-type': 'application/json; charset=utf-8' }),
      });
    }

    // ⭐ ملفات الواجهة الحقيقية من الريبو عند commit معيّن.
    const uiFile = UI_FILES[path];
    if (uiFile) {
      if (!env.UI_SHA) {
        return new Response(errorPage('الملف مش متاح', 'رقم النسخة (SHA) مش متظبطة.'), {
          status: 500,
          headers: baseHeaders({ 'content-type': 'text/html; charset=utf-8' }),
        });
      }
      const body = await fetchFromRepo(env.UI_SHA, uiFile.path);
      if (body === null) {
        return new Response(errorPage('الملف مش موجود', 'الملف ده مش موجود في النسخة دي من الريبو.'), {
          status: 404,
          headers: baseHeaders({ 'content-type': 'text/html; charset=utf-8' }),
        });
      }
      return new Response(body, {
        status: 200,
        headers: baseHeaders({
          'content-type': uiFile.type,
          'cache-control': 'no-store',
          'content-security-policy':
            "default-src 'none'; style-src 'self'; script-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'",
        }),
      });
    }

    // ⭐ من هنا ورا البوابة.
    if (path === '/' || path === '/app' || path === '/workbench') {
      if (!(await hasValidSession(env, request))) {
        return new Response(loginPage(''), {
          status: 401,
          headers: baseHeaders({
            'content-type': 'text/html; charset=utf-8',
            'cache-control': 'no-store',
          }),
        });
      }
      if (path === '/workbench') {
        if (!env.PAGE_SHA) {
          return new Response(errorPage('المعاينة مش متظبطة', 'رقم النسخة (SHA) مش متظبطة.'), {
            status: 500,
            headers: baseHeaders({ 'content-type': 'text/html; charset=utf-8' }),
          });
        }
        const body = await fetchFromRepo(env.PAGE_SHA, PAGE_PATH);
        if (body === null) {
          return new Response(errorPage('المعاينة مرفوضة مؤقتاً', 'النسخة بتاعتنا من الريبو ما رجعتش دلوقتي.'), {
            status: 502,
            headers: baseHeaders({ 'content-type': 'text/html; charset=utf-8' }),
          });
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
      const boardText = env.BOARD_SHA
        ? await fetchFromRepo(env.BOARD_SHA, 'docs/completion-board.json', true)
        : null;
      let board = { items: [], areas: [] };
      if (boardText) {
        try {
          board = JSON.parse(boardText);
        } catch (err) {
          board = { items: [], areas: [] };
        }
      }
      const openItemsText = env.BOARD_SHA
        ? await fetchFromRepo(env.BOARD_SHA, OPEN_ITEMS_PATH, true)
        : null;
      let openItems = { items: [], totals: {} };
      if (openItemsText) {
        try {
          openItems = JSON.parse(openItemsText);
        } catch (err) {
          openItems = { items: [], totals: {} };
        }
      }
      return new Response(shellHtml(board, openItems), {
        status: 200,
        headers: baseHeaders({
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'no-store',
          'content-security-policy':
            "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-src 'self'; connect-src 'self'; form-action 'self'",
        }),
      });
    }

    return new Response(errorPage('الصفحة مش موجودة', 'الرابط ده مش موجود في المعاينة.'), {
      status: 404,
      headers: baseHeaders({ 'content-type': 'text/html; charset=utf-8' }),
    });
  },
};
