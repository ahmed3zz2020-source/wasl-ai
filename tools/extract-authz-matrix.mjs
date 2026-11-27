#!/usr/bin/env node
// ============================================================
// W4-2 — مولّد مصفوفة الصلاحيات
// ------------------------------------------------------------
// ⭐ يقرأ المستودع قراءةً فقط، ويشتق:
//   ① خريطة الدور ⇒ القدرة من src/core/capability.ts (parse حقيقي)
//   ② خريطة العملية ⇒ القدرة من src/core/authorization.ts
//   ③ خريطة عملية التذكرة ⇒ العملية من server/tickets/policy.ts
//   ④ كل سطر مُذكور في المصفوفة يُتحقَّق منه نصاً ⇒ ⇒ ⇒ لا تخمين.
// ⭐ المخرج: authz-matrix.json + ملخص على الشاشة.
// ⭐ بلا قاعدة بيانات · بلا خادم · بلا اختبار.
// ============================================================

import fs from 'node:fs';
import path from 'node:path';

const REPO = '/workspace/wasl-ai';
const OUT = path.join(REPO, '..', 'wave4', 'w4-2-authz-matrix');

const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');
const lines = (rel) => read(rel).split('\n');

const SERVER = 'server/api/server.ts';
const serverLines = lines(SERVER);

// ⭐ عدد ملفات الواجهة الثابتة: يُقرأ من جدول UI_FILES في الخادم.
const UI_FILE_COUNT = (read(SERVER).match(/^  '\/ui\/[^']+': \{ file:/gm) ?? []).length;


// ------------------------------------------------------------ helpers
/** ⭐ السطر رقم n (1-indexed) من ملف الخادم. */
function at(n) {
  return serverLines[n - 1] ?? '';
}

/** ⭐ تحقق: السطر n يحتوي على كل الأجزاء المطلوبة. */
const failures = [];
function mustContain(label, n, ...parts) {
  const line = at(n);
  for (const p of parts) {
    if (!line.includes(p)) {
      failures.push(`${label}: server.ts:${n} لا يحتوي على «${p}» — الموجود: ${line.trim()}`);
    }
  }
  return line.trim();
}

function mustContainIn(rel, label, n, ...parts) {
  const src = lines(rel);
  const line = src[n - 1] ?? '';
  for (const p of parts) {
    if (!line.includes(p)) {
      failures.push(`${label}: ${rel}:${n} لا يحتوي على «${p}» — الموجود: ${line.trim()}`);
    }
  }
  return line.trim();
}

// ------------------------------------------------------------ ① خريطة الثوابت
const CONST_FILES = [
  'src/core/capability.ts',
  'src/core/conversation-query.ts',
  'src/core/conversation-state.ts',
  'src/core/agent-queue.ts',
  'src/core/service-metrics.ts',
];
const CONSTS = new Map();
for (const f of CONST_FILES) {
  const src = read(f);
  const re = /export const ([A-Z0-9_]+) = '([^']+)';/g;
  let m;
  while ((m = re.exec(src)) !== null) CONSTS.set(m[1], m[2]);
}

// ------------------------------------------------------------ ② خريطة الأدوار
function parseRoleCapabilities() {
  const src = read('src/core/capability.ts');
  const start = src.indexOf('export const ROLE_CAPABILITIES');
  const block = src.slice(start);
  const roles = {};
  const roleRe = /(owner|supervisor|agent|viewer|none): Object\.freeze\(\[(.*?)\]\)/gs;
  let m;
  while ((m = roleRe.exec(block)) !== null) {
    const caps = [...m[2].matchAll(/'([^']+)'/g)].map((c) => c[1]);
    roles[m[1]] = caps;
  }
  return roles;
}
const ROLE_CAPS = parseRoleCapabilities();
for (const r of ['owner', 'supervisor', 'agent', 'viewer', 'none']) {
  if (!(r in ROLE_CAPS)) failures.push(`ROLE_CAPABILITIES: الدور ${r} غير موجود`);
}

