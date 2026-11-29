# ⭐ خطابا الأسئلة — Azure و DigitalOcean (جاهزان للإرسال)

> ⭐ **هذا الملف ناتج عن قرار المالك (٢٩ نوفمبر ٢٠٢٦)**: ⭐ **«نكتب لـAzure/DigitalOcean الأول ونستنى ردهم»** ⇒ ⇒ ⇒ **فالمزوّد لم يُختَر بعد ⇒ والقرار `D-3` يبقى مفتوحاً حتى يصل الردّ المكتوب** ⇒ ⇒ ⇒ **والنصّان هنا جاهزان للنسخ والإرسال كما هما**.
> ⭐ **المصدر**: ⭐ `docs/hosting-pilot-package/hosting-shortlist.md` §٤ (القيود الثلاثة عشر كأسئلة) ⇒ **وكل رقم في هذا الملف من هناك**.

## ⭐ ٠. لماذا الخطابان

- ⭐ **القيد ٤ هو الفارق الحقيقي**: ⭐ **هل يسمح المزوّد بدور منفصل يتجاوز عزل بيانات الشركة (`BYPASSRLS`) من أجل نسخة احتياطية كاملة؟** ⇒ **فهو المسار المعتمد في المشروع ⇒ وهو القيد الوحيد الذي يفصل بين الفئات الثلاث**.
- ⭐ **عند `AWS` و`Google` الجواب معلن: لا** ⇒ **فلم يبقَ إلا سؤال مكتوب ⇒Either نكتب ونستنى، أو نختار مسار تصدير مُدار ⇒ وقرار المالك كان: نكتب**.
- ⭐ **لا تُقرأ إجابة غير مكتوبة** ⇒ **فما يصل غير مكتوب لا يوقّع شيئاً** ⇒ **والخانات في آخر الملف خانات الردّ**.

---

## ⭐ ١. الخطاب الأول — Microsoft Azure

> ⭐ **العنوان المقترح**: ⭐ `Pre-sales technical questions for Azure Database for PostgreSQL (Flexible Server) + App Service — 13 items`
> ⭐ **إلى**: ⭐ `Azure PostgreSQL support / pre-sales` ⇒ **والعناوين الفارغة أسفله يملؤها المالك**.

> ⭐ **نصّ الخطاب (انسخه كما هو)**:

```text
Hello,

We are evaluating a managed hosting arrangement for a multi-tenant PostgreSQL
application that depends on row-level security, and we would rather ask than
assume. Our application is built on PostgreSQL 15 with RLS forced on every
table, and it uses two named roles (an application role and an owner role),
plus a separate backup role that must be able to run pg_dump past the RLS
policies.

Our questions are below. A written answer to each is what we need — we are
not asking for a quotation, and we are not asking you to sign anything.

1) Do you sell PostgreSQL 15 exactly (not 16+ and not 14), does a schema with
   eight migrations and forced RLS work on the version you sell, and until
   when is that version supported?
2) Does your non-superuser administrative account allow
   ALTER TABLE ... FORCE ROW LEVEL SECURITY, who remains the owner of the
   tables after we set them up, and who may drop a table or a column?
3) Can two named roles (our application role and our owner role), each with
   its own password, be created directly from your administrative account, or
   does that need a support ticket?
4) Can a separate role, distinct from the administrative account, be given
   BYPASSRLS so that pg_dump can take a full backup that ignores the RLS
   policies? If not, what is the supported path to a full backup that
   bypasses those policies, and is a backup taken with the administrative
   account acceptable to you?
5) Can the client reach the database directly by host and port, do you require
   TLS from the client side, and with which certificate?
6) Can the roles and the schema be initialised from outside your network over
   a direct connection, or does initialisation go through you, and do you
   provide a ready-made initialisation script we can run with our own tools?
7) Can the bind address be passed explicitly to the application in a staging
   environment, do you forbid the default 127.0.0.1, and where are managed
   environment variables configured?
8) Where does TLS terminate, is a reverse proxy on the same machine as the
   application enough to bind it to 127.0.0.1, or does the platform force
   0.0.0.0, and who issues, renews and reloads the certificate?
9) Do you run a Node 22 container with the --experimental-strip-types flag, and
   if your platform has no Node runtime, what keeps a local HTTP server alive?
10) Do two instances (production and another) share the login counter in the
    same database, or does every project or branch get its own independent
    counter?
11) Does the /health check return 503 when the database is down, or 200, and
    does it need a fixed address for diagnostics?
12) Because RLS does not protect against DROP, do you restrict schema alter
    and drop privileges, or do we keep them with our owner role, and do you
    document that migrations must be forward-only?
13) Can the backup be encrypted with a key we choose (AES-256-GCM) instead of a
    provider key, where are copies kept outside our own machines, and are
    copies delivered in an open format with the schema?

Thank you.
```

## ⭐ ٢. الخطاب الثاني — DigitalOcean

> ⭐ **العنوان المقترح**: ⭐ `Pre-sales technical questions for DigitalOcean Managed PostgreSQL + App Platform — 13 items`
> ⭐ **إلى**: ⭐ `DigitalOcean sales / support` ⇒ **والعناوين الفارغة أسفله يملؤها المالك**.

