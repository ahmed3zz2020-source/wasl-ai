// ============================================================
// WASl AI — لوحة المشروع (نسب الإنجاز وقائمة الناقص مع السبب)
// ------------------------------------------------------------
// ⭐ لوحة الـowner: كام في المية عمل · وإيه الناقص · وليه الناقص.
// ⭐ كل رقم بييجي من الداتا (لوحة الإنجاز + مخرج أداة البنود المفتوحة)
//   ⇒ ⇒ ⇒ مفيش رقم مكتوب بالكود ولا في أي مكان تاني.
// ⭐ البنود اللي مش في مخرج الأداة ⇒ بتتقال "مفيش تفصيل" —
//   ⛔ والسبب مش بيتخترع.
// ============================================================

import { PLATFORM_SCREENS, PRODUCT_SCREENS } from './modules.js';

/** ⭐ يهرّب النص قبل ما يوصل للمتصفح. */
function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** ⭐ نسبة من رقمين (منجزة من الإجمالي) كنص. */
function percent(part, whole) {
  if (!whole) return '0.0';
  return ((part / whole) * 100).toFixed(1);
}

/** ⭐ بلاطة واحدة: اسم · منجزة من الإجمالي · النسبة · الشريط. */
function tile(label, done, total, extra) {
  const pct = percent(done, total);
  return (
    '<div class="progress">' +
    '<div class="value">' + esc(done) + ' / ' + esc(total) + '</div>' +
    '<div class="label">' + esc(label) + '</div>' +
    '<div class="bar"><i style="width:' + pct + '%"></i></div>' +
    '<div class="label">' + esc(pct) + '%' + (extra ? ' · ' + esc(extra) : '') + '</div>' +
    '</div>'
  );
}

/** ⭐ حالة البند: من لوحة الإنجاز + حكم الأداة. */
function stateOf(item, detail) {
  if (item.done) return { key: 'ok', label: 'منجزة' };
  const verdict = detail?.exists_in_repo?.verdict;
  if (verdict === 'partial') return { key: 'wip', label: 'قيد التنفيذ' };
  if (verdict === 'yes') return { key: 'ok', label: 'منجزة' };
  if (verdict === 'no') return { key: 'no', label: 'لم تبدأ' };
  return { key: 'no', label: 'مفيش تفصيل' };
}

/**
 * ⭐ يبني لوحة المشروع.
 * @param board لوحة الإنجاز (items · areas).
 * @param openItems مخرج أداة البنود المفتوحة (items · totals).
 */
export function dashboardHtml(board, openItems) {
  const items = Array.isArray(board?.items) ? board.items : [];
  const areas = Array.isArray(board?.areas) ? board.areas : [];
  const details = new Map(
    (Array.isArray(openItems?.items) ? openItems.items : []).map((entry) => [entry.id, entry]),
  );
  const done = items.filter((item) => item.done).length;
  const total = items.length;
  const totals = openItems?.totals ?? {};
  const categories = totals.by_category ?? {};

  // ── البلاطات: المشروع كله · كل منطقة · كل شاشة ──────────
  const tiles = [tile('المشروع كله', done, total)];
  for (const area of areas) {
    const rows = items.filter((item) => item.area === area.id);
    tiles.push(tile(area.name, rows.filter((item) => item.done).length, rows.length));
  }
  for (const screen of [...PRODUCT_SCREENS, ...PLATFORM_SCREENS]) {
    const ids = Array.isArray(screen.items) ? screen.items : [];
    const rows = ids.map((id) => items.find((item) => item.id === id)).filter(Boolean);
    if (rows.length === 0) continue;
    tiles.push(tile(screen.name, rows.filter((item) => item.done).length, rows.length));
  }

  // ── القائمة: كل بند من البنود ───────────────────────────
  const rows = items.map((item) => {
    const detail = details.get(item.id);
    const state = stateOf(item, detail);
    const open = item.done ? 0 : 1;
    const parts = [];
    if (!item.done) {
      if (detail?.missing_exactly) {
        parts.push('<span class="reason-note">السبب: ' + esc(detail.missing_exactly) + '</span>');
      } else {
        parts.push('<span class="reason-note">مفيش تفصيل في مخرج البنود المفتوحة.</span>');
      }
      if (detail?.smallest_next_step) {
        parts.push('<span class="reason-note">الخطوة الجاية: ' + esc(detail.smallest_next_step) + '</span>');
      }
      if (detail?.owner_decision?.number) {
        parts.push(
          '<span class="reason-note">القرار: ' + esc(detail.owner_decision.number) +
          ' — ' + esc(detail.owner_decision.text ?? '') + '</span>',
        );
      }
      if (detail?.category_label) {
        parts.push('<span class="reason-note">النوع: ' + esc(detail.category_label) + '</span>');
      }
    }
    const evidence = item.done
      ? (item.evidence || '')
      : ((detail?.exists_in_repo?.evidence ?? []).slice(0, 1).join(' · ') ||
         'مفيش دليل مذكور.');
    const evidenceCount = item.done
      ? 0
      : ((detail?.exists_in_repo?.evidence ?? []).length || 0);
    return (
      '<div class="row" data-state="' + state.key + '" data-open="' + open + '">' +
      '<span class="id">' + esc(item.id) + '</span>' +
      '<span class="title">' + esc(item.title) + '</span>' +
      '<span class="state ' + 'state-' + state.key + '">' + esc(state.label) + '</span>' +
      (evidence ? '<span class="evidence">' + esc(evidence) +
        (evidenceCount > 1 ? ' (+' + (evidenceCount - 1) + ' دليل تاني)' : '') + '</span>' : '') +
      parts.join('') +
      '</div>'
    );
  });

  const openCount = items.filter((item) => !item.done).length;

  return (
    '<div class="dash">' +
    '<div class="dash-head">' +
    '<h2>لوحة المشروع</h2>' +
    '<span class="open-count">المفتوح: ' + esc(openCount) + ' بند · ' +
    'محتاج قرار المالك: ' + esc(categories.owner_decision ?? 0) + ' · ' +
    'محتاج صلاحية: ' + esc(categories.permission ?? 0) + ' · ' +
    'محتاج اعتماد خارجي: ' + esc(categories.external ?? 0) + '</span>' +
    '</div>' +
    '<div class="dash-grid">' + tiles.join('') + '</div>' +
    '<div class="filters">' +
    '<button class="filter" type="button" data-filter="all" aria-pressed="true">الكل</button>' +
    '<button class="filter" type="button" data-filter="open" aria-pressed="false">الناقص (' + esc(openCount) + ')</button>' +
    '<button class="filter" type="button" data-filter="done" aria-pressed="false">المنجزة (' + esc(done) + ')</button>' +
    '</div>' +
    '<div class="check">' + rows.join('') + '</div>' +
    '</div>'
  );
}