// ------------------------------------------------------------ ③ خريطة العمليات
function parseOperationMap() {
  const src = read('src/core/authorization.ts');
  const start = src.indexOf('export const LOCAL_AUTHORIZATION_OPERATIONS');
  const block = src.slice(start, src.indexOf('});', start));
  const map = {};
  const re = /'([a-z.]+)': ([A-Z0-9_]+)/g;
  let m;
  while ((m = re.exec(block)) !== null) {
    const cap = CONSTS.get(m[2]);
    if (!cap) failures.push(`LOCAL_AUTHORIZATION_OPERATIONS: الثابت ${m[2]} غير معروف`);
    map[m[1]] = cap;
  }
  return map;
}
const OP_CAPS = parseOperationMap();

function parseTicketMap() {
  const src = read('server/tickets/policy.ts');
  const start = src.indexOf('export const TICKET_OPERATIONS');
  const block = src.slice(start, src.indexOf('});', start));
  const map = {};
  const re = /'([a-z.]+)': '([a-z.]+)'/g;
  let m;
  while ((m = re.exec(block)) !== null) map[m[1]] = m[2];
  return map;
}
const TICKET_OPS = parseTicketMap();

// ------------------------------------------------------------ المصفوفة (الحكم اليدوي)
// ⭐ كل سطر في الجدول أدناه مُتحقَّق منه آلياً أدناه.
// ⭐ scope: 'sql' = الفحص داخل الاستعلام · 'post' = بعد الاستعلام · 'none' = غير مطبَّق
// ⭐ scope: 'n/a' = لا بعد دور (القاعدة لا تسري على الدور) · 'public' = بلا جلسة
const ROUTES = [
  // --- غير API ---
  { m: 'GET', p: '/', h: '#health', route: 661, scope: 'public', verdict: 'سليم', note: 'مسبار حيوية بلا جلسة وبلا بيانات.' },
  { m: 'GET', p: '/health', h: '#health', route: 661, scope: 'public', verdict: 'سليم', note: 'مسبار حيوية بلا جلسة وبلا بيانات.' },
  { m: 'GET', p: '/ready', h: '#ready', route: 670, scope: 'public', verdict: 'سليم', note: 'مسبار جاهزية: يجيب عن حالة القاعدة والمخطط فقط.' },
  { m: 'GET', p: '/ui', h: 'inline', route: 673, scope: 'public', verdict: 'سليم', note: 'إشارة إلى لوحة التحكم.' },
  { m: 'GET', p: '/ui/:file', h: 'UI_FILES', route: 676, files: 12, scope: 'public', verdict: 'سليم', note: 'قائمة سماح ثابتة (12 ملفاً) بلا اجتياز مسار؛ كلمة المرور تُحذف في ملف staging.' },

  // --- API ---
  { m: 'POST', p: '/api/session', h: '#login', route: 685, scope: 'public', verdict: 'سليم', note: 'قبل الجلسة بطبيعته؛ محدود المعدل ومقيَّد بالAdmission control.' },
  { m: 'GET', p: '/api/session', h: 'inline', route: 736, scope: 'self', verdict: 'سليم', note: 'يعيد جلسة الطالب نفسها فقط.' },
  { m: 'DELETE', p: '/api/session', h: 'inline', route: 751, scope: 'self', verdict: 'مشكوك', note: 'إبطال ذاتي فقط؛ القدرة session.manage معرَّفة في النواة ولم يستعملها أي مسار.' },
  { m: 'GET', p: '/api/health', h: '#health', route: 661, scope: 'public', verdict: 'سليم', note: 'مسبار حيوية بلا جلسة وبلا بيانات.' },
  { m: 'GET', p: '/api/ready', h: '#ready', route: 670, scope: 'public', verdict: 'سليم', note: 'مسبار جاهزية: يجيب عن حالة القاعدة والمخطط فقط.' },
  { m: 'GET', p: '/api/conversations', h: '#listConversations', route: 760, auth: 1175, op: 'conversation.list', scope: 'none', verdict: 'ناقص', note: 'لا فحص نطاق الدور: الوكيل يرى محادثات الشركة كلها عبر هذا المسار.' },
  { m: 'POST', p: '/api/conversations', h: '#createConversation', route: 763, auth: 1301, op: 'conversation.create', scope: 'n/a', verdict: 'سليم', note: 'إنشاء سجل جديد: لا بُعد إسناد بعد.' },
  { m: 'GET', p: '/api/conversations/:ref', h: '#readConversation', route: 868, routeAssert: "segments.length === 3", guard: [866, "segments[1] === 'conversations'"], auth: 1191, op: 'conversation.read', scope: 'none', verdict: 'ناقص', note: 'لا فحص نطاق الدور: معرّف محادثة غير مُسندة يكفي لقراءتها.' },
  { m: 'GET', p: '/api/conversations/:ref/messages', h: '#readMessages', route: 871, auth: 1211, op: 'conversation.read', scope: 'none', verdict: 'ناقص', note: 'يعيد نصّ رسالة العميل بلا فحص نطاق الدور: أخطر أثر للبيانات الشخصية.' },
  { m: 'POST', p: '/api/conversations/:ref/messages', h: '#appendMessage', route: 874, auth: 1370, op: 'conversation.write', scope: 'post', scopeLine: 1402, verdict: 'سليم', note: 'فحص النطاق بعد القفل وقبل Hydration والكتابة.' },
  { m: 'GET', p: '/api/conversations/:ref/changes', h: '#readChanges', route: 877, auth: 1229, op: 'conversation.changes', scope: 'none', verdict: 'ناقص', note: 'سجل تغييرات كل محادثات الشركة يُقرأ بلا فحص نطاق الدور.' },
  { m: 'POST', p: '/api/conversations/:ref/state', h: '#updateState', route: 880, auth: 1487, op: 'conversation.state.update', scope: 'post', scopeLine: 1518, verdict: 'سليم', note: 'فحص النطاق بعد القفل وقبل الكتابة.' },
  { m: 'POST', p: '/api/conversations/:ref/assign', h: '#assign', route: 883, auth: 1577, op: 'conversation.assign', scope: 'post', scopeLine: 1603, verdict: 'سليم', note: 'القدرة للمالك وحده؛ فحص النطاق موجود وزائد عنه.' },
  { m: 'GET', p: '/api/customers', h: '#listCustomers', route: 766, auth: 1263, op: 'conversation.list', scope: 'none', verdict: 'ناقص', note: 'لا فحص نطاق الدور ولا حدث تدقيق: قائمة عملاء الشركة كلها.' },
  { m: 'POST', p: '/api/customers', h: '#createCustomer', route: 769, auth: 1275, op: 'customer.create', scope: 'n/a', verdict: 'سليم', note: 'قدرة customer.manage: المالك والمشرف.' },
  { m: 'GET', p: '/api/audit', h: '#readAudit', route: 772, auth: 1247, op: 'conversation.audit', scope: 'none', verdict: 'مشكوك', note: 'سجل تدقيق الشركة كاملاً لكل دور يحمل conversation.audit؛ لا يُدوَّن قراءة التدقيق نفسها.' },
  { m: 'GET', p: '/api/retention', h: '#readRetention', route: 775, auth: 2894, op: 'retention.read', scope: 'n/a', verdict: 'سليم', note: 'قدرة retention.read: المالك والمشرف.' },
  { m: 'POST', p: '/api/retention', h: '#writeRetention', route: 778, auth: 2906, op: 'privacy.delete', scope: 'n/a', verdict: 'مشكوك', note: 'كتابة الاحتفاظ تستعمل قدرة privacy.delete (المالك وحده): لا توجد قدرة retention.write في النواة.' },
  { m: 'POST', p: '/api/privacy/export', h: '#exportData', route: 781, auth: 2924, op: 'privacy.export', scope: 'n/a', verdict: 'سليم', note: 'تصدير على مستوى المستأجر: المالك والمشرف.' },
  { m: 'POST', p: '/api/privacy/deletion/preview', h: '#previewDeletion', route: 784, auth: 2935, op: 'privacy.delete', scope: 'n/a', verdict: 'سليم', note: 'معاينة الحذف: المالك وحده.' },
  { m: 'POST', p: '/api/privacy/deletion/status', h: '#deletionStatus', route: 696, scope: 'public', verdict: 'مشكوك', note: 'بلا جلسة وبلا قدرة: معرّف الطلب (١٢٨ بت عشوائية) هو القدرة نفسها.' },
  { m: 'POST', p: '/api/privacy/deletion/execute', h: '#executeDeletion', route: 713, auth: 2950, op: 'privacy.delete', scope: 'n/a', verdict: 'سليم', note: 'تنفيذ بالمالك؛ بلا جلسة يتحوّل إلى إيصال قراءة فقط بلا حذف.' },
  { m: 'GET', p: '/api/inbox/conversations', h: '#listInbox', route: 792, routeAssert: "segments[2] === 'conversations'", guard: [791, "segments[1] === 'inbox'"],  auth: 2640, op: 'conversation.list', scope: 'sql', scopeLine: 117, scopeFile: 'server/inbox/queries.ts', scopeAssert: 'roleScopeClause', verdict: 'سليم', note: 'نطاق الدور داخل SQL عبر roleScopeClause.' },
  { m: 'GET', p: '/api/inbox/agents', h: '#listInboxAgents', route: 795, routeAssert: "segments[2] === 'agents'", guard: [791, "segments[1] === 'inbox'"],  auth: 2883, op: 'conversation.assign', scope: 'n/a', verdict: 'سليم', note: 'قدرة conversation.assign: المالك وحده؛ لا حدث تدقيق.' },
  { m: 'GET', p: '/api/inbox/conversations/:ref', h: '#readInboxConversation', route: 800, auth: 2700, op: 'conversation.read', scope: 'sql', scopeLine: 224, scopeFile: 'server/inbox/queries.ts', verdict: 'سليم', note: 'نطاق الدور داخل SQL؛ نصّ الرسائل لا يُحمَّل إلا بعد إثبات المحادثة داخل النطاق.' },
  { m: 'POST', p: '/api/inbox/conversations/:ref/replies', h: '#sendReply', route: 803, auth: 2783, op: 'conversation.write', scope: 'post', scopeLine: 2822, verdict: 'سليم', note: 'فحص النطاق بعد القفل وقبل الكتابة.' },
  { m: 'POST', p: '/api/inbox/conversations/:ref/assign', h: '#assign', route: 808, auth: 1577, op: 'conversation.assign', scope: 'post', scopeLine: 1603, verdict: 'سليم', note: 'نفس معالج #assign: القدرة للمالك وحده.' },
  { m: 'POST', p: '/api/inbox/conversations/:ref/state', h: '#updateState', route: 811, auth: 1487, op: 'conversation.state.update', scope: 'post', scopeLine: 1518, verdict: 'سليم', note: 'نفس معالج #updateState.' },
  { m: 'GET', p: '/api/crm/customers', h: '#listCrmCustomers', route: 822, routeAssert: 'segments.length === 3', guard: [821, "segments[1] === 'crm'"], auth: 2381, op: 'conversation.list', scope: 'sql', scopeLine: 119, scopeFile: 'server/crm/queries.ts', scopeAssert: 'scopeClause', verdict: 'سليم', note: 'نطاق الدور داخل SQL، والبيانات المشتقّة تستعمل المعامل نفسه.' },
  { m: 'GET', p: '/api/crm/customers/:id', h: '#readCrmCustomer', route: 827, routeAssert: "segments.length === 4", guard: [821, "segments[1] === 'crm'"],  auth: 2439, op: 'conversation.read', scope: 'sql', scopeLine: 217, scopeFile: 'server/crm/queries.ts', scopeAssert: 'scopeClause', verdict: 'سليم', note: 'نطاق الدور داخل SQL: العميل ومحادثاته وتذاكره.' },
  { m: 'PATCH', p: '/api/crm/customers/:id', h: '#updateCrmCustomer', route: 830, auth: 2515, op: 'customer.create', scope: 'n/a', verdict: 'سليم', note: 'قدرة customer.manage: المالك والمشرف.' },
  { m: 'GET', p: '/api/tickets', h: '#listTickets', route: 842, routeAssert: "segments.length === 2", guard: [841, "segments[1] === 'tickets'"],  auth: 1705, op: 'ticket.list', scope: 'sql', scopeLine: 158, scopeFile: 'server/tickets/queries.ts', scopeAssert: 'scopeClause', verdict: 'سليم', note: 'نطاق الدور داخل SQL؛ العدّاد يستعمل نفس الشروط (M-119).' },
  { m: 'GET', p: '/api/tickets/export', h: '#exportTickets', route: 849, routeAssert: "segments[2] === 'export'", guard: [841, "segments[1] === 'tickets'"],  auth: 1794, op: 'ticket.list', scope: 'sql', scopeLine: 158, scopeFile: 'server/tickets/queries.ts', scopeAssert: 'scopeClause', verdict: 'سليم', note: 'نفس القدرة ونفس النطاق كالقائمة: عامل يصدّر تذاكره وحده.' },
  { m: 'POST', p: '/api/tickets', h: '#createTicket', route: 852, routeAssert: "segments.length === 2", guard: [841, "segments[1] === 'tickets'"],  auth: 1921, op: 'ticket.create', scope: 'n/a', verdict: 'سليم', note: 'جسر التذاكر معلَن في tickets/policy.ts ويحتاج تصديق المالك.' },
  { m: 'GET', p: '/api/tickets/:ref', h: '#readTicketHandler', route: 857, routeAssert: "segments.length === 3", guard: [841, "segments[1] === 'tickets'"], auth: 1867, op: 'ticket.read', scope: 'sql', scopeLine: 326, scopeFile: 'server/tickets/queries.ts', scopeAssert: 'assignee_actor_id = $3', verdict: 'سليم', note: 'نطاق الدور داخل SQL عبر readTicket.' },
  { m: 'PATCH', p: '/api/tickets/:ref', h: '#updateTicket', route: 860, auth: 2149, op: 'ticket.update', scope: 'n/a', verdict: 'سليم', note: 'قدرة customer.manage (المالك والمشرف)؛ والإسناد يفرض conversation.assign (المالك وحده).' },
];