> ⭐ **نصّ الخطاب (انسخه كما هو)**:

```text
Hello,

We are evaluating a managed hosting arrangement for a multi-tenant PostgreSQL
application that depends on row-level security, and we would rather ask than
assume. Our application is built on PostgreSQL 15 with RLS forced on every
table, and it uses two named roles (an application role and an owner role),
plus a separate backup role that must be able to run pg_dump past the RLS
policies.

Our questions are below. A written answer to each is what we need — we are
not asking for a quotation, and we are not asking you to sign anything.

1) Do you sell PostgreSQL 15 exactly (not 16+ and not 14), does a schema with
   eight migrations and forced RLS work on the version you sell, and until
   when is that version supported?
2) Does your non-superuser administrative account allow
   ALTER TABLE ... FORCE ROW LEVEL SECURITY, who remains the owner of the
   tables after we set them up, and who may drop a table or a column?
3) Can two named roles (our application role and our owner role), each with
   its own password, be created directly from your administrative account, or
   does that need a support ticket?
4) Can a separate role, distinct from the administrative account, be given
   BYPASSRLS so that pg_dump can take a full backup that ignores the RLS
   policies? If not, what is the supported path to a full backup that
   bypasses those policies, and is a backup taken with the administrative
   account acceptable to you?
5) Can the client reach the database directly by host and port, do you require
   TLS from the client side, and with which certificate?
6) Can the roles and the schema be initialised from outside your network over
   a direct connection, or does initialisation go through you, and do you
   provide a ready-made initialisation script we can run with our own tools?
7) Can the bind address be passed explicitly to the application in a staging
   environment, do you forbid the default 127.0.0.1, and where are managed
   environment variables configured?
8) Where does TLS terminate, is a reverse proxy on the same machine as the
   application enough to bind it to 127.0.0.1, or does the platform force
   0.0.0.0, and who issues, renews and reloads the certificate?
9) Do you run a Node 22 container with the --experimental-strip-types flag, and
   if your platform has no Node runtime, what keeps a local HTTP server alive?
10) Do two instances (production and another) share the login counter in the
    same database, or does every project or branch get its own independent
    counter?
11) Does the /health check return 503 when the database is down, or 200, and
    does it need a fixed address for diagnostics?
12) Because RLS does not protect against DROP, do you restrict schema alter
    and drop privileges, or do we keep them with our owner role, and do you
    document that migrations must be forward-only?
13) Can the backup be encrypted with a key we choose (AES-256-GCM) instead of a
    provider key, where are copies kept outside our own machines, and are
    copies delivered in an open format with the schema?

Thank you.
```

---

## ⭐ ٣. الخانات — يملؤها المالك

| # | الخانة | القيمة |
|:-:|---|---|
| ١ | ⭐ **اسم المُرسِل** | ____ |
| ٢ | ⭐ **بريد المُرسِل** | ____ |
| ٣ | ⭐ **تاريخ الإرسال إلى Azure** | ____ / ____ / ______ |
| ٤ | ⭐ **تاريخ الإرسال إلى DigitalOcean** | ____ / ____ / ______ |
| ٥ | ⭐ **رابط المحادثة مع Azure** | ____ |
| ٦ | ⭐ **رابط المحادثة مع DigitalOcean** | ____ |
| ٧ | ⭐ **تاريخ وصول ردّ Azure** | ____ / ____ / ______ |
| ٨ | ⭐ **تاريخ وصول ردّ DigitalOcean** | ____ / ____ / ______ |
| ٩ | ⭐ **القرار بعد الردود** (المزوّد · المنطقة · هل نقبل القيد ٤ كما هو) | ____ |

> ⭐ **الخانات فوق كلها فارغة عمداً** ⇒ **والحارس `tools/hosting-shortlist-check.ts` يفشل لو ملأ أحدها قبل أن يكون القرار**.

## ⭐ ٤. القاعدة التي تُقرأ بها الردود

| الردّ | ما الذي يحدث |
|---|---|
| ⭐ **Azure أو DigitalOcean يقول: نعم، دور منفصل بـ`BYPASSRLS` ممكن** | ⭐ **القرار `D-3` يُوقَّع على المزوّد ⇒ ⇒ ⇒ وفاتورة واحدة + النسخ الاحتياطي يشتغل زي ما هو** |
| ⭐ **ردّ فيه تحفّظ أو شرط** | ⭐ **القرار يعود للمالك ⇒ لأن الشروط تُقارَن بسقف التكلفة `D-7`** |
| ⭐ **لا ردّ خلال المدة المتفق عليها** | ⭐ **المسار البديل (قاعدة + خادم) ينفتح ⇒ ⇒ ⇒ وهو ليس فشلاً بل اختيار** |
| ⭐ **ردّ مكتوب يقول: لا** | ⭐ **القرار يعود للمالك ⇒ بين المسار البديل وقبول مسار تصدير مُدار** |

> ⭐ **وما لا يحدث**: ⭐ **لا شراء ولا حساب ولا عقد ولا التزام** ⇒ **فهذا الملف رسالة فقط** ⇒ **والقرار الحقيقي يبقى للمالك بعد الردود**.
