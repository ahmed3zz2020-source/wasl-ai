// ============================================================
// WASl AI — غلاف واجهة المشروع وصفحة الشرح
// ------------------------------------------------------------
// ⭐ الغلاف بيجمع كل شاشات المنتج في مكان واحد:
//   ⭐ الشاشات اللي مبنية فعلاً (وارد · عملاء · تذاكر · مركز عمل)
//     بتتخدم زي ما هي من كود الواجهة الحقيقي في المستودع.
//   ⭐ الشاشات اللي لسه ناقصة بتظهر بلوحة "قيد التنفيذ" وبنودها.
//   ⭐ ولوحة المشروع بتجمع النسب وقائمة الناقص مع السبب.
// ⭐ لوحة الإنجاز والبنود المفتوحة بيتقروا وقت الطلب من الريبو
//   ⇒ ⇒ ⇒ فالغلاف بيفرح في أي ثانية ⇒ ⇒ ⇒ مفيش رقم مكتوب بإيدنا.
// ============================================================

import { dashboardHtml } from './dashboard.js';
import { ALL_SCREENS, SCREEN_GROUPS } from './modules.js';
import { SHELL_CSS } from './shell-style.js';

/**
 * ⭐ خريطة الشاشات — الشاشات المبنية بالروابط، والناقصة بأرقام اللوحة.
 */
const MODULES = [
  { id: 'dashboard', name: 'لوحة المشروع', note: '', items: [] },
  ...SCREEN_GROUPS.flatMap((group) =>
    group.screens.map((screen) => ({
      id: screen.id,
      name: screen.name,
      screen: screen.screen ?? null,
      note: screen.note ?? '',
      items: screen.items ?? [],
    })),
  ),
];

/**
 * ⭐ يبني صفحة الغلاف — لوحة الإنجاز والبنود المفتوحة بتتخمّن جواها
 *   (JSON) ⇒ الشغل كله بيحصل في المتصفح والرقم بييجي من الريبو.
 */
