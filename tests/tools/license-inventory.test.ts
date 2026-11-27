// ============================================================
// WASL AI — pf-25 — حصر رخص الاعتماديات واختبار القاعدة
// ------------------------------------------------------------
// ما يثبته هذا الملف:
//   ① الحصر يغطي كل اعتمادية في القفل، ولا يزيد ولا ينقص.
//   ② القاعدة تُطبَّق كما هي مكتوبة في LICENSE-POLICY.md.
//   ③ تقرير مزيّف باعتمادية برخصة ممنوعة يُصنَّف ممنوعاً.
//   ④ الأداة بلا اتصال وبلا اعتماد جديد.
//   ⑤ بطاقة القرار مكتوبة، فيها السؤال والخيارات والتوقيع.
// ⛔ بلا خادم وبلا قاعدة بيانات: ملفات محلية فقط.
// ============================================================

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  ALLOWED_LICENSES,
  RULES,
  buildInventory,
  classifyLicence,
  type Inventory,
} from '../../tools/wave7-license-inventory.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..');
const LOCK = path.join(REPO, 'package-lock.json');

/** أين التقارير: في المستودع بعد الدمج، أو في مجلد الموجة قبله. */
const ARTIFACT_DIRS: readonly string[] = [
  path.join(REPO, 'docs', 'wave7', 'licenses'),
  path.resolve(HERE, '..', '..', '..', 'docs', 'wave7', 'licenses'),
];

function artifactDir(): string {
  for (const candidate of ARTIFACT_DIRS) {
    if (fs.existsSync(path.join(candidate, 'DEPENDENCY-INVENTORY.json'))) return candidate;
  }
  return ARTIFACT_DIRS[0] as string;
}

function artifact(name: string): string {
  return path.join(artifactDir(), name);
}

function readJson(file: string): Record<string, unknown> {
  return JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>;
}

/** قسم من ملف ماركداون، بين عنوانه والعنوان الذي يليه. */
function sectionOf(markdown: string, title: string): string {
  const start = markdown.indexOf(`## ${title}`);
  if (start < 0) return '';
  const rest = markdown.slice(start + 1);
  const next = rest.indexOf('\n## ');
  return next < 0 ? rest : rest.slice(0, next);
}

/** هل السطر سطر فاصل جدول؟ */
function isSeparatorRow(line: string): boolean {
  return /^\|[\s:\-|]+\|$/.test(line);
}

/** الخلايا الأولى لصفوف جدول داخل قسم، بلا صف العنوان وبلا الفاصل. */
function firstCells(section: string): string[] {
  const cells: string[] = [];
  for (const line of section.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('|') || isSeparatorRow(trimmed)) continue;
    const first = trimmed.split('|')[1] ?? '';
    const value = first.trim().replace(/^`|`$/g, '');
    if (value === '') continue;
    cells.push(value);
  }
  return cells.slice(1);
}

/** هل في القسم جدول فيه صفوف؟ */
function tableHasRows(section: string): boolean {
  const lines = section.split('\n').map((line) => line.trim());
  const separator = lines.findIndex((line) => line.startsWith('|') && isSeparatorRow(line));
  if (separator < 0) return false;
  return lines
    .slice(separator + 1)
    .some((line) => line.startsWith('|') && !isSeparatorRow(line));
}

interface LockPackage {
  readonly license?: unknown;
  readonly dependencies?: Record<string, string>;
  readonly optionalDependencies?: Record<string, string>;
  readonly peerDependencies?: Record<string, string>;
  readonly peerDependenciesMeta?: Record<string, unknown>;
  readonly optional?: boolean;
}

/** عدد ما في القفل: المصدر الوحيد للحقيقة. */
function lockPackages(): { keys: string[]; packages: Record<string, LockPackage> } {
  const lock = readJson(LOCK);
  const packages = lock['packages'] as Record<string, LockPackage>;
  return { keys: Object.keys(packages).filter((key) => key !== ''), packages };
}

