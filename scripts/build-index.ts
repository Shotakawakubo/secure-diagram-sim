/**
 * public/scenarios/ のシナリオファイルから、一覧（index.json）を作り直す。
 * 作成画面で作ったファイルを GitHub に1つ置くだけで一覧に載るよう、CI でも毎回実行する。
 *   npm run index
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Scenario, ScenarioIndexEntry } from '../src/types/scenario.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dir = resolve(root, 'public/scenarios');
/** シナリオのファイル名：A-13.json または A-13-英小文字.json */
export const SCENARIO_FILE = /^[A-E]-\d{2}(-[a-z0-9-]+)?\.json$/;

const all = readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'index.json');
const files = all.filter((f) => SCENARIO_FILE.test(f)).sort();
const entries: ScenarioIndexEntry[] = [];
const seen = new Map<string, string>();
let failed = false;

// 名前の形が違うファイル（例：ダウンロードを繰り返して付いた「A-13 (1).json」）は一覧に載らないので止める
for (const f of all.filter((x) => !SCENARIO_FILE.test(x))) {
  console.error(`✗ ${f}：このファイル名は使えません。「A-13.json」または「A-13-英小文字.json」の形に名前を変えてください`);
  failed = true;
}

for (const file of files) {
  let s: Scenario;
  try {
    s = JSON.parse(readFileSync(resolve(dir, file), 'utf8')) as Scenario;
  } catch (e) {
    console.error(`✗ ${file}：JSONとして読み込めません（${e instanceof Error ? e.message : String(e)}）`);
    failed = true;
    continue;
  }
  const prev = seen.get(s.id);
  if (prev) {
    console.error(`✗ ${file}：シナリオID "${s.id}" が ${prev} と重複しています。どちらかのファイルを消してください`);
    failed = true;
    continue;
  }
  seen.set(s.id, file);
  entries.push({ id: s.id, file, theme: s.theme, title: s.title, levels: s.levels, estimatedMinutes: s.estimatedMinutes, ...(s.difficulty === 'advanced' ? { difficulty: 'advanced' as const } : {}) });
}
entries.sort((a, b) => a.id.localeCompare(b.id));

const line = (e: ScenarioIndexEntry) =>
  `    { "id": ${JSON.stringify(e.id)}, "file": ${JSON.stringify(e.file)}, "theme": ${JSON.stringify(e.theme)}, "title": ${JSON.stringify(e.title)}, "levels": [${(e.levels ?? []).join(',  ')}], "estimatedMinutes": ${e.estimatedMinutes}${e.difficulty ? `, "difficulty": ${JSON.stringify(e.difficulty)}` : ''} }`;
writeFileSync(resolve(dir, 'index.json'), `{\n  "schemaVersion": 1,\n  "scenarios": [\n${entries.map(line).join(',\n')}\n  ]\n}\n`);
console.log(`index.json：${entries.length} 本`);
if (failed) process.exit(1);
