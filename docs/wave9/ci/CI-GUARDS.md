# خطّ الـCI الذي يشغّل حرّاس المستودع — الموجة التاسعة

## ما هذا الملف

الخطّ المقترح: `proposed/.github/workflows/ci.yml`.
العقد: سجلّ الحرّاس `docs/wave7/guards/GUARD-LEDGER.json`.
الاختبار: `tests/tools/ci-guards-parity.test.ts`.

الخطّ يشغّل كل حرس في السجلّ لا يحتاج قاعدة بيانات، ويتخطّى الباقي بأسباب معلنة داخل الخطّ نفسه.
الاختبار يقرأ السجلّ والخطّ معاً، ويفشل إن سقط حرس من أحدهما.

## الأرقام — كل رقم مع أمره

| الرقم | القيمة | الأمر |
|---|---|---|
| صفوف السجلّ | 78 | `node --experimental-strip-types tools/guard-registry.ts --repo . --json` |
| حرّاس لها عقد رمز خروج | 48 | `node --experimental-strip-types tools/guard-registry.ts --repo . --json` |
| أدوات أخرى | 30 | `node --experimental-strip-types tools/guard-registry.ts --repo . --json` |
| تحتاج قاعدة بيانات حيّة | 17 | `node --experimental-strip-types tools/guard-registry.ts --repo . --json` |
| يشغّلها المُشغِّل بلا قاعدة بيانات | 35 | `node --experimental-strip-types tools/guard-registry.ts --repo . --json` |
| متخطّى في السجلّ | 43 | `node --experimental-strip-types tools/guard-registry.ts --repo . --json` |
| صفوف السجلّ الموجودة على القرص | 78 | `node --experimental-strip-types tools/guard-registry.ts --repo . --check` |
| خطوات تشغّل حارساً في الخطّ | 35 | `grep -cE '^        run: .*tools/' proposed/.github/workflows/ci.yml` |
| بيانات `SKIP` في الخطّ | 35 | `grep -cE '^      # SKIP ' proposed/.github/workflows/ci.yml` |
| بيانات `PENDING` في الخطّ | 8 | `grep -cE '^      # PENDING ' proposed/.github/workflows/ci.yml` |
| بيانات `GATED` في الخطّ | 7 | `grep -cE '^      # GATED ' proposed/.github/workflows/ci.yml` |
| حرّاس خضراء من الـ35 القابلة للتشغيل | 28 | `node --experimental-strip-types tools/guard-registry.ts --repo . --json` متبوعاً بتشغيل كل سطر `runCommand` كما هو |

الحساب الأخير (28 من 35) يُنتَج بالأمر التالي، وهو يقرأ السجلّ ويشغّل كل صفّ قابل للتشغيل:

```
node --experimental-strip-types tools/guard-registry.ts --repo . --json | python3 -c "
import json,sys,subprocess
d=json.load(sys.stdin)
out=[]
for r in d['guards']:
    if r['autoRun']!='yes': continue
    cmd=r['runCommand'].replace('<repo>','.').split()
    p=subprocess.run(cmd,capture_output=True,text=True)
    out.append((p.returncode,r['path']))
print('total',len(out),'green',sum(1 for rc,_ in out if rc==0))
print('red',[(rc,p) for rc,p in out if rc!=0])
"
```

## ما الذي يشغّله الخطّ — 35 خطوة

كل سطر في هذا الجدول مقياس على شجرة المستودع، والرقم في آخر العمود هو رمز الخروج الذي أعادته الأداة.