// ------------------------------------------------------------ ④ التحقق
const out = [];
for (const r of ROUTES) {
  // سطر التوجيه: يجب أن يحوي شرط الطريقة والمسار
  mustContain(`route ${r.m} ${r.p}`, r.route, `method === '${r.m}'`);
  if (r.routeAssert !== undefined) {
    mustContain(`route ${r.m} ${r.p}`, r.route, r.routeAssert);
  } else if (r.p.startsWith('/api/') && !r.p.includes(':')) {
    mustContain(`route ${r.m} ${r.p}`, r.route, `path === '${r.p}'`);
  }
  // حارس العائلة (segments[1]) للمسارات المبنية على المقاطع
  if (r.guard !== undefined) {
    mustContain(`guard ${r.m} ${r.p}`, r.guard[0], r.guard[1]);
  }
  // سطر التفويض: يجب أن يحوي عملية التفويض المعلنة
  let capability = null;
  let roles = [];
  let capabilitySource = null;
  if (r.auth !== undefined) {
    const op = r.op;
    if (TICKET_OPS[op]) {
      mustContain(`auth ${r.m} ${r.p}`, r.auth, `#authorizeTicket(context, '${op}'`);
      capabilitySource = `server/tickets/policy.ts:51 → ${op} → ${TICKET_OPS[op]}`;
      capability = OP_CAPS[TICKET_OPS[op]];
    } else {
      mustContain(`auth ${r.m} ${r.p}`, r.auth, `#authorize(context, '${op}'`);
      capabilitySource = 'src/core/authorization.ts:51';
      capability = OP_CAPS[op];
    }
    if (!capability) failures.push(`auth ${r.m} ${r.p}: القدرة غير معروفة للعملية ${op}`);
    roles = Object.entries(ROLE_CAPS).filter(([, caps]) => caps.includes(capability)).map(([k]) => k);
  }
  // سطر فحص النطاق
  if (r.scopeLine !== undefined) {
    if (r.scopeFile) {
      mustContainIn(r.scopeFile, `scope ${r.m} ${r.p}`, r.scopeLine, r.scopeAssert ?? 'roleScopeClause');
    } else {
      mustContain(`scope ${r.m} ${r.p}`, r.scopeLine, '#withinRoleScope');
    }
  }
  out.push({
    method: r.m,
    path: r.p,
    handler: r.h,
    route_line: r.route,
    authorize_line: r.auth ?? null,
    operation: r.op ?? null,
    capability,
    capability_source: capabilitySource,
    roles_allowed: roles,
    role_scope_applied: r.scope,
    role_scope_line: r.scopeLine ?? null,
    role_scope_source: r.scopeFile ? `${r.scopeFile}:${r.scopeLine}` : (r.scopeLine ? `server/api/server.ts:${r.scopeLine}` : null),
    verdict: r.verdict,
    note: r.note,
  });
}

