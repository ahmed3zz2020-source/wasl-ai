# CI-PARITY — تدقيق خط الدمج (الموجة الرابعة · `pf-23`)

> ⭐ **النطاق**: `ci.yml.wave3` (٢ job · ٢٣ خطوة) + `release-check.yml` (١ job · ٨ خطوات) ⇒ **٣١ خطوة** فُحصت واحدة واحدة.
> ⭐ **الحكم**: خط الدمج **لا يعمل** اليوم ⇒ سبعة عيوب ⇒ ثلاثة منها تكسر الخطّ على شجرة نظيفة.
> ⭐ **الملف المصحَّح**: `ci.yml` (٢٥ خطوة) · `release-check.yml` (٨ خطوات) · `compare-baseline.py`.

---

## ١ · الحكم المختصر

| # | السؤال | الجواب |
|:-:|---|---|
| ١ | هل ملف خط الدمج داخل شجرة Git؟ | ⛔ **لا** — `.github/` مستبعد محلياً و`git ls-files .github/` يعطي **صفراً** |
| ٢ | هل كل أداة مشار إليها موجودة على القرص؟ | ✅ **نعم** — كل الأدوات موجودة داخل `tools/` ومتبَّعة في Git |
| ٣ | هل `BASELINE_LOG` يشير إلى سجل موجود؟ | ✅ **نعم** — `logs/2026-11-26-wave2-npm-test.log` موجود ومتبَّع (`git ls-files logs/` ⇒ ٤٤ ملفاً) |
| ٤ | هل رقم السجل صحيح؟ | ⚠️ **نعم للرقم المنشور (١١٠٩)** — لكن ❌ **لا لِما سيقيسه CI** ⇒ انظر العيب `D4` |
| ٥ | هل الحُرّاس الستة في خط الدمج؟ | ⛔ **خمسة من ستة** ⇒ `audit_docs` بلا خطوة ⇒ العيب `D3` |
| ٦ | هل فشل الحارس يوقف الخط؟ | ✅ **نعم** ⇒ `continue-on-error` **غير موجود** في أي خطوة (`grep -rn "continue-on-error" .github/workflows/` ⇒ بلا نتيجة) |

---

## ٢ · جدول خط الدمج `ci.yml` — كل خطوة

> ⭐ **عمود «يوقف الخط؟»**: `نعم` = رمز الخروج غير الصفر يوقف الـ job (وهو سلوك GitHub Actions الافتراضي لأن `run:` يمرّ بـ `bash -e`).
> ⭐ **عمود «الأداة»**: `موجودة` = الملف موجود **ومتبَّع** في Git ⇒ يعمل على نسخ Actions نظيفة.

### الـ job `guards` — ١٤ خطوة في الملف المستلم ⇒ ١٥ في الملف المصحَّح

| # | الخطوة | الأمر | الأداة المستدعاة | موجودة؟ | يوقف الخط؟ | الحكم |
|:-:|---|---|---|:-:|:-:|---|
| ١ | the repository | `actions/checkout@v4` | — | — | — | ⛔ **عيب `D2`** ⇒ `fetch-depth: 1` ⇒ يكسر الفحوص التي تقرأ التاريخ |
| ٢ | python | `actions/setup-python@v5` | — | — | — | ✅ سليم |
| ٣ | Node 22 | `actions/setup-node@v4` | — | — | — | ✅ سليم (`cache: npm` يحتاج `package-lock.json` ⇒ موجود) |
| ٤ | the dependencies | `npm ci` | npm | — | نعم | ✅ سليم (`npm ci --dry-run` ⇒ نجح) |
| ٥ | no secret written | `python3 .github/workflows/scripts/no-secret-check.py` | `no-secret-check.py` | موجودة | نعم | ⚠️ **عيب `D6`** ⇒ يعيد ٠ إن غاب المجلد |
| ٦ | the secret of the database |shell | — | — | — | ✅ سليم (يخرج `present=true/false` فقط) |
| ٧ | the language guard | `python3 tools/check-lang.py` | `check-lang.py` | موجودة | نعم | ✅ سليم (٢١٠ ملف `.md` ⇒ خرج ٠) |
| ٨ | the published numbers | `python3 tools/published_numbers_audit.py` | `published_numbers_audit.py` | موجودة | نعم | ✅ سليم (١١٠٩ / ١١٠٨ / ٠ / ١ ⇒ خرج ٠) |
| ٩ | the count of the tests | `python3 tools/test_count_audit.py --docs` | `test_count_audit.py` | موجودة | نعم | ✅ سليم (خرج ٠) |
| ١٠ | the board of the completion | `python3 tools/completion_board.py --check` | `completion_board.py` | موجودة | نعم | ⛔ **عيب `D2`** ⇒ في نسخة GitHub (بعمق ١) يخرج **١** |
| ١١ | the shadow numbers | `python3 tools/shadow_numbers_audit.py` | `shadow_numbers_audit.py` | موجودة | نعم | ✅ سليم (خرج ٠) |
| ١٢ | the licences of the dependencies | `node --experimental-strip-types tools/dependency-license-check.ts` | `dependency-license-check.ts` | موجودة | نعم | ✅ سليم **بعد** `npm ci` ⇒ الترخيص يُقرأ من الحزمة المثبَّتة |
| ١٣ | the documentation of the API | `node --experimental-strip-types tools/api-spec-drift.ts` | `api-spec-drift.ts` | موجودة | نعم | ✅ سليم (٥٢ مساراً في الكود = ٥٢ في المواصفة ⇒ خروج ٠) |
| ١٤ | the strings of the interface | `node --experimental-strip-types tools/i18n-audit.ts` | `i18n-audit.ts` | موجودة | نعم | ✅ سليم (١٣٦ مفتاحاً ⇒ خروج ٠) |
| ١٥ | **the documents** (جديد) | `python3 tools/audit_docs.py` | `audit_docs.py` | موجودة | نعم | ✅ **جديد** ⇒ يُغلق العيب `D3` (٠ عيب في ٤ وثائق ⇒ خروج ٠) |

