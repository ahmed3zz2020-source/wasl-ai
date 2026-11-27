# ربط جدول النصوص بالصفحات — الموجة الثامنة (w8-3)

> المهمة: أن تصل الصفحة المعروضة إلى جدول النصوص، فتصير الترجمة جدولاً حيّاً لا بيانات ميتة.
> كل رقم في هذا التقرير أخرجه أمر مكتوب جنبه، وكل ملاحظة تذكر الملف والسطر.
> المستودع `/workspace/wasl-ai` قُرئ فقط: لم يُعدَّل ولا أُضيف إليه `commit`.

## أولًا: الفجوة التي وجدتها

- الخادم يقرأ `server/ui/*.html` من القرص ويجيبه كما هو، نسخة بايت ببايت.
- السطر `server/api/server.ts:730` هو سطر الإجابة: `body: withoutLocalPasscode(content.toString('utf8'), …)` ⇒ لا يمرّ جسم الصفحة على `renderPage` أبداً.
- المُصيِّر نفسه موجود وشغّال: `src/i18n/index.ts:215` هو `renderPage`.
- مُصيِّر المتصفح موجود وشغّال: `server/ui/i18n-runtime.js:35` يقرأ الجدول من وسم الصفحة `<script id="wasl-i18n-table">`.
- سكربتات الصفحات الثلاثة تقرأ `globalThis.WASL_I18N`: `server/ui/inbox.js:27` و`server/ui/crm.js:29` و`server/ui/tickets.js:31`.
- النتيجة: الجدول في القرص وفي الذاكرة، ولا يصل إلى المتصفح ⇒ الترجمة بيانات ميتة.

| الدليل | الأمر | النتيجة |
|---|---|---|
| سطر الإجابة لا يمرّ على `renderPage` | `grep -n "withoutLocalPasscode(content.toString" server/api/server.ts` | `730: body: withoutLocalPasscode(…)` |
| عدد ملفات الواجهة في قائمة الخادم | `grep -c "^  '/ui/" server/api/server.ts` | 12 ملفاً، ولا واحد منها `i18n-runtime.js` |
| مكان المُصيِّر | `grep -n "export function renderPage" src/i18n/index.ts` | `215` |
| مكان قارئ الجدول في المتصفح | `grep -n "TABLE_ELEMENT =" server/ui/i18n-runtime.js` | `35` |
| عدد الخطّافات في الصفحات | `grep -c "data-i18n=" server/ui/*.html` | crm 7 · inbox 9 · tickets 27 · index 0 |

## ثانيًا: ما الذي بُني — مولّد الرقعة

- الملف المُسلَّم: `proposed/wire-i18n-into-ui.py`.
- يقرأ `server/api/server.ts` من `--repo` (الافتراضي `/workspace/wasl-ai`).
- يبني الفرق **من الملف نفسه**، لا من فرق مكتوب باليد ⇒ لا يفرّق بينه وبين الملف الذي هو رقعة له.
- `--check` يقرأ ويطبع فقط ولا يكتب بايتاً واحداً.
- `--apply` يكتب النسخة المرقّعة ويأخذ نسخة احتياطية `server.ts.bak` قبل الكتابة.
- يرفض برقم خروج 1 في ثلاثة حالات: الملف يحمل الرقعة من قبل، أو مرساة حركة مفقودة، أو النتيجة غير سليمة.
- يرفض برقم خروج 2 إذا الملف غير موجود.
- لا يفتح قاعدة بيانات ولا يمسّ الشبكة.

## ثالثًا: الحركات الثلاث في الرقعة

| الحركة | ما تفعله | العلامة التي يحملها الفرق |
|---|---|---|
| ① استيراد المُصيِّر والجدول | `server/api/server.ts` يصير يستورد `renderPage` و`STRINGS` | `import { DEFAULT_LOCALE, renderPage } from '../../src/i18n/index.ts';` |
| ② السماح ب.runtime في الملفات المخدومة | المتصفح يجلب `i18n-runtime.js` من الخادم نفسه | `'/ui/i18n-runtime.js': { file: 'i18n-runtime.js'` |
| ③ تمرير جسم الصفحة على `renderPage` | جسم الصفحة يمرّ على `renderPage` ثم تُحقن جدول النصوص داخلها | `injectStringTable(renderPage(served, STRINGS))` |

