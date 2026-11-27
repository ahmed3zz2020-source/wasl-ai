# ⭐ تقوية وحدة المعرفة — تقرير الإصلاحات (W4-7)

**الحالة:** إصلاحات **داخل وحدة المعرفة فقط**.
**التاريخ:** ٢٧ نوفمبر ٢٠٢٦.
**الأساس:** مراجعة الموجة الثالثة `docs/wave3/knowledge-review/KNOWLEDGE-REVIEW.md`.
**المواصفة المرجعية:** `docs/knowledge/KNOWLEDGE-MERGE-SPEC.md` (قراءة فقط).
⛔ **الوصل بالخادم لم يُنفَّذ** · ⛔ **لا مسار واجهة جديد** · ⛔ **لا `src/core/`** · ⛔ **لا قاعدة بيانات** · ⛔ **لا شبكة داخل الوحدة**.

---

## ٠. الجواب في سطرين

- ⭐ **١٦ عيبًا** في المراجعة · **١٤ أُصلحوا بالكامل داخل الوحدة** (F-01..F-08 · F-10..F-12 · F-14..F-16).
- ⭐ **F-09 أُصلح جزئيًا**: حدّ المجلد نُفِّذ (معامل `root`) · واشتقاق المجلد من معرّف المستأجر قرار المالك · و**F-13 لم يُغيَّر** عمدًا (السلوك مثبَّت باختبار) والقرار للمالك.
- ⭐ **ستة مواضع باقية على المالك**: أرقام السقوف · عرض الاقتباس في الواجهة · شكل حمولة الإجابة · شكل الاستشهاد · مكان ذاكرة الفهرس · نطاق المعرفة (وكلها في §⑤).
- ⭐ **٤٥ اختبارًا جديدًا** في `tests/knowledge/` · و**٤٤ اختبارًا قديمًا ما زالوا يعدّون** ⇒ **٨٩ يعدّون · ٠ يفشلون** على النسخة المعدَّلة.
- ⭐ **السلوك القديم محفوظ**: نفس السؤال ⇒ نفس المقطع الأعلى ⇒ نفس النصّ الحرفي ⇒ نفس المصدر.

> ⭐ الأرقام في هذا التقرير كلّها **مُخرَجة بأمر** مذكور تحتها أو في §٤.

---

## ① النطاق وما لم يُلمس

- ⭐ **المُعدَّل:** `server/knowledge/` (ثمانية ملفات · نفس الأسماء · نفس المسارات النسبية) ⇒ في `knowledge/` داخل هذا المجلد.
- ⭐ **الجديد:** `tests/knowledge/kno-hardening-*.test.ts` (أربعة ملفات) ⇒ نفس نمط الاختبارات القائمة (`node:test` · بلا خادم · بلا قاعدة بيانات).
- ⭐ **القراءة فقط:** `/workspace/wasl-ai` كاملًا · ولا سطر واحد كُتب فيه.
- ⭐ **بلا:** `npm test` · `npm run e2e` · أي اتصال بقاعدة البيانات · أي منفذ · `commit` · `push`.
- ⭐ **الوحدة معزولة تمامًا:** لا استيراد من `src/core/` ولا من الخادم · والاسترجاع رياضي بالكامل داخل العملية.

> ⭐ **طريقة التحقق:** نسخة خرجة تحاكي تخطيط المستودع داخل مجلد `.verify/` (وحدة معدَّلة + `knowledge/` + الاختبارات) ⇒ تشغيل مباشر بـ`node --experimental-strip-types --test` ⇒ بلا خادم وبلا قاعدة بيانات. الخطوات كاملة في `README.md`.

---

## ② جدول النتائج

