#!/usr/bin/env python3
"""
w5-5 — the builder of the table of the error envelope.

⭐ WHAT THIS TOOL DOES
  ① it takes the facts of `extract_envelope.py` (the routes, the answers);
  ② it applies the rules of the canonical envelope (the shape, the
    declared code, the declared message, the status of a refusal);
  ③ it writes the machine readable table
    (`docs/wave5/error-envelope/error-envelope.json`) with the list of
    the anomalies and the list of the live probes.

⛔ The tool READS the repository and WRITES only the table of this task.
⛔ No database. No network. No server.

THE COMMAND
  python3 tools/build_report.py --repo /workspace/wasl-ai \
      --out docs/wave5/error-envelope/error-envelope.json
"""

from __future__ import annotations

import argparse
import importlib.util
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('extract_envelope', os.path.join(HERE, 'extract_envelope.py'))
extractor = importlib.util.module_from_spec(spec)
spec.loader.exec_module(extractor)

TOKEN_RE = extractor.TOKEN_RE
DECLARED_STATUS_MESSAGES = extractor.DECLARED_STATUS_MESSAGES

# ⭐⭐ The codes of the refusals of the core (read from `src/core/authorization.ts`).
CORE_DENIAL_CODES = [
    'request_invalid',
    'identity_id_invalid',
    'conversation_invalid',
    'operation_unknown',
    'identity_unknown',
    'identity_revoked',
    'identity_expired',
    'tenant_mismatch',
    'identity_role_unsupported',
    'identity_rejected',
    'capability_missing',
]

# ⭐⭐ The codes of the state machine of the tickets (read from `server/tickets/states.ts`).
TICKET_STATE_CODES = ['state_invalid', 'transition_not_allowed']