// ------------------------------------------------------------ ⑤ عدد مواضع withinRoleScope الفعلية في الخادم
const scopeCallSites = [];
serverLines.forEach((l, i) => {
  if (l.includes('#withinRoleScope(context')) scopeCallSites.push(i + 1);
});
const scopeCallSitesInHandlers = scopeCallSites.filter((n) => n !== 562);

// ------------------------------------------------------------ ⑥ المخرجات
const verdictCounts = out.reduce((acc, r) => {
  acc[r.verdict] = (acc[r.verdict] ?? 0) + 1;
  return acc;
}, {});
const apiRoutes = out.filter((r) => r.path.startsWith('/api/'));
const nonApiRoutes = out.filter((r) => !r.path.startsWith('/api/'));
const apiVerdicts = apiRoutes.reduce((acc, r) => {
  acc[r.verdict] = (acc[r.verdict] ?? 0) + 1;
  return acc;
}, {});
const scoped = out.filter((r) => r.role_scope_applied === 'sql' || r.role_scope_applied === 'post');

// ------------------------------------------------------------ ⑦ قدرات النواة بلا مسار HTTP
const ALL_CORE_CAPS = [...new Set(Object.values(ROLE_CAPS).flat())];
// ⭐ الكفاءة = القدرة التي وصل إليها المسار فعلياً (مُشتقّة من خريطة العمليات).
const EFFECTIVE_CAPS = [...new Set(out.map((r) => r.capability).filter(Boolean))];
const capsWithoutRoute = ALL_CORE_CAPS.filter((c) => !EFFECTIVE_CAPS.includes(c));
const capsUsed = EFFECTIVE_CAPS;
// ⭐ قدرات النواة التي لا يذكرها الخادم نصاً (تُستعمل ضمن خريطة العمليات لا كنص).
const literalOnly = ALL_CORE_CAPS.filter((c) => !read(SERVER).includes(c));

