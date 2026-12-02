/**
 * src/types/scenario.ts から JSONスキーマを生成する。
 *   npm run schema        … schema/*.schema.json を書き出す
 *   npm run schema:check  … 生成結果とコミット済みファイルが一致するか確認する（CI用）
 */
import { createGenerator } from 'ts-json-schema-generator';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const check = process.argv.includes('--check');

const targets = [
  { type: 'Scenario', out: 'schema/scenario.schema.json' },
  { type: 'ScenarioIndex', out: 'schema/scenario-index.schema.json' },
  { type: 'LearningRecord', out: 'schema/learning-record.schema.json' },
  { type: 'Glossary', out: 'schema/glossary.schema.json' },
];

let stale = false;
for (const t of targets) {
  const schema = createGenerator({
    path: resolve(root, 'src/types/scenario.ts'),
    tsconfig: resolve(root, 'tsconfig.json'),
    type: t.type,
    additionalProperties: false,
    skipTypeCheck: true,
  }).createSchema(t.type);
  const json = `${JSON.stringify(schema, null, 2)}\n`;
  const outPath = resolve(root, t.out);

  if (check) {
    const current = existsSync(outPath) ? readFileSync(outPath, 'utf8').replace(/\r\n/g, '\n') : '';
    if (current !== json) {
      console.error(`✗ ${t.out} が型定義と一致しません。npm run schema を実行してコミットしてください。`);
      stale = true;
    } else {
      console.log(`✓ ${t.out}`);
    }
  } else {
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, json);
    console.log(`wrote ${t.out}`);
  }
}
if (stale) process.exit(1);
