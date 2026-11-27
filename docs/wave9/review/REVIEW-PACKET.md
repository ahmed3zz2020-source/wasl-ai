# حزمة المراجعة — ما تغيّر في الموجات ٧ و٨ وما يغطّيه

> هذا هو جرد المراجعة الذي يطلب البند `pf-24` («مراجعة الكود»).
> كل سطر من الجدول يقول: المسار · الموجة · الحارس الذي يقرأ الملف · دليل التغطية.
> «لا حارس يغطّيه» تعني أن لا حارس من سجلّ الحرّاس يذكر هذا المسار في مصدره.

## ما الذي تفعله الأداة

- تقرأ سجلّ المعاملات قراءةً فقط وتبني جرداً لكل ملف غيّرته الموجات ٧ و٨.
- تقرأ السجلّ `docs/wave7/guards/GUARD-LEDGER.json` لتعرف الحرّاس، ثم تقرأ مصدر كل حارس لتعرف المسارات التي يقرأها.
- تكتب النتيجة إلى المخرج القياسي أو إلى الملف الذي يختاره المستخدم.
- لا تكتب في شجرة المستودع أبداً، وترفض ملف `--out` الذي يقع داخل الشجرة.
- رمز الخروج: صفر إذا غطّى كل ملف متغيّر حارساً، وواحد إذا بقي ملف بلا حارس، واثنان لخطأ في الأداة.

## كيف يُشغَّل

```bash
# الجدول على المخرج القياسي
node --experimental-strip-types tools/review-packet.ts --root .

# الجدول في ملف يختاره المستخدم
node --experimental-strip-types tools/review-packet.ts --root . --out /tmp/packet.md

# الشكل الآلي
node --experimental-strip-types tools/review-packet.ts --root . --json

# الموجة التاسعة وهي لم تُودَع بعد في المستودع
node --experimental-strip-types tools/review-packet.ts --root . --extra-dir /workspace/wave9 --extra-wave wave9
```

## المنهج: من أين يأتي كل رقم

1. الموجة من رسالة المعاملة: يقرأ الأداة `git log` ويأخذ كلمة الموجة من عنوان المعاملة أو من نصها.
2. ملفات المعاملة: يقرأ الأداة `git show --name-only --format= <sha>` لكل معاملة من موجتها.
3. مدى الموجة: يقرأ الأداة `git diff --name-only <a> <b>` بين أول معاملة وآخر معاملة في الموجة.
4. خريطة التغطية: أسماء الحرّاس من السجلّ، ونطاق كل حارس من مصدره هو.
5. الحكم: الملف مغطّى إذا وقع داخل نطاق حارس واحد على الأقل، وإلا فهو بلا حارس.

## نطاق الحارس يُقرأ ولا يُخمَّن

- المجلدات من ثوابت المجلدات ومن `path.join` ومن سلسلة بايثون `root / "..."`.
- الملفات من `path.join` ومن المسارات المكتوبة في ترويسة الحارس.
- الامتدادات من الأنماط مثل `*.md` ومن قوائم الامتدادات ومن المقارنات مثل `endsWith('.ts')`.
- الأنماط مثل `docs/*.md` تُطابق الاسم أو المسار الكامل.
- الحارس الذي يمشي على الشجرة كلها يقرأ كل الامتدادات التي يسمّيها.
- الدليل مطبوع في الجدول: هو سطر المصدر الذي قرّر التغطية.

## حدود الجرد (ما لا يقوله الجدول)

- القراءة ليست مراجعة: حارس الأسرار يقرأ ملفاً سطراً سطراً، وهذا لا يعني أن أحداً راجعه.
- حارس يأخذ مجلداً من سطر الأوامر لا يعلن نطاقه في مصدره، فيغطّي الامتدادات التي يذكرها على مستوى الشجرة كلها.
- السجلّ لا يذكر ملفات الاختبار، فاعتُمدت ملفات `tests/` قرّاءً ثانويين لتمييز ملف يقرأه اختبار من ملف لا يقرأه أحد.
- المعاملات التي لا تسمّي موجة في رسالتها (مثل `docs(handoff)`) ليست داخل الجرد؛ وهي من موجات أقدم.
- الأداة تقرأ الحالة المرصودة اليوم، فلا تثبّت رقماً جديداً في أي وثيقة منشورة.

