#!/usr/bin/env python3
"""
w5-5 — the renderer of the report of the error envelope.

⭐ WHAT THIS TOOL DOES
  ① it reads the machine readable table
    (`docs/wave5/error-envelope/error-envelope.json`);
  ② it writes the human report
    (`docs/wave5/error-envelope/REPORT.md`) out of it.

⛔ The report and the table can never disagree ⇒ ⭐ the table is the
   single source and this file is only its rendering.

THE COMMAND
  python3 tools/render_report.py --table docs/wave5/error-envelope/error-envelope.json \
      --out docs/wave5/error-envelope/REPORT.md
"""

from __future__ import annotations

import argparse
import json
import os
import sys

KIND_LABEL = {
    'shape': 'شذوذ الشكل',
    'code': 'شذوذ الرمز',
    'message': 'شذوذ الرسالة',
    'status': 'شذوذ رمز الحالة',
}


def code_label(site: dict) -> str:
    """The code of an answer, written for a human."""
    code = site.get('code') or {}
    value = code.get('value') or '?'
    kind = code.get('kind')
    if kind == 'literal':
        return value
    if kind == 'dynamic_code':
        if value == 'code':
            return 'رمز الخطأ نفسه (قد يكون SQLSTATE)'
        if value in ('decision.code', 'assign.code', 'base.code'):
            return 'رمز رفض النواة'
        if value == 'error.code':
            return 'رمز خطأ التذاكر'
        return value
    if kind == 'declared_helper':
        return 'clientCodeOf (رمز معلن)'
    return value


def message_label(site: dict) -> str:
    """The message of an answer, written for a human."""
    message = site.get('message') or {}
    value = message.get('value') or '?'
    kind = message.get('kind')
    if kind == 'literal':
        return value
    if kind == 'dynamic_code':
        return 'الرمز نفسه'
    if kind == 'dynamic_reason':
        if value == 'error.message':
            return 'نص خطأ التذاكر'
        return 'سبب رفض النواة'
    if kind == 'client_value':
        return 'قيمة من الطلب (%s)' % value
    if kind == 'template':
        return 'نص عربي'
    if kind == 'declared_helper':
        return 'clientMessageOf (رسالة معلنة)'
    return value


def shape_label(site: dict) -> str:
    """The shape of an answer."""
    extra_top = site.get('extra_top_keys') or []
    extra_error = site.get('extra_error_keys') or []
    if extra_top:
        return 'مطابق + مفتاح %s' % ', '.join(extra_top)
    if extra_error:
        return 'مطابق + مفتاح %s داخل الخطأ' % ', '.join(extra_error)
    return 'مطابق'


