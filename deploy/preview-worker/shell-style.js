// ============================================================
// WASl AI — تنسيق الغلاف المرجعي (موبايل · تابلت · لاب توب)
// ------------------------------------------------------------
// العقد: يصدّر واحد بس: SHELL_CSS (نص CSS).
// الألوان: نفس متغيرات الملف الأصلي من غير أي تغيير.
// الاتجاه: من اليمين لليسار (RTL).
// ممنوع: خطوط أو صور أو أي مورد من برّه — التطبيق يشتغل أوفلاين.
// المقاسات: موبايل (أقل من 720) · تابلت (720 لغاية 1180) · لاب توب (1180 فأكتر).
// زرار فتح القائمة: زرار (checkbox) جوه الهيدر معاه ليبل (label) يشيل منه.
// ============================================================

export const SHELL_CSS = `/* ============================================================
   WASl AI — تنسيق الغلاف المرجعي (شاشات المنتج)
   ------------------------------------------------------------
   الألوان: نفس متغيرات الملف الأصلي من غير أي تغيير.
   الاتجاه: من اليمين لليسار (RTL).
   ممنوع: خطوط أو صور أو أي مورد من برّه — التطبيق يشتغل أوفلاين.
   المقاسات: موبايل (أقل من 720) · تابلت (720 لغاية 1180) · لاب توب (1180 فأكتر).
   ============================================================ */

/* ---------- 1) الأساسيات ---------- */
:root {
  --bg:#0b0e14; --panel:#151b26; --panel-2:#1b2230; --line:#2a3342;
  --ink:#e6edf3; --muted:#9aa7b4; --accent:#4c8dff; --ok:#3fb950; --warn:#f0a132;
  --s1:4px; --s2:8px; --s3:12px; --s4:16px; --s5:24px; --s6:32px;
  --r1:8px; --r2:12px; --r3:14px;
  --sh1:0 1px 2px rgba(0,0,0,.35);
  --sh2:0 14px 34px rgba(0,0,0,.45);
}
*, *::before, *::after { box-sizing:border-box; }
html { direction:rtl; -webkit-text-size-adjust:100%; }
body {
  margin:0;
  min-height:100vh;
  min-height:100dvh;
  display:flex;
  flex-direction:column;
  background:var(--bg);
  color:var(--ink);
  font-family:"Segoe UI", Tahoma, Arial, sans-serif;
  font-size:16px;
  line-height:1.7;
  overflow-x:hidden;
}
h1, h2, h3 { line-height:1.4; }
p { margin:0 0 var(--s3); }
a { color:var(--accent); }
:focus { outline:2px solid var(--accent); outline-offset:2px; }
@supports selector(:focus-visible) {
  :focus:not(:focus-visible) { outline:none; }
  :focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
}
::selection { background:var(--accent); color:var(--bg); }

/* ---------- 2) الشريط فوقاني ---------- */
.top {
  position:sticky;
  top:0;
  z-index:60;
  display:flex;
  flex-wrap:wrap;
  align-items:center;
  gap:var(--s2) var(--s3);
  padding:var(--s3);
  background:var(--panel);
  border-bottom:1px solid var(--line);
  box-shadow:var(--sh1);
}
.top h1 { margin:0; font-size:1.0625rem; font-weight:700; }
.top .muted { color:var(--muted); font-size:.9375rem; }
.stats {
  display:flex;
  align-items:center;
  gap:var(--s2);
  flex:1 0 100%;
  margin:0;
  padding-bottom:var(--s1);
  overflow-x:auto;
  overflow-y:hidden;
  -webkit-overflow-scrolling:touch;
  scroll-snap-type:x proximity;
}
#stat-areas { display:flex; align-items:center; gap:var(--s2); flex:0 0 auto; }
.stat {
  display:inline-flex;
  align-items:center;
  gap:var(--s1);
  flex:0 0 auto;
  min-height:44px;
  padding:var(--s1) var(--s3);
  background:var(--panel-2);
  border:1px solid var(--line);
  border-radius:10px;
  color:var(--ink);
  font-size:.9375rem;
  line-height:1.5;
  white-space:nowrap;
  scroll-snap-align:start;
}
.stat b { color:var(--accent); font-weight:700; }
.stat .ok { color:var(--ok); }
.stat .warn { color:var(--warn); }
#role-select {
  min-height:44px;
  padding:0 var(--s1);
  border:0;
  border-radius:var(--r1);
  background:transparent;
  color:inherit;
  font:inherit;
  cursor:pointer;
}
#role-select option { background:var(--panel); color:var(--ink); }

/* ---------- 3) الهيكل ---------- */
.wrap { position:relative; display:flex; flex-direction:column; flex:1 1 auto; min-height:0; }
main {
  flex:1 1 auto;
  min-width:0;
  min-height:0;
  display:flex;
  flex-direction:column;
  padding:0;
  overflow-y:auto;
  overflow-x:hidden;
  -webkit-overflow-scrolling:touch;
}

/* ---------- 4) قائمة الشاشات ---------- */
nav {
  display:flex;
  flex-direction:column;
  gap:var(--s1);
  flex:0 0 auto;
  width:auto;
  max-height:46dvh;
  padding:var(--s3);
  background:var(--panel);
  border-bottom:1px solid var(--line);
  overflow-y:auto;
  overscroll-behavior:contain;
}
nav h2 {
  margin:var(--s4) 0 0;
  padding:0 var(--s2);
  color:var(--muted);
  font-size:.875rem;
  font-weight:700;
  letter-spacing:.3px;
}
nav h2:first-child { margin-top:0; }
.entry {
  position:relative;
  display:flex;
  align-items:center;
  gap:var(--s2);
  width:100%;
  min-height:48px;
  padding:var(--s2) var(--s3);
  background:transparent;
  border:1px solid transparent;
  border-radius:10px;
  color:var(--ink);
  font:inherit;
  font-size:1rem;
  text-align:start;
  cursor:pointer;
}
.entry:hover { background:var(--panel-2); }
.entry:active { background:var(--panel-2); }
.entry.active { background:var(--panel-2); border-color:var(--accent); }
.entry.active::before {
  content:"";
  position:absolute;
  inset-inline-start:-1px;
  top:10px;
  bottom:10px;
  width:3px;
  border-radius:2px;
  background:var(--accent);
}
.badge {
  margin-inline-start:auto;
  padding:2px 10px;
  border:1px solid var(--line);
  border-radius:999px;
  color:var(--muted);
  font-size:.8125rem;
  white-space:nowrap;
}
.badge.live { color:var(--ok); border-color:#1d4423; background:#10240f; }
.badge.wip { color:var(--warn); border-color:#5a3c10; background:#241a08; }

/* ---------- 5) الدرج على الموبايل ----------
   الغلاف بيشتغل من غير زرار ورضه بيشتغل معاه.
   لو الغلاف ضاف زرار فتح (checkbox hack):
     جوا الهيدر: <input type="checkbox" id="nav-toggle" class="nav-toggle">
     وجوا الهيدر: <label for="nav-toggle">القائمة</label>
   أو لو ضاف زرار (button) بيحط كلاس nav-open على body.
   أو لو ضاف details اسمه nav-drawer جواه summary.
   في الحالات دي القائمة بتتحول لدرج منزلق بيفتح ويقفل.
   ------------------------------------------------------------ */
@media (max-width:719.98px) {
  body:has(.nav-toggle:not([aria-expanded="true"])) .wrap nav,
  body:has(#nav-toggle:not([aria-expanded="true"])) .wrap nav,
  body:has(input.nav-toggle:not(:checked)) .wrap nav,
  body:has(details.nav-drawer:not([open])) .wrap nav {
    position:absolute;
    inset-block:0;
    inset-inline-start:0;
    z-index:40;
    width:min(86vw, 320px);
    max-height:none;
    border-bottom:0;
    border-inline-end:1px solid var(--line);
    box-shadow:var(--sh2);
    transform:translateX(100%);
    opacity:0;
    visibility:hidden;
    transition:transform .22s ease, opacity .18s ease, visibility 0s linear .22s;
  }
  body:has(.nav-toggle[aria-expanded="true"]) .wrap nav,
  body:has(#nav-toggle[aria-expanded="true"]) .wrap nav,
  body:has(input.nav-toggle:checked) .wrap nav,
  body:has(details.nav-drawer[open]) .wrap nav,
  body.nav-open:has(.nav-toggle) .wrap nav,
  body.nav-open .wrap nav {
    position:absolute;
    inset-block:0;
    inset-inline-start:0;
    z-index:40;
    width:min(86vw, 320px);
    max-height:none;
    border-bottom:0;
    border-inline-end:1px solid var(--line);
    box-shadow:var(--sh2);
    transform:translateX(0);
    opacity:1;
    visibility:visible;
    transition:transform .22s ease, opacity .18s ease;
  }
  .nav-scrim {
    position:absolute;
    inset:0;
    z-index:35;
    background:rgba(0,0,0,.55);
  }
  body:has(.nav-toggle:not([aria-expanded="true"])) .nav-scrim,
  body:has(#nav-toggle:not([aria-expanded="true"])) .nav-scrim,
  body:has(input.nav-toggle:not(:checked)) .nav-scrim,
  body:has(details.nav-drawer:not([open])) .nav-scrim { display:none; }
}

/* ---------- 6) زرار فتح القائمة ---------- */
.nav-toggle:not(input), .nav-toggle-btn,
.top label[for="nav-toggle"], .top label[for="nav_toggle"], .top [data-nav-toggle],
.nav-drawer > summary {
  display:inline-flex;
  align-items:center;
  justify-content:center;
  gap:var(--s2);
  min-height:44px;
  min-width:44px;
  padding:0 var(--s3);
  background:var(--panel-2);
  border:1px solid var(--line);
  border-radius:10px;
  color:var(--ink);
  font:inherit;
  font-size:.9375rem;
  cursor:pointer;
  user-select:none;
  list-style:none;
}
.nav-toggle:not(input):hover, .nav-toggle-btn:hover,
.top label[for="nav-toggle"]:hover, .nav-drawer > summary:hover { border-color:var(--accent); }
.nav-drawer > summary::-webkit-details-marker { display:none; }
input.nav-toggle, input#nav-toggle {
  position:absolute;
  width:1px;
  height:1px;
  margin:-1px;
  padding:0;
  border:0;
  overflow:hidden;
  clip-path:inset(50%);
  white-space:nowrap;
  opacity:0;
}
.top:has(input.nav-toggle:focus-visible) label[for="nav-toggle"],
.top:has(input#nav-toggle:focus-visible) label[for="nav-toggle"] {
  outline:2px solid var(--accent);
  outline-offset:2px;
}

/* ---------- 7) البطاقات والوسوم ---------- */
.card {
  margin:var(--s3);
  padding:var(--s4);
  background:var(--panel);
  border:1px solid var(--line);
  border-radius:var(--r3);
  box-shadow:var(--sh1);
  overflow-x:auto;
  -webkit-overflow-scrolling:touch;
}
.card h2 { margin:0 0 var(--s2); font-size:1.25rem; }
.card .lead { margin:0 0 var(--s4); color:var(--muted); font-size:1rem; }
.tag {
  display:inline-flex;
  align-items:center;
  gap:6px;
  padding:3px 11px;
  border:1px solid var(--line);
  border-radius:999px;
  color:var(--muted);
  font-size:.8125rem;
}
.tag.wip { color:var(--warn); border-color:#5a3c10; background:#241a08; }
.tag.live { color:var(--ok); border-color:#1d4423; background:#10240f; }
.empty { color:var(--muted); font-size:1rem; }
ul.items { margin:var(--s2) 0 0; padding-inline-start:var(--s5); color:var(--muted); font-size:1rem; }
ul.items li { margin-bottom:var(--s1); }

/* ---------- 8) الجداول (سكرول أفقي بدل تكديس) ---------- */
table { width:100%; min-width:560px; margin-top:var(--s3); border-collapse:collapse; font-size:1rem; }
th, td { padding:10px 12px; border-bottom:1px solid var(--line); text-align:start; vertical-align:top; }
th { color:var(--muted); font-size:.875rem; font-weight:700; white-space:nowrap; }
td.id {
  width:96px;
  color:var(--muted);
  font-family:ui-monospace, Menlo, Consolas, monospace;
  font-size:.8125rem;
  white-space:nowrap;
}
tbody tr:hover td { background:var(--panel-2); }

/* ---------- 9) شاشة المعاينة ---------- */
.screen {
  display:block;
  flex:1 1 auto;
  width:100%;
  height:100%;
  min-height:320px;
  border:0;
  border-radius:0;
  background:#fff;
}

/* ---------- 10) لوحة المشروع ---------- */
.dash { display:block; margin:var(--s3); }
.dash-head {
  display:flex;
  flex-wrap:wrap;
  align-items:baseline;
  gap:var(--s2) var(--s4);
  padding:var(--s4);
  background:var(--panel);
  border:1px solid var(--line);
  border-radius:var(--r3);
  box-shadow:var(--sh1);
}
.dash-head h2, .dash-head h3 { margin:0; font-size:1.25rem; }
.dash-head .open-count { margin-inline-start:auto; }
.dash-grid { display:grid; grid-template-columns:1fr; gap:var(--s3); margin-top:var(--s3); }
.progress {
  display:flex;
  flex-direction:column;
  gap:var(--s1);
  padding:var(--s4);
  background:var(--panel);
  border:1px solid var(--line);
  border-radius:var(--r3);
  box-shadow:var(--sh1);
}
.progress .value { color:var(--ink); font-size:1.5rem; font-weight:700; line-height:1.2; }
.progress .label { color:var(--muted); font-size:.9375rem; }
.progress .bar {
  margin-top:auto;
  height:10px;
  background:var(--panel-2);
  border:1px solid var(--line);
  border-radius:999px;
  overflow:hidden;
}
.progress .bar i { display:block; height:100%; background:var(--accent); }
.dash-table { width:100%; margin-top:var(--s3); overflow-x:auto; -webkit-overflow-scrolling:touch; }
table.dash-table { display:block; }
.dash-table > table { min-width:720px; }
.filters { display:flex; flex-wrap:wrap; gap:var(--s2); margin:var(--s3) 0; }
.filter {
  display:inline-flex;
  align-items:center;
  gap:var(--s2);
  min-height:44px;
  padding:var(--s1) var(--s4);
  background:var(--panel-2);
  border:1px solid var(--line);
  border-radius:999px;
  color:var(--ink);
  font:inherit;
  font-size:.9375rem;
  cursor:pointer;
}
.filter:hover { border-color:var(--accent); }
.filter[aria-pressed="true"], .filter.active { border-color:var(--accent); color:var(--accent); background:var(--panel); }
.check { display:block; color:var(--ink); font-size:.9375rem; }
.check:has(> input[type="checkbox"]) {
  display:inline-flex;
  align-items:center;
  gap:var(--s2);
  min-height:44px;
  padding:0 var(--s3);
  background:var(--panel);
  border:1px solid var(--line);
  border-radius:10px;
  cursor:pointer;
}
.check input[type="checkbox"] { width:20px; height:20px; accent-color:var(--accent); }
.row { color:var(--ink); }
.row:not(tr) {
  display:flex;
  flex-wrap:wrap;
  align-items:center;
  gap:var(--s1) var(--s3);
  margin-bottom:var(--s2);
  padding:var(--s3);
  background:var(--panel);
  border:1px solid var(--line);
  border-radius:var(--r2);
}
tr.row:hover td { background:var(--panel-2); }
.row .id {
  width:auto;
  color:var(--muted);
  font-family:ui-monospace, Menlo, Consolas, monospace;
  font-size:.8125rem;
  white-space:nowrap;
}
.row .title { flex:1 1 200px; font-weight:700; font-size:1rem; }
.row .state { white-space:nowrap; }
.row .reason, .row .next, .row .evidence { flex:1 1 100%; color:var(--muted); font-size:.9375rem; }
.state, .state-ok, .state-wip, .state-no {
  display:inline-flex;
  align-items:center;
  gap:6px;
  padding:3px 10px;
  border:1px solid var(--line);
  border-radius:999px;
  font-size:.8125rem;
  white-space:nowrap;
}
.state-ok { color:var(--ok); border-color:#1d4423; background:#10240f; }
.state-wip { color:var(--warn); border-color:#5a3c10; background:#241a08; }
.state-no { color:var(--muted); background:var(--panel-2); }
.state-ok::before { content:""; width:8px; height:8px; border-radius:50%; background:currentColor; }
.state-wip::before { content:""; width:9px; height:9px; border:2px solid currentColor; border-radius:50%; }
.state-no::before { content:""; width:10px; height:2px; border-radius:2px; background:currentColor; }
.reason-note {
  display:block;
  margin-top:var(--s1);
  padding-inline-start:var(--s3);
  border-inline-start:3px solid var(--line);
  color:var(--muted);
  font-size:.875rem;
}
.open-count {
  display:inline-flex;
  align-items:center;
  gap:var(--s1);
  padding:3px 10px;
  background:var(--panel-2);
  border:1px solid var(--line);
  border-radius:999px;
  color:var(--ink);
  font-size:.875rem;
  font-weight:700;
  white-space:nowrap;
}
.open-count b { color:var(--warn); }

/* ---------- 11) التابلت (720 لغاية 1180) ---------- */
@media (min-width:720px) {
  .wrap { flex-direction:row; }
  nav {
    flex:0 0 240px;
    width:240px;
    max-height:none;
    border-bottom:0;
    border-inline-end:1px solid var(--line);
  }
  main { padding:var(--s4); }
  .card { margin:0 0 var(--s4); }
  .dash { margin:0 0 var(--s4); }
  .stats { flex-wrap:wrap; overflow-x:visible; }
  .stat { min-height:0; }
  .dash-grid { grid-template-columns:repeat(2, minmax(0, 1fr)); }
  .screen { border:1px solid var(--line); border-radius:var(--r3); min-height:420px; }
  .nav-toggle:not(input), .nav-toggle-btn,
  .top label[for="nav-toggle"], .top label[for="nav_toggle"], .top [data-nav-toggle] { display:none; }
}

/* ---------- 12) اللاب توب (1180 فأكتر) ---------- */
@media (min-width:1180px) {
  .wrap {
    width:100%;
    max-width:1480px;
    margin-inline:auto;
    border-inline:1px solid var(--line);
  }
  nav { flex:0 0 290px; width:290px; }
  main { padding:var(--s5) var(--s6); }
  .top {
    padding-block:var(--s3);
    padding-inline:max(var(--s5), calc((100% - 1480px) / 2 + var(--s5)));
  }
  .top h1 { font-size:1.25rem; }
  .card, .dash { width:100%; max-width:1160px; margin-inline:auto; }
  .card { margin-block:0 var(--s5); }
  .dash { margin-block:0 var(--s5); }
  .dash-grid { grid-template-columns:repeat(3, minmax(0, 1fr)); }
  .card h2 { font-size:1.375rem; }
  .dash-head h2, .dash-head h3 { font-size:1.375rem; }
}

/* ---------- 13) تقليل الحركة ---------- */
@media (prefers-reduced-motion:reduce) {
  * { transition-duration:.01ms !important; animation-duration:.01ms !important; }
}
`;