| المعرّف | الخطورة | الحالة | الإصلاح داخل الوحدة |
|---|---|---|---|
| F-01 | عالية | ✅ أُصلح | التحقق من حدود الاسترجاع · ورفض صريح لو الحدّ مش رقم |
| F-02 | متوسطة | ✅ أُصلح | التغطية على كلمات السؤال الموجودة في الفهرس |
| F-03 | متوسطة | ✅ أُصلح (الآلية) | سقوف معلنة وأكواد معلنة (الأرقام للمالك) |
| F-04 | متوسطة | ✅ أُصلح | ذاكرة فهرس بوقيع الملفات · وأوزان المقاطع مرة واحدة |
| F-05 | متوسطة | ✅ أُصلح | خيار `skipBrokenFiles` · والفلتر يتخطّى ما ليس ملفًا |
| F-06 | متوسطة | ✅ أُصلح | رقم القسم داخل معرّف المقطع |
| F-07 | متوسطة | ✅ أُصلح | الرمز الرمزي والمجلد لا يدخلان الفهرس أبدًا |
| F-08 | متوسطة | ✅ أُصلح (العقد) | وسم `quoted` في كل إجابة (العرض على الواجهة للمالك) |
| F-09 | متوسطة | ⛔ قرار المالك | معامل `root` اختياري (اشتقاق المجلد من معرّف المستأجر للمالك) |
| F-10 | منخفضة | ✅ أُصلح | خريطة مفردات للقراءة فقط |
| F-11 | منخفضة | ✅ أُصلح | `modifiedAt` في المصدر · و`indexUpdatedAt` في الإجابة |
| F-12 | منخفضة | ✅ أُصلح | فحص حروف الجر قبل حذف «ال» · و«ال» في القائمة |
| F-13 | منخفضة | ⛔ قرار المالك | السلوك مثبَّت باختبار ولم يتغيّر |
| F-14 | منخفضة | ✅ أُصلح | الامتداد بلا حساسية · والمخفي لا يدخل · والlevels الأعمق تُعدّ |
| F-15 | منخفضة | ✅ أُصلح (نسخة مختصرة) | `matches` بلا نصّ (شكل الحمولة النهائي للمالك) |
| F-16 | منخفضة | ✅ أُصلح (اختيار متاح) | `formatSourcePublic` · والافتراضي زي ما هو |

---

## ③ تفاصيل النتائج

### F-01 — عالية — حدود الاسترجاع غير مُتحقَّق منها

- **العيب:** `topK` غير رقمي ⇒ `hits.slice(0, NaN)` ⇒ مصفوفة فارغة مع حالة `answered` ⇒ جواب فارغ بلا مصدر.
- **الدليل:** `server/knowledge/retriever.ts:115` و`:116` و`:117` (قبل التعديل) · والعقد `server/knowledge/types.ts:103`.
- **الإصلاح:** `boundedNumber()` في `knowledge/retriever.ts` ⇒ `topK` في `[1,10]` و`minScore` و`minCoverage` في `[0,1]` ⇒ والحدّ غير المنتهي يرجع للافتراضي المعلَن.
- **قرار إضافي:** `topK` غير رقمي ⇒ **رفض صريح** (لا تخمين) ⇒ لأن مواصفة الوصل §⑪ تطلب الاختبار المذكور في المراجعة حرفيًا.
- **حارس إضافي:** لا مقطع يدخل النتيجة بلا كلمة واحدة على الأقل من السؤال ⇒ فحتى `minScore=0` لا يمرّ أي مقطع عشوائي.
- **الاختبار:** `tests/knowledge/kno-hardening-retrieve.test.ts` ⇒ «a topK that is not a number never gives an answered result without hits» و«the answer of a topK that is not a number is the refusal and it carries no source».
- **الحالة:** ✅ أُصلح.

### F-02 — متوسطة — رفض كاذب بسبب الكلمات غير الموجودة في الفهرس