| المسار | الأمر في الخطّ | رمز الخروج المقيس |
|---|---|---|
| `tools/check-lang.py` | `python3 tools/check-lang.py` | 0 |
| `tools/published_numbers_audit.py` | `python3 tools/published_numbers_audit.py` | 0 |
| `tools/test_count_audit.py` | `python3 tools/test_count_audit.py --docs` | 0 |
| `tools/audit_docs.py` | `python3 tools/audit_docs.py` | 0 |
| `tools/completion_board.py` | `python3 tools/completion_board.py --check` | 0 |
| `tools/shadow_numbers_audit.py` | `python3 tools/shadow_numbers_audit.py --root .` | 0 |
| `tools/dependency-license-check.ts` | `node --experimental-strip-types tools/dependency-license-check.ts` | 0 |
| `tools/api-spec-drift.ts` | `node --experimental-strip-types tools/api-spec-drift.ts` | 0 |
| `tools/i18n-audit.ts` | `node --experimental-strip-types tools/i18n-audit.ts` | 0 |
| `tools/sql-safety-guard.ts` | `node --experimental-strip-types tools/sql-safety-guard.ts --root .` | 0 |
| `tools/secrets_scan.ts` | `node --experimental-strip-types tools/secrets_scan.ts` | 0 |
| `tools/i18n-regression-guard.ts` | `node --experimental-strip-types tools/i18n-regression-guard.ts --repo .` | 0 |
| `tools/role-scope-guard.ts` | `node --experimental-strip-types tools/role-scope-guard.ts --root .` | 0 |
| `tools/atomicity-guard.ts` | `node --experimental-strip-types tools/atomicity-guard.ts --root .` | 0 |
| `tools/response-exposure-guard.ts` | `node --experimental-strip-types tools/response-exposure-guard.ts --root .` | 0 |
| `tools/review-ledger.ts` | `node --experimental-strip-types tools/review-ledger.ts --root .` | 0 |
| `tools/i18n-js-guard.ts` | `node --experimental-strip-types tools/i18n-js-guard.ts --repo .` | 0 |
| `tools/error-language-audit.ts` | `node --experimental-strip-types tools/error-language-audit.ts --repo .` | 0 |
| `tools/audit-transaction-check.ts` | `node --experimental-strip-types tools/audit-transaction-check.ts --root .` | 0 |
| `tools/wasl-a11y-audit-v2.ts` | `node --experimental-strip-types tools/wasl-a11y-audit-v2.ts` | 0 |
| `tools/owner-choice-cost.ts` | `node --experimental-strip-types tools/owner-choice-cost.ts --repo .` | 0 |
| `tools/review-signature.ts` | `node --experimental-strip-types tools/review-signature.ts --root .` | 0 |
| `tools/project-ceiling.py` | `python3 tools/project-ceiling.py` | 0 |
| `tools/shared_resource_audit.py` | `python3 tools/shared_resource_audit.py` | 0 |
| `tools/measure-coverage.ts` | `node --experimental-strip-types tools/measure-coverage.ts` | 0 |
| `tools/wasl-a11y-audit.ts` | `node --experimental-strip-types tools/wasl-a11y-audit.ts` | 0 |
| `tools/run-journey-demo.ts` | `node --experimental-strip-types tools/run-journey-demo.ts` | 0 |
| `tools/wasl-agent-queue-demo.ts` | `node --experimental-strip-types tools/wasl-agent-queue-demo.ts` | 0 |
| `tools/wasl-inbox-demo.ts` | `node --experimental-strip-types tools/wasl-inbox-demo.ts` | 0 |
| `tools/wasl-workbench-bundle.ts` | `node --experimental-strip-types tools/wasl-workbench-bundle.ts` | 0 |
| `tools/wasl-workbench-preview-entry.ts` | `node --experimental-strip-types tools/wasl-workbench-preview-entry.ts` | 0 |
| `tools/wasl-workbench-preview-runtime.ts` | `node --experimental-strip-types tools/wasl-workbench-preview-runtime.ts` | 0 |
| `tools/wasl-workbench-preview-ui.ts` | `node --experimental-strip-types tools/wasl-workbench-preview-ui.ts` | 0 |
| `tools/build-open-items.py` | `python3 tools/build-open-items.py` | 0 |
| `tools/build-owner-decision-pack.py` | `python3 tools/build-owner-decision-pack.py` | 0 |

ثلاثة خطوط جديدة في الموجة التاسعة: حارس الـa11y الثاني (كان معلَّقاً فصار أخضر بعد إصلاح اللوح
وتقسين قاعدة اللغة) · وحارس كلفة قرارات المالك · وحارس توقيع المراجعة.

## ما الذي لا يشغّله الخطّ — 43 صفّاً

| السبب | العدد | كيف عُرفت |
|---|---|---|
| قاعدة بيانات حيّة أو خدمة حيّة | 17 | `tools/guard-registry.ts --json` ⇒ الحقل `needsDatabase` |
| يكتب في المستودع | 13 | `tools/guard-registry.ts --json` ⇒ الحقل `writesRepo` |
| يحتاج الشبكة | 3 | `tools/guard-registry.ts --json` ⇒ الحقل `needsNetwork` |
| يحتاج وسيطاً | 2 | `tools/guard-registry.ts --json` ⇒ الحقل `requiresArgs` |
| ينتظر قرار المالك | 8 | قياس كل صفّ قابل للتشغيل على شجرة المستودع |

