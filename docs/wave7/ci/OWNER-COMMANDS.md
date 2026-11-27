# w7-2 — أوامر المالك بالترتيب: كيف يدخل خط الـCI إلى المستودع

> ⭐ **الفكرة في سطر**: ملفات `.github/` ليست في شجرة git (المجلد `github/` في `.git/info/exclude`) ⇒ ⇒ ⇒ والملفات على القرص وحدها ⇒ ⇒ ⇒ فالمالك هو الوحيد الذي يستطيع أن يضعها في الشجرة ويضغطها.
> ⛔ **أنا لا أقدر أن أدفع**: لا `commit` ولا `push` ولا `git add` — ولا أُمدّ يداً إلى توكن.

## 0 · الحالة الآن (أوامر قراءة فقط)

```bash
cd /workspace/wasl-ai
git log --oneline -1                 # ⇒ آخر commit في الشجرة
git ls-files .github                 # ⇒ لا شيء: المجلد ليس في الشجرة
grep -n "github" .git/info/exclude   # ⇒ السطر الذي يستثني المجلد
```

الحقيقة المرتبطة بهذه الأوامر:
- الملفات الأربعة أضافها commit `9688b2f` ⇒ ⇒ ⇒ وهي في التاريخ ⇒ ⇒ ⇒ فاسترجاعها ممكن بلا شبكة.
- commit `977071c` حذفها ⇒ ⇒ ⇒ والسبب في عنوانه نفسِه: التوكن لم يكن يحمل صلاحية `workflow` ⇒ ⇒ ⇒ فدفع ملفات workflow بتوكن بلا تلك الصلاحية مرفوض من GitHub.
- الفرع: `main` · والمصدر: `https://github.com/ahmed3zz2020-source/wasl-ai.git`.

## 1 · استرجاع الملفات الأربعة من التاريخ

```bash
git checkout 9688b2f -- .github/workflows
```

يُرجِع: `ci.yml` · `release-check.yml` · `scripts/compare-baseline.py` · `scripts/no-secret-check.py` ⇒ ⇒ ⇒ ويضعها في المؤشّر (index) أيضاً.

## 2 · نسخ الملف المقترح فوقها

```bash
cp proposed/.github/workflows/ci.yml .github/workflows/ci.yml
cp proposed/.github/workflows/release-check.yml .github/workflows/release-check.yml
cp proposed/.github/workflows/scripts/compare-baseline.py .github/workflows/scripts/compare-baseline.py
```

| الملف | المصدر | ملاحظة |
|---|---|---|
| `ci.yml` | `proposed/.github/workflows/ci.yml` | الخط الكامل: حرّاس المستودع + حرّاس الموجة السادسة |
| `release-check.yml` | `proposed/.github/workflows/release-check.yml` | بوّابة ما قبل الإصدار |
| `scripts/compare-baseline.py` | `proposed/.github/workflows/scripts/compare-baseline.py` | نسخة الموجة الرابعة (المقارنة ترفض سطراً ناقصاً في السجل) |
| `scripts/no-secret-check.py` | يبقى كما استُرجع | هو نفس الملف على القرص بايت ببايت ⇒ ⇒ ⇒ فلا داعي لنسخه |

## 3 · الفحص قبل التسجيل

```bash
python3 -m py_compile .github/workflows/scripts/compare-baseline.py .github/workflows/scripts/no-secret-check.py
python3 .github/workflows/scripts/no-secret-check.py
git diff --stat
```

- السطر الأول ⇒ ⇒ ⇒ لا خطأ نحوي في السكربتين ⇒ ⇒ ⇒ فالمقارنة تعمل في runner.
- السطر الثاني ⇒ ⇒ ⇒ يجب أن يطبع `NO SECRET CHECK OK` ⇒ ⇒ ⇒ فليس في الـworkflow سرّ مكتوب بخط اليد.
- السطر الثالث ⇒ ⇒ ⇒ يوريك ما الذي تغيّر بالضبط قبل أن تدخل أي commit.