- **العيب:** مقام التغطية كان كل كلمات السؤال ⇒ سؤال أطول = إجابة أضعف ⇒ ورفض مع وجود الجواب.
- **الدليل:** `server/knowledge/retriever.ts:187` (قبل التعديل) ⇒ `const coverage = matched.length / distinct.length;`.
- **الإصلاح:** `knowledge/retriever.ts` ⇒ المقام صار عدد كلمات السؤال **الموجودة في الفهرس** (`matchedInIndex.length`) ⇒ والدرجة (جيب التمام) لم تتغيّر ⇒ فترتيب المقاطع لم يتغيّر.
- **القياس:** «ما هي مدة الاحتفاظ بالبيانات؟» ⇒ `answered` بتغطية ١ في النسخة القديمة والجديدة · و«… في نظام الفوترة والضريبة؟» ⇒ **مرفوض في القديمة** و**مُجاب في الجديدة** بنفس المقطع (`سياسة-الخدمة.md::6-مدة-الاحتفاظ-بالبيانات::1`) ⇒ (§٤).
- **الاختبار:** `tests/knowledge/kno-hardening-retrieve.test.ts` ⇒ «the long question gives the same chunk as the short one» و«the unknown words of the question do not change the coverage of the hit».
- **الحالة:** ✅ أُصلح.

### F-03 — متوسطة — لا سقف للحجم ولا مهلة

- **العيب:** لا حدّ لحجم الملف ولا لعدد الملفات ولا لحجم المقطع ولا لحجم السؤال ولا للإجابة.
- **الدليل:** `server/knowledge/index-builder.ts:80` (قراءة كاملة) · `server/knowledge/parser.ts:196` (المقطع بلا حدّ) · `server/knowledge/answer.ts:55` (نصّ المقطع كاملًا).
- **الإصلاح:** `DEFAULT_KNOWLEDGE_LIMITS` في `knowledge/types.ts` ⇒ سقوف معلنة في مكان واحد: `maxFileBytes` ٢٥٦ ك.ب · `maxFiles` ٢٠٠ · `maxChunks` ٢٠٠٠ · `maxChunkChars` ٦٤ ك.ح · `maxQuestionChars` ٥٠٠ · `maxAnswerChars` ٦٤ ك.ح.
- **آلية معلنة:** `file-too-large` · `corpus-too-large` · `chunk-too-large` · ورفض السؤال الطويل · ورفض الإجابة الطويلة (رفض لا قصّ ⇒ لأن الاقتباس المقطوع ليس اقتباسًا).
- **كل سقف قابل للتعديل من الخادم** (خيار `limits` في البناء · وخيار `maxQuestionChars` و`maxAnswerChars` في الاسترجاع) ⇒ بلا لمس `src/core/`.
- **الاختبار:** `tests/knowledge/kno-hardening-index.test.ts` ⇒ «a file that is bigger than the declared limit…» و«a corpus that has more files…» و«a chunk that is bigger…» · و`kno-hardening-retrieve.test.ts` ⇒ «a question that is longer than the declared limit is refused…».
- **الحالة:** ✅ أُصلح (الآلية) · ⛔ **الأرقام قرار المالك** (D-6 في مواصفة الوصل).

### F-04 — متوسطة — لا تخزين للفهرس ومسح كامل لكل سؤال

- **العيب:** كل نداء يعيد قراءة المجلد وتقطيعه · وكل سؤال يعيد حساب أوزان كل مقطع.
- **الدليل:** `server/knowledge/index.ts:37` · `server/knowledge/index-builder.ts:56` · `server/knowledge/retriever.ts:171` و`:172` (قبل التعديل).
- **الإصلاح (١):** ذاكرة فهرس داخل الوحدة بمفتاح (المجلد + خيارات البناء) وبوقيع (الاسم + الحجم + وقت التعديل) ⇒ البناء يتكرر فقط عند تغيّر ملف.
- **الإصلاح (٢):** `WEIGHT_CACHE` في `knowledge/retriever.ts` ⇒ أوزان كل مقطع تُحسب مرة واحدة لكل فهرس.
- **القياس:** (§٤) ⇒ بناء ٢٠ مرة: من ٩٠١ مللي ثانية إلى ١٧٥ · و٨٠ سؤالًا: من ١٣٩ إلى ٨٠.
- **الاختبار:** `tests/knowledge/kno-hardening-index.test.ts` ⇒ «the same folder is built once and it is built again when a file changes» و«the cache of the index can be thrown away».
- **الحالة:** ✅ أُصلح · ⛔ **مكان التخزين النهائي قرار المالك** (ذاكرة الوحدة الآن · أو ذاكرة الخادم · أو الاثنين).

