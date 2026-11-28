# خطّ الـCI الذي يشغّل حرّاس المستودع — الموجة العاشرة

## ما هذا الملف

الخطّ المقترح: `proposed/.github/workflows/ci.yml`.
العقد: سجلّ الحرّاس `docs/wave7/guards/GUARD-LEDGER.json`.
الاختبار: `tests/tools/ci-guards-parity.test.ts` و`tests/tools/ci-line-parity.test.ts`.

الخطّ يشغّل كل حرس في السجلّ لا يحتاج قاعدة بيانات، ويتخطّى الباقي بأسباب معلنة داخل الخطّ نفسه.
الاختبار يقرأ السجلّ والخطّ معاً، ويفشل إن سقط حرس من أحدهما أو إن نُسي سبب تخطٍّ.

## الأرقام — كل رقم مع أمره

| الرقم | القيمة | الأمر |
|---|---:|---|
| صفوف السجلّ | 85 | `node --experimental-strip-types tools/guard-registry.ts --repo . --json` |
| حرّاس لها عقد رمز خروج | 55 | `node --experimental-strip-types tools/guard-registry.ts --repo . --json` |
| أدوات أخرى | 30 | `node --experimental-strip-types tools/guard-registry.ts --repo . --json` |
| تحتاج قاعدة بيانات حيّة | 13 | `node --experimental-strip-types tools/guard-registry.ts --repo . --json` |
| يشغّلها المُشغِّل بلا قاعدة بيانات | 44 | `node --experimental-strip-types tools/guard-registry.ts --repo . --json` |
| متخطّى في السجلّ | 41 | `node --experimental-strip-types tools/guard-registry.ts --repo . --json` |
| صفوف السجلّ الموجودة على القرص | 85 | `node --experimental-strip-types tools/guard-registry.ts --repo . --check` |
| خطوات تشغّل حارساً في الخطّ | 42 | `grep -cE '^        run: .*tools/' proposed/.github/workflows/ci.yml` |
| بيانات `SKIP` في الخطّ | 35 | `grep -cE '^      # SKIP ' proposed/.github/workflows/ci.yml` |
| بيانات `PENDING` في الخطّ | 8 | `grep -cE '^      # PENDING ' proposed/.github/workflows/ci.yml` |
| بيانات `GATED` في الخطّ | 7 | `grep -cE '^      # GATED ' proposed/.github/workflows/ci.yml` |
| أسباب التخطّي الخاطئة | 0 | `node --experimental-strip-types tools/ledger-skip-reason-check.ts --root .` |

## ما الذي أضافته الموجة العاشرة إلى الخطّ

سبعة حرّاس جديدة تعمل على كل push:

| الحارس | ما يثبته |
|---|---|
| `tools/ledger-skip-reason-check.ts` | سبب كل تخطٍّ في السجلّ مطابق لواقع الأداة اليوم |
| `tools/oncall-table-shape-check.ts` | شكل جدول المناوبة صحيح (والأسماء تبقى للمالك) |
| `tools/secret-vault-policy-check.ts` | سياسة خزنة الأسرار سليمة (والخزنة نفسها للمالك) |
| `tools/wasl-monitor-config-check.ts` | مخطّط المونيتور سليم (والسجلّ للمالك) |
| `tools/knowledge-arabic-check.ts` | قواعد التعريب معلنة في جدول واحد ولا ينحرف الكود عنها |
| `tools/rate-limit-check.ts` | كل سقفٍ لحدّ المعدّل له مصدر معلن ولا رقم سحري |
| `tools/csv-injection-check.ts` | تصدير التذاكر يُبطل كل ما يقرأه الجدول كصيغة |

## ما الذي تغيّر في السجلّ نفسه

| ما قبل | ما بعد | السبب |
|---|---|---|
| ٧٨ صفّاً · ٤٨ حارساً · ٣٥ قابلاً للتشغيل · ١٧ تحتاج قاعدة | ٨٥ صفّاً · ٥٥ حارساً · ٤٤ قابلاً للتشغيل · ١٣ تحتاج قاعدة | سبعة حرّاس جديدة + تصحيحُ كشف القاعدة |

**وتصحيحُ الكشف**: كان حارس السجلّ يظنّ أن `tools/guard-registry.ts` و`tools/make_handoff.py` و`tools/wasl-release-rehearse.ts` تحتاجان قاعدة بيانات أو الشبكة، لأنّها **تذكر** `pg_dump` و`git ls-remote` و`git push` في نصٍّ أو في بيانات ولا تنفّذها.
⇒ القاعدة صارت **أدقّ**: الدليل على أن الأداة تفتح شبكةً أو قاعدةً لا يُقبل إلا إذا كان الأمر **يُسلَّم إلى مُنفِّذ** ⇒ ⇒ ⇒ والذكر في نصٍّ ليس دليلاً.
⇒ والسبب صار أدقّ أيضاً: `يكتب في المستودع (وضع --check لا يكتب)` بدل `يكتب في المستودع`.

## أرقام المجموعات

أرقام المجموعات الأربع **لا تُكتب هنا باليد** ⇒ ⇒ ⇒ فهي تُقرأ من سجلّ القياس الرسمي بعد كل دمج:
`bash /workspace/wave2-measure.sh <base> <date>` ثم `grep -E "^# tests " logs/<base>-group-*.log`.
والنشر يقرأ الأرقام من السجلّ لا من هذا الملف ⇒ ⇒ ⇒ وهذا الملف يذكر **أرقام الخطّ والسجلّ** فقط.