- الفرق يلمس **ملفًا واحدًا**: `server/api/server.ts`.
- الفرق **لا يلمس** ملفات HTML على القرص ⇒ حقن الجدول يحدث على جسم الإجابة في لحظة الردّ.
- الترتيب في الفرق: الحركة ① ثم ② ثم ③، والاختبار يتحقق من هذا الترتيب.

| الدليل | الأمر | النتيجة |
|---|---|---|
| الفرق يلمس ملفًا واحدًا | `python3 proposed/wire-i18n-into-ui.py --repo <scratch> --check` | `--- a/server/api/server.ts` سطر واحد |
| الرقعة تُطبَّق نظيفة | `git apply --check < diff` و`patch -p1 --dry-run < diff` | `GIT APPLY OK` و`PATCH OK` |
| الملف المرقّع سليم نحويًا | `node --experimental-strip-types --check <scratch>/server/api/server.ts` | رمز الخروج 0 |

## رابعًا: كيف يُثبت الاختبار أن الربط يعمل

- الملف المُسلَّم: `tests/tools/i18n-wiring.test.ts`.
- يعمل بلا خادم وبلا قاعدة بيانات وبلا شبكة.
- ينسخ `server/api/server.ts` إلى نسخة خردة في المجلد المؤقت، ويعالجها بالمولّد، ثم يطبّق الرقعة عليها.
- الاختبار ⑧ **يشغّل كود الرقعة نفسه**: يستخرج `withoutLocalPasscode` و`injectStringTable` من الملف المرقّع وينفّذهما على صفحات الواجهة الحقيقية.
- الترتيب المرقّع المُنفَّذ هو ترتيب المسار المرقّع: حذف كلمة المرور المحلية، ثم `renderPage`، ثم حقن الجدول.

| الرقم | الأمر | النتيجة |
|---|---|---|
| اختبارات ناجحة | `WASL_REPO_ROOT=/workspace/wasl-ai node --experimental-strip-types --test tests/tools/i18n-wiring.test.ts` | `# tests 10` · `# pass 10` · `# fail 0` |
| الفرق يذكر الملفات الثلاثة بالترتيب | الاختبار ③ | `src/i18n/index.ts` ثم `src/i18n/strings.ts` ثم `i18n-runtime.js` |
| الملف الناقص الحركة يُرفض | الاختبار ⑥ | `the patch refused: the anchor of the route of the files is not found` · رمز الخروج 1 · ولا بايت مكتوب |
| الملف يحمل الرقعة من قبل يُرفض | الاختبار ⑤ | `the patch refused: the file ALREADY holds the patch` · رمز الخروج 1 |

## خامسًا: لماذا لقطة `tests/tools/i18n.test.ts` لا تتغير

- لقطة الجولة الثانية هي صفحة اليوم بايت ببايت: `tests/tools/fixtures/i18n-pass2/`.
- الرقعة لا تلمس ملفات HTML ⇒ `renderPage` على الصفحة نفسها يعطي نفس البايت ⇒ اللقطة صالحة كما هي.
- **لا حاجة إلى لقطة جديدة**: لم أسلّم `proposed/tests/tools/fixtures/i18n-pass2/` لأن اللقطة القائمة هي الصحيحة بعد الرقعة.

| الدليل | الأمر | النتيجة |
|---|---|---|
| الصفحة المرقّعة = صفحة اليوم | الاختبار ⑨ | `renderPage(الصفحة)` = ملف اللقطة للصفحات الثلاث |
| إخراج `renderPage` على الصفحات | `node --experimental-strip-types -e "…"` (الأمر الكامل تحت جدول الأرقام) | inbox 10098 · crm 7754 · tickets 14525 حرفاً، مطابقة للّقطة |

## سادسًا: الأرقام المقيسة