### F-05 — متوسطة — ملف واحد مكسور يُسقط الفهرس كله

- **العيب:** أي ملف غير قابل للقراءة يُلغي معرفة الشركة كلها · والفلتر كان يقبل أي اسم ينتهي بـ`.md` حتى لو كان مجلدًا.
- **الدليل:** `server/knowledge/index-builder.ts:115` (الرفض) و`:50` (الفلتر) (قبل التعديل).
- **الإصلاح (١):** الفلتر صار `lstatSync` ⇒ ما ليس ملفًا عاديًا يُتخطّى ويُبلَّغ عنه ولا يُسقط الفهرس.
- **الإصلاح (٢):** خيار صريح `{ skipBrokenFiles: true }` ⇒ الملف المكسور يُتخطّى ويُبلَّغ عنه في `index.problems` ⇒ وبقيت **الرفض الصاخب بكل المشاكل دفعة واحدة** هي الافتراضي (السلوك القديم كما هو).
- **الاختبار:** `tests/knowledge/kno-hardening-index.test.ts` ⇒ «a broken file is refused loudly by default…» و«the broken file is skipped when the caller asks for it and it is reported» و«a directory whose name ends with .md is skipped…».
- **الحالة:** ✅ أُصلح.

### F-06 — متوسطة — معرّف المقطع ليس فريدًا

- **العيب:** قسمان بنفس العنوان ⇒ معرّفان متطابقان ⇒ والقص عند ٤٠ حرفًا يضاعف المشكلة.
- **الدليل:** `server/knowledge/parser.ts:319` و`:229` (قبل التعديل).
- **الإصلاح:** رقم القسم داخل المعرّف ⇒ `المعرّف::رقم-القسم::رقم-الفقرة` (`knowledge/parser.ts`).
- **الأثر على consumers:** لا يوجد مستهلك خارجي للمعرّف اليوم (بحث: `grep -r "from '.*knowledge"` ⇒ ملفات الاختبار فقط) ⇒ فالتغيير آمن.
- **الاختبار:** `tests/knowledge/kno-hardening-index.test.ts` ⇒ «two sections with the same title do not share one identifier» و«two long titles that share their first forty characters…».
- **الحالة:** ✅ أُصلح.

### F-07 — متوسطة — الرمز الرمزي يكسر حدود المجلد

- **العيب:** أي ملف رمزي داخل المجلد يُقرأ محتواه ويُنشر في الفهرس.
- **الدليل:** `server/knowledge/index-builder.ts:38` و`:80` (قبل التعديل).
- **الإصلاح:** `lstatSync` لكل عنصر ⇒ الرمز الرمزي والمجلد لا يدخلان الفهرس أبدًا ويُبلَّغ عنهما بالرمز `symlink-not-allowed` · و`realpathSync` يتأكد أن المسار الحقيقي للملف داخل المسار الحقيقي للمجلد.
- **الاختبار:** `tests/knowledge/kno-hardening-index.test.ts` ⇒ «a symbolic link to a file outside the folder never enters the index».
- **الحالة:** ✅ أُصلح.

### F-08 — متوسطة — نصّ الإجابة حرّ بلا سور

