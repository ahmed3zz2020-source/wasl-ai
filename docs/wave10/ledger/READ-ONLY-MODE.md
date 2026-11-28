# وضع القراءة لحرّاس «يكتب المستودع» — الموجة العاشرة

## ما هذا الملف

أداتان من حرّاس المستودع كانتا تكتبان على القرص كلما عملتا:

- `tools/build-open-items.py` ⇒ كانت تكتب ملفّين: `open-items.json` و`items-table.md`.
- `tools/review-ledger.ts` ⇒ كانت تكتب ورقة التوقيع كلما طلبها `--emit`.

لأنهما كانتا تكتبان ⇒ لم يكونا يصلحان ليعملا على كل `push`
⇒ فضُلّ تخطّيْهما.
النموذج موجود بالفعل في الموجة الثامنة: `tools/build-owner-decision-pack.py` أخذ وضع `--check`
⇒ يبني الحزمة ويطبعها ولا يكتب ملفاً واحداً
⇒ ويعمل على كل `push` اليوم.

هذه الموجة تعطي الوضع نفسه للحرّاس الأقرب:

- `tools/build-open-items.py --check` ⇒ يبني النتيجة كاملة في الذاكرة ويطبعها ولا يكتب شيئاً.
- `tools/review-ledger.ts --root <path> --check` ⇒ يقرأ الدفتر ويطبع الملخّص ولا يكتب شيئاً.

## القاعدة الحاكمة

الوضع الجديد لا يغيّر سلوك المستخدم:

- بلا `--check` ⇒ الأداة تتصرف كما كانت: تكتب ملفاتها.
- مع `--check` ⇒ النتيجة تُبنى كاملة وتُطبع
⇒ ولا يُكتب أي ملف
⇒ ولا يُنشأ حتى مجلد الإخراج.

ورمز الخروج لا يتغير في الحالتين:

| الأداة | الرمز | المعنى |
|---|---|---|
| `build-open-items.py` | 0 | اللوحة سليمة والتحليل يغطّيها |
| `build-open-items.py` | 1 | رفض: اللوحة انحرفت أو مفاتيح المالك رُفضت |
| `review-ledger.ts` | 0 | الدفتر سليم وكل دليل على القرص |
| `review-ledger.ts` | 1 | سطر واحد على الأقل يحمل نقصاً |
| `review-ledger.ts` | 2 | الدفتر لا يُقرأ أصلاً |

## الأرقام — كل رقم مع أمره

الأرقام أدناه مُخرَجة من الأدوات نفسها، والأمر مكتوب بجوار كل رقم.

| الرقم | القيمة | الأمر |
|---|---|---|
| بنود اللوحة المُنجَزة | 52 من 75 | `python3 tools/build-open-items.py --check` |
| نسبة اللوحة | 69.3% | `python3 tools/build-open-items.py --check` |
| البنود المفتوحة | 23 | `python3 tools/build-open-items.py --check` |
| بايتات الحمولة في وضع القراءة | 58600 | `python3 tools/build-open-items.py --check` |
| أسطر الجدول في وضع القراءة | 25 | `python3 tools/build-open-items.py --check` |
| رمز الخروج لوضع القراءة | 0 | `python3 tools/build-open-items.py --check` |
| سطور دفتر المراجعة | 79 | `node --experimental-strip-types tools/review-ledger.ts --root <repo> --check` |
| مجموعات دفتر المراجعة | 10 | `node --experimental-strip-types tools/review-ledger.ts --root <repo> --check` |
| الأدلة الناقصة | 0 | `node --experimental-strip-types tools/review-ledger.ts --root <repo> --check` |
| السطور بلا حكم | 79 | `node --experimental-strip-types tools/review-ledger.ts --root <repo> --check` |
| السطور بلا مراجع | 79 | `node --experimental-strip-types tools/review-ledger.ts --root <repo> --check` |
| رمز الخروج لوضع القراءة | 0 | `node --experimental-strip-types tools/review-ledger.ts --root <repo> --check` |
| أسطر ورقة التوقيع | 141 | `node --experimental-strip-types tools/review-ledger.ts --root <repo> --emit <file> --check` |
| اختبارات الملفين الجديدين | 12 | `node --experimental-strip-types --test tests/tools/open-items-check.test.ts` و`node --experimental-strip-types --test tests/tools/review-ledger-check.test.ts` |
| حرّاس السجلّ على القرص | 78 | `node --experimental-strip-types tools/guard-registry.ts --repo . --check` |

## ما الذي يثبته كل اختبار

`tests/tools/open-items-check.test.ts` يثبت خمسة أشياء:

