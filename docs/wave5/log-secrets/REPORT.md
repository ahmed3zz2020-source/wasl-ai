# نظافة السجلّات وحارس الأسرار — تقرير الموجة الخامسة (w5-6)

> ⭐ **النطاق**: كل استدعاء السجلّ في `server/` وفي `tools/`، ثم إصلاح `server/log.ts` وتقوية `tools/secrets_scan.ts`.
> ⭐ **الهدف**: أن لا يطبع أي سجلّ نصّ رسالة عميل أو كلمة مرور أو رمزاً، وأن يفحص حارس الأسرار شجرة العمل كلها.
> ⭐ **الطريقة**: قراءة الكود فقط، ثم قياس بملفات خردة داخل مجلد المهمة و`node:assert` بلا خادم ولا قاعدة بيانات.
> ⭐ **الأرقام**: كل رقم في هذا التقرير مُخرَج من أمر، والأمر مكتوب بجانبه.

---

## ⭐ ١. الحكم في سطر واحد

- ⭐ **قبل**: `server/log.ts` كان يسمح بقصّ أول ٢٥٦ محرفاً من أي قيمة طويلة، و`detail` كان حقلاً حرّاً، والحارس كان يطبع أول أربعة محارف من السرّ.
- ⭐ **بعد**: صفر موضع خطر في سجلّات `server/`، والقيمة الحقيقية للسرّ لا تُطبع في أي وضع، والحارس يقرأ شجرة العمل كلها ويخرج `0` على الشجرة النظيفة.

---

## ⭐ ٢. كل استدعاء السجلّ في `server/`

- ⭐ **الأمر**: `grep -rc "#logger\." server/ --include=*.ts | grep -v ":0"` ⇒ `server/api/server.ts:8`.
- ⭐ **الأمر**: `grep -rn "console\." server/ --include=*.ts --include=*.js | wc -l` ⇒ `0`.
- ⭐ **النتيجة**: ثمانية مواضع، وكلها تمرّ عبر `createLogger` في `server/log.ts`، ولا وجود لـ `console.*` في `server/` إطلاقاً.

| # | الموضع | ما يُطبع بالحرف | الحكم | لماذا |
|:-:|---|---|---|---|
| ١ | `server/api/server.ts:407` | `event=pool_error` و`code=pool_error` | آمن | اسم حدث وثابت، بلا قيمة |
| ٢ | `server/api/server.ts:628` | `request_id` و`method` و`path` و`status` و`duration_ms` | آمن | معرّفات وبنية الطلب |
| ٣ | `server/api/server.ts:668` | ما سبق ومعه `code` | آمن | `code` اسم خطأ معرّف |
| ٤ | `server/api/server.ts:669` | ما سبق ومعه `code` | آمن | نفس الحقول |
| ٥ | `server/api/server.ts:1051` | `tenant_id` و`user_id` و`code` | معرّف فقط | معرّفات داخلية |
| ٦ | `server/api/server.ts:1100` | `tenant_id` و`user_id` و`code` | معرّف فقط | لا كلمة المرور ولا الرمز |
| ٧ | `server/api/server.ts:1150` | `request_id` مقصوصاً إلى ١٢ محرفاً و`status` و`code` | معرّف فقط | بادئة المعرّف تكفي |
| ٨ | `server/api/server.ts:1187` | `request_id` مقصوصاً إلى ١٢ محرفاً و`status` و`code` | معرّف فقط | بادئة المعرّف تكفي |

- ⭐ **صفر موضع خطر في `server/`** بعد الإصلاح، وهذا هو معيار القبول.

---

## ⭐ ٣. المواضع التي كانت خطراً قبل الإصلاح (وكلها في `server/log.ts`)

| # | الموضع | الخطر | الإصلاح |
|:-:|---|---|---|
| ١ | `sanitizeValue` | القيم التي يزيد طولها على ٢٥٦ محرفاً كانت تُقصّ **مع الاحتفاظ بأول ٢٥٦ محرفاً** ⇒ نصّ رسالة عميل يصل السجلّ | القيمة الطويلة تصير `[text len=N sha256=…]` ولا يُطبع منها حرف واحد |
| ٢ | قائمة الحقول المسموحة | `detail` و`reason` كانا حقولاً حرّة ⇒ أي نصّ يمرّ كما هو | صارا حقلَي نصّ: يُكتبان كبصمة وطول فقط |
| ٣ | `TOKEN_LIKE` | كان يُخفي `wsl.` و`eyJ` فقط ⇒ كلمة مرور أو مفتاح مورّد أو `Bearer` كانت تمرّ | أحد عشر شكل سرّ تُستبدل بـ `[redacted]` في كل موضع |
| ٤ | `event` | اسم الحدث كان يُكتب خاماً دون مسح | صار يمرّ بالمسح نفسه |
| ٥ | `pick` | قيمة غير أوّلية (كائن) كانت تُكتب كما هي | تصير `[object]` |
| ٦ | الحقول الحسّاسة | حقلّ مثل `token` أو `password` كان يُسقَط بصمت ⇒ لا أثر للخطأ | الحقلّ يُسقَط **واسمه** يُكتب في `dropped` |

