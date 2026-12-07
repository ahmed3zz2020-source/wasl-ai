// ============================================================
// WASl AI — واجهة المشروع (الغلاف المرجعي)
// ------------------------------------------------------------
// ⭐ الغلاف ده بيجمع كل شاشات المنتج في مكان واحد:
//   ⭐ الشاشات اللي مبنية فعلاً (وارد · عملاء · تذاكر · مركز عمل)
//     بتتخدم زي ما هي من كود الواجهة الحقيقي في المستودع.
//   ⭐ الشاشات اللي لسه ناقصة بتظهر بلوحة "قيد التنفيذ" وعلى جنبها
//     البنود الناقصة بالاسم وبالرقم من لوحة الإنجاز نفسها.
// ⭐ لوحة الإنجاز بتتقرأ وقت الطلب من الريبو ⇒ ⇒ ⇒ فالغلاف بيفرح
//   في أي ثانية ⇒ ⇒ ⇒ مفيش رقم مكتوب بإيدنا.
// ============================================================

/** ⭐ خريطة الشاشات — الشاشات المبنية بالروابط، والناقصة بأرقام اللوحة. */
const MODULES = [
  {
    group: 'شاشات المنتج',
    items: [
      { id: 'inbox', name: 'صندوق الوارد', screen: '/ui/inbox.html', note: 'الشاشة اللي موظف الخدمة بيستخدمها كل يوم: المحادثات والردود والإسناد وتغيير الحالة.', items: ['ui-07', 'ui-13', 'ui-16', 'ui-19', 'pf-02', 'pf-03'] },
      { id: 'crm', name: 'ملف العميل', screen: '/ui/crm.html', note: 'ملف العميل: بياناته وسجل محادثاته وتذاكره المفتوحة.', items: ['ui-09', 'ui-10', 'ui-18', 'ui-20'] },
      { id: 'tickets', name: 'التذاكر', screen: '/ui/tickets.html', note: 'التذاكر والمتابعة: الإنشاء والإسناد والمتابعة والتصدير.', items: ['tk-01', 'tk-02', 'tk-03', 'tk-04', 'tk-05', 'tk-06', 'tk-07', 'tk-08', 'tk-09', 'tk-10', 'tk-11', 'tk-12', 'tk-13', 'tk-14', 'tk-15', 'tk-16', 'tk-17', 'tk-18', 'tk-19', 'tk-20'] },
      { id: 'workbench', name: 'مركز العمل', screen: '/workbench', note: 'مركز تشغيل النواة: الطابور وأدوار الموظفين والحالات وإثبات العزل.', items: ['pf-01', 'pf-06', 'pf-26', 'pf-32'] },
      { id: 'knowledge', name: 'المعرفة', items: [], note: 'رجوع لجزء المستندات المعرفة من ملفات الشركة. الكود موجود في المستودع بس مفيش شاشة له.', items: [] },
      { id: 'reports', name: 'التقارير', items: [], note: 'التقرير الأسبوعي اللي بيقرأه العميل آخر كل أسبوع. مفيش له بند في لوحة الإنجاز.', items: [] },
      { id: 'channels', name: 'القنوات (واتساب)', items: ['pf-13'], note: 'قناة واتساب كقناة للتوصيل. محتاجة قرار من المالك.', items: ['pf-13'] },
      { id: 'billing', name: 'الفوترة', items: ['pf-29'], note: 'فوترة لأكثر من شركة. محتاجة قرار من المالك.', items: ['pf-29'] },
    ],
  },
  {
    group: 'المنصّة والإنتاج',
    items: [
      { id: 'identity', name: 'دخول الإنتاج', items: ['pf-08'], note: 'دخول بمزوّد هوية حقيقي بدل الرمز المحلي.', items: ['pf-08'] },
      { id: 'hosting', name: 'الاستضافة والنشر', items: ['pf-09', 'pf-16'], note: 'استضافة حقيقية ونشر على الإنتاج — وده اللي بيقفل سطر الـCI وكل حاجة.', items: ['pf-09', 'pf-16'] },
      { id: 'secrets', name: 'مدير الأسرار', items: ['pf-18'], note: 'خطة تدوير الأسرار ومصدرها.', items: ['pf-18'] },
      { id: 'cost', name: 'التكلفة والموارد', items: ['pf-15'], note: 'الموارد المدفوعة ومن مين تيجي.', items: ['pf-15'] },
      { id: 'retention', name: 'الاحتفاظ والنسخ', items: ['pf-11', 'pf-19', 'pf-20'], note: 'مدد الاحتفاظ ونسخة احتياطية بره الجهاز وأرقام RPO/RPO.', items: ['pf-11', 'pf-19', 'pf-20'] },
      { id: 'i18n', name: 'الترجمة غير العربي', items: ['pf-28'], note: 'واجهة إنجليزي صح (الواجهة الحالية عربي بس الـconsole الداخلي إنجليزي).', items: ['pf-28'] },
      { id: 'quality', name: 'المراجعة والاختبار', items: ['pf-23', 'pf-24', 'pf-25', 'pf-27'], note: 'جدولة الـCI ومراجعة الكود وترخيص الاعتماديات واختبار الحِمل.', items: ['pf-23', 'pf-24', 'pf-25', 'pf-27'] },
      { id: 'oncall', name: 'المناوبة والتنبيه', items: ['pf-17', 'pf-31'], note: 'جدول المناوبة والتنبيهات.', items: ['pf-17', 'pf-31'] },
      { id: 'core', name: 'النواة والتوسعة', items: ['pf-34', 'pf-35'], note: 'رفع تجميد النواة وتوسيع src/core — قرار مالك.', items: ['pf-34', 'pf-35'] },
      { id: 'realdata', name: 'بيانات عملاء حقيقية', items: ['pf-12'], note: 'أول عميل حقيقي — محتاج تصريح صريح من المالك.', items: ['pf-12'] },
      { id: 'external', name: 'خدمة خارجية', items: ['pf-14'], note: 'نموذج لغوي خارجي — محتاج قرار من المالك.', items: ['pf-14'] },
    ],
  },
];