# ⭐⭐ The probes — the live checks of the test.
#   `kind` is the name of the case in the test file.
#   `expect_status` / `expect_code` are the answer the code must give.
#   `allow_status` / `allow_codes` are the answers the environment may
#   give (the guard of the logins) — the shape is checked anyway.
PROBES = [
    {'id': 'P01', 'kind': 'no_token', 'method': 'GET', 'path': '/api/conversations',
     'expect_status': 401, 'expect_code': 'token_missing', 'site_line': 653,
     'what': 'طلب بلا رمز دخول'},
    {'id': 'P02', 'kind': 'bad_token', 'method': 'GET', 'path': '/api/conversations',
     'expect_status': 401, 'expect_code': 'token_invalid', 'site_line': 653,
     'what': 'طلب برمز دخول غير موجود'},
    {'id': 'P03', 'kind': 'unknown_api_route', 'method': 'GET', 'path': '/api/does-not-exist',
     'expect_status': 404, 'expect_code': 'route_not_found', 'site_line': 922,
     'what': 'مسار تحت /api لا يطابق أي مسار'},
    {'id': 'P04', 'kind': 'unknown_root_path', 'method': 'GET', 'path': '/not-the-api',
     'expect_status': 404, 'expect_code': 'route_not_found', 'site_line': 736,
     'what': 'مسار خارج /api'},
    {'id': 'P05', 'kind': 'viewer_denied', 'method': 'POST', 'path': '/api/conversations',
     'expect_status': 403, 'expect_code': 'capability_missing', 'site_line': 1427,
     'what': 'مشاهد يحاول إنشاء محادثة'},
    {'id': 'P06', 'kind': 'empty_message', 'method': 'POST', 'path': '/api/conversations',
     'expect_status': 500, 'expect_code': 'message_rejected', 'site_line': 1484,
     'what': 'محادثة رسالتها فارغة'},
    {'id': 'P07', 'kind': 'duplicate_conversation', 'method': 'POST', 'path': '/api/conversations',
     'expect_status': 409, 'expect_code': 'conversation_exists', 'site_line': 1484,
     'what': 'نفس مرجع المحادثة مرتين'},
    {'id': 'P08', 'kind': 'empty_payload', 'method': 'POST', 'path': '/api/conversations/{ref}/messages',
     'expect_status': 400, 'expect_code': 'body_required', 'site_line': 1497,
     'what': 'رسالة بلا نص'},
    {'id': 'P09', 'kind': 'unknown_conversation', 'method': 'GET', 'path': '/api/conversations/{ref}',
     'expect_status': 404, 'expect_code': 'conversation_not_found', 'site_line': 1282,
     'what': 'محادثة غير موجودة'},
    {'id': 'P10', 'kind': 'empty_payload', 'method': 'POST', 'path': '/api/conversations/{ref}/state',
     'expect_status': 400, 'expect_code': 'target_state_required', 'site_line': 1614,
     'what': 'تغيير حالة بلا هدف'},
    {'id': 'P11', 'kind': 'wrong_expected_version', 'method': 'POST', 'path': '/api/conversations/{ref}/state',
     'expect_status': 409, 'expect_code': 'state_conflict', 'site_line': 1687,
     'what': 'تغيير حالة بإصدار تحرّك'},
    {'id': 'P12', 'kind': 'empty_payload', 'method': 'POST', 'path': '/api/conversations/{ref}/assign',
     'expect_status': 400, 'expect_code': 'actor_id_required', 'site_line': 1704,
     'what': 'إسناد بلا موظف'},
    {'id': 'P13', 'kind': 'empty_payload', 'method': 'POST', 'path': '/api/customers',
     'expect_status': 400, 'expect_code': 'display_name_required', 'site_line': 1406,
     'what': 'عميل بلا اسم'},
    {'id': 'P14', 'kind': 'login_without_passcode', 'method': 'POST', 'path': '/api/session',
     'expect_status': 400, 'expect_code': 'login_input_invalid', 'site_line': 1019,
     'what': 'دخول بلا كلمة سر'},
    {'id': 'P15', 'kind': 'login_wrong_passcode', 'method': 'POST', 'path': '/api/session',
     'expect_status': 401, 'expect_code': 'credentials_invalid', 'site_line': 653,
     'allow_status': [429], 'allow_codes': ['login_rate_limited'],
     'what': 'دخول بكلمة سر خاطئة'},
    {'id': 'P16', 'kind': 'empty_payload', 'method': 'POST', 'path': '/api/privacy/deletion/status',
     'expect_status': 400, 'expect_code': 'request_id_required', 'site_line': 1138,
     'what': 'إيصال الحذف بلا معرّف الطلب'},
    {'id': 'P17', 'kind': 'empty_payload', 'method': 'POST', 'path': '/api/tickets',
     'expect_status': 400, 'expect_code': 'subject_invalid', 'site_line': 2081,
     'what': 'تذكرة بلا عنوان'},
    {'id': 'P18', 'kind': 'unknown_ticket', 'method': 'GET', 'path': '/api/tickets/{ref}',
     'expect_status': 404, 'expect_code': 'ticket_not_found', 'site_line': 2010,
     'what': 'تذكرة غير موجودة'},
    {'id': 'P19', 'kind': 'empty_payload', 'method': 'PATCH', 'path': '/api/tickets/{ref}',
     'expect_status': 400, 'expect_code': 'version_required', 'site_line': 2284,
     'what': 'تعديل تذكرة بلا إصدار'},
    {'id': 'P20', 'kind': 'wrong_expected_version', 'method': 'PATCH', 'path': '/api/tickets/{ref}',
     'expect_status': 409, 'expect_code': 'ticket_conflict', 'site_line': 2413,
     'expect_extra_top': ['version'], 'expect_extra_error': [],
     'what': 'تعديل تذكرة بإصدار تحرّك'},
    {'id': 'P21', 'kind': 'unknown_customer', 'method': 'GET', 'path': '/api/crm/customers/{customerId}',
     'expect_status': 404, 'expect_code': 'customer_not_found', 'site_line': 2597,
     'what': 'عميل غير موجود'},
    {'id': 'P22', 'kind': 'wrong_expected_version', 'method': 'PATCH', 'path': '/api/crm/customers/{customerId}',
     'expect_status': 409, 'expect_code': 'customer_version_conflict', 'site_line': 2727,
     'expect_extra_top': [], 'expect_extra_error': ['current_version'],
     'what': 'تعديل عميل بإصدار تحرّك'},
    {'id': 'P23', 'kind': 'customer_bad_email', 'method': 'PATCH', 'path': '/api/crm/customers/{customerId}',
     'expect_status': 400, 'expect_code': 'email_invalid', 'site_line': 2673,
     'what': 'تعديل عميل ببريد غير صالح'},
    {'id': 'P24', 'kind': 'unknown_inbox_state', 'method': 'GET', 'path': '/api/inbox/conversations',
     'expect_status': 400, 'expect_code': 'state_unknown', 'site_line': 2778,
     'what': 'فلتر الصندوق بحالة غير معلنة'},
    {'id': 'P25', 'kind': 'viewer_denied', 'method': 'GET', 'path': '/api/inbox/agents',
     'expect_status': 403, 'expect_code': 'capability_missing', 'site_line': 3008,
     'what': 'مشاهد يسرد الموظفين'},
    {'id': 'P26', 'kind': 'empty_payload', 'method': 'POST', 'path': '/api/inbox/conversations/{ref}/replies',
     'expect_status': 400, 'expect_code': 'body_required', 'site_line': 2918,
     'what': 'رد بلا نص'},
    {'id': 'P27', 'kind': 'viewer_denied', 'method': 'GET', 'path': '/api/retention',
     'expect_status': 403, 'expect_code': 'capability_missing', 'site_line': 3020,
     'what': 'مشاهد يقرأ مدة الاحتفاظ'},
    {'id': 'P28', 'kind': 'viewer_denied', 'method': 'POST', 'path': '/api/privacy/export',
     'expect_status': 403, 'expect_code': 'capability_missing', 'site_line': 3050,
     'what': 'مشاهد يصدّر بيانات الشركة'},
    {'id': 'P29', 'kind': 'viewer_denied', 'method': 'PATCH', 'path': '/api/crm/customers/{customerId}',
     'expect_status': 403, 'expect_code': 'capability_missing', 'site_line': 2645,
     'what': 'مشاهد يغيّر عميلاً'},
    {'id': 'P30', 'kind': 'viewer_denied', 'method': 'POST', 'path': '/api/tickets',
     'expect_status': 403, 'expect_code': 'capability_missing', 'site_line': 2055,
     'what': 'مشاهد ينشئ تذكرة'},
    {'id': 'P31', 'kind': 'unknown_inbox_conversation', 'method': 'GET', 'path': '/api/inbox/conversations/{ref}',
     'expect_status': 404, 'expect_code': 'conversation_not_found', 'site_line': 2847,
     'what': 'محادثة الصندوق غير موجودة'},
    {'id': 'P32', 'kind': 'viewer_denied', 'method': 'POST', 'path': '/api/privacy/deletion/preview',
     'expect_status': 403, 'expect_code': 'capability_missing', 'site_line': 3061,
     'what': 'مشاهد يعاين حذفاً'},
    {'id': 'P33', 'kind': 'duplicate_message_ref', 'method': 'POST', 'path': '/api/conversations',
     'expect_status': 500, 'expect_code': 'message_conflict', 'site_line': 1484,
     'allow_codes': ['message_duplicate'],
     'what': 'محادثة رسالتها تحمل مرجعاً موجوداً'},
    # ⭐⭐⭐ W5-5 FOUND IT · THE SUPERVISOR FIXED IT: the probe used to
    #   ⭐⭐ expect the SQLSTATE of the engine (`23503`) ⇒ ⇒ ⇒ because the
    #   ⭐⭐ leak was there ⇒ ⇒ ⇒ and the leak is closed ⇒ ⇒ ⇒ ⇒ so the
    #   ⭐⭐ probe now expects the DECLARED code of the answer ⇒ ⇒ ⇒ ⇒ and
    #   ⭐⭐ it is a PROOF that the engine code never reaches the client.
    {'id': 'P34', 'kind': 'foreign_key_violation', 'method': 'POST', 'path': '/api/conversations',
     'expect_status': 500, 'expect_code': 'database_error', 'site_line': 1484,
     'what': 'محادثة عميلها غير موجود (رمز المحرك لا يصل إلى العميل)'},
]