| الموجة | المسار | الحارس | دليل التغطية | الحالة | القارئ الآخر |
|---|---|---|---|---|---|
| wave7 | `docs/operations/ON-CALL-RUNBOOK-v2.md` | `oncall-table-check` | `docs/operations/ON-CALL-RUNBOOK-v2.md` (file) | مغطّى | `tests/tools/oncall-table-check.test.ts` |
| wave7 | `docs/wave7/a11y/REPORT.md` | `guard-registry` | `docs` (folder) | مغطّى | `tests/tools/i18n.test.ts` |
| wave7 | `docs/wave7/ci/CI-LINE.md` | `guard-registry` | `docs` (folder) | مغطّى | `tests/tools/i18n.test.ts` |
| wave7 | `docs/wave7/ci/OWNER-COMMANDS.md` | `guard-registry` | `docs` (folder) | مغطّى | `tests/tools/i18n.test.ts` |
| wave7 | `docs/wave7/decision-keys/DECISION-KEYS.json` | `guard-registry` | `docs` (folder) | مغطّى | `tests/tools/i18n.test.ts` |
| wave7 | `docs/wave7/decision-keys/DECISION-KEYS.md` | `guard-registry` | `docs` (folder) | مغطّى | `tests/tools/i18n.test.ts` |
| wave7 | `docs/wave7/guards/GUARD-LEDGER.json` | `guard-registry` | `docs` (folder) | مغطّى | `tests/tools/ci-guards-parity.test.ts` |
| wave7 | `docs/wave7/guards/GUARD-LEDGER.md` | `guard-registry` | `docs` (folder) | مغطّى | `tests/tools/guard-registry.test.ts` |
| wave7 | `docs/wave7/licenses/DECISION-CARD.md` | `guard-registry` | `docs` (folder) | مغطّى | `tests/tools/i18n.test.ts` |
| wave7 | `docs/wave7/licenses/DEPENDENCY-INVENTORY.json` | `guard-registry` | `docs` (folder) | مغطّى | `tests/tools/i18n.test.ts` |
| wave7 | `docs/wave7/licenses/DEPENDENCY-INVENTORY.md` | `guard-registry` | `docs` (folder) | مغطّى | `tests/tools/i18n.test.ts` |
| wave7 | `docs/wave7/licenses/LICENSE-POLICY.md` | `wave7-license-inventory` | `docs/wave7/licenses/LICENSE-POLICY.md` (file) | مغطّى | `tests/tools/i18n.test.ts` |
| wave7 | `docs/wave7/monitoring/MONITORING-CHECK.md` | `guard-registry` | `docs` (folder) | مغطّى | `tests/tools/i18n.test.ts` |
| wave7 | `docs/wave7/oncall/ONCALL-TABLE.md` | `guard-registry` | `docs` (folder) | مغطّى | `tests/tools/i18n.test.ts` |
| wave7 | `docs/wave7/secret-vault/SECRET-VAULT.md` | `guard-registry` | `docs` (folder) | مغطّى | `tests/tools/i18n.test.ts` |
| wave7 | `package.json` | `asset-map` | `package.json` (file) | مغطّى | `tests/server/foundation-docker-hosting.test.ts` |
| wave7 | `server/config/owner-decisions.ts` | `build-open-items` | `server/config/owner-decisions.ts` (file) | مغطّى | `tests/tools/owner-decision-pack-keys.test.ts` |
| wave7 | `server/config/secret-vault.ts` | `atomicity-guard` | `server` (folder) | مغطّى | `tests/server/foundation-boundaries.test.ts` |
| wave7 | `server/ui/crm.css` | `wasl-a11y-audit` | `.css` (extension) | مغطّى | `tests/server/foundation-boundaries.test.ts` |
| wave7 | `server/ui/crm.html` | `i18n-audit` | `server/ui` (folder) | مغطّى | `tests/ui/wave7-a11y.test.ts` |
| wave7 | `server/ui/crm.js` | `i18n-js-guard` | `server/ui` (folder) | مغطّى | `tests/server/foundation-boundaries.test.ts` |
| wave7 | `server/ui/inbox.css` | `wasl-a11y-audit` | `.css` (extension) | مغطّى | `tests/server/foundation-boundaries.test.ts` |
| wave7 | `server/ui/inbox.html` | `i18n-audit` | `server/ui` (folder) | مغطّى | `tests/ui/wave7-a11y.test.ts` |
| wave7 | `server/ui/inbox.js` | `i18n-js-guard` | `server/ui` (folder) | مغطّى | `tests/ui/wave7-a11y.test.ts` |
| wave7 | `server/ui/index.html` | `i18n-audit` | `server/ui` (folder) | مغطّى | `tests/ui/wave7-a11y.test.ts` |
| wave7 | `server/ui/style.css` | `wasl-a11y-audit` | `.css` (extension) | مغطّى | `tests/server/foundation-boundaries.test.ts` |
| wave7 | `server/ui/tickets.css` | `wasl-a11y-audit` | `.css` (extension) | مغطّى | `tests/server/foundation-boundaries.test.ts` |
| wave7 | `server/ui/tickets.html` | `i18n-audit` | `server/ui` (folder) | مغطّى | `tests/ui/wave7-a11y.test.ts` |
| wave7 | `server/ui/tickets.js` | `i18n-js-guard` | `server/ui` (folder) | مغطّى | `tests/server/foundation-boundaries.test.ts` |
| wave7 | `tests/tools/ci-line-parity.test.ts` | `measure-coverage` | `tests` (folder) | مغطّى | `tests/slice-01.offline.test.ts` |
| wave7 | `tests/tools/fixtures/ci-line/ci.yml` | لا حارس يغطّيه | — | بلا حارس | `tests/tools/ci-line-parity.test.ts` |
| wave7 | `tests/tools/fixtures/i18n-pass2/crm.html` | `wasl-a11y-audit` | `.html` (extension) | مغطّى | `tests/slice-01.offline.test.ts` |
| wave7 | `tests/tools/fixtures/i18n-pass2/inbox.html` | `wasl-a11y-audit` | `.html` (extension) | مغطّى | `tests/slice-01.offline.test.ts` |
| wave7 | `tests/tools/fixtures/i18n-pass2/tickets.html` | `wasl-a11y-audit` | `.html` (extension) | مغطّى | `tests/slice-01.offline.test.ts` |
| wave7 | `tests/tools/fixtures/monitor-check/config-invalid-severity.json` | لا حارس يغطّيه | — | بلا حارس | `tests/tools/wasl-monitor-check.test.ts` |
| wave7 | `tests/tools/fixtures/monitor-check/config.json` | لا حارس يغطّيه | — | بلا حارس | `tests/tools/wasl-monitor-check.test.ts` |
| wave7 | `tests/tools/fixtures/monitor-check/corrupt.jsonl` | لا حارس يغطّيه | — | بلا حارس | `tests/slice-01.offline.test.ts` |
| wave7 | `tests/tools/fixtures/monitor-check/critical.jsonl` | لا حارس يغطّيه | — | بلا حارس | `tests/slice-01.offline.test.ts` |
| wave7 | `tests/tools/fixtures/monitor-check/normal.jsonl` | لا حارس يغطّيه | — | بلا حارس | `tests/slice-01.offline.test.ts` |
| wave7 | `tests/tools/fixtures/monitor-check/sensitive.jsonl` | لا حارس يغطّيه | — | بلا حارس | `tests/slice-01.offline.test.ts` |
| wave7 | `tests/tools/fixtures/monitor-check/unknown.jsonl` | لا حارس يغطّيه | — | بلا حارس | `tests/slice-01.offline.test.ts` |
| wave7 | `tests/tools/fixtures/monitor-check/warning.jsonl` | لا حارس يغطّيه | — | بلا حارس | `tests/slice-01.offline.test.ts` |
| wave7 | `tests/tools/guard-registry.test.ts` | `measure-coverage` | `tests` (folder) | مغطّى | `tests/slice-01.offline.test.ts` |
| wave7 | `tests/tools/license-inventory.test.ts` | `measure-coverage` | `tests` (folder) | مغطّى | `tests/slice-01.offline.test.ts` |
| wave7 | `tests/tools/oncall-table-check.test.ts` | `measure-coverage` | `tests` (folder) | مغطّى | `tests/slice-01.offline.test.ts` |
| wave7 | `tests/tools/owner-decision-keys.test.ts` | `measure-coverage` | `tests` (folder) | مغطّى | `tests/slice-01.offline.test.ts` |
| wave7 | `tests/tools/secret-vault.test.ts` | `measure-coverage` | `tests` (folder) | مغطّى | `tests/slice-01.offline.test.ts` |
| wave7 | `tests/tools/wasl-monitor-check.test.ts` | `measure-coverage` | `tests` (folder) | مغطّى | `tests/slice-01.offline.test.ts` |
| wave7 | `tests/ui/wave7-a11y.test.ts` | `measure-coverage` | `tests` (folder) | مغطّى | `tests/slice-01.offline.test.ts` |
| wave7 | `tools/guard-registry.ts` | `guard-registry` | `tools` (folder) | مغطّى | `tests/tools/guard-registry.test.ts` |
| wave7 | `tools/oncall-table-check.ts` | `guard-registry` | `tools` (folder) | مغطّى | `tests/tools/oncall-table-check.test.ts` |
| wave7 | `tools/owner-decision-keys.ts` | `guard-registry` | `tools` (folder) | مغطّى | `tests/tools/owner-decision-keys.test.ts` |
| wave7 | `tools/secret-vault.ts` | `guard-registry` | `tools` (folder) | مغطّى | `tests/tools/ci-guards-parity.test.ts` |
| wave7 | `tools/wasl-monitor-check.ts` | `guard-registry` | `tools` (folder) | مغطّى | `tests/tools/wasl-monitor-check.test.ts` |
| wave7 | `tools/wave7-license-inventory.ts` | `guard-registry` | `tools` (folder) | مغطّى | `tests/tools/license-inventory.test.ts` |
| wave8 | `CURRENT-STATE.md` | `wasl-run` | `CURRENT-STATE.md` (file) | مغطّى | `tests/tools/published-numbers.test.ts` |
| wave8 | `DECISIONS.md` | `audit_docs` | `.md` (extension) | مغطّى | `tests/core-integrity.test.ts` |
| wave8 | `STATUS.md` | `audit_docs` | `.md` (extension) | مغطّى | `tests/tools/shadow-numbers.test.ts` |
| wave8 | `docs/CHATGPT-REVIEW-LOG.md` | `guard-registry` | `docs` (folder) | مغطّى | `tests/tools/i18n.test.ts` |
| wave8 | `docs/GPT-REVIEW-062-REQUEST.md` | `guard-registry` | `docs` (folder) | مغطّى | `tests/tools/i18n.test.ts` |
| wave8 | `docs/HANDOFF.md` | `guard-registry` | `docs` (folder) | مغطّى | `tests/tools/i18n.test.ts` |
| wave8 | `docs/OWNER-DECISIONS-WAVE2.md` | `guard-registry` | `docs` (folder) | مغطّى | `tests/tools/i18n.test.ts` |
| wave8 | `docs/TEST-MATRIX.md` | `guard-registry` | `docs` (folder) | مغطّى | `tests/tools/published-numbers.test.ts` |
| wave8 | `docs/api/openapi.yaml` | `api-spec-drift` | `docs/api/openapi.yaml` (file) | مغطّى | `tests/server/wave5-error-envelope.test.ts` |
| wave8 | `docs/hosting-pilot-package/deploy-runbook.md` | `guard-registry` | `docs` (folder) | مغطّى | `tests/tools/i18n.test.ts` |
| wave8 | `docs/operations/ON-CALL-RUNBOOK-v2.md` | `oncall-table-check` | `docs/operations/ON-CALL-RUNBOOK-v2.md` (file) | مغطّى | `tests/tools/oncall-table-check.test.ts` |
| wave8 | `docs/wave6/owner-decision-pack/OWNER-DECISION-PACK.json` | `build-owner-decision-pack` | `docs/wave6/owner-decision-pack/OWNER-DECISION-PACK.json` (file) | مغطّى | `tests/tools/owner-decision-keys.test.ts` |
| wave8 | `docs/wave6/owner-decision-pack/OWNER-DECISION-PACK.md` | `build-owner-decision-pack` | `docs/wave6/owner-decision-pack/OWNER-DECISION-PACK.md` (file) | مغطّى | `tests/tools/i18n.test.ts` |
| wave8 | `docs/wave6/owner-decision-pack/SIGNATURE-SHEET.md` | `build-owner-decision-pack` | `docs/wave6/owner-decision-pack/SIGNATURE-SHEET.md` (file) | مغطّى | `tests/tools/i18n.test.ts` |
| wave8 | `docs/wave7/guards/GUARD-LEDGER.json` | `guard-registry` | `docs` (folder) | مغطّى | `tests/tools/ci-guards-parity.test.ts` |
| wave8 | `docs/wave7/guards/GUARD-LEDGER.md` | `guard-registry` | `docs` (folder) | مغطّى | `tests/tools/guard-registry.test.ts` |
| wave8 | `docs/wave8/atomicity/AUDIT-TRANSACTION.md` | `guard-registry` | `docs` (folder) | مغطّى | `tests/tools/i18n.test.ts` |
| wave8 | `docs/wave8/backup/RESTORE-DRILL.md` | `guard-registry` | `docs` (folder) | مغطّى | `tests/tools/i18n.test.ts` |
| wave8 | `docs/wave8/ci/CI-GUARDS.md` | `guard-registry` | `docs` (folder) | مغطّى | `tests/tools/i18n.test.ts` |
| wave8 | `docs/wave8/decisions/KEYS-IN-PACK.md` | `guard-registry` | `docs` (folder) | مغطّى | `tests/tools/i18n.test.ts` |
| wave8 | `docs/wave8/i18n/WIRING.md` | `guard-registry` | `docs` (folder) | مغطّى | `tests/tools/i18n.test.ts` |
| wave8 | `docs/wave8/openapi/EXPORT-BUNDLE.md` | `guard-registry` | `docs` (folder) | مغطّى | `tests/tools/i18n.test.ts` |
| wave8 | `docs/wave8/operations/REBUILD-SEAL.md` | `guard-registry` | `docs` (folder) | مغطّى | `tests/tools/i18n.test.ts` |
| wave8 | `docs/wave8/vault/Vault-Backup.md` | `guard-registry` | `docs` (folder) | مغطّى | `tests/tools/i18n.test.ts` |
| wave8 | `logs/2026-11-27-wave8-npm-test-group-integration.log` | لا حارس يغطّيه | — | بلا حارس | — |
| wave8 | `logs/2026-11-27-wave8-npm-test-group-recovery.log` | لا حارس يغطّيه | — | بلا حارس | — |
| wave8 | `logs/2026-11-27-wave8-npm-test-group-security.log` | لا حارس يغطّيه | — | بلا حارس | — |
| wave8 | `logs/2026-11-27-wave8-npm-test-group-unit.log` | لا حارس يغطّيه | — | بلا حارس | — |
| wave8 | `logs/2026-11-27-wave8-npm-test.log` | لا حارس يغطّيه | — | بلا حارس | — |
| wave8 | `package.json` | `asset-map` | `package.json` (file) | مغطّى | `tests/server/foundation-docker-hosting.test.ts` |
| wave8 | `proposed/.github/workflows/ci.yml` | لا حارس يغطّيه | — | بلا حارس | `tests/tools/ci-guards-parity.test.ts` |
| wave8 | `proposed/audit-in-the-same-transaction.patch` | لا حارس يغطّيه | — | بلا حارس | — |
| wave8 | `proposed/make-audit-patch.py` | لا حارس يغطّيه | — | بلا حارس | — |
| wave8 | `proposed/wire-i18n-into-ui.py` | لا حارس يغطّيه | — | بلا حارس | `tests/tools/i18n-wiring.test.ts` |
| wave8 | `server/api/server.ts` | `apply-error-language` | `server/api/server.ts` (file) | مغطّى | `tests/server/wave5-error-envelope.test.ts` |
| wave8 | `tests/server/foundation-backup.test.ts` | `measure-coverage` | `tests` (folder) | مغطّى | `tests/tools/restore-drill-source.test.ts` |
| wave8 | `tests/tools/atomicity-plan.test.ts` | `measure-coverage` | `tests` (folder) | مغطّى | `tests/slice-01.offline.test.ts` |
| wave8 | `tests/tools/audit-transaction-check.test.ts` | `measure-coverage` | `tests` (folder) | مغطّى | `tests/slice-01.offline.test.ts` |
| wave8 | `tests/tools/ci-guards-parity.test.ts` | `measure-coverage` | `tests` (folder) | مغطّى | `tests/slice-01.offline.test.ts` |
| wave8 | `tests/tools/db-backup-vault.test.ts` | `measure-coverage` | `tests` (folder) | مغطّى | `tests/slice-01.offline.test.ts` |
| wave8 | `tests/tools/db-rebuild-seal.test.ts` | `wasl-db-rebuild` | `tests/tools/db-rebuild-seal.test.ts` (file) | مغطّى | `tests/slice-01.offline.test.ts` |
| wave8 | `tests/tools/fixtures/audit-transaction/another-transaction.ts` | `measure-coverage` | `tests` (folder) | مغطّى | `tests/slice-01.offline.test.ts` |
| wave8 | `tests/tools/fixtures/audit-transaction/held-as-data.ts` | `measure-coverage` | `tests` (folder) | مغطّى | `tests/slice-01.offline.test.ts` |
| wave8 | `tests/tools/fixtures/audit-transaction/inside-the-transaction.ts` | `measure-coverage` | `tests` (folder) | مغطّى | `tests/slice-01.offline.test.ts` |
| wave8 | `tests/tools/fixtures/ci-line/ci.yml` | لا حارس يغطّيه | — | بلا حارس | `tests/tools/ci-line-parity.test.ts` |
| wave8 | `tests/tools/i18n-wiring.test.ts` | `measure-coverage` | `tests` (folder) | مغطّى | `tests/slice-01.offline.test.ts` |
| wave8 | `tests/tools/openapi-export-bundle.test.ts` | `measure-coverage` | `tests` (folder) | مغطّى | `tests/slice-01.offline.test.ts` |
| wave8 | `tests/tools/owner-decision-pack-keys.test.ts` | `measure-coverage` | `tests` (folder) | مغطّى | `tests/slice-01.offline.test.ts` |
| wave8 | `tests/tools/restore-drill-source.test.ts` | `measure-coverage` | `tests` (folder) | مغطّى | `tests/slice-01.offline.test.ts` |
| wave8 | `tools/audit-transaction-check.ts` | `guard-registry` | `tools` (folder) | مغطّى | `tests/tools/ci-guards-parity.test.ts` |
| wave8 | `tools/build-open-items.py` | `build-owner-decision-pack` | `tools/build-open-items.py` (file) | مغطّى | `tests/tools/owner-decision-pack.test.ts` |
| wave8 | `tools/build-owner-decision-pack.py` | `guard-registry` | `tools` (folder) | مغطّى | `tests/tools/owner-decision-pack.test.ts` |
| wave8 | `tools/wasl-db-backup.ts` | `guard-registry` | `tools` (folder) | مغطّى | `tests/tools/ci-guards-parity.test.ts` |
| wave8 | `tools/wasl-db-rebuild.ts` | `guard-registry` | `tools` (folder) | مغطّى | `tests/tools/db-rebuild-seal.test.ts` |