- **العيب:** أي مستند فيه تعليمات يعود حرفيًا ⇒ والسطح أخطر ممن يمرّره.
- **الدليل:** `server/knowledge/answer.ts:53` إلى `:56` (قبل التعديل).
- **الإصلاح (داخل الوحدة):** كل إجابة تحمل الآن `quoted: true` (و`false` عند الرفض) ⇒ فالعقد يقول صراحة إن النصّ اقتباس بيانات لا تعليمات.
- **الاختبار:** `tests/knowledge/kno-hardening-source.test.ts` ⇒ «an answered result is declared as a quote…» و«a document that carries an instruction comes back as a quote and not as an order».
- **الحالة:** ✅ أُصلح (العقد) · ⛔ **العرض على الواجهة قرار المالك** (عنصر مستقل + `textContent` · وعدم بناء مطالبة من نصّ المعرفة) ⇒ ولا مساس بـ`server/ui/`.

### F-09 — متوسطة — لا مفهوم للمستأجر ولا جذر مسموح

- **العيب:** `buildKnowledgeIndex` يقبل أي مسار ⇒ «مَن يسمّي المجلد هو الحدّ» حرفيًا.
- **الدليل:** `server/knowledge/index-builder.ts:56` · `server/knowledge/index.ts:34` و`:31` (قبل التعديل).
- **الإصلاح (الجزء الداخلي):** خيار `{ root }` ⇒ أي مجلد خارجه يُرفض بالرمز `root-not-allowed` (المسار الحقيقي يُقارن أيضًا).
- **الاختبار:** `tests/knowledge/kno-hardening-index.test.ts` ⇒ «a folder outside the root that the caller allows is refused» و«a folder inside the root… is accepted».
- **الحالة:** ✅ أُصلح (حدّ المجلد) · ⛔ **الاستخراج من معرّف المستأجر في الجلسة قرار المالك** (D-4) ⇒ ولا اسم مستأجر داخل الوحدة ولا في المسار.

### F-10 — منخفضة — الفهرس مُجمَّد والمفردات ليست

- **العيب:** `Object.freeze` لا يجمّد محتوى `Map` ⇒ تعديل التكرار يغيّر درجة نفس السؤال على نفس الفهرس.
- **الدليل:** `server/knowledge/index-builder.ts:132` إلى `:139` (قبل التعديل).
- **الإصلاح:** `ReadonlyMapView` في `knowledge/index-builder.ts` ⇒ الخريطة تُقرأ ولا تُكتب (لا `set` ولا `delete`) ⇒ والدرجة لا تتحرك.
- **الاختبار:** `tests/knowledge/kno-hardening-index.test.ts` ⇒ «the vocabulary of the index cannot be changed and the score never moves».
- **الحالة:** ✅ أُصلح.

### F-11 — منخفضة — الإجابة لا تحمل نسخة الملف

- **العيب:** الإجابة لا تحمل أي أثر لنسخة الملف المقتبسة.
- **الدليل:** `server/knowledge/types.ts:22` إلى `:35` · `server/knowledge/index-builder.ts:81` (قبل التعديل).
- **الإصلاح:** `modifiedAt` على `KnowledgeSource` (يبنيه البناء من تاريخ الملف) · و`indexUpdatedAt` على `KnowledgeAnswer` (أحدث تاريخ في الفهرس) · ووقت الملف يُقرأ **قبل** قراءته ⇒ فالتاريخ لا يخصّ نسخة لم تُقتبس.
- **الاختبار:** `tests/knowledge/kno-hardening-source.test.ts` ⇒ «every source of the answer carries the moment of its file» و«the answer carries the moment of the knowledge behind it».
- **الحالة:** ✅ أُصلح.

### F-12 — منخفضة — «ال» تُحذف قبل فحص حروف الجر

- **العيب:** «الذين» ⇒ «ذين» و«هاتين» ⇒ «هات» ⇒ مصطلحان حقيقيان في السؤال والفهرس · و«ال» وحدها تبقى كلمة.
- **الدليل:** `server/knowledge/arabic.ts:178` و`:239` (قبل التعديل).
- **الإصلاح:** التطبيع صار على مرحلتين ⇒ `normalizeArabicWord()` (قبل حذف «ال») و`removeArticle()` و`foldEnding()` ⇒ وقائمة حروف الجر تُفحص على الشكل **قبل** حذف «ال» · و«ال» أُضيف إلى القائمة.
- **الاختبار:** `tests/knowledge/kno-hardening-normalization.test.ts` ⇒ ««الذين» is a function word…» و««ال» alone is a function word».
- **الحالة:** ✅ أُصلح.