test('pf-25 — حصر رخص الاعتماديات', async (t) => {
  await t.test('① الحصر يغطي كل اعتمادية في القفل', () => {
    const { keys } = lockPackages();
    const inventory = readJson(artifact('DEPENDENCY-INVENTORY.json')) as unknown as Inventory;

    assert.ok(keys.length > 0, 'القفل فارغ: لا معنى للحصر');
    assert.equal(
      inventory.dependencies.length,
      keys.length,
      'عدد الاعتماديات في التقرير لا يساوي عددها في القفل',
    );

    const names = inventory.dependencies.map((entry) => entry.name);
    assert.equal(new Set(names).size, names.length, 'there is a duplicated name in the report');

    for (const key of keys) {
      const name = key.split('node_modules/').pop() ?? key;
      assert.ok(names.includes(name), `the report does not hold ${name}`);
    }

    // والعدّ الذي في التقرير متّسق مع نفسه.
    const counts = inventory.counts;
    assert.equal(counts.direct + counts.transitive, counts.total, 'the direct and the transitive do not add up');
    assert.equal(
      counts.allowed + counts.conditional + counts.forbidden,
      counts.total,
      'the three verdicts do not add up',
    );
    assert.equal(
      inventory.dependencies.filter((entry) => entry.depth === 'direct').length,
      counts.direct,
      'the direct count does not match the entries',
    );
    assert.equal(
      inventory.dependencies.filter((entry) => entry.verdict === 'forbidden').length,
      counts.forbidden,
      'the forbidden count does not match the entries',
    );

    // والحصر المبنيّ حديثاً من القفل يعطي الاسم نفسه.
    const fresh = buildInventory(REPO, 'test');
    assert.deepEqual(
      fresh.dependencies.map((entry) => entry.name),
      names,
      'a fresh inventory does not hold the same names',
    );
    assert.equal(fresh.counts.total, keys.length, 'a fresh inventory does not hold the whole lock');
  });

  await t.test('② القاعدة تُطبَّق كما هي مكتوبة', () => {
    const inventory = readJson(artifact('DEPENDENCY-INVENTORY.json')) as unknown as Inventory;
    const policy = fs.readFileSync(artifact('LICENSE-POLICY.md'), 'utf8');

    for (const entry of inventory.dependencies) {
      const decision = classifyLicence(entry.licence);
      assert.equal(
        entry.verdict,
        decision.verdict,
        `the verdict of ${entry.name} is not the verdict of the rule`,
      );
      assert.equal(entry.rule, decision.rule, `the rule of ${entry.name} is not the rule applied`);
    }

    // قائمة السماح في الوثيقة هي نفسها قائمة الأداة.
    const allowSection = sectionOf(policy, '٤. قائمة السماح');
    const documented = firstCells(allowSection);
    assert.ok(documented.length > 0, 'the policy holds no allow list');
    assert.deepEqual(
      [...documented].sort(),
      [...ALLOWED_LICENSES].sort(),
      'the allow list of the document is not the allow list of the tool',
    );

    // والعائلات الممنوعة مذكورة كلها في الوثيقة.
    const forbiddenSection = sectionOf(policy, '٥. العائلات الممنوعة');
    for (const family of ['GPL', 'AGPL', 'LGPL', 'SSPL', 'EUPL', 'OSL']) {
      assert.ok(forbiddenSection.includes(family), `the policy does not forbid ${family}`);
    }

    // والقواعد المرقّمة كلها موجودة، وكلها مطبَّقة على الحصر.
    const rulesSection = sectionOf(policy, '٣. القواعد المرقّمة');
    for (const rule of Object.values(RULES)) {
      assert.ok(rulesSection.includes(rule), `the policy does not carry ${rule}`);
    }

    // والإصدار الذي يشير إليه الحصر هو نفسه المكتوب في الوثيقة.
    assert.ok(
      policy.includes(inventory.policy.version),
      'the policy does not carry the version the inventory points at',
    );

    // والترتيب مكتوب: LP-1 ثم LP-2 ثم LP-3 ثم LP-4 ثم LP-5.
    const orderSection = sectionOf(policy, '٢. التصنيف الثلاثي');
    let cursor = -1;
    for (const rule of [RULES.unreadable, RULES.compound, RULES.forbidden, RULES.allowed, RULES.unlisted]) {
      const at = orderSection.indexOf(rule, cursor + 1);
      assert.ok(at > cursor, `the order of the rules does not hold ${rule}`);
      cursor = at;
    }

    // والتصنيف الثلاثي مكتوب بأسمائه في الوثيقة.
    for (const label of ['مسموح', 'مشروط', 'ممنوع']) {
      assert.ok(policy.includes(label), `the policy does not carry the verdict ${label}`);
    }
  });

  await t.test('③ تقرير مزيّف: اعتمادية برخصة ممنوعة تُصنَّف ممنوعة', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-license-fixture-'));
    try {
      const packages: Record<string, unknown> = {
        '': {
          name: 'fixture',
          version: '1.0.0',
          dependencies: { 'good-pkg': '^1.0.0', 'gpl-pkg': '^1.0.0' },
          devDependencies: { 'dev-pkg': '^1.0.0' },
        },
        'node_modules/good-pkg': { version: '1.0.0', license: 'MIT' },
        'node_modules/gpl-pkg': { version: '1.0.0', license: 'GPL-3.0-only' },
        'node_modules/dev-pkg': { version: '1.0.0', license: 'ISC' },
        'node_modules/odd-pkg': { version: '1.0.0', license: 'MPL-2.0' },
        'node_modules/dual-pkg': { version: '1.0.0', license: 'MIT OR GPL-3.0' },
        'node_modules/silent-pkg': { version: '1.0.0' },
      };
      fs.writeFileSync(
        path.join(root, 'package-lock.json'),
        JSON.stringify({ name: 'fixture', version: '1.0.0', lockfileVersion: 3, packages }, null, 2),
        'utf8',
      );
      fs.writeFileSync(
        path.join(root, 'package.json'),
        JSON.stringify(
          {
            name: 'fixture',
            version: '1.0.0',
            dependencies: { 'good-pkg': '^1.0.0', 'gpl-pkg': '^1.0.0' },
            devDependencies: { 'dev-pkg': '^1.0.0' },
          },
          null,
          2,
        ),
        'utf8',
      );

      const inventory = buildInventory(root, 'test');
      const byName = new Map(inventory.dependencies.map((entry) => [entry.name, entry]));

      const gpl = byName.get('gpl-pkg');
      assert.ok(gpl, 'the fake report does not hold the copyleft dependency');
      assert.equal(gpl.verdict, 'forbidden', 'the copyleft dependency was not forbidden');
      assert.equal(gpl.rule, RULES.forbidden, 'the copyleft dependency did not take LP-3');
      assert.equal(inventory.counts.forbidden, 1, 'the forbidden count is not one');

      const good = byName.get('good-pkg');
      assert.equal(good?.verdict, 'allowed', 'the allowed dependency was not allowed');
      assert.equal(good?.rule, RULES.allowed, 'the allowed dependency did not take LP-4');

      const dev = byName.get('dev-pkg');
      assert.equal(dev?.scope, 'development', 'the development dependency was not in the development scope');

      // ما ليس على القائمة ولا ممنوع: مشروط.
      assert.equal(byName.get('odd-pkg')?.verdict, 'conditional', 'MPL-2.0 was not conditional');
      assert.equal(byName.get('odd-pkg')?.rule, RULES.unlisted, 'MPL-2.0 did not take LP-5');

      // التعبير متعدد البدائل: مشروط.
      assert.equal(byName.get('dual-pkg')?.verdict, 'conditional', 'the compound expression was not conditional');
      assert.equal(byName.get('dual-pkg')?.rule, RULES.compound, 'the compound expression did not take LP-2');

      // والرخصة التي لم تُقرأ: مشروط.
      assert.equal(byName.get('silent-pkg')?.verdict, 'conditional', 'the unreadable licence was not conditional');
      assert.equal(byName.get('silent-pkg')?.rule, RULES.unreadable, 'the unreadable licence did not take LP-1');

      // وصيغ العائلة كلها ممنوعة، والصيغ غير القابلة للقراءة مشروطة.
      for (const licence of ['GPL-2.0', 'GPL-3.0-or-later', 'AGPL-3.0', 'LGPL-2.1-or-later', 'SSPL-1.0']) {
        assert.equal(
          classifyLicence(licence).verdict,
          'forbidden',
          `the tool accepted the forbidden licence ${licence}`,
        );
      }
      for (const licence of ['SEE LICENSE IN LICENSE.md', 'UNLICENSED', '', '   ']) {
        const decision = classifyLicence(licence === '' ? '   ' : licence);
        assert.equal(
          decision.verdict,
          'conditional',
          `the tool did not send the unreadable licence "${licence}" to the review`,
        );
      }
      assert.equal(classifyLicence(null).verdict, 'conditional', 'a missing licence was not conditional');
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  await t.test('④ الأداة بلا اتصال وبلا اعتماد جديد', () => {
    const source = fs.readFileSync(path.join(REPO, 'tools', 'wave7-license-inventory.ts'), 'utf8');
    assert.doesNotMatch(source, /node:https?|node:net|node:dgram|node:tls/, 'the tool opens a socket');
    assert.doesNotMatch(source, /\bfetch\s*\(/, 'the tool calls fetch');
    const imports = [...source.matchAll(/^import\s+(?:.*?\s+from\s+)?['"]([^'"]+)['"]/gm)].map(
      (match) => match[1] ?? '',
    );
    assert.ok(imports.length > 0, 'the tool imports nothing');
    for (const specifier of imports) {
      assert.match(specifier, /^node:/, `the tool imports ${specifier} (a new dependency)`);
    }
  });

  await t.test('⑤ بطاقة القرار مكتوبة، فيها السؤال والخيارات والتوقيع', () => {
    const card = fs.readFileSync(artifact('DECISION-CARD.md'), 'utf8');
    for (const needle of [
      '## ٢. السؤال القانوني بالضبط',
      '## ٣. الاعتماديات المشروطة بالاسم',
      '## ٤. الخيارات والأثر التشغيلي لكل منها',
      '## ٥. ما نحتاجه للتوقيع',
      '## ٦. خانة التوقيع',
      'Q-DEP-1',
      'Q-DEP-12',
    ]) {
      assert.ok(card.includes(needle), `the card does not carry ${needle}`);
    }
    // والبطاقة لا تحتمل رأياً: لا تحتمل عبارة تحكم.
    assert.ok(card.includes('لا يحتوي رأياً قانونياً'), 'the card does not declare that it holds no opinion');
    // ولا جدول فارغ فيها.
    // ولا جدول فارغ فيها: كل جدول له صفوف.
    for (const title of [
      '١. الوقائع التي بُنيت عليها الأسئلة',
      '٣. الاعتماديات المشروطة بالاسم',
      '٤. الخيارات والأثر التشغيلي لكل منها',
      '٦. خانة التوقيع',
    ]) {
      const section = sectionOf(card, title);
      assert.ok(section.length > 0, `the card does not carry the section ${title}`);
      assert.ok(tableHasRows(section), `the card holds an empty table in ${title}`);
    }
  });
});