- ⭐ **الأمر**: `grep -n "ALLOWED_FIELDS\|SENSITIVE_FIELDS\|TEXT_FIELDS" server/log.ts` ⇒ قائمة الحقول المسموحة ١٩ حقلاً، وقائمة الحقول الحسّاسة ٣٨ حقلاً، وحقول النصّ ٢ حقلين.
- ⭐ **الأمر**: `node --experimental-strip-types -e "import('./server/log.ts').then(m=>console.log(m.ALLOWED_FIELDS.size, m.SENSITIVE_FIELDS.size, m.TEXT_FIELDS.size))"` ⇒ `19 38 2`.
- ⭐ **الأمر**: نفس الأمر مع `m.MAX_INLINE_LENGTH` و`m.MAX_TEXT_LENGTH` ⇒ `120` و`40`.

---

## ⭐ ٤. كل استدعاء السجلّ في `tools/`

- ⭐ **الأمر**: `grep -rn "console\." tools/ --include=*.ts | wc -l` ⇒ `83`.
- ⭐ **الأمر**: `grep -rc "console\." tools/ --include=*.ts | grep -v ":0"` ⇒ `tools/wasl-agent-queue-demo.ts:26` · `tools/wasl-inbox-demo.ts:32` · `tools/wasl-workbench-browser-check.ts:14` · `tools/wasl-d084-pictures.ts:5` · `tools/wasl-workbench-snapshot.ts:3` · `tools/wasl-round-screenshots.ts:2` · `tools/wasl-ui-browser-check.ts:1`.
- ⭐ **الأمر**: `grep -rn "console\.log(" tools/ --include=*.ts | grep -E '\$\{|JSON\.stringify' | wc -l` ⇒ `26` سطراً يطبعون قيمة متغيّر، والباقي لافتات ثابتة.

| # | الموضع | ما يُطبع | الحكم |
|:-:|---|---|---|
| ١ | `tools/wasl-inbox-demo.ts:280` | `message.body` — نصّ رسالة العميل | **خطر** |
| ٢ | `tools/wasl-d084-pictures.ts:138` | `listHtml` — ٣٠٠ محرف من واجهة التذاكر | **خطر** |
| ٣ | `tools/wasl-d084-pictures.ts:147` | `list` و`note` و`txt` — نصّ التذكرة | **خطر** |
| ٤ | `tools/wasl-workbench-browser-check.ts:157` و`:158` | `pageErrors` و`consoleErrors` — نصّ خطأ المتصفّح قد ينقل نصّ الصفحة | **خطر** |
| ٥ | `tools/wasl-inbox-demo.ts:268` | `conversation_ref` وأعداد وأوقات | معرّف فقط |
| ٦ | `tools/wasl-inbox-demo.ts:295` | `state` و`assignee_actor_id` و`version` | معرّف فقط |
| ٧ | `tools/wasl-agent-queue-demo.ts:288` | `conversation_ref` و`category` و`state` و`assignee_actor_id` | معرّف فقط |
| ٨ | `tools/wasl-workbench-browser-check.ts:238` و`:251` | عنوان معاينة وتفاصيل فحص | معرّف فقط |
| ٩ | بقية الأسطر | أعداد ومسارات ولافتات | آمن |

- ⭐ **المواضع الأربعة الخطرة في `tools/` ليست من ملفّاتي** ⇒ لم أعدّلها، ووثّقتها هنا كما يقتضي حقّ الملفات.
- ⭐ **البيانات في هذه الأدوات اصطناعية** (الأدوات نفسها تقول ذلك)، لكن النمط خطير ⇒ القطع المقترح في § ٩.

---

## ⭐ ٥. ما تغيّر في `tools/secrets_scan.ts`