| الرقم | الأمر | النتيجة |
|---|---|---|
| 177 مفتاحًا في جدول الصفحات، 5 مجموعات | `node --experimental-strip-types -e "import('/workspace/wasl-ai/src/i18n/strings.ts').then(m=>console.log(Object.keys(m.STRINGS).length, m.KEY_COUNT))"` | `5 177` |
| 170 مفتاحًا في جدول السكربتات | `node --experimental-strip-types tools/i18n-js-guard.ts --repo .` (سطر `TOTAL`) | `170 key(s) in the table` |
| 219 موقعًا عربيًّا و219 استدعاء `t(...)` | نفس الأمر | `219 Arabic site(s) examined · 219 call(s) · 0 finding(s)` |
| 45 خطّافًا في 7 صفحات، 0 مخالفة | `node --experimental-strip-types tools/i18n-regression-guard.ts --repo .` | `0 violation(s) · 0 failed probe(s) · 177 key(s) · 45 hook(s)` |
| حمولة الجدول داخل الصفحة | `node --experimental-strip-types -e "…"` (الأمر الكامل تحت الجدول) | 12840 حرفاً · 14977 بايت بترميز UTF-8 |
| نمو الصفحة المخدومة | نفس الأمر | 12947 حرفاً · 15084 بايت لكل صفحة من الصفحات الأربع |
| خريطة الأصول: عدد المسارات (على شجرة خردة مرقّعة) | `node --experimental-strip-types tools/asset-map.ts --root <scratch> --out <file>` | 52 قبل الرقعة · 53 بعدها (المسار الجديد `/ui/i18n-runtime.js`) |
| خريطة الأصول: الفجوات (نفس المقارنة) | نفس الأمر | 2 قبل الرقعة · 2 بعدها (فجوتان قديمان، بلا جديد) |
| ملفو الاختبار على القرص = ملفو `npm test` | `python3 tools/test_count_audit.py` | 126 على القرص · 126 في `npm test` |

الأمر الكامل الذي يخرج سطرَي «حمولة الجدول» و«نمو الصفحة»:

```bash
node --experimental-strip-types -e "(async()=>{const s=await import('/workspace/wasl-ai/src/i18n/strings.ts');const i=await import('/workspace/wasl-ai/src/i18n/index.ts');const fs=await import('node:fs');const p=JSON.stringify({locale:i.DEFAULT_LOCALE,strings:s.STRINGS}).replace(/</g,'<\\\\/');const nl=String.fromCharCode(10);console.log('groups',Object.keys(s.STRINGS).length,'| keys',s.KEY_COUNT,'| payload chars',p.length,'| payload utf8 bytes',Buffer.byteLength(p));for(const f of ['inbox.html','crm.html','tickets.html','index.html']){const src=fs.readFileSync('/workspace/wasl-ai/server/ui/'+f,'utf8');const r=i.renderPage(src,s.STRINGS);const b=r.replace(/<script src=/,()=>'<script id=\"wasl-i18n-table\" type=\"application/json\">'+p+'</script>'+nl+'<script src=\"/ui/i18n-runtime.js\"></script>'+nl+'<script src=');console.log(f.padEnd(12),'rendered',r.length,'| served',b.length,'| growth chars',b.length-r.length,'| growth utf8 bytes',Buffer.byteLength(b)-Buffer.byteLength(r));}})()"
```

## سابعًا: الثمن والحذر

- **الحجم**: كل صفحة تُخدَم تكبر 15084 بايت (جدول النصوص كاملًا بداخلها).
- **البديل**: تقديم الجدول في ملف منفصل `/ui/i18n-table.json` وتحميله بطلب من المتصفح ⇒ لكن `server/ui/i18n-runtime.js` لا يطلب اليوم، بل يقرأ وسم الصفحة ⇒ القرار للمالك.
- **الأمان**: الجدول نص واجهة فقط، بلا بيانات مستأجرين ولا أسرار ⇒ الفحص `node --experimental-strip-types tools/secrets_scan.ts .` أعطى 0 إصابة على 504 ملفاً.
- **ترتيب الحجب**: `withoutLocalPasscode` يسبق `renderPage` ⇒ في ملف `staging` يبقى حقل كلمة المرور فارغًا كما هو اليوم.
- **تحقّقتُ من عدم التداخل**: حامل `data-i18n-attr` في الصفحات اثنان فقط (`aria-label` و`placeholder`) ⇒ لا حامل على حقل كلمة المرور ⇒ لا يعيد التصيير قيمة كلمة المرور بعد حذفها.

## ثامنًا: قرارات المالك

1. **تطبيق الرقعة**: `python3 proposed/wire-i18n-into-ui.py --repo /workspace/wasl-ai --apply` على `server/api/server.ts` (ملف المشرف، لم أعدّله).
2. **تسجيل ملف الاختبار**: `tests/tools/i18n-wiring.test.ts` يجب أن يدخل سكربت `test` ومجموعة `test:unit` في `package.json` (ممنوع عليّ تعديله).
3. **قرار الحجم**: إبقاء الجدول داخل الصفحة، أو نقله إلى ملف منفصل مع تعديل `server/ui/i18n-runtime.js` (ملف الموجة السادسة).
4. **قرار التفعيل**: هل يُخدَّم runtime للصفحات الآن أم بعد موافقة المالك على الحجم.
