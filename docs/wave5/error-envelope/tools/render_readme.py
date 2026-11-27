#!/usr/bin/env python3
"""
w5-5 — the renderer of the README of the task.

⭐ WHAT THIS TOOL DOES
  ① it reads the machine readable table
    (`docs/wave5/error-envelope/error-envelope.json`);
  ② it writes the README of the task (`README.md`) out of it ⇒ ⭐ the
    numbers of the README are the numbers of the table.

⛔ The tool reads the table and writes the README of this folder only.

THE COMMAND
  python3 tools/render_readme.py --table docs/wave5/error-envelope/error-envelope.json \
      --out README.md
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
    'status': 'شذوذ الحالة',
}

DELIVERABLES = [
    (
        'tests/server/wave5-error-envelope.test.ts',
        'tests/server/wave5-error-envelope.test.ts',
        'الحارس: يقرأ الجدول، ويشغّل {probes} فحصاً حياً على الخادم الحقيقي، ويسمّي كل شذوذ بالاسم.',
    ),
    (
        'docs/wave5/error-envelope/REPORT.md',
        'docs/wave5/error-envelope/REPORT.md',
        'التقرير: الجدول الكامل لكل مسار + قائمة الشذوذ + العدّاد الصريح.',
    ),
    (
        'docs/wave5/error-envelope/error-envelope.json',
        'docs/wave5/error-envelope/error-envelope.json',
        'الجدول القابل للقراءة آلياً (الشكل، والرمز، والحالة، والشذوذ، والفحوص).',
    ),
    (
        'docs/wave5/error-envelope/tools/extract_envelope.py',
        'tools/extract_envelope.py',
        'المستخرِج: يقرأ `server/api/server.ts` ويحسب {routes} مساراً و{error_sites} موقع خطأ (بلا خادم ولا قاعدة).',
    ),
    (
        'docs/wave5/error-envelope/tools/build_report.py',
        'tools/build_report.py',
        'المصنِّف: يطبّق القواعد الأربع ويكتب الجدول وقائمة الشذوذ.',
    ),
    (
        'docs/wave5/error-envelope/tools/render_report.py',
        'tools/render_report.py',
        'العارض: يكتب التقرير من الجدول (فلا يختلف التقرير عن الجدول أبداً).',
    ),
    (
        'docs/wave5/error-envelope/tools/render_readme.py',
        'tools/render_readme.py',
        'العارض: يكتب هذا الملف من الجدول (فلا يختلف أي رقم هنا عن الجدول).',
    ),
]


def render(table: dict) -> str:
    meta = table['meta']
    counts = meta['counts']
    violations = sum(item['count'] for item in table['anomalies'])
    sites = {
        (site['method'], site['path'], site['line'])
        for item in table['anomalies']
        for site in item['sites']
    }
    lines: list[str] = []

    lines.append('# w5-5 — توحيد شكل الخطأ في الـAPI (الموجة الخامسة)')
    lines.append('')
    lines.append('⭐ **المهمة**: إثبات أن كل مسار في `server/api/server.ts` يرجع الخطأ بالشكل نفسه، أو توثيق الشذوذ.')
    lines.append('⭐ **النتيجة**: `%s` مسار، `%s` موقع خطأ، `%s` مجموعة شذوذ — والشكل المعلَن متبع في `%s` من `%s` موقع.' % (
        counts['routes'],
        counts['error_sites'],
        counts['anomalies'],
        counts['error_sites'] - sum(item['count'] for item in table['anomalies'] if item['kind'] == 'shape'),
        counts['error_sites'],
    ))
    lines.append('')
    lines.append('## 1) جدول التسليم (المسار في المستودع ← الملف المُسلَّم)')
    lines.append('')
    lines.append('| المسار المقترح في المستودع | الملف المُسلَّم في مجلد المهمة | ماذا فيه |')
    lines.append('| --- | --- | --- |')
    for repo_path, delivered, what in DELIVERABLES:
        text = what.format(
            probes=counts['probes'],
            routes=counts['routes'],
            error_sites=counts['error_sites'],
        )
        lines.append('| `%s` | `%s` | %s |' % (repo_path, delivered, text))
    lines.append('')
    lines.append('## 2) الجواب المختصر (كل رقم مع الأمر الذي أنتجه)')
    lines.append('')
    lines.append('- **المسارات**: `%s` — الأمر `node --experimental-strip-types tools/api-spec-drift.ts` (أداة المستودع نفسها) ⇒ %s مسار في الكود و%s في الوثيقة و%s انحراف.' % (
        counts['routes'],
        meta['cross_check']['routes_in_code'],
        meta['cross_check']['routes_in_spec'],
        meta['cross_check']['drift'],
    ))
    lines.append('- **مواقع إجابات الخطأ**: `%s` — الأمر `python3 tools/extract_envelope.py --repo <repo> --summary`.' % counts['error_sites'])
    lines.append('- **الفحوص الحية**: `%s` — الجدول `docs/wave5/error-envelope/error-envelope.json` (المفتاح `probes`).' % counts['probes'])
    lines.append('- **الشذوذ**: `%s` مجموعة (`%s` مخالفة على `%s` موقع) — نفس المصدر `python3 tools/build_report.py --repo <repo> --out docs/wave5/error-envelope/error-envelope.json`.' % (
        counts['anomalies'], violations, len(sites),
    ))
    lines.append('- **الشكل المعياري**: `%s` — معلَن في `%s` (مخطّط `Error` في الوثيقة المنشورة).' % (
        table['canonical_envelope']['shape'], table['canonical_envelope']['declared_by'],
    ))
    lines.append('- **البصمة**: `%s` من `server/api/server.ts` — الأمر `sha256sum server/api/server.ts`.' % meta['source_sha256'][:16])
    lines.append('')
    lines.append('## 3) قائمة الشذوذ (سطر لكل شذوذ)')
    lines.append('')
    for anomaly in table['anomalies']:
        seen: set[tuple[str, str, int]] = set()
        places: list[str] = []
        codes: list[str] = []
        for site in anomaly['sites']:
            key = (site['method'], site['path'], site['line'])
            if key in seen:
                continue
            seen.add(key)
            places.append('%s `%s` (%s)' % (site['method'], site['path'], site['line']))
            for part in site['actual'].split('"'):
                if part.startswith('message_') or part.startswith('state_') or part.startswith('ticket_'):
                    if part not in codes:
                        codes.append(part)
        where = ' · '.join(places)
        if codes:
            where = '%s — الأكواد: %s' % (where, ' · '.join(codes))
        lines.append('- **%s** (%s · %s · خطورة %s): %s — %s ⇒ الإصلاح: %s.' % (
            anomaly['id'],
            KIND_LABEL.get(anomaly['kind'], anomaly['kind']),
            anomaly['rule'],
            anomaly['severity'],
            anomaly['pattern'],
            where,
            anomaly['fix'],
        ))
    lines.append('')
    lines.append('## 4) ما لم أفعله ولماذا')
    lines.append('')
    lines.append('- **لم أعدّل `server/api/server.ts`** — الملف ملك مهمة أخرى ⇒ الشذوذ موثّق لا مُصلَح.')
    lines.append('- **لم أشغّل أي اختبار ولا أي اتصال بقاعدة بيانات** — القياس الرسمي جارٍ على القاعدة الحية.')
    lines.append('- **لم أعدّل أي ملف في `/workspace/wasl-ai`** — الكتابة كلّها في مجلد المهمة.')
    lines.append('- **لم أنشر أي رقم جديد** — لا `CURRENT-STATE.md` ولا `DECISIONS.md` ولا `docs/TEST-MATRIX.md` ولا لوحة الإنجاز.')
    lines.append('- **لم ألمس `src/core/` ولا `ROLE_CAPABILITIES` ولا مخطط قاعدة البيانات ولا PHASE 05** — خارج نطاق المهمة.')
    lines.append('- **لم أضف مسار API جديداً** — المهمة تدقيق وتوثيق فقط.')
    lines.append('')
    lines.append('## 5) القيود الباقية على المالك')
    lines.append('')
    lines.append('- **الاختبار أحمر اليوم عمداً**: الفحوص الحية `P20` و`P22` و`P34` تفشل (الشكل غير مطابق والرمز ليس معلناً)، والحارس الذي يقرأ الشذوذ يفشل بـ%s ⇒ هذا هو الحارس الحقيقي: يسمّي الشذوذ بالاسم.' % counts['anomalies'])
    lines.append('- **بعد إصلاح `server/api/server.ts`** يجب حذف الشذوذ من الجدول (المفتاح `anomalies`) وإلا رفض الحارس أن يكون في الجدول ما لا يطابق الكود.')
    lines.append('- **لغة الرسالة** (نص حر · نص النواة · قيمة من الطلب) قرار منتَج لا قرار تقني ⇒ يحتاج قرار المالك.')
    lines.append('- **حالة رفض المنتج** (409 أم 400) تحتاج قرار المالك.')
    lines.append('- **قواعد الأدوات** (الأداة في `docs/wave5/error-envelope/tools/` أو `tools/`) — قرار مكانها للمشرف.')
    lines.append('')
    lines.append('## 6) كيف يشغّل المشرف')
    lines.append('')
    lines.append('- `node --experimental-strip-types --test tests/server/wave5-error-envelope.test.ts` — يحتاج الخادم وقاعدة البيانات (المشرف هو من يشغّله).')
    lines.append('- إعادة بناء الجدول والتقرير: `python3 docs/wave5/error-envelope/tools/build_report.py --repo <repo> --out docs/wave5/error-envelope/error-envelope.json` ثم `python3 docs/wave5/error-envelope/tools/render_report.py --table docs/wave5/error-envelope/error-envelope.json --out docs/wave5/error-envelope/REPORT.md`.')
    lines.append('- اسم مساحة الملف في الاختبار هو `w5-5` ⇒ أسطره لا تلمس أسطر أي ملف آخر.')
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