1. ⭐⭐⭐ وضع القراءة يبني النتيجة ولا يكتب شيئاً: المجلد الافتراضي للإخراج لم يتغيّر (نفس الأسماء ونفس البصمات) ∧ وحالة `git status --porcelain` واحدة قبل وبعد ∧ ومجلد الإخراج لم يُنشأ أصلاً.
2. ⭐⭐⭐ وضع القراءة يطبع نفس الأرقام: كتلة الأرقام في وضع القراءة مطابقة بايتاً ببايت لكتلة الأرقام في وضع الكتابة ∧ والبايتات والأسطر التي يُعلنها وضع القراءة هي بايتات وأسطر الملفين في وضع الكتابة ⇒ فالنتيجة مبنية لا متجاهَلة.
3. ⭐⭐⭐ السلوك الافتراضي كما هو: الملفان يُكتبان ∧ والأرقام المطبوعة هي أرقام الحمولة ∧ وتشغيلان يعطيان نفس البايتات.
4. ⭐⭐⭐ رمز الخروج لا يتغير: صفر على اللوحة السليمة ∧ وواحد على لوحة منحرفة ∧ في الوضعين ∧ والرفض لا يكتب شيئاً.
5. ⭐⭐⭐ المستودع لم يتغير بايتاً واحداً: حالة `git` وبصمة اللوحة وبصمة عقد المفاتيح قبل وبعد.

`tests/tools/review-ledger-check.test.ts` يثبت خمسة أشياء:

1. ⭐⭐⭐ وضع القراءة يقرأ الدفتر ولا يكتب شيئاً: بصمة الدفتر واحدة قبل وبعد ∧ والورقة لا تُكتب حتى حين يطلبها `--emit` ∧ ومجلدها لا يُنشأ ∧ وحالة `git` واحدة قبل وبعد.
2. ⭐⭐⭐ وضع القراءة يبني النتيجة كاملة: تقرير وضع القراءة وتقرير وضع الكتابة نفس البايتات ∧ والأسطر التي يُعلنها هي أسطر ورقة وضع الكتابة.
3. ⭐⭐⭐ السلوك الافتراضي كما هو: الورقة تُكتب بلا `--check` ∧ وعمودا التوقيع يظلان فارغين.
4. ⭐⭐⭐ عقد رمز الخروج قائم: صفر على دفتر سليم ∧ وواحد على دليل ناقص ∧ واثنان على دفتر لا يُقرأ ∧ في الوضعين.
5. ⭐⭐⭐ المستودع لم يتغير بايتاً واحداً.

## الدليل على أن الاختبار ليس فارغاً

كسرتُ وضع القراءة في نسخة مؤقتة من الأداتين (نسخة تكتب في وضع القراءة) ⇒ فسقط الاختباران بالرسالة الصحيحة:

- `tests/tools/open-items-check.test.ts` ⇒ `the check mode created the folder of the output`.
- `tests/tools/review-ledger-check.test.ts` ⇒ `the check mode wrote the sheet of the signature`.

وكسرتُ البناء نفسه (وضع يطبع «لا شيء» بلا أن يبني النتيجة) ⇒ فسقط الاختباران بـ`the numbers of the run are not printed` و`the sheet carries no row of the ledger`.

## ما يحتاج المشرف

1. ⭐⭐⭐ تسجيل ملفي الاختبار في `package.json`: في `npm test` وفي `test:unit` (نفس موضع `tests/tools/review-ledger.test.ts` و`tests/tools/owner-decision-pack.test.ts`).
2. ⭐⭐⭐ حارس الموجة الرابعة (`tests/tools/test-suite-invariants.test.ts`) يشترط أن كل ملف اختبار على القرص مسجّل ⇒ فالتسجيل شرط لاختيار الاختبارات.
3. ⭐⭐⭐ سطرّ الـCI في `proposed/.github/workflows/ci.yml` ملف المشرف ⇒ وأنا لم ألمسه.
4. ⭐⭐⭐ سجلّ الحرّاس `docs/wave7/guards/GUARD-LEDGER.json` لم يتغيّر ⇒ والتحقّق نظيف: 78 حرساً على القرص.

## ما يحتاج قرار المالك

- ⭐⭐⭐ هل يدخل وضع القراءة للحرّاس إلى خطّ الـCI ليعمل على كل `push`؟ (القرار في الجدول الزمني للـCI وهو للمالك.)
- ⭐⭐⭐ وضع القراءة لا يغلق أي بند مفتوح ولا يغيّر أي رقم في اللوحة ⇒ فالبنود المفتوحة تبقى 23.

## حدود هذا التسليم

- ⭐⭐⭐ لا مساس بقاعدة البيانات ولا بالمخطط ولا بمسار `API` جديد ولا بالنشر.
- ⭐⭐⭐ لا تعديل لملفات منشورة (اللوحة · القرارات · مصفوفة الاختبارات · سجلّ المراجعات).
- ⭐⭐⭐ لا تعديل لملف `package.json` ولا لخطّ الـCI ولا للسجلّ ⇒ فهي للمشرف.
- ⭐⭐⭐ كل رقم في هذا الملف مُخرَج من أمر مكتوب في جدول الأرقام.