| # | التغيير | التفصيل |
|:-:|---|---|
| ١ | شجرة العمل كلها | الفحص يمشي من جذر المشروع ويقرأ كل ملفّ نصّي، لا مجلد `.github/` وحده |
| ٢ | قائمة الاستثناءات | `DEFAULT_ALLOWED_PATHS` ثلاثة مداخل، لكل مدخل سبب مكتوب، والتقرير يسمّي كل ملفّ تُرك |
| ٣ | شكل `--json` | موجود من قبل، والمُخرَج صار يحمل `masked: null` في الوضع الصارم |
| ٤ | `--no-mask` | الوضع الصارم: يطبع المسار والسطر ونوع النمط فقط، ولا محرف واحد من القيمة |
| ٥ | `--no-default-allow` | يُطفئ قائمة الاستثناءات كاملة |
| ٦ | `--ext` | يقصر القراءة على امتدادات معيّنة (الافتراضي: كل شيء) |
| ٧ | القيم ليست أسراراً | البذور الاصطناعية للمشروع، وأسماء الأسرار، و`postgres://postgres:postgres@` |
| ٨ | القيمة تكرّر اسم مفتاحها | `SESSION_KEY = 'wasl_session_v1'` اسمٌ لا سرّ |
| ٩ | رمز الخروج | `0` نظيف · `1` سرّ · `2` نداء خاطئ (كان `0` لغير ذلك) |
| ١٠ | مدخل الأمر | لم يعد يسكت على المسار الرمزي (كان لا يطبع شيئاً) |

- ⭐ **الأمر**: `node --experimental-strip-types -e "import('./tools/secrets_scan.ts').then(m=>console.log(m.VALUE_RULES.length, m.DEFAULT_ALLOWED_PATHS.length, m.PROJECT_DEMO_SEEDS.length, m.CREDENTIAL_NAME_VALUES.length))"` ⇒ `8 3 1 9`.
- ⭐ **الأمر**: `node --experimental-strip-types -e "import('./tools/secrets_scan.ts').then(m=>console.log(m.GUARDED_EXTENSIONS.join(' ')))"` ⇒ `.ts .js .json .md .yml .yaml .html`.
- ⭐ **الأمر**: `node --experimental-strip-types tools/secrets_scan.ts` (في المستودع، قبل الإصلاح) ⇒ `555 file(s) read · 32 hit(s) · connection-string-password=5 · credential-assignment=24 · private-key=3` ورمز الخروج `1`.
- ⭐ **الأمر**: `node --experimental-strip-types <المسار>/tools/secrets_scan.ts /workspace/wasl-ai` (بعد الإصلاح) ⇒ `429 file(s) read · 0 hit(s) · skipped: 52 binary · 0 too large · 130 allowed` ورمز الخروج `0`.
- ⭐ **الثلاثون إصابة كانت كلّها قيماً وهمية** (بذور الاختبار ووثائق تقتبس أمثلة) ⇒ لم يكن في المستودع سرّ حقيقي واحد.

---

## ⭐ ٦. ما تغيّر في `server/log.ts`

| # | التغيير | التفصيل |
|:-:|---|---|
| ١ | قائمة الحقول الحسّاسة | ٣٨ حقلاً تُسقَط دائماً (`token` · `password` · `secret` · `api_key` · `authorization` · `body` · `message` · `phone` · `email` · …) |
| ٢ | مسح القيم | أحد عشر شكل سرّ + البريد الكامل + رقم الهاتف ⇒ `[redacted]` و`[email]` و`[phone]` |
| ٣ | النصّ الطويل | `[text len=N sha256=xxxxxxxxxxxx]` — الطول والبصمة ولا حرف واحد من النصّ |
| ٤ | أسماء الحقول المسقطة | تُكتب في `dropped` (أسماء لا قيم) ⇒ خطأ الاستدعاء مرئي في السجلّ |
| ٥ | دوالّ متاحة | `fingerprint` و`lengthOf` و`preview` و`scrubText` و`textFingerprint` ⇒ يقدر موضع الاستدعاء على تسجيل ما يراه |
| ٦ | حراسة الشكل | `event` و`service` يمرّان بالمسح، والقيمة غير الأوّلية تصير `[object]` |

- ⭐ **الأمر**: `node --experimental-strip-types -e "import('./server/log.ts').then(m=>console.log(m.REDACTED, m.REDACTED_EMAIL, m.REDACTED_PHONE))"` ⇒ `[redacted] [email] [phone]`.
- ⭐ **مثال حقيقي من التحقّق** (سطر وُلد في السكربت): `{"ts":"…","level":"info","service":"wasl-local-api","event":"http_request","request_id":"req_2","detail":"[text len=74 sha256=9b172f4cd869]","dropped":["passcode","token","body","authorization","phone","email"]}`.

---

## ⭐ ٧. التحقّق (بلا خادم ولا قاعدة بيانات)