### الـ job `tests` — ٩ خطوات في الملف المستلم ⇒ ١٠ في الملف المصحَّح

| # | الخطوة | الأمر | الأداة المستدعاة | موجودة؟ | يوقف الخط؟ | الحكم |
|:-:|---|---|---|:-:|:-:|---|
| ١ | the repository | `actions/checkout@v4` | — | — | — | ⛔ **عيب `D2`** ⇒ `d1b17ae` غير موجود ⇒ اختباران يسقطان |
| ٢ | Node 22 | `actions/setup-node@v4` | — | — | — | ✅ سليم |
| ٣ | the dependencies | `npm ci` | npm | — | نعم | ✅ سليم |
| ٤ | the browser of the UI drills | `npm install -g playwright@1.63.0` + `playwright install --with-deps chromium` | npm / playwright | موجودة | نعم | ✅ سليم ⇒ الإصدار **موجود** على npm (`npm view playwright@1.63.0 version` ⇒ `1.63.0`) |
| ٥ | the superuser URL | shell + `python3` | — | — | نعم | ✅ سليم (القيمة تُقنع بـ `::add-mask::` فقط) |
| ٦ | the local synthetic database | `npm run db:setup` | `wasl-db-setup.ts` | موجودة | نعم | ✅ سليم ⇒ يكتب `.local/pg-credentials.json` (مستبعد في `.gitignore`) |
| ٧ | the tests | `npm test 2>&1 \| tee …` | `package.json` ⇒ ٩٧ ملف اختبار | موجودة | نعم | ⚠️ **عيب `D2`** ⇒ `tests/core-integrity.test.ts` و`tests/slice-07.test.ts` يحتاجان التاريخ |
| ٨ | **the published baseline is there** (جديد) | shell ⇒ فحص `BASELINE_LOG` | — | — | نعم | ✅ **جديد** ⇒ يفرّق «السجل غائب» عن «الرقم انحرف» |
| ٩ | the comparison with the published baseline | `python3 .github/workflows/scripts/compare-baseline.py --live … --baseline …` | `compare-baseline.py` | موجودة | نعم | ⛔ **عيب `D5`** ⇒ أداة المقارنة كانت **عمياء** أمام سجل ناقص |
| ١٠ | the journey | `npm run e2e` | `wasl-e2e-journey.ts` | موجودة | نعم | ✅ سليم ⇒ يقرأ `.local/pg-credentials.json` من الخطوة ٦ ويشغّل الـ API بنفسه |

### `release-check.yml` — ٨ خطوات (بوابة الإصدار)

| # | الخطوة | الأداة | موجودة؟ | يوقف الخط؟ | الحكم |
|:-:|---|---|:-:|:-:|---|
| ١ | the repository | `actions/checkout@v4` | — | — | ⛔ **عيب `D2`** ⇒ نفس سبب الفشل |
| ٢ | python | — | — | — | ✅ سليم |
| ٣ | no secret written | `no-secret-check.py` | موجودة | نعم | ⚠️ **عيب `D6`** |
| ٤ | the language guard | `check-lang.py` | موجودة | نعم | ✅ سليم |
| ٥ | the published numbers | `published_numbers_audit.py` | موجودة | نعم | ✅ سليم |
| ٦ | the count of the tests | `test_count_audit.py` | موجودة | نعم | ✅ سليم |
| ٧ | the board of the completion | `completion_board.py` | موجودة | نعم | ⛔ **عيب `D2`** ⇒ بوابة الإصدار تُحمرّ أيضاً |
| ٨ | the summary of the gate | shell | — | — | ✅ سليم |