// ------------------------------------------------------------ ⑧ المخرجات
const doc = {
  schema_version: '1.0.0',
  generated_from: {
    repository: 'wasl-ai',
    commit: '2e3878a',
    commit_full: '2e3878a52e3d5bfa6eb09cbb814d116acb60f649',
    source_file: SERVER,
    source_lines: serverLines.length,
    core_files: [
      'src/core/capability.ts',
      'src/core/authorization.ts',
      'src/core/agent-queue.ts',
      'server/inbox/queries.ts',
      'server/crm/queries.ts',
      'server/tickets/queries.ts',
      'server/tickets/policy.ts',
    ],
  },
  method: {
    description: 'كل مسار استُخرج من دالة #route في server/api/server.ts؛ كل سطر مُتحقَّق منه آلياً؛ الأدوار والقدرات مُشتقّة بقراءة src/core/capability.ts وsrc/core/authorization.ts وserver/tickets/policy.ts.',
    generator: 'extract-matrix.mjs',
  },
  role_capabilities: ROLE_CAPS,
  operation_capabilities: OP_CAPS,
  ticket_operations: TICKET_OPS,
  totals: {
    routes_examined: out.length,
    api_routes: apiRoutes.length,
    non_api_routes: nonApiRoutes.length,
    concrete_http_paths: apiRoutes.length + nonApiRoutes.filter((r) => r.path !== '/ui/:file').length + UI_FILE_COUNT,
    ui_static_files: UI_FILE_COUNT,
    role_scope_applied: scoped.length,
    role_scope_in_sql: out.filter((r) => r.role_scope_applied === 'sql').length,
    role_scope_after_query: out.filter((r) => r.role_scope_applied === 'post').length,
    role_scope_absent: out.filter((r) => r.role_scope_applied === 'none').length,
    role_scope_not_applicable: out.filter((r) => r.role_scope_applied === 'n/a').length,
    role_scope_public_or_self: out.filter((r) => r.role_scope_applied === 'public' || r.role_scope_applied === 'self').length,
    verdicts_all: verdictCounts,
    verdicts_api: apiVerdicts,
    within_role_scope_call_sites: scopeCallSitesInHandlers,
    core_capabilities_declared: ALL_CORE_CAPS.length,
    core_capabilities_used_in_server: capsUsed.length,
    core_capabilities_without_http_route: capsWithoutRoute,
    core_capabilities_reached_only_via_operation_map: literalOnly.filter((c) => EFFECTIVE_CAPS.includes(c)),
  },
  routes: out,
  verification_failures: failures,
};