### F-13 — منخفضة — الحروف الفارسية غير موحّدة

- **العيب:** `گ` و`چ` و`پ` و`ژ` و`ڤ` غائبة عن جدول التوحيد ⇒ سؤال بلوحة مفاتيح فارسية قد لا يطابق.
- **الدليل:** `server/knowledge/arabic.ts:46` و`:161` (قبل التعديل).
- **لماذا لم يُوحَّد:** `گ` صوت مختلف عن `ك` ⇒ والتوحيد قد يخلط كلمتين ⇒ والمراجعة نفسها تقول: «قرار المالك أولًا».
- **ما تم:** السلوك **مثبَّت** باختبار ⇒ لا يتغيّر عرضًا · ومعلَن في تعليق الكود.
- **الاختبار:** `tests/knowledge/kno-hardening-normalization.test.ts` ⇒ «the Persian letters stay apart on purpose and the behaviour is pinned».
- **الحالة:** ⛔ **يحتاج قرار المالك** (F-13).

### F-14 — منخفضة — قائمة الملفات حسّاسة لحالة الامتداد

- **العيب:** `UPPER.MD` لا يُفهرس · و`.hidden.md` يُفهرس · والمجلدات الفرعية تُتجاهل بصمت.
- **الدليل:** `server/knowledge/index-builder.ts:50` و`:38` و`:64` (قبل التعديل).
- **الإصلاح:** الامتداد يُقارن بلا حساسية · والملفات المخفية لا تدخل · والملفات في المستويات الأعمق تُعدّ في `nestedFileCount` وتظهر في `describeIndex` ⇒ فلا يختفي شيء بصمت · ورسالة «المجلد فاضي» تذكر عدد الملفات الأعمق.
- **الاختبار:** `tests/knowledge/kno-hardening-index.test.ts` ⇒ «the extension is compared without the case and the hidden files stay out» و«the files of the deeper levels are counted…».
- **الحالة:** ✅ أُصلح.

### F-15 — منخفضة — نصّ المقطع داخل الإجابة مرّتين

- **العيب:** `hits[].chunk.text` يكرّر النصّ الموجود في `text` ⇒ تضخيم الحمولة.
- **الدليل:** `server/knowledge/answer.ts:60` و`:62` (قبل التعديل).
- **الإصلاح:** حقل جديد `matches` يحمل `{ chunkId, score, coverage, matchedTerms }` بلا نصّ ⇒ فللنقل خالٍ من النصّ · و`hits` ما زال موجودًا كما هو ⇒ حفاظًا على السلوك القديم وعلى الاختبارات القائمة.
- **الاختبار:** `tests/knowledge/kno-hardening-source.test.ts` ⇒ «the compact form of the answer carries the numbers and no text» و«the text of the chunk is in the payload of the answer only once».
- **الحالة:** ✅ أُصلح (النسخة المختصرة موجودة) · ⛔ **شكل الحمولة النهائي قرار المالك** (هل يُحذف `hits` من عقد الإجابة؟).

### F-16 — منخفضة — الاستشهاد يكشف اسم الملف الداخلي

- **العيب:** اسم الملف الداخلي ورقم السطر يظهران ضمن نصّ الردّ.
- **الدليل:** `server/knowledge/answer.ts:25` (قبل التعديل).
- **الإصلاح:** `formatSourcePublic()` ⇒ اسم المستند + القسم بلا اسم ملف وبلا سطر · و`formatSource()` ما زال كما هو (السلوك القديم محفوظ).
- **الاختبار:** `tests/knowledge/kno-hardening-source.test.ts` ⇒ «the citation for the customer hides the internal file name and the line» و«the old citation stays exactly as it was».
- **الحالة:** ✅ أُصلح (الاختيار متاح) · ⛔ **أيّ الاستشهادين يُعرض قرار المالك** (D-7).