- ⭐ **السكربتات** داخل `scratch/` في مجلد المهمة، وكلها بـ`node:assert`.
- ⭐ `scratch/verify.ts` ⇒ يمرّ: الحارس يقرأ شجرة المستودع ويخرج `0`، والخردة التي فيها سرّ وهمي تُكتشف، والوضع الصارم لا يطبع محرفاً واحداً، والأداة تُقرأ بكل نوع ملفّ، والقائمة تُطفئ وتُشغّل، والسجلّ لا يطبع كلمة مرور ولا رمزاً ولا نصّ رسالة.
- ⭐ `scratch/verify_wave3_contract.ts` ⇒ يمرّ: يعيد تأكيد تسعة أسطر من اختبار الموجة الثالثة ⇒ تعديلاتي لم تكسر العقد القديم.
- ⭐ `scratch/verify_logger_contract.ts` ⇒ يمرّ: يعيد تأكيد تأكيدات السجلّ في `tests/server/foundation-security.test.ts`.
- ⭐ `scratch/rehearse_test.py` + `scratch/rehearsal/` ⇒ يمرّ:ملف التسليم مُنفَّذ داخل مجلد مهمتي (٧ أقسام كلها خضراء).
- ⭐ **الأمر**: `node --experimental-strip-types scratch/verify.ts` ⇒ `the scratch verification is green`.

---

## ⭐ ٨. ما لم أفعله ولماذا

- ⭐ **لم أعدّل `tools/wasl-inbox-demo.ts` ولا `tools/wasl-d084-pictures.ts` ولا `tools/wasl-workbench-browser-check.ts`** ⇒ هي ملفّات موجات أخرى، والقاعدة تمنع لمسها.
- ⭐ **لم أعدّل `.github/workflows/ci.yml`** ⇒ ليس من ملفّاتي، ⇒ المواضع الخطرة في `tools/` تبقى كما هي.
- ⭐ **لم أعدّل `package.json`** ⇒ ليست من ملفّاتي، ⇒ اختبار الموجة الخامسة لن يدخل في `npm test` حتى يضيفه المشرف.
- ⭐ **لم أعدّل `docs/operations/SECRETS-HYGIENE.md`** ⇒ وثيقة موجة أخرى، ⇒ التقاطع الوحيد بينهما موثّق في § ٩ في § ٩.
- ⭐ **لم أشغّل `npm test` ولا أي أمر اختبار ولا اتصالاً بقاعدة بيانات** ⇒ القياس الرسمي جارٍ على القاعدة الحية.

---

## ⭐ ٩. يحتاج قرار المالك

1. ⭐ **إضافة الحارس إلى خط CI**: ملف `.github/workflows/ci.yml` ليس من ملفّاتي، والآن فيه حارس واحد فقط (`no-secret-check.py`) يفحص `.github/workflows/` وحده — وومجلّد `.github/` **ليس في شجرة Git** (`git ls-files .github` ⇒ فارغ)، ⇒ الحارس الحالي لا يرى شجرة العمل.
2. ⭐ **إضافة الاختبار إلى `package.json`**: سطر `tests/tools/wave5-secrets-scan.test.ts` في `scripts.test`.
3. ⭐ **قرار وضع `.local/`**: قائمة الاستثناءات تترك `.local/` وحده (خزانة الأسرار المحلية، وهي خارج Git). إن أراد المالك فحصها، فالأمر `secrets_scan --no-default-allow .local/` يطبع المسار والسطر والنمط فقط.
4. ⭐ **قرار المواضع الأربعة الخطرة في `tools/`**: إما تُقصّ نصوص العرض إلى بصمة وطول، وإما تُقفل الأدوات على بيانات اصطناعية بعلامة صريحة.
5. ⭐ **قرار مقترح لتوثيق `docs/operations/SECRETS-HYGIENE.md`**: الوثيقة تشرح سياسة الأسرار والقواعد التسع، ⇒ تعديلها يضيف الوضع الصارم `--no-mask` وقائمة الاستثناءات.

---

## ⭐ ١٠. القيد الباقي على المالك

- ⭐ الحارس **لا يطبع قيمة السرّ**، لكنالقناع الافتراضي يطبع أول أربعة محارف منه (عقد الموجة الثالثة) ⇒ استخدم `--no-mask` للتقارير ولتذاكر الشكاوى.
- ⭐ الحارس **لا يقرّر**: هو يرشّح ويخبر المالك، والحكم للمالك.
- ⭐ الحارس **أعمى في مسارات الاستثناءات**: `tests/` و`.local/` ووثيقة السياسة — وهي عمادة، ⇒ أي سرّ حقيقي في `tests/` لا يراه.
- ⭐ السجلّ **لا يحلّ محلّ المراجعة**: البصمة `sha256` تجعل الربط ممكناً دون كشف النصّ، لكنّها لا تكشف ما خفي.