---

## ٣ · تحصيل الحُرّاس الستة

| الحارس | الأداة | خطوة في خط الدمج | تُفشل عند الخطأ؟ | الحالة على شجرة نظيفة |
|---|---|:-:|:-:|---|
| `check-lang` | `tools/check-lang.py` | ✅ نعم | ✅ نعم (`return 1 if total else 0`) | 🟢 خرج ٠ |
| `published_numbers_audit` | `tools/published_numbers_audit.py` | ✅ نعم | ✅ نعم (`return 1`) | 🟢 خرج ٠ |
| `test_count_audit` | `tools/test_count_audit.py --docs` | ✅ نعم | ✅ نعم (`return 1`) | 🟢 خرج ٠ |
| **`audit_docs`** | `tools/audit_docs.py` | ⛔ **لا** | ✅ نعم (`return 1`) | 🟢 خرج ٠ (لكن لم يكن محرساً) |
| `completion_board` | `tools/completion_board.py --check` | ✅ نعم | ✅ نعم (`return 1`) | 🟢 خرج ٠ في التاريخ الكامل · 🔴 خرج ١ في النسخة الضحلة |
| `shadow_numbers_audit` | `tools/shadow_numbers_audit.py` | ✅ نعم | ✅ نعم (`return 1`) | 🟢 خرج ٠ |

> ⭐ **النتيجة**: **٥ من ٦** حُرّاس كانت في خط الدمج ⇒ **السادس (`audit_docs`) بلا خطوة** ⇒ كان يمرّ دون أن يحرس شيئاً.
> ⭐ بعد الإصلاح: **٦ من ٦**، وكلها بلا `continue-on-error` ⇒ وكلها تُحمرّر الخط عند الفشل.

---

## ٤ · العيوب (٧)

| # | الشدّة | العيب | الدليل | الإصلاح |
|:-:|:-:|---|---|---|
| `D1` | ⛔ حرجة | `.github/` **ليس** في شجرة Git ⇒ خط الدمج غير موجود على GitHub أصلاً | `git ls-files .github/` ⇒ ٠ · `git ls-tree -r HEAD -- .github/` ⇒ فارغ · `.git/info/exclude` فيه `.github/` · الـ commit `977071c` حذف الملفات الأربعة بعد رفض الدفع | ⭐ **يحتاج المالك**: استرجاع الملفات + `commit` + `push` ⇒ الأوامر في `README.md` |
| `D2` | ⛔ حرجة | `actions/checkout@v4` عمقه الافتراضي **١** ⇒ ثلاثة أسطر تقرأ التاريخ تسقط | نسخة بعمق ١: `completion_board.py --check` ⇒ خرج **١** · `git cat-file -e d1b17ae` ⇒ خرج **١٢٨** · نسخة كاملة (٢٨٠ commit): خرج **٠** | `fetch-depth: 0` على كل خطوة `checkout` (خطّ الدمج وبوابة الإصدار) |
| `D3` | ⚠️ عالية | الحارس السادس `audit_docs` **بلا خطوة** | `grep -n audit_docs ci.yml.wave3` ⇒ بلا نتيجة · رسالة الـ commit `2e3878a` تذكره ضمن الستة | خطوة `python3 tools/audit_docs.py` في الـ job `guards` |
| `D4` | ⚠️ عالية | `BASELINE_LOG` يشير إلى سجل الموجة الثانية (١١٠٩) بينما الـ HEAD أضاف **١١ ملف اختبار** ⇒ العدّ الجديد ≠ ١١٠٩ ⇒ المقارنة تفشل | `git show e9385cb:package.json` ⇒ ٨٦ ملفاً · `git show HEAD:package.json` ⇒ ٩٧ ملفاً | ⭐ **يحتاج المالك/المشرف**: نشر سجل الموجة الثالثة ثم تعديل `BASELINE_LOG` |
| `D5` | ⚠️ متوسطة | أداة المقارنة **تمرّ** أمام سجل أساس ناقص (بلا سطور ملخّص) ⇒ خروج **٠** بلا مقارنة | `compare-baseline.py:49` الشرط `base[key] is not None` ⇒ السطر الناقص يُتجاهل | الأداة الجديدة تُشترط فيها **كل** سطور الأساس الأربعة |
| `D6` | ⚠️ منخفضة | حارس الأسرار يعيد **٠** إن غاب `.github/workflows/` ⇒ حارس أعمى | `no-secret-check.py:110-112` | ⭐ يحتاج قراراً: يُعدَّل الحارس أو يُقبل (خارج نطاق هذه المهمة) |
| `D7` | ℹ️ معلومة | قياس الموجة الثالثة **توقّف** عند مجموعة الوحدة (خروج ١) ⇒ **لا يوجد** سجل موجة ثالثة | `cat /workspace/wave3-measure.stdout` ⇒ `test:unit ⇒ exit 1` · `ls logs/2026-11-27*` ⇒ لا سجل `npm-test` | ⭐ القياس يُعاد على الشجرة الحالية (`27c2487`) |