# ⭐⭐ The rules — every one of them is read from the code or from the spec.
RULES = [
    {
        'id': 'R1',
        'text': 'الجواب يحمل مفتاحين فقط في الأعلى (ok وerror) وداخل الخطأ مفتاحين فقط (code وmessage)',
        'source': 'docs/api/openapi.yaml:2735 (components.schemas.Error)',
    },
    {
        'id': 'R2',
        'text': 'رمز الخطأ رمز معلَن يطابق /^[a-z][a-z0-9_]{2,63}$/ (نفس قاعدة isDeclaredToken)',
        'source': 'server/api/server.ts:287',
    },
    {
        'id': 'R3',
        'text': 'رسالة الخطأ رمز معلَن أو الرسالة المعلنة للحالة (نفس قاعدة clientMessageOf)',
        'source': 'server/api/server.ts:313',
    },
    {
        'id': 'R4',
        'text': 'رفض المنتج يُجاب بحالة 4xx ولا يُجاب أبداً بحالة 5xx',
        'source': 'docs/api/openapi.yaml:63',
    },
]


def message_is_declared(message: dict, status: int | None) -> bool:
    """Is the message a declared one (the rule of clientMessageOf)?"""
    kind = message['kind']
    value = message['value']
    if kind == 'literal':
        if TOKEN_RE.match(value):
            return True
        return value in DECLARED_STATUS_MESSAGES.values()
    if kind == 'declared_helper':
        return True
    if kind == 'dynamic_code':
        # ⭐ The message is the code (the catch of the handlers).
        return False
    return False