def render(table: dict) -> str:
    meta = table['meta']
    counts = meta['counts']
    canonical = table['canonical_envelope']
    lines: list[str] = []

    lines.append('# الموجة الخامسة · w5-5 · تقرير توحيد شكل الخطأ في الـAPI')
    lines.append('')
    lines.append('⭐ **الملف يقيس شيئاً واحداً**: هل يرجع كل مسار في `server/api/server.ts` الخطأ بالشكل نفسه أم لا.')
    lines.append('⭐ **الجواب قصير**: لا — الشكل المعلَن متبع في %s من %s موقع خطأ، و%s شذوذ مسجَّل.' % (
        counts['error_sites'] - sum(item['count'] for item in table['anomalies'] if item['kind'] == 'shape'),
        counts['error_sites'],
        counts['anomalies'],
    ))
    lines.append('')
    lines.append('## 1) كيف قُرِب كل رقم')
    lines.append('')
    lines.append('- كل رقم في هذا التقرير مُخرَج من أداة ومكتوب بجانبه الأمر الذي أنتجه.')
    lines.append('- `node --experimental-strip-types tools/api-spec-drift.ts` ⇒ %s مسار في الكود و%s في الوثيقة و%s انحراف (أداة المستودع نفسها).' % (
        meta['cross_check']['routes_in_code'],
        meta['cross_check']['routes_in_spec'],
        meta['cross_check']['drift'],
    ))
    lines.append('- `python3 tools/extract_envelope.py --repo <repo> --summary` ⇒ استخراج %s مسار و%s موقع خطأ من الكود.' % (
        counts['routes'], counts['error_sites'],
    ))
    lines.append('- `python3 tools/build_report.py --repo <repo> --out docs/wave5/error-envelope/error-envelope.json` ⇒ الجدول والقائمة.' )
    lines.append('- `python3 tools/render_report.py --table docs/wave5/error-envelope/error-envelope.json --out docs/wave5/error-envelope/REPORT.md` ⇒ هذا التقرير (وهو عرض للجدول لا مصدر آخر).')
    lines.append('- البصمة `%s` من `%s` والوثيقة `%s`.' % (meta['source_sha256'][:16], meta['source_file'], meta['spec_file']))
    lines.append('')
    lines.append('## 2) الشكل المعياري')
    lines.append('')
    lines.append('- الشكل المعياري (معلَن في `%s`):' % canonical['declared_by'])
    lines.append('')
    lines.append('  ```json')
    lines.append('  %s' % canonical['shape'])
    lines.append('  ```')
    lines.append('')
    lines.append('- المفتاحان في الأعلى: %s — والمفتاحان داخل الخطأ: %s.' % (
        ', '.join(canonical['top_level_keys']), ', '.join(canonical['error_keys']),
    ))
    lines.append('- رمز الخطأ المعلَن: `/%s/` (نفس قاعدة `isDeclaredToken` في `server/api/server.ts:287`).' % canonical['declared_token_pattern'])
    lines.append('- الرسائل المعلنة لكل حالة: %s.' % ', '.join(
        '%s ⇒ `%s`' % (key, value) for key, value in sorted(canonical['declared_status_messages'].items())
    ))
    lines.append('')
    lines.append('### قواعد الاختيار (أربع قواعد، كل واحدة من الكود أو من الوثيقة)')
    lines.append('')
    for rule in canonical['rules']:
        lines.append('- **%s** — %s (المصدر: `%s`).' % (rule['id'], rule['text'], rule['source']))
    lines.append('')
    lines.append('## 3) الجدول الكامل لكل مسار')
    lines.append('')
    lines.append('| # | الطريقة | المسار | السطر | المعالج | رمز الحالة عند النجاح | شكل استجابة الخطأ | رمز الخطأ | الشذوذ |')
    lines.append('| --- | --- | --- | --- | --- | --- | --- | --- | --- |')
    anomaly_of_route: dict[tuple[str, str], list[str]] = {}
    for anomaly in table['anomalies']:
        for site in anomaly['sites']:
            key = (site['method'], site['path'])
            anomaly_of_route.setdefault(key, [])
            if anomaly['id'] not in anomaly_of_route[key]:
                anomaly_of_route[key].append(anomaly['id'])
    index = 0
    for route in table['routes']:
        index += 1
        success = route['success_status']
        success_text = ', '.join(str(item) for item in success) if isinstance(success, list) else str(success)
        if not route['error_sites']:
            shape_text = 'بلا مسار خطأ (ملف ثابت أو مقياس)'
            code_text = '—'
        else:
            shapes = []
            codes = []
            for site in route['error_sites']:
                shape = shape_label(site)
                if shape not in shapes:
                    shapes.append(shape)
                code = code_label(site)
                if code not in codes:
                    codes.append(code)
            shape_text = ' · '.join(shapes)
            code_text = ' · '.join(codes)
        ids = anomaly_of_route.get((route['method'], route['path']), [])
        lines.append('| %s | %s | `%s` | %s | %s | %s | %s | %s | %s |' % (
            index,
            route['method'],
            route['path'],
            route['route_line'],
            route['handler'] or '—',
            success_text if success_text else '—',
            shape_text,
            code_text,
            ', '.join(ids) if ids else '—',
        ))
    lines.append('')
    lines.append('### الجوابان الاحتياطيان (يصلان إلى كل مسار)')
    lines.append('')
    for site in table['fallbacks']['dispatch']:
        lines.append('- السطر %s (catch الخاص بـ`#dispatch`) ⇒ كل مسار: `%s` — %s.' % (
            site['line'], site.get('actual', 'canonical'), site['scope'],
        ))
    for site in table['fallbacks']['router']:
        lines.append('- السطر %s (fallback الخاص بالموجّه) ⇒ %s: `%s` — %s.' % (
            site['line'], site['scope'], site.get('actual', 'canonical'), site.get('code', {}).get('value', '?'),
        ))
    lines.append('')
    lines.append('## 4) قائمة الشذوذ')
    lines.append('')
    lines.append('⭐ **%s مجموعات شذوذ** (و%s مخالفة موزّعة على %s موقع خطأ).' % (
        counts['anomalies'],
        sum(item['count'] for item in table['anomalies']),
        len({(site['method'], site['path'], site['line']) for item in table['anomalies'] for site in item['sites']}),
    ))
    lines.append('')
    lines.append('| المعرّف | النوع | القاعدة | الخطورة | النمط | عدد المواقع | الإصلاح |')
    lines.append('| --- | --- | --- | --- | --- | --- | --- |')
    for anomaly in table['anomalies']:
        lines.append('| %s | %s | %s | %s | %s | %s | %s |' % (
            anomaly['id'],
            KIND_LABEL.get(anomaly['kind'], anomaly['kind']),
            anomaly['rule'],
            anomaly['severity'],
            anomaly['pattern'],
            anomaly['count'],
            anomaly['fix'],
        ))
    lines.append('')
    lines.append('### تفصيل كل شذوذ (المسار · السطر · الشكل الفعلي · الشكل المنتظر)')
    lines.append('')
    for anomaly in table['anomalies']:
        lines.append('#### %s — %s' % (anomaly['id'], anomaly['pattern']))
        lines.append('')
        lines.append('- القاعدة: %s — الخطورة: %s — المواقع: %s.' % (anomaly['rule'], anomaly['severity'], anomaly['count']))
        lines.append('- السبب: %s.' % anomaly['why'])
        lines.append('- الإصلاح: %s.' % anomaly['fix'])
        lines.append('')
        lines.append('| الطريقة | المسار | السطر | الشكل الفعلي | الشكل المنتظر |')
        lines.append('| --- | --- | --- | --- | --- |')
        for site in anomaly['sites']:
            lines.append('| %s | `%s` | %s | %s | %s |' % (
                site['method'], site['path'], site['line'], site['actual'], site['expected'],
            ))
        lines.append('')
    lines.append('## 5) الفحوص الحية (probes)')
    lines.append('')
    lines.append('⭐ %s فحصاً حياً في `%s` — المشرف هو من يشغّلها (تحتاج خادماً وقاعدة).' % (
        counts['probes'], 'tests/server/wave5-error-envelope.test.ts',
    ))
    lines.append('')
    lines.append('| المعرّف | الفحص | الطريقة | المسار | الحالة المنتظرة | الرمز المنتظر | السطر |')
    lines.append('| --- | --- | --- | --- | --- | --- | --- |')
    for probe in table['probes']:
        lines.append('| %s | %s | %s | `%s` | %s | `%s` | %s |' % (
            probe['id'], probe['what'], probe['method'], probe['path'],
            probe['expect_status'], probe['expect_code'], probe['site_line'],
        ))
    lines.append('')
    lines.append('## 6) العدّاد الصريح')
    lines.append('')
    lines.append('- المسارات في الكود: **%s** (%s منها تحت `/api` و%s ملفات Console).' % (
        counts['routes'], counts['api_routes'], counts['ui_routes'],
    ))
    lines.append('- مواقع إجابات الخطأ التي يبنيها الكود: **%s**.' % counts['error_sites'])
    lines.append('- الفحوص الحية: **%s**.' % counts['probes'])
    lines.append('- مجموعات الشذوذ: **%s** (%s شكل · %s رمز · %s رسالة · %s حالة).' % (
        counts['anomalies'],
        counts['anomalies_by_kind'].get('shape', 0),
        counts['anomalies_by_kind'].get('code', 0),
        counts['anomalies_by_kind'].get('message', 0),
        counts['anomalies_by_kind'].get('status', 0),
    ))
    lines.append('')
    lines.append('## 7) ما بقي على المالك')
    lines.append('')
    lines.append('- `server/api/server.ts` **لم يُمسّ** — كل شذوذ موثّق لا مُصلَح (ملكية ملف آخر).')
    lines.append('- الشكل المعياري نفسه معرّف في الوثيقة المنشورة ⇒ تعديل الشذوذ لا يحتاج قراراً جديداً.')
    lines.append('- ترتيب الرسائل (نص حر · نص النواة · قيمة من الطلب) قرار منتَج لا قرار تقني ⇒ يحتاج قرار المالك.')
    lines.append('- الحالات الفارغة (هل يُجاب عن رفض المنتج بـ409 أم بـ400) تحتاج قرار المالك.')
    lines.append('- الاختبار `tests/server/wave5-error-envelope.test.ts` **أحمر اليوم عمداً** ⇒ يسمّي الشذوذ بالاسم.')
    lines.append('')
    return '\n'.join(lines) + '\n'


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument('--table', required=True)
    parser.add_argument('--out', required=True)
    args = parser.parse_args()
    with open(args.table, encoding='utf-8') as handle:
        table = json.load(handle)
    text = render(table)
    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
    with open(args.out, 'w', encoding='utf-8') as handle:
        handle.write(text)
    print(f'written: {args.out} ({len(text)} bytes)')
    return 0


if __name__ == '__main__':
    sys.exit(main())