---

## ٥ · أداة المقارنة — الفحص المنطقي

> ⭐ **السؤال**: هل تقارن الخطأ الصحيح؟ ⇒ **نعم** (`tests` · `pass` · `fail` · `skipped` ⇒ وهي أرقام اللوحة المنشورة) ⇒ لكن بثغرة واحدة.

| الفحص | النتيجة |
|---|---|
| هل تقرأ السطر الصحيح من سجل `node --test`؟ | ✅ نعم ⇒ `# tests N` بصيغة سطر مستقل (`re.M` + `$`) |
| هل تأخذ آخر مطابقة؟ | ✅ نعم ⇒ `found[-1]` ⇒ الملف الكامل يحمل ملخّصاً واحداً |
| هل تفشل إذا كان السجل الحي بلا ملخّص؟ | ✅ نعم ⇒ `live[key] is None` ⇒ مشكلة |
| ⛔ هل تفشل إذا كان **سجل الأساس** بلا ملخّص؟ | ❌ **لا** ⇒ السطر الناقص يُتجاهل ⇒ لا مقارنة ⇒ خروج **٠** ⇒ حارس أعمى ⇒ **مُصلَح في الأداة الجديدة** |
| هل يفصل «السجل غائب» عن «الرقم انحرف»؟ | ❌ لا ⇒ رسالة واحدة ⇒ **أُضيفت خطوة `the published baseline is there` قبل المقارنة** |

---

## ٦ · الأوامر التي أنتجت الأرقام

```bash
# عدد الخطوات (٢٣ + ٨ = ٣١) — js-yaml على الملفين
node -e "const y=require('js-yaml'),f=require('fs');for(const p of ['ci.yml','release-check.yml']){const d=y.load(f.readFileSync(p,'utf8'));let n=0;for(const j of Object.values(d.jobs))n+=j.steps.length;console.log(p,n)}"

# الملفات داخل شجرة Git
git -C /workspace/wasl-ai ls-files .github/ | wc -l            # ⇒ 0
git -C /workspace/wasl-ai ls-tree -r --name-only HEAD -- .github/   # ⇒ فارغ
git -C /workspace/wasl-ai ls-files logs/ | wc -l                # ⇒ 44

# رقم السجل المشار إليه
grep -nE '^# (tests|pass|fail|skipped) [0-9]+$' /workspace/wasl-ai/logs/2026-11-26-wave2-npm-test.log
# ⇒ # tests 1109 · # pass 1108 · # fail 0 · # skipped 1

# فرق ملفات الاختبار بين الموجة الثانية والـ HEAD
git -C /workspace/wasl-ai show e9385cb:package.json | python3 -c "import json,sys;print(len(json.load(sys.stdin)['scripts']['test'].split()))"   # ⇒ 86
git -C /workspace/wasl-ai show HEAD:package.json    | python3 -c "import json,sys;print(len(json.load(sys.stdin)['scripts']['test'].split()))"   # ⇒ 97

# إثبات عيب العمق الضحل (النص البرمجي في المجلد)
bash /workspace/wave4/w4-5-ci-parity/verify-ci-parity.sh
# ⇒ shallow: 1 commit · board exit=1 · cat-file exit=128
# ⇒ full   : 280 commits · board exit=0 · cat-file exit=0
```

---

## ٧ · خلاصة

> ⭐ الخطّ كان **غير قابل للتشغيل**: ملفاته ليست في Git، وإن دخَلَتْ لكسر الحُرّاس والاختبارات على الشجرة النظيفة.
> ⭐ بعد الإصلاح: **٣١ خطوة** ⇒ **كل الأدوات موجودة** ⇒ **٦ من ٦ حُرّاس** ⇒ **لا `continue-on-error`** ⇒ **العمق ٠** ⇒ **السجل موجود ومُتحقَّق منه قبل المقارنة**.
> ⭐ الباقي على المالك: `D1` (الاسترجاع والـ push) و`D4` (نشر سجل الموجة الثالثة وتوجيه `BASELINE_LOG`).
