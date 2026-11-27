# التعريب — الجولة الثانية

> الجولة دي بتقفل آخر ٤١ نصّ عربي كان مكتوب في الصفحات.
> العربي اللي بيطلع من الواجهة ما يتغيّرش — وده مثبت بالبايت مش بالقول.

## أولًا: ما الذي عملته الجولة دي

- اتضاف ٤١ مفتاح جديد لجدول النصوص `src/i18n/strings.ts` (مفتاح لكل نصّ عربي متبقٍّ).
- الصفحات التلات `server/ui/inbox.html` و`server/ui/crm.html` و`server/ui/tickets.html` بقت قوالب: كل نصّ عربي بقى **علامة** (marker).
- اتعمل راسم صفحة في `src/i18n/index.ts` (`renderPage`) بيكتب نصّ الجدول مكان كل علامة.
- السيرفر `server/api/server.ts` بينادي الراسم لما يقدّم أي صفحة HTML.
- اتعدّل الاختبار `tests/tools/i18n.test.ts` وزادت أربع فحوص جديدة.
- اتحفظت صفحات اليوم في `tests/tools/fixtures/i18n-pass2/` — دي الشاهد اللي بيقارن بيه.

## ثانيًا: الأرقام قبل وبعد

الأرقام دي كلّها من **نفس الأداة** (`tools/i18n-audit.ts`) ومن **نفس تعريفها** — الأداة نفسها اتنسخت بالحرف في المرآة `verify/mirror/tools/i18n-audit.ts` عشان القياسين يكونوا بنفس الآلة.

### قبل

```bash
cd /workspace/wasl-ai && node --experimental-strip-types tools/i18n-audit.ts
```

```
  crm       server/ui/crm.html         7 of 54 remaining
  inbox     server/ui/inbox.html       9 of 67 remaining
  dashboard server/ui/index.html       0 of 0 remaining
  tickets   server/ui/tickets.html     25 of 84 remaining

TOTAL — 41 string(s) still hard-coded · 136 key(s) in the table · 0 key(s) without an English translation
```

### بعد

```bash
cd /workspace/wave4/w4-8-localisation && bash verify/make-mirror.sh
node --experimental-strip-types verify/mirror/tools/i18n-audit.ts --repo verify/mirror
```

```
  crm       server/ui/crm.html         0 of 47 remaining
  inbox     server/ui/inbox.html       0 of 58 remaining
  dashboard server/ui/index.html       0 of 0 remaining
  tickets   server/ui/tickets.html     0 of 59 remaining

TOTAL — 0 string(s) still hard-coded · 177 key(s) in the table · 0 key(s) without an English translation
```

- النصّ المتبقي راح من **٤١** لـ **٠**.
- عدّاد الصفحة (Arabic in page) نزل من ٦٧ لـ ٥٨ في صندوق الوارد، ومن ٥٤ لـ ٤٧ في ملفات العملاء، ومن ٨٤ لـ ٥٩ في التذاكر — لأن الـ ٤١ نصّ مبقاش في الملف خالص.
- مفاتيح الجدول: من **١٣٦** لـ **١٧٧** (الفرق ٤١، وهو نفس رقم النصّ المتبقي).
- مفتاح من غير ترجمة إنجليزية: **٠** ⇒ كود خروج الأداة **٠** (الأداة تفشل ب ١ بس لو لقى مفتاح من غير `en`).

### كم مفتاحاً أُضيف

| الشاشة | قبل | بعد | الفرق |
|---|---|---|---|
| `shared` | 26 | 26 | 0 |
| `inbox` | 32 | 41 | 9 |
| `tickets` | 35 | 60 | 25 |
| `crm` | 19 | 26 | 7 |
| `dashboard` | 24 | 24 | 0 |
| **المجموع** | **136** | **177** | **41** |

- الأرقام دي من: `node --experimental-strip-types -e "…Object.keys(STRINGS[screen]).length…"` على الجدولين قبل وبعد.
- الـ ٤١ نصّ الباقيين بيقابلوا **٤٥ علامة** في الصفحات: "ردود سريعة" في العنصر وفي `aria-label`، و"العنوان" و"الوصف" و"إلغاء" كل واحد في مكانين في صفحة التذاكر.
- الفرق بين ٤١ و ٤٥ مش خطأ: المفتاح الواحد بيتكتب في أكتر من مكان.

## ثالثًا: إزاي حافظنا على التطابق بالبايت

القاعدة اللي اتبنت عليها الجولة:

- الصفحة في القرص بقت **قالب**: كل نصّ عربي اتحول لمفتاح في نفس المكان بالظبط، من غير ما المسافات ولا علامات الترقيم تتحرك.
- الراسم `renderPage` بيكتب نصّ الجدول مكان المفتاح وبيشيل العلامة نفسها.
- النتيجة: الصفحة اللي السيرفر بيقدّمها = صفحة اليوم **حرفياً** (نفس عدد البايت ونفس القيم).

الدليل مش كلام — ده قياس:

```bash
cd /workspace/wave4/w4-8-localisation && node --experimental-strip-types verify/check.mjs
```