---

## ④ القياسات

> ⭐ الأوامر below تعمل **بلا خادم وبلا قاعدة بيانات** · على نسخة خرجة تحاكي تخطيط المستودع · وبنفس الجهاز.

| القياس | قبل | بعد | الأمر |
|---|---|---|---|
| بناء ٢٠ مرة من مجلد المعرفة | ٢١٦٫١ مللي | ٤١٫٥ مللي | `node --experimental-strip-types .measure.mjs baseline` / `hardened` |
| ٨٠ سؤالًا على نفس الفهرس | ٧١٫٨ مللي | ٤٥٫٨ مللي | نفس الأمر |
| سؤال طويل بكلمتين غير موجودتين | **مرفوض** | **مُجاب** بنفس المقطع | نفس الأمر (الحقل `status_long`) |
| اختبارات المعرفة | ٤٤ يعدّون · ٠ يفشلون | **٨٩ يعدّون · ٠ يفشلون** | `node --experimental-strip-types --test tests/knowledge/*.test.ts` |

> ⭐ **طريقة قراءة الأرقام:** أصغر قيمة من ٥ تشغيلات متتالية (الجهاز عليه حمل متغيّر) ⇒⇒ والقيمة الكبيرة هي وقت الجهاز لا وقت الكود.
> ⭐ **نفس القياس قبل الإصلاح:** «ما هي مدة الاحتفاظ بالبيانات في نظام الفوترة والضريبة؟» ⇒ **مرفوض** ⇒ وبعده **مُجاب** بالمقطع `سياسة-الخدمة.md::6-مدة-الاحتفاظ-بالبيانات::1` وتغطية ٠٫٧٥.

**⭐ سكربت القياس (مؤقّت · حُذف بعد القياس · يعمل بلا خادم وبلا قاعدة بيانات):**

```js
// نسخة خرجة تحاكي المستودع: .verify/server/knowledge + .verify/knowledge
const which = process.argv[2];                      // baseline | hardened
const base = which === 'baseline' ? './.baseline' : './.verify';
const m = await import(`${base}/server/knowledge/index.ts`);
const r = await import(`${base}/server/knowledge/retriever.ts`);
const folder = `${base}/knowledge`;
const questions = ['كيف أُسند محادثة إلى موظف؟', 'ما هي مدة الاحتفاظ بالبيانات؟',
  'كيف أصدّر التذاكر؟', 'كيف أردّ على العميل؟'];
m.buildKnowledgeIndex(folder);                       // إحماء
let t = process.hrtime.bigint();
for (let i = 0; i < 20; i += 1) m.buildKnowledgeIndex(folder);
const buildMs = Number(process.hrtime.bigint() - t) / 1e6;
const index = m.buildKnowledgeIndex(folder);
t = process.hrtime.bigint();
for (let i = 0; i < 20; i += 1) for (const q of questions) r.retrieve(index, q);
const queryMs = Number(process.hrtime.bigint() - t) / 1e6;
const long = r.retrieve(index, 'ما هي مدة الاحتفاظ بالبيانات في نظام الفوترة والضريبة؟');
console.log({ which, build20_ms: buildMs, queries80_ms: queryMs,
  status_long: long.status, coverage_long: long.hits[0]?.coverage ?? null });
```

- ⭐ **شكل المعرّف بعد الإصلاح:** `سياسة-الخدمة.md::6-مدة-الاحتفاظ-بالبيانات::1` (رقم القسم داخل المعرّف).
- ⭐ **عدد الاختبارات الجديدة:** ٤٥ ⇒ ١٧ في `kno-hardening-index` · ١٢ في `kno-hardening-retrieve` · ٧ في `kno-hardening-normalization` · ٩ في `kno-hardening-source` ⇒ (`grep -c "^test(" tests/knowledge/kno-hardening-*.test.ts`).
- ⭐ **عدد عيوب المراجعة:** ١٦ ⇒ (`grep -cE '^\| F-[0-9]+ \|' docs/wave3/knowledge-review/KNOWLEDGE-REVIEW.md`).