fs.writeFileSync(path.join(OUT, 'authz-matrix.json'), `${JSON.stringify(doc, null, 2)}\n`);

// ------------------------------------------------------------ ⑦ جدول ماركدون
const SCOPE_LABEL = {
  sql: 'نعم (داخل الاستعلام)',
  post: 'نعم (بعد الاستعلام)',
  none: 'لا',
  'n/a': 'لا يسري',
  public: 'بلا جلسة',
  self: 'ذاتي',
};
const VERDICT_LABEL = { 'سليم': 'سليم', 'مشكوك': 'مشكوك', 'ناقص': 'ناقص' };
const rows = out.map((r, i) => {
  const scopeCell = r.role_scope_source
    ? `${SCOPE_LABEL[r.role_scope_applied]} · ${r.role_scope_source}`
    : SCOPE_LABEL[r.role_scope_applied];
  const cap = r.capability ?? 'بلا قدرة';
  const roles = r.roles_allowed.length ? r.roles_allowed.join(' · ') : '—';
  const auth = r.authorize_line ?? '—';
  return `| ${i + 1} | ${r.method} | ${r.path} | ${r.handler} | ${r.route_line} | ${auth} | ${cap} | ${roles} | ${scopeCell} | ${VERDICT_LABEL[r.verdict]} |`;
});
const header = [
  '| # | الطريقة | المسار | الدالة | سطر التوجيه | سطر التفويض | القدرة | الأدوار المسموحة | النطاق مطبَّق؟ · موضعه | الحكم |',
  '|---|---|---|---|---|---|---|---|---|---|',
].join('\n');
fs.writeFileSync(path.join(OUT, 'authz-matrix.table.md'), `${header}\n${rows.join('\n')}\n`);