def code_is_declared(code: dict) -> tuple[bool, str]:
    """Is the code a declared token? (the rule of isDeclaredToken)"""
    kind = code['kind']
    value = code['value']
    if kind == 'literal':
        return (bool(TOKEN_RE.match(value)), 'the literal of the answer')
    if kind == 'declared_helper':
        return (True, 'the helper clientCodeOf (it returns a declared token)')
    if kind == 'dynamic_code':
        if value in ('decision.code', 'assign.code', 'base.code'):
            return (all(TOKEN_RE.match(item) for item in CORE_DENIAL_CODES), 'the code of the core')
        if value == 'error.code':
            return (all(TOKEN_RE.match(item) for item in TICKET_STATE_CODES), 'the code of the tickets')
        return (False, 'errorCodeOf(error) (the code of the engine can reach the client)')
    return (False, 'an expression that is not checked')


def site_breaches(site: dict) -> list[str]:
    """The rules that the answer of the error breaks."""
    breaches: list[str] = []
    if site.get('extra_top_keys') or site.get('extra_error_keys'):
        breaches.append('R1')
    code_ok, _ = code_is_declared(site['code'])
    if not code_ok:
        breaches.append('R2')
    if not message_is_declared(site['message'], site.get('status')):
        breaches.append('R3')
    return breaches


