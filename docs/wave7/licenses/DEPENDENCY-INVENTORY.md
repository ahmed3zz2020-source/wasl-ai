# حصر رخص الاعتماديات — WASL AI (pf-25)

تاريخ التوليد: 2026-11-27.
المصدر: `package-lock.json` (lockfileVersion 3) · الحزمة wasl-ai@0.1.0.
السياسة المطبَّقة: `docs/wave7/licenses/LICENSE-POLICY.md` (w7-6-license-policy-v1).

## طريقة التوليد

```bash
node --experimental-strip-types tools/wave7-license-inventory.ts --root . --out docs/wave7/licenses
```

والعدّ المباشر من القفل، وهو المصدر الوحيد للأرقام:

```bash
python3 -c "import json;d=json.load(open('package-lock.json'));print(sum(1 for k in d['packages'] if k))"
```

ورخصة كل اعتمادية كما يقرأها القفل:

```bash
python3 -c "import json;d=json.load(open('package-lock.json'));[print(k,'->',v.get('license','(none)')) for k,v in d['packages'].items() if k]"
```

## الأرقام

| الرقم | القيمة | الأمر الذي أنتجها |
|:-:|:-:|:-:|
| إجمالي الاعتماديات في القفل | 14 | `node --experimental-strip-types tools/wave7-license-inventory.ts --root . --json` |
| مباشرة | 1 | الأمر نفسه |
| غير مباشرة | 13 | الأمر نفسه |
| نطاقها إنتاج | 14 | الأمر نفسه |
| نطاقها تطوير | 0 | الأمر نفسه |
| مسموح | 14 | الأمر نفسه |
| مشروط | 0 | الأمر نفسه |
| ممنوع | 0 | الأمر نفسه |
| معلَن خارج القفل | 1 | الأمر نفسه |

## الحصر كاملاً

| # | الحزمة | الإصدار | الرخصة | مصدر الرخصة | مباشرة | النطاق | الحكم | القاعدة |
|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| 1 | `pg` | 8.23.1 | MIT | القفل + `node_modules/pg/package.json` + `LICENSE` | نعم | إنتاج | مسموح | LP-4 |
| 2 | `pg-cloudflare` | 1.4.1 | MIT | القفل + `node_modules/pg-cloudflare/package.json` + `LICENSE` | لا | إنتاج | مسموح | LP-4 |
| 3 | `pg-connection-string` | 2.14.1 | MIT | القفل + `node_modules/pg-connection-string/package.json` + `LICENSE` | لا | إنتاج | مسموح | LP-4 |
| 4 | `pg-int8` | 1.0.1 | ISC | القفل + `node_modules/pg-int8/package.json` + `LICENSE` | لا | إنتاج | مسموح | LP-4 |
| 5 | `pg-pool` | 3.14.0 | MIT | القفل + `node_modules/pg-pool/package.json` + `LICENSE` | لا | إنتاج | مسموح | LP-4 |
| 6 | `pg-protocol` | 1.16.1 | MIT | القفل + `node_modules/pg-protocol/package.json` + `LICENSE` | لا | إنتاج | مسموح | LP-4 |
| 7 | `pg-types` | 2.2.0 | MIT | القفل + `node_modules/pg-types/package.json` (بلا ملف رخصة) | لا | إنتاج | مسموح | LP-4 |
| 8 | `pgpass` | 1.0.5 | MIT | القفل + `node_modules/pgpass/package.json` (بلا ملف رخصة) | لا | إنتاج | مسموح | LP-4 |
| 9 | `postgres-array` | 2.0.0 | MIT | القفل + `node_modules/postgres-array/package.json` + `license` | لا | إنتاج | مسموح | LP-4 |
| 10 | `postgres-bytea` | 1.0.1 | MIT | القفل + `node_modules/postgres-bytea/package.json` + `license` | لا | إنتاج | مسموح | LP-4 |
| 11 | `postgres-date` | 1.0.7 | MIT | القفل + `node_modules/postgres-date/package.json` + `license` | لا | إنتاج | مسموح | LP-4 |
| 12 | `postgres-interval` | 1.2.0 | MIT | القفل + `node_modules/postgres-interval/package.json` + `license` | لا | إنتاج | مسموح | LP-4 |
| 13 | `split2` | 4.2.0 | ISC | القفل + `node_modules/split2/package.json` + `LICENSE` | لا | إنتاج | مسموح | LP-4 |
| 14 | `xtend` | 4.0.2 | MIT | القفل + `node_modules/xtend/package.json` + `LICENSE` | لا | إنتاج | مسموح | LP-4 |

## ما هو معلَن خارج القفل

- `pg-native` (peer لـ `pg` · المدى `>=3.0.1` · اختياري) — مشروط · LP-1 · مُعلَن في البيان وغير حاضر في القفل: رخصته لم تُقرأ.

## الاعتماديات المشروطة بالاسم

لا اعتماد مشروط ولا ممنوع داخل القفل: الأرقام 0 و 0.

## حقائق حدودية في الشجرة

- اعتماديات بلا ملف رخصة داخل الحزمة المثبَّتة (دليلها حقل البيان فقط): 2.
  `pg-types` · `pgpass`.
- اعتماديات اختيارية (تعتمد عليها الحزمة الأم دون أن يتوقّف تشغيلها): 1.
  `pg-cloudflare`.
- اختلاف بين رخصة القفل ورخصة الحزمة المثبَّتة: 0.
- اعتماديات معلَنة في البيان وغير حاضرة في القفل: 1.

## ما يحتاج قرار المالك

- سؤال ترخيص الاعتماديات وبطاقة الخيارات في `docs/wave7/licenses/DECISION-CARD.md`.
- قائمة السماح والعائلات الممنوعة والنطاق كلها في `docs/wave7/licenses/LICENSE-POLICY.md`.

## حدود هذا الحصر

- الحصر يقرأ القفل: كل ما هو فيه، لا ما هو في البيان وحده.
- قراءة `node_modules` مطابقةٌ تقاطعية، لا مصدر الأرقام.
- هذا حصر آلي: لا قراءة قانونية لنص أي رخصة، ولا رأي.
- ما هو مشروط لا يمرّ إلى الإنتاج قبل مراجعة بشرية.