const issueRows = out.filter((r) => r.verdict !== 'سليم').map((r, i) => {
  return `| ${i + 1} | ${r.method} | ${r.path} | ${r.verdict} | ${r.authorize_line ?? '—'} | ${r.note} |`;
});
const issueHeader = [
  '| # | الطريقة | المسار | الحكم | سطر التفويض | ملاحظة |',
  '|---|---|---|---|---|---|',
].join('\n');
fs.writeFileSync(path.join(OUT, 'authz-matrix.issues.md'), `${issueHeader}\n${issueRows.join('\n')}\n`);

console.log(`routes_examined=${out.length}`);
console.log(`api_routes=${apiRoutes.length}`);
console.log(`non_api_routes=${nonApiRoutes.length}`);
console.log(`ui_static_files=${UI_FILE_COUNT}`);
console.log(`concrete_http_paths=${doc.totals.concrete_http_paths}`);
console.log(`verdicts_api=${JSON.stringify(apiVerdicts)}`);
console.log(`verdicts_all=${JSON.stringify(verdictCounts)}`);
console.log(`within_role_scope_call_sites=${scopeCallSitesInHandlers.join(',')}`);
console.log(`role_scope_in_sql=${doc.totals.role_scope_in_sql}`);
console.log(`role_scope_after_query=${doc.totals.role_scope_after_query}`);
console.log(`role_scope_absent=${doc.totals.role_scope_absent}`);
console.log(`core_capabilities_declared=${ALL_CORE_CAPS.length}`);
console.log(`core_capabilities_without_http_route=${capsWithoutRoute.join(',')}`);
console.log(`core_capabilities_reached_only_via_operation_map=${literalOnly.filter((c) => EFFECTIVE_CAPS.includes(c)).join(',')}`);
console.log(`verification_failures=${failures.length}`);
for (const f of failures) console.log(`  FAIL ${f}`);
process.exit(failures.length === 0 ? 0 : 1);