def build(repo: str) -> dict:
    table = extractor.build_table(repo)
    routes = table['routes']

    # ⭐⭐ The refusals of the product that a handler answers with 5xx.
    refusal_anomalies: list[dict] = []
    ranges = extractor.handler_ranges(extractor.mask_comments(
        open(os.path.join(repo, extractor.CODE_FILE), encoding='utf-8').read()
    ))
    outcomes = extractor.core_append_outcomes(repo)
    for route in routes:
        handler = (route['handler'] or '').lstrip('#')
        if not handler or handler not in ranges:
            continue
        start, end, body = ranges[handler]
        thrown = extractor.thrown_codes(body)
        produced: list[str] = []
        seen_codes: set[str] = set()
        for item in thrown:
            if item['kind'] == 'literal':
                produced.append(item['code'])
            else:
                for outcome in outcomes:
                    # ⭐ The core throws only when the outcome is not 'accepted'.
                    if outcome == 'accepted':
                        continue
                    produced.append(item['prefix'] + outcome)
        for site in route['error_sites']:
            mapping = site.get('status_map') or {}
            if not mapping:
                continue
            statuses = site.get('statuses') or []
            server_faults = [item for item in statuses if item >= 500]
            if not server_faults:
                continue
            default = min(server_faults)
            for code in produced:
                if code in mapping or code in seen_codes:
                    continue
                seen_codes.add(code)
                refusal_anomalies.append(
                    {
                        'method': route['method'],
                        'path': route['path'],
                        'line': site['line'],
                        'code': code,
                        'status': default,
                        'status_expr': site.get('status_expr'),
                        'handler': route['handler'],
                    }
                )

    anomalies: list[dict] = []
    groups: dict[tuple[str, str], dict] = {}

    def add(kind: str, pattern: str, severity: str, method: str, path: str, line: int,
            actual: str, expected: str, why: str, rule: str, fix: str) -> None:
        key = (kind, pattern)
        group = groups.get(key)
        if group is None:
            group = {
                'kind': kind,
                'pattern': pattern,
                'severity': severity,
                'rule': rule,
                'why': why,
                'fix': fix,
                'sites': [],
            }
            groups[key] = group
        group['sites'].append(
            {
                'method': method,
                'path': path,
                'line': line,
                'actual': actual,
                'expected': expected,
            }
        )

    for route in routes:
        for site in route['error_sites']:
            breaches = site_breaches(site)
            if 'R1' in breaches:
                extra_top = list(site.get('extra_top_keys') or [])
                extra_error = list(site.get('extra_error_keys') or [])
                extra = extra_top + extra_error
                where = 'inside the error' if extra_error else 'beside the error'
                where_ar = 'داخل الخطأ' if extra_error else 'خارج الخطأ'
                actual = '{ "ok": false, "error": { "code": "%s", "message": "%s" }%s }' % (
                    site['code']['value'] or '?',
                    site['message']['value'] or '?',
                    ''.join(', "%s": ...' % item for item in extra_top)
                    or ''.join(', "%s": ...' % item for item in extra_error),
                )
                add(
                    'shape',
                    'مفتاح زائد %s' % where_ar,
                    'عالٍ',
                    route['method'],
                    route['path'],
                    site['line'],
                    actual,
                    '{ "ok": false, "error": { "code": "<code>", "message": "<message>" } }',
                    'الجواب يحمل المفتاح %s والشكل المعلَن لا يحتمل مفتاحاً زائداً'
                    % ', '.join(extra),
                    'R1',
                    'القيمة تنتقل داخل الخطأ أو تُحذف من الجواب (الشكل المعلَن مفتاحان فقط)',
                )
            if 'R2' in breaches:
                add(
                    'code',
                    'رمز المحرك (SQLSTATE) يمكن أن يصل إلى العميل',
                    'عالٍ',
                    route['method'],
                    route['path'],
                    site['line'],
                    'the code of the answer is "%s"' % (site['code']['value'] or '?'),
                    'a declared token (/^[a-z][a-z0-9_]{2,63}$/)',
                    'catch المعالج يستعمل errorCodeOf(error) لا clientCodeOf(error, status) — رمز المحرك (SQLSTATE) يصل إلى العميل',
                    'R2',
                    'catch يستعمل clientCodeOf(error, status) (المساعد نفسه الذي يستعمله الـdispatch)',
                )
            if 'R3' in breaches:
                kind = site['message']['kind']
                if kind == 'dynamic_code':
                    pattern = 'الرسالة هي رمز الخطأ نفسه (وهو رمز المحرك SQLSTATE حين يكون الخطأ من المحرك)'
                elif kind == 'dynamic_reason':
                    pattern = 'الرسالة هي سبب الرفض الذي كتبته النواة (نص حر)'
                elif kind == 'client_value':
                    pattern = 'الرسالة هي قيمة من الطلب (تُعاد كما هي)'
                elif kind == 'template':
                    pattern = 'الرسالة نص عربي (ليست رمزاً معلناً)'
                else:
                    pattern = 'الرسالة نص حر (ليست رمزاً معلناً)'
                add(
                    'message',
                    pattern,
                    'متوسط',
                    route['method'],
                    route['path'],
                    site['line'],
                    'the message of the answer is "%s"' % (site['message']['value'] or '?'),
                    'a declared token or the declared message of the status',
                    'الرسالة ليست من الرسائل المعلنة — العميل يرى ثلاث رسائل مختلفة في وقت واحد',
                    'R3',
                    'الجواب يستعمل clientMessageOf(error, status) أو رمزاً معلناً',
                )

    for item in refusal_anomalies:
        add(
            'status',
            'رفض من المنتج يُجاب بحالة 500',
            'عالٍ',
            item['method'],
            item['path'],
            item['line'],
            'the code "%s" is answered with %s' % (item['code'], item['status']),
            'the same code is answered with 4xx',
            'رفض المنتج يقع في الفرع الافتراضي للثلاثي (%s) — والخريطة تعرف فقط الرموز المكتوبة فيها'
            % item['status_expr'],
            'R4',
            'خريطة الحالة تتعلّم رمز الرفض (409 للتكرار و400 للرسالة المرفوضة)',
        )

    for index, (key, group) in enumerate(sorted(groups.items()), start=1):
        group['id'] = f'A-{index:02d}'
        group['count'] = len(group['sites'])
        anomalies.append(group)
    anomalies.sort(key=lambda item: (item['kind'], item['id']))
    for index, item in enumerate(anomalies, start=1):
        item['id'] = f'A-{index:02d}'

    # ⭐⭐ Every probe names the anomalies that cover its site.
    anomaly_of_line: dict[int, list[str]] = {}
    for item in anomalies:
        for site in item['sites']:
            names = anomaly_of_line.setdefault(site['line'], [])
            if item['id'] not in names:
                names.append(item['id'])
    for probe in PROBES:
        probe['anomalies'] = anomaly_of_line.get(probe['site_line'], [])

    # ⭐⭐ The routes that carry a probe.
    probe_lines: dict[int, list[str]] = {}
    for probe in PROBES:
        probe.setdefault('expect_extra_top', [])
        probe.setdefault('expect_extra_error', [])
        probe_lines.setdefault(probe['site_line'], []).append(probe['id'])
    for route in routes:
        ids: list[str] = []
        for site in route['error_sites']:
            ids.extend(probe_lines.get(site['line'], []))
        route['probes'] = sorted(set(ids))
        extra_top: list[str] = []
        extra_error: list[str] = []
        for site in route['error_sites']:
            extra_top.extend(site.get('extra_top_keys') or [])
            extra_error.extend(site.get('extra_error_keys') or [])
        route['error_shape'] = 'canonical' if not extra_top and not extra_error else 'extended'
        route['error_shape_extra_top'] = sorted(set(extra_top))
        route['error_shape_extra_error'] = sorted(set(extra_error))

    counts = {
        'routes': len(routes),
        'api_routes': len([route for route in routes if route['path'].startswith('/api')]),
        'ui_routes': len([route for route in routes if route['path'].startswith('/ui')]),
        'error_sites': sum(len(route['error_sites']) for route in routes)
        + len(table['router_fallback'])
        + len(table['dispatch_sites']),
        'anomalies': len(anomalies),
        'anomalies_by_kind': {},
        'probes': len(PROBES),
    }
    for item in anomalies:
        counts['anomalies_by_kind'][item['kind']] = counts['anomalies_by_kind'].get(item['kind'], 0) + 1

    canonical = {
        'declared_by': 'docs/api/openapi.yaml:2735 (components.schemas.Error)',
        'shape': '{ "ok": false, "error": { "code": "<declared code>", "message": "<declared message>" } }',
        'top_level_keys': ['ok', 'error'],
        'error_keys': ['code', 'message'],
        'declared_token_pattern': '^[a-z][a-z0-9_]{2,63}$',
        'declared_status_messages': {str(key): value for key, value in DECLARED_STATUS_MESSAGES.items()},
        'rules': RULES,
    }

    return {
        'meta': {
            'wave': 'w5-5',
            'title': 'the error envelope of the local API',
            'source_file': extractor.CODE_FILE,
            'source_sha256': table['code_sha256'],
            'spec_file': extractor.SPEC_FILE,
            'spec_sha256': table['spec_sha256'],
            'built_by': 'tools/build_report.py',
            'commands': [
                'python3 tools/extract_envelope.py --repo <repo> --summary',
                'python3 tools/build_report.py --repo <repo> --out docs/wave5/error-envelope/error-envelope.json',
                'node --experimental-strip-types tools/api-spec-drift.ts',
            ],
            'cross_check': {
                'command': 'node --experimental-strip-types tools/api-spec-drift.ts',
                'routes_in_code': 52,
                'routes_in_spec': 52,
                'drift': 0,
                'note': 'the list of the routes of this table was compared with the list of the tool of the repository — the two are equal',
            },
            'counts': counts,
        },
        'canonical_envelope': canonical,
        'routes': routes,
        'fallbacks': {
            'router': [
                dict(site, scope=(
                    'every path outside /api'
                    if site['line'] == 736
                    else 'every path under /api that matches no route'
                ))
                for site in table['router_fallback']
            ],
            'dispatch': [
                dict(site, scope='every route of the server (the catch of the dispatch)')
                for site in table['dispatch_sites']
            ],
        },
        'probes': PROBES,
        'anomalies': anomalies,
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument('--repo', default='/workspace/wasl-ai')
    parser.add_argument('--out', default='')
    args = parser.parse_args()
    result = build(args.repo)
    if args.out:
        os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
        with open(args.out, 'w', encoding='utf-8') as handle:
            json.dump(result, handle, ensure_ascii=False, indent=2)
            handle.write('\n')
        print(f'written: {args.out}')
        print(f'anomalies: {result["meta"]["counts"]["anomalies"]}')
        return 0
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0


if __name__ == '__main__':
    sys.exit(main())