/**
 * ⭐ يبني صفحة الغلاف — لوحة الإنجاز بتتخمّن جواها (JSON) ⇒
 *   الشغل كله بيحصل في المتصفح والرقم بييجي من الريبو.
 */
export function shellHtml(boardJson) {
  const css = `
    :root { --bg:#0b0e14; --panel:#151b26; --panel-2:#1b2230; --line:#2a3342; --ink:#e6edf3; --muted:#9aa7b4; --accent:#4c8dff; --ok:#3fb950; --warn:#f0a132; }
    * { box-sizing:border-box; }
    body { margin:0; background:var(--bg); color:var(--ink); font-family:"Segoe UI", Tahoma, Arial, sans-serif; line-height:1.7; }
    .top { display:flex; align-items:center; gap:14px; padding:12px 18px; border-bottom:1px solid var(--line); background:var(--panel); flex-wrap:wrap; }
    .top h1 { font-size:18px; margin:0; }
    .top .muted { color:var(--muted); font-size:13px; }
    .stats { display:flex; gap:8px; flex-wrap:wrap; margin-inline-start:auto; }
    .stat { border:1px solid var(--line); border-radius:10px; padding:6px 12px; font-size:13px; background:var(--panel-2); }
    .stat b { color:var(--accent); }
    .stat .ok { color:var(--ok); }
    .stat .warn { color:var(--warn); }
    .wrap { display:flex; align-items:stretch; min-height:calc(100vh - 58px); }
    nav { width:290px; flex:0 0 290px; border-inline-start:1px solid var(--line); background:var(--panel); padding:12px; }
    nav h2 { font-size:13px; color:var(--muted); margin:14px 6px 6px; font-weight:700; letter-spacing:.3px; }
    .entry { display:flex; align-items:center; gap:8px; width:100%; text-align:start; padding:9px 10px; border-radius:9px; border:1px solid transparent; background:transparent; color:var(--ink); font-size:14px; cursor:pointer; font-family:inherit; }
    .entry:hover { background:var(--panel-2); }
    .entry.active { background:var(--panel-2); border-color:var(--accent); }
    .badge { margin-inline-start:auto; font-size:11px; border-radius:999px; padding:2px 9px; border:1px solid var(--line); color:var(--muted); white-space:nowrap; }
    .badge.live { color:var(--ok); border-color:#1d4423; background:#10240f; }
    .badge.wip { color:var(--warn); border-color:#5a3c10; background:#241a08; }
    main { flex:1; padding:16px; min-width:0; }
    .card { background:var(--panel); border:1px solid var(--line); border-radius:14px; padding:18px; }
    .card h2 { margin:0 0 6px; font-size:20px; }
    .card .lead { color:var(--muted); font-size:14px; margin:0 0 14px; }
    .tag { display:inline-block; border-radius:999px; padding:3px 11px; font-size:12px; border:1px solid var(--line); color:var(--muted); }
    .tag.wip { color:var(--warn); border-color:#5a3c10; background:#241a08; }
    .tag.live { color:var(--ok); border-color:#1d4423; background:#10240f; }
    table { width:100%; border-collapse:collapse; font-size:14px; margin-top:10px; }
    th, td { text-align:start; padding:8px 10px; border-bottom:1px solid var(--line); vertical-align:top; }
    th { color:var(--muted); font-size:12px; font-weight:600; }
    td.id { color:var(--muted); width:90px; font-family:ui-monospace, Menlo, Consolas, monospace; font-size:12px; }
    .screen { width:100%; height:calc(100vh - 92px); border:1px solid var(--line); border-radius:14px; background:#fff; }
    .empty { color:var(--muted); font-size:14px; }
    ul.items { margin:8px 0 0; padding-inline-start:18px; color:var(--muted); font-size:13px; }
  `;
  const script = `
    const board = JSON.parse(document.getElementById('wasl-board').textContent || '{}');
    const MODULES = ${JSON.stringify(MODULES)};
    const byId = new Map((board.items || []).map((item) => [item.id, item]));
    const done = (board.items || []).filter((item) => item.done).length;
    const total = (board.items || []).length;
    const pct = total > 0 ? ((done / total) * 100).toFixed(1) : '0';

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
    nav.innerHTML = MODULES.map((group, index) =>
      '<h2>' + group.group + '</h2>' +
      group.items.map((module) => {
        const items = module.items.map((id) => byId.get(id)).filter(Boolean);
        const open = items.filter((item) => !item.done).length;
        const live = module.screen && open === 0;
        const badge = live
          ? '<span class="badge live">شغّالة</span>'
          : '<span class="badge wip">قيد التنفيذ</span>';
        return '<button class="entry" data-module="' + index + '-' + module.id + '">' +
          '<span>' + module.name + '</span>' + badge + '</button>';
      }).join('')
    ).join('');

    function openModule(index, moduleId) {
      const module = MODULES[index].items.find((item) => item.id === moduleId);
      if (!module) return;
      document.querySelectorAll('.entry').forEach((node) =>
        node.classList.toggle('active', node.dataset.module === index + '-' + moduleId));
      const items = module.items.map((id) => byId.get(id)).filter(Boolean);
      const open = items.filter((item) => !item.done);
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

    nav.addEventListener('click', (event) => {
      const button = event.target.closest('.entry');
      if (!button) return;
      const parts = button.dataset.module.split('-');
      openModule(Number(parts[0]), parts.slice(1).join('-'));
    });

    openModule(0, 'inbox');
  `;
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>WASL AI — واجهة المشروع</title>
<style>${css}</style>
</head>
<body>
<header class="top">
  <h1>WASL AI — واجهة المشروع</h1>
  <span class="muted">معاينة ببيانات اصطناعية · مفيش أي بيانات عميل حقيقي</span>
  <div class="stats">
    <span class="stat">الدور:
      <select id="role-select" style="background:transparent;color:inherit;border:0;font:inherit">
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
  <nav id="nav"></nav>
  <main id="main"></main>
</div>
<script id="wasl-board" type="application/json">${JSON.stringify(boardJson).replace(/</g, '\\u003c')}</script>
<script>${script}</script>
</body>
</html>`;
}

/**
 * ⭐ صفحة الشرح — بالعربي البسيط، ومن غير بوابة (مفيش فيها سر).
 */
export function guideHtml() {
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>WASL AI — ابدأ من هنا</title>
<style>
  :root { --bg:#0e1117; --panel:#161b22; --line:#2a323d; --ink:#e6edf3; --muted:#9aa7b4; --accent:#4c8dff; --warn:#f0a132; --ok:#3fb950; }
  * { box-sizing:border-box; }
  body { margin:0; background:var(--bg); color:var(--ink); font-family:"Segoe UI", Tahoma, Arial, sans-serif; line-height:1.9; }
  main { width:min(860px, 94vw); margin:0 auto; padding:28px 0 60px; }
  h1 { font-size:24px; margin:0 0 4px; }
  h2 { font-size:18px; margin:26px 0 6px; }
  p, li { color:var(--muted); font-size:15px; }
  strong { color:var(--ink); }
  .box { background:var(--panel); border:1px solid var(--line); border-radius:14px; padding:18px 20px; margin:14px 0; }
  .tag { display:inline-block; border-radius:999px; padding:2px 10px; font-size:12px; border:1px solid var(--line); color:var(--muted); }
  .tag.live { color:var(--ok); border-color:#1d4423; background:#10240f; }
  .tag.wip { color:var(--warn); border-color:#5a3c10; background:#241a08; }
  a { color:var(--accent); }
  form { display:flex; gap:8px; flex-wrap:wrap; margin-top:10px; }
  input[type=password] { flex:1 1 200px; padding:11px 12px; border-radius:9px; border:1px solid var(--line); background:#0d1117; color:var(--ink); font-size:15px; }
  button { padding:11px 22px; border-radius:9px; border:0; background:var(--accent); color:#04101f; font-size:15px; font-weight:700; cursor:pointer; }
  label.keep { display:flex; align-items:center; gap:8px; font-size:13px; color:var(--muted); margin-top:8px; }
</style>
</head>
<body>
<main>
  <h1>WASL AI — ابدأ من هنا</h1>
  <p>دي نسخة تجريبية من واجهة المشروع. كل البيانات فيها اصطناعية (شخصيات ومحادثات وهمية) — مفيش أي عميل حقيقي.</p>

  <h2>١. إيه الواجهة الرئيسية للمشروع؟</h2>
  <div class="box">
    <p>الواجهة الرئيسية هي <strong>صندوق الوارد</strong> — دي الشاشة اللي موظف خدمة العملاء بيقعد عليها طول اليوم: بيشوف المحادثات، بيرد على العميل، بيغيّر الحالة، وبيسند المحادثة لموظف تاني.</p>
    <p>وخدام معاها شاشتين تانيين: <strong>التذاكر</strong> (المتابعة والبلاغات) · <strong>ملف العميل</strong> (كل حاجة عن عميل واحد).</p>
    <p><span class="tag live">شغّالة</span> كتير فيهم بيشتغلوا في المعاينة.</p>
  </div>

  <h2>٢. إيه مركز العمل اللي فتحته قبل كده؟</h2>
  <div class="box">
    <p>مركز العمل ده مش واجهة العميل. ده <strong>غرفة التشغيل</strong>: بتوريك إزاي النواة بيشتغل جوّه — الطابور، أدوار الموظفين، انتقالات الحالة، وإثبات إن كل شركة شايفة بياناتها هي بس.</p>
    <p>هو مهم للمطوّر والمشرف، بس لو هدفك تشوف المنتج من ناحية العميل، يبقى صندوق الوارد هو.</p>
  </div>

  <h2>٣. إيه اللي لسه ناقص؟</h2>
  <div class="box">
    <p>بعد ما تدخل، هتلاقي على الجنب قائمة بكل شاشات المشروع. الشاشات اللي مبنية بتقول <span class="tag live">شغّالة</span>، واللي لسه ناقصة بتقول <span class="tag wip">قيد التنفيذ</span> وبتعرض جنبها <strong>البنود الناقصة بالاسم والرقم</strong> — والمصدر لوحة الإنجاز في المستودع، فالرقم بيتحدّث لوحده.</p>
    <p>يعني الصفحة دي مرجع: بتقولك في أي لحظة إيه اللي اتعمل وإيه اللي لأ.</p>
  </div>

  <h2>٤. إزاي تدخل</h2>
  <div class="box">
    <p>اكتب كلمة السر وادخل. ولو عملت العلامة <strong>افتكرني</strong> ⇒ الجلسة تفضل سنة كاملة على الجهاز ده من غير ما تكتب كلمة السر تاني.</p>
    <form method="post" action="/login">
      <input type="password" name="pw" placeholder="كلمة السر" autocomplete="current-password" required>
      <input type="hidden" name="next" value="/">
      <button type="submit">دخول</button>
    </form>
    <label class="keep"><input type="checkbox" name="remember" value="1"> افتكرني على الجهاز ده (سنة كاملة)</label>
    <p>ولو عندك الرابط السريع (اللي فيه مفتاح) ⇒ افتحه وخلاص، من غير كلمة سر.</p>
  </div>

  <p><a href="/">افتح واجهة المشروع</a></p>
</main>
</body>
</html>`;
}