## 4 · التسجيل ⛔ (`-f` إجباري)

```bash
git add -f .github/workflows/ci.yml \
           .github/workflows/release-check.yml \
           .github/workflows/scripts/compare-baseline.py \
           .github/workflows/scripts/no-secret-check.py
```

⚠️ **بدون `-f` يرفض git**: المجلد `github/` في `.git/info/exclude` ⇒ ⇒ ⇒ فيرفض git المسارات ويطلب `-f` في التلميح ⇒ ⇒ ⇒ وهذا هو سبب أن الملفات ليست في الشجرة اليوم.

## 5 · الـcommit

```bash
git commit -m "ci(wave7): the line that gathers the guards of the repository and the guards of wave 6"
```

## 6 · الـpush ⛔ (يحتاج صلاحية `workflow`)

```bash
# القيمة تأتي من خزانة أسرار المالك ⇒ لا تُكتب في أي ملف ولا في سطر الـworkflow
: "${GITHUB_TOKEN:?the token of the owner must be in the environment}"
git remote set-url origin "https://x-access-token:${GITHUB_TOKEN}@github.com/ahmed3zz2020-source/wasl-ai.git"
git push origin main
git remote set-url origin "https://github.com/ahmed3zz2020-source/wasl-ai.git"
```

⚠️ **الصلاحية**: التوكن الذي يدفع ملفات workflow **يحتاج صلاحية `workflow`** ⇒ ⇒ ⇒ وبدونها يرفض GitHub الدفع ⇒ ⇒ ⇒ وتبقى الملفات خارج الشجرة ⇒ ⇒ ⇒ وهذا بالضبط ما حدث في commit `977071c`.
⚠️ **الأمان**: قيمة التوكن تُقرأ من متغيّر بيئة ولا تُكتب في أي ملف ⇒ ⇒ ⇒ والرجوع إلى الرابط الأصلي بعد الدفع يمنع بقاء القيمة في `.git/config`.
⛔ **الدفع خارج قدرتي**: لم أضغط ولا سأضغط.

## 7 · السرّ في إعدادات المستودع (لا في أي ملف)

| الاسم | أين | ما يفعله |
|---|---|---|
| `WASL_CI_POSTGRES_PASSWORD` | Settings ← Secrets and variables ← Actions | يُفعّل مهمة `tests` ⇒ ⇒ ⇒ وبدونه تعمل `guards` وتُخطّى `tests` ⇒ ⇒ ⇒ فالخط أخضر صادق |

⛔ القيمة نفسها لا تُكتب في أي ملف ولا في سطر الـworkflow: المرجع فقط (`secrets.WASL_CI_POSTGRES_PASSWORD`).

## 8 · بعد الجولة المنشورة القادمة

عدّاد الاختبارات يتغيّر مع كل ملف اختبار يُضاف ⇒ ⇒ ⇒ فالسجل المنشور يتغيّر ⇒ ⇒ ⇒ و`BASELINE_LOG` يجب أن يشير إلى سجل الجولة المنشورة الجديدة ⇒ ⇒ ⇒ **والرقم لا يُكتب بيد** — المسار فقط.

```bash
# داخل .github/workflows/ci.yml — سطر واحد يتغيّر، لا غير
#   BASELINE_LOG: logs/<the log of the round that is published>.log
```

## 9 · تحقّق بعد الدفع

- في تبويب Actions: مهمة `guards` خضراء ⇒ ⇒ ⇒ والـ26 خطوة عملت.
- إن كان السرّ موجوداً ⇒ ⇒ ⇒ تعمل مهمة `tests` ⇒ ⇒ ⇒ وتُقارن الجولة الحيّة بالسجل المنشور.
- إن رفض GitHub الدفع ⇒ ⇒ ⇒ فالمشكلة في صلاحية التوكن لا في الملفات ⇒ ⇒ ⇒ جرّب `workflow` وكرّر الخطوة 6.