## الجدول

> الجدول كامل مُخرَج من الأداة: `node --experimental-strip-types tools/review-packet.ts --root /workspace/wasl-ai --wave wave7,wave8`.
> تحته الأرقام نفسها، ثم قائمة الملفات التي لا يقرأها أحد.

## الأرقام

| الرقم | القيمة | الأمر الذي أنتجها |
|---|---|---|
| صفوف السجلّ | 72 | `jq '.counts.rows' docs/wave7/guards/GUARD-LEDGER.json` |
| الحرّاس في السجلّ | 42 | `jq '.counts.guards' docs/wave7/guards/GUARD-LEDGER.json` |
| أدوات أخرى في السجلّ | 30 | `jq '.counts.tools' docs/wave7/guards/GUARD-LEDGER.json` |
| معاملات الموجة ٧ | 2 | `git log --format='%H %s' \| grep -c 'wave7'` |
| معاملات الموجة ٨ | 6 | `git log --format='%H %s' \| grep -c 'wave8'` |
| معاملات الموجة ٩ | 0 | `git log --format='%H %s' \| grep -c 'wave9'` |
| ملفات الموجة ٧ | 55 | `git diff --name-only 9106013^ b26b8f9 \| wc -l` |
| ملفات الموجة ٨ | 54 | `git diff --name-only 6d50358^ 8d3509d \| wc -l` |
| الملفات المتغيّرة في الجرد | 109 | الأداة: سطر «الملفات المتغيّرة» |
| المغطّاة بحارس | 90 | الأداة: سطر «المغطّاة» |
| بلا حارس | 19 | الأداة: سطر «بلا حارس» |
| لا يقرأها أحد | 7 | الأداة: قسم «الملفات التي لا يقرأها أحد» |
| ملفات الاختبار القرّاء | 134 | `find tests -name '*.test.ts' \| wc -l` |