export function shellHtml(board, openItems) {
  const dashboard = dashboardHtml(board, openItems);
  const GROUPS = [
    { name: 'المشاهدة', ids: ['dashboard'] },
    ...SCREEN_GROUPS.map((group) => ({
      name: group.name,
      ids: group.screens.map((screen) => screen.id),
    })),
  ];
  const script = `
    const board = JSON.parse(document.getElementById('wasl-board').textContent || '{}');
    const openItems = JSON.parse(document.getElementById('wasl-open-items').textContent || '{}');
    const MODULES = ${JSON.stringify(MODULES)};
    const GROUPS = ${JSON.stringify(GROUPS)};
    const byId = new Map((board.items || []).map((item) => [item.id, item]));
    const done = (board.items || []).filter((item) => item.done).length;
    const total = (board.items || []).length;
    const pct = total > 0 ? ((done / total) * 100).toFixed(1) : '0';

    document.getElementById('stat-total').innerHTML =
      '<b>' + done + ' من ' + total + '</b> منجزة (' + pct + '%)';
    document.getElementById('stat-open').innerHTML =
      '<b class="warn">' + (total - done) + '</b> بند لسه مفتوح';
    document.getElementById('stat-areas').innerHTML = (board.areas || [])
      .map((area) => {
        const rows = (board.items || []).filter((item) => item.area === area.id);
        const ok = rows.filter((item) => item.done).length;
        return '<span class="stat">' + area.name + ' <b>' + ok + '/' + rows.length + '</b></span>';
      })
      .join('');

    const nav = document.getElementById('nav');
    const main = document.getElementById('main');

    const groups = GROUPS.map((group) => ({
      name: group.name,
      screens: MODULES.filter((m) => group.ids.includes(m.id)),
    }));

    nav.innerHTML = groups.map((group) =>
      '<h2>' + group.name + '</h2>' +
      group.screens.map((module) => {
        const items = module.items.map((id) => byId.get(id)).filter(Boolean);
        const open = items.filter((item) => !item.done).length;
        const live = module.screen && open === 0;
        const badge = live
          ? '<span class="badge live">شغّالة</span>'
          : '<span class="badge wip">قيد التنفيذ</span>';
        return '<button class="entry" data-module="' + module.id + '">' +
          '<span>' + module.name + '</span>' + badge + '</button>';
      }).join('')
    ).join('');

    // ⭐ الجلسة المشتركة للشاشات: التوكن بيتخزّن في sessionStorage
    //   (نفس المفتاح اللي الشاشات الحقيقية بتستخدمه: wasl_session_v1)
    //   ⇒ ⇒ ⇒ فالشاشات بتفتح جاهزة من غير شاشة دخول تانية.
    const ROLE_USERS = [
      { id: 'usr_alpha_owner', label: 'مالك ألفا' },
      { id: 'usr_alpha_super', label: 'مشرف ألفا' },
      { id: 'usr_alpha_agent', label: 'موظف ألفا' },
      { id: 'usr_alpha_viewer', label: 'قارئ ألفا' },
    ];
    let currentUser = ROLE_USERS[0].id;

    async function seedSession(userId) {
      try {
        const answer = await fetch('/api/session', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ tenant_id: 'tnt_alpha', user_id: userId, passcode: 'wasl-local-test' }),
        });
        const data = await answer.json();
        if (!data || !data.token) return;
        sessionStorage.setItem('wasl_session_v1', JSON.stringify({
          token: data.token,
          role: data.session.role,
          user_id: data.session.user_id,
          tenant_id: data.session.tenant_id,
        }));
      } catch (error) {
        // ⭐ فشل الجلسة مش fatal: الشاشة هتطلب دخولها بنفسها.
      }
    }

    function openModule(moduleId) {
      const module = MODULES.find((item) => item.id === moduleId);
      if (!module) return;
      document.querySelectorAll('.entry').forEach((node) =>
        node.classList.toggle('active', node.dataset.module === moduleId));
      const items = module.items.map((id) => byId.get(id)).filter(Boolean);
      const open = items.filter((item) => !item.done);

      if (module.id === 'dashboard') {
        main.innerHTML = __DASHBOARD__;
        return;
      }

      if (module.screen) {
        main.innerHTML =
          '<iframe class="screen" id="the-screen" src="about:blank" title="' + module.name + '"></iframe>';
        seedSession(currentUser).then(() => {
          const frame = document.getElementById('the-screen');
          if (frame) frame.src = module.screen;
        });
        return;
      }

      const rows = items.length > 0
        ? items.map((item) =>
            '<tr><td class="id">' + item.id + '</td><td>' + item.title + '</td><td>' +
            (item.done
              ? '<span class="tag live">منجزة</span>'
              : '<span class="tag wip">قيد التنفيذ</span>') +
            '</td><td class="empty">' + (item.done ? (item.evidence || '') : 'لسه محتاج قرار المالك') +
            '</td></tr>').join('')
        : '<tr><td colspan="4" class="empty">مفيش بند في لوحة الإنجاز لهذه الشاشة — وده نفسه فجوة في اللوحة.</td></tr>';
      main.innerHTML =
        '<div class="card"><h2>' + module.name + '</h2>' +
        '<p class="lead">' + module.note + '</p>' +
        '<span class="tag wip">قيد التنفيذ</span>' +
        '<table><thead><tr><th>البند</th><th>الاسم</th><th>الحالة</th><th>ملاحظة</th></tr></thead>' +
        '<tbody>' + rows + '</tbody></table>' +
        (open.length > 0
          ? '<p class="empty" style="margin-top:12px">البنود دي ناقصة: ' +
            open.map((item) => item.id).join(' · ') + ' — والمصدر لوحة الإنجاز في المستودع.</p>'
          : '') +
        '</div>';
    }

    document.getElementById('role-select').addEventListener('change', (event) => {
      currentUser = event.target.value;
      const frame = document.getElementById('the-screen');
      if (frame) {
        seedSession(currentUser).then(() => {
          frame.src = frame.src;
        });
      }
    });

    // ⭐ فلتر قائمة الناقص (الأزرار بتاعة لوحة المشروع).
    main.addEventListener('click', (event) => {
      const filter = event.target.closest('.filter');
      if (!filter) return;
      const wanted = filter.dataset.filter;
      main.querySelectorAll('.check .row').forEach((row) => {
        const isOpen = row.dataset.open === '1';
        const hide = wanted === 'open' ? !isOpen : wanted === 'done' ? isOpen : false;
        row.style.display = hide ? 'none' : '';
      });
      main.querySelectorAll('.filter').forEach((button) => {
        button.classList.toggle('active', button === filter);
        button.setAttribute('aria-pressed', button === filter ? 'true' : 'false');
      });
    });

    // ⭐ زرار القائمة على الموبايل: يفتح ويقفل الشاشات الجانبية.
    const navToggle = document.getElementById('nav-toggle');
    if (navToggle) {
      navToggle.addEventListener('click', () => {
        const open = document.body.classList.toggle('nav-open');
        navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    }

    nav.addEventListener('click', (event) => {
      const button = event.target.closest('.entry');
      if (!button) return;
      openModule(button.dataset.module);
      // ⭐ على الموبايل: اختيار شاشة يقفل الدرج.
      if (document.body.classList.contains('nav-open')) {
        document.body.classList.remove('nav-open');
        if (navToggle) navToggle.setAttribute('aria-expanded', 'false');
      }
    });

    openModule('dashboard');
  `;
  const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>WASL AI — واجهة المشروع</title>
<style>${SHELL_CSS}</style>
</head>
<body>
<header class="top">
  <button class="nav-toggle" id="nav-toggle" type="button" aria-label="القائمة" aria-expanded="false">القائمة</button>
  <h1>WASL AI — واجهة المشروع</h1>
  <span class="muted">معاينة ببيانات اصطناعية · مفيش أي بيانات عميل حقيقي</span>
  <div class="stats">
    <span class="stat">الدور:
      <select id="role-select" aria-label="الدور">
        <option value="usr_alpha_owner">مالك ألفا</option>
        <option value="usr_alpha_super">مشرف ألفا</option>
        <option value="usr_alpha_agent">موظف ألفا</option>
        <option value="usr_alpha_viewer">قارئ ألفا</option>
      </select>
    </span>
    <span class="stat" id="stat-total"></span>
    <span class="stat" id="stat-open"></span>
    <span id="stat-areas"></span>
  </div>
</header>
<div class="wrap">
  <nav id="nav" aria-label="شاشات المشروع"></nav>
  <main id="main"></main>
</div>
<script id="wasl-board" type="application/json">${JSON.stringify(board).replace(/</g, '\\u003c')}</script>
<script id="wasl-open-items" type="application/json">${JSON.stringify(openItems).replace(/</g, '\\u003c')}</script>
<script>${script.replace('__DASHBOARD__', JSON.stringify(dashboard))}</script>
</body>
</html>`;
  return html;
}