```
  ok   the audit finds no string that is written in a page and is not in the table
  ok   inbox.html — the page that the server renders is the page of today, byte for byte
  ok   inbox.html — the Arabic of the rendered page is the Arabic of the page of today
  ok   crm.html — the page that the server renders is the page of today, byte for byte
  ok   crm.html — the Arabic of the rendered page is the Arabic of the page of today
  ok   tickets.html — the page that the server renders is the page of today, byte for byte
  ok   tickets.html — the Arabic of the rendered page is the Arabic of the page of today
  ok   inbox.html — every marker points at a key that exists and carries it
  ok   crm.html — every marker points at a key that exists and carries it
  ok   tickets.html — every marker points at a key that exists and carries it
  ok   no key of the table is without a use
```

- وده كمان على **السيرفر الحقيقي** (من غير قاعدة بيانات، وبـ pool ما بيفتحش اتصال):

```bash
bash verify/make-server-tree.sh && node --experimental-strip-types verify/check-server.mjs
```

```
  ok   the server answers inbox.html with the page of today, byte for byte
  ok   the server answers crm.html with the page of today, byte for byte
  ok   the server answers tickets.html with the page of today, byte for byte
  ok   the server answers the console with the file of today
  ok   the profile of the outside still takes the fixture passcode away
```

- والاختبار نفسه (في نسخة خردة، من غير خادم ومن غير قاعدة بيانات):

```bash
bash verify/make-test-mirror.sh
node --experimental-strip-types --test verify/test-mirror/tests/tools/i18n.test.ts
```

```
# tests 15
# pass 15
# fail 0
```

- والوصولية ما زادتش حاجة: أداة الوصولية (v1) رجعت **٠** ملاحظة على صفحات HTML قبل وبعد، وv2 رجعت **٦** ملاحظات قبل وبعد بنفس الأسطر.

## رابعًا: الفحوص الأربعة الجديدة في الاختبار

- **كل نصّ عربي في الصفحة بقى مفتاح**: العدّاد بتاع الأداة بقى صفر في كل صفحة (`auditUi`).
- **كل مفتاح `ar` مطابق للصفحة بالبايت**: المقارنة بقت على **الصفحة بعد الرسم** مش على الملف — لأن النصّ بقى في الجدول.
- **مفيش نصّ عربي ثابت باقٍ**: كل نصّ عربي في الملفات التلات لازم يكون في الجدول، وكل علامة لازم تدل على مفتاح موجود.
- **مفيش مفتاح من غير استعمال**: كل مفتاح لازم يكون متعلّم في صفحته أو يكون نصّه مكتوب فيها.

## خامسًا: اللي محتاج قرار المالك

- **ترجمة إنجليزية حقيقية**: الـ `en` اللي اتكتب في الجولة دي ترجمة مساعدة — محتاجة مراجعة متحدث عربي أصلي قبل ما الواجهة تطلع بالإنجليزي.
- **اتجاه الصفحة**: الصفحة `dir="rtl"` اليوم. لو المالك قرار الإنجليزية، لازم الاتجاه يتقلب مع اللغة.
- **نصّ ملفات الجافاسكربت**: في `server/ui/*.js` نصوص عربية لسه برّه (الخط الرابع في خطة الترحيل) والأداة بتقرأ HTML بس.
- **مصدر الجدول**: لو المالك قرار غير، لازم قرار صريح بمين بيكتب الجدول (الآن هو `src/i18n/strings.ts` ومصدره الوحيد).
- **الأسطر الـ ١٦٤ الباقية**: هي في الجدول بس لسه مكتوبة في الصفحات. الجولة الجاية تربطها زي ما اتعمل في الـ ٤١.

## سادسًا: الأوامر اللي بتنتج كل رقم

| الرقم | الأمر |
|---|---|
| النصّ المتبقي قبل | `node --experimental-strip-types tools/i18n-audit.ts` |
| النصّ المتبقي بعد | `node --experimental-strip-types verify/mirror/tools/i18n-audit.ts --repo verify/mirror` |
| عدد المفاتيح | سطر `TOTAL` في ناتج الأداة |
| عدد العلامات | `node verify/apply-markers.mjs` |
| التطابق بالبايت | `node --experimental-strip-types verify/check.mjs` |
| السيرفر الحقيقي | `node --experimental-strip-types verify/check-server.mjs` |
| الاختبار | `node --experimental-strip-types --test verify/test-mirror/tests/tools/i18n.test.ts` |

## سابعًا: القيود

- الراسم بيفهم `<TAG ... data-i18n="key">` و`data-i18n-attr="name:key"` — أي علامة غير معروفة بتترك في الصفحة كما هي (الغلط يبان).
- نمط البحث عن العنصر بيقف عند أول `>` جوّه الوسوم — يعني سمة فيها `>` جوه نصها مش مدعومة (مفيش ولا واحدة في الصفحات التلات).
- نصّ الجدول بيتهرّب من HTML (`&` و`<` و`>` و`"`) — مفيش ولا قيمة في الجدول محتاجة هروب دلوقتي، والدليل إن المقارنة بالبايت نجحت.
- الصفحة اللي في القرص مش هي اللي المتصفح بياخدها — المتصفح بياخد الصفحة بعد الرسم. فتح الملف من القرص مباشرة بيوري المفاتيح (الغلط يبان).
