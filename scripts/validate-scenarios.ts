/**
 * 全シナリオJSONの検証（仕様書 5章・9章・10章）。
 *   1. index.json と各シナリオを JSONスキーマ（型から生成）で検証
 *   2. ID参照・レベル順・対策の網羅などの整合性ルールを検証（src/lib/scenarioChecks.ts）
 *   3. 1本あたり 100KB 以下、index.json に載っていないシナリオファイルがないこと
 * error が1件でもあれば終了コード 1。warning は表示のみ。
 */
import { Ajv } from 'ajv';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkIndexEntry, checkScenario, type Issue } from '../src/lib/scenarioChecks.ts';
import type { Glossary, Scenario, ScenarioIndex } from '../src/types/scenario.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const scenariosDir = resolve(root, 'public/scenarios');
const MAX_BYTES = 100 * 1024;

const ajv = new Ajv({ allErrors: true });
const loadJson = (p: string): unknown => JSON.parse(readFileSync(p, 'utf8'));
const validateScenario = ajv.compile<Scenario>(loadJson(resolve(root, 'schema/scenario.schema.json')) as object);
const validateIndex = ajv.compile<ScenarioIndex>(loadJson(resolve(root, 'schema/scenario-index.schema.json')) as object);
const validateGlossary = ajv.compile<Glossary>(loadJson(resolve(root, 'schema/glossary.schema.json')) as object);

let errors = 0;
let warnings = 0;
const report = (file: string, issues: Issue[]) => {
  for (const i of issues) {
    if (i.severity === 'error') errors++;
    else warnings++;
    const mark = i.severity === 'error' ? '✗ error  ' : '! warning';
    console.log(`  ${mark} ${i.path}: ${i.message}`);
  }
  if (issues.length === 0) console.log('  ✓ OK');
  void file;
};

// 0. 用語集（F-10）
console.log('glossary.json');
const glossary = loadJson(resolve(root, 'public/glossary.json'));
if (!validateGlossary(glossary)) {
  report('glossary.json', (validateGlossary.errors ?? []).map((e) => ({ severity: 'error', path: `glossary${e.instancePath}`, message: e.message ?? '' })));
} else {
  const surfaces = glossary.entries.flatMap((e) => [e.term, ...(e.aliases ?? [])]);
  const dup = surfaces.filter((s, i) => surfaces.indexOf(s) !== i);
  report('glossary.json', dup.map((s) => ({ severity: 'error', path: 'glossary', message: `表記 "${s}" が重複しています` })));
}
console.log('');

// 1. index.json
console.log('index.json');
const index = loadJson(resolve(scenariosDir, 'index.json'));
if (!validateIndex(index)) {
  report('index.json', (validateIndex.errors ?? []).map((e) => ({ severity: 'error', path: `index${e.instancePath}`, message: e.message ?? '' })));
  process.exit(1);
}
const ids = index.scenarios.map((e) => e.id);
const dupIds = ids.filter((id, i) => ids.indexOf(id) !== i);
report('index.json', dupIds.map((id) => ({ severity: 'error', path: 'index', message: `ID "${id}" が重複しています` })));

// 2. 各シナリオ
for (const entry of index.scenarios) {
  const file = resolve(scenariosDir, entry.file);
  console.log(`\n${entry.file}`);
  let data: unknown;
  try {
    data = loadJson(file);
  } catch (e) {
    report(entry.file, [{ severity: 'error', path: entry.file, message: `読み込めません：${(e as Error).message}` }]);
    continue;
  }
  const issues: Issue[] = [];
  const size = statSync(file).size;
  if (size > MAX_BYTES) issues.push({ severity: 'error', path: entry.file, message: `${Math.round(size / 1024)}KB（上限 100KB）` });

  if (!validateScenario(data)) {
    for (const e of validateScenario.errors ?? []) {
      const extra = e.keyword === 'additionalProperties' ? `：${String(e.params.additionalProperty)}` : '';
      issues.push({ severity: 'error', path: e.instancePath || '(root)', message: `${e.message ?? ''}${extra}` });
    }
    report(entry.file, issues);
    continue; // スキーマ違反のまま整合性チェックはしない
  }
  issues.push(...checkScenario(data), ...checkIndexEntry(entry, data));
  report(entry.file, issues);
}

// 3. index.json に載っていないファイル
const listed = new Set(index.scenarios.map((e) => e.file));
const orphans = readdirSync(scenariosDir).filter((f) => f.endsWith('.json') && f !== 'index.json' && !listed.has(f));
if (orphans.length > 0) {
  console.log('\n(未登録ファイル)');
  report('', orphans.map((f) => ({ severity: 'error', path: f, message: 'index.json に登録されていません' })));
}

console.log(`\n${index.scenarios.length} シナリオ / error ${errors} / warning ${warnings}`);
if (errors > 0) process.exit(1);