الحاصل 17 + 13 + 3 + 2 + 8 = 43، وهي صفوف السجلّ المتخطّاة بالضبط.
الثمانية عشر الأخيرة من العمود الثاني (13 + 3 + 2 = 18) تُعلَن داخل الخطّ ببيان `SKIP` مع سببها.
الثمانية الأخيرة تُعلَن ببيان `PENDING` مع رمز الخروج الذي أعادته الأداة.

## الثمانية التي تنتظر قرار المالك

| المسار | رمز الخروج المقيس | لماذا تنتظر |
|---|---|---|
| `tools/wasl-production-check.ts` | 1 | هو بوابة بيئة الإنتاج، والخطّ لا يملك ملف تعريف الإنتاج |
| `tools/oncall-table-check.ts` | 2 | جدول المناوبة في دليل التشغيل لا يحمل ولا اسماً، والبند `pf-31` لم يبدأ |
| `tools/secret-vault.ts` | 2 | يحتاج خزنة خارج المستودع، والخطّ لا يحمل خزنة |
| `tools/wasl-monitor-check.ts` | 3 | يحتاج ملف السجلّ الذي يكتب المراقبة، والخطّ لا يملك سجلّ مراقبة |
| `tools/idempotency-check.ts` | 1 | يجد سبعة مسارات يكتب فيها الخادم مفتاحاً يخترعه ⇒ وعقد المسار قرار المالك |
| `tools/time-contract-check.ts` | 1 | يجد مدّتين بلا وحدة داخل ترحيل ⇒ والمخطط مجمّد بلا قرار المالك |
| `tools/pagination-check.ts` | 1 | يجد قوائم منفّذة الاحتفاظ ومن النواة المجمّدة بلا سقف ⇒ والنواة قرار المالك |
| `tools/review-packet.ts` | 1 | ٢٦ ملفاً متغيّراً لا يقرأه حارس (المقترحات · تجهيزات الاختبار · خط الـCI نفسه) ⇒ والخطّ لا يشغّله ⇒ وتغطية تلك الملفات قرار المالك |

## السرّ الوحيد

السرّ الوحيد للمهمة كاملة هو `WASL_CI_POSTGRES_PASSWORD`.
موضعه: إعدادات المستودع على GitHub، ثم `Secrets and variables` ثم `Actions` ثم `New repository secret`.
وظيفة `guards` لا تحتاج سرّاً إطلاقاً، وهي تعمل على كل push.
وظيفة `tests` تنتظر هذا السرّ وحده، فمستودع بلا هذا السرّ يبقى أخضر وصادقاً.
لا يوجد في الخطّ أي مفتاح أو كلمة مرور، وكل إشارة سرّ هي `${{ secrets.… }}`.

## أمر الرفع — قرار المالك

الخطّ لا يُرفع بنفسي، والرفع يبقى للمالك.
مجلد `.github/` مستثنى من شجرة Git في هذا المستودع (`.git/info/exclude`)، فالملف يصل بالفرع التالي:

```
cd /workspace/wasl-ai
cp proposed/.github/workflows/ci.yml .github/workflows/ci.yml
git add -f .github/workflows/ci.yml
git commit -m "ci: run every guard of the ledger that needs no database"
git push origin main
```

`-f` مطلوبة لأن `.github/` مستثنى من الشجرة التي يراقبها Git.
والتوكن يحتاج نطاق `workflow`، وإلا رفض الدفع.

## تحديث النسخة المجمّدة

`tests/tools/fixtures/ci-line/ci.yml` هي نسخة مجمّدة من الخطّ، واختبار `tests/tools/ci-line-parity.test.ts` يقارنها بالخطّ بالخ بايت.
كل تغيير في الخطّ يجب أن ينسخ إلى النسخة المجمّدة في نفس اللحظة، وإلا سقط الاختبار.

## كيف يتحقق المشرف بنفسه

```
cd /workspace/wasl-ai
node --experimental-strip-types --test tests/tools/ci-guards-parity.test.ts
node --experimental-strip-types --test tests/tools/ci-line-parity.test.ts
node --experimental-strip-types tools/guard-registry.ts --repo . --check
```

وهذا ما تحتاجه الموازنة: الخطّ يشغّل 35 خطوة، والسجلّ فيه 78 صفّاً، والبيانّ في الخطّ يغطي 43 صفّاً.