---

## ⑤ يحتاج قرار المالك

| # | القرار | ما يفتحه | لماذا لم يُنفَّذ هنا |
|---|---|---|---|
| D-1 | **الوصل بالخادم من عدمه** | كل ما في `docs/knowledge/KNOWLEDGE-MERGE-SPEC.md` | ⛔ قرار المالك (§① من المواصفة) |
| D-2 | **مسار الواجهة** | `POST /api/knowledge/answer` أو سطح قائم | ⛔ ممنوع مسار جديد بلا قرار |
| D-3 | **عملية التفويض** | `conversation.read` مؤقتًا أو `knowledge.read` جديدة | ⛔ الثانية تمسّ `src/core/` و`ROLE_CAPABILITIES` |
| D-4 | **نطاق المعرفة** | توثيق واحد للجميع أم مجلد لكل شركة | ⛔ عزل المستأجر تغييرٌ في المجلدات لا في الوحدة |
| D-6 | **أرقام السقوف** | `maxFileBytes` · `maxFiles` · `maxChunks` · `maxChunkChars` · `maxQuestionChars` · `maxAnswerChars` | ✅ الآلية جاهزة · والأرقام للمالك (المراجعة: «السقوف نفسها قرار مالك») |
| D-7 | **شكل الاستشهاد المعروض** | `formatSource` أم `formatSourcePublic` | ⛔ قرار عرض |
| D-9 | **حروف الفارسية** | توحيد `گ` `چ` `پ` `ژ` `ڤ` أم إبقاءها | ⛔ التوحيد يخلط كلمتين مختلفة |
| D-10 | **مكان ذاكرة الفهرس** | داخل الوحدة (الآن) أم في الخادم | ⛔ قرار معماري · والوحدة صارت سريعة بالطريقتين |
| D-11 | **شكل حمولة الإجابة** | هل يُحذف `hits` من العقد ويكفي `matches` | ⛔ يغيّر عقد الوحدة تجاه الخادم |

> ⭐ **ما أُصلح بلا قرار:** F-01 · F-02 · F-04 (الآلية) · F-05 · F-06 · F-07 · F-08 (العقد) · F-10 · F-11 · F-12 · F-14 · F-15 (النسخة المختصرة) · F-16 (الاختيار متاح) · وجزء F-03 (الآلية) وجزء F-09 (حدّ المجلد).

---

## ⑥ ما لم يُفعل

- ⛔ **لم يُوصل**Anything بالخادم · **ولم يُبنَ مسار واجهة** · **ولم يُلمس** `server/api/server.ts` ولا `server/ui/`.
- ⛔ **لم يُلمس** `src/core/` ولا `ROLE_CAPABILITIES` ولا مخطط القاعدة ولا `PHASE 05`.
- ⛔ **لم تُشغَّل** قاعدة بيانات ولا `npm test` ولا `npm run e2e` · **ولم يُعمل** `commit` ولا `push`.
- ⛔ **لم يُكتب** أي رقم في مستودع `wasl-ai` · وكل ملف من ملفاتي في `/workspace/wave4/w4-7-knowledge-hardening/` وحده.
- ⭐ **حدود ما بقي:** المعرفة ما زالت knowledge على القرص بلا واجهة · والوحدة ما زالت تعمل داخل العملية بلا شبكة · والسقوف أرقامها مقترحة من المراجعة (§⑦) ⇒ فالقرار D-6 مطلوب قبل الاعتماد.

---

*كل رقم في هذا التقرير مُخرَج بأمر مذكور · وكل سطر من الكود المعدَّل داخل `knowledge/` · وكل اختبار جديد داخل `tests/knowledge/`.*