## الملفات التي لا يقرأها أحد

- `logs/2026-11-27-wave8-npm-test.log`
- `logs/2026-11-27-wave8-npm-test-group-integration.log`
- `logs/2026-11-27-wave8-npm-test-group-recovery.log`
- `logs/2026-11-27-wave8-npm-test-group-security.log`
- `logs/2026-11-27-wave8-npm-test-group-unit.log`
- `proposed/audit-in-the-same-transaction.patch`
- `proposed/make-audit-patch.py`

- سجلّات التشغيل هي دليل القياس لا كود، وهي تقرأ بأمر سطر الأوامر لا بمسار مكتوب في المصدر.
- رقعة `proposed/audit-in-the-same-transaction.patch` ومولّدها `proposed/make-audit-patch.py` لا يقرأهما حارس ولا اختبار.
- هذا هو الثمن الحقيقي للبند `pf-24`: تسعة عشر ملفاً بلا حارس، وسبعة منها لا يقرأها أحد.

## الموجة التاسعة

- الموجة التاسعة لم تُودَع بعد في المستودع: `git log --format='%H %s' | grep -c 'wave9'` يعطي صفراً.
- مخرجات الموجة التاسعة تعيش خارج شجرة المستودع في مجلدات المساعدين.
- الأداة تقرؤها بخيار `--extra-dir` و`--extra-wave` فتعطي الجدول نفسه قبل الإيداع.
- قراءة مجلد الموجة التاسعة لا تكتب في المستودع ولا تعدّل أي معاملة.

## ما يحتاج قرار المالك

- هل تُعتمد قراءة السجلّات كسقف للتغطية؟ إن نعم، فالسجلّ يُقرأ ولا يُراجع.
- من يراجع الرقعة والمولّد في `proposed/`؟ لا حارس ولا اختبار يقرأهما اليوم.
- هل تُوسّع خريطة التغطية لتشمل الاختبارات في السجلّ نفسه؟ الأداة تفصلهما اليوم.
- أين يوضع هذا الجرد في المراجعة؟ البند `pf-24` ما زال مفتوحاً بلا دليل.
- الأداة تخرج بواحد على الشجرة المرصودة اليوم، فهل تُسجَّل كحارس معلّق مثل الخمسة المعلّقة أم كحارس أخضر؟
